package io.github.chansoo1280.kiyo.e2e.pageobjects

import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

class AccountsPage(helper: WebViewTestHelper) : BasePage(helper) {

    override val markers: List<String> = emptyList()
    override val markerXPaths = listOf(MARKER_XPATH)

    companion object {
        const val MARKER_XPATH = "//*[@data-testid='accounts-header-title']"
        private const val ADD_ACCOUNT_BUTTON = "//button[normalize-space(.)='계정 추가']"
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

    fun openAccount(title: String): AccountDetailPage {
        if (!helper.clickByXPath("//article[.//p[normalize-space(.)='$title']]", "account '$title'")) {
            throw AssertionError("Could not open account '$title'")
        }
        return AccountDetailPage(helper).waitForLoad()
    }

    fun clickAddAccount(): AccountCreatePage {
        log("Clicking add account button")

        if (!helper.waitForElement(ADD_ACCOUNT_BUTTON, 10000)) {
            throw AssertionError("Add account button not shown")
        }
        if (!helper.clickByXPath(ADD_ACCOUNT_BUTTON, "add account button")) {
            throw AssertionError("Could not click add account button")
        }

        log("Add account button clicked, waiting for template picker modal...")

        val modalLoaded = helper.waitForElement("//div[@role='dialog']", 10000)
            || helper.waitForText("템플릿 선택", 10000)
        if (!modalLoaded) {
            log("Template picker modal did not appear")
            throw AssertionError("Template picker modal did not appear after clicking add account")
        }
        log("Template picker modal appeared")
        
        return AccountCreatePage(helper)
    }
}