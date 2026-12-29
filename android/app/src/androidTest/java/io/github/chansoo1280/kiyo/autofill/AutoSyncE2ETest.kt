package io.github.chansoo1280.kiyo.autofill

import android.content.Context
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountEditPage
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv.BaseEnv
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
import org.junit.BeforeClass

@RunWith(AndroidJUnit4::class)
class AutoSyncE2ETest {

    companion object {
        private const val TAG = "AUTO_SYNC_E2E"
        private const val VAULT_PREFIX = "e2e-autosync-"
        private const val SYNC_LIMIT_MS = 5_000L

        @JvmStatic
        @BeforeClass
        fun deleteOldVaults() = DeviceOpsHelper.deleteSharedFiles("$VAULT_PREFIX*")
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
    private lateinit var env: BaseEnv

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper("AutoSyncE2ETest")
        val vault = "$VAULT_PREFIX${System.currentTimeMillis()}"
        env = E2EEnv.ensureBaseEnvironment(
            vaultName = vault,
            account = TestDataFactory.accountForVault(vault),
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
        )
    }

    private fun addAccount(username: String, password: String) {
        env.accountsPage.navigateToAccounts().clickAddAccount().selectLoginTemplate().fillAccount(
            AccountEditPage.AccountData(
                title = username,
                websiteUrl = env.account.websiteUrl,
                username = username,
                password = password,
                packageName = env.account.packageName,
            )
        ).save()
    }

    // 참고: docs/specs/016-autofill-auto-sync/spec.md SC-001
    private fun openLoginAfterSyncLimit() {
        Thread.sleep(SYNC_LIMIT_MS)
        env.autofillLogin.launch(env.account.domain)
        env.autofillLogin.tapUsernameField()
    }

    private fun assertSuggested(username: String) =
        assertTrue("'$username' should be suggested", env.autofillLogin.waitForDropdown(username))

    private fun returnToKiyo() {
        DeviceOpsHelper.bringAppToForeground(device)
        assertTrue("KIYO should be back", helper.waitForWebViewReady())
    }

    @Test
    fun addedAccountIsSuggestedWithoutTheSyncButton() {
        addAccount("added-user", "added-password-1")

        openLoginAfterSyncLimit()
        assertSuggested("added-user")
        env.autofillLogin.selectAutofillSuggestion("added-user")
        assertTrue("The new password should be filled", env.autofillLogin.waitForPasswordFilled("added-password-1"))
    }

    @Test
    fun editedAccountIsSuggestedWithoutTheSyncButton() {
        val old = env.account
        val newPassword = "${old.password}-changed"
        openLoginAfterSyncLimit()
        assertSuggested(old.username)

        returnToKiyo()
        env.accountsPage.navigateToAccounts().openAccount(old.title).clickEdit()
            .changeLogin("edited-user", newPassword).save()

        openLoginAfterSyncLimit()
        assertSuggested("edited-user")
        assertFalse("The old id should be gone", env.autofillLogin.isDropdownVisible(old.username))
        env.autofillLogin.selectAutofillSuggestion("edited-user")
        assertTrue("The changed password should be filled", env.autofillLogin.waitForPasswordFilled(newPassword))
    }

    @Test
    fun deletedAccountIsNoLongerSuggestedWithoutTheSyncButton() {
        addAccount("deleted-user", "deleted-password-1")
        openLoginAfterSyncLimit()
        assertSuggested("deleted-user")

        returnToKiyo()
        env.accountsPage.navigateToAccounts().openAccount("deleted-user").delete()

        openLoginAfterSyncLimit()
        assertSuggested(env.account.username)
        assertFalse("The deleted account should be gone", env.autofillLogin.isDropdownVisible("deleted-user"))
    }
}
