package com.kiyo.app.e2e.pageobjects

import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import com.kiyo.app.e2e.testutil.DocumentsUiDriver
import com.kiyo.app.e2e.testutil.WebViewTestHelper

/**
 * 설정 > Data의 백업 저장/불러오기와 자동백업 비밀번호 변경, 보안 > PIN 변경 (DataSection.tsx, SecuritySection.tsx).
 * 전제: 설정 화면(SettingsPage.navigateToSettings)에 있다.
 *
 * 저장은 시스템 파일 만들기 화면, 불러오기는 WebView 파일 입력 → 시스템 파일 열기 화면을 거친다.
 * 둘 다 [DocumentsUiDriver]가 조작한다.
 */
class BackupPage(helper: WebViewTestHelper, private val device: UiDevice) : BasePage(helper) {

    override val markers = listOf("백업", "복원")

    private val docs = DocumentsUiDriver(device)

    companion object {
        const val BACKUP_SAVED = "백업 파일을 저장했습니다."
        const val RESTORE_DIALOG_TITLE = "파일 열기"
        const val RESTORE_ERROR_CREDENTIALS = "PIN 또는 자동백업 비밀번호가 올바르지 않습니다."
        const val PASSWORD_CHANGED = "자동백업 비밀번호를 바꿨습니다."
        const val PASSWORD_CHANGE_TITLE = "자동백업 비밀번호 변경"
        const val PIN_CHANGED = "PIN이 변경되었습니다."
        const val FILE_RENAMED = "파일 이름이 변경되었습니다."
        const val FORM_ERROR_XPATH = "//*[@data-testid='form-dialog-error']"
        private const val PIN_PLACEHOLDER = "4~20자 PIN"
    }

    private fun submitOfFormWith(inputXPath: String) = "//form[.$inputXPath]//button[@type='submit']"

    /** 설정 행(라벨이 정확히 [rowLabel]) 안의 [buttonLabel] 버튼 XPath. 같은 문구의 버튼이 여러 행에 있어 행으로 한정한다. */
    private fun rowButton(rowLabel: String, buttonLabel: String) =
        "//*[normalize-space(text())='$rowLabel']/ancestor::*[.//button][1]//button[contains(normalize-space(.), '$buttonLabel')]"

    /**
     * 백업 "저장" → 파일 이름/PIN 입력 → 시스템 파일 만들기 화면에서 저장.
     * @return 저장된 파일 이름(.json 포함)
     */
    fun saveBackup(fileStem: String, pin: String): String {
        log("saveBackup: $fileStem")
        if (!helper.clickByXPath(rowButton("백업", "저장"), "backup save button")) {
            throw AssertionError("Could not click backup '저장'")
        }
        if (!helper.waitForText("백업 파일 저장", 5000)) throw AssertionError("Backup save dialog did not open")
        if (!helper.typeByXPath("//input[@id='vault-name-input']", fileStem, "backup file name")) {
            throw AssertionError("Could not type backup file name")
        }
        if (!helper.typeByPlaceholder(PIN_PLACEHOLDER, pin, "backup PIN")) {
            throw AssertionError("Could not type backup PIN")
        }
        if (!helper.clickByXPath(submitOfFormWith("//input[@id='vault-name-input']"), "backup save submit")) {
            throw AssertionError("Could not submit backup save dialog")
        }
        if (!docs.saveDocument()) {
            helper.captureScreen("backup_create_document_failed")
            throw AssertionError("Could not save the backup file in the system file screen")
        }
        if (!helper.waitForText(BACKUP_SAVED, 15000)) {
            throw AssertionError("Backup saved message not shown")
        }
        log("Backup saved: $fileStem.json")
        return "$fileStem.json"
    }

    /**
     * "불러오기" → 파일 선택(시스템 파일 열기 화면) → PIN(+ 자동백업 비밀번호) 입력 → "열기".
     * 결과 확인은 호출자가 한다(성공이면 계정 목록, 실패면 [FORM_ERROR_XPATH]).
     */
    fun openRestoreDialogAndPick(fileName: String, devicePath: String?) {
        log("restore: pick $fileName ($devicePath)")
        if (!helper.clickByXPath(rowButton("복원", "불러오기"), "restore button")) {
            throw AssertionError("Could not click '불러오기'")
        }
        if (!helper.waitForText(RESTORE_DIALOG_TITLE, 5000)) throw AssertionError("Restore dialog did not open")
        // WebView는 사용자 입력 직후가 아니면 파일 선택 창을 막는다("File chooser dialog can only be
        // shown with a user activation"). Espresso-Web 클릭은 JS 클릭이라 실제 터치로 누른다.
        val selectButton = device.wait(Until.findObject(By.text("파일 선택")), 5000)
            ?: throw AssertionError("'파일 선택' button not found")
        selectButton.click()
        log("Tapped '파일 선택' with a real touch")
        if (!docs.openFile(fileName, devicePath)) {
            helper.captureScreen("restore_pick_file_failed")
            throw AssertionError("Could not pick '$fileName' in the system file screen")
        }
        // 파일명은 "<span>파일명:</span> {file.name}"으로 그려져 text()의 첫 텍스트 노드가 공백이라,
        // 행 전체 문자열(.)로 비교한다.
        if (!helper.waitForElement("//div[span[contains(text(), '파일명')] and contains(., '$fileName')]", 10000)) {
            throw AssertionError("Picked file name '$fileName' not shown in restore dialog")
        }
    }

    /** 복원 다이얼로그가 열린 상태에서 PIN(과 자동백업 비밀번호)을 넣고 "열기"를 누른다. */
    fun submitRestore(pin: String, backupPassword: String? = null) {
        if (!helper.typeByPlaceholder(PIN_PLACEHOLDER, pin, "restore PIN")) {
            throw AssertionError("Could not type restore PIN")
        }
        if (backupPassword != null) {
            val field = "//input[@data-testid='restore-backup-password']"
            if (!helper.waitForElement(field, 5000)) {
                throw AssertionError("Auto-backup password field not shown — file was not recognized as an auto-backup (v2) file")
            }
            if (!helper.typeByXPath(field, backupPassword, "restore backup password")) {
                throw AssertionError("Could not type auto-backup password")
            }
        }
        if (!helper.clickByXPath(submitOfFormWith("//input[@placeholder='$PIN_PLACEHOLDER']"), "restore submit")) {
            throw AssertionError("Could not submit restore dialog")
        }
    }

    /** 복원 실패 문구를 기다린다. */
    fun expectRestoreError(expected: String) {
        if (!helper.waitForText(expected, 20000)) {
            val shown = helper.getTextByXPath(FORM_ERROR_XPATH)
            throw AssertionError("Expected restore error '$expected' but saw '${shown ?: "(none)"}'")
        }
        log("Restore error shown: $expected")
    }

    /** 복원 성공: 계정 목록으로 이동하고 [accountTitle]이 보인다. */
    fun expectRestoredWithAccount(accountTitle: String) {
        if (!helper.waitForText(AccountsPage.MARKER_TEXT, 30000)) {
            val shown = helper.getTextByXPath(FORM_ERROR_XPATH)
            throw AssertionError("Accounts list not shown after restore (dialog error: ${shown ?: "(none)"})")
        }
        if (!helper.waitForText(accountTitle, 10000)) {
            throw AssertionError("Restored vault does not contain account '$accountTitle'")
        }
        log("Restored vault shows account '$accountTitle'")
    }

    /** 자동백업 비밀번호 "변경" → 현재 PIN + 새 비밀번호. 완료 문구까지 기다린다. */
    fun changeAutoBackupPassword(pin: String, newPassword: String) {
        submitAutoBackupPasswordChange(pin, newPassword)
        if (!helper.waitForText(PASSWORD_CHANGED, 30000)) {
            val shown = helper.getTextByXPath(FORM_ERROR_XPATH)
            throw AssertionError("Password changed message not shown (dialog error: ${shown ?: "(none)"})")
        }
        log("Auto-backup password changed")
    }

    /** 자동백업 비밀번호 변경 다이얼로그를 열어 값을 넣고 제출만 한다(틀린 PIN 확인용). */
    fun submitAutoBackupPasswordChange(pin: String, newPassword: String) {
        if (!helper.clickByXPath(rowButton(SettingsPage.AUTO_BACKUP_PASSWORD_ROW, "변경"), "auto-backup password change")) {
            throw AssertionError("Could not click auto-backup password '변경'")
        }
        if (!helper.waitForText(PASSWORD_CHANGE_TITLE, 5000)) throw AssertionError("Password change dialog did not open")
        if (!helper.typeByXPath("//input[@id='autoBackupPin']", pin, "change: current PIN")) {
            throw AssertionError("Could not type current PIN")
        }
        if (!helper.typeByXPath("//input[@id='autoBackupPassword']", newPassword, "change: new password")) {
            throw AssertionError("Could not type new password")
        }
        if (!helper.typeByXPath("//input[@id='autoBackupPasswordConfirm']", newPassword, "change: confirm")) {
            throw AssertionError("Could not type password confirm")
        }
        if (!helper.clickByXPath(submitOfFormWith("//input[@id='autoBackupPin']"), "change submit")) {
            throw AssertionError("Could not submit password change")
        }
    }

    /** 열린 폼 다이얼로그를 닫는다("취소"). */
    fun cancelDialog() {
        helper.clickByXPath("//form//button[normalize-space(.)='취소']", "dialog cancel")
        Thread.sleep(500)
    }

    /** 보안 > PIN "변경" → 현재 PIN, 새 PIN, 확인. 완료 문구까지 기다린다. */
    fun changePin(currentPin: String, newPin: String) {
        if (!helper.clickByXPath(rowButton("PIN", "변경"), "PIN change button")) {
            throw AssertionError("Could not click PIN '변경'")
        }
        if (!helper.waitForText("현재 PIN을 확인하고", 5000)) throw AssertionError("PIN change dialog did not open")
        if (!helper.typeByXPath("//input[@id='currentPin']", currentPin, "current PIN")) throw AssertionError("Could not type current PIN")
        if (!helper.typeByXPath("//input[@id='newPin']", newPin, "new PIN")) throw AssertionError("Could not type new PIN")
        if (!helper.typeByXPath("//input[@id='confirmPin']", newPin, "confirm PIN")) throw AssertionError("Could not type PIN confirm")
        if (!helper.clickByXPath(submitOfFormWith("//input[@id='newPin']"), "PIN change submit")) {
            throw AssertionError("Could not submit PIN change")
        }
        if (!helper.waitForText(PIN_CHANGED, 60000)) {
            val shown = helper.getTextByXPath(FORM_ERROR_XPATH)
            throw AssertionError("PIN changed message not shown (dialog error: ${shown ?: "(none)"})")
        }
        log("PIN changed")
    }

    /** 보안 > "파일 이름 변경" → 새 이름(확장자 제외) 입력 → 변경. PIN은 묻지 않는다. 완료 문구까지 기다린다. */
    fun renameVault(newStem: String) {
        if (!helper.clickByXPath(rowButton("파일 이름 변경", "변경"), "rename vault button")) {
            throw AssertionError("Could not click '파일 이름 변경' > '변경'")
        }
        val input = "//input[@id='vault-rename-input']"
        if (!helper.waitForElement(input, 5000)) throw AssertionError("Rename dialog did not open")
        if (!helper.typeByXPath(input, newStem, "new file name")) throw AssertionError("Could not type new file name")
        if (!helper.clickByXPath(submitOfFormWith(input), "rename submit")) {
            throw AssertionError("Could not submit rename")
        }
        if (!helper.waitForText(FILE_RENAMED, 30000)) {
            val shown = helper.getTextByXPath(FORM_ERROR_XPATH)
            throw AssertionError("File renamed message not shown (dialog error: ${shown ?: "(none)"})")
        }
        log("vault renamed to $newStem")
    }
}
