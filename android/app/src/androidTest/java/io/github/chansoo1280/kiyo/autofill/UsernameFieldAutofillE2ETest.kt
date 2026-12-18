package io.github.chansoo1280.kiyo.autofill

import android.content.Context
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.ChatScreenPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.WebLoginPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.WebLoginPage.Variant
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv.BaseEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.TestSecurityInitializer
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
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
class UsernameFieldAutofillE2ETest {

    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            val testName = description.methodName
            Log.e(TAG, ">>> TEST FAILED: $testName - ${e.message}")
            runCatching { helper.dumpViewHierarchy("FAILURE_$testName") }
                .onFailure { Log.e(TAG, ">>> DUMP FAILED: ${it.message}", it) }
            runCatching { helper.captureScreen("FAILURE_$testName") }
                .onFailure { Log.e(TAG, ">>> SCREENSHOT FAILED: ${it.message}", it) }
        }
    }

    private companion object {
        const val TAG = "USERNAME_FIELD_E2E"
        const val PHONE_SHAPED_USERNAME = "010-0000-0000"
        const val CHAT_SCREEN_RUNS = 5
    }

    private lateinit var device: UiDevice
    private lateinit var context: Context
    private lateinit var helper: WebViewTestHelper
    private lateinit var testHost: NativeAuthPromptHandler
    private lateinit var vaultName: String

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper("UsernameFieldAutofillE2ETest")
        testHost = NativeAuthPromptHandler(device)
        vaultName = E2EEnv.requestedVaultName()
            ?: TestDataFactory.uniqueVaultName(encrypted = false)

        CleanupGuard.runOnce {
            TestSecurityInitializer.initializeCleanEnvironment(context, recreateKeystoreKeys = false)
        }
    }

    private object CleanupGuard {
        @Volatile
        private var done = false
        fun runOnce(block: () -> Unit) {
            synchronized(this) {
                if (!done) {
                    block()
                    done = true
                }
            }
        }
    }

    private fun prepareAccount(
        vault: String = vaultName,
        account: TestDataFactory.AccountInfo = TestDataFactory.accountForVault(vault),
    ): BaseEnv {
        val env = E2EEnv.ensureBaseEnvironment(
            vaultName = vault,
            account = account,
            device = device,
            context = context,
            helper = helper,
            nativeAuth = testHost,
        )
        env.settingsPage.navigateToSettings()
        if (!env.settingsPage.clickSyncAccounts()) {
            throw AssertionError("Sync accounts failed")
        }
        return env
    }

    private fun fillFromIdFieldOnly(variant: Variant, account: TestDataFactory.AccountInfo): WebLoginPage {
        val page = WebLoginPage(device).launch(variant)
        page.tapIdField()
        assertTrue(
            "Suggestion should appear under the ID field on $variant without touching the password field",
            page.waitForSuggestionUnderIdField(account.username),
        )
        page.selectSuggestion(account.username)
        assertEquals("ID field value on $variant", account.username, page.waitForIdValue(account.username))
        assertTrue("Password should be filled on $variant", page.isPasswordFilled(account.password.length))
        return page
    }

    private fun assertWebPageUntouched(page: WebLoginPage, variant: Variant) {
        assertEquals("Unrelated field on $variant", "", page.readUnrelatedFieldValue())
        assertEquals("Hidden fields, checkboxes and submit on $variant", WebLoginPage.CLEAN_STATE, page.readState())
    }

    @Test
    fun appScreenIdFieldFirst() {
        val env = prepareAccount()
        fillFromIdFieldOnly(Variant.APP, env.account)
    }

    @Test
    fun desktopLikeIdFieldFirst() {
        val env = prepareAccount()
        val page = fillFromIdFieldOnly(Variant.DESKTOP, env.account)
        assertWebPageUntouched(page, Variant.DESKTOP)
    }

    @Test
    fun mobileLikeIdFieldFirst() {
        val env = prepareAccount()
        val page = fillFromIdFieldOnly(Variant.MOBILE, env.account)
        assertWebPageUntouched(page, Variant.MOBILE)
    }

    @Test
    fun passwordFieldFirstWeb() {
        val env = prepareAccount()
        for (variant in listOf(Variant.DESKTOP, Variant.MOBILE)) {
            val page = WebLoginPage(device).launch(variant)
            page.tapPasswordField()
            assertTrue(
                "Suggestion should appear under the password field on $variant",
                page.waitForSuggestionUnderPasswordField(env.account.username),
            )
            page.selectSuggestion(env.account.username)
            assertEquals("ID field value on $variant", env.account.username, page.waitForIdValue(env.account.username))
            assertTrue("Password should be filled on $variant", page.isPasswordFilled(env.account.password.length))
            assertWebPageUntouched(page, variant)
        }
    }

    @Test
    fun phoneShapedUsername() {
        val phoneVault = "$vaultName-phone"
        val account = TestDataFactory.accountForVault(phoneVault).copy(username = PHONE_SHAPED_USERNAME)
        val env = prepareAccount(phoneVault, account)
        val page = fillFromIdFieldOnly(Variant.DESKTOP, env.account)
        assertWebPageUntouched(page, Variant.DESKTOP)
    }

    @Test
    fun dismissSuggestionWithoutPicking() {
        val env = prepareAccount()
        val page = WebLoginPage(device).launch(Variant.DESKTOP)
        page.tapIdField()
        assertTrue(
            "Suggestion should appear under the ID field before dismissing",
            page.waitForSuggestionUnderIdField(env.account.username),
        )
        assertTrue("Suggestion should close with back", page.dismissSuggestions(env.account.username))
        assertEquals("ID field should stay empty", "", page.readIdValue())
        assertTrue("Password field should stay empty", page.isPasswordEmpty())
        assertWebPageUntouched(page, Variant.DESKTOP)
    }

    @Test
    fun chatScreenShowsNoSuggestion() {
        val env = prepareAccount()
        repeat(CHAT_SCREEN_RUNS) { run ->
            val page = ChatScreenPage(device).launch()
            page.tapChatInput()
            assertFalse(
                "No suggestion should appear on the chat input (run ${run + 1}/$CHAT_SCREEN_RUNS)",
                page.suggestionAppears(env.account.username),
            )
        }
        fillFromIdFieldOnly(Variant.APP, env.account)
    }
}
