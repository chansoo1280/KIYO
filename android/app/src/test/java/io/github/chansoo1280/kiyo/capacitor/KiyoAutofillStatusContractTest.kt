package io.github.chansoo1280.kiyo.capacitor

import android.content.ComponentName
import android.content.Context
import android.view.autofill.AutofillManager
import android.security.keystore.UserNotAuthenticatedException
import com.getcapacitor.Bridge
import com.getcapacitor.JSObject
import com.getcapacitor.PluginCall
import io.mockk.coEvery
import io.mockk.every
import io.mockk.mockk
import org.junit.Assert.*
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [34])
class KiyoAutofillStatusContractTest {
    private fun status(
        serviceInfo: Boolean = false,
        appId: String = "io.github.chansoo1280.kiyo",
        activeService: String = appId,
    ): JSObject {
        val manager = mockk<AutofillManager>(relaxed = true)
        every { manager.isEnabled } returns true
        every { manager.hasEnabledAutofillServices() } returns true
        every { manager.autofillServiceComponentName } returns ComponentName(activeService, "fixture.Service")

        val context = mockk<Context>(relaxed = true)
        every { context.getSystemService(AutofillManager::class.java) } returns manager
        every { context.packageName } returns appId
        val bridge = mockk<Bridge>()
        every { bridge.context } returns context
        val plugin = KiyoAutofillPlugin()
        plugin.setBridge(bridge)
        val call = mockk<PluginCall>(relaxed = true)
        var response: JSObject? = null
        every { call.resolve(any<JSObject>()) } answers { response = firstArg() }
        if (serviceInfo) plugin.getAutofillServiceInfo(call) else plugin.isAutofillEnabled(call)
        assertNotNull("native status failed to resolve", response)
        return response!!
    }

    @Test
    fun `active service returns all required AFR-1 status fields`() {
        val result = status()
        assertTrue("fixture service should be enabled", result.optBoolean("enabled"))
        assertTrue("fixture service should be selected", result.optBoolean("isOurService"))
        val required = listOf("enabled", "hasService", "isOurService", "isEnabled", "hasEnabledServices", "servicePackageName", "serviceClassName")
        assertEquals(emptyList<String>(), required.filterNot(result::has))
        assertTrue(result.getBoolean("isEnabled"))
        assertTrue(result.getBoolean("keyboardSuggestionsSupported"))
        assertTrue(result.getBoolean("hasEnabledServices"))
    }

    @Test
    fun `build with a suffixed app id recognizes its own service`() {
        for (serviceInfo in listOf(false, true)) {
            val result = status(serviceInfo, appId = "io.github.chansoo1280.kiyo.devicechecks")
            assertTrue(result.getBoolean("isOurService"))
            assertTrue(result.getBoolean("enabled"))
        }
    }

    @Test
    fun `service of another build or another app is not ours`() {
        val official = "io.github.chansoo1280.kiyo"
        val suffixed = "$official.devicechecks"
        for ((appId, activeService) in listOf(official to suffixed, suffixed to official, official to "com.other.manager")) {
            val result = status(appId = appId, activeService = activeService)
            assertFalse("$appId with $activeService", result.getBoolean("isOurService"))
            assertFalse("$appId with $activeService", result.getBoolean("enabled"))
        }
    }

    @Test
    fun `service info includes the fields required by its published response type`() {
        val result = status(serviceInfo = true)
        assertEquals("io.github.chansoo1280.kiyo", result.optString("servicePackageName"))
        val required = listOf("servicePackageName", "isOurService", "isEnabled", "hasEnabledServices", "serviceClassName")
        assertEquals(emptyList<String>(), required.filterNot(result::has))
    }
    @Test
    fun `authentication required result contains the required sync response fields`() {
        val bridge = mockk<Bridge>()
        every { bridge.context } returns mockk<Context>(relaxed = true)
        val manager = mockk<AutofillSyncManager>()
        coEvery { manager.syncAccountsFromReact(any(), any()) } throws UserNotAuthenticatedException()
        val plugin = KiyoAutofillPlugin()
        plugin.setBridge(bridge)
        KiyoAutofillPlugin::class.java.getDeclaredField("syncManager").apply {
            isAccessible = true
            set(plugin, manager)
        }
        val call = mockk<PluginCall>(relaxed = true)
        every { call.getString("accountsJson") } returns "[]"
        every { call.getBoolean("promptAuth", true) } returns false
        val complete = CountDownLatch(1)
        var response: JSObject? = null
        every { call.resolve(any<JSObject>()) } answers {
            response = firstArg()
            complete.countDown()
        }
        plugin.syncAccountsFromReact(call)
        assertTrue("native response did not complete", complete.await(5, TimeUnit.SECONDS))
        assertTrue(response!!.getBoolean("authRequired"))
        assertFalse(response!!.getBoolean("success"))
        val required = listOf("syncedCount", "errorCount", "success")
        assertEquals(emptyList<String>(), required.filterNot(response!!::has))
    }
}
