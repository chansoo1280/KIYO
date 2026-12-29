package io.github.chansoo1280.kiyo.autofill

import android.app.Activity
import android.app.Instrumentation
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.espresso.intent.Intents
import androidx.test.espresso.intent.matcher.IntentMatchers.hasAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.ChromeStub
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ChromeAutofillGuideE2ETest {

    private companion object {
        const val TAG = "CHROME_GUIDE_E2E"
        const val VAULT = "e2e-vault-chrome-guide"
        const val INTENT_WAIT_MS = 10_000L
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
    private lateinit var settings: SettingsPage

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper("ChromeAutofillGuideE2ETest")
        ChromeStub.setChromeEnabled(true)
        ChromeStub.setAvailable(true)
        ChromeStub.setState(on = false)
        settings = E2EEnv.ensureBaseEnvironment(
            vaultName = VAULT,
            account = TestDataFactory.accountForVault(VAULT),
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
        ).settingsPage
    }

    @After
    fun restorePackages() {
        runCatching { ChromeStub.setChromeEnabled(true) }.onFailure { Log.e(TAG, "Chrome not restored", it) }
        runCatching { ChromeStub.setAvailable(true) }.onFailure { Log.e(TAG, "Stub not restored", it) }
    }

    private fun assertMessage(message: String) =
        assertTrue("'$message' should be shown", settings.waitForChromeMessage(message))

    private fun changeStateOutsideKiyo(on: Boolean) {
        assertTrue("Home should open", device.pressHome())
        ChromeStub.setState(on)
        DeviceOpsHelper.bringAppToForeground(device)
    }

    private fun clickAndCaptureIntent(): Intent {
        Intents.init()
        try {
            Intents.intending(hasAction(Intent.ACTION_APPLICATION_PREFERENCES))
                .respondWith(Instrumentation.ActivityResult(Activity.RESULT_OK, null))
            settings.clickChromeSettings()
            val deadline = System.currentTimeMillis() + INTENT_WAIT_MS
            while (System.currentTimeMillis() < deadline) {
                Intents.getIntents().lastOrNull { it.action == Intent.ACTION_APPLICATION_PREFERENCES }
                    ?.let { return it }
                Thread.sleep(200)
            }
            throw AssertionError("The Chrome settings intent was not started")
        } finally {
            Intents.release()
        }
    }

    @Test
    fun guideFollowsTheChromeSettingAfterComingBack() {
        settings.reopenAutofillSection()
        assertMessage(SettingsPage.CHROME_OFF)

        val intent = clickAndCaptureIntent()
        assertEquals("com.android.chrome", intent.`package`)
        assertEquals(
            setOf(Intent.CATEGORY_DEFAULT, Intent.CATEGORY_APP_BROWSER, Intent.CATEGORY_PREFERENCE),
            intent.categories,
        )

        changeStateOutsideKiyo(on = true)
        assertMessage(SettingsPage.CHROME_ON)
        assertTrue("The button stays when it is on", settings.hasChromeSettingsButton())

        changeStateOutsideKiyo(on = false)
        assertMessage(SettingsPage.CHROME_OFF)
    }

    @Test
    fun oldChromeOnlyAsksToUpdate() {
        ChromeStub.setAvailable(false)
        settings.reopenAutofillSection()
        assertMessage(SettingsPage.CHROME_TOO_OLD)
        assertFalse("There is nothing to open", settings.hasChromeSettingsButton())
    }

    @Test
    fun missingChromeShowsHowToOpenThenHidesTheGuide() {
        settings.reopenAutofillSection()
        assertMessage(SettingsPage.CHROME_OFF)

        ChromeStub.setChromeEnabled(false)
        settings.clickChromeSettings()
        assertMessage(SettingsPage.CHROME_OPEN_FAILED)

        settings.reopenAutofillSection()
        assertTrue(
            "The autofill section should be loaded",
            helper.waitForText("KIYO 자동완성 활성화됨"),
        )
        assertFalse("The guide should be hidden without Chrome", settings.hasChromeRow(3_000))
    }
}
