package io.github.chansoo1280.kiyo.onboarding

import android.content.Context
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class OnboardingIntroE2ETest {

    companion object {
        private const val TAG = "OnboardingIntroE2E"
        private const val VAULT_NAME = "e2e-vault-onboarding"
        private const val SECTION_GUIDE = "사용자 가이드"
        private const val APP_PACKAGE = "io.github.chansoo1280.kiyo"
    }

    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            Log.e(TAG, ">>> TEST FAILED: ${description.methodName} - ${e.message}")
            runCatching { helper.dumpViewHierarchy("FAILURE_${description.methodName}") }
            runCatching { helper.captureScreen("FAILURE_${description.methodName}") }
        }
    }

    private lateinit var device: UiDevice
    private lateinit var context: Context
    private lateinit var helper: WebViewTestHelper

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        E2EEnv.ensureBaseEnvironment(
            vaultName = VAULT_NAME,
            account = TestDataFactory.accountForVault(VAULT_NAME),
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
            encrypted = false,
        )
        if (!AccountsPage(helper).isCurrent()) {
            helper.clickByAriaLabel("List", "bottom tabs list tab")
        }
        AccountsPage(helper).waitForLoad()
    }

    @Test
    fun introFromSettingsNavigatesSlidesWithBackButton() {
        SettingsPage.openSettingsSection(helper, SECTION_GUIDE)
        if (!helper.clickByAriaLabel("앱 소개 보기", "intro replay button")) {
            throw AssertionError("Could not click '앱 소개 보기'")
        }
        if (!helper.waitForText("KIYO를 소개합니다", 10000)) {
            throw AssertionError("Intro first slide is not visible")
        }
        if (!helper.clickByText("다음", "intro next button")) {
            throw AssertionError("Could not click intro '다음'")
        }
        if (!helper.waitForText("파일 관리", 10000)) {
            throw AssertionError("Intro second slide is not visible")
        }

        device.pressBack()
        if (!helper.waitForText("KIYO를 소개합니다", 10000)) {
            throw AssertionError("Back did not return to the first intro slide")
        }

        device.pressBack()
        if (!helper.waitForText("앱 소개", 10000)) {
            throw AssertionError("Back on the first slide did not return to the guide page")
        }
        assertFalse(
            "Intro still visible after back on first slide",
            helper.isTextPresent("KIYO를 소개합니다"),
        )
        assertTrue(
            "App exited after back navigation",
            device.wait(Until.hasObject(By.pkg(APP_PACKAGE).depth(0)), 5000) == true,
        )
    }
}
