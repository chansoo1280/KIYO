package io.github.chansoo1280.kiyo.settings

import android.app.Activity
import android.app.Instrumentation
import android.content.Context
import android.content.Intent
import androidx.test.core.app.ApplicationProvider
import androidx.test.espresso.intent.Intents
import androidx.test.espresso.intent.matcher.IntentMatchers.hasAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class SponsorLinkE2ETest {
    @Test
    fun sponsorLinkStartsExternalViewIntentWithoutVaultPayload() {
        val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        val context: Context = ApplicationProvider.getApplicationContext()
        val helper = WebViewTestHelper("SponsorLinkE2E")
        val nativeAuth = NativeAuthPromptHandler(device)
        val vault = "e2e-vault-sponsor"
        E2EEnv.ensureBaseEnvironment(
            vaultName = vault,
            account = TestDataFactory.accountForVault(vault),
            device = device,
            context = context,
            helper = helper,
            nativeAuth = nativeAuth,
            encrypted = false,
        )
        if (!AccountsPage(helper).isCurrent()) {
            helper.clickByAriaLabel("계정", "accounts tab")
        }
        AccountsPage(helper).waitForLoad()
        SettingsPage(helper, nativeAuth).navigateToSettings()

        // Observe the real native browser hand-off, but do not launch or contact GitHub.
        Intents.init()
        try {
            Intents.intending(hasAction(Intent.ACTION_VIEW))
                .respondWith(Instrumentation.ActivityResult(Activity.RESULT_OK, null))
            assertTrue(helper.clickByXPath("//a[normalize-space(.)='개발 후원']", "developer sponsor link"))
            val deadline = System.currentTimeMillis() + 10000
            var launched: Intent? = null
            while (launched == null && System.currentTimeMillis() < deadline) {
                launched = Intents.getIntents().lastOrNull { it.action == Intent.ACTION_VIEW }
                if (launched == null) Thread.sleep(100)
            }
            val intent = requireNotNull(launched) { "Missing external ACTION_VIEW hand-off" }
            assertEquals("https://github.com/sponsors/chansoo1280", intent.dataString)
            assertTrue("No app payload may accompany this link", intent.extras == null || intent.extras!!.isEmpty)
            assertEquals("/settings", helper.evaluateJavascript("window.location.pathname"))
        } finally {
            Intents.release()
        }
    }
}
