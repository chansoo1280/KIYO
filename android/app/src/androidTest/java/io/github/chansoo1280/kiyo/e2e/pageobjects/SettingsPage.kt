package io.github.chansoo1280.kiyo.e2e.pageobjects

import android.content.Intent
import android.util.Log
import androidx.test.espresso.web.sugar.Web.onWebView
import androidx.test.espresso.web.webdriver.DriverAtoms.findElement
import androidx.test.espresso.web.webdriver.Locator
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPrompt
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

class SettingsPage(helper: WebViewTestHelper, private val nativeAuthPrompt: NativeAuthPrompt) : BasePage(helper) {

    override val markers = listOf("자동완성")

    fun navigateToFileSelection(): Boolean = try {
        helper.log("Trying file-change navigation: Settings > 파일 > '이동'")
        openSection(SECTION_FILE)
        if (!helper.clickByXPath("//button[@aria-label='이동']", "file move button")) {
            helper.log("'이동' button not found")
            false
        } else if (!helper.waitForElement(MOVE_CONFIRM_BUTTON, 5000)) {
            helper.log("Move confirm dialog did not appear")
            false
        } else if (!helper.clickByXPath(MOVE_CONFIRM_BUTTON, "move confirm button")) {
            helper.log("Move confirm button not clickable")
            false
        } else {
            val loaded = helper.waitForText(AuthPage.FILE_SELECT_MARKER, 10000) ||
                helper.waitForText(AuthPage.CREATE_FILE_MARKER, 10000)
            if (loaded) {
                helper.log("Reached file selection screen via Settings > 파일 > '이동'")
            } else {
                helper.log("File selection screen did not load from file change")
            }
            loaded
        }
    } catch (e: Throwable) {
        helper.log("navigateToFileSelection failed: ${e.message}")
        false
    }

    fun openSection(section: String): SettingsPage {
        openSettingsSection(helper, section)
        return this
    }

    fun navigateToSettings(): SettingsPage {
        log("Navigating to Settings tab")
        val clicked = helper.clickByAriaLabel("Settings", "settings tab")
        if (!clicked) throw AssertionError("Could not find Settings tab")
        if (!helper.waitForElement(SETTINGS_LIST, 10000)) throw AssertionError("Settings list did not load")
        log("Settings list loaded")
        return this
    }

    fun enableBiometric(scenario: String, onPromptVisible: () -> Unit) {
        log("Enabling biometric (Settings > Security)")
        openSection(SECTION_SECURITY)

        if (helper.waitForElement(switchXPath(BIOMETRIC_SWITCH, true), 3000)) {
            log("Biometric already enabled — disabling for re-enrollment")
            assertTrue(helper.clickByXPath(switchXPath(BIOMETRIC_SWITCH, true), "biometric switch (on)"))
            val deleted = helper.waitForTextContains("저장된 키가 삭제되었습니다", 10000)
            val failed = helper.waitForTextContains("생체인증 비활성화에 실패했습니다", 1000)
            if (failed) {
                throw AssertionError("Existing biometric key delete failed during re-enrollment: KiyoSecureKey.deleteKey() failed")
            }
            if (!deleted) {
                throw AssertionError("Existing biometric key delete failed during re-enrollment: no confirmation message")
            }
            log("Stale key deleted, proceeding to re-enable")
        }
        if (!helper.waitForElement(switchXPath(BIOMETRIC_SWITCH, false), 8000)) {
            throw AssertionError("Biometric switch (off) not found on Settings > Security")
        }
        var dialogShown = false
        for (attempt in 1..3) {
            assertTrue(helper.clickByXPath(switchXPath(BIOMETRIC_SWITCH, false), "biometric switch (off)"))
            if (helper.waitForText("생체인증 등록", 8000)) {
                dialogShown = true
                break
            }
            log("Setup dialog not shown (attempt $attempt) — retrying enable click")
        }
        if (!dialogShown) {
            helper.dumpViewHierarchy("biometric_setup_dialog_missing")
            helper.captureScreen("biometric_setup_dialog_missing")
            throw AssertionError("Biometric setup dialog did not appear")
        }
        assertTrue(helper.clickByText("등록하기", "biometric setup confirm button"))

        log("Waiting for native BiometricPrompt to render...")
        Thread.sleep(4000)
        onPromptVisible()

        if (!helper.waitForTextContains("생체인증이 활성화되었습니다", 30000)) {
            throw AssertionError("Biometric enable success message not shown (fingerprint injection failed?)")
        }
        log("Biometric enabled successfully")
    }

    fun disableBiometricBestEffort(device: UiDevice): Boolean {
        return try {
            DeviceOpsHelper.bringAppToForeground(device)
            if (!helper.waitForWebViewReady()) return false
            openSection(SECTION_SECURITY)
            if (!helper.waitForElement(switchXPath(BIOMETRIC_SWITCH, true), 3000)) {
                log("Biometric already disabled (switch is off)")
                return true
            }
            if (!helper.clickByXPath(switchXPath(BIOMETRIC_SWITCH, true), "biometric switch (on)")) return false
            val deleted = helper.waitForTextContains("저장된 키가 삭제되었습니다", 10000)
            log("disableBiometric completed (deleted message=$deleted)")
            deleted
        } catch (e: Throwable) {
            log("disableBiometric cleanup failed (best effort): ${e.message}")
            false
        }
    }

    private fun assertTrue(condition: Boolean) {
        if (!condition) throw AssertionError("SettingsPage assertion failed")
    }

    fun clickSyncAccounts(): Boolean {
            log("Clicking sync accounts button")
            openSection(SECTION_AUTOFILL)
            val clicked = helper.clickByText("동기화", "sync accounts button") ||
                    helper.clickByText("동기화 중...", "sync accounts button (loading)") ||
                    helper.clickByText("Sync", "sync accounts button (EN)")
            if (!clicked) {
                log("Could not find sync accounts button")
                return false
            }

            if (!waitForSyncCompleteWithNativeAuth()) {
                log("Sync accounts failed")
                return false
            }
            log("Sync accounts completed")
            return true
        }

    fun waitForSyncCompleteWithNativeAuth(timeoutMs: Long = 60000): Boolean {
        log("Waiting for sync to complete (with native auth handling)...")
        val startTime = System.currentTimeMillis()

        while (System.currentTimeMillis() - startTime < timeoutMs) {
            if (helper.waitForTextContains("동기화 완료", 500)) {
                log("Sync completed - success message displayed")
                return true
            }

            if (helper.waitForText("동기화 실패", 500) || helper.waitForText("인증이 취소", 500)) {
                log("Sync failed or auth cancelled")
                return false
            }

            if (nativeAuthPrompt.waitForNativeAuthPrompt(2000)) {
                log("Native auth prompt detected - waiting for user auth")
                Thread.sleep(2000)
                continue
            }

            if (helper.waitForText("동기화 중", 500)) {
                Thread.sleep(1000)
                continue
            }

        }

        log("Timeout waiting for sync completion")
        return false
    }

    private fun getLastSyncTimeText(): String? {
        return helper.getTextByXPath("//*[contains(., '마지막 동기화')]/span[last()]")
            ?: helper.getTextByXPath("//div[.//span[contains(text(), '마지막 동기화')]]/span[last()]")
            ?: helper.getTextByXPath("(//span[contains(@class, 'text-xs')])[last()]")
    }

    fun enableAutofillToggle(): SettingsPage {
        log("Enabling autofill toggle")
        openSection(SECTION_AUTOFILL)
        if (isAutofillToggleChecked()) {
            log("Autofill toggle already ON")
            return this
        }
        val clicked = helper.clickByAriaLabel("자동완성 사용 꺼짐", "autofill toggle (off state)")
        if (!clicked) throw AssertionError(
            "Could not find autofill toggle with aria-label '자동완성 사용 꺼짐' " +
                "(다크모드 토글을 잘못 클릭하지 않았는지 확인 필요)"
        )
        if (!helper.waitForText("자동완성 서비스")) {
            throw AssertionError("Autofill service section did not appear after toggle ON")
        }
        log("Autofill toggle enabled, service section visible")
        return this
    }

    fun activateAutofillService(): SettingsPage {
        log("Activating autofill service")
        openSection(SECTION_AUTOFILL)
        if (helper.isTextPresent("KIYO 자동완성 활성화됨")) {
            log("Autofill service already enabled (status text visible)")
            return this
        }
        val clicked = helper.clickByText("활성화", "enable autofill button") ||
            helper.clickByText("Enable", "enable autofill button (EN)")
        if (!clicked) {
            if (helper.waitForText("설정", 2000)) {
                log("Autofill service already enabled (settings button visible)")
                return this
            }
            throw AssertionError("Could not find enable autofill button")
        }

        val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        val pickerPkg = "com.android.settings"
        val dialogAppeared = device.wait(
            Until.hasObject(By.pkg(pickerPkg).textContains("KIYO")),
            20000,
        ) == true
        Log.i("AUTOFILL_E2E", "Autofill service picker dialog appeared: $dialogAppeared")
        helper.captureScreen("autofill_service_picker")
        helper.dumpViewHierarchy("autofill_service_picker")

        val kiyoItem = device.findObject(By.pkg(pickerPkg).textContains("KIYO"))
            ?: device.wait(Until.findObject(By.pkg(pickerPkg).textContains("KIYO")), 5000)
        if (kiyoItem != null) {
            kiyoItem.click()
            Log.i("AUTOFILL_E2E", "Selected KIYO in autofill service picker")
        } else {
            throw AssertionError("KIYO not found in autofill service picker dialog")
        }

        val confirmButton = device.wait(
            Until.findObject(By.res("android", "button1")),
            2000,
        )
        if (confirmButton != null) {
            Log.i("AUTOFILL_E2E", "Confirmation dialog detected - clicking Change")
            helper.captureScreen("autofill_confirm_dialog")
            confirmButton.click()
            val device2 = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
            if (device2.hasObject(By.pkg("com.android.settings").depth(0))) {
                Log.i("AUTOFILL_E2E", "Picker still in foreground after Change - relaunching KIYO app")
                val appContext = InstrumentationRegistry.getInstrumentation()
                    .targetContext.applicationContext
                appContext.startActivity(
                    Intent().apply {
                        setClassName("io.github.chansoo1280.kiyo", "io.github.chansoo1280.kiyo.MainActivity")
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
                        data = android.net.Uri.parse("kiyo://settings")
                    },
                )
                helper.waitForWebViewReady()
                openSection(SECTION_AUTOFILL)
            }
        } else {
            Log.i("AUTOFILL_E2E", "No confirmation dialog (applied directly)")
        }

        if (!helper.waitForText("KIYO 자동완성 활성화됨", 10000)) {
            throw AssertionError("Autofill service status did not update to enabled")
        }
        log("Autofill service activated")
        return this
    }

    fun clickSyncAccountsWithPinAuth(devicePin: String): SettingsPage {
        log("Clicking sync accounts button (with PIN auth expected)")
        openSection(SECTION_AUTOFILL)
        val clicked = helper.clickByText("동기화", "sync accounts button") ||
            helper.clickByText("동기화 중...", "sync accounts button (loading)")
        if (!clicked) throw AssertionError("Could not find sync accounts button")

        Thread.sleep(3000)
        val entered = nativeAuthPrompt.inputPinViaKeyEvents(devicePin)
        if (!entered) {
            throw AssertionError("Failed to input PIN via key events")
        }
        log("PIN sent via key events, waiting for auth + sync completion")

        val startTime = System.currentTimeMillis()
        val timeoutMs = 30000L
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            if (!nativeAuthPrompt.waitForNativeAuthPrompt(2000)) {
                if (!AuthPage.isCurrentVia(helper)) {
                    log("Auth prompt dismissed - sync auth completed")
                    return this
                }
            } else {
                log("Auth prompt still visible, retrying PIN via key events")
                nativeAuthPrompt.inputPinViaKeyEvents(devicePin)
            }
            Thread.sleep(500)
        }

        throw AssertionError("Timeout waiting for sync completion with PIN auth")
    }

    companion object {
        const val AUTO_BACKUP_OFF_TEXT = "자동 백업: 꺼짐"
        const val AUTO_BACKUP_ON_TEXT = "자동 백업: 켜짐"
        const val AUTO_BACKUP_SWITCH = "자동 백업"
        const val BIOMETRIC_SWITCH = "생체인증 로그인"
        const val SECTION_SECURITY = "잠금·인증"
        const val SECTION_FILE = "파일 관리"
        const val SECTION_DATA = "백업/복원"
        const val SECTION_AUTOFILL = "비밀번호 자동완성"
        const val SETTINGS_LIST = "//nav[@aria-label='설정 목록']"
        private const val MOVE_CONFIRM_BUTTON = "//div[@role='dialog']//button[normalize-space(.)='이동']"

        fun switchXPath(label: String, on: Boolean): String =
            "//button[@role='switch' and @aria-label='$label ${if (on) "켜짐" else "꺼짐"}']"

        fun sectionHeaderXPath(section: String): String = "//h1[normalize-space(.)='$section']"

        fun openSettingsSection(helper: WebViewTestHelper, section: String) {
            if (helper.waitForElement(sectionHeaderXPath(section), 500)) return
            if (!helper.clickByAriaLabel("Settings", "settings tab")) {
                throw AssertionError("Could not find Settings tab")
            }
            if (!helper.waitForElement(SETTINGS_LIST, 10000)) {
                throw AssertionError("Settings list did not load")
            }
            if (!helper.clickByXPath("$SETTINGS_LIST//a[normalize-space(.)='$section']", "settings section '$section'")) {
                throw AssertionError("Could not open settings section '$section'")
            }
            if (!helper.waitForElement(sectionHeaderXPath(section), 10000)) {
                throw AssertionError("Settings section '$section' did not load")
            }
        }
        const val AUTO_BACKUP_DIALOG_TITLE = "자동 백업 폴더 선택"
        const val AUTO_BACKUP_DIALOG_CONFIRM = "폴더 선택"
        const val AUTO_BACKUP_DIALOG_CANCEL = "취소"
        const val AUTO_BACKUP_SUCCESS = "자동 백업 위치가 설정되고 첫 백업이 완료되었습니다."
        const val AUTO_BACKUP_SUCCESS_URI_ONLY = "자동 백업 위치가 설정되었습니다."
        const val AUTO_BACKUP_PASSWORD_DIALOG_TITLE = "자동백업 비밀번호 설정"
        const val AUTO_BACKUP_PASSWORD_ROW = "자동백업 비밀번호"
        const val AUTO_BACKUP_PASSWORD_REVEAL_TITLE = "자동백업 비밀번호 보기"
    }

    private fun submitOfFormWith(inputId: String) =
        "//form[.//input[@id='$inputId']]//button[@type='submit']"

    private fun setAutoBackupPassword(pin: String, password: String) {
        if (!helper.waitForText(AUTO_BACKUP_PASSWORD_DIALOG_TITLE, 5000)) {
            throw AssertionError("Auto-backup password dialog did not appear after '켜기'")
        }
        log("Auto-backup password dialog visible")
        if (!helper.typeByXPath("//input[@id='autoBackupPin']", pin, "auto-backup current PIN")) {
            throw AssertionError("Could not type current PIN in auto-backup password dialog")
        }
        if (!helper.typeByXPath("//input[@id='autoBackupPassword']", password, "auto-backup password")) {
            throw AssertionError("Could not type auto-backup password")
        }
        if (!helper.typeByXPath("//input[@id='autoBackupPasswordConfirm']", password, "auto-backup password confirm")) {
            throw AssertionError("Could not type auto-backup password confirm")
        }
        if (!helper.clickByXPath(submitOfFormWith("autoBackupPin"), "auto-backup password submit")) {
            throw AssertionError("Could not submit auto-backup password dialog")
        }
        log("Auto-backup password submitted")
    }

    fun revealAutoBackupPassword(pin: String, expectedPassword: String): SettingsPage {
        openSection(SECTION_DATA)
        if (!helper.waitForText(AUTO_BACKUP_PASSWORD_ROW, 5000)) {
            throw AssertionError("'$AUTO_BACKUP_PASSWORD_ROW' row not visible after enabling auto-backup")
        }
        val revealButton = "//*[normalize-space(text())='$AUTO_BACKUP_PASSWORD_ROW']" +
            "/ancestor::*[.//button][1]//button[@aria-label='보기']"
        if (!helper.clickByXPath(revealButton, "reveal auto-backup password")) {
            throw AssertionError("Could not click '보기' for auto-backup password")
        }
        if (!helper.waitForText(AUTO_BACKUP_PASSWORD_REVEAL_TITLE, 5000)) {
            throw AssertionError("PIN confirm dialog for reveal did not appear")
        }
        if (!helper.typeByXPath("//input[@id='confirmPinInput']", pin, "reveal PIN")) {
            throw AssertionError("Could not type PIN in reveal dialog")
        }
        if (!helper.clickByXPath(submitOfFormWith("confirmPinInput"), "reveal submit")) {
            throw AssertionError("Could not submit reveal dialog")
        }
        if (!helper.waitForText(expectedPassword, 10000)) {
            helper.dumpViewHierarchy("autosave_reveal_password_missing")
            helper.captureScreen("autosave_reveal_password_missing")
            throw AssertionError("Revealed auto-backup password does not match the one that was set")
        }
        log("Auto-backup password revealed and matches")
        return this
    }

    fun enableAutoBackup(
        device: UiDevice,
        pin: String,
        backupPassword: String,
        onFolderPickerReady: () -> Unit = {},
    ): SettingsPage {
        log("Enabling auto-backup (Settings > Data > 자동 백업)")
        openSection(SECTION_DATA)

        if (helper.isTextPresent(AUTO_BACKUP_ON_TEXT)) {
            log("Auto-backup already ON — disabling first to allow fresh folder selection")
            if (!disableAutoBackupBestEffort()) {
                helper.dumpViewHierarchy("autosave_disable_for_reenable_failed")
                helper.captureScreen("autosave_disable_for_reenable_failed")
                throw AssertionError("Could not disable auto-backup before re-enable")
            }
            if (!helper.waitForText(AUTO_BACKUP_OFF_TEXT, 5000)) {
                throw AssertionError(
                    "Auto-backup did not reach OFF state before re-enable. " +
                        "Expected '$AUTO_BACKUP_OFF_TEXT'.",
                )
            }
            Thread.sleep(1000)
            log("Auto-backup reset to OFF, proceeding to re-enable")
        }

        if (!helper.clickByXPath(switchXPath(AUTO_BACKUP_SWITCH, false), "auto-backup switch (off)")) {
            throw AssertionError("Auto-backup switch (off) not clickable")
        }

        setAutoBackupPassword(pin, backupPassword)

        if (!helper.waitForText(AUTO_BACKUP_DIALOG_TITLE, 30000)) {
            throw AssertionError("Auto-backup folder picker confirm dialog did not appear")
        }
        log("Auto-backup folder picker dialog visible")

        if (!helper.clickByText(AUTO_BACKUP_DIALOG_CONFIRM, "auto-backup folder select confirm")) {
            throw AssertionError("Could not click '폴더 선택' on auto-backup dialog")
        }

        log("Waiting for native SAF folder picker to render...")
        if (!driveSafPicker(device)) {
            helper.dumpViewHierarchy("autosave_saf_picker_drive_failed")
            helper.captureScreen("autosave_saf_picker_drive_failed")
            throw AssertionError("SAF folder picker driving failed (Use this folder not tapped)")
        }

        val startTime = System.currentTimeMillis()
        val timeoutMs = 30000L
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            if (helper.isTextPresent(AUTO_BACKUP_SUCCESS) ||
                helper.isTextPresent(AUTO_BACKUP_SUCCESS_URI_ONLY)
            ) {
                log("Auto-backup success message displayed")
                break
            }
            if (helper.isTextPresent(AUTO_BACKUP_ON_TEXT)) {
                log("Auto-backup state text already ON")
                break
            }
            Thread.sleep(500)
        }
        if (!helper.isTextPresent(AUTO_BACKUP_ON_TEXT)) {
            helper.dumpViewHierarchy("autosave_enable_no_on_state")
            helper.captureScreen("autosave_enable_no_on_state")
            throw AssertionError(
                "Auto-backup did not turn ON. Expected '$AUTO_BACKUP_ON_TEXT (...)' state text after SAF picker confirm."
            )
        }
        log("Auto-backup enabled (state=$AUTO_BACKUP_ON_TEXT)")
        return this
    }

    private val docsUiPkg = java.util.regex.Pattern.compile(".*documentsui.*")
    private val useFolderText = java.util.regex.Pattern.compile("(?i)use this folder|이 폴더 사용|이 폴더선택")
    private val allowText = java.util.regex.Pattern.compile("(?i)allow|허용")

    private fun findUseFolderButton(device: UiDevice): androidx.test.uiautomator.UiObject2? =
        device.findObject(By.pkg(docsUiPkg).text(useFolderText))

    // SAF 폴더 선택 화면을 Documents 폴더로 옮긴다. 저장소 최상위(루트)나 Download처럼
    // 안드로이드 11+가 막는 폴더에서는 "Use this folder"가 꺼져 있어 눌러도 아무 일이 없다.
    // CI(API 34)는 처음부터 Documents에서 열리지만, 최신 이미지(예: Android 17)는 다른 폴더에서 열린다.
    private fun navigateToDocuments(device: UiDevice) {
        // 서랍(루트 목록)이 닫혀 있을 때 화면의 "Documents"는 폴더 칸이다.
        fun clickDocumentsTile(): Boolean {
            val obj = device.findObject(By.pkg(docsUiPkg).text("Documents")) ?: return false
            obj.click()
            log("Tapped 'Documents' folder")
            return true
        }
        if (device.wait(Until.hasObject(By.pkg(docsUiPkg).text("Documents")), 2000) == true && clickDocumentsTile()) {
            Thread.sleep(1500)
            return
        }
        for (d in listOf("Show roots", "루트 보기", "Open navigation drawer", "내비게이션 서랍 열기", "Roots")) {
            val obj = device.findObject(By.pkg(docsUiPkg).desc(d)) ?: continue
            obj.click()
            log("Side menu opened via desc='$d'")
            break
        }
        Thread.sleep(1200)
        val rootNames = listOf(android.os.Build.MODEL, "Internal storage", "내부 저장소")
        for (t in rootNames) {
            val obj = device.findObject(By.pkg(docsUiPkg).text(t)) ?: continue
            obj.click()
            log("Tapped storage root '$t'")
            break
        }
        // 서랍이 닫히고 폴더 목록이 그려질 때까지 기다린 뒤 Documents 폴더로 들어간다.
        device.wait(Until.gone(By.pkg(docsUiPkg).res("com.google.android.documentsui", "roots_list")), 3000)
        if (device.wait(Until.hasObject(By.pkg(docsUiPkg).text("Documents")), 5000) == true) {
            Thread.sleep(800)
            clickDocumentsTile()
        }
        Thread.sleep(1500)
    }

    private fun driveSafPicker(device: UiDevice): Boolean {
        if (device.wait(Until.hasObject(By.pkg(docsUiPkg).text(useFolderText)), 15000) != true) {
            log("SAF picker did not appear within timeout")
            return false
        }
        log("SAF picker detected")
        Thread.sleep(1000)

        for (attempt in 0 until 3) {
            val btn = findUseFolderButton(device)
            if (btn != null && runCatching { btn.isEnabled }.getOrDefault(false)) {
                btn.click()
                log("Tapped 'Use this folder', attempt $attempt")
                return confirmFolderAccessAndWaitPickerClosed(device)
            }
            log("'Use this folder' missing or disabled (attempt $attempt) — moving to Documents")
            navigateToDocuments(device)
        }
        log("'Use this folder' never became enabled")
        return false
    }

    private fun confirmFolderAccessAndWaitPickerClosed(device: UiDevice): Boolean {
        // "폴더 접근 허용" 확인 창. 폴더 선택 화면의 "Use this folder" 버튼도 android:id/button1이라
        // 버튼 id만으로 찾으면 그 버튼을 다시 누르게 되므로, 글자로 허용 버튼을 찾는다.
        val deadline = System.currentTimeMillis() + 8000
        var allowed = false
        while (!allowed && System.currentTimeMillis() < deadline) {
            if (!device.hasObject(By.pkg(docsUiPkg))) break
            val btn = device.findObject(By.text(allowText).clickable(true))
                ?: device.findObjects(By.res("android", "button1"))
                    .firstOrNull { b -> runCatching { b.text }.getOrNull()?.let { !useFolderText.matcher(it).find() } == true }
            if (btn != null) {
                val label = runCatching { btn.text }.getOrNull()
                btn.click()
                log("Tapped folder access confirm button '$label'")
                allowed = true
            } else {
                Thread.sleep(300)
            }
        }
        if (!allowed) log("Folder access ALLOW button not found (dialog may not be shown on this version)")

        val closed = device.wait(Until.gone(By.pkg(docsUiPkg)), 10000) == true
        log("SAF picker closed after confirm: $closed")
        return closed
    }

    fun disableAutoBackupBestEffort(): Boolean {
        return try {
            openSection(SECTION_DATA)
            val onSwitch = switchXPath(AUTO_BACKUP_SWITCH, true)
            if (!helper.waitForElement(onSwitch, 2000)) {
                log("Auto-backup already OFF — skip disable")
                return true
            }
            if (!helper.clickByXPath(onSwitch, "auto-backup switch (on)")) {
                log("Could not click auto-backup switch (on)")
                return false
            }
            val startTime = System.currentTimeMillis()
            while (System.currentTimeMillis() - startTime < 10000) {
                if (helper.isTextPresent(AUTO_BACKUP_OFF_TEXT)) {
                    log("Auto-backup disabled (state=$AUTO_BACKUP_OFF_TEXT)")
                    return true
                }
                Thread.sleep(300)
            }
            log("Auto-backup did not turn OFF within timeout")
            false
        } catch (e: Throwable) {
            log("disableAutoBackupBestEffort failed: ${e.message}")
            false
        }
    }

    private fun isAutofillToggleChecked(): Boolean {
        return try {
            onWebView()
                .withElement(findElement(
                    Locator.XPATH,
                    "//button[@role='switch' and @aria-checked='true' and @aria-label='자동완성 사용 켜짐']",
                ))
            true
        } catch (e: Exception) {
            false
        }
    }
}