package io.github.chansoo1280.kiyo.autofill.response

import android.view.autofill.AutofillId
import io.mockk.mockk
import org.junit.Assert.assertEquals
import org.junit.Test

class FillResponseBuilderAuthTest {

    @Test
    fun `unlock response covers the id field and the password field`() {
        val usernameId = mockk<AutofillId>()
        val passwordId = mockk<AutofillId>()

        assertEquals(listOf(usernameId, passwordId), FillResponseBuilder.authenticationIds(usernameId, passwordId))
    }

    @Test
    fun `unlock response with only the password field still covers it`() {
        val passwordId = mockk<AutofillId>()

        assertEquals(listOf(passwordId), FillResponseBuilder.authenticationIds(null, passwordId))
    }
}
