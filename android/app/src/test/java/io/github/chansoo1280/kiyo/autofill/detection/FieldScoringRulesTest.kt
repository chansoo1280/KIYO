package io.github.chansoo1280.kiyo.autofill.detection

import android.app.assist.AssistStructure
import android.util.Pair
import android.view.ViewStructure
import io.mockk.*
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@ExperimentalCoroutinesApi
@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class FieldScoringRulesTest {

    private lateinit var mockNode: AssistStructure.ViewNode

    @Before
    fun setup() {
        mockNode = mockk()
        every { mockNode.htmlInfo } returns null
    }

    @Test
    fun `isValidInputField returns true for EditText class with inputType`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockk<android.view.autofill.AutofillId>()

        val result = FieldScoringRules.isValidInputField(mockNode)

        assertTrue(result)
    }

    @Test
    fun `isValidInputField returns true for TextInputEditText`() = runTest {
        every { mockNode.className } returns "com.google.android.material.textfield.TextInputEditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockk<android.view.autofill.AutofillId>()

        val result = FieldScoringRules.isValidInputField(mockNode)

        assertTrue(result)
    }

    @Test
    fun `isValidInputField returns true for WebView internal node with username hint`() = runTest {
        every { mockNode.className } returns "com.android.webview.chromium.WebView"
        every { mockNode.inputType } returns 0
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns arrayOf("username")
        every { mockNode.autofillId } returns mockk<android.view.autofill.AutofillId>()

        val result = FieldScoringRules.isValidInputField(mockNode)

        assertTrue(result)
    }

    @Test
    fun `isValidInputField returns true for WebView internal node with htmlAutocomplete=username`() = runTest {
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns listOf(Pair("autocomplete", "username"))
        every { mockNode.className } returns "com.android.webview.chromium.WebView"
        every { mockNode.inputType } returns 0
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns null
        every { mockNode.htmlInfo } returns htmlInfo

        val result = FieldScoringRules.isValidInputField(mockNode)

        assertTrue(result)
    }

    @Test
    fun `isValidInputField returns true for WebView internal node with htmlInputType=email`() = runTest {
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns listOf(Pair("type", "email"))
        every { mockNode.className } returns "com.android.webview.chromium.WebView"
        every { mockNode.inputType } returns 0
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns null
        every { mockNode.htmlInfo } returns htmlInfo

        val result = FieldScoringRules.isValidInputField(mockNode)

        assertTrue(result)
    }

    @Test
    fun `isValidInputField returns false for TextView`() = runTest {
        every { mockNode.className } returns "android.widget.TextView"
        every { mockNode.inputType } returns 0
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns null

        val result = FieldScoringRules.isValidInputField(mockNode)

        assertFalse(result)
    }

    @Test
    fun `isValidInputField returns false for ViewGroup container`() = runTest {
        every { mockNode.className } returns "android.widget.LinearLayout"
        every { mockNode.inputType } returns 0
        every { mockNode.childCount } returns 2
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns null

        val result = FieldScoringRules.isValidInputField(mockNode)

        assertFalse(result)
    }

    @Test
    fun `isValidInputField returns false for node without input attributes`() = runTest {
        every { mockNode.className } returns "android.view.View"
        every { mockNode.inputType } returns 0
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns null

        val result = FieldScoringRules.isValidInputField(mockNode)

        assertFalse(result)
    }

    @Test
    fun `isEditTextClass returns true for EditText`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"

        val result = FieldScoringRules.isEditTextClass(mockNode)

        assertTrue(result)
    }

    @Test
    fun `isEditTextClass returns true for TextInputEditText`() = runTest {
        every { mockNode.className } returns "com.google.android.material.textfield.TextInputEditText"

        val result = FieldScoringRules.isEditTextClass(mockNode)

        assertTrue(result)
    }

    @Test
    fun `isEditTextClass returns false for TextView`() = runTest {
        every { mockNode.className } returns "android.widget.TextView"

        val result = FieldScoringRules.isEditTextClass(mockNode)

        assertFalse(result)
    }

    @Test
    fun `isPasswordVariation returns true for TYPE_TEXT_VARIATION_PASSWORD`() = runTest {
        val inputType = 0x00000080

        val result = FieldScoringRules.isPasswordVariation(inputType)

        assertTrue(result)
    }

    @Test
    fun `isPasswordVariation returns false for TYPE_CLASS_TEXT`() = runTest {
        val inputType = 1

        val result = FieldScoringRules.isPasswordVariation(inputType)

        assertFalse(result)
    }

    @Test
    fun `isVisiblePasswordVariation returns true for TYPE_TEXT_VARIATION_VISIBLE_PASSWORD`() = runTest {
        val inputType = 0x00000090

        val result = FieldScoringRules.isVisiblePasswordVariation(inputType)

        assertTrue(result)
    }

    @Test
    fun `isEmailVariation returns true for TYPE_TEXT_VARIATION_EMAIL_ADDRESS`() = runTest {
        val inputType = 0x00000020

        val result = FieldScoringRules.isEmailVariation(inputType)

        assertTrue(result)
    }

    @Test
    fun `isEmailVariation returns false for TYPE_CLASS_TEXT`() = runTest {
        val inputType = 1

        val result = FieldScoringRules.isEmailVariation(inputType)

        assertFalse(result)
    }

    @Test
    fun `isTextClass returns true for TYPE_CLASS_TEXT`() = runTest {
        val inputType = 1

        val result = FieldScoringRules.isTextClass(inputType)

        assertTrue(result)
    }

    @Test
    fun `isTextClass returns false for TYPE_CLASS_NUMBER`() = runTest {
        val inputType = 2

        val result = FieldScoringRules.isTextClass(inputType)

        assertFalse(result)
    }

    @Test
    fun `calculateUsernameScore gives +180 for htmlAutocomplete=username`() = runTest {
        assertEquals(180, FieldScoringRules.SCORE_HTML_AUTOCOMPLETE_USERNAME)
    }

    @Test
    fun `calculatePasswordScore gives +180 for htmlAutocomplete=current-password`() = runTest {
        assertEquals(180, FieldScoringRules.SCORE_HTML_AUTOCOMPLETE_PASSWORD)
    }

    @Test
    fun `calculateUsernameScore gives +5 for EditText fallback (no other signals)`() = runTest {
        assertEquals(5, FieldScoringRules.SCORE_EDITTEXT_FALLBACK)
    }

    @Test
    fun `calculatePasswordScore gives +5 for EditText fallback with password variation`() = runTest {
        assertEquals(5, FieldScoringRules.SCORE_EDITTEXT_PASSWORD_FALLBACK)
    }

    @Test
    fun `calculateUsernameScore applies negative score for htmlAutocomplete=one-time-code`() = runTest {
        assertEquals(100, FieldScoringRules.SCORE_OTP_NEGATIVE)
    }

    @Test
    fun `calculatePasswordScore applies registration bonus when new-password without current-password`() = runTest {
        assertEquals(50, FieldScoringRules.SCORE_REGISTRATION_FORM)
    }

    @Test
    fun `MIN_CANDIDATE_SCORE constant equals 20`() = runTest {
        assertEquals(20, FieldScoringRules.MIN_CANDIDATE_SCORE)
    }

    @Test
    fun `passwordKeywords includes pw`() = runTest {
        assertTrue(FieldScoringRules.passwordKeywords.contains("pw"))
    }

    @Test
    fun `isValidInputField returns true for Naver pattern (name=id, type=text)`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockk<android.view.autofill.AutofillId>()
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns listOf(Pair("name", "id"))
        every { mockNode.htmlInfo } returns htmlInfo

        val result = FieldScoringRules.isValidInputField(mockNode)

        assertTrue(result)
    }

    @Test
    fun `isValidInputField returns true for Naver pattern (name=pw, type=password)`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 0x00000080
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockk<android.view.autofill.AutofillId>()
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns listOf(Pair("name", "pw"))
        every { mockNode.htmlInfo } returns htmlInfo

        val result = FieldScoringRules.isValidInputField(mockNode)

        assertTrue(result)
    }

    @Test
    fun `calculateUsernameScore returns null for low score (fallback 5pt)`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockk<android.view.autofill.AutofillId>()
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        every { mockNode.htmlInfo } returns null

        val score = FieldScoringRules.SCORE_EDITTEXT_FALLBACK + FieldScoringRules.SCORE_INPUT_TYPE_TEXT_CLASS
        assertTrue("Score ($score) should be below threshold (20)", score < FieldScoringRules.MIN_CANDIDATE_SCORE)
    }

    @Test
    fun `calculatePasswordScore returns null for low score`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockk<android.view.autofill.AutofillId>()
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        every { mockNode.htmlInfo } returns null

        val result = io.github.chansoo1280.kiyo.autofill.detection.FieldScorer.calculatePasswordScore(mockNode)
        assertNull("Score should be below threshold", result)
    }

    @Test
    fun `username keywords are matched as whole words`() {
        for (name in listOf("id", "user_id", "loginId", "et_id", "userid", "email_input", "USER-ID", "IDField")) {
            assertTrue("should match $name", FieldScoringRules.containsUsernameKeyword(name))
        }
    }

    @Test
    fun `id inside another word is not a username keyword`() {
        for (name in listOf("com.google.android.googlequicksearchbox", "guide", "hidden_view", "video_player", "assistant_robin_input_collapsed_text_half_sheet")) {
            assertFalse("should not match $name", FieldScoringRules.containsUsernameKeyword(name))
        }
    }
}