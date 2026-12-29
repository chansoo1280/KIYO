package io.github.chansoo1280.kiyo.e2e.pageobjects

import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.testutil.DocumentsUiDriver
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

class BackupPage(
    helper: WebViewTestHelper,
    private val device: UiDevice,
    private val settingsPage: SettingsPage = SettingsPage(helper, NativeAuthPromptHandler(device)),
) : BasePage(helper) {

    override val markers = listOf("백업")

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
        private const val DIALOG_SELECT_FILE = "//div[@role='dialog']//button[normalize-space(.)='파일 선택']"
        private const val PIN_PLACEHOLDER = "4~20자 PIN"
        private const val EXPORT_NAME_INPUT = "//input[@id='export-name-input']"
        private const val RESTORE_EXPORT_PASSWORD = "//input[@id='restore-export-password']"
    }

    private fun submitOfFormWith(inputXPath: String) = "//form[.$inputXPath]//button[@type='submit']"

    private fun rowButton(rowLabel: String, buttonLabel: String) =
        "//*[normalize-space(text())='$rowLabel']/ancestor::*[.//button][1]//button[contains(normalize-space(.), '$buttonLabel') or contains(@aria-label, '$buttonLabel')]"

    private fun openSection(section: String) = SettingsPage.openSettingsSection(helper, section)

    fun saveBackup(fileStem: String, exportPassword: String): String {
        submitBackupDialog(fileStem, exportPassword)
        if (!docs.saveDocument()) {
            helper.captureScreen("backup_create_document_failed")
            throw AssertionError("Could not save the backup file in the system file screen")
        }
        expectBackupSaved()
        log("Backup saved: $fileStem.json")
        return "$fileStem.json"
    }

    fun overwriteBackup(fileStem: String, exportPassword: String) {
        submitBackupDialog(fileStem, exportPassword)
        if (!docs.replaceDocument("$fileStem.json", confirm = true)) {
            helper.captureScreen("backup_overwrite_failed")
            throw AssertionError("Could not replace '$fileStem.json' in the system file screen")
        }
        expectBackupSaved()
    }

    fun cancelOverwriteBackup(fileStem: String, exportPassword: String) {
        submitBackupDialog(fileStem, exportPassword)
        if (!docs.replaceDocument("$fileStem.json", confirm = false)) {
            helper.captureScreen("backup_overwrite_cancel_failed")
            throw AssertionError("Could not cancel replacing '$fileStem.json' in the system file screen")
        }
        if (!helper.waitForElement("//body[not(.$EXPORT_NAME_INPUT)]", 15000)) {
            throw AssertionError("Backup dialog did not close after cancelling")
        }
        if (helper.isTextPresent(BACKUP_SAVED)) {
            throw AssertionError("Backup saved message shown although replacing was cancelled")
        }
    }

    private fun expectBackupSaved() {
        if (!helper.waitForText(BACKUP_SAVED, 15000)) {
            throw AssertionError("Backup saved message not shown")
        }
    }

    private fun submitBackupDialog(fileStem: String, exportPassword: String) {
        log("submitBackupDialog: $fileStem")
        openSection(SettingsPage.SECTION_DATA)
        if (!helper.clickByXPath(rowButton("백업", "저장"), "backup save button")) {
            throw AssertionError("Could not click backup '저장'")
        }
        if (!helper.waitForText("백업 파일 저장", 5000)) throw AssertionError("Backup save dialog did not open")
        if (!helper.typeByXPath(EXPORT_NAME_INPUT, fileStem, "backup file name")) {
            throw AssertionError("Could not type backup file name")
        }
        if (!helper.typeByXPath("//input[@id='export-password-input']", exportPassword, "export password")) {
            throw AssertionError("Could not type export password")
        }
        if (!helper.typeByXPath("//input[@id='export-password-confirm']", exportPassword, "export password confirm")) {
            throw AssertionError("Could not type export password confirm")
        }
        if (!helper.clickByXPath(submitOfFormWith("//input[@id='export-name-input']"), "backup save submit")) {
            throw AssertionError("Could not submit backup save dialog")
        }
    }

    fun openRestoreDialogAndPick(fileName: String, devicePath: String?) {
        log("restore: pick $fileName ($devicePath)")
        if (!settingsPage.navigateToFileSelection()) throw AssertionError("Could not reach the first screen")
        if (!helper.clickByText("파일 선택", "open file button")) {
            throw AssertionError("Could not click '파일 선택' on the first screen")
        }
        if (!helper.waitForText(RESTORE_DIALOG_TITLE, 5000)) throw AssertionError("Restore dialog did not open")
        tapSelectFileButton()
        if (!docs.openFile(fileName, devicePath)) {
            helper.captureScreen("restore_pick_file_failed")
            throw AssertionError("Could not pick '$fileName' in the system file screen")
        }
        if (!helper.waitForElement("//div[span[contains(text(), '파일명')] and contains(., '$fileName')]", 10000)) {
            throw AssertionError("Picked file name '$fileName' not shown in restore dialog")
        }
    }

    private fun tapSelectFileButton() {
        val target = helper.screenPointOf(DIALOG_SELECT_FILE)
        val button = device.wait(Until.findObjects(By.text("파일 선택")), 5000)
            .orEmpty()
            .firstOrNull { target != null && it.visibleBounds.contains(target.x, target.y) }
        if (button != null) {
            button.click()
            log("Tapped '파일 선택' with a real touch")
            return
        }
        val pageState = helper.evaluateJavascript("document.visibilityState + ' focus=' + document.hasFocus()")
        log("'파일 선택' missing in the accessibility tree (page: $pageState)")
        helper.captureScreen("restore_select_button_missing")
        val point = helper.screenPointOf(DIALOG_SELECT_FILE)
            ?: throw AssertionError("'파일 선택' button not found on the page (page: $pageState)")
        device.click(point.x, point.y)
        log("Tapped '파일 선택' at its place on the screen: $point")
    }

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

    fun submitExportRestore(exportPassword: String) {
        if (!helper.waitForElement(RESTORE_EXPORT_PASSWORD, 5000)) {
            throw AssertionError("Export password field not shown — file was not recognized as an export (v3) file")
        }
        if (!helper.typeByXPath(RESTORE_EXPORT_PASSWORD, exportPassword, "restore export password")) {
            throw AssertionError("Could not type export password")
        }
        if (!helper.clickByXPath(submitOfFormWith(RESTORE_EXPORT_PASSWORD), "restore submit")) {
            throw AssertionError("Could not submit restore dialog")
        }
    }

    fun expectRestoreError(expected: String) {
        if (!helper.waitForText(expected, 20000)) {
            val shown = helper.getTextByXPath(FORM_ERROR_XPATH)
            throw AssertionError("Expected restore error '$expected' but saw '${shown ?: "(none)"}'")
        }
        log("Restore error shown: $expected")
    }

    fun expectRestoredWithAccount(accountTitle: String) {
        if (!helper.waitForElement(AccountsPage.MARKER_XPATH, 30000)) {
            val shown = helper.getTextByXPath(FORM_ERROR_XPATH)
            throw AssertionError("Accounts list not shown after restore (dialog error: ${shown ?: "(none)"})")
        }
        if (!helper.waitForText(accountTitle, 10000)) {
            throw AssertionError("Restored vault does not contain account '$accountTitle'")
        }
        log("Restored vault shows account '$accountTitle'")
    }

    fun changeAutoBackupPassword(pin: String, newPassword: String) {
        submitAutoBackupPasswordChange(pin, newPassword)
        if (!helper.waitForText(PASSWORD_CHANGED, 30000)) {
            val shown = helper.getTextByXPath(FORM_ERROR_XPATH)
            throw AssertionError("Password changed message not shown (dialog error: ${shown ?: "(none)"})")
        }
        log("Auto-backup password changed")
    }

    fun submitAutoBackupPasswordChange(pin: String, newPassword: String) {
        openSection(SettingsPage.SECTION_DATA)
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

    fun cancelDialog() {
        helper.clickByXPath("//form//button[normalize-space(.)='취소']", "dialog cancel")
        Thread.sleep(500)
    }

    fun changePin(currentPin: String, newPin: String, onSubmitted: () -> Unit = {}) {
        openSection(SettingsPage.SECTION_SECURITY)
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
        onSubmitted()
        if (!helper.waitForText(PIN_CHANGED, 60000)) {
            val shown = helper.getTextByXPath(FORM_ERROR_XPATH)
            throw AssertionError("PIN changed message not shown (dialog error: ${shown ?: "(none)"})")
        }
        log("PIN changed")
    }

    fun renameVault(newStem: String) {
        openSection(SettingsPage.SECTION_FILE)
        if (!helper.clickByXPath("//button[@aria-label='파일 이름 변경']", "rename vault button")) {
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
