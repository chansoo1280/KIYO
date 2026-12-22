package io.github.chansoo1280.kiyo.capacitor

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.database.Cursor
import android.database.MatrixCursor
import io.mockk.every
import io.mockk.mockk
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class ChromeAutofillSettingsTest {

    private val resolver = mockk<ContentResolver>()
    private val packageManager = mockk<PackageManager>()
    private val context = mockk<Context>()
    private val settings = ChromeAutofillSettings(context)

    @Before
    fun setup() {
        every { context.contentResolver } returns resolver
        every { context.packageManager } returns packageManager
        stubChrome(enabled = true)
    }

    private fun stubChrome(enabled: Boolean) {
        every { packageManager.getApplicationInfo("com.android.chrome", 0) } returns
            ApplicationInfo().apply { this.enabled = enabled }
    }

    private fun stubCursor(cursor: Cursor?) {
        every { resolver.query(any(), any(), any(), any(), any()) } returns cursor
    }

    private fun stateCursor(vararg states: Int): Cursor =
        MatrixCursor(arrayOf("autofill_third_party_state")).apply {
            states.forEach { addRow(arrayOf<Any>(it)) }
        }

    @Test
    fun `chrome missing or disabled is notInstalled`() {
        stubChrome(enabled = false)
        assertEquals("notInstalled", settings.readStatus())

        every { packageManager.getApplicationInfo("com.android.chrome", 0) } throws
            PackageManager.NameNotFoundException()
        assertEquals("notInstalled", settings.readStatus())
    }

    @Test
    fun `state value maps to on and off`() {
        stubCursor(stateCursor(1))
        assertEquals("on", settings.readStatus())

        stubCursor(stateCursor(0))
        assertEquals("off", settings.readStatus())
    }

    @Test
    fun `old chrome without the provider is unsupported`() {
        stubCursor(null)
        assertEquals("unsupported", settings.readStatus())
    }

    @Test
    fun `empty result or read failure is unknown`() {
        stubCursor(stateCursor())
        assertEquals("unknown", settings.readStatus())

        every { resolver.query(any(), any(), any(), any(), any()) } throws SecurityException("denied")
        assertEquals("unknown", settings.readStatus())
    }

    @Test
    fun `settings intent targets chrome autofill preferences`() {
        val intent = settings.settingsIntent()

        assertEquals(Intent.ACTION_APPLICATION_PREFERENCES, intent.action)
        assertEquals("com.android.chrome", intent.`package`)
        assertTrue(
            intent.categories.containsAll(
                listOf(Intent.CATEGORY_DEFAULT, Intent.CATEGORY_APP_BROWSER, Intent.CATEGORY_PREFERENCE)
            )
        )
    }
}
