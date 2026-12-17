package io.github.chansoo1280.kiyo.autofill.detection

import android.app.assist.AssistStructure
import android.util.Pair
import android.view.ViewStructure
import android.view.autofill.AutofillId
import io.github.chansoo1280.kiyo.autofill.viewnode.HtmlAttributeExtractor
import io.github.chansoo1280.kiyo.autofill.viewnode.ViewNodeExtractor
import io.github.chansoo1280.kiyo.autofill.viewnode.ViewNodePredicate
import io.mockk.*
import io.mockk.impl.annotations.RelaxedMockK
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLog

@ExperimentalCoroutinesApi
@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class FieldScorerTest {

    @RelaxedMockK
    private lateinit var mockNode: AssistStructure.ViewNode

    @RelaxedMockK
    private lateinit var mockAutofillId: AutofillId

    private lateinit var logOutput: java.io.ByteArrayOutputStream

    @Before
    fun setup() {
        MockKAnnotations.init(this)
        logOutput = java.io.ByteArrayOutputStream()
        ShadowLog.stream = java.io.PrintStream(logOutput)
    }

    @After
    fun tearDown() {
        unmockkAll()
    }

    private fun mockHtmlAutocomplete(value: String) {
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns listOf(Pair("autocomplete", value))
        every { mockNode.htmlInfo } returns htmlInfo
    }

    private fun mockHtmlInputType(value: String) {
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns listOf(Pair("type", value))
        every { mockNode.htmlInfo } returns htmlInfo
    }

    private fun assertStructuredLogContains(autofillId: String, type: String, expectedScore: Int) {
        val logs = logOutput.toString()
        assertTrue("Log should contain FieldCandidate entry: $logs", logs.contains("FieldCandidate"))
        assertTrue("Log should contain type=$type: $logs", logs.contains("type=$type"))
        assertTrue("Log should contain autofillId=$autofillId: $logs", logs.contains("autofillId=$autofillId"))
        assertTrue("Log should contain score=$expectedScore: $logs", logs.contains("score=$expectedScore"))
    }

    @Test
    fun `calculateUsernameScore logs structured candidate details`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns arrayOf("username")
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        every { mockNode.htmlInfo } returns null

        FieldScorer.calculateUsernameScore(mockNode)

        val autofillId = mockAutofillId.toString()
        val expectedScore = FieldScoringRules.SCORE_AUTOFILL_HINTS_USERNAME +
            FieldScoringRules.SCORE_INPUT_TYPE_TEXT_CLASS +
            FieldScoringRules.SCORE_EDITTEXT_FALLBACK
        assertStructuredLogContains(autofillId, "Username", expectedScore)
    }

    @Test
    fun `calculatePasswordScore logs structured candidate details`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 0x00000080
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns arrayOf("password")
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        every { mockNode.htmlInfo } returns null

        FieldScorer.calculatePasswordScore(mockNode)

        val autofillId = mockAutofillId.toString()
        val expectedScore = FieldScoringRules.SCORE_AUTOFILL_HINTS_PASSWORD +
            FieldScoringRules.SCORE_INPUT_TYPE_PASSWORD +
            FieldScoringRules.SCORE_EDITTEXT_PASSWORD_FALLBACK
        assertStructuredLogContains(autofillId, "Password", expectedScore)
    }

    @Test
    fun `calculateUsernameScore returns candidate for autofillHints=username`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns arrayOf("username")
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        every { mockNode.htmlInfo } returns null

        val candidate = FieldScorer.calculateUsernameScore(mockNode)

        assertNotNull(candidate)
        assertTrue(candidate!!.score >= FieldScoringRules.SCORE_AUTOFILL_HINTS_USERNAME)
    }

    @Test
    fun `calculateUsernameScore returns candidate for htmlAutocomplete=username`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        mockHtmlAutocomplete("username")

        val candidate = FieldScorer.calculateUsernameScore(mockNode)

        assertNotNull(candidate)
        assertTrue(candidate!!.score >= FieldScoringRules.SCORE_HTML_AUTOCOMPLETE_USERNAME)
    }

    @Test
    fun `calculatePasswordScore returns candidate for autofillHints=password`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 0x00000080
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns arrayOf("password")
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        every { mockNode.htmlInfo } returns null

        val candidate = FieldScorer.calculatePasswordScore(mockNode)

        assertNotNull(candidate)
        assertTrue(candidate!!.score >= FieldScoringRules.SCORE_AUTOFILL_HINTS_PASSWORD)
    }

    @Test
    fun `calculatePasswordScore returns candidate for htmlInputType=password`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 0
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        mockHtmlInputType("password")

        val candidate = FieldScorer.calculatePasswordScore(mockNode)

        assertNotNull(candidate)
        assertTrue(candidate!!.score >= FieldScoringRules.SCORE_HTML_INPUT_TYPE_PASSWORD)
    }

    @Test
    fun `calculateUsernameScore applies aria-label=아이디 bonus`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns listOf(Pair("aria-label", "아이디 또는 전화번호"))
        every { mockNode.htmlInfo } returns htmlInfo

        val candidate = FieldScorer.calculateUsernameScore(mockNode)

        assertNotNull(candidate)
        assertTrue(candidate!!.score >= 30)
    }

    @Test
    fun `calculateUsernameScore applies aria-label=Username bonus`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns listOf(Pair("aria-label", "Username"))
        every { mockNode.htmlInfo } returns htmlInfo

        val candidate = FieldScorer.calculateUsernameScore(mockNode)

        assertNotNull(candidate)
        assertTrue(candidate!!.score >= 30)
    }

    @Test
    fun `calculatePasswordScore applies aria-label=비밀번호 bonus`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 0x00000080
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns listOf(Pair("aria-label", "비밀번호"))
        every { mockNode.htmlInfo } returns htmlInfo

        val candidate = FieldScorer.calculatePasswordScore(mockNode)

        assertNotNull(candidate)
        assertTrue(candidate!!.score >= 30)
    }

    @Test
    fun `calculatePasswordScore applies name=pw match`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 0x00000080
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns listOf(Pair("name", "pw"))
        every { mockNode.htmlInfo } returns htmlInfo

        val candidate = FieldScorer.calculatePasswordScore(mockNode)

        assertNotNull(candidate)
        assertTrue(candidate!!.score >= 135)
    }

    @Test
    fun `calculateUsernameScore returns null when score below threshold`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        every { mockNode.htmlInfo } returns null

        val candidate = FieldScorer.calculateUsernameScore(mockNode)

        assertNull("Score should be below threshold (5 < 20)", candidate)
    }

    @Test
    fun `calculatePasswordScore returns null when score below threshold`() = runTest {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        every { mockNode.htmlInfo } returns null

        val candidate = FieldScorer.calculatePasswordScore(mockNode)

        assertNull("Score should be below threshold (no password signals)", candidate)
    }

    private fun mockChromeInput(vararg attrs: kotlin.Pair<String, String>) {
        every { mockNode.className } returns null
        every { mockNode.inputType } returns 0
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns null
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.attributes } returns attrs.map { Pair(it.first, it.second) }
        every { mockNode.htmlInfo } returns htmlInfo
    }

    private fun mockEditTextWithHint(hint: String) {
        every { mockNode.className } returns "android.widget.EditText"
        every { mockNode.inputType } returns 1
        every { mockNode.childCount } returns 0
        every { mockNode.autofillHints } returns null
        every { mockNode.autofillId } returns mockAutofillId
        every { mockNode.hint } returns hint
        every { mockNode.idEntry } returns null
        every { mockNode.idPackage } returns null
        every { mockNode.webDomain } returns null
        every { mockNode.htmlInfo } returns null
    }

    @Test
    fun `label with id keyword adds label score`() = runTest {
        mockChromeInput("type" to "text", "label" to "아이디 또는 전화번호")

        val result = FieldScorer.calculateUsernameScore(mockNode)

        assertNotNull(result)
        assertEquals(
            FieldScoringRules.SCORE_HTML_INPUT_TYPE_TEXT + FieldScoringRules.SCORE_HTML_NAME_ID_USERNAME,
            result!!.score,
        )
    }

    @Test
    fun `label and aria-label with id keyword add label score once`() = runTest {
        mockChromeInput("type" to "text", "label" to "아이디", "aria-label" to "아이디")

        val result = FieldScorer.calculateUsernameScore(mockNode)

        assertEquals(
            FieldScoringRules.SCORE_HTML_INPUT_TYPE_TEXT + FieldScoringRules.SCORE_HTML_NAME_ID_USERNAME,
            result?.score,
        )
    }

    @Test
    fun `Chrome computed USERNAME hint adds username signal`() = runTest {
        mockChromeInput("type" to "text", "computed-autofill-hints" to "USERNAME")

        val result = FieldScorer.calculateUsernameScore(mockNode)

        assertEquals(
            FieldScoringRules.SCORE_HTML_INPUT_TYPE_TEXT + FieldScoringRules.SCORE_AUTOFILL_HINTS_USER_EMAIL,
            result?.score,
        )
    }

    @Test
    fun `Chrome ua EMAIL_ADDRESS hint adds username signal`() = runTest {
        mockChromeInput("type" to "text", "ua-autofill-hints" to "EMAIL_ADDRESS")

        val result = FieldScorer.calculateUsernameScore(mockNode)

        assertEquals(
            FieldScoringRules.SCORE_HTML_INPUT_TYPE_TEXT + FieldScoringRules.SCORE_AUTOFILL_HINTS_USER_EMAIL,
            result?.score,
        )
    }

    @Test
    fun `Korean hint 아이디 makes an EditText a username candidate`() = runTest {
        mockEditTextWithHint("아이디를 입력하세요")

        val result = FieldScorer.calculateUsernameScore(mockNode)

        assertEquals(
            FieldScoringRules.SCORE_INPUT_TYPE_TEXT_CLASS +
                FieldScoringRules.SCORE_HINT_RESOURCE_USERNAME +
                FieldScoringRules.SCORE_EDITTEXT_FALLBACK,
            result?.score,
        )
    }

    @Test
    fun `Korean hint 이메일 makes an EditText a username candidate`() = runTest {
        mockEditTextWithHint("이메일")

        val result = FieldScorer.calculateUsernameScore(mockNode)

        assertNotNull(result)
        assertTrue(result!!.reason.contains("hint/resourceId contains username keywords"))
    }

    @Test
    fun `excluded html types are neither username nor password candidates`() = runTest {
        val excludedTypes = listOf("checkbox", "radio", "hidden", "submit", "button", "reset", "file", "image")
        for (type in excludedTypes) {
            mockChromeInput("type" to type, "name" to "login_pw", "id" to "userPassword", "label" to "아이디")

            assertNull("username for type=$type", FieldScorer.calculateUsernameScore(mockNode))
            assertNull("password for type=$type", FieldScorer.calculatePasswordScore(mockNode))
        }
    }
}
