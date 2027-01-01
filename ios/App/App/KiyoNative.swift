import UIKit
import AuthenticationServices
import Capacitor
import LocalAuthentication
import Security
import UniformTypeIdentifiers
import WebKit

@objc(KiyoVaultStorePlugin)
public class KiyoVaultStorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "KiyoVaultStorePlugin"
    public let jsName = "KiyoVaultStore"
    public let pluginMethods: [CAPPluginMethod] = ["listMetadata", "hasFiles", "get", "put", "rename", "remove"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)! }
    private let queue = DispatchQueue(label: "kiyo.vault")
    private func run(_ call: CAPPluginCall, _ operation: @escaping (VaultStore) throws -> [String: Any]) {
        queue.async {
            do { call.resolve(try operation(VaultStore.applicationStore())) }
            catch VaultCoreError.staleRevision { call.reject("VAULT_CHANGED") }
            catch VaultCoreError.duplicateRecord { call.reject("FILE_ALREADY_EXISTS") }
            catch VaultCoreError.missingRecord { call.reject("FILE_NOT_FOUND") }
            catch { call.reject("VAULT_STORAGE_FAILED") }
        }
    }
    private func object<T: Encodable>(_ value: T) throws -> Any {
        try JSONSerialization.jsonObject(with: JSONEncoder().encode(value))
    }
    @objc func listMetadata(_ call: CAPPluginCall) { run(call) { ["records": try self.object($0.listMetadata())] } }
    @objc func hasFiles(_ call: CAPPluginCall) { run(call) { ["hasFiles": try $0.hasFiles()] } }
    @objc func get(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.reject("INVALID_RECORD"); return }
        run(call) { store in
            guard let record = try store.get(id) else { return ["record": NSNull()] }
            return ["record": try self.object(record)]
        }
    }
    @objc func put(_ call: CAPPluginCall) {
        guard let input = call.getString("record"), let bytes = input.data(using: .utf8),
              let record = try? JSONDecoder().decode(VaultRecord.self, from: bytes) else { call.reject("INVALID_RECORD"); return }
        run(call) { ["value": try self.object($0.put(record, expectedRevision: call.getString("revision")))] }
    }
    @objc func rename(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let name = call.getString("name"),
              let rev = call.getString("revision") else { call.reject("INVALID_RECORD"); return }
        run(call) { ["value": try self.object($0.rename(id, to: name, expectedRevision: rev))] }
    }
    @objc func remove(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let rev = call.getString("revision") else { call.reject("INVALID_RECORD"); return }
        run(call) { try $0.remove(id, expectedRevision: rev); return [:] }
    }
}

@objc(KiyoSecureKeyPlugin)
public class KiyoSecureKeyPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "KiyoSecureKeyPlugin"
    public let jsName = "KiyoSecureKey"
    public let pluginMethods: [CAPPluginMethod] = ["storeKey", "unlockKeyWithBiometric", "deleteKey", "hasKey", "isBiometryAvailable"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)! }
    private let chain = KiyoKeychain(service: "kiyo.biometric")
    private let account = "vault-key"

    @objc func isBiometryAvailable(_ call: CAPPluginCall) {
        let context = LAContext()
        var error: NSError?
        let available = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
        let type = context.biometryType == .faceID ? "face" : context.biometryType == .touchID ? "fingerprint" : "none"
        call.resolve(["available": available, "type": available ? type : "none"])
    }

    @objc func hasKey(_ call: CAPPluginCall) {
        var q = chain.query(account)
        q[kSecReturnAttributes as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        let context = LAContext()
        context.interactionNotAllowed = true
        q[kSecUseAuthenticationContext as String] = context
        var result: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &result)
        call.resolve(["exists": status == errSecSuccess || status == errSecInteractionNotAllowed])
    }

    @objc func storeKey(_ call: CAPPluginCall) {
        guard let encoded = call.getString("key"), let bytes = Data(base64Encoded: encoded), bytes.count == 32 else {
            call.reject("INVALID_KEY"); return
        }
        let context = LAContext()
        context.localizedFallbackTitle = ""
        var error: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else { call.reject("BIOMETRY_UNAVAILABLE"); return }
        context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "볼트의 생체인증 잠금 해제를 설정합니다.") { success, _ in
            guard success,
                  let control = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly,
                                                               .biometryCurrentSet, nil) else { call.reject("BIOMETRY_REQUIRED"); return }
            do { try self.chain.write(bytes, account: self.account, accessControl: control); call.resolve() }
            catch { call.reject("KEY_STORAGE_FAILED") }
        }
    }

    @objc func unlockKeyWithBiometric(_ call: CAPPluginCall) {
        DispatchQueue.global(qos: .userInitiated).async {
            let context = LAContext()
            context.localizedReason = "볼트의 잠금을 해제합니다."
            context.localizedFallbackTitle = ""
            do {
                guard let key = try self.chain.read(self.account, context: context), key.count == 32 else {
                    call.reject("BIOMETRIC_KEY_MISSING"); return
                }
                call.resolve(["key": key.base64EncodedString()])
            } catch { call.reject("BIOMETRY_REQUIRED") }
        }
    }

    @objc func deleteKey(_ call: CAPPluginCall) {
        do { try chain.remove(account); call.resolve() } catch { call.reject("KEY_DELETE_FAILED") }
    }
}

@objc(KiyoBackupSecretPlugin)
public class KiyoBackupSecretPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "KiyoBackupSecretPlugin"
    public let jsName = "KiyoBackupSecret"
    public let pluginMethods: [CAPPluginMethod] = ["set", "get", "remove", "removeByPrefix"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)! }
    private let chain = KiyoKeychain(service: "kiyo.backup")
    @objc func set(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), let value = call.getString("value") else { call.reject("INVALID_SECRET"); return }
        do { try chain.write(Data(value.utf8), account: name); call.resolve() } catch { call.reject("SECRET_STORAGE_FAILED") }
    }
    @objc func get(_ call: CAPPluginCall) {
        guard let name = call.getString("name") else { call.reject("INVALID_SECRET"); return }
        do {
            if let value = try chain.read(name), let text = String(data: value, encoding: .utf8) { call.resolve(["value": text]) }
            else { call.resolve(["value": NSNull()]) }
        } catch { call.reject("SECRET_READ_FAILED") }
    }
    @objc func remove(_ call: CAPPluginCall) {
        guard let name = call.getString("name") else { call.reject("INVALID_SECRET"); return }
        do { try chain.remove(name); call.resolve() } catch { call.reject("SECRET_DELETE_FAILED") }
    }
    @objc func removeByPrefix(_ call: CAPPluginCall) {
        guard let prefix = call.getString("prefix"), !prefix.isEmpty else { call.reject("INVALID_SECRET"); return }
        do { for name in try chain.accounts() where name.hasPrefix(prefix) { try chain.remove(name) }; call.resolve() }
        catch { call.reject("SECRET_DELETE_FAILED") }
    }
}

@objc(KiyoClipboardPlugin)
public class KiyoClipboardPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "KiyoClipboardPlugin"
    public let jsName = "KiyoClipboard"
    public let pluginMethods: [CAPPluginMethod] = ["copy", "clear"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)! }
    private var ownedChange: Int?
    @objc func copy(_ call: CAPPluginCall) {
        guard let text = call.getString("text") else { call.reject("INVALID_TEXT"); return }
        DispatchQueue.main.async {
            let seconds = min(max(call.getInt("clearAfterSeconds") ?? 30, 1), 30)
            let pasteboard = UIPasteboard.general
            pasteboard.setItems([[UTType.utf8PlainText.identifier: text]],
                                options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(TimeInterval(seconds))])
            self.ownedChange = pasteboard.changeCount
            call.resolve(["keyboardKeepsHistory": false])
        }
    }
    @objc func clear(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let pasteboard = UIPasteboard.general
            if self.ownedChange == pasteboard.changeCount { pasteboard.items = [] }
            self.ownedChange = nil
            call.resolve()
        }
    }
}

@objc(KiyoSupportPlugin)
public class KiyoSupportPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "KiyoSupportPlugin"
    public let jsName = "KiyoSupport"
    public let pluginMethods: [CAPPluginMethod] = ["getEnvironment", "sendReport"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)! }
    @objc func getEnvironment(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["androidVersion": "iOS " + UIDevice.current.systemVersion, "model": UIDevice.current.model, "webViewVersion": "WKWebView"])
        }
    }
    @objc func sendReport(_ call: CAPPluginCall) {
        guard let body = call.getString("body"), let title = call.getString("subject") else { call.reject("INVALID_REPORT"); return }
        DispatchQueue.main.async {
            guard let controller = self.bridge?.viewController else { call.reject("SHARE_UNAVAILABLE"); return }
            let share = UIActivityViewController(activityItems: [title + "\n" + body], applicationActivities: nil)
            share.popoverPresentationController?.sourceView = controller.view
            share.popoverPresentationController?.sourceRect = controller.view.bounds
            share.completionWithItemsHandler = { _, completed, _, _ in
                if completed { call.resolve(["method": "share"]) } else { call.reject("CANCELLED") }
            }
            controller.present(share, animated: true)
        }
    }
}

// Explicitly simulator-only integration. It is not available in the default app,
// never exports identities to the OS store, and never accepts a plaintext vault.
@objc(KiyoIOSProviderPlugin)
public class KiyoIOSProviderPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "KiyoIOSProviderPlugin"
    public let jsName = "KiyoIOSProvider"
    public let pluginMethods: [CAPPluginMethod] = ["getStatus", "enable", "disable", "openSettings", "requestSystemEnable"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)! }
    private var group: UserDefaults? {
        #if targetEnvironment(simulator)
        guard Bundle.main.object(forInfoDictionaryKey: "KiyoProviderSimulatorOnly") as? Bool == true,
              Bundle.main.object(forInfoDictionaryKey: "KiyoSharedVaultEnabled") as? Bool == true,
              let name = Bundle.main.object(forInfoDictionaryKey: "KiyoAppGroup") as? String,
              FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: name) != nil else { return nil }
        return UserDefaults(suiteName: name)
        #else
        return nil
        #endif
    }
    @objc func getStatus(_ call: CAPPluginCall) {
        guard let group else { call.resolve(["available": false, "enabled": false, "osEnabled": false]); return }
        ASCredentialIdentityStore.shared.getState { state in
            call.resolve(["available": true, "enabled": (group.bool(forKey: "passwordProviderEnabled") && group.string(forKey: "passwordProviderVault") == call.getString("name")), "osEnabled": state.isEnabled])
        }
    }
    @objc func enable(_ call: CAPPluginCall) {
        guard let group, let name = call.getString("name"), let pin = call.getString("pin") else { call.reject("PROVIDER_UNAVAILABLE"); return }
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let limiter = ProviderPINLimiter(defaults: group)
                guard limiter.canAttempt() else { throw VaultCoreError.unauthorized }
                let store = try VaultStore.applicationStore()
                guard let current = try store.get(name), current.record.encrypted else { throw VaultCoreError.unauthorized }
                // Require explicit PIN confirmation here, not just an unlocked JS view.
                do { _ = try VaultEnvelope(data: Data(current.record.fileData.utf8)).open(pin: pin) } catch { limiter.failed(); throw error }
                limiter.reset()
                guard try store.get(name)?.revision == current.revision else { throw VaultCoreError.staleRevision }
                group.set(false, forKey: "passwordProviderEnabled")
                group.set(name, forKey: "passwordProviderVault")
                group.set(true, forKey: "passwordProviderEnabled")
                call.resolve()
            } catch { call.reject("PROVIDER_ENABLE_FAILED") }
        }
    }
    @objc func disable(_ call: CAPPluginCall) {
        group?.set(false, forKey: "passwordProviderEnabled")
        group?.removeObject(forKey: "passwordProviderVault")
        call.resolve()
    }
    @objc func requestSystemEnable(_ call: CAPPluginCall) {
        guard group != nil else { call.reject("PROVIDER_UNAVAILABLE"); return }
        if #available(iOS 26.2, *) {
            DispatchQueue.main.async {
                ASSettingsHelper.requestToTurnOnCredentialProviderExtension { enabled in
                    call.resolve(["enabled": enabled])
                }
            }
        } else { call.reject("SETTINGS_UNAVAILABLE") }
    }
    @objc func openSettings(_ call: CAPPluginCall) {
        guard group != nil else { call.reject("PROVIDER_UNAVAILABLE"); return }
        if #available(iOS 17.0, *) {
            DispatchQueue.main.async {
                ASSettingsHelper.openCredentialProviderAppSettings { error in
                    if error == nil { call.resolve() } else { call.reject("SETTINGS_UNAVAILABLE") }
                }
            }
        } else { call.reject("SETTINGS_UNAVAILABLE") }
    }
}
final class KiyoBridgeViewController: CAPBridgeViewController {
    override func viewDidLoad() {
        // Capacitor's default WKWebView occupies the complete root view and its
        // scroll adjustment defaults to .never. Keep every interactive element
        // inside UIKit's real safe area on iOS (not under the status/home bars).
        if let webView {
            let container = UIView()
            container.backgroundColor = .systemBackground
            view = container
            webView.translatesAutoresizingMaskIntoConstraints = false
            container.addSubview(webView)
            let safe = container.safeAreaLayoutGuide
            NSLayoutConstraint.activate([
                webView.topAnchor.constraint(equalTo: safe.topAnchor),
                webView.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
                webView.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
                webView.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            ])
        }
        super.viewDidLoad()
    }
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(KiyoVaultStorePlugin())
        bridge?.registerPluginInstance(KiyoSecureKeyPlugin())
        bridge?.registerPluginInstance(KiyoBackupSecretPlugin())
        bridge?.registerPluginInstance(KiyoClipboardPlugin())
        bridge?.registerPluginInstance(KiyoFilePlugin())
        bridge?.registerPluginInstance(KiyoIOSProviderPlugin())
        bridge?.registerPluginInstance(KiyoSupportPlugin())
        let rules = """
        [{"trigger":{"url-filter":"^https?://"},"action":{"type":"block"}},{"trigger":{"url-filter":"^wss?://"},"action":{"type":"block"}}]
        """
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "kiyo-local-only", encodedContentRuleList: rules) { [weak self] list, _ in
            guard let list else { return }
            DispatchQueue.main.async { self?.webView?.configuration.userContentController.add(list) }
        }
    }
}
