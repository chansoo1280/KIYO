import Foundation
import CryptoKit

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
