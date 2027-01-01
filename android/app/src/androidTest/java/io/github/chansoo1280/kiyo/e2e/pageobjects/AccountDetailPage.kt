package io.github.chansoo1280.kiyo.e2e.pageobjects

import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

class AccountDetailPage(helper: WebViewTestHelper) : BasePage(helper) {

    override val markers: List<String> = emptyList()
    override val markerXPaths = listOf(EDIT_BUTTON)

    fun waitForLoad(): AccountDetailPage {
        if (!helper.waitForElement(EDIT_BUTTON, 10_000)) throw AssertionError("Account detail did not load")
        return this
    }

    fun clickEdit(): AccountEditPage {
        if (!helper.clickByXPath(EDIT_BUTTON, "edit button")) throw AssertionError("Could not click '수정'")
        if (!helper.waitForElement(EDIT_TITLE, 10_000)) throw AssertionError("Account edit screen did not load")
        return AccountEditPage(helper)
    }

    fun close(): AccountsPage {
        if (!helper.clickByXPath(CLOSE_BUTTON, "close button")) throw AssertionError("Could not click '닫기'")
        return waitForList()
    }

    fun delete(): AccountsPage {
        if (!helper.clickByXPath(DELETE_BUTTON, "delete button")) throw AssertionError("Could not click '삭제'")
        if (!helper.waitForElement(CONFIRM_DELETE_BUTTON, 5_000)) throw AssertionError("Delete dialog did not open")
        if (!helper.clickByXPath(CONFIRM_DELETE_BUTTON, "confirm delete button")) {
            throw AssertionError("Could not confirm the delete")
        }
        return waitForList()
    }

    private fun waitForList(): AccountsPage {
        val deadline = System.currentTimeMillis() + 10_000
        while (helper.evaluateJavascript("location.pathname") != "/accounts") {
            if (System.currentTimeMillis() > deadline) throw AssertionError("Account detail did not close")
            Thread.sleep(200)
        }
        return AccountsPage(helper).waitForLoad()
    }

    private companion object {
        const val EDIT_BUTTON = "//button[@aria-label='수정']"
        const val EDIT_TITLE = "//h1[normalize-space(.)='계정 수정']"
        const val CLOSE_BUTTON = "//div[@role='dialog']//button[normalize-space(.)='닫기']"
        const val DELETE_BUTTON = "//button[@aria-label='삭제']"
        const val CONFIRM_DELETE_BUTTON = "//div[@role='dialog']//button[normalize-space(.)='삭제']"
    }
}
