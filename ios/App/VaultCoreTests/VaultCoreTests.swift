import XCTest
import CryptoKit

final class VaultCoreTests: XCTestCase {
    private func temporaryDirectory() -> URL {
        FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    }
    private func plainRecord(_ name: String = "fixture.json") -> VaultRecord {
        VaultRecord(id: name, fileName: name, fileData: #"{"version":1,"accounts":[{"id":1,"fields":[{"type":"password","value":"synthetic-only"}]}]}"#, encrypted: false, salt: nil, createdAt: 1, updatedAt: 1)
    }

    func testOSPasskeysDefaultDeniedAndDiagnosticRequiresEveryFlag() {
        XCTAssertFalse(NativePasskeyAvailability.isEnabled(simulator: true, info: [:]))
        let capabilities: [String: Any] = ["ProvidesPasskeys": true]
        let experimental: [String: Any] = [
            "KiyoSimulatorPasskeysEnabled": true,
            "KiyoProviderSimulatorOnly": true,
            "KiyoSharedVaultEnabled": true,
            "ASCredentialProviderExtensionCapabilities": capabilities,
            "NSExtension": [
                "NSExtensionAttributes": ["ASCredentialProviderExtensionCapabilities": capabilities]
            ]
        ]
        XCTAssertTrue(NativePasskeyAvailability.isEnabled(simulator: true, info: experimental))
        XCTAssertFalse(NativePasskeyAvailability.isEnabled(simulator: false, info: experimental), "Never enable on a physical device")
        for flag in ["KiyoSimulatorPasskeysEnabled", "KiyoProviderSimulatorOnly", "KiyoSharedVaultEnabled"] {
            var denied = experimental
            denied[flag] = false
            XCTAssertFalse(NativePasskeyAvailability.isEnabled(simulator: true, info: denied))
        }
        for key in ["ASCredentialProviderExtensionCapabilities", "NSExtension"] {
            var denied = experimental
            denied.removeValue(forKey: key)
            XCTAssertFalse(NativePasskeyAvailability.isEnabled(simulator: true, info: denied))
        }
        var denied = experimental
        denied["ASCredentialProviderExtensionCapabilities"] = ["ProvidesPasskeys": false]
        XCTAssertFalse(NativePasskeyAvailability.isEnabled(simulator: true, info: denied))
        denied = experimental
        denied["NSExtension"] = ["NSExtensionAttributes": ["ASCredentialProviderExtensionCapabilities": ["ProvidesPasskeys": false]]]
        XCTAssertFalse(NativePasskeyAvailability.isEnabled(simulator: true, info: denied))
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

    func testMetadataReadsKeepEncryptedStoreIntegrityAndOmitPayload() throws {
        let dir = temporaryDirectory()
        defer { try? FileManager.default.removeItem(at: dir) }
        let key = SymmetricKey(size: .bits256)
        let store = VaultStore(directory: dir, shared: false, keyProvider: { _ in key })
        XCTAssertFalse(try store.hasFiles())
        XCTAssertEqual(try store.listMetadata(), [])
        let row = try store.put(plainRecord(), expectedRevision: nil)
        XCTAssertTrue(try store.hasFiles())
        let metadata = try store.listMetadata()
        XCTAssertEqual(metadata, [VaultListItem(id: row.record.id, fileName: row.record.fileName, encrypted: false)])
        let encoded = try JSONEncoder().encode(metadata)
        XCTAssertNil(encoded.range(of: Data("synthetic-only".utf8)))
        XCTAssertNil(encoded.range(of: Data("revision".utf8)))
        let inaccessible = VaultStore(directory: dir, shared: false, keyProvider: { _ in SymmetricKey(size: .bits256) })
        XCTAssertThrowsError(try inaccessible.listMetadata())
        XCTAssertThrowsError(try inaccessible.hasFiles())
        XCTAssertEqual(try store.get(row.record.id), row)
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


    func testNativePasskeyRegistrationPortableEnvelopeAndCAS() throws {
        let existing = Data(#"{"version":1,"encrypted":true,"salt":"AQEBAQEBAQEBAQEBAQEBAQ==","iv":"AgICAgICAgICAgIC","ciphertext":"qKjYQ7uxUXodn7w+fBqs2FTMXP6Xqh6HpxsSzHa0DkJWLt3RBqvNevq4sYKipAnj6LcU3QR2WexU/mp7pjLXzm6iAf6VPkp970i/zpUGNqJn7ZCpen/g+LeejuEvTGEiuvaA3HSCCuqShgofeaAFYg=="}"#.utf8)
        let envelope = try VaultEnvelope(data: existing)
        let rp = "localhost"
        let handle = Data([1, 2, 3, 4, 5])
        let hash = Data(repeating: 0x37, count: 32)
        let generated = try NativePasskeyCore.registration(verifiedRP: rp, userHandle: handle, clientDataHash: hash, supportsES256: true)
        XCTAssertEqual(generated.credentialID.count, 32)
        XCTAssertEqual(generated.authenticatorData.prefix(37), Data(SHA256.hash(data: Data(rp.utf8))) + Data([0x4d, 0, 0, 0, 0]))
        XCTAssertEqual(generated.authenticatorData.subdata(in: 55..<87), generated.credentialID)
        XCTAssertTrue(generated.attestationObject.suffix(generated.authenticatorData.count) == generated.authenticatorData)
        XCTAssertThrowsError(try NativePasskeyCore.registration(verifiedRP: rp, userHandle: handle, clientDataHash: hash, supportsES256: false))
        XCTAssertThrowsError(try NativePasskeyCore.registration(verifiedRP: "https://localhost", userHandle: handle, clientDataHash: hash, supportsES256: true))
        XCTAssertThrowsError(try NativePasskeyCore.registration(verifiedRP: rp, userHandle: Data(), clientDataHash: hash, supportsES256: true))

        // A newly generated portable key must sign using the same assertion path.
        let assertion = try NativePasskeyCore.assertion(privateKey: generated.privateKey, storedRP: rp, requestedRP: rp, clientDataHash: hash)
        let publicKey = try P256.Signing.PublicKey(x963Representation: generated.publicKey)
        XCTAssertTrue(publicKey.isValidSignature(try P256.Signing.ECDSASignature(derRepresentation: assertion.signature), for: assertion.authenticatorData + hash))

        var invoked = false
        XCTAssertThrowsError(try envelope.updating(pin: "0000") { data in invoked = true; return data })
        XCTAssertFalse(invoked, "Unverified PIN must never reach a mutation")
        let resealed = try envelope.updating(pin: "184726") { plaintext in
            var value = try XCTUnwrap(JSONSerialization.jsonObject(with: plaintext) as? [String: Any])
            value["syntheticInteroperabilityPasskey"] = generated.privateKey
            return try JSONSerialization.data(withJSONObject: value, options: [.sortedKeys])
        }
        let updatedEnvelope = try VaultEnvelope(data: resealed)
        XCTAssertEqual(updatedEnvelope.salt, envelope.salt)
        XCTAssertNotEqual(updatedEnvelope.iv, envelope.iv)
        let updated = try XCTUnwrap(JSONSerialization.jsonObject(with: updatedEnvelope.open(pin: "184726")) as? [String: Any])
        XCTAssertEqual(updated["fileName"] as? String, "fixture.json")
        XCTAssertEqual(updated["syntheticInteroperabilityPasskey"] as? String, generated.privateKey)
        XCTAssertThrowsError(try updatedEnvelope.open(pin: "0000"))

        let dir = temporaryDirectory()
        defer { try? FileManager.default.removeItem(at: dir) }
        let key = SymmetricKey(size: .bits256)
        let store = VaultStore(directory: dir, shared: true, keyProvider: { _ in key })
        var record = VaultRecord(id: "fixture.json", fileName: "fixture.json", fileData: String(decoding: existing, as: UTF8.self), encrypted: true, salt: envelope.salt, createdAt: 1, updatedAt: 1)
        let first = try store.put(record, expectedRevision: nil)
        record.fileData = String(decoding: resealed, as: UTF8.self)
        record.updatedAt = 2
        let written = try store.put(record, expectedRevision: first.revision)
        XCTAssertNotEqual(first.revision, written.revision)
        XCTAssertThrowsError(try store.put(first.record, expectedRevision: first.revision))
        let onDisk = try Data(contentsOf: dir.appendingPathComponent("vault-records.aes"))
        XCTAssertNil(onDisk.range(of: Data(generated.privateKey.utf8)))
        // Actual native registration persists the portable AccountPasskey model
        // only after PIN and revision verification, and fails closed on revoke.
        XCTAssertThrowsError(try NativePasskeyVault.commitRegistration(store: store, selected: written, pin: "0000", rp: rp, userName: "fixture", registration: generated, excluded: [], now: 3, stillAuthorized: { true }))
        XCTAssertThrowsError(try NativePasskeyVault.commitRegistration(store: store, selected: written, pin: "184726", rp: rp, userName: "fixture", registration: generated, excluded: [], now: 3, stillAuthorized: { false }))
        XCTAssertThrowsError(try NativePasskeyVault.commitRegistration(store: store, selected: first, pin: "184726", rp: rp, userName: "fixture", registration: generated, excluded: [], now: 3, stillAuthorized: { true }))
        XCTAssertEqual(try store.get(record.id), written)
        let saved = try NativePasskeyVault.commitRegistration(store: store, selected: written, pin: "184726", rp: rp, userName: "fixture", registration: generated, excluded: [], now: 3, stillAuthorized: { true })
        let savedData = try VaultEnvelope(data: Data(saved.record.fileData.utf8)).open(pin: "184726")
        XCTAssertEqual(try NativePasskeyVault.find(in: savedData, rp: rp, allowed: [generated.credentialID]).first?.privateKey, generated.privateKey)

        #if targetEnvironment(simulator)
        // This disposable synthetic fixture contains the key only INSIDE the PIN-encrypted
        // envelope. CI reads and deletes it locally for independent WebCrypto interop.
        let fixture = try JSONSerialization.data(withJSONObject: [
            "envelope": String(decoding: resealed, as: UTF8.self),
            "publicKey": generated.publicKey.base64EncodedString(),
            "credentialID": generated.credentialID.base64EncodedString(),
            "registrationAuthData": generated.authenticatorData.base64EncodedString(),
            "attestation": generated.attestationObject.base64EncodedString(),
            "assertionAuthData": assertion.authenticatorData.base64EncodedString(),
            "signature": assertion.signature.base64EncodedString(),
            "clientDataHash": hash.base64EncodedString()
        ])
        let output = FileManager.default.temporaryDirectory.appendingPathComponent("kiyo-synthetic-passkey-interop.json")
        try fixture.write(to: output, options: [.atomic, .completeFileProtection])
        #endif
    }

    func testPasskeyVaultFiltersExactRPHandlesAndExclusions() throws {
        let account = #"{"version":1,"fileName":"fixture.json","updatedAt":1,"templates":[{"id":"login-template","name":"로그인"}],"metadata":[],"accounts":[{"id":1,"domain":"example.test","fields":[{"type":"email","value":"fixture@example.invalid"},{"type":"password","value":"keep-me"}]}]}"#
        let first = try NativePasskeyCore.registration(verifiedRP: "example.test", userHandle: Data([1, 2]), clientDataHash: Data(repeating: 7, count: 32), supportsES256: true)
        let changed = try NativePasskeyVault.registering(in: Data(account.utf8), rp: "example.test", userName: "fixture@example.invalid", registration: first, excluded: [], now: 2)
        let matches = try NativePasskeyVault.find(in: changed, rp: "example.test", allowed: [first.credentialID], requiredUserHandle: Data([1, 2]))
        XCTAssertEqual(matches.count, 1)
        XCTAssertEqual(matches.first?.privateKey, first.privateKey)
        XCTAssertTrue(try NativePasskeyVault.find(in: changed, rp: "example.test.evil.test", allowed: []).isEmpty)
        XCTAssertTrue(try NativePasskeyVault.find(in: changed, rp: "example.test", allowed: [Data([0])]).isEmpty)
        XCTAssertTrue(try NativePasskeyVault.find(in: changed, rp: "example.test", allowed: [], requiredUserHandle: Data([9])).isEmpty)
        XCTAssertTrue(String(decoding: changed, as: UTF8.self).contains("keep-me"))
        let second = try NativePasskeyCore.registration(verifiedRP: "example.test", userHandle: Data([1, 2]), clientDataHash: Data(repeating: 7, count: 32), supportsES256: true)
        XCTAssertThrowsError(try NativePasskeyVault.registering(in: changed, rp: "example.test", userName: "fixture@example.invalid", registration: second, excluded: [first.credentialID], now: 3))
        var disabled = try XCTUnwrap(JSONSerialization.jsonObject(with: changed) as? [String: Any])
        var disabledAccounts = try XCTUnwrap(disabled["accounts"] as? [[String: Any]])
        disabledAccounts[0]["autofillEnabled"] = false
        disabled["accounts"] = disabledAccounts
        let disabledData = try JSONSerialization.data(withJSONObject: disabled)
        XCTAssertTrue(try NativePasskeyVault.find(in: disabledData, rp: "example.test", allowed: []).isEmpty)
        XCTAssertThrowsError(try NativePasskeyVault.registering(in: disabledData, rp: "example.test", userName: "fixture@example.invalid", registration: second, excluded: [], now: 3))
        let newAccount = try NativePasskeyVault.registering(in: changed, rp: "example.test", userName: "second@example.invalid", registration: second, excluded: [], now: 4)
        let json = try XCTUnwrap(JSONSerialization.jsonObject(with: newAccount) as? [String: Any])
        let rows = try XCTUnwrap(json["accounts"] as? [[String: Any]])
        XCTAssertEqual(rows.count, 2)
        XCTAssertEqual(rows[1]["templateId"] as? String, "login-template")
        XCTAssertEqual(rows[1]["id"] as? Int, 2)
        XCTAssertEqual((rows[1]["fields"] as? [[String: Any]])?.first?["id"] as? String, "login-template-1")
        XCTAssertEqual(try NativePasskeyVault.find(in: newAccount, rp: "example.test", allowed: []).count, 2)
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