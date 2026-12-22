package io.github.chansoo1280.kiyo.e2e.pageobjects

import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPrompt
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

class AuthPage(helper: WebViewTestHelper) : BasePage(helper) {

    override val markers = listOf(MARKER_TEXT)

    companion object {
        const val MARKER_TEXT = "KIYO 잠금 해제"
        const val FILE_SELECT_MARKER = "파일을 선택하세요"
        const val CREATE_FILE_MARKER = "파일 생성"
        private const val AUTO_PROMPT_TIMEOUT_MS = 8000L
        private const val MOVE_CONFIRM_BUTTON = "//div[@role='dialog']//button[normalize-space(.)='이동']"

        fun isCurrentVia(helper: WebViewTestHelper, timeoutMs: Long = 500): Boolean =
            runCatching { helper.waitForText(MARKER_TEXT, timeoutMs) }.getOrDefault(false)
    }

    fun waitForScreen(timeoutMs: Long = 15000) {
        if (!helper.waitForText(MARKER_TEXT, timeoutMs)) {
            throw AssertionError("Auth screen not shown after lock")
        }
        log("Auth screen visible")
    }

    fun waitForFingerprintButton(timeoutMs: Long = 8000): Boolean =
        helper.waitForText("지문으로 로그인", timeoutMs)

    fun awaitFingerprintPrompt(nativeAuth: NativeAuthPrompt, onPromptVisible: () -> Unit) {
        if (nativeAuth.waitForNativeAuthPrompt(AUTO_PROMPT_TIMEOUT_MS)) {
            log("BiometricPrompt opened automatically")
        } else {
            log("BiometricPrompt did not open automatically, tapping fingerprint login button")
            if (!waitForFingerprintButton()) {
                throw AssertionError("Fingerprint login button not shown on auth screen")
            }
            if (!helper.clickByText("지문으로 로그인", "biometric login button")) {
                throw AssertionError("Could not click fingerprint login button")
            }
            log("Waiting for native BiometricPrompt to render...")
        }
        Thread.sleep(1000)
        onPromptVisible()
    }

    fun unlockWithPin(pin: String) {
        if (helper.waitForElement(AccountsPage.MARKER_XPATH, 300)) {
            log("Already unlocked — skip PIN entry")
            return
        }
        submitPin(pin)
        if (!helper.waitForElement(AccountsPage.MARKER_XPATH, 15000)) {
            val errHint = runCatching { helper.getTextByXPath("//*[contains(@class,'error') or contains(text(),'일치하지')]") }.getOrNull()
            throw AssertionError(
                "Accounts list did not appear after PIN unlock${if (errHint.isNullOrBlank()) "" else " — screen hint: $errHint"}"
            )
        }
        log("Vault unlocked with PIN")
    }

    fun submitPin(pin: String) {
        val typed = helper.typeByXPath("//input[@id='pin']", pin, "auth pin input") ||
            helper.typeByInputType("password", pin, "auth pin input fallback")
        if (!typed) throw AssertionError("Could not type PIN on auth screen")

        val fieldPresent = runCatching { helper.readInputValue("//input[@id='pin']") }.getOrNull() == "FOUND" ||
            runCatching { helper.readInputValue("//input[@type='password']") }.getOrNull() == "FOUND"
        if (!fieldPresent) {
            throw AssertionError("PIN input field not found on auth screen")
        }

        if (!helper.clickByText("확인", "auth confirm button")) {
            throw AssertionError("Could not tap auth confirm button")
        }
    }

    fun escapeToFileSelection(): Boolean = try {
        helper.log("Escaping auth screen via back button (closeDataFile)")
        val clicked = helper.clickByAriaLabel("첫 화면으로 돌아가기", "auth back button") ||
            helper.clickByXPath("//button[@aria-label='첫 화면으로 돌아가기']", "auth back button")
        if (!clicked) {
            helper.log("Auth back button not found")
            false
        } else {
            if (helper.waitForElement(MOVE_CONFIRM_BUTTON, 3000)) {
                helper.clickByXPath(MOVE_CONFIRM_BUTTON, "move confirm button")
            }
            val loaded = helper.waitForText(FILE_SELECT_MARKER, 10000) ||
                helper.waitForText(CREATE_FILE_MARKER, 10000)
            if (loaded) {
                helper.log("Reached file selection screen from auth")
            } else {
                helper.log("File selection screen did not load from auth escape")
            }
            loaded
        }
    } catch (e: Exception) {
        helper.log("escapeToFileSelection failed: ${e.message}")
        false
    }
}
