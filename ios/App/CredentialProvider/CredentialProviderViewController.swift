import AuthenticationServices
import UIKit
import LocalAuthentication
import OSLog

final class CredentialProviderViewController: ASCredentialProviderViewController {
    // Simulator-only diagnostics are constant event names; never log any
    // request identity, domain, account name, PIN, signature, or key.
    private func simulatorEvent(_ event: String) {
        #if targetEnvironment(simulator)
        if Bundle.main.object(forInfoDictionaryKey: "KiyoProviderSimulatorOnly") as? Bool == true {
            Logger(subsystem: "io.github.chansoo1280.kiyo.simulator-provider", category: "request").notice("\(event, privacy: .public)")
        }
        #endif
    }
    private var pendingServices: Set<String> = []
    private var requestedIdentity: ASPasswordCredentialIdentity?
    private var requestGeneration = UUID()
    private enum PasskeyOperation {
        case register(rp: String, name: String, handle: Data, hash: Data, excluded: Set<Data>)
        case assert(rp: String, hash: Data, allowed: Set<Data>, requiredHandle: Data?)
        var rp: String {
            switch self {
            case let .register(rp, _, _, _, _), let .assert(rp, _, _, _): return rp
            }
        }
    }
    private var passkeyOperation: PasskeyOperation?
    private var passkeyAvailable: Bool {
        #if targetEnvironment(simulator)
        return NativePasskeyAvailability.isEnabled(simulator: true, info: Bundle.main.infoDictionary ?? [:])
        #else
        return false
        #endif
    }

    override func provideCredentialWithoutUserInteraction(for credentialIdentity: ASPasswordCredentialIdentity) {
        extensionContext.cancelRequest(withError: NSError(domain: ASExtensionErrorDomain, code: ASExtensionError.userInteractionRequired.rawValue))
    }

    override func prepareInterfaceToProvideCredential(for credentialIdentity: ASPasswordCredentialIdentity) {
        requestedIdentity = credentialIdentity
        prepareList(for: [credentialIdentity.serviceIdentifier])
    }

    // iOS 17+ AuthenticationServices request API. Keep the older password overload
    // for compatibility. Interactive passkeys are simulator-opt-in only.
    override func provideCredentialWithoutUserInteraction(for credentialRequest: any ASCredentialRequest) {
        guard credentialRequest is ASPasswordCredentialRequest || (passkeyAvailable && credentialRequest is ASPasskeyCredentialRequest) else {
            extensionContext.cancelRequest(withError: NSError(domain: ASExtensionErrorDomain, code: ASExtensionError.credentialIdentityNotFound.rawValue))
            return
        }
        extensionContext.cancelRequest(withError: NSError(domain: ASExtensionErrorDomain, code: ASExtensionError.userInteractionRequired.rawValue))
    }

    override func prepareInterfaceToProvideCredential(for credentialRequest: any ASCredentialRequest) {
        simulatorEvent("credential-request")
        if let request = credentialRequest as? ASPasskeyCredentialRequest,
           let identity = request.credentialIdentity as? ASPasskeyCredentialIdentity {
            guard passkeyAvailable else { finishError(.credentialIdentityNotFound); return }
            simulatorEvent("passkey-identity-request")
            guard !identity.credentialID.isEmpty, !identity.userHandle.isEmpty else { finishError(.credentialIdentityNotFound); return }
            preparePasskey(.assert(rp: identity.relyingPartyIdentifier, hash: request.clientDataHash,
                                   allowed: [identity.credentialID], requiredHandle: identity.userHandle))
            return
        }
        guard let passwordRequest = credentialRequest as? ASPasswordCredentialRequest,
              let identity = passwordRequest.credentialIdentity as? ASPasswordCredentialIdentity else {
            finishError(.credentialIdentityNotFound)
            return
        }
        prepareInterfaceToProvideCredential(for: identity)
    }

    override func prepareCredentialList(for serviceIdentifiers: [ASCredentialServiceIdentifier]) {
        simulatorEvent("password-list")
        requestedIdentity = nil
        prepareList(for: serviceIdentifiers)
    }

    override func prepareCredentialList(for serviceIdentifiers: [ASCredentialServiceIdentifier], requestParameters: ASPasskeyCredentialRequestParameters) {
        guard passkeyAvailable else { finishError(.credentialIdentityNotFound); return }
        simulatorEvent("passkey-list")
        preparePasskey(.assert(rp: requestParameters.relyingPartyIdentifier, hash: requestParameters.clientDataHash,
                               allowed: Set(requestParameters.allowedCredentials), requiredHandle: nil))
    }

    override func prepareInterface(forPasskeyRegistration registrationRequest: any ASCredentialRequest) {
        guard passkeyAvailable else { finishError(.credentialIdentityNotFound); return }
        simulatorEvent("passkey-registration")
        // Only the disposable iOS 26+ simulator build advertises this feature.
        // Exclusion IDs must be processed rather than silently ignored.
        guard #available(iOS 26.0, *), let request = registrationRequest as? ASPasskeyCredentialRequest,
              let identity = request.credentialIdentity as? ASPasskeyCredentialIdentity,
              request.supportedAlgorithms.contains(.ES256), !identity.userName.isEmpty,
              (1...64).contains(identity.userHandle.count) else { finishError(.failed); return }
        let excluded = Set((request.excludedCredentials ?? []).map { $0.credentialID })
        preparePasskey(.register(rp: identity.relyingPartyIdentifier, name: identity.userName,
                                 handle: identity.userHandle, hash: request.clientDataHash, excluded: excluded))
    }

    private func preparePasskey(_ operation: PasskeyOperation) {
        requestGeneration = UUID()
        requestedIdentity = nil
        pendingServices = []
        passkeyOperation = nil
        guard passkeyAvailable, Self.domain(operation.rp) == operation.rp else { finishError(.failed); return }
        passkeyOperation = operation
        showPIN()
    }

    private func prepareList(for serviceIdentifiers: [ASCredentialServiceIdentifier]) {
        passkeyOperation = nil
        requestGeneration = UUID()
        pendingServices = Set(serviceIdentifiers.compactMap { identifier in
            Self.domain(identifier.identifier, isURL: identifier.type == .URL)
        })
        guard !pendingServices.isEmpty,
              Bundle.main.object(forInfoDictionaryKey: "KiyoSharedVaultEnabled") as? Bool == true else {
            finishError(.failed)
            return
        }
        showPIN()
    }

    override func prepareInterfaceForExtensionConfiguration() {
        simulatorEvent("extension-configuration")
        requestGeneration = UUID()
        passkeyOperation = nil
        guard Bundle.main.object(forInfoDictionaryKey: "KiyoSharedVaultEnabled") as? Bool == true else { finishError(.failed); return }
        let title = UILabel()
        title.text = "KIYO 자동완성 설정"
        title.font = .preferredFont(forTextStyle: .title2)
        let body = UILabel()
        body.text = "암호화된 볼트만 선택할 수 있으며 요청마다 PIN을 확인합니다."
        body.numberOfLines = 0
        let done = UIButton(type: .system)
        done.setTitle("설정 완료", for: .normal)
        done.addAction(UIAction { [weak self] _ in self?.extensionContext.completeExtensionConfigurationRequest() }, for: .touchUpInside)
        let stack = UIStackView(arrangedSubviews: [title, body, done])
        stack.axis = .vertical
        stack.spacing = 16
        view.backgroundColor = .systemBackground
        view.subviews.forEach { $0.removeFromSuperview() }
        view.addSubview(stack)
        stack.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 24),
            stack.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -20)
        ])
    }
    private func showPIN() {
        simulatorEvent("show-pin")
        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 16
        let title = UILabel()
        title.text = "KIYO 볼트 잠금 해제"
        title.font = .preferredFont(forTextStyle: .title2)
        let message = UILabel()
        message.numberOfLines = 0
        message.text = "잠금을 해제한 뒤 요청된 사이트의 계정을 선택합니다."
        if let operation = passkeyOperation {
            switch operation {
            case let .register(rp, name, _, _, _):
                title.text = "KIYO 패스키 등록"
                message.text = "\(rp) · \(name)\nPIN 확인 후 이 볼트에 패스키를 등록합니다."
            case let .assert(rp, _, _, _):
                title.text = "KIYO 패스키 인증"
                message.text = "\(rp)\nPIN 확인 후 이 사이트의 패스키를 선택합니다."
            }
        }
        let pin = UITextField()
        pin.isSecureTextEntry = true
        pin.placeholder = "PIN 번호"
        pin.accessibilityLabel = "PIN 번호"
        pin.borderStyle = .roundedRect
        let unlock = UIButton(type: .system)
        unlock.setTitle("확인", for: .normal)
        if case .register? = passkeyOperation { unlock.setTitle("등록", for: .normal) }
        unlock.addAction(UIAction { [weak self, weak pin, weak unlock] _ in
            guard let value = pin?.text else { return }
            pin?.text = nil
            unlock?.isEnabled = false
            self?.simulatorEvent("pin-action")
            self?.unlockPIN(value)
        }, for: .touchUpInside)
        let cancel = UIButton(type: .system)
        cancel.setTitle("취소", for: .normal)
        cancel.addAction(UIAction { [weak self] _ in self?.finishError(.userCanceled) }, for: .touchUpInside)
        [title, message, pin, unlock, cancel].forEach(stack.addArrangedSubview)
        view.backgroundColor = .systemBackground
        view.subviews.forEach { $0.removeFromSuperview() }
        view.addSubview(stack)
        stack.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -20),
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 24),
        ])
    }

    private func unlockPIN(_ pin: String) {
        let generation = requestGeneration
        let group = Bundle.main.object(forInfoDictionaryKey: "KiyoAppGroup") as? String
        let defaults = group.flatMap { UserDefaults(suiteName: $0) }
        guard let defaults, defaults.bool(forKey: "passwordProviderEnabled"),
              let name = defaults.string(forKey: "passwordProviderVault"), !name.isEmpty,
              let store = try? VaultStore.applicationStore(),
              let selected = try? store.get(name), selected.record.encrypted else { finishError(.failed); return }
        let limiter = ProviderPINLimiter(defaults: defaults)
        if let operation = passkeyOperation {
            unlockPasskey(operation, pin: pin, generation: generation, defaults: defaults,
                          name: name, selected: selected, store: store, limiter: limiter)
            return
        }
        guard limiter.canAttempt() else { finishError(.failed); return }
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let data = try VaultEnvelope(data: Data(selected.record.fileData.utf8)).open(pin: pin)
                let candidates = try PasswordCredentialLookup.find(in: data, domains: self.pendingServices)
                DispatchQueue.main.async {
                    guard generation == self.requestGeneration else { return }
                    limiter.reset()
                    guard let current = try? store.get(name), current.revision == selected.revision else { self.finishError(.failed); return }
                    self.showCandidates(candidates) {
                        guard generation == self.requestGeneration,
                              defaults.bool(forKey: "passwordProviderEnabled"),
                              defaults.string(forKey: "passwordProviderVault") == name,
                              let latest = try? store.get(name), latest.revision == selected.revision else { self.finishError(.failed); return false }
                        return true
                    }
                }
            } catch {
                DispatchQueue.main.async {
                    guard generation == self.requestGeneration else { return }
                    limiter.failed()
                    self.finishError(.failed)
                }
            }
        }
    }

    private func unlockPasskey(_ operation: PasskeyOperation, pin: String, generation: UUID,
                               defaults: UserDefaults, name: String, selected: VersionedVault,
                               store: VaultStore, limiter: ProviderPINLimiter) {
        guard passkeyAvailable, limiter.canAttempt() else { finishError(.failed); return }
        simulatorEvent("passkey-pin-processing")
        let valid: () -> Bool = { [weak self] in
            guard let self else { return false }
            return generation == self.requestGeneration && self.passkeyAvailable &&
            defaults.bool(forKey: "passwordProviderEnabled") && defaults.string(forKey: "passwordProviderVault") == name
        }
        DispatchQueue.global(qos: .userInitiated).async {
            // Count only genuine PIN failures, not duplicate/excluded credentials or CAS conflicts.
            var plain: Data
            do {
                plain = try VaultEnvelope(data: Data(selected.record.fileData.utf8)).open(pin: pin)
            } catch {
                DispatchQueue.main.async { guard valid() else { return }; limiter.failed(); self.finishError(.failed) }
                return
            }
            self.simulatorEvent("passkey-pin-authenticated")
            defer { plain.resetBytes(in: 0..<plain.count) }
            guard DispatchQueue.main.sync(execute: { valid() }) else { return }
            limiter.reset()
            do {
                switch operation {
                case let .register(rp, userName, handle, hash, excluded):
                    let material = try NativePasskeyCore.registration(verifiedRP: rp, userHandle: handle, clientDataHash: hash, supportsES256: true)
                    self.simulatorEvent("passkey-registration-material-created")
                    let saved = try NativePasskeyVault.commitRegistration(store: store, selected: selected, pin: pin, rp: rp,
                        userName: userName, registration: material, excluded: excluded, now: Date().timeIntervalSince1970 * 1000,
                        stillAuthorized: { DispatchQueue.main.sync(execute: { valid() }) })
                    self.simulatorEvent("passkey-registration-committed")
                    DispatchQueue.main.async {
                        guard valid(), (try? store.get(name))?.revision == saved.revision else { self.finishError(.failed); return }
                        self.requestGeneration = UUID()
                        self.passkeyOperation = nil
                        self.view.subviews.forEach { $0.removeFromSuperview() }
                        let credential = ASPasskeyRegistrationCredential(relyingParty: rp, clientDataHash: hash,
                            credentialID: material.credentialID, attestationObject: material.attestationObject)
                        self.simulatorEvent("passkey-registration-response")
                        self.extensionContext.completeRegistrationRequest(using: credential) { expired in
                            #if targetEnvironment(simulator)
                            if Bundle.main.object(forInfoDictionaryKey: "KiyoProviderSimulatorOnly") as? Bool == true {
                                // Apple documents this as cleanup expiration, not
                                // a relying-party acceptance result.
                                let event = expired ? "passkey-registration-cleanup-expired" : "passkey-registration-cleanup-invoked"
                                Logger(subsystem: "io.github.chansoo1280.kiyo.simulator-provider", category: "request").notice("\(event, privacy: .public)")
                            }
                            #endif
                        }
                    }
                case let .assert(rp, hash, allowed, requiredHandle):
                    guard hash.count == 32 else { throw VaultCoreError.invalidCredential }
                    let matches = try NativePasskeyVault.find(in: plain, rp: rp, allowed: allowed, requiredUserHandle: requiredHandle)
                    DispatchQueue.main.async {
                        guard valid(), (try? store.get(name))?.revision == selected.revision else { self.finishError(.failed); return }
                        self.showPasskeyCandidates(matches, rp: rp, hash: hash) {
                            valid() && (try? store.get(name))?.revision == selected.revision
                        }
                    }
                }
            } catch VaultCoreError.duplicateRecord {
                DispatchQueue.main.async {
                    guard valid() else { return }
                    if #available(iOS 26.0, *) { self.finishError(.matchedExcludedCredential) }
                    else { self.finishError(.failed) }
                }
            } catch {
                DispatchQueue.main.async { guard valid() else { return }; self.finishError(.failed) }
            }
        }
    }

    private func showPasskeyCandidates(_ candidates: [NativePasskeyVault.Match], rp: String, hash: Data, stillValid: @escaping () -> Bool) {
        guard !candidates.isEmpty else { finishError(.credentialIdentityNotFound); return }
        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 12
        let title = UILabel()
        title.text = "패스키 선택"
        stack.addArrangedSubview(title)
        let scroll = UIScrollView()
        scroll.addSubview(stack)
        view.subviews.forEach { $0.removeFromSuperview() }
        view.addSubview(scroll)
        stack.translatesAutoresizingMaskIntoConstraints = false
        scroll.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            scroll.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
            scroll.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor, constant: -20),
            stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor, constant: 20),
            stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -20),
            stack.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor, constant: -40)
        ])
        for candidate in candidates {
            let button = UIButton(type: .system)
            button.setTitle(candidate.userName + " · " + rp, for: .normal)
            button.addAction(UIAction { [weak self] _ in
                guard let self else { return }
                guard stillValid() else { self.finishError(.failed); return }
                do {
                    let signed = try NativePasskeyCore.assertion(privateKey: candidate.privateKey, storedRP: rp, requestedRP: rp, clientDataHash: hash)
                    guard stillValid() else { self.finishError(.failed); return }
                    self.requestGeneration = UUID()
                    self.passkeyOperation = nil
                    self.view.subviews.forEach { $0.removeFromSuperview() }
                    let credential = ASPasskeyAssertionCredential(userHandle: candidate.userHandle, relyingParty: rp,
                        signature: signed.signature, clientDataHash: hash, authenticatorData: signed.authenticatorData, credentialID: candidate.credentialID)
                    self.extensionContext.completeAssertionRequest(using: credential, completionHandler: nil)
                } catch { self.finishError(.failed) }
            }, for: .touchUpInside)
            stack.addArrangedSubview(button)
        }
        let cancel = UIButton(type: .system)
        cancel.setTitle("취소", for: .normal)
        cancel.addAction(UIAction { [weak self] _ in self?.finishError(.userCanceled) }, for: .touchUpInside)
        stack.addArrangedSubview(cancel)
    }

    private func showCandidates(_ candidates: [PasswordCredentialLookup.Match], stillValid: @escaping () -> Bool) {
        let filtered = candidates.filter { requestedIdentity == nil || requestedIdentity?.user == $0.username }
        guard !filtered.isEmpty else { finishError(.credentialIdentityNotFound); return }
        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 12
        let label = UILabel()
        label.text = "계정 선택"
        stack.addArrangedSubview(label)
        let scroll = UIScrollView()
        scroll.addSubview(stack)
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.subviews.forEach { $0.removeFromSuperview() }
        view.addSubview(scroll)
        scroll.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            scroll.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
            scroll.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor, constant: -20),
            stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor, constant: 20),
            stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -20),
            stack.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor, constant: -40),
        ])
        for candidate in filtered {
            let button = UIButton(type: .system)
            button.setTitle(candidate.username + " · " + candidate.domain, for: .normal)
            button.addAction(UIAction { [weak self] _ in
                guard let self, stillValid() else { return }
                self.requestGeneration = UUID()
                self.view.subviews.forEach { $0.removeFromSuperview() }
                self.extensionContext.completeRequest(withSelectedCredential: ASPasswordCredential(user: candidate.username, password: candidate.password), completionHandler: nil)
            }, for: .touchUpInside)
            stack.addArrangedSubview(button)
        }
        let cancel = UIButton(type: .system)
        cancel.setTitle("취소", for: .normal)
        cancel.addAction(UIAction { [weak self] _ in self?.finishError(.userCanceled) }, for: .touchUpInside)
        stack.addArrangedSubview(cancel)
    }

    static func domain(_ value: String, isURL: Bool = false) -> String? {
        PasswordCredentialLookup.domain(value, isURL: isURL)
    }

    private func finishError(_ error: ASExtensionError.Code) {
        simulatorEvent("request-failed")
        passkeyOperation = nil
        requestGeneration = UUID()
        view.subviews.forEach { $0.removeFromSuperview() }
        extensionContext.cancelRequest(withError: NSError(domain: ASExtensionErrorDomain, code: error.rawValue))
    }
}
