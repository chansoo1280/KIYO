import XCTest

final class KiyoUITests: XCTestCase {
    private func labeled(_ query: XCUIElementQuery, _ label: String) -> XCUIElement {
        query.matching(NSPredicate(format: "label == %@", label)).firstMatch
    }
    private func button(_ app: XCUIApplication, _ label: String) -> XCUIElement {
        labeled(app.buttons, label)
    }
    private func waitTap(_ element: XCUIElement, timeout: TimeInterval = 20, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(element.waitForExistence(timeout: timeout), "Expected visible control: \(element)", file: file, line: line)
        element.tap()
    }
    func testEncryptedVaultCreationAccountAndRelaunchPIN() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let skip = button(app, "건너뛰기")
        if skip.waitForExistence(timeout: 8) { skip.tap() }
        let guide = button(app, "안내 그만 보기")
        if guide.waitForExistence(timeout: 4) { guide.tap() }
        let create = button(app, "파일 만들기")
        waitTap(create)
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
        waitTap(button(app, "로그인"))
        let title = labeled(app.textFields, "제목")
        XCTAssertTrue(title.waitForExistence(timeout: 15))
        title.tap()
        title.typeText("Native simulator account")
        waitTap(button(app, "저장"))
        XCTAssertTrue(app.staticTexts["Native simulator account"].waitForExistence(timeout: 20))

        app.terminate()
        app.launch()
        let lockedPIN = app.secureTextFields.firstMatch
        XCTAssertTrue(lockedPIN.waitForExistence(timeout: 20))
        lockedPIN.tap()
        lockedPIN.typeText("184726")
        waitTap(button(app, "확인"))
        XCTAssertTrue(app.staticTexts["Native simulator account"].waitForExistence(timeout: 20))
    }
}
