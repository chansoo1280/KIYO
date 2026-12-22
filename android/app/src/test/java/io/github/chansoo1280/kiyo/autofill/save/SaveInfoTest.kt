package io.github.chansoo1280.kiyo.autofill.save

import android.content.Context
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
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [34])
class SaveInfoTest {

    private val context: Context = ApplicationProvider.getApplicationContext()
    private val usernameId = mockk<AutofillId>(relaxed = true)
    private val passwordId = mockk<AutofillId>(relaxed = true)

    private fun ids(info: SaveInfo, getter: String): Array<*> =
        SaveInfo::class.java.getMethod(getter).invoke(info) as Array<*>

    @Test
    fun `nothing is asked until the app allows it`() {
        assertNull(FillResponseBuilder.createSaveInfo(context, usernameId, passwordId))
        assertNull(FillResponseBuilder.createSaveOnlyResponse(null))
    }

    @Test
    fun `the password is required and the id is optional`() {
        SavePromptSettings(context).setAllowed(true)

        val info = FillResponseBuilder.createSaveInfo(context, usernameId, passwordId)!!

        assertArrayEquals(arrayOf(passwordId), ids(info, "getRequiredIds"))
        assertArrayEquals(arrayOf(usernameId), ids(info, "getOptionalIds"))
        assertNotNull(FillResponseBuilder.createSaveOnlyResponse(info))
    }

    @Test
    fun `a screen without a password field is not asked`() {
        SavePromptSettings(context).setAllowed(true)

        assertNull(FillResponseBuilder.createSaveInfo(context, usernameId, null))
    }

    @Test
    fun `turning it off stops asking`() {
        val settings = SavePromptSettings(context)
        settings.setAllowed(true)
        settings.setAllowed(false)

        assertNull(FillResponseBuilder.createSaveInfo(context, usernameId, passwordId))
    }

    @Test
    fun `android 8 is not supported`() {
        assertFalse(SavePromptSettings.isSupported(27))
        assertTrue(SavePromptSettings.isSupported(28))
    }
}
