import Foundation
import CryptoKit
import Security
import CommonCrypto
import Darwin

enum VaultCoreError: Error {
    case invalidRecord, staleRevision, missingRecord, duplicateRecord, inaccessible, invalidKey, unauthorized, invalidCredential
}

struct VaultRecord: Codable, Equatable {
    var id: String
    var fileName: String
    var fileData: String
    var encrypted: Bool
    var salt: String?
    var createdAt: Double
    var updatedAt: Double
}

struct VersionedVault: Codable, Equatable {
    var record: VaultRecord
    var revision: String
}

struct VaultEnvelope: Codable {
    let version: Int
    let encrypted: Bool
    let salt: String
    let iv: String
    let ciphertext: String

    init(data: Data) throws {
        self = try JSONDecoder().decode(Self.self, from: data)
        guard version == 1, encrypted,
              Data(base64Encoded: salt)?.count == 16,
              Data(base64Encoded: iv)?.count == 12,
              (Data(base64Encoded: ciphertext)?.count ?? 0) >= 16 else { throw VaultCoreError.invalidRecord }
    }

    func open(pin: String) throws -> Data {
        guard (4...20).contains(pin.utf16.count),
              let saltBytes = Data(base64Encoded: salt),
              let nonceBytes = Data(base64Encoded: iv),
              let combined = Data(base64Encoded: ciphertext) else { throw VaultCoreError.unauthorized }
        var key = Data(count: 32)
        let password = Data(pin.utf8)
        let status = key.withUnsafeMutableBytes { out in
            password.withUnsafeBytes { secret in
                saltBytes.withUnsafeBytes { salt in
                    CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2),
                        secret.baseAddress!.assumingMemoryBound(to: Int8.self), password.count,
                        salt.baseAddress!.assumingMemoryBound(to: UInt8.self), saltBytes.count,
                        CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), 100_000,
                        out.baseAddress!.assumingMemoryBound(to: UInt8.self), 32)
                }
            }
        }
        guard status == kCCSuccess else { throw VaultCoreError.invalidKey }
        defer { key.resetBytes(in: 0..<key.count) }
        let box = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: nonceBytes),
                                       ciphertext: combined.dropLast(16), tag: combined.suffix(16))
        return try AES.GCM.open(box, using: SymmetricKey(data: key))
    }
}

struct KiyoKeychain {
    let service: String
    var accessGroup: String? = nil

    func query(_ account: String? = nil) -> [String: Any] {
        var query: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                    kSecAttrService as String: service,
                                    kSecAttrSynchronizable as String: false]
        if let account { query[kSecAttrAccount as String] = account }
        if let accessGroup { query[kSecAttrAccessGroup as String] = accessGroup }
        return query
    }

    func read(_ account: String, context: Any? = nil) throws -> Data? {
        var q = query(account)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        if let context { q[kSecUseAuthenticationContext as String] = context }
        var result: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data else { throw VaultCoreError.inaccessible }
        return data
    }

    func write(_ data: Data, account: String, accessControl: SecAccessControl? = nil) throws {
        var q = query(account)
        q[kSecValueData as String] = data
        if let accessControl { q[kSecAttrAccessControl as String] = accessControl }
        else { q[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly }
        let status = SecItemAdd(q as CFDictionary, nil)
        if status == errSecDuplicateItem {
            var patch: [String: Any] = [kSecValueData as String: data]
            if let accessControl { patch[kSecAttrAccessControl as String] = accessControl }
            guard SecItemUpdate(query(account) as CFDictionary, patch as CFDictionary) == errSecSuccess else {
                throw VaultCoreError.inaccessible
            }
        } else if status != errSecSuccess { throw VaultCoreError.inaccessible }
    }

    func remove(_ account: String) throws {
        let status = SecItemDelete(query(account) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw VaultCoreError.inaccessible }
    }

    func accounts() throws -> [String] {
        var q = query()
        q[kSecReturnAttributes as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitAll
        var result: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &result)
        if status == errSecItemNotFound { return [] }
        guard status == errSecSuccess, let rows = result as? [[String: Any]] else { throw VaultCoreError.inaccessible }
        return rows.compactMap { $0[kSecAttrAccount as String] as? String }
    }
}

final class VaultStore {
    private let directory: URL
    private let keyProvider: (Bool) throws -> SymmetricKey
    private let shared: Bool
    private let fm = FileManager.default
    private var file: URL { directory.appendingPathComponent("vault-records.aes") }
    private var lockFile: URL { directory.appendingPathComponent("vault-records.lock") }

    init(directory: URL, shared: Bool, keyProvider: @escaping (Bool) throws -> SymmetricKey) {
        self.directory = directory
        self.shared = shared
        self.keyProvider = keyProvider
    }

    static func applicationStore(bundle: Bundle = .main) throws -> VaultStore {
        let shared = bundle.object(forInfoDictionaryKey: "KiyoSharedVaultEnabled") as? Bool == true
        let fm = FileManager.default
        let root: URL
        let chain: KiyoKeychain
        if shared {
            guard let group = bundle.object(forInfoDictionaryKey: "KiyoAppGroup") as? String,
                  let keychainGroup = bundle.object(forInfoDictionaryKey: "KiyoKeychainGroup") as? String,
                  let sharedRoot = fm.containerURL(forSecurityApplicationGroupIdentifier: group) else { throw VaultCoreError.inaccessible }
            root = sharedRoot
            chain = KiyoKeychain(service: "kiyo.shared.vault", accessGroup: keychainGroup)
        } else {
            root = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            chain = KiyoKeychain(service: "kiyo.private.vault")
        }
        return VaultStore(directory: root.appendingPathComponent("KiyoVault", isDirectory: true), shared: shared) { exists in
            if let bytes = try chain.read("store-key") {
                guard bytes.count == 32 else { throw VaultCoreError.invalidKey }
                return SymmetricKey(data: bytes)
            }
            guard !exists else { throw VaultCoreError.invalidKey }
            let key = SymmetricKey(size: .bits256)
            try chain.write(key.withUnsafeBytes { Data($0) }, account: "store-key")
            return key
        }
    }

    func list() throws -> [VersionedVault] { try access { rows, _ in rows } }
    func get(_ id: String) throws -> VersionedVault? { try access { rows, _ in rows.first { $0.record.id == id } } }

    @discardableResult
    func put(_ record: VaultRecord, expectedRevision: String?) throws -> VersionedVault {
        try validate(record)
        return try access { rows, key in
            let index = rows.firstIndex { $0.record.id == record.id }
            guard index.map({ rows[$0].revision }) == expectedRevision else { throw VaultCoreError.staleRevision }
            let value = VersionedVault(record: record, revision: UUID().uuidString)
            if let index { rows[index] = value } else { rows.append(value) }
            try write(rows, key: key)
            return value
        }
    }

    func rename(_ oldID: String, to newID: String, expectedRevision: String) throws -> VersionedVault {
        try access { rows, key in
            guard let i = rows.firstIndex(where: { $0.record.id == oldID }) else { throw VaultCoreError.missingRecord }
            guard rows[i].revision == expectedRevision else { throw VaultCoreError.staleRevision }
            guard !rows.contains(where: { $0.record.id == newID }) else { throw VaultCoreError.duplicateRecord }
            var record = rows[i].record
            record.id = newID
            record.fileName = newID
            record.updatedAt = Date().timeIntervalSince1970 * 1000
            try validate(record)
            let value = VersionedVault(record: record, revision: UUID().uuidString)
            rows[i] = value
            try write(rows, key: key)
            return value
        }
    }

    func remove(_ id: String, expectedRevision: String) throws {
        try access { rows, key in
            guard let i = rows.firstIndex(where: { $0.record.id == id }) else { throw VaultCoreError.missingRecord }
            guard rows[i].revision == expectedRevision else { throw VaultCoreError.staleRevision }
            rows.remove(at: i)
            try write(rows, key: key)
        }
    }

    private func validate(_ record: VaultRecord) throws {
        guard record.id == record.fileName, !record.id.isEmpty, record.id.utf8.count <= 1024,
              let data = record.fileData.data(using: .utf8), data.count <= 64 * 1024 * 1024 else { throw VaultCoreError.invalidRecord }
        if record.encrypted {
            let envelope = try VaultEnvelope(data: data)
            guard envelope.salt == record.salt else { throw VaultCoreError.invalidRecord }
        } else {
            guard !shared, record.salt == nil,
                  let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  json["version"] as? Int == 1, let accounts = json["accounts"] as? [[String: Any]],
                  accounts.allSatisfy({ $0["passkeys"] == nil }) else { throw VaultCoreError.invalidRecord }
        }
    }

    private func excludeFromBackup(_ url: URL) throws {
        var mutableURL = url
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try mutableURL.setResourceValues(values)
    }

    private func access<T>(_ operation: (inout [VersionedVault], SymmetricKey) throws -> T) throws -> T {
        try fm.createDirectory(at: directory, withIntermediateDirectories: true,
                               attributes: [.protectionKey: FileProtectionType.complete])
        try excludeFromBackup(directory)
        let descriptor = Darwin.open(lockFile.path, O_CREAT | O_RDWR, mode_t(S_IRUSR | S_IWUSR))
        guard descriptor >= 0 else { throw VaultCoreError.inaccessible }
        defer { Darwin.close(descriptor) }
        guard flock(descriptor, LOCK_EX) == 0 else { throw VaultCoreError.inaccessible }
        defer { flock(descriptor, LOCK_UN) }
        try excludeFromBackup(lockFile)
        let exists = fm.fileExists(atPath: file.path)
        let key = try keyProvider(exists)
        var rows: [VersionedVault] = []
        if exists {
            let data = try Data(contentsOf: file)
            let plain = try AES.GCM.open(AES.GCM.SealedBox(combined: data), using: key)
            rows = try JSONDecoder().decode([VersionedVault].self, from: plain)
        }
        return try operation(&rows, key)
    }

    private func write(_ rows: [VersionedVault], key: SymmetricKey) throws {
        let plain = try JSONEncoder().encode(rows)
        let box = try AES.GCM.seal(plain, using: key)
        guard let bytes = box.combined else { throw VaultCoreError.inaccessible }
        let staged = directory.appendingPathComponent(UUID().uuidString + ".commit")
        defer { try? fm.removeItem(at: staged) }
        try bytes.write(to: staged, options: [.atomic, .completeFileProtection])
        try excludeFromBackup(staged)
        let fd = Darwin.open(staged.path, O_RDONLY)
        guard fd >= 0 else { throw VaultCoreError.inaccessible }
        let synced = fsync(fd)
        Darwin.close(fd)
        guard synced == 0, Darwin.rename(staged.path, file.path) == 0 else { throw VaultCoreError.inaccessible }
    }
}
