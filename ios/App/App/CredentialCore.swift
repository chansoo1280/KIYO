import Foundation
import CryptoKit
import Security

struct PasswordCredentialLookup {
    struct Match: Equatable {
        let username: String
        let password: String
        let domain: String
    }

    static func domain(_ value: String, isURL: Bool) -> String? {
        let host: String?
        if isURL {
            guard let url = URL(string: value), ["https", "http"].contains(url.scheme?.lowercased() ?? ""),
                  url.user == nil, url.password == nil else { return nil }
            host = url.host
        } else {
            host = value
        }
        guard let normalized = host?.lowercased(), !normalized.isEmpty, normalized.count <= 253,
              normalized.range(of: "^[a-z0-9.-]+$", options: .regularExpression) != nil,
              !normalized.hasPrefix("."), !normalized.hasSuffix("."), !normalized.contains("..") else { return nil }
        return normalized
    }

    static func find(in data: Data, domains: Set<String>) throws -> [Match] {
        guard let decoded = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              decoded["version"] as? Int == 1,
              let accounts = decoded["accounts"] as? [[String: Any]] else { throw VaultCoreError.invalidRecord }
        return accounts.compactMap { account in
            guard account["autofillEnabled"] as? Bool != false,
                  let fields = account["fields"] as? [[String: Any]] else { return nil }
            let target = (account["domain"] as? String).flatMap { domain($0, isURL: false) }
                ?? (account["websiteUrl"] as? String).flatMap { domain($0, isURL: true) }
            guard let target, domains.contains(target) else { return nil }
            let ordered = fields.sorted { ($0["order"] as? Int ?? 0) < ($1["order"] as? Int ?? 0) }
            let username = ordered.first { ["email", "text"].contains($0["type"] as? String ?? "") && !($0["value"] as? String ?? "").isEmpty }?["value"] as? String
            let password = ordered.last { $0["type"] as? String == "password" }?["value"] as? String
            guard let username, let password, !password.isEmpty else { return nil }
            return Match(username: username, password: password, domain: target)
        }
    }
}

struct ProviderPINLimiter {
    let defaults: UserDefaults
    private let failuresKey = "providerPinFailures"
    private let untilKey = "providerPinLockedUntil"
    func canAttempt(now: Date = .init()) -> Bool { defaults.double(forKey: untilKey) <= now.timeIntervalSince1970 }
    func failed(now: Date = .init()) {
        let failures = min(defaults.integer(forKey: failuresKey) + 1, 20)
        defaults.set(failures, forKey: failuresKey)
        let duration = failures < 5 ? 0 : min(900, 30 * pow(2, Double(failures - 5)))
        defaults.set(now.timeIntervalSince1970 + duration, forKey: untilKey)
    }
    func reset() {
        defaults.removeObject(forKey: failuresKey)
        defaults.removeObject(forKey: untilKey)
    }
}


// Default-deny: distribution builds and password-only simulator builds cannot
// register or return OS passkeys. A dedicated simulator diagnostic must opt in
// through every flag, including the actual extension capability declaration.
struct NativePasskeyAvailability {
    static func isEnabled(simulator: Bool, info: [String: Any]) -> Bool {
        guard simulator,
              info["KiyoSimulatorPasskeysEnabled"] as? Bool == true,
              info["KiyoProviderSimulatorOnly"] as? Bool == true,
              info["KiyoSharedVaultEnabled"] as? Bool == true,
              let appCapabilities = info["ASCredentialProviderExtensionCapabilities"] as? [String: Any],
              appCapabilities["ProvidesPasskeys"] as? Bool == true,
              let extensionInfo = info["NSExtension"] as? [String: Any],
              let attributes = extensionInfo["NSExtensionAttributes"] as? [String: Any],
              let capabilities = attributes["ASCredentialProviderExtensionCapabilities"] as? [String: Any] else { return false }
        return capabilities["ProvidesPasskeys"] as? Bool == true
    }
}

struct NativePasskeyCore {
    struct Assertion {
        let authenticatorData: Data
        let signature: Data
    }
    static func decodeBase64URL(_ text: String, max: Int) throws -> Data {
        guard !text.isEmpty, text.utf8.count <= (max * 4 + 2) / 3,
              text.range(of: "^[A-Za-z0-9_-]+$", options: .regularExpression) != nil else { throw VaultCoreError.invalidCredential }
        var base = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        base += String(repeating: "=", count: (4 - base.count % 4) % 4)
        guard let data = Data(base64Encoded: base), data.count <= max, encodeBase64URL(data) == text else { throw VaultCoreError.invalidCredential }
        return data
    }

    static func encodeBase64URL(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    struct Registration {
        let credentialID: Data
        let privateKey: String
        let userHandle: String
        let authenticatorData: Data
        let attestationObject: Data
        let publicKey: Data
    }

    // Explicit PKCS#8 (PrivateKeyInfo + RFC5915 ECPrivateKey). Do not assume
    // CryptoKit's generic DER representation has a specific cross-platform wrapper.
    private static func der(_ tag: UInt8, _ value: Data) -> Data {
        let length = value.count < 128 ? Data([UInt8(value.count)]) : Data([0x81, UInt8(value.count)])
        return Data([tag]) + length + value
    }

    private static func portablePKCS8(_ key: P256.Signing.PrivateKey) -> Data {
        let algorithm = Data([0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
                              0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07])
        let point = key.publicKey.x963Representation
        var scalar = key.rawRepresentation
        defer { scalar.resetBytes(in: 0..<scalar.count) }
        var inner = der(0x30, Data([0x02, 0x01, 0x01]) + der(0x04, scalar) + der(0xa1, der(0x03, Data([0]) + point)))
        defer { inner.resetBytes(in: 0..<inner.count) }
        return der(0x30, Data([0x02, 0x01, 0x00]) + der(0x30, algorithm) + der(0x04, inner))
    }

    // Called only after explicit user verification in the provider.
    // Simulator-only OS passkey capability; device distribution remains off.
    static func registration(verifiedRP: String, userHandle: Data, clientDataHash: Data, supportsES256: Bool) throws -> Registration {
        guard supportsES256, PasswordCredentialLookup.domain(verifiedRP, isURL: false) == verifiedRP,
              (1...64).contains(userHandle.count), clientDataHash.count == 32 else { throw VaultCoreError.invalidCredential }
        var credentialID = Data(count: 32)
        guard credentialID.withUnsafeMutableBytes({ SecRandomCopyBytes(kSecRandomDefault, 32, $0.baseAddress!) }) == errSecSuccess else { throw VaultCoreError.invalidCredential }
        let key = P256.Signing.PrivateKey()
        let point = key.publicKey.x963Representation
        guard point.count == 65, point.first == 4 else { throw VaultCoreError.invalidCredential }
        var keyBytes = portablePKCS8(key)
        defer { keyBytes.resetBytes(in: 0..<keyBytes.count) }

        // Match the existing Android KIYO AAGUID and fixed canonical COSE EC2 ES256 key.
        let product = UUID(uuidString: "3a662a79-e250-47d2-bfc5-6c27cfbc3956")!
        let productBytes = withUnsafeBytes(of: product.uuid) { Data($0) }
        var auth = Data(SHA256.hash(data: Data(verifiedRP.utf8)))
        // UP, UV, BE, AT set; BS intentionally clear. KIYO supports portable
        // encrypted exports but a freshly generated credential is not
        // guaranteed to have an actual independent backup. Never fabricate BS
        // merely to satisfy an OS validator (WebAuthn 3 §6.1.3).
        auth += Data([0x4d, 0, 0, 0, 0]) + productBytes + Data([0, 32]) + credentialID
        var cose = Data([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20])
        cose.append(point.subdata(in: 1..<33))
        cose.append(Data([0x22, 0x58, 0x20]))
        cose.append(point.subdata(in: 33..<65))
        auth.append(cose)
        // CBOR map: fmt:"none", attStmt:{}, authData: byte string.
        guard auth.count < 256 else { throw VaultCoreError.invalidCredential }
        var attestation = Data([0xa3, 0x63])
        attestation.append(Data("fmt".utf8))
        attestation.append(Data([0x64]))
        attestation.append(Data("none".utf8))
        attestation.append(Data([0x67]))
        attestation.append(Data("attStmt".utf8))
        attestation.append(Data([0xa0, 0x68]))
        attestation.append(Data("authData".utf8))
        attestation.append(Data([0x58, UInt8(auth.count)]))
        attestation.append(auth)
        return Registration(credentialID: credentialID, privateKey: encodeBase64URL(keyBytes),
                            userHandle: encodeBase64URL(userHandle), authenticatorData: auth,
                            attestationObject: attestation, publicKey: point)
    }

    static func assertion(privateKey: String, storedRP: String, requestedRP: String, clientDataHash: Data) throws -> Assertion {
        guard storedRP == requestedRP, PasswordCredentialLookup.domain(requestedRP, isURL: false) == requestedRP,
              clientDataHash.count == 32 else { throw VaultCoreError.invalidCredential }
        var auth = Data(SHA256.hash(data: Data(requestedRP.utf8)))
        auth.append(contentsOf: [0x0d, 0, 0, 0, 0])
        var keyBytes = try decodeBase64URL(privateKey, max: 512)
        defer { keyBytes.resetBytes(in: 0..<keyBytes.count) }
        let key = try P256.Signing.PrivateKey(derRepresentation: keyBytes)
        let signature = try key.signature(for: auth + clientDataHash)
        return Assertion(authenticatorData: auth, signature: signature.derRepresentation)
    }
}

// Account mutation and lookup uses the portable Web/Android JSON model. This is
// called only with an authenticated v1 payload; the extension must commit via CAS.
struct NativePasskeyVault {
    struct Match {
        let credentialID: Data
        let userHandle: Data
        let userName: String
        let privateKey: String
    }

    private static func decode(_ data: Data) throws -> [String: Any] {
        guard let vault = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              vault["version"] as? Int == 1, vault["accounts"] is [[String: Any]],
              vault["templates"] is [[String: Any]], vault["metadata"] is [[String: Any]] else { throw VaultCoreError.invalidRecord }
        return vault
    }

    private static func storedPasskeys(_ account: [String: Any]) throws -> [[String: Any]] {
        guard let raw = account["passkeys"] else { return [] }
        guard let rows = raw as? [[String: Any]] else { throw VaultCoreError.invalidRecord }
        return rows
    }

    private static func accountDomain(_ account: [String: Any]) -> String? {
        (account["domain"] as? String).flatMap { PasswordCredentialLookup.domain($0, isURL: false) }
          ?? (account["websiteUrl"] as? String).flatMap { PasswordCredentialLookup.domain($0, isURL: true) }
    }

    private static func accountUsername(_ account: [String: Any]) -> String? {
        let fields = account["fields"] as? [[String: Any]] ?? []
        return fields.first { ["email", "text"].contains($0["type"] as? String ?? "") && !($0["value"] as? String ?? "").isEmpty }?["value"] as? String
    }

    static func find(in data: Data, rp: String, allowed: Set<Data>, requiredUserHandle: Data? = nil) throws -> [Match] {
        guard PasswordCredentialLookup.domain(rp, isURL: false) == rp else { throw VaultCoreError.invalidCredential }
        let vault = try decode(data)
        let accounts = vault["accounts"] as! [[String: Any]]
        var matches = [Match]()
        var seen = Set<Data>()
        for account in accounts where account["autofillEnabled"] as? Bool != false {
            for row in try storedPasskeys(account) where row["rpId"] as? String == rp {
                guard let id = row["id"] as? String,
                      let userHandle = row["userHandle"] as? String,
                      let username = row["userName"] as? String,
                      let privateKey = row["privateKey"] as? String else { throw VaultCoreError.invalidRecord }
                let bytes = try NativePasskeyCore.decodeBase64URL(id, max: 1024)
                let handle = try NativePasskeyCore.decodeBase64URL(userHandle, max: 64)
                guard allowed.isEmpty || allowed.contains(bytes), requiredUserHandle == nil || requiredUserHandle == handle else { continue }
                guard seen.insert(bytes).inserted else { throw VaultCoreError.invalidCredential }
                matches.append(Match(credentialID: bytes, userHandle: handle, userName: username, privateKey: privateKey))
            }
        }
        return matches
    }

    static func registering(in data: Data, rp: String, userName: String, registration: NativePasskeyCore.Registration,
                            excluded: Set<Data>, now: Double) throws -> Data {
        guard PasswordCredentialLookup.domain(rp, isURL: false) == rp,
              !userName.isEmpty, userName.utf8.count <= 1024,
              now.isFinite, registration.authenticatorData.prefix(32) == Data(SHA256.hash(data: Data(rp.utf8))) else { throw VaultCoreError.invalidCredential }
        var vault = try decode(data)
        var accounts = vault["accounts"] as! [[String: Any]]
        // Exclusion is checked even for disabled accounts, not only offered matches.
        for account in accounts {
            for row in try storedPasskeys(account) where row["rpId"] as? String == rp {
                guard let id = row["id"] as? String else { throw VaultCoreError.invalidRecord }
                let bytes = try NativePasskeyCore.decodeBase64URL(id, max: 1024)
                guard !excluded.contains(bytes) else { throw VaultCoreError.duplicateRecord }
                guard bytes != registration.credentialID else { throw VaultCoreError.invalidCredential }
            }
        }
        let passkey: [String: Any] = [
            "id": NativePasskeyCore.encodeBase64URL(registration.credentialID),
            "rpId": rp, "rpName": rp, "userHandle": registration.userHandle,
            "userName": userName, "privateKey": registration.privateKey, "createdAt": now
        ]
        let candidates = accounts.indices.filter { index in
            accountDomain(accounts[index]) == rp && accountUsername(accounts[index]) == userName
        }
        // Do not implicitly enable a disabled account or choose among ambiguous matches.
        guard candidates.count <= 1 else { throw VaultCoreError.invalidCredential }
        if let index = candidates.first {
            guard accounts[index]["autofillEnabled"] as? Bool != false else { throw VaultCoreError.unauthorized }
            accounts[index]["passkeys"] = try storedPasskeys(accounts[index]) + [passkey]
            accounts[index]["updatedAt"] = now
        } else {
            let ids = try accounts.map { account -> Int in
                guard let id = account["id"] as? Int, (0...9_007_199_254_740_990).contains(id) else { throw VaultCoreError.invalidRecord }
                return id
            }
            let id = (ids.max() ?? 0) + 1
            let templates = vault["templates"] as! [[String: Any]]
            let templateID = templates.first { $0["name"] as? String == "로그인" }?["id"] as? String ?? "default-template"
            let fields: [[String: Any]] = [
                ["id": "\(templateID)-1", "label": "아이디/이메일", "type": "email", "value": userName, "order": 1],
                ["id": "\(templateID)-2", "label": "비밀번호", "type": "password", "value": "", "order": 2],
                ["id": "\(templateID)-3", "label": "메모", "type": "textarea", "value": "", "order": 3]
            ]
            accounts.append(["id": id, "templateId": templateID, "title": rp, "tags": [String](), "favorite": false,
                             "fields": fields, "createdAt": now, "updatedAt": now, "domain": rp,
                             "websiteUrl": "https://" + rp, "passkeys": [passkey]])
        }
        vault["accounts"] = accounts
        vault["updatedAt"] = now
        return try JSONSerialization.data(withJSONObject: vault, options: [.sortedKeys])
    }

    // PIN authentication is mandatory; plaintext never leaves the native extension.
    // The caller must check provider opt-in again before invoking this CAS write.
    static func commitRegistration(store: VaultStore, selected: VersionedVault, pin: String,
                                   rp: String, userName: String, registration: NativePasskeyCore.Registration,
                                   excluded: Set<Data>, now: Double, stillAuthorized: () -> Bool) throws -> VersionedVault {
        guard selected.record.encrypted else { throw VaultCoreError.unauthorized }
        let envelope = try VaultEnvelope(data: Data(selected.record.fileData.utf8))
        let updated = try envelope.updating(pin: pin) { plaintext in
            try registering(in: plaintext, rp: rp, userName: userName, registration: registration, excluded: excluded, now: now)
        }
        var record = selected.record
        record.fileData = String(decoding: updated, as: UTF8.self)
        record.updatedAt = now
        guard stillAuthorized() else { throw VaultCoreError.unauthorized }
        let written = try store.put(record, expectedRevision: selected.revision)
        guard let persisted = try store.get(record.id), persisted == written else { throw VaultCoreError.staleRevision }
        return written
    }
}