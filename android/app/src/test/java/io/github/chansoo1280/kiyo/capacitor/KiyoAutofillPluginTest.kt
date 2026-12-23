package io.github.chansoo1280.kiyo.capacitor

import io.mockk.*
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class KiyoAutofillPluginTest {

    @Test
    fun `plugin initializes without crashing`() = runTest {
        val plugin = KiyoAutofillPlugin()

        plugin.load()

        assertNotNull(plugin)
    }

    @Test
    fun `plugin can be instantiated`() = runTest {
        val plugin = KiyoAutofillPlugin()

        assertNotNull(plugin)
    }

    @Test
    fun `AutofillSyncManager delegates to repository and maps result`() {
        mockkObject(io.github.chansoo1280.kiyo.security.DatabaseKeyManager)
        try {
            coEvery { io.github.chansoo1280.kiyo.security.DatabaseKeyManager.getCurrentAlias(any()) } returns "alias_v1"
            every { io.github.chansoo1280.kiyo.security.DatabaseKeyManager.isSecurityDowngrade(any()) } returns false
            every { io.github.chansoo1280.kiyo.security.DatabaseKeyManager.wasSecurityUpgraded() } returns false
            coEvery { io.github.chansoo1280.kiyo.security.DatabaseKeyManager.getKey(any()) } returns
                javax.crypto.spec.SecretKeySpec(ByteArray(32), "AES")
            coEvery { io.github.chansoo1280.kiyo.security.DatabaseKeyManager.getIndexKey(any()) } returns ByteArray(32)
            every { io.github.chansoo1280.kiyo.security.DatabaseKeyManager.wasStateReset() } returns false

            val repository = mockk<io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository>()
            coEvery { repository.syncAndRebuildIndex(any()) } returns
                io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository.SyncOutcome(4, 0)
            coEvery { repository.getAllAccounts() } returns emptyList()
            coEvery { repository.rebuildIndexTable(any()) } returns Unit

            val manager = AutofillSyncManager(
                ensureRepository = { repository },
                authNavigator = { },
                invalidateRepository = { },
            )

            var result: AutofillSyncManager.SyncResult? = null
            kotlinx.coroutines.test.runTest {
                result = manager.syncAccountsFromReact(mockk(relaxed = true), "[]")
            }

            assertEquals(4, result!!.syncedCount)
            assertTrue(result!!.success)
        } finally {
            unmockkAll()
        }
    }
}
