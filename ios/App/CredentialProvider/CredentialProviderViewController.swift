import AuthenticationServices
import UIKit
import LocalAuthentication

final class CredentialProviderViewController: ASCredentialProviderViewController {
    private var pendingServices: Set<String> = []
    private var requestedIdentity: ASPasswordCredentialIdentity?
    private var requestGeneration = UUID()

    override func provideCredentialWithoutUserInteraction(for credentialIdentity: ASPasswordCredentialIdentity) {
        extensionContext.cancelRequest(withError: NSError(domain: ASExtensionErrorDomain, code: ASExtensionError.userInteractionRequired.rawValue))
    }

    override func prepareInterfaceToProvideCredential(for credentialIdentity: ASPasswordCredentialIdentity) {
        requestedIdentity = credentialIdentity
        prepareList(for: [credentialIdentity.serviceIdentifier])
    }

    // iOS 17+ AuthenticationServices request API. Keep the older password overload
    // for compatibility; non-password requests remain explicitly unavailable.
    override func provideCredentialWithoutUserInteraction(for credentialRequest: any ASCredentialRequest) {
        guard credentialRequest is ASPasswordCredentialRequest else {
            extensionContext.cancelRequest(withError: NSError(domain: ASExtensionErrorDomain, code: ASExtensionError.credentialIdentityNotFound.rawValue))
            return
        }
        extensionContext.cancelRequest(withError: NSError(domain: ASExtensionErrorDomain, code: ASExtensionError.userInteractionRequired.rawValue))
    }

    override func prepareInterfaceToProvideCredential(for credentialRequest: any ASCredentialRequest) {
        guard let passwordRequest = credentialRequest as? ASPasswordCredentialRequest,
              let identity = passwordRequest.credentialIdentity as? ASPasswordCredentialIdentity else {
            finishError(.credentialIdentityNotFound)
            return
        }
        prepareInterfaceToProvideCredential(for: identity)
    }

    override func prepareCredentialList(for serviceIdentifiers: [ASCredentialServiceIdentifier]) {
        requestedIdentity = nil
        prepareList(for: serviceIdentifiers)
    }

    private func prepareList(for serviceIdentifiers: [ASCredentialServiceIdentifier]) {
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
        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 16
        let title = UILabel()
        title.text = "KIYO 볼트 잠금 해제"
        title.font = .preferredFont(forTextStyle: .title2)
        let message = UILabel()
        message.numberOfLines = 0
        message.text = "잠금을 해제한 뒤 요청된 사이트의 계정을 선택합니다."
        let pin = UITextField()
        pin.isSecureTextEntry = true
        pin.placeholder = "PIN 번호"
        pin.accessibilityLabel = "PIN 번호"
        pin.borderStyle = .roundedRect
        let unlock = UIButton(type: .system)
        unlock.setTitle("확인", for: .normal)
        unlock.addAction(UIAction { [weak self, weak pin] _ in
            guard let value = pin?.text else { return }
            pin?.text = nil
            unlock.isEnabled = false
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
        requestGeneration = UUID()
        view.subviews.forEach { $0.removeFromSuperview() }
        extensionContext.cancelRequest(withError: NSError(domain: ASExtensionErrorDomain, code: error.rawValue))
    }
}
