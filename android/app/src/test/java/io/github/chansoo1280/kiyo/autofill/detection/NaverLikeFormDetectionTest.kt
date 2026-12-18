package io.github.chansoo1280.kiyo.autofill.detection

import android.app.assist.AssistStructure.ViewNode
import android.util.Pair
import android.view.View
import android.view.ViewStructure
import android.view.autofill.AutofillId
import io.mockk.every
import io.mockk.mockk
import io.mockk.unmockkAll
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class NaverLikeFormDetectionTest {

    @After
    fun tearDown() {
        unmockkAll()
    }

    private fun node(
        className: String? = null,
        inputType: Int = 0,
        hints: Array<String>? = null,
        hint: String? = null,
        html: List<kotlin.Pair<String, String>>? = null,
        visibility: Int = View.VISIBLE,
        withAutofillId: Boolean = true,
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
                every { info.attributes } returns attrs.map { Pair(it.first, it.second) }
            }
        }
        every { n.autofillId } returns if (withAutofillId) mockk<AutofillId>() else null
        every { n.webDomain } returns null
        every { n.idEntry } returns null
        every { n.idPackage } returns null
        every { n.visibility } returns visibility
        every { n.isFocused } returns false
        every { n.childCount } returns children.size
        children.forEachIndexed { i, child -> every { n.getChildAt(i) } returns child }
        return n
    }

    private fun chromeInput(vararg attrs: kotlin.Pair<String, String>, hints: Array<String>? = null) =
        node(className = null, inputType = 0, hints = hints, html = attrs.toList())

    private val desktopHiddenNames = listOf(
        "dynamicKey", "sessionKey", "show_pk", "wtoken", "svctype", "bvsd", "locale",
        "url", "eccpw", "template_url", "enctp", "next_step", "template_type", "smart_LEVEL",
    )

    private fun hiddenInputs(names: List<String>) =
        names.map { chromeInput("name" to it, "type" to "hidden", "id" to it) }

    private class WebScreen(
        val root: ViewNode,
        val id: ViewNode,
        val password: ViewNode,
        val unrelated: ViewNode,
        val excluded: List<ViewNode>,
    )

    private fun webScreen(mobile: Boolean): WebScreen {
        val id = if (mobile) {
            chromeInput(
                "name" to "id", "type" to "text", "id" to "id",
                "label" to "아이디 또는 전화번호", "computed-autofill-hints" to "USERNAME",
                hints = arrayOf("username"),
            )
        } else {
            chromeInput(
                "name" to "id", "type" to "text", "id" to "id",
                "label" to "아이디 또는 전화번호", "maxlength" to "41",
            )
        }
        val password = chromeInput(
            "name" to "pw", "type" to "password", "id" to "pw", "label" to "비밀번호",
            hints = if (mobile) arrayOf("current-password") else null,
        )
        val unrelated = chromeInput(
            "name" to "query", "type" to "text", "id" to "searchQuery", "label" to "검색어",
        )
        val formHidden = hiddenInputs(
            if (mobile) desktopHiddenNames + listOf("nvlong", "appsession", "appSchemeView") else desktopHiddenNames,
        )
        val outsideHidden = if (mobile) {
            hiddenInputs(listOf("locale", "appsession", "returnUrl", "svc", "lang", "theme", "mode", "ref", "from", "device", "build"))
        } else {
            emptyList()
        }
        val checkboxes = listOf(
            chromeInput("name" to "nvlong", "type" to "checkbox", "id" to "loginStay", "label" to "로그인 상태 유지"),
            chromeInput("name" to "ipcheck", "type" to "checkbox", "id" to "switchIP", "label" to "IP 보안"),
        )
        val buttons = listOf(
            chromeInput("type" to "button", "id" to "btn_delete"),
            chromeInput("type" to "button", "id" to "btn_hide"),
            chromeInput("type" to "submit", "id" to "loginBtn"),
            chromeInput("type" to "button", "id" to "otherLoginBtn"),
        ) + if (mobile) {
            listOf(chromeInput("type" to "button", "id" to "btn_app_open"), chromeInput("type" to "button", "id" to "btn_back"))
        } else {
            emptyList()
        }
        val children = formHidden + listOf(id, password) + checkboxes + buttons + outsideHidden + listOf(unrelated)
        val webView = node(className = "android.webkit.WebView", children = children)
        val root = node(className = "android.widget.FrameLayout", withAutofillId = true, children = listOf(webView))
        return WebScreen(root, id, password, unrelated, formHidden + outsideHidden + checkboxes + buttons)
    }

    private class AppScreen(val root: ViewNode, val id: ViewNode, val password: ViewNode)

    private fun appScreen(): AppScreen {
        val id = node(className = "android.widget.EditText", inputType = 0)
        val password = node(
            className = "android.widget.EditText",
            inputType = 129,
            hints = arrayOf("password"),
        )
        val button = node(className = "android.view.View")
        val group = node(className = "android.view.ViewGroup", children = listOf(id, password, button))
        val container = node(className = "android.widget.FrameLayout", children = listOf(group))
        val title = node(className = "android.widget.TextView", withAutofillId = true)
        val root = node(className = "android.widget.LinearLayout", children = listOf(title, container))
        return AppScreen(root, id, password)
    }

    private fun detect(root: ViewNode): kotlin.Pair<FieldCandidate?, FieldCandidate?> {
        val password = FieldDetector.findBestFieldCandidate(root, FieldScorer::calculatePasswordScore)
        val username = FieldDetector.findUsernameCandidate(root, password)
        return username to password
    }

    @Test
    fun `desktop-like web form picks one id and one password field`() {
        val screen = webScreen(mobile = false)
        val (username, password) = detect(screen.root)

        assertSame(screen.id.autofillId, username?.autofillId)
        assertSame(screen.password.autofillId, password?.autofillId)
        assertNotEquals(screen.unrelated.autofillId, username?.autofillId)
        assertTrue(username?.reason.orEmpty().contains("before-password").not())
    }

    @Test
    fun `mobile-like web form picks one id and one password field`() {
        val screen = webScreen(mobile = true)
        val (username, password) = detect(screen.root)

        assertSame(screen.id.autofillId, username?.autofillId)
        assertSame(screen.password.autofillId, password?.autofillId)
        assertNotEquals(screen.unrelated.autofillId, username?.autofillId)
    }

    @Test
    fun `hidden fields checkboxes and buttons are never candidates on web forms`() {
        for (mobile in listOf(false, true)) {
            val screen = webScreen(mobile)
            for (excluded in screen.excluded) {
                assertNull("username candidate on mobile=$mobile", FieldScorer.calculateUsernameScore(excluded))
                assertNull("password candidate on mobile=$mobile", FieldScorer.calculatePasswordScore(excluded))
            }
        }
    }

    @Test
    fun `eccpw hidden field is not a password candidate`() {
        val eccpw = chromeInput("name" to "eccpw", "type" to "hidden", "id" to "eccpw")

        assertNull(FieldScorer.calculatePasswordScore(eccpw))
    }

    @Test
    fun `app screen with unmarked id field picks the field before the password`() {
        val screen = appScreen()
        val (username, password) = detect(screen.root)

        assertSame(screen.password.autofillId, password?.autofillId)
        assertSame(screen.id.autofillId, username?.autofillId)
        assertEquals("before-password", username?.reason)
    }

    @Test
    fun `before-password rule does not look into another parent`() {
        val otherField = node(className = "android.widget.EditText", inputType = 0)
        val password = node(className = "android.widget.EditText", inputType = 129, hints = arrayOf("password"))
        val left = node(className = "android.view.ViewGroup", children = listOf(otherField))
        val right = node(className = "android.view.ViewGroup", children = listOf(password))
        val root = node(className = "android.widget.LinearLayout", children = listOf(left, right))

        val (username, passwordCandidate) = detect(root)

        assertSame(password.autofillId, passwordCandidate?.autofillId)
        assertNull(username)
    }

    @Test
    fun `before-password rule skips hidden and password siblings`() {
        val idField = node(className = "android.widget.EditText", inputType = 0)
        val goneField = node(className = "android.widget.EditText", inputType = 0, visibility = View.GONE)
        val visiblePassword = node(className = "android.widget.EditText", inputType = 145)
        val password = node(className = "android.widget.EditText", inputType = 129, hints = arrayOf("password"))
        val group = node(className = "android.view.ViewGroup", children = listOf(idField, goneField, visiblePassword, password))
        val root = node(className = "android.widget.FrameLayout", children = listOf(group))

        val (username, _) = detect(root)

        assertSame(idField.autofillId, username?.autofillId)
        assertEquals("before-password", username?.reason)
    }

    @Test
    fun `chat screen without password field gets no username from before-password`() {
        val chat = node(className = "android.widget.EditText", inputType = 0x20001, hint = "메시지 입력")
        val send = node(className = "android.widget.ImageButton")
        val root = node(className = "android.widget.FrameLayout", children = listOf(chat, send))

        val (username, password) = detect(root)

        assertNull(password)
        assertEquals(FieldDetector.findBestFieldCandidate(root, FieldScorer::calculateUsernameScore), username)
        assertTrue(username?.reason.orEmpty().contains("before-password").not())
    }

    @Test
    fun `search screen without password field gets no username from before-password`() {
        val search = node(className = "android.widget.EditText", inputType = 1, hint = "검색")
        val root = node(className = "android.widget.FrameLayout", children = listOf(search))

        val (username, password) = detect(root)

        assertNull(password)
        assertNull(username)
    }
}
