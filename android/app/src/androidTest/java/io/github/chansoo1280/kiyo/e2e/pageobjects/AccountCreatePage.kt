package io.github.chansoo1280.kiyo.e2e.pageobjects

import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

class AccountCreatePage(helper: WebViewTestHelper) : BasePage(helper) {

    override val markers: List<String> = emptyList()

    data class AccountData(
        val title: String = "Test Account",
        val websiteUrl: String = "https://example.com",
        val username: String = "testuser",
        val password: String = "testpass123",
        val memo: String? = null
    )

        fun selectLoginTemplate(): AccountEditPage {
            log("Selecting login template")

            val clicked = helper.clickByXPath("//div[@role='dialog']//button[contains(., '로그인')]", "login template in dialog")

            if (!clicked) {
                throw AssertionError("Could not find login template option")
            }
        
        log("Login template selected, waiting for AccountEdit page...")
        
        val accountEditPage = AccountEditPage(helper)
        val loaded = accountEditPage.waitForLoad() != null
        if (!loaded) {
            throw AssertionError("AccountEdit page did not load after template selection")
        }
        log("AccountEdit page loaded successfully")
        return accountEditPage
    }

    fun fillAccount(data: AccountData): AccountCreatePage {
        log("Filling account form: ${data.title}")

        if (!helper.typeByPlaceholder("제목", data.title, "title input") &&
            !helper.typeByPlaceholder("Title", data.title, "title input (EN)")) {
            throw AssertionError("Could not find title input")
        }
        log("Title filled: ${data.title}")

        if (!helper.typeByPlaceholder("웹사이트", data.websiteUrl, "website input") &&
            !helper.typeByPlaceholder("Website", data.websiteUrl, "website input (EN)")) {
            throw AssertionError("Could not find website input")
        }
        log("Website URL filled: ${data.websiteUrl}")

        val usernameEntered = helper.typeByPlaceholder("이메일", data.username, "username input") ||
            helper.typeByPlaceholder("Email", data.username, "username input (EN)") ||
            helper.typeByPlaceholder("사용자", data.username, "username input (alt)") ||
            helper.typeByInputType("email", data.username, "email input")
        if (!usernameEntered) throw AssertionError("Could not find username/email input")
        log("Username filled: ${data.username}")

        val passwordEntered = helper.typeByPlaceholder("비밀번호", data.password, "password input") ||
            helper.typeByPlaceholder("Password", data.password, "password input (EN)") ||
            helper.typeByInputType("password", data.password, "password input")
        if (!passwordEntered) throw AssertionError("Could not find password input")
        log("Password filled")

        data.memo?.let { memo ->
            if (helper.typeByPlaceholder("메모", memo, "memo input") ||
                helper.typeByPlaceholder("Memo", memo, "memo input (EN)")) {
                log("Memo filled")
            }
        }

        log("Account form filled completely")
        return this
    }

        fun save(): AccountsPage {
            log("Saving account")

            val saved = helper.clickByText("저장", "save button")
            log("clickByText('저장'): $saved")

            if (!saved) {
                throw AssertionError("Could not find/save button or submit form")
            }

            log("Save triggered, waiting for AccountsPage")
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
}