import XCTest

final class KiyoUITests: XCTestCase {
    private func labeled(_ query: XCUIElementQuery, _ label: String) -> XCUIElement {
        query.matching(NSPredicate(format: "label == %@", label)).firstMatch
    }
    private func button(_ app: XCUIApplication, _ label: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label == %@ OR label BEGINSWITH %@", label, label + " ")).firstMatch
    }
    private func account(_ app: XCUIApplication, _ title: String) -> XCUIElement {
        // WKWebView accessibility exposes a row as one button on the list,
        // but exposes the title itself in the account detail sheet.
        let row = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", title)).firstMatch
        if row.exists { return row }
        return app.staticTexts[title].firstMatch
    }
    private func accountVisible(_ app: XCUIApplication, _ title: String, timeout: TimeInterval = 20) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if account(app, title).exists { return true }
            Thread.sleep(forTimeInterval: 0.4)
        } while Date() < deadline
        return false
    }
    private func waitTap(_ element: XCUIElement, timeout: TimeInterval = 20, file: StaticString = #filePath, line: UInt = #line) {
        let exists = element.waitForExistence(timeout: timeout)
        let application = XCUIApplication()
        let done = application.toolbars.buttons["Done"].firstMatch
        if exists && element.elementType == .button && application.keyboards.firstMatch.exists && done.exists && done.isHittable { done.tap() }
        if !exists { print("KIYO accessibility after missing control:\n\(XCUIApplication().debugDescription)") }
        XCTAssertTrue(exists, "Expected visible control: \(element)", file: file, line: line)
        element.tap()
    }
    func testEncryptedVaultCreationAccountAndRelaunchPIN() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        let skip = button(app, "건너뛰기")
        if skip.waitForExistence(timeout: 45) { skip.tap() }
        let guide = button(app, "안내 그만 보기")
        if guide.waitForExistence(timeout: 15) { guide.tap() }
        let create = button(app, "파일 만들기")
        waitTap(create, timeout: 45)
        let name = app.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 10))
        name.tap()
        let vaultName = "iOS-simulator-" + String(UUID().uuidString.prefix(8))
        name.typeText(vaultName)
        waitTap(button(app, "다음"))
        let pin = app.secureTextFields.firstMatch
        XCTAssertTrue(pin.waitForExistence(timeout: 10))
        pin.tap()
        pin.typeText("184726")
        waitTap(button(app, "생성"))
        waitTap(button(app, "계정 추가"))
        let login = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "로그인")).firstMatch
        waitTap(login)
        let title = labeled(app.textFields, "제목")
        XCTAssertTrue(title.waitForExistence(timeout: 15))
        title.tap()
        title.typeText("Native simulator account")
        let email = labeled(app.textFields, "아이디/이메일 내용")
        XCTAssertTrue(email.waitForExistence(timeout: 10))
        email.tap()
        email.typeText("fixture@example.invalid")
        let password = labeled(app.secureTextFields, "비밀번호 내용")
        XCTAssertTrue(password.waitForExistence(timeout: 10))
        password.tap()
        password.typeText("SyntheticOnly182!")
        waitTap(button(app, "저장"))
        XCTAssertTrue(accountVisible(app, "Native simulator account"))

        app.terminate()
        app.launch()
        let lockedPIN = app.secureTextFields.firstMatch
        XCTAssertTrue(lockedPIN.waitForExistence(timeout: 90), "Cold-start WKWebView must reach actual PIN login: \(app.debugDescription)")
        lockedPIN.tap()
        lockedPIN.typeText("000000")
        waitTap(button(app, "확인"))
        XCTAssertTrue(app.staticTexts["PIN 번호가 올바르지 않습니다."].waitForExistence(timeout: 10))
        assertRejectedPINIsEmpty(lockedPIN)
        XCTAssertFalse(account(app, "Native simulator account").exists)
        fill(lockedPIN, "184726")
        waitTap(button(app, "확인"))
        XCTAssertTrue(accountVisible(app, "Native simulator account"))
        // Real account update, read, and copy through the Capacitor WKWebView.
        waitTap(account(app, "Native simulator account"))
        XCTAssertTrue(app.staticTexts["fixture@example.invalid"].waitForExistence(timeout: 10))
        waitTap(button(app, "비밀번호 복사"))
        let copied = app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@ OR label CONTAINS %@", "복사했습니다", "복사됨")).firstMatch
        XCTAssertTrue(copied.waitForExistence(timeout: 5), "Copy feedback must follow a successful native copy")
        waitTap(button(app, "수정"))
        replaceText(labeled(app.textFields, "제목"), with: "Edited simulator account")
        waitTap(button(app, "저장"))
        XCTAssertTrue(accountVisible(app, "Edited simulator account"))
        if button(app, "닫기").exists { button(app, "닫기").tap() }
        // Change app PIN using the actual settings path, then test both old and new PIN.
        waitTap(button(app, "설정"))
        waitTap(row(app, "잠금·인증"))
        waitTap(button(app, "PIN 변경"))
        fill(labeled(app.secureTextFields, "현재 PIN"), "184726")
        fill(labeled(app.secureTextFields, "새 PIN"), "295837")
        fill(labeled(app.secureTextFields, "PIN 확인"), "295837")
        waitTap(button(app, "변경"))
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH %@", "PIN이 변경되었습니다.")).firstMatch.waitForExistence(timeout: 20))
        app.terminate()
        app.launch()
        let pinAfterChange = app.secureTextFields.firstMatch
        XCTAssertTrue(pinAfterChange.waitForExistence(timeout: 90), "Restart must show the PIN prompt")
        fill(pinAfterChange, "184726")
        waitTap(button(app, "확인"))
        XCTAssertTrue(app.staticTexts["PIN 번호가 올바르지 않습니다."].waitForExistence(timeout: 10))
        assertRejectedPINIsEmpty(pinAfterChange)
        XCTAssertFalse(account(app, "Edited simulator account").exists)
        fill(pinAfterChange, "295837")
        waitTap(button(app, "확인"))
        XCTAssertTrue(accountVisible(app, "Edited simulator account"))
        // Select the product's shortest actual timeout, then background the actual app.
        waitTap(button(app, "설정"))
        waitTap(row(app, "잠금·인증"))
        let timer = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "자동잠금 시간 선택")).firstMatch
        waitTap(timer)
        let wheel = app.pickerWheels.firstMatch
        if wheel.waitForExistence(timeout: 3) {
            wheel.adjust(toPickerWheelValue: "1분")
            if app.buttons["Done"].exists { app.buttons["Done"].tap() }
        } else {
            // iOS 26 WKWebView native select exposes a visible menu Button,
            // not a web StaticText. Use the actual user-facing option.
            let nativeOption = app.buttons["1분"].firstMatch
            if nativeOption.waitForExistence(timeout: 5) { waitTap(nativeOption) }
            else { waitTap(app.staticTexts["1분"].firstMatch) }
        }
        let selectedInterval = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", "1분"), object: timer)
        XCTAssertEqual(XCTWaiter.wait(for: [selectedInterval], timeout: 10), .completed, "Actual UI must show selected one-minute auto-lock interval")
        waitTap(button(app, "뒤로 가기"))
        waitTap(button(app, "계정"))
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 3)
        app.activate()
        XCTAssertTrue(accountVisible(app, "Edited simulator account", timeout: 10), "A short background interval must not lock")
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 65)
        app.activate()
        XCTAssertTrue(app.secureTextFields.firstMatch.waitForExistence(timeout: 20), "Elapsed configured timeout must lock")
        XCTAssertFalse(account(app, "Edited simulator account").exists)
        fill(app.secureTextFields.firstMatch, "295837")
        waitTap(button(app, "확인"))
        XCTAssertTrue(accountVisible(app, "Edited simulator account"))
        // Open actual Files picker and cancel; user data remains unchanged.
        waitTap(button(app, "설정"))
        waitTap(row(app, "백업"))
        waitTap(button(app, "저장"))
        fill(labeled(app.secureTextFields, "내보내기 비밀번호"), "SyntheticBackup2026!")
        fill(labeled(app.secureTextFields, "비밀번호 확인"), "SyntheticBackup2026!")
        // Export uses the native UIDocumentPicker, not an HTML download.
        waitTap(button(app, "저장"))
        cancelNativePicker(app, next: button(app, "뒤로 가기"))
        XCTAssertFalse(app.staticTexts["백업 파일을 저장했습니다."].exists)
        // Navigation to Files import from the actual home screen also supports safe cancellation.
        waitTap(button(app, "뒤로 가기"))
        waitTap(row(app, "파일 관리"))
        waitTap(button(app, "이동"))
        waitTap(button(app, "이동"))
        waitTap(button(app, "파일 선택"))
        waitTap(button(app, "파일 선택"))
        cancelNativePicker(app, next: button(app, "취소"))
        waitTap(button(app, "취소"))
        waitTap(button(app, vaultName + ".json 선택"))
        fill(app.secureTextFields.firstMatch, "295837")
        waitTap(button(app, "확인"))
        XCTAssertTrue(accountVisible(app, "Edited simulator account"))
        // System provider is deliberately unavailable rather than falsely enabled.
        waitTap(button(app, "설정"))
        waitTap(row(app, "비밀번호 자동완성"))
        XCTAssertTrue(app.staticTexts["iOS 시스템 자동완성은 개발 검증 중입니다."].waitForExistence(timeout: 10))
        XCTAssertFalse(button(app, "동기화").exists)
        waitTap(button(app, "뒤로 가기"))
        waitTap(button(app, "계정"))
        waitTap(account(app, "Edited simulator account"))
        waitTap(button(app, "삭제"))
        XCTAssertTrue(app.staticTexts["계정 삭제"].waitForExistence(timeout: 10))
        waitTap(button(app, "삭제"))
        XCTAssertTrue(!accountVisible(app, "Edited simulator account", timeout: 2))
        app.terminate()
        app.launch()
        XCTAssertTrue(app.secureTextFields.firstMatch.waitForExistence(timeout: 90), "Restart must show the PIN prompt")
        fill(app.secureTextFields.firstMatch, "295837")
        waitTap(button(app, "확인"))
        XCTAssertTrue(button(app, "계정 추가").waitForExistence(timeout: 20))
        XCTAssertFalse(account(app, "Edited simulator account").exists)
    }

    func testActualBiometricUnavailableOrSystemCancelDoesNotEnable() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        if button(app, "건너뛰기").waitForExistence(timeout: 45) { button(app, "건너뛰기").tap() }
        if button(app, "안내 그만 보기").waitForExistence(timeout: 15) { button(app, "안내 그만 보기").tap() }
        waitTap(button(app, "파일 만들기"), timeout: 45)
        fill(app.textFields.firstMatch, "Biometry-simulator-" + String(UUID().uuidString.prefix(8)))
        waitTap(button(app, "다음"))
        fill(app.secureTextFields.firstMatch, "184726")
        waitTap(button(app, "생성"))
        waitTap(button(app, "설정"))
        waitTap(row(app, "잠금·인증"))
        let disabled = app.switches["생체인증 로그인 꺼짐"].firstMatch
        XCTAssertTrue(disabled.waitForExistence(timeout: 15))
        waitTap(disabled)
        let unavailable = app.staticTexts["생체인증 하드웨어가 없거나 등록된 생체정보가 없습니다."]
        let setup = app.staticTexts["생체인증 등록"]
        if !unavailable.waitForExistence(timeout: 4) {
            XCTAssertTrue(setup.waitForExistence(timeout: 10), "Actual biometric availability must be decided by the native API")
            waitTap(button(app, "등록하기"))
            let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
            let failed = app.staticTexts["생체인증 설정에 실패했습니다."]
            let deadline = Date().addingTimeInterval(20)
            while Date() < deadline && !failed.exists {
                for surface in [app, springboard] {
                    if let cancel = ["Cancel", "Don't Allow", "Not Now"].map({ surface.buttons[$0].firstMatch }).first(where: { $0.exists && $0.isHittable }) {
                        cancel.tap()
                        break
                    }
                }
                Thread.sleep(forTimeInterval: 0.5)
            }
            XCTAssertTrue(failed.waitForExistence(timeout: 10), "No mock biometric result and no successful enrollment without verification")
        }
        XCTAssertTrue(disabled.waitForExistence(timeout: 10))
        XCTAssertFalse(app.switches["생체인증 로그인 켜짐"].exists)
        app.terminate()
        app.launch()
        XCTAssertTrue(app.secureTextFields.firstMatch.waitForExistence(timeout: 90), "Restart must require actual PIN")
        fill(app.secureTextFields.firstMatch, "184726")
        waitTap(button(app, "확인"))
        XCTAssertTrue(button(app, "계정 추가").waitForExistence(timeout: 20), "PIN fallback must still work")
    }
    private func cancelNativePicker(_ app: XCUIApplication, next: XCUIElement) {
        // The covered WKWebView reports its own Cancel as hittable even while
        // the remote UIKit document sheet is displayed. Require evidence that
        // the native presentation actually appeared and has been dismissed.
        let grabber = app.buttons["Sheet Grabber"].firstMatch
        let nativeBar = app.navigationBars.matching(NSPredicate(format: "identifier CONTAINS %@", "FullDocumentManagerViewControllerNavigationBar")).firstMatch
        let nativeCancel = app.navigationBars.buttons["Cancel"].firstMatch
        // Export uses a separate UIDocumentPicker save view. Its visible
        // English Save and local Files controls are also native evidence.
        let nativeSave = app.buttons["Save"].firstMatch
        let nativeBrowse = app.buttons["Browse"].firstMatch
        let nativeRecents = app.buttons["Recents"].firstMatch
        let presented = {
            grabber.exists || nativeBar.exists || nativeCancel.exists ||
            nativeSave.exists || nativeBrowse.exists || nativeRecents.exists
        }
        let presentation = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in presented() }, object: app)
        XCTAssertEqual(XCTWaiter.wait(for: [presentation], timeout: 25), .completed, "Actual native Files modal must appear: \(app.debugDescription)")
        let dismissed = { !presented() && next.exists && next.isHittable }
        let waitDismissed = { (timeout: TimeInterval) -> Bool in
            let expectation = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in dismissed() }, object: app)
            return XCTWaiter.wait(for: [expectation], timeout: timeout) == .completed
        }
        // Both export and import are actual UIKit sheets. The native AX
        // remote navigation sometimes publishes a transient Cancel button
        // that disappears while the query is re-resolved for tap. Prefer
        // the real, already-observed sheet dismissal gesture, supported by
        // the product presentation delegate, and prove the sheet is gone.
        let top = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.085))
        let bottom = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.82))
        top.press(forDuration: 0.15, thenDragTo: bottom)
        if waitDismissed(8) { return }
        // Fallback to the visible system Cancel, never the covered web
        // dialog. Resolve its actual frame first to avoid a stale query.
        if nativeCancel.exists && nativeCancel.isHittable {
            let frame = nativeCancel.frame
            if !frame.isEmpty && app.frame.contains(CGPoint(x: frame.midX, y: frame.midY)) {
                let coordinate = app.coordinate(withNormalizedOffset: CGVector(
                    dx: (frame.midX - app.frame.minX) / app.frame.width,
                    dy: (frame.midY - app.frame.minY) / app.frame.height))
                coordinate.tap()
            }
        }
        XCTAssertTrue(waitDismissed(15), "The actual Files picker must be dismissed: \(app.debugDescription)")
    }
    private func row(_ app: XCUIApplication, _ title: String) -> XCUIElement {
        let link = app.links.matching(NSPredicate(format: "label BEGINSWITH %@", title)).firstMatch
        if link.exists { return link }
        let item = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", title)).firstMatch
        if item.exists { return item }
        return app.staticTexts[title].firstMatch
    }
    private func assertRejectedPINIsEmpty(_ field: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        // Accessibility exposes nil, an empty value, or the placeholder when
        // a secure input is cleared. Do not inspect or print the entered PIN.
        let empty = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            let value = field.value as? String
            return value == nil || value == "" || value == field.placeholderValue
        }, object: field)
        XCTAssertEqual(XCTWaiter.wait(for: [empty], timeout: 5), .completed,
            "Rejected secure PIN must be empty before re-entry", file: file, line: line)
    }
    private func fill(_ element: XCUIElement, _ text: String) {
        waitTap(element)
        element.typeText(text)
    }
    private func replaceText(_ element: XCUIElement, with text: String) {
        waitTap(element)
        element.coordinate(withNormalizedOffset: CGVector(dx: 0.98, dy: 0.5)).tap()
        let count = (element.value as? String)?.count ?? 0
        if count > 0 { element.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: count)) }
        element.typeText(text)
    }
}
// Only used with the separate explicitly entitled Simulator provider build.
final class KiyoProviderUITests: XCTestCase {
    private func button(_ app: XCUIApplication, _ title: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", title)).firstMatch
    }
    private func tap(_ element: XCUIElement, timeout: TimeInterval = 20, file: StaticString = #filePath, line: UInt = #line) {
        let exists = element.waitForExistence(timeout: timeout)
        let app = XCUIApplication()
        let done = app.toolbars.buttons["Done"].firstMatch
        if exists && element.elementType == .button && app.keyboards.firstMatch.exists && done.exists && done.isHittable { done.tap() }
        if !exists { print(app.debugDescription) }
        XCTAssertTrue(exists, "Missing visible control: \(element)", file: file, line: line)
        element.tap()
    }
    private func openProviderVault(_ app: XCUIApplication) {
        app.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        if button(app, "건너뛰기").waitForExistence(timeout: 45) { button(app, "건너뛰기").tap() }
        if button(app, "안내 그만 보기").waitForExistence(timeout: 15) { button(app, "안내 그만 보기").tap() }
        tap(button(app, "파일 만들기"), timeout: 45)
        let name = app.textFields.firstMatch
        tap(name)
        name.typeText("Provider-simulator-" + String(UUID().uuidString.prefix(8)))
        tap(button(app, "다음"))
        let pin = app.secureTextFields.firstMatch
        tap(pin)
        pin.typeText("184726")
        tap(button(app, "생성"))
    }
    private func activateProvider(_ app: XCUIApplication) {
        tap(button(app, "설정"))
        XCTAssertFalse(app.links["패스키"].exists, "iOS system passkey settings must not be advertised")
        let autofill = app.links.matching(NSPredicate(format: "label BEGINSWITH %@", "비밀번호 자동완성")).firstMatch
        tap(autofill)
        let ready = app.staticTexts["Simulator 개발 검증 전용입니다. 실제 기기 지원은 제공하지 않습니다."]
        // A fresh simulator reinstall may initially report not-yet-loaded
        // OS state. One actual back/re-open forces the same user-facing
        // status read; never bypass the availability and OS enabled checks.
        if !ready.waitForExistence(timeout: 20) {
            print("Provider settings did not become available on first open:\n\(app.debugDescription)")
            let back = button(app, "뒤로 가기")
            if back.exists && back.isHittable {
                back.tap()
                tap(autofill)
            }
        }
        XCTAssertTrue(ready.waitForExistence(timeout: 25),
            "Actual simulator provider capability must be available: \(app.debugDescription)")
        XCTAssertTrue(app.staticTexts["iOS에서는 패스키를 사용할 수 없습니다. 백업에 포함된 패스키는 그대로 보존됩니다."].waitForExistence(timeout: 10), "Unsupported native passkeys must be explicit")
        tap(button(app, "사용"))
        let pinConfirmation = app.secureTextFields.firstMatch
        tap(pinConfirmation)
        pinConfirmation.typeText("184726")
        tap(button(app, "사용"))
        XCTAssertTrue(button(app, "해제").waitForExistence(timeout: 20))
        // This is Apple's actual enable prompt, not a synthetic provider response.
        if !app.staticTexts["시스템 활성화됨"].exists { tap(button(app, "시스템 공급자 활성화")) }
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let allowedLabels = ["Turn On", "Enable", "Allow", "Continue", "켜기", "허용"]
        let deadline = Date().addingTimeInterval(20)
        while Date() < deadline && !app.staticTexts["시스템 활성화됨"].exists {
            for target in [app, springboard] {
                if let control = allowedLabels.map({ target.buttons[$0].firstMatch }).first(where: { $0.exists && $0.isHittable }) {
                    control.tap()
                    break
                }
                let finish = target.buttons["설정 완료"].firstMatch
                if finish.exists && finish.isHittable { finish.tap() }
            }
            Thread.sleep(forTimeInterval: 0.5)
        }
        XCTAssertTrue(app.staticTexts["시스템 활성화됨"].waitForExistence(timeout: 20), "Only ASCredentialIdentityStore.getState.isEnabled is accepted as successful activation")
    }
    func testActualSystemProviderActivationAndRevoke() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        openProviderVault(app)
        activateProvider(app)
        tap(button(app, "해제"))
        XCTAssertTrue(button(app, "사용").waitForExistence(timeout: 15))
    }

    func testActualSafariPasswordAutoFill() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        openProviderVault(app)
        tap(button(app, "계정 추가"))
        tap(button(app, "로그인"))
        func fill(_ query: XCUIElementQuery, label: String, value: String) {
            // The next field can initially be underneath the previous
            // keyboard (actual clipboard test focus failure). Dismiss the
            // real keyboard with its visible Done, then focus the next input.
            let done = app.toolbars.buttons["Done"].firstMatch
            if app.keyboards.firstMatch.exists && done.exists && done.isHittable { done.tap() }
            let field = query.matching(NSPredicate(format: "label == %@", label)).firstMatch
            tap(field)
            XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 10), "Actual keyboard required for \(label)")
            field.typeText(value)
        }
        // Enter visible standard fields before expanding the optional site section.
        // Dismiss the actual iOS keyboard before opening the expanded section.
        fill(app.textFields, label: "제목", value: "Local AutoFill fixture")
        fill(app.textFields, label: "아이디/이메일 내용", value: "fixture-autofill@example.invalid")
        fill(app.secureTextFields, label: "비밀번호 내용", value: "SimulatorOnlyPass182!")
        tap(button(app, "자동완성 설정"))
        let url = app.textFields.matching(NSPredicate(format: "label == %@", "웹사이트 URL (자동완성용)")).firstMatch
        if !url.exists {
            tap(app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", "자동완성 사용")).firstMatch)
        }
        fill(app.textFields, label: "웹사이트 URL (자동완성용)", value: "https://127.0.0.1:18765")
        tap(button(app, "저장"))
        tap(button(app, "닫기"))
        activateProvider(app)

        // Use only the synthetic loopback webpage on the disposable CI simulator.
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        safari.launch()
        if safari.buttons["Continue"].exists { safari.buttons["Continue"].tap() }
        let address = safari.textFields.matching(NSPredicate(format: "label CONTAINS[c] %@ OR label CONTAINS[c] %@ OR label CONTAINS[c] %@", "Address", "Search", "website")).firstMatch
        XCTAssertTrue(address.waitForExistence(timeout: 30), "Safari address field must be available: \(safari.debugDescription)")
        address.tap()
        address.typeText("https://127.0.0.1:18765/password-autofill.html\n")
        XCTAssertTrue(safari.staticTexts["Local AutoFill fixture"].waitForExistence(timeout: 30), "Local fixture page did not load")
        let field = safari.secureTextFields.matching(NSPredicate(format: "label CONTAINS %@", "Fixture password")).firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 20))
        // Ensure the user actually focuses a real login form field, not Safari's address bar.
        let username = safari.textFields.matching(NSPredicate(format: "label == %@", "Fixture username")).firstMatch
        XCTAssertTrue(username.waitForExistence(timeout: 15))
        username.tap()
        field.tap()
        Thread.sleep(forTimeInterval: 2)
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let systemLabels = ["Passwords", "AutoFill Password", "AutoFill", "Password AutoFill", "Other Passwords", "AutoFill Passwords", "Choose Password"]
        func findSystemControl(_ labels: [String]) -> XCUIElement? {
            for target in [safari, springboard] {
                for label in labels {
                    let candidate = target.buttons.matching(NSPredicate(format: "label ==[c] %@", label)).firstMatch
                    if candidate.exists && candidate.isHittable { return candidate }
                    let menu = target.menuItems.matching(NSPredicate(format: "label ==[c] %@", label)).firstMatch
                    if menu.exists && menu.isHittable { return menu }
                    let cell = target.cells.matching(NSPredicate(format: "label ==[c] %@", label)).firstMatch
                    if cell.exists && cell.isHittable { return cell }
                    if label == "KIYO" {
                        let providerLabel = target.staticTexts.matching(NSPredicate(format: "label == %@", label)).firstMatch
                        if providerLabel.exists && providerLabel.isHittable { return providerLabel }
                    }
                }
            }
            return nil
        }
        var menu: XCUIElement?
        let menuDeadline = Date().addingTimeInterval(10)
        repeat {
            menu = findSystemControl(systemLabels)
            if menu == nil { Thread.sleep(forTimeInterval: 0.5) }
        } while menu == nil && Date() < menuDeadline
        if menu == nil {
            field.press(forDuration: 1.1)
            menu = findSystemControl(systemLabels)
        }
        try XCTUnwrap(menu, "Native password AutoFill menu unavailable: \(safari.debugDescription)").tap()
        // The previous failure tapped the same keyboard Passwords button
        // twice in quick succession. Wait for the actual provider chooser
        // instead; never reopen/dismiss it by replaying the keyboard button.
        var selectedProvider = false
        var selectedAlternatives = false
        var pin: XCUIElement?
        let providerDeadline = Date().addingTimeInterval(40)
        repeat {
            for target in [safari, springboard] {
                let input = target.secureTextFields.matching(NSPredicate(format: "label == %@", "PIN 번호")).firstMatch
                if input.exists && input.isHittable { pin = input; break }
            }
            if pin != nil { break }
            if !selectedProvider, let provider = findSystemControl(["KIYO"]) {
                provider.tap()
                selectedProvider = true
            } else if !selectedAlternatives,
                      let alternatives = findSystemControl(["Other Passwords", "Other Options", "More Options", "Choose Password Manager"]) {
                alternatives.tap()
                selectedAlternatives = true
            }
            Thread.sleep(forTimeInterval: 0.5)
        } while Date() < providerDeadline
        let visiblePIN = try XCTUnwrap(pin, "Actual provider PIN prompt missing: \(safari.debugDescription)\nSpringBoard: \(springboard.debugDescription)")
        visiblePIN.tap()
        visiblePIN.typeText("184726")
        let confirm = try XCTUnwrap(findSystemControl(["확인"]), "Provider PIN confirmation missing")
        confirm.tap()
        let candidate = NSPredicate(format: "label CONTAINS %@ AND label CONTAINS %@", "fixture-autofill@example.invalid", "127.0.0.1")
        let fromSafari = safari.buttons.matching(candidate).firstMatch
        let fromSystem = springboard.buttons.matching(candidate).firstMatch
        let selection = fromSafari.waitForExistence(timeout: 15) ? fromSafari : fromSystem
        XCTAssertTrue(selection.waitForExistence(timeout: 15), "Only exact requested domain candidate is accepted")
        selection.tap()
        // Do not submit credentials to a server: JS compares synthetic values only in local page.
        let check = safari.buttons["Check synthetic credentials"].firstMatch
        XCTAssertTrue(check.waitForExistence(timeout: 15))
        check.tap()
        XCTAssertTrue(safari.staticTexts["Synthetic credentials matched"].waitForExistence(timeout: 20), "Both fields must be filled by the actual OS provider")
        app.activate()
        tap(button(app, "해제"))
        XCTAssertTrue(button(app, "사용").waitForExistence(timeout: 15))
    }

    func testActualClipboardExpiresAcrossAppsAndPreservesOtherAppValue() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        openProviderVault(app)
        tap(button(app, "계정 추가"))
        tap(button(app, "로그인"))
        func fill(_ query: XCUIElementQuery, label: String, value: String) {
            // The next field can initially be underneath the previous
            // keyboard (actual clipboard test focus failure). Dismiss the
            // real keyboard with its visible Done, then focus the next input.
            let done = app.toolbars.buttons["Done"].firstMatch
            if app.keyboards.firstMatch.exists && done.exists && done.isHittable { done.tap() }
            let field = query.matching(NSPredicate(format: "label == %@", label)).firstMatch
            tap(field)
            XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 10), "Actual keyboard required for \(label)")
            field.typeText(value)
        }
        fill(app.textFields, label: "제목", value: "Clipboard synthetic fixture")
        fill(app.secureTextFields, label: "비밀번호 내용", value: "KiyoSimulatorSecret2027!")
        tap(button(app, "저장"))
        // Saving opens the actual account detail asynchronously; do not
        // infer a missing detail from an immediate exists() snapshot.
        let copy = button(app, "비밀번호 복사")
        if !copy.waitForExistence(timeout: 15) {
            let account = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Clipboard synthetic fixture")).firstMatch
            tap(account)
        }
        XCTAssertTrue(copy.waitForExistence(timeout: 20) && copy.isHittable,
            "Actual saved-account detail must expose the password copy control: \(app.debugDescription)")

        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        safari.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        safari.launch()
        if safari.buttons["Continue"].exists { safari.buttons["Continue"].tap() }
        let address = safari.textFields.matching(NSPredicate(format: "label CONTAINS[c] %@ OR label CONTAINS[c] %@ OR label CONTAINS[c] %@", "Address", "Search", "website")).firstMatch
        XCTAssertTrue(address.waitForExistence(timeout: 30))
        address.tap()
        address.typeText("https://127.0.0.1:18765/clipboard.html\n")
        XCTAssertTrue(safari.staticTexts["Local clipboard fixture"].waitForExistence(timeout: 30))
        let field = safari.textFields["Paste fixture value"].firstMatch
        let check = safari.buttons["Check pasted value"].firstMatch
        let clear = safari.buttons["Clear field"].firstMatch
        func paste(usingMenuRequired: Bool) throws {
            tap(field)
            field.press(forDuration: 1.1)
            let menuItem = safari.menuItems["Paste"].firstMatch
            let pasteButton = safari.buttons["Paste"].firstMatch
            let entry = menuItem.exists && menuItem.isHittable ? menuItem : pasteButton
            if entry.exists && entry.isHittable {
                entry.tap()
                for surface in [safari, springboard] {
                    let allow = surface.buttons["Allow Paste"].firstMatch
                    if allow.waitForExistence(timeout: 2) && allow.isHittable { allow.tap(); break }
                }
            } else if usingMenuRequired {
                XCTFail("Actual iOS Paste action not offered: \(safari.debugDescription)")
            }
            tap(check)
        }
        func copyFromKIYO() {
            app.activate()
            tap(button(app, "비밀번호 복사"))
            XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@ OR label CONTAINS %@", "복사했습니다", "복사됨")).firstMatch.waitForExistence(timeout: 5))
            safari.activate()
        }
        // Positive control proves the real UIPasteboard transfer.
        copyFromKIYO()
        try paste(usingMenuRequired: true)
        XCTAssertTrue(safari.staticTexts["KIYO value pasted"].waitForExistence(timeout: 5))
        tap(clear)
        copyFromKIYO()
        // Remain in another app beyond the native 30s expiration, not a mocked timer.
        Thread.sleep(forTimeInterval: 34)
        try paste(usingMenuRequired: false)
        XCTAssertTrue(safari.staticTexts["No value pasted"].waitForExistence(timeout: 5))
        // Re-copy from KIYO, overwrite with a different app, then wait longer than
        // the KIYO expiry. Its old ownership must never erase the new clipboard.
        tap(clear)
        copyFromKIYO()
        tap(safari.buttons["Copy other app value"])
        XCTAssertTrue(safari.staticTexts["Other app value copied"].waitForExistence(timeout: 5))
        Thread.sleep(forTimeInterval: 34)
        try paste(usingMenuRequired: true)
        XCTAssertTrue(safari.staticTexts["Other app value pasted"].waitForExistence(timeout: 5))
    }
    func testActualSafariPasskeyRegistrationAndAssertion() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        openProviderVault(app)
        activateProvider(app)
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        safari.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        safari.launch()
        if safari.buttons["Continue"].exists { safari.buttons["Continue"].tap() }
        let address = safari.textFields.matching(NSPredicate(format: "label CONTAINS[c] %@ OR label CONTAINS[c] %@ OR label CONTAINS[c] %@", "Address", "Search", "website")).firstMatch
        XCTAssertTrue(address.waitForExistence(timeout: 30))
        address.tap()
        address.typeText("https://localhost:18765/passkey.html\n")
        XCTAssertTrue(safari.staticTexts["Local WebAuthn fixture"].waitForExistence(timeout: 30), "Trusted loopback must load")
        XCTAssertTrue(safari.staticTexts["Ready for registration"].waitForExistence(timeout: 15), "Fixture script must be running before a real click")
        func recordPicker(_ title: String) {
            let snapshot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            snapshot.name = title
            snapshot.lifetime = .keepAlways
            add(snapshot)
            print("\(title):\n\(springboard.debugDescription)")
            if safari.state == .runningForeground { print("Safari foreground:\n\(safari.debugDescription)") }
        }
        // Resolve system controls in the foreground system app first.
        // Safari's background remote accessibility hierarchy was repeatedly
        // unavailable and caused XCTest's automatic 31s snapshot retries.
        func systemChoice(_ predicate: NSPredicate) -> XCUIElement? {
            // Exact provider label rather than contains("KIYO"): SpringBoard
            // has a status-bar Return to KIYO breadcrumb that switches apps.
            let surfaces = safari.state == .runningForeground ? [springboard, safari] : [springboard]
            for surface in surfaces {
                let candidates = [surface.buttons.matching(predicate).firstMatch,
                                  surface.cells.matching(predicate).firstMatch,
                                  surface.staticTexts.matching(predicate).firstMatch]
                if let visible = candidates.first(where: { $0.exists && $0.isHittable && $0.identifier != "breadcrumb" }) { return visible }
            }
            return nil
        }
        func unlockProvider(register: Bool) throws {
            Thread.sleep(forTimeInterval: 2)
            recordPicker(register ? "Native registration picker initial" : "Native assertion picker initial")
            let deadline = Date().addingTimeInterval(30)
            var input: XCUIElement?
            var selectedProvider = false
            var openedAlternatives = false
            var continuedProvider = false
            repeat {
                let systemPIN = springboard.secureTextFields["PIN 번호"].firstMatch
                if systemPIN.exists && systemPIN.isHittable { input = systemPIN; break }
                let otherDevices = springboard.staticTexts["Other Devices"].firstMatch
                let back = springboard.navigationBars.buttons["Back"].firstMatch
                if otherDevices.exists && back.exists && back.isHittable {
                    openedAlternatives = true
                    back.tap()
                    Thread.sleep(forTimeInterval: 0.7)
                    recordPicker("Native picker after Other Devices Back")
                    continue
                }
                // The OS can preselect KIYO. Actual b0c full CI showed
                // "A passkey for ... will be saved in “KIYO”" and Add
                // Passkey. This is the local provider choice, not the
                // separate More Options / Other Devices route.
                if register && !continuedProvider {
                    let destination = springboard.staticTexts.matching(NSPredicate(
                        format: "label CONTAINS %@ AND label CONTAINS %@ AND label CONTAINS %@",
                        "kiyo-fixture@example.invalid", "will be saved in", "“KIYO”")).firstMatch
                    let addPasskey = springboard.staticTexts["Add Passkey"].firstMatch
                    if destination.exists && addPasskey.exists && addPasskey.isHittable {
                        recordPicker("OS names KIYO as registration destination")
                        addPasskey.tap()
                        selectedProvider = true
                        continuedProvider = true
                        Thread.sleep(forTimeInterval: 0.7)
                        recordPicker("Native picker after Add Passkey in KIYO")
                        continue
                    }
                }
                if !selectedProvider {
                    if let provider = systemChoice(NSPredicate(format: "label ==[c] %@", "KIYO")) {
                        provider.tap()
                        selectedProvider = true
                        Thread.sleep(forTimeInterval: 0.7)
                        recordPicker("Native picker after selecting KIYO")
                    } else if !openedAlternatives,
                              let alternatives = systemChoice(NSPredicate(format: "label IN %@", ["Other Options", "More Options", "Other Passwords", "Use Another Passkey", "Other Passkeys", "Other Sign-In Options"])) {
                        alternatives.tap()
                        openedAlternatives = true
                        Thread.sleep(forTimeInterval: 0.7)
                        recordPicker("Native picker alternatives")
                    }
                } else if !continuedProvider,
                          let next = systemChoice(NSPredicate(format: "label == %@", "Continue")) {
                    next.tap()
                    continuedProvider = true
                    Thread.sleep(forTimeInterval: 0.7)
                    recordPicker("Native picker after continuing KIYO")
                }
                // Only query Safari's view after the explicit KIYO selection.
                // It may host the extension's remote UI rather than SpringBoard.
                if safari.state == .runningForeground {
                    let safariPIN = safari.secureTextFields["PIN 번호"].firstMatch
                    if safariPIN.exists && safariPIN.isHittable { input = safariPIN; break }
                }
                Thread.sleep(forTimeInterval: 0.5)
            } while Date() < deadline
            if input == nil { recordPicker("Native picker without KIYO PIN") }
            let pin = try XCTUnwrap(input, "KIYO native provider PIN prompt required. See native picker screenshot and SpringBoard hierarchy.")
            pin.tap()
            pin.typeText("184726")
            let label = register ? "등록" : "확인"
            let confirm = systemChoice(NSPredicate(format: "label == %@", label))
                ?? safari.buttons[label].firstMatch
            XCTAssertTrue(confirm.waitForExistence(timeout: 10) && confirm.isHittable, "Credential provider PIN action required")
            recordPicker("Native PIN filled before confirming")
            confirm.tap()
            Thread.sleep(forTimeInterval: 1)
            recordPicker("Native PIN action result")
        }
        let registration = safari.buttons["Create synthetic passkey"]
        XCTAssertTrue(registration.waitForExistence(timeout: 15) && registration.isHittable)
        registration.tap()
        Thread.sleep(forTimeInterval: 2)
        // A first click must actually change the fixture state. In the
        // previous screenshot it stayed Not checked, before any OS chooser.
        if safari.staticTexts["Ready for registration"].exists && registration.isHittable {
            recordPicker("Registration click not yet delivered")
            registration.tap()
        }
        try unlockProvider(register: true)
        // Match the RP request's 90s bound, so an OS rejection is captured
        // rather than being masked by an earlier 30s test timeout.
        let registrationResult = safari.staticTexts.matching(NSPredicate(
            format: "label == %@ OR label BEGINSWITH %@", "Registration verified", "Registration failed:")).firstMatch
        let registrationFinished = registrationResult.waitForExistence(timeout: 95)
        if !registrationFinished || registrationResult.label != "Registration verified" {
            recordPicker("Safari registration result missing or rejected")
        }
        XCTAssertTrue(registrationFinished, "Real WebAuthn registration did not return before the RP timeout")
        XCTAssertEqual(registrationResult.label, "Registration verified", "Actual WebAuthn registration must return a verified RP bound public key")
        let assertion = safari.buttons["Use synthetic passkey"]
        XCTAssertTrue(assertion.waitForExistence(timeout: 15) && assertion.isHittable)
        assertion.tap()
        try unlockProvider(register: false)
        let choice = NSPredicate(format: "label CONTAINS %@ AND label CONTAINS %@", "kiyo-fixture@example.invalid", "localhost")
        let first = safari.buttons.matching(choice).firstMatch
        let other = springboard.buttons.matching(choice).firstMatch
        let selected = first.waitForExistence(timeout: 15) ? first : other
        XCTAssertTrue(selected.waitForExistence(timeout: 15), "Only the registered credential may be offered")
        selected.tap()
        XCTAssertTrue(safari.staticTexts["Assertion signature verified"].waitForExistence(timeout: 30), "Actual Safari assertion must verify using independently imported public key")
        app.activate()
        tap(button(app, "해제"))
        XCTAssertTrue(button(app, "사용").waitForExistence(timeout: 15))
    }

}
// Actual UIDocumentPicker + device-local Files provider. No direct file seeding,
// no HTML upload substitution, no private test identifiers. CI uses a disposable simulator.
final class KiyoFilesUITests: XCTestCase {
    private func button(_ app: XCUIApplication, _ title: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label == %@ OR label BEGINSWITH %@", title, title + " ")).firstMatch
    }
    private func tap(_ element: XCUIElement, timeout: TimeInterval = 30, file: StaticString = #filePath, line: UInt = #line) {
        let exists = element.waitForExistence(timeout: timeout)
        let app = XCUIApplication()
        let done = app.toolbars.buttons["Done"].firstMatch
        if exists && element.elementType == .button && app.keyboards.firstMatch.exists && done.exists && done.isHittable { done.tap() }
        if !exists { print(app.debugDescription) }
        XCTAssertTrue(exists, "Expected user-facing control \(element)", file: file, line: line)
        element.tap()
    }
    private func fill(_ element: XCUIElement, _ text: String, replace: Bool = false) {
        tap(element)
        if replace, let old = element.value as? String, !old.isEmpty {
            element.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: old.count))
        }
        element.typeText(text)
    }
    private func visibleFileNode(_ app: XCUIApplication, _ label: String, timeout: TimeInterval = 20) -> XCUIElement? {
        let deadline = Date().addingTimeInterval(timeout)
        let predicate = NSPredicate(format: "label == %@ OR label BEGINSWITH %@", label, label + ",")
        repeat {
            let found = app.descendants(matching: .any).matching(predicate).allElementsBoundByIndex.first { $0.exists && $0.isHittable }
            if let found { return found }
            Thread.sleep(forTimeInterval: 0.5)
        } while Date() < deadline
        return nil
    }
    private func localFolder(_ app: XCUIApplication) throws {
        // Files remembers its previous location. The save picker can open
        // directly in KIYO while its BackButton changes Browse -> On My iPhone.
        // Inspect the current folder heading before choosing a new location,
        // and query visible controls dynamically rather than holding an AX
        // index from an asynchronously changing navigation stack.
        let current = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "KIYO, Actions Menu")).firstMatch
        let currentNavigation = app.navigationBars["KIYO"].firstMatch
        let deadline = Date().addingTimeInterval(35)
        while Date() < deadline {
            if current.exists || currentNavigation.exists { return }
            let local = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "On My iPhone")).firstMatch
            if local.exists && local.isHittable {
                // If already viewing the local root, the folder is a
                // visible collection cell rather than a hidden app title.
                let folder = app.collectionViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@ OR label BEGINSWITH %@", "KIYO", "KIYO,")).firstMatch
                if folder.exists && folder.isHittable {
                    folder.tap()
                } else {
                    local.tap()
                }
                Thread.sleep(forTimeInterval: 0.7)
                continue
            }
            let browse = app.buttons["Browse"].firstMatch
            let locations = app.buttons["Locations"].firstMatch
            if browse.exists && browse.isHittable { browse.tap() }
            else if locations.exists && locations.isHittable { locations.tap() }
            else if let folder = visibleFileNode(app, "KIYO", timeout: 1),
                    folder.elementType == .cell {
                folder.tap()
            }
            Thread.sleep(forTimeInterval: 0.7)
        }
        XCTFail("Actual local KIYO folder must be shown: \(app.debugDescription)")
        throw NSError(domain: "KiyoFilesUITests", code: 1)
    }
    private func text(_ app: XCUIApplication, _ label: String, secure: Bool = false) -> XCUIElement {
        let query = secure ? app.secureTextFields : app.textFields
        return query.matching(NSPredicate(format: "label == %@", label)).firstMatch
    }
    private func moveToHome(_ app: XCUIApplication) {
        // The account sheet animates closed; wait for a real control rather
        // than mistaking that transition for a different settings route.
        let settings = button(app, "설정")
        let back = button(app, "뒤로 가기")
        let deadline = Date().addingTimeInterval(20)
        while Date() < deadline {
            if settings.exists && settings.isHittable { settings.tap(); break }
            if back.exists && back.isHittable { back.tap(); break }
            Thread.sleep(forTimeInterval: 0.4)
        }
        tap(app.links.matching(NSPredicate(format: "label BEGINSWITH %@", "파일 관리")).firstMatch)
        tap(button(app, "이동")); tap(button(app, "이동"))
    }
    func testAutomaticBackupCreatesThreeActualFileGenerations() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        if button(app, "건너뛰기").waitForExistence(timeout: 45) { button(app, "건너뛰기").tap() }
        if button(app, "안내 그만 보기").waitForExistence(timeout: 15) { button(app, "안내 그만 보기").tap() }
        let name = "AutoBackup-simulator-" + String(UUID().uuidString.prefix(8))
        tap(button(app, "파일 만들기"), timeout: 45)
        fill(app.textFields.firstMatch, name)
        tap(button(app, "다음"))
        fill(app.secureTextFields.firstMatch, "184726")
        tap(button(app, "생성"))
        tap(button(app, "설정"))
        tap(app.links.matching(NSPredicate(format: "label BEGINSWITH %@", "백업")).firstMatch)
        tap(app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", "자동 백업")).firstMatch)
        fill(text(app, "현재 PIN", secure: true), "184726")
        fill(text(app, "자동백업 비밀번호", secure: true), "SyntheticAutoBackup2027!")
        fill(text(app, "비밀번호 확인", secure: true), "SyntheticAutoBackup2027!")
        tap(button(app, "설정"))
        tap(button(app, "폴더 선택"))
        try localFolder(app)
        let folderConfirm = app.buttons["Open"].firstMatch
        let choose = app.buttons["Select"].firstMatch
        if folderConfirm.waitForExistence(timeout: 5) { tap(folderConfirm) }
        else { tap(choose) }
        XCTAssertTrue(app.staticTexts["자동 백업 위치가 설정되고 첫 백업이 완료되었습니다."].waitForExistence(timeout: 30),
            "A real directory grant and first encrypted backup are required")
        XCTAssertTrue(app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", "자동 백업")).firstMatch.exists)

        // Rotation is intentionally once per unlocked session. Restart + unlock
        // and mutate through the app twice to obtain both previous generations.
        for n in 1...2 {
            app.terminate()
            app.launch()
            let pin = app.secureTextFields.firstMatch
            XCTAssertTrue(pin.waitForExistence(timeout: 90))
            fill(pin, "184726")
            tap(button(app, "확인"))
            tap(button(app, "계정 추가"))
            tap(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "로그인")).firstMatch)
            fill(text(app, "제목"), "AutoBackup generation \(n)")
            fill(text(app, "아이디/이메일 내용"), "synthetic-\(n)@example.invalid")
            tap(button(app, "저장"))
            let title = "AutoBackup generation \(n)"
            let row = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", title)).firstMatch
            let detail = app.staticTexts[title].firstMatch
            // A successful save normally opens the actual account detail
            // sheet (title exposed as StaticText), not the underlying row.
            let opened = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
                (detail.exists && self.button(app, "닫기").exists) || (row.exists && row.isHittable)
            }, object: app)
            XCTAssertEqual(XCTWaiter.wait(for: [opened], timeout: 30), .completed,
                "Saved account must be shown: \(app.debugDescription)")
            if button(app, "닫기").exists { tap(button(app, "닫기")) }
            XCTAssertTrue(row.waitForExistence(timeout: 15) && row.isHittable,
                "Saved account must be visible in the actual list: \(app.debugDescription)")
            XCTAssertTrue(app.staticTexts["자동 백업됨"].waitForExistence(timeout: 30),
                "Local save alone is insufficient: \(app.debugDescription)")
        }
        moveToHome(app)
        tap(button(app, "파일 선택"))
        tap(button(app, "파일 선택"))
        if visibleFileNode(app, name + ".json", timeout: 5) == nil && visibleFileNode(app, name, timeout: 5) == nil {
            try localFolder(app)
        }
        let latest = visibleFileNode(app, name + ".json") ?? visibleFileNode(app, name)
        let previous = visibleFileNode(app, name + ".prev1.json") ?? visibleFileNode(app, name + ".prev1")
        let previous2 = visibleFileNode(app, name + ".prev2.json") ?? visibleFileNode(app, name + ".prev2")
        XCTAssertNotNil(latest, "Actual latest file in selected folder")
        XCTAssertNotNil(previous, "Actual previous generation in selected folder")
        XCTAssertNotNil(previous2, "Actual second previous generation in selected folder")
        // Restore the previous generation, not the original internal vault.
        // Selecting an actual Files grid cell can merely select it first;
        // prefer the displayed file name and wait for the actual dual-secret
        // form, just as in the independently verified manual Files restore.
        let previousName = name + ".prev1"
        let previousFileLabel = app.staticTexts[previousName + ".json"].firstMatch
        let hiddenExtensionLabel = app.staticTexts[previousName].firstMatch
        if previousFileLabel.exists && previousFileLabel.isHittable { previousFileLabel.tap() }
        else if hiddenExtensionLabel.exists && hiddenExtensionLabel.isHittable { hiddenExtensionLabel.tap() }
        else { try XCTUnwrap(previous).tap() }
        let backupPin = text(app, "PIN 번호", secure: true)
        let backupPassword = text(app, "자동백업 비밀번호", secure: true)
        if !backupPassword.waitForExistence(timeout: 8),
           let stillVisible = visibleFileNode(app, previousName + ".json", timeout: 3)
               ?? visibleFileNode(app, previousName, timeout: 3),
           stillVisible.isHittable {
            stillVisible.tap()
        }
        XCTAssertTrue(backupPassword.waitForExistence(timeout: 30),
            "Previous Files generation must open the actual dual-secret form: \(app.debugDescription)")
        XCTAssertTrue(backupPin.exists, "Previous generation also requires the original PIN")
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", previousName)).firstMatch.exists,
            "Selected file must be prev1, not current/internal vault: \(app.debugDescription)")
        fill(backupPin, "184726")
        fill(backupPassword, "SyntheticAutoBackup2027!")
        tap(button(app, "열기"))
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "AutoBackup generation 1")).firstMatch.waitForExistence(timeout: 30))
        XCTAssertFalse(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "AutoBackup generation 2")).firstMatch.exists, "Previous generation must not contain the latest modification")
        moveToHome(app)
        XCTAssertTrue(button(app, name + ".json 선택").waitForExistence(timeout: 20), "Original vault must remain")
    }
    func testEncryptedExportThroughFilesAndRestoreThroughFiles() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        if button(app, "건너뛰기").waitForExistence(timeout: 45) { button(app, "건너뛰기").tap() }
        if button(app, "안내 그만 보기").waitForExistence(timeout: 15) { button(app, "안내 그만 보기").tap() }
        tap(button(app, "파일 만들기"), timeout: 45)
        let name = "Files-simulator-" + String(UUID().uuidString.prefix(8))
        fill(app.textFields.firstMatch, name)
        tap(button(app, "다음"))
        fill(app.secureTextFields.firstMatch, "184726")
        tap(button(app, "생성"))
        tap(button(app, "계정 추가"))
        tap(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "로그인")).firstMatch)
        fill(text(app, "제목"), "Files round-trip synthetic")
        fill(text(app, "아이디/이메일 내용"), "files-fixture@example.invalid")
        tap(button(app, "저장"))
        XCTAssertTrue(app.staticTexts["Files round-trip synthetic"].waitForExistence(timeout: 30))
        if button(app, "닫기").exists { button(app, "닫기").tap() }
        tap(button(app, "설정"))
        tap(app.links.matching(NSPredicate(format: "label BEGINSWITH %@", "백업")).firstMatch)
        tap(button(app, "저장"))
        // Every vault name is unique already; use the product default export name.
        let exportName = name + "-backup"
        XCTAssertEqual(text(app, "파일 이름").value as? String, exportName)
        fill(text(app, "내보내기 비밀번호", secure: true), "SyntheticBackup2026!")
        fill(text(app, "비밀번호 확인", secure: true), "SyntheticBackup2026!")
        tap(button(app, "저장"))
        try localFolder(app)
        tap(app.buttons["Save"].firstMatch)
        XCTAssertTrue(app.staticTexts["백업 파일을 저장했습니다."].waitForExistence(timeout: 30))
        moveToHome(app)
        tap(button(app, "파일 선택")); tap(button(app, "파일 선택"))
        var file = visibleFileNode(app, exportName, timeout: 5) ?? visibleFileNode(app, exportName + ".json", timeout: 5)
        if file == nil {
            try localFolder(app)
            file = visibleFileNode(app, exportName, timeout: 10) ?? visibleFileNode(app, exportName + ".json", timeout: 10)
        }
        let exportedFile = try XCTUnwrap(file, "The actual file exported via Files must be listed")
        let fileLabel = app.staticTexts[exportName + ".json"].firstMatch
        if fileLabel.exists && fileLabel.isHittable { fileLabel.tap() }
        else { exportedFile.tap() }
        let passwordInput = text(app, "내보내기 비밀번호", secure: true)
        if !passwordInput.waitForExistence(timeout: 8), exportedFile.exists && exportedFile.isHittable {
            exportedFile.tap()
        }
        XCTAssertTrue(passwordInput.waitForExistence(timeout: 30), "Actual native picker must deliver the selected JSON file")
        fill(text(app, "내보내기 비밀번호", secure: true), "InvalidBackup000000!")
        tap(button(app, "열기"))
        XCTAssertTrue(app.staticTexts["비밀번호가 맞지 않거나 파일이 손상되었습니다."].waitForExistence(timeout: 30))
        fill(text(app, "내보내기 비밀번호", secure: true), "SyntheticBackup2026!")
        tap(button(app, "열기"))
        let restoredRow = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Files round-trip synthetic")).firstMatch
        XCTAssertTrue(restoredRow.waitForExistence(timeout: 30))
        tap(restoredRow)
        XCTAssertTrue(app.staticTexts["files-fixture@example.invalid"].waitForExistence(timeout: 15))
        tap(button(app, "닫기"))
        moveToHome(app)
        XCTAssertTrue(button(app, name + ".json 선택").waitForExistence(timeout: 20), "Original vault must still exist")
    }
}