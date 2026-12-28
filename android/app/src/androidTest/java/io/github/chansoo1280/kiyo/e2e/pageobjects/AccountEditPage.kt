package io.github.chansoo1280.kiyo.e2e.pageobjects

import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

class AccountEditPage(helper: WebViewTestHelper) : BasePage(helper) {

    override val markers: List<String> = emptyList()

    data class AccountData(
        val title: String = "Test Account",
        val websiteUrl: String = "https://example.com",
        val username: String = "testuser",
        val password: String = "testpass123",
        val memo: String? = null,
        val packageName: String? = null
    )

    fun waitForLoad(): AccountEditPage {
        helper.waitForWebViewReady()
        val loaded = helper.waitForText("저장", 15000)
        if (!loaded) {
            val title = helper.getPageTitle()
            log("AccountEditPage waitForLoad FAILED - page title: $title")
            throw AssertionError("AccountEdit page did not load. Page title: $title")
        }
        log("AccountEdit page loaded")
        return this
    }

    fun fillAccount(data: AccountData): AccountEditPage {
        log("Filling account form: ${data.title}")

        if (!helper.typeByLabel("제목", data.title, "title input")) {
            throw AssertionError("Could not find title input")
        }
        log("Title filled: ${data.title}")

        if (!helper.typeByLabel("웹사이트 URL (자동완성용)", data.websiteUrl, "website input")) {
            throw AssertionError("Could not find website input")
        }
        log("Website URL filled: ${data.websiteUrl}")

        data.packageName?.let { pkg ->
            if (!helper.typeByLabel("안드로이드 패키지명 (자동완성용)", pkg, "package name input")) {
                log("Package name field not found, skipping")
            }
            log("Package name filled: $pkg")
        }

        val usernameEntered = helper.typeByFieldLabel("아이디/이메일", data.username, "username input (KR)") ||
            helper.typeByFieldLabel("이메일", data.username, "username input (KR alt)") ||
            helper.typeByFieldLabel("Email", data.username, "username input (EN)") ||
            helper.typeByFieldLabel("사용자", data.username, "username input (alt)")
        if (!usernameEntered) throw AssertionError("Could not find username/email input")
        log("Username filled: ${data.username}")

        val passwordEntered = helper.typeByFieldLabel("비밀번호", data.password, "password input") ||
            helper.typeByFieldLabel("Password", data.password, "password input (EN)")
        if (!passwordEntered) throw AssertionError("Could not find password input")
        log("Password filled")

        data.memo?.let { memo ->
            if (helper.typeByFieldLabel("메모", memo, "memo input") ||
                helper.typeByFieldLabel("Memo", memo, "memo input (EN)")) {
                log("Memo filled")
            }
        }

        verifyFilledValues(data)

        log("Account form filled completely")
        return this
    }

    fun changeLogin(username: String, password: String): AccountEditPage {
        if (!helper.typeByFieldLabel("아이디/이메일", username, "username input")) {
            throw AssertionError("Could not change the username")
        }
        if (!helper.typeByFieldLabel("비밀번호", password, "password input")) {
            throw AssertionError("Could not change the password")
        }
        return this
    }

    private fun verifyFilledValues(data: AccountData) {
        log("=== Verifying filled input values ===")
        val checks = listOf(
            "title" to "//label[contains(text(), '제목')]/input[@data-field-value='true']",
            "website" to "//label[contains(text(), '웹사이트 URL')]/input[@data-field-value='true']",
        )
        for ((name, xpath) in checks) {
            val value = helper.readInputValue(xpath)
            log("VERIFY $name: '$value' (expected contains '${if (name == "title") data.title else data.websiteUrl}')")
        }
                val usernameValue = helper.readInputValue(
                    "//*[@data-testid='account-field-editor' and @data-field-label='아이디/이메일']//*[@data-field-value='true']"
                )
        log("VERIFY username: '$usernameValue' (expected '${data.username}')")
    }

    fun save(): AccountsPage {
        log("Saving account")

        val saved = helper.clickByText("저장", "save button")
        log("clickByText('저장'): $saved")

        if (!saved) {
            throw AssertionError("Could not find/save button or submit form")
        }

        log("Save triggered, waiting for navigation...")

        val currentTitle = helper.getPageTitle()
        log("Current page after save: $currentTitle")
        
        val isDetailPage = helper.waitForElement("//*[@aria-label='뒤로 가기']", 3000)
            || helper.waitForText("수정", 3000)
            || helper.waitForText("삭제", 3000)

        if (isDetailPage) {
        }

        if (isDetailPage) {
            log("On Account Detail page, navigating back to Accounts list...")
            val backClicked = helper.clickByAriaLabel("뒤로 가기", "back button (AccountDetail)")
                ?: helper.clickByXPath("//*[@aria-label='뒤로 가기']", "back button (aria-label fallback)")

            if (!backClicked) {
                helper.goBack()
            }
        }
        
        log("Waiting for Accounts page...")
        val accountsPage = AccountsPage(helper).waitForLoad()
        log("AccountsPage loaded after save")
        
        return accountsPage
    }

    fun cancel(): AccountsPage {
        log("Cancelling account creation")
        val clicked = helper.clickByText("취소", "cancel button") ||
            helper.clickByText("Cancel", "cancel button (EN)")
        if (!clicked) throw AssertionError("Could not find cancel button")
        log("Account creation cancelled")
        return AccountsPage(helper).waitForLoad()
    }

    fun setAutofillEnabled(enabled: Boolean): AccountEditPage {
        log("Setting autofill enabled to $enabled")
        helper.openAutofillSettings()
        val currentState = if (enabled) "켜짐" else "꺼짐"
        val targetAriaLabel = "자동완성 사용 $currentState"
        
        // Find the switch by its aria-label and check if it needs toggling
        val switchXPath = "//*[@role='switch' and contains(@aria-label, '자동완성 사용')]"
        val currentAriaLabel = helper.getTextByXPath("$switchXPath/@aria-label") ?: ""
        
        val isCurrentlyEnabled = currentAriaLabel.contains("켜짐")
        if (isCurrentlyEnabled != enabled) {
            val clicked = helper.clickByXPath(switchXPath, "autofill switch")
            if (!clicked) {
                throw AssertionError("Could not find/click autofill switch")
            }
            log("Autofill switch toggled to $enabled")
            Thread.sleep(500)
        } else {
            log("Autofill switch already $enabled")
        }
        return this
    }
}