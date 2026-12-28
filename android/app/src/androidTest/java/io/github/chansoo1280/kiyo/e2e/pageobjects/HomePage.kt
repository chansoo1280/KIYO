package io.github.chansoo1280.kiyo.e2e.pageobjects

import android.util.Log
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AuthPage
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import java.io.File

class HomePage(helper: WebViewTestHelper) : BasePage(helper) {

    override val markers = listOf(FILE_SELECT_MARKER, CREATE_FILE_MARKER)

    companion object {
        const val FILE_SELECT_MARKER = "내 볼트"
        const val CREATE_FILE_MARKER = "파일 만들기"
    }

    fun clickCreateVaultButton(): CreateVaultPage {
        log("Clicking '파일 만들기' button")
        val clicked = helper.clickByText("파일 만들기", "create vault button") ||
            helper.clickByAriaLabel("파일 만들기", "create vault button")
        if (!clicked) throw AssertionError("Could not find '파일 만들기' button")
        log("'파일 만들기' button clicked, returning CreateVaultPage")
        return CreateVaultPage(helper)
    }

    fun waitForLoad(): HomePage {
        helper.waitForWebViewReady()
        helper.waitForText(CREATE_FILE_MARKER)
        log("HomePage loaded")
        return this
    }

    fun openExistingVault(fileName: String): Boolean {
        log("Opening existing vault: $fileName")
        val candidates = listOf(
            "$fileName.json",
            fileName,
        )
        for (candidate in candidates) {
            log("Trying to click vault file: $candidate")
            val clicked = helper.clickByText(candidate, "existing vault file '$candidate'")
                || helper.clickByAriaLabel(candidate, "existing vault file aria-label '$candidate'")
            if (clicked) {
                log("Clicked vault file: $candidate, waiting for page navigation...")
                val accountsPage = AccountsPage(helper)
                val authPage = AuthPage(helper)
                val navigated = accountsPage.waitForCurrent(10000)
                    || authPage.waitForCurrent(10000)
                if (navigated) {
                    log("Successfully navigated after clicking vault file: $candidate")
                    return true
                } else {
                    log("Clicked but navigation did not occur for: $candidate")
                }
            }
        }
        log("Could not open existing vault: $fileName")
        return false
    }
}
