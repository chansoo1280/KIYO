package io.github.chansoo1280.kiyo.e2e.pageobjects

import android.util.Log
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

class AccountsPage(helper: WebViewTestHelper) : BasePage(helper) {

    override val markers: List<String> = emptyList()
    override val markerXPaths = listOf(MARKER_XPATH)

    companion object {
        const val MARKER_XPATH = "//*[@data-testid='accounts-header-title']"
    }

    fun waitForLoad(): AccountsPage {
        log("waitForLoad START")
        helper.waitForWebViewReady()
        val loaded = helper.waitForElement(MARKER_XPATH, 30000)
        if (!loaded) {
            val title = helper.getPageTitle()
            log("waitForLoad FAILED - page title: $title")
            throw AssertionError("Accounts page did not load - no FAB or account list found. Page title: $title")
        }
        log("Accounts page loaded")
        return this
    }

    fun navigateToAccounts(): AccountsPage {
        log("Navigating to accounts tab")
        if (!helper.clickByAriaLabel("List", "accounts tab")) {
            throw AssertionError("Could not find accounts tab")
        }
        return waitForLoad()
    }

    fun clickAddAccount(): AccountCreatePage {
        log("Clicking add account FAB")
        
        var clicked = helper.clickByAriaLabel("Add account", "add account FAB") ||
            helper.clickByXPath("//*[@data-testid='add-account-inline']", "add account inline button") ||
            helper.clickByXPath("//button[normalize-space(.)='계정 추가']", "add account empty-state button")
        
        if (!clicked) {
            log("Trying UIAutomator click for FAB...")
            val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
            try {
                val fabButton = device.wait(Until.findObject(By.desc("Add account").clickable(true)), 5000)
                if (fabButton != null) {
                    fabButton.click()
                    clicked = true
                    log("FAB clicked via UIAutomator (content-desc)")
                }
            } catch (e: Exception) {
                log("UIAutomator FAB click failed: ${e.message}")
            }
        }
        
        if (!clicked) {
            throw AssertionError("Could not find add account FAB")
        }
        
        log("Add account FAB clicked, waiting for template picker modal...")
        
        val modalLoaded = helper.waitForElement("//div[@role='dialog']", 10000)
            || helper.waitForText("템플릿 선택", 10000)
        if (!modalLoaded) {
            log("Template picker modal did not appear")
            throw AssertionError("Template picker modal did not appear after FAB click")
        }
        log("Template picker modal appeared")
        
        log("Add account FAB clicked, returning AccountCreatePage")
        return AccountCreatePage(helper)
    }
}