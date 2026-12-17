package io.github.chansoo1280.kiyo.autofill.service

import android.view.autofill.AutofillId
import io.github.chansoo1280.kiyo.autofill.detection.FieldCandidate
import io.mockk.every
import io.mockk.mockk
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class FillRequestSummaryTest {

    private fun candidate(id: AutofillId, score: Int, reason: String) = FieldCandidate(
        autofillId = id,
        score = score,
        className = "android.widget.EditText",
        autofillHints = "null",
        hint = "null",
        inputType = "0",
        htmlInputType = null,
        htmlAutocomplete = null,
        htmlName = null,
        webDomain = "null",
        reason = reason,
    )

    @Test
    fun `summary names fields, reasons, caller and response`() {
        val focused = mockk<AutofillId>()
        every { focused.toString() } returns "i21"
        val password = mockk<AutofillId>()
        every { password.toString() } returns "i32"

        val line = FillRequestSummary.format(
            focusedId = focused,
            username = candidate(focused, 0, "before-password"),
            password = candidate(password, 200, "autofillHints=password/current-password"),
            caller = "com.nhn.android.search",
            response = "unlock",
        )

        assertEquals(
            "fillRequest focused=i21 username=i21(0, before-password) " +
                "password=i32(200, autofillHints=password/current-password) caller=com.nhn.android.search response=unlock",
            line,
        )
    }

    @Test
    fun `missing fields are written as none`() {
        val line = FillRequestSummary.format(null, null, null, "none", "none:no-caller")

        assertEquals("fillRequest focused=none username=none password=none caller=none response=none:no-caller", line)
    }
}
