package io.github.chansoo1280.kiyo.e2e.pageobjects

import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

class CreateVaultPage(helper: WebViewTestHelper) : BasePage(helper) {

    override val markers: List<String> = emptyList()

    fun createVault(fileName: String, encrypted: Boolean = true): AccountsPage {
        log("createVault START: fileName=$fileName, encrypted=$encrypted")

        helper.waitForText("새 파일 생성", 10000) ||
            helper.waitForText("파일 이름", 10000) ||
            run {
                log("Step 1 not detected, dumping hierarchy...")
                false
            }
        log("Step 1 detected, typing filename")

        val nameTyped = helper.typeByXPath("//input[@id='vault-name']", fileName, "vault name input")
        if (!nameTyped) {
            throw AssertionError("Could not find vault name input (id='vault-name')")
        }
        log("Filename typed: $fileName")

        val nextClicked = helper.clickByXPath(
            "//*[@data-testid='create-vault-next']",
            "next button (Step 1)",
        )
        if (!nextClicked) {
            throw AssertionError("Could not find '다음' button (data-testid='create-vault-next')")
        }
        log("Next clicked, waiting for Step 2...")

        if (!helper.waitForText("PIN 설정", 10000) &&
            !helper.waitForText("PIN 번호", 10000)
        ) {
            throw AssertionError("Step 2 (PIN) did not load after '다음' click")
        }

        if (encrypted) {
            val pinTyped = helper.typeByPlaceholder("4~20자 PIN", TestDataFactory.TEST_PIN, "PIN input") ||
                helper.typeByXPath(
                    "//input[@type='password']",
                    TestDataFactory.TEST_PIN,
                    "PIN input (type=password fallback)",
                )
            if (!pinTyped) {
                throw AssertionError("Could not find PIN input for encrypted vault")
            }
            log("PIN typed for encrypted vault")

            val submitClicked = helper.clickByXPath(
                "//*[@data-testid='create-vault-submit']",
                "submit button (Step 2)",
            )
            if (!submitClicked) {
                throw AssertionError("Could not find '생성' button (data-testid='create-vault-submit')")
            }
        } else {
            val skipClicked = helper.clickByXPath(
                "//*[@data-testid='create-vault-skip-pin']",
                "skip pin button (Step 2)",
            )
            if (!skipClicked) {
                throw AssertionError(
                    "Could not find '비밀번호 없이 만들기' button (data-testid='create-vault-skip-pin')",
                )
            }
            log("Plain vault: '비밀번호 없이 만들기' clicked")
        }

        log("Waiting for /accounts navigation...")
        val navStartTime = System.currentTimeMillis()
        var pageLoaded = false
        while (System.currentTimeMillis() - navStartTime < 30000) {
            if (helper.waitForElement(AccountsPage.MARKER_XPATH, 1000)) {
                pageLoaded = true
                break
            }
            Thread.sleep(500)
        }

        if (!pageLoaded) {
            throw AssertionError("Failed to navigate to AccountsPage after vault creation")
        }

        log("AccountsPage loaded successfully")
        return AccountsPage(helper).waitForLoad()
    }

    fun backToNameStep(): Boolean {
        val backClicked = helper.clickByXPath(
            "//*[@data-testid='create-vault-back']",
            "back button (Step 2)",
        )
        if (!backClicked) return false
        return helper.waitForText("새 파일 이름", 10000)
    }
}