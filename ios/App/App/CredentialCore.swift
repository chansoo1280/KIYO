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

    // Called only after explicit user verification in eventual provider wiring.
    // In this stage this core is tested but the OS passkey capability is not advertised.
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
