import Foundation
import CryptoKit
import Security
import CommonCrypto
import Darwin

enum VaultCoreError: Error {
    case invalidRecord, staleRevision, missingRecord, duplicateRecord, inaccessible, invalidKey, unauthorized, invalidCredential
    case keychainStatus(OSStatus)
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

    private func deriveKey(pin: String) throws -> Data {
        guard (4...20).contains(pin.utf16.count),
              let saltBytes = Data(base64Encoded: salt) else { throw VaultCoreError.unauthorized }
        var key = Data(count: 32)
        var password = Data(pin.utf8)
        defer { password.resetBytes(in: 0..<password.count) }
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
        guard status == kCCSuccess else { key.resetBytes(in: 0..<key.count); throw VaultCoreError.invalidKey }
        return key
    }

    private func open(key: SymmetricKey) throws -> Data {
        guard let nonceBytes = Data(base64Encoded: iv),
              let combined = Data(base64Encoded: ciphertext) else { throw VaultCoreError.unauthorized }
        let box = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: nonceBytes),
                                       ciphertext: combined.dropLast(16), tag: combined.suffix(16))
        return try AES.GCM.open(box, using: key)
    }

    func open(pin: String) throws -> Data {
        var bytes = try deriveKey(pin: pin)
        defer { bytes.resetBytes(in: 0..<bytes.count) }
        return try open(key: SymmetricKey(data: bytes))
    }

    // Authenticate the existing v1 envelope before allowing any modification.
    // Reuse the authenticated PIN-derived key/salt, but never reuse an AES-GCM nonce.
    func updating(pin: String, transform: (Data) throws -> Data) throws -> Data {
        var bytes = try deriveKey(pin: pin)
        defer { bytes.resetBytes(in: 0..<bytes.count) }
        let key = SymmetricKey(data: bytes)
        var original = try open(key: key)
        defer { original.resetBytes(in: 0..<original.count) }
        var changed = try transform(original)
        defer { changed.resetBytes(in: 0..<changed.count) }
        let sealed = try AES.GCM.seal(changed, using: key)
        return try JSONSerialization.data(withJSONObject: [
            "version": 1, "encrypted": true, "salt": salt,
            "iv": sealed.nonce.withUnsafeBytes { Data($0) }.base64EncodedString(),
            "ciphertext": (sealed.ciphertext + sealed.tag).base64EncodedString()
        ], options: [.sortedKeys])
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
        guard status == errSecSuccess else { throw VaultCoreError.keychainStatus(status) }
        guard let data = result as? Data else { throw VaultCoreError.inaccessible }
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
            let updateStatus = SecItemUpdate(query(account) as CFDictionary, patch as CFDictionary)
            guard updateStatus == errSecSuccess else { throw VaultCoreError.keychainStatus(updateStatus) }
        } else if status != errSecSuccess { throw VaultCoreError.keychainStatus(status) }
    }

    func remove(_ account: String) throws {
        let status = SecItemDelete(query(account) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw VaultCoreError.keychainStatus(status) }
    }

    func accounts() throws -> [String] {
        var q = query()
        q[kSecReturnAttributes as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitAll
        var result: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &result)
        if status == errSecItemNotFound { return [] }
        guard status == errSecSuccess else { throw VaultCoreError.keychainStatus(status) }
        guard let rows = result as? [[String: Any]] else { throw VaultCoreError.inaccessible }
        return rows.compactMap { $0[kSecAttrAccount as String] as? String }
    }
}

struct VaultListItem: Codable, Equatable {
    let id: String
    let fileName: String
    let encrypted: Bool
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
        #if !targetEnvironment(simulator)
        if shared && bundle.object(forInfoDictionaryKey: "KiyoProviderSimulatorOnly") as? Bool == true { throw VaultCoreError.inaccessible }
        #endif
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
    // Keep authentication and storage integrity checks; only return display metadata.
    func listMetadata() throws -> [VaultListItem] {
        try access { rows, _ in rows.map { VaultListItem(id: $0.record.id, fileName: $0.record.fileName, encrypted: $0.record.encrypted) } }
    }
    func hasFiles() throws -> Bool { try access { rows, _ in !rows.isEmpty } }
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

// Shared implementation is exercised by XCTest; the plugin supplies a user-selected,
// security-scoped directory and NSFileCoordinator. Never rotate a plaintext backup.
struct EncryptedBackupFiles {
    static func safeName(_ name: String) -> Bool {
        !name.isEmpty && name != "." && name != ".." && !name.contains("/") && !name.contains("\\") && !name.contains("\0")
    }
    static func validate(_ bytes: Data) throws {
        guard bytes.count <= 64 * 1024 * 1024,
              let envelope = try JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              envelope["version"] as? Int == 2, envelope["encrypted"] as? Bool == true,
              envelope["protection"] as? String == "pin+backup-password",
              let kdf = envelope["kdf"] as? [String: Any], Set(kdf.keys) == Set(["name", "hash", "iterations"]),
              kdf["name"] as? String == "PBKDF2", kdf["hash"] as? String == "SHA-256",
              let iterations = kdf["iterations"] as? Int, (100_000...10_000_000).contains(iterations),
              let salt = envelope["salt"] as? String, Data(base64Encoded: salt)?.count == 16,
              let iv = envelope["iv"] as? String, Data(base64Encoded: iv)?.count == 12,
              let ciphertext = envelope["ciphertext"] as? String, (Data(base64Encoded: ciphertext)?.count ?? 0) >= 16,
              Set(envelope.keys).isSubset(of: ["version", "encrypted", "protection", "kdf", "salt", "iv", "ciphertext", "passwordSetAt"]),
              envelope["passwordSetAt"] == nil || envelope["passwordSetAt"] is NSNumber else { throw VaultCoreError.invalidRecord }
    }
    static func write(_ bytes: Data, named name: String, to root: URL, rotate: Bool) throws {
        guard safeName(name), name.hasSuffix(".json"), !name.hasSuffix(".prev1.json"), !name.hasSuffix(".prev2.json") else { throw VaultCoreError.invalidRecord }
        try validate(bytes)
        let fm = FileManager.default
        let current = root.appendingPathComponent(name)
        let stem = String(name.dropLast(5))
        let prev1 = root.appendingPathComponent(stem + ".prev1.json")
        let prev2 = root.appendingPathComponent(stem + ".prev2.json")
        // Validate pre-existing generations before copying; never duplicate arbitrary
        // plaintext that happened to be placed under a matching file name.
        let previous = try fm.fileExists(atPath: prev1.path) ? Data(contentsOf: prev1) : nil
        let old = try fm.fileExists(atPath: current.path) ? Data(contentsOf: current) : nil
        if rotate {
            if let previous { try validate(previous) }
            if let old { try validate(old) }
            if let previous { try previous.write(to: prev2, options: .atomic) }
            if let old { try old.write(to: prev1, options: .atomic) }
        }
        try bytes.write(to: current, options: .atomic)
    }
}