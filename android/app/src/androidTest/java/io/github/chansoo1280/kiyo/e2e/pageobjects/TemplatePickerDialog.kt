package io.github.chansoo1280.kiyo.e2e.pageobjects

import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

class TemplatePickerDialog(helper: WebViewTestHelper) : BasePage(helper) {

    override val markers: List<String> = emptyList()

    fun selectTemplate(templateName: String): AccountCreatePage {
        log("Selecting template: $templateName")
        if (!helper.clickByText(templateName, "template option")) {
            throw AssertionError("Template not found: $templateName")
        }
        return AccountCreatePage(helper)
    }

    fun selectLoginTemplate(): AccountCreatePage = selectTemplate("로그인")
}