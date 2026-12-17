package io.github.chansoo1280.kiyo.autofill.response

import android.content.Context
import android.service.autofill.FillResponse
import android.view.autofill.AutofillId
import androidx.test.core.app.ApplicationProvider
import io.mockk.mockk
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class FillResponseBuilderAuthTest {

    private val context: Context = ApplicationProvider.getApplicationContext()

    @Suppress("UNCHECKED_CAST")
    private fun authenticationIds(response: FillResponse): List<AutofillId> {
        val getter = FillResponse::class.java.getDeclaredMethod("getAuthenticationIds")
        getter.isAccessible = true
        return (getter.invoke(response) as Array<AutofillId>).toList()
    }

    @Test
    fun `unlock response covers the id field and the password field`() {
        val usernameId = mockk<AutofillId>()
        val passwordId = mockk<AutofillId>()

        val response = FillResponseBuilder.createAuthResponse(context, usernameId, passwordId)

        assertEquals(listOf(usernameId, passwordId), authenticationIds(response))
    }

    @Test
    fun `unlock response with only the password field still covers it`() {
        val passwordId = mockk<AutofillId>()

        val response = FillResponseBuilder.createAuthResponse(context, null, passwordId)

        assertEquals(listOf(passwordId), authenticationIds(response))
    }
}
