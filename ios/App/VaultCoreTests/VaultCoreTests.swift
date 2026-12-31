import XCTest
import CryptoKit

final class VaultCoreTests: XCTestCase {
    private func temporaryDirectory() -> URL {
        FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    }
    private func plainRecord(_ name: String = "fixture.json") -> VaultRecord {
        VaultRecord(id: name, fileName: name, fileData: #"{"version":1,"accounts":[{"id":1,"fields":[{"type":"password","value":"synthetic-only"}]}]}"#, encrypted: false, salt: nil, createdAt: 1, updatedAt: 1)
    }

    func testDeviceEncryptedStorageAndReadAfterRecreation() throws {
        let dir = temporaryDirectory()
        defer { try? FileManager.default.removeItem(at: dir) }
        let key = SymmetricKey(size: .bits256)
        let first = VaultStore(directory: dir, shared: false, keyProvider: { _ in key })
        let original = try first.put(plainRecord(), expectedRevision: nil)
        let second = VaultStore(directory: dir, shared: false, keyProvider: { _ in key })
        XCTAssertEqual(try second.get("fixture.json"), original)
        let written = try Data(contentsOf: dir.appendingPathComponent("vault-records.aes"))
        XCTAssertNil(written.range(of: Data("synthetic-only".utf8)))
        XCTAssertThrowsError(try VaultStore(directory: dir, shared: false, keyProvider: { _ in SymmetricKey(size: .bits256) }).list())
    }

    func testConcurrentWritersCannotOverwriteAndRenameIsAtomic() throws {
        let dir = temporaryDirectory()
        defer { try? FileManager.default.removeItem(at: dir) }
        let key = SymmetricKey(size: .bits256)
        let app = VaultStore(directory: dir, shared: false, keyProvider: { _ in key })
        let extensionProcess = VaultStore(directory: dir, shared: false, keyProvider: { _ in key })
        let first = try app.put(plainRecord(), expectedRevision: nil)
        var edited = first.record
        edited.updatedAt = 2
        let actual = try extensionProcess.put(edited, expectedRevision: first.revision)
        XCTAssertThrowsError(try app.put(first.record, expectedRevision: first.revision))
        XCTAssertThrowsError(try app.remove(first.record.id, expectedRevision: first.revision))
        let renamed = try app.rename(first.record.id, to: "renamed.json", expectedRevision: actual.revision)
        XCTAssertNil(try extensionProcess.get(first.record.id))
        XCTAssertEqual(try extensionProcess.get("renamed.json"), renamed)
    }

    func testSharedDirectoryRejectsUnencryptedAndPlainPasskeys() throws {
        let dir = temporaryDirectory()
        defer { try? FileManager.default.removeItem(at: dir) }
        let key = SymmetricKey(size: .bits256)
        let shared = VaultStore(directory: dir, shared: true, keyProvider: { _ in key })
        XCTAssertThrowsError(try shared.put(plainRecord(), expectedRevision: nil))
        let local = VaultStore(directory: dir, shared: false, keyProvider: { _ in key })
        var plain = plainRecord()
        plain.fileData = #"{"version":1,"accounts":[{"passkeys":[{"privateKey":"test"}]}]}"#
        XCTAssertThrowsError(try local.put(plain, expectedRevision: nil))
    }

    func testDomainMatchingNeverReturnsOtherDomainOrDisabledAccount() throws {
        let data = Data(#"{"version":1,"accounts":[{"domain":"example.com","fields":[{"type":"text","value":"alice","order":0},{"type":"password","value":"synthetic","order":1}]},{"domain":"example.com.evil.test","fields":[{"type":"text","value":"bad"},{"type":"password","value":"bad"}]},{"domain":"example.com","autofillEnabled":false,"fields":[{"type":"text","value":"disabled"},{"type":"password","value":"bad"}]}]}"#.utf8)
        XCTAssertEqual(try PasswordCredentialLookup.find(in: data, domains: ["example.com"]), [.init(username:"alice", password:"synthetic", domain:"example.com")])
        XCTAssertTrue(try PasswordCredentialLookup.find(in: data, domains: ["other.test"]).isEmpty)
        XCTAssertNil(PasswordCredentialLookup.domain("https://user@example.com", isURL: true))
    }

    func testExistingWebCryptoVaultEnvelopeCompatibility() throws {
        let data = Data(#"{"version":1,"encrypted":true,"salt":"AQEBAQEBAQEBAQEBAQEBAQ==","iv":"AgICAgICAgICAgIC","ciphertext":"qKjYQ7uxUXodn7w+fBqs2FTMXP6Xqh6HpxsSzHa0DkJWLt3RBqvNevq4sYKipAnj6LcU3QR2WexU/mp7pjLXzm6iAf6VPkp970i/zpUGNqJn7ZCpen/g+LeejuEvTGEiuvaA3HSCCuqShgofeaAFYg=="}"#.utf8)
        let envelope = try VaultEnvelope(data: data)
        let content = try envelope.open(pin: "184726")
        let json = try XCTUnwrap(JSONSerialization.jsonObject(with: content) as? [String: Any])
        XCTAssertEqual(json["fileName"] as? String, "fixture.json")
        XCTAssertThrowsError(try envelope.open(pin: "0000"))
    }

    func testPortablePasskeyPKCS8AssertionAndRPRejection() throws {
        let privateKey = "MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgplLuaOoPU5Xno3UkM4RUZOxzS_PF6_eOiq5Sb3sM-dahRANCAASResbH-Ex1lE9d9m-YvAxIcEtLXB00POvCqsnuroyHZ2jxSwWM92XGPmKRLCPV9OVcFbIN5uL-BaB12Nv4fo6L"
        let x = try NativePasskeyCore.decodeBase64URL("kXrGx_hMdZRPXfZvmLwMSHBLS1wdNDzrwqrJ7q6Mh2c", max: 32)
        let y = try NativePasskeyCore.decodeBase64URL("aPFLBYz3ZcY-YpEsI9X05VwVsg3m4v4FoHXY2_h-jos", max: 32)
        let publicKey = try P256.Signing.PublicKey(x963Representation: Data([4]) + x + y)
        let hash = Data(repeating: 0x37, count: 32)
        let result = try NativePasskeyCore.assertion(privateKey: privateKey, storedRP: "example.test", requestedRP: "example.test", clientDataHash: hash)
        XCTAssertEqual(result.authenticatorData, Data(SHA256.hash(data: Data("example.test".utf8))) + Data([0x0d,0,0,0,0]))
        let signature = try P256.Signing.ECDSASignature(derRepresentation: result.signature)
        XCTAssertTrue(publicKey.isValidSignature(signature, for: result.authenticatorData + hash))
        XCTAssertFalse(publicKey.isValidSignature(signature, for: result.authenticatorData + Data(repeating: 0, count: 32)))
        XCTAssertThrowsError(try NativePasskeyCore.assertion(privateKey: privateKey, storedRP: "example.test", requestedRP: "attacker.test", clientDataHash: hash))
    }


    func testRealSimulatorKeychainRoundTripAndRemoval() throws {
        let chain = KiyoKeychain(service: "kiyo.synthetic.test." + UUID().uuidString)
        let value = Data(repeating: 0x51, count: 32)
        defer { try? chain.remove("test-record") }
        XCTAssertNil(try chain.read("test-record"))
        try chain.write(value, account: "test-record")
        XCTAssertEqual(try chain.read("test-record"), value)
        XCTAssertEqual(try chain.accounts(), ["test-record"])
        try chain.write(Data(repeating: 0x52, count: 32), account: "test-record")
        XCTAssertEqual(try chain.read("test-record"), Data(repeating: 0x52, count: 32))
        try chain.remove("test-record")
        XCTAssertNil(try chain.read("test-record"))
    }

    func testSimultaneousWritersHaveExactlyOneWinner() throws {
        let dir = temporaryDirectory()
        defer { try? FileManager.default.removeItem(at: dir) }
        let key = SymmetricKey(size: .bits256)
        let initial = VaultStore(directory: dir, shared: false, keyProvider: { _ in key })
        let first = try initial.put(plainRecord(), expectedRevision: nil)
        let collectorLock = NSLock()
        var winners = 0
        var stale = 0
        var unexpected = 0
        DispatchQueue.concurrentPerform(iterations: 8) { index in
            let store = VaultStore(directory: dir, shared: false, keyProvider: { _ in key })
            var edited = first.record
            edited.updatedAt = Double(index + 10)
            do {
                _ = try store.put(edited, expectedRevision: first.revision)
                collectorLock.lock(); winners += 1; collectorLock.unlock()
            } catch VaultCoreError.staleRevision {
                collectorLock.lock(); stale += 1; collectorLock.unlock()
            } catch {
                collectorLock.lock(); unexpected += 1; collectorLock.unlock()
            }
        }
        XCTAssertEqual(winners, 1)
        XCTAssertEqual(stale, 7)
        XCTAssertEqual(unexpected, 0)
        XCTAssertNotEqual(try initial.get(first.record.id)?.revision, first.revision)
    }

    private func encryptedBackup(_ marker: UInt8) throws -> Data {
        let key = SymmetricKey(size: .bits256)
        let nonce = try AES.GCM.Nonce(data: Data(repeating: marker, count: 12))
        let payload = Data("synthetic-generation-\(marker)".utf8)
        let box = try AES.GCM.seal(payload, using: key, nonce: nonce)
        return try JSONSerialization.data(withJSONObject: [
            "version": 2, "encrypted": true, "protection": "pin+backup-password",
            "kdf": ["name": "PBKDF2", "hash": "SHA-256", "iterations": 600_000],
            "salt": Data(repeating: marker, count: 16).base64EncodedString(),
            "iv": Data(repeating: marker, count: 12).base64EncodedString(),
            "ciphertext": (box.ciphertext + box.tag).base64EncodedString(),
        ], options: [.sortedKeys])
    }

    func testActualBackupFileRotationAndInvalidWriteLeavesHistoryIntact() throws {
        let dir = temporaryDirectory()
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }
        let first = try encryptedBackup(1)
        let second = try encryptedBackup(2)
        let third = try encryptedBackup(3)
        let fourth = try encryptedBackup(4)
        for data in [first, second, third, fourth] {
            try EncryptedBackupFiles.write(data, named: "fixture.json", to: dir, rotate: true)
        }
        let current = dir.appendingPathComponent("fixture.json")
        let prev1 = dir.appendingPathComponent("fixture.prev1.json")
        let prev2 = dir.appendingPathComponent("fixture.prev2.json")
        XCTAssertEqual(try Data(contentsOf: current), fourth)
        XCTAssertEqual(try Data(contentsOf: prev1), third)
        XCTAssertEqual(try Data(contentsOf: prev2), second)
        XCTAssertEqual(Set(try FileManager.default.contentsOfDirectory(atPath: dir.path)), Set(["fixture.json", "fixture.prev1.json", "fixture.prev2.json"]))
        XCTAssertThrowsError(try EncryptedBackupFiles.write(Data("{\"secret\":\"synthetic\"}".utf8), named: "fixture.json", to: dir, rotate: true))
        XCTAssertThrowsError(try EncryptedBackupFiles.write(first, named: "../outside.json", to: dir, rotate: true))
        XCTAssertEqual(try Data(contentsOf: current), fourth)
        XCTAssertEqual(try Data(contentsOf: prev1), third)
        XCTAssertEqual(try Data(contentsOf: prev2), second)
        // If a different app replaced a generation with plaintext, fail closed.
        try Data("synthetic-not-an-envelope".utf8).write(to: prev1)
        XCTAssertThrowsError(try EncryptedBackupFiles.write(first, named: "fixture.json", to: dir, rotate: true))
        XCTAssertEqual(try Data(contentsOf: prev2), second)
    }

    func testProviderPINAttemptLimitPersistsAndExpires() throws {
        let suite = "kiyo.synthetic.provider.attempts." + UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let limiter = ProviderPINLimiter(defaults: defaults)
        let now = Date(timeIntervalSince1970: 1000)
        XCTAssertTrue(limiter.canAttempt(now: now))
        for _ in 0..<8 { limiter.failed(now: now) }
        XCTAssertFalse(ProviderPINLimiter(defaults: defaults).canAttempt(now: now))
        XCTAssertTrue(limiter.canAttempt(now: now.addingTimeInterval(86_400)))
        limiter.reset()
        XCTAssertTrue(limiter.canAttempt(now: now))
    }
}