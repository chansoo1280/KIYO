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

}
