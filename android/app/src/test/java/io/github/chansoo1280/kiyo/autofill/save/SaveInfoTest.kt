package io.github.chansoo1280.kiyo.autofill.save

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.os.Process
import android.service.autofill.SaveInfo
import android.view.autofill.AutofillId
import androidx.test.core.app.ApplicationProvider
import io.github.chansoo1280.kiyo.autofill.response.FillResponseBuilder
import io.mockk.mockk
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [34])
class SaveInfoTest {

    private val context: Context = ApplicationProvider.getApplicationContext()
    private val usernameId = mockk<AutofillId>(relaxed = true)
    private val passwordId = mockk<AutofillId>(relaxed = true)

    @Before
    fun installApps() {
        install(SHOP, 10_234)
        install(SETTINGS, Process.SYSTEM_UID)
    }

    private fun install(name: String, appUid: Int) {
        val info = PackageInfo().apply {
            packageName = name
            applicationInfo = ApplicationInfo().apply {
                packageName = name
                uid = appUid
            }
        }
        shadowOf(context.packageManager).installPackage(info)
    }

    private fun ids(info: SaveInfo, getter: String): Array<*> =
        SaveInfo::class.java.getMethod(getter).invoke(info) as Array<*>

    @Test
    fun `nothing is asked until the app allows it`() {
        assertNull(FillResponseBuilder.createSaveInfo(context, SHOP, usernameId, passwordId))
        assertNull(FillResponseBuilder.createSaveOnlyResponse(null))
    }

    @Test
    fun `the password is required and the id is optional`() {
        SavePromptSettings(context).setAllowed(true)

        val info = FillResponseBuilder.createSaveInfo(context, SHOP, usernameId, passwordId)!!

        assertArrayEquals(arrayOf(passwordId), ids(info, "getRequiredIds"))
        assertArrayEquals(arrayOf(usernameId), ids(info, "getOptionalIds"))
        assertNotNull(FillResponseBuilder.createSaveOnlyResponse(info))
    }

    @Test
    fun `a screen without a password field is not asked`() {
        SavePromptSettings(context).setAllowed(true)

        assertNull(FillResponseBuilder.createSaveInfo(context, SHOP, usernameId, null))
    }

    @Test
    fun `system screens such as the device pin are not asked`() {
        SavePromptSettings(context).setAllowed(true)

        assertNull(FillResponseBuilder.createSaveInfo(context, SETTINGS, null, passwordId))
        assertNull(FillResponseBuilder.createSaveInfo(context, "com.not.visible", null, passwordId))
    }

    @Test
    fun `turning it off stops asking`() {
        val settings = SavePromptSettings(context)
        settings.setAllowed(true)
        settings.setAllowed(false)

        assertNull(FillResponseBuilder.createSaveInfo(context, SHOP, usernameId, passwordId))
    }

    @Test
    fun `android 8 is not supported`() {
        assertFalse(SavePromptSettings.isSupported(27))
        assertTrue(SavePromptSettings.isSupported(28))
    }

    private companion object {
        const val SHOP = "com.shop"
        const val SETTINGS = "com.android.settings"
    }
}
