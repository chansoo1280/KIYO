package io.github.chansoo1280.kiyo.autofill.detection

import android.app.assist.AssistStructure.ViewNode
import android.view.View
import android.view.ViewStructure
import android.view.autofill.AutofillId
import io.mockk.every
import io.mockk.mockk
import io.mockk.unmockkAll
import org.junit.After
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class GeminiChatScreenDetectionTest {

    private companion object {
        const val GEMINI_PACKAGE = "com.google.android.googlequicksearchbox"
        const val CHAT_INPUT_TYPE = 704513
        const val TEXT = 0x00000001
        const val TEXT_EMAIL = 0x00000021
        const val TEXT_PASSWORD = 0x00000081
    }

    @After
    fun tearDown() {
        unmockkAll()
    }

    private fun node(
        className: String?,
        inputType: Int = 0,
        hints: Array<String>? = null,
        hint: String? = null,
        idEntry: String? = null,
        idPackage: String? = GEMINI_PACKAGE,
        html: List<Pair<String, String>>? = null,
        children: List<ViewNode> = emptyList(),
    ): ViewNode {
        val n = mockk<ViewNode>(relaxed = true)
        every { n.className } returns className
        every { n.inputType } returns inputType
        every { n.autofillHints } returns hints
        every { n.hint } returns hint
        every { n.htmlInfo } returns html?.let { attrs ->
            mockk<ViewStructure.HtmlInfo>().also { info ->
                every { info.tag } returns "input"
                every { info.attributes } returns attrs.map { android.util.Pair(it.first, it.second) }
            }
        }
        every { n.autofillId } returns mockk<AutofillId>()
        every { n.webDomain } returns null
        every { n.idEntry } returns idEntry
        every { n.idPackage } returns if (idEntry == null) null else idPackage
        every { n.visibility } returns View.VISIBLE
        every { n.isFocused } returns false
        every { n.childCount } returns children.size
        children.forEachIndexed { i, child -> every { n.getChildAt(i) } returns child }
        return n
    }

    private fun detect(root: ViewNode): Pair<FieldCandidate?, FieldCandidate?> {
        val password = FieldDetector.findBestFieldCandidate(root, FieldScorer::calculatePasswordScore)
        val username = FieldDetector.findUsernameCandidate(root, password)
        return username to password
    }

    private fun geminiChatScreen(): Pair<ViewNode, ViewNode> {
        val chatInput = node(
            className = "android.widget.EditText",
            inputType = CHAT_INPUT_TYPE,
            hint = "더 많은 기능을 보려면 @을 입력하세요.",
            idEntry = "assistant_robin_input_collapsed_text_half_sheet",
        )
        val buttons = listOf(
            "assistant_robin_add_attachment_button",
            "assistant_robin_mic_button",
            "assistant_robin_send_button",
            "assistant_robin_live_button",
            "assistant_robin_tools_button",
        ).map { node(className = "android.widget.Button", idEntry = it) }
        val progress = node(className = "android.widget.ProgressBar", idEntry = "assistant_robin_progress_indicator")
        val bar = node(className = "android.widget.LinearLayout", children = listOf(chatInput) + buttons + progress)
        val root = node(className = "android.widget.FrameLayout", children = listOf(bar))
        return root to chatInput
    }

    @Test
    fun `gemini chat screen has neither username nor password field`() {
        val (root, _) = geminiChatScreen()

        val (username, password) = detect(root)

        assertNull(password)
        assertNull(username)
    }

    @Test
    fun `buttons and progress bars are never input candidates`() {
        for (className in listOf("android.widget.Button", "android.widget.ProgressBar", "android.widget.ImageButton", "android.widget.CheckBox")) {
            val widget = node(className = className, idEntry = "login_id_button")
            assertNull("username on $className", FieldScorer.calculateUsernameScore(widget))
            assertNull("password on $className", FieldScorer.calculatePasswordScore(widget))
        }
    }

    @Test
    fun `package name is not read for field keywords`() {
        val field = node(className = "android.widget.EditText", inputType = TEXT, idEntry = "message_input", idPackage = "com.example.android")
        val passwordLike = node(className = "android.widget.EditText", inputType = TEXT, idEntry = "message_input", idPackage = "com.pwd.chat")

        assertNull(FieldScorer.calculateUsernameScore(field))
        assertNull(FieldScorer.calculatePasswordScore(passwordLike))
    }

    @Test
    fun `multi-line field is not a username candidate without explicit hints`() {
        val multiLine = node(className = "android.widget.EditText", inputType = 0x00020001, idEntry = "user_id")
        val explicit = node(className = "android.widget.EditText", inputType = 0x00020001, hints = arrayOf("username"))

        assertNull(FieldScorer.calculateUsernameScore(multiLine))
        assertNotNull(FieldScorer.calculateUsernameScore(explicit))
    }

    @Test
    fun `screen without password needs a username signal on the field`() {
        val plain = node(className = "android.widget.EditText", inputType = TEXT, hint = "Search videos", idEntry = "guide_search_box")
        val webSearch = node(className = null, html = listOf("type" to "text", "name" to "q", "id" to "query"))
        val webView = node(className = "android.webkit.WebView", children = listOf(webSearch))
        for (screen in listOf(plain, webView)) {
            val root = node(className = "android.widget.FrameLayout", children = listOf(screen))

            val (username, password) = detect(root)

            assertNull(password)
            assertNull(username)
        }
    }

    @Test
    fun `username-first screens still get a username field`() {
        val email = node(className = "android.widget.EditText", inputType = TEXT_EMAIL, hint = "Email")
        val namedId = node(className = "android.widget.EditText", inputType = TEXT, idEntry = "et_login_id")
        for (field in listOf(email, namedId)) {
            val root = node(className = "android.widget.FrameLayout", children = listOf(field))
            val (username, _) = detect(root)
            assertSame(field.autofillId, username?.autofillId)
        }
    }

    @Test
    fun `login screen with password keeps picking the id field`() {
        val id = node(className = "android.widget.EditText", inputType = TEXT, idEntry = "et_id")
        val password = node(className = "android.widget.EditText", inputType = TEXT_PASSWORD, idEntry = "et_pw")
        val button = node(className = "android.widget.Button", idEntry = "btn_login")
        val root = node(className = "android.widget.LinearLayout", children = listOf(id, password, button))

        val (usernameCandidate, passwordCandidate) = detect(root)

        assertSame(id.autofillId, usernameCandidate?.autofillId)
        assertSame(password.autofillId, passwordCandidate?.autofillId)
    }
}
