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
        helper.log("Trying file-change navigation: Settings tab > '이동' button")
        if (!helper.clickByAriaLabel("Settings", "settings tab")) {
            helper.log("Settings tab not found (locked auth screen?)")
            false
        } else if (!helper.waitForText("파일변경", 10000)) {
            helper.log("'파일변경' row not found on Settings")
            false
        } else if (!helper.clickByText("이동", "file change button")) {
            helper.log("'이동' button not found")
            false
        } else {
            val loaded = helper.waitForText(AuthPage.FILE_SELECT_MARKER, 10000) ||
                helper.waitForText(AuthPage.CREATE_FILE_MARKER, 10000)
            if (loaded) {
                helper.log("Reached file selection screen via Settings > '이동'")
            } else {
                helper.log("File selection screen did not load from file change")
            }
            loaded
        }
    } catch (e: Exception) {
        helper.log("navigateToFileSelection failed: ${e.message}")
        false
    }

    fun navigateToSettings(): SettingsPage {
        log("Navigating to Settings tab")
        val clicked = helper.clickByAriaLabel("Settings", "settings tab")
        if (!clicked) throw AssertionError("Could not find Settings tab")
        helper.waitForText("자동완성")
        log("Settings page loaded, autofill section visible")
        return this
    }

    fun enableBiometric(scenario: String, onPromptVisible: () -> Unit) {
        log("Enabling biometric (Settings > Security)")

        if (!helper.waitForText("사용 안 함", 8000)) {
            if (helper.waitForText("사용 중", 2000)) {
                log("Biometric already enabled ('사용 중' button) — disabling for re-enrollment")
                assertTrue(helper.clickByText("사용 중", "biometric disable button"))
                val deleted = helper.waitForTextContains("저장된 키가 삭제되었습니다", 10000)
                val failed = helper.waitForTextContains("생체인증 비활성화에 실패했습니다", 10000)
                if (failed) {
                    throw AssertionError("Existing biometric key delete failed during re-enrollment: KiyoSecureKey.deleteKey() failed")
                }
                if (!deleted) {
                    throw AssertionError("Existing biometric key delete failed during re-enrollment: no confirmation message")
                }
                if (!helper.waitForText("사용 안 함", 8000)) {
                    throw AssertionError("'사용 안 함' button not shown after biometric disable")
                }
                log("Stale key deleted, proceeding to re-enable")
            } else {
                throw AssertionError("Biometric toggle button not found on Settings > Security")
            }
        }
        var dialogShown = false
        for (attempt in 1..3) {
            assertTrue(helper.clickByText("사용 안 함", "biometric enable button"))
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
            if (!helper.clickByAriaLabel("Settings", "settings tab")) return false
            helper.waitForText("자동완성")
            if (!helper.waitForText("생체인증 로그인", 5000)) return false
            if (!helper.clickByText("사용 중", "biometric disable button")) {
                log("Biometric already disabled (no '사용 중' button)")
                return true
            }
            val deleted = helper.waitForTextContains("저장된 키가 삭제되었습니다", 10000)
            log("disableBiometric completed (deleted message=$deleted)")
            deleted
        } catch (e: Exception) {
            log("disableBiometric cleanup failed (best effort): ${e.message}")
            false
        }
    }

    private fun assertTrue(condition: Boolean) {
        if (!condition) throw AssertionError("SettingsPage assertion failed")
    }

    fun clickSyncAccounts(): Boolean {
            log("Clicking sync accounts button")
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
                WebViewTestHelper.clickAriaLabelStatic(device2, "Settings", "settings tab after relaunch")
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
        const val AUTO_BACKUP_TOGGLE_OFF = "해제"
        const val AUTO_BACKUP_TOGGLE_ON = "켜기"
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
        if (!helper.waitForText(AUTO_BACKUP_PASSWORD_ROW, 5000)) {
            throw AssertionError("'$AUTO_BACKUP_PASSWORD_ROW' row not visible after enabling auto-backup")
        }
        val revealButton = "//*[normalize-space(text())='$AUTO_BACKUP_PASSWORD_ROW']" +
            "/ancestor::*[.//button][1]//button[contains(normalize-space(.), '보기')]"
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

        if (!helper.clickByText(AUTO_BACKUP_TOGGLE_ON, "auto-backup toggle ON button")) {
            throw AssertionError("Auto-backup toggle button ('${AUTO_BACKUP_TOGGLE_ON}') not clickable")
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

    private fun driveSafPicker(device: UiDevice): Boolean {
        var pickerReady = false
        for (i in 0 until 30) {
            if (device.hasObject(By.text("USE THIS FOLDER")) ||
                device.hasObject(By.text("Use this folder")) ||
                device.hasObject(By.text("이 폴더 사용")) ||
                device.hasObject(By.desc("Show roots")) ||
                device.hasObject(By.desc("루트 보기"))
            ) {
                pickerReady = true
                log("SAF picker detected (attempt $i)")
                break
            }
            Thread.sleep(500)
        }
        if (!pickerReady) {
            log("SAF picker did not appear within timeout")
            return false
        }

        var hamburgerOk = false
        val descCandidates = listOf("Show roots", "루트 보기", "Open navigation drawer", "내비게이션 서랍 열기", "Roots")
        for (d in descCandidates) {
            val obj = device.findObject(By.desc(d))
            if (obj != null) {
                obj.click()
                hamburgerOk = true
                log("Side menu opened via desc='$d'")
                break
            }
        }
        if (!hamburgerOk) {
            log("Side menu not found by desc, trying coordinate (60, 200)")
            device.click(60, 200)
        }
        Thread.sleep(1500)
        val deviceModels = listOf(
            "sdk_gphone16k_x86_64"
        )
        for (t in deviceModels) {
            val obj = device.findObject(By.text(t))
            if (obj != null) {
                obj.click()
                log("Tapped '$t' (primary storage / Documents root)")
                break
            }
        }
        Thread.sleep(1500)

        val primaryCandidates = listOf(
            "Documents", "내 문서", "Documents storage", "Primary storage", "주 저장소", "Internal storage"
        )
        for (t in primaryCandidates) {
            val obj = device.findObject(By.text(t))
            if (obj != null) {
                obj.click()
                log("Tapped '$t' (primary storage / Documents root)")
                break
            }
        }
        Thread.sleep(1500)

        for (i in 0 until 60) {
            for (t in listOf("USE THIS FOLDER", "Use this folder", "이 폴더 사용", "이 폴더선택", "USE")) {
                val obj = device.findObject(By.text(t))
                if (obj != null) {
                    obj.click()
                    log("Tapped '$t' (Use this folder) by text")
                    return confirmFolderAccessAndWaitPickerClosed(device)
                }
            }
            Thread.sleep(500)
        }
        log("'Use this folder' button not found within timeout")
        return false
    }

    private fun confirmFolderAccessAndWaitPickerClosed(device: UiDevice): Boolean {
        val allowSelectors = listOf(
            By.text("ALLOW"), By.text("Allow"), By.text("허용"), By.res("android", "button1"),
        )
        val deadline = System.currentTimeMillis() + 8000
        var allowed = false
        while (!allowed && System.currentTimeMillis() < deadline) {
            for (sel in allowSelectors) {
                val btn = device.findObject(sel)
                if (btn != null) {
                    btn.click()
                    log("Tapped folder access ALLOW button")
                    allowed = true
                    break
                }
            }
            if (!allowed) Thread.sleep(300)
        }
        if (!allowed) log("Folder access ALLOW button not found (dialog may not be shown on this version)")

        val closed = device.wait(Until.gone(By.pkg(java.util.regex.Pattern.compile(".*documentsui.*"))), 10000) == true
        log("SAF picker closed after confirm: $closed")
        return closed
    }

    fun disableAutoBackupBestEffort(): Boolean {
        return try {
            if (!helper.isTextPresent(AUTO_BACKUP_TOGGLE_OFF)) {
                log("Auto-backup already OFF (no '해제' button) — skip disable")
                return true
            }
            if (!helper.clickByText(AUTO_BACKUP_TOGGLE_OFF, "auto-backup disable button")) {
                log("Could not click '해제' button (maybe toggling)")
                return false
            }
            val startTime = System.currentTimeMillis()
            while (System.currentTimeMillis() - startTime < 10000) {
                if (helper.isTextPresent(AUTO_BACKUP_OFF_TEXT)) {
                    log("Auto-backup disabled (state=$AUTO_BACKUP_OFF_TEXT)")
                    return true
                }
                if (!helper.isTextPresent(AUTO_BACKUP_TOGGLE_OFF)) {
                    log("Auto-backup disable button gone — assuming OFF")
                    return true
                }
                Thread.sleep(300)
            }
            log("Auto-backup did not turn OFF within timeout")
            false
        } catch (e: Exception) {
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