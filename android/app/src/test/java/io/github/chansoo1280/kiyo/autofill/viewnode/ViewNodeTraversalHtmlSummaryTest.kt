package io.github.chansoo1280.kiyo.autofill.viewnode

import android.app.assist.AssistStructure
import android.util.Pair
import android.view.ViewStructure
import io.mockk.every
import io.mockk.mockk
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class ViewNodeTraversalHtmlSummaryTest {

    @Test
    fun `node without htmlInfo logs html none`() {
        val node = mockk<AssistStructure.ViewNode>()
        every { node.htmlInfo } returns null

        assertEquals("html=none", ViewNodeTraversal.htmlSummary(node))
    }

    @Test
    fun `only listed attributes are logged`() {
        val htmlInfo = mockk<ViewStructure.HtmlInfo>()
        every { htmlInfo.tag } returns "input"
        every { htmlInfo.attributes } returns listOf(
            Pair("name", "id"),
            Pair("type", "text"),
            Pair("id", "id"),
            Pair("label", "아이디 또는 전화번호"),
            Pair("ua-autofill-hints", "USERNAME"),
            Pair("computed-autofill-hints", "USERNAME"),
            Pair("visibility", "visible"),
            Pair("value", "secret-typed-value"),
            Pair("maxlength", "41"),
        )
        val node = mockk<AssistStructure.ViewNode>()
        every { node.htmlInfo } returns htmlInfo

        val summary = ViewNodeTraversal.htmlSummary(node)

        assertEquals(
            "htmlTag=input html{name=id, type=text, id=id, label=아이디 또는 전화번호, ua=USERNAME, computed=USERNAME, visibility=visible}",
            summary,
        )
        assertTrue(!summary.contains("secret-typed-value"))
    }
}
