package io.github.chansoo1280.kiyo.autofill.save

import android.app.assist.AssistStructure
import android.app.assist.AssistStructure.ViewNode
import android.content.ComponentName
import android.view.View
import android.view.autofill.AutofillId
import android.view.autofill.AutofillValue
import io.github.chansoo1280.kiyo.autofill.caller.AutofillCaller
import io.github.chansoo1280.kiyo.autofill.save.SaveRequestReader.Screen
import io.mockk.every
import io.mockk.mockk
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [34])
class SaveRequestReaderTest {

    private val shop = AutofillCaller.Caller("com.shop", null)
    private val chrome = AutofillCaller.Caller("com.android.chrome", "accounts.example.com")

    @Test
    fun `an app login keeps the package and the app name`() {
        val save = SaveRequestReader.combine(listOf(Screen(shop, "me", "secret"))) { "Shop" }!!

        assertEquals("me", save.username)
        assertEquals("secret", save.password)
        assertEquals("com.shop", save.packageName)
        assertEquals("Shop", save.appName)
        assertNull(save.webDomain)
    }

    @Test
    fun `a browser login keeps only the site`() {
        val save = SaveRequestReader.combine(listOf(Screen(chrome, "me", "secret"))) { "Chrome" }!!

        assertEquals("accounts.example.com", save.webDomain)
        assertNull(save.packageName)
        assertNull(save.appName)
    }

    @Test
    fun `the id typed on an earlier screen of the same site is used`() {
        val save = SaveRequestReader.combine(
            listOf(Screen(chrome, "me", null), Screen(chrome, null, "secret")),
        ) { null }!!

        assertEquals("me", save.username)
    }

    @Test
    fun `an id from another site is not used`() {
        val other = AutofillCaller.Caller("com.android.chrome", "other.example.org")
        val save = SaveRequestReader.combine(
            listOf(Screen(other, "someone", null), Screen(chrome, null, "secret")),
        ) { null }!!

        assertNull(save.username)
        assertEquals("secret", save.password)
    }

    @Test
    fun `nothing is saved without a password`() {
        assertNull(SaveRequestReader.combine(listOf(Screen(shop, "me", null))) { null })
        assertNull(SaveRequestReader.combine(emptyList()) { null })
    }

    @Test
    fun `values are read from the detected fields`() {
        val save = SaveRequestReader.read(listOf(loginStructure("com.shop"))) { null }!!

        assertEquals("me@example.com", save.username)
        assertEquals("typed-secret", save.password)
        assertEquals("com.shop", save.packageName)
    }

    @Test
    fun `kiyo itself is never saved`() {
        assertNull(SaveRequestReader.read(listOf(loginStructure("io.github.chansoo1280.kiyo"))) { null })
    }

    @Test
    fun `only the trusted browser carries the reported Naver web domain into a save request`() {
        val browser = SaveRequestReader.read(listOf(loginStructure("com.android.chrome", "nid.naver.com"))) { null }!!
        assertEquals("nid.naver.com", browser.webDomain)
        assertNull(browser.packageName)
        val app = SaveRequestReader.read(listOf(loginStructure("com.nhn.android.search", "nid.naver.com"))) { "NAVER fixture" }!!
        assertNull(app.webDomain)
        assertEquals("com.nhn.android.search", app.packageName)
    }

    private fun loginStructure(packageName: String, reportedDomain: String? = null): AssistStructure {
        val username = field(View.AUTOFILL_HINT_USERNAME, 0x21, "me@example.com")
        val password = field(View.AUTOFILL_HINT_PASSWORD, 0x81, "typed-secret")
        val root = mockk<ViewNode>(relaxed = true)
        stubCommon(root, listOf(username, password))
        every { root.webDomain } returns reportedDomain
        every { root.className } returns "android.widget.LinearLayout"
        every { root.autofillId } returns null
        every { root.autofillHints } returns null
        every { root.inputType } returns 0
        every { root.autofillValue } returns null
        every { root.text } returns null
        val structure = mockk<AssistStructure>()
        every { structure.windowNodeCount } returns 1
        every { structure.getWindowNodeAt(0).rootViewNode } returns root
        every { structure.activityComponent } returns ComponentName(packageName, "$packageName.Login")
        return structure
    }

    private fun field(hint: String, type: Int, typed: String): ViewNode {
        val node = mockk<ViewNode>(relaxed = true)
        stubCommon(node, emptyList())
        every { node.className } returns "android.widget.EditText"
        every { node.autofillId } returns mockk<AutofillId>()
        every { node.autofillHints } returns arrayOf(hint)
        every { node.inputType } returns type
        every { node.autofillValue } returns AutofillValue.forText(typed)
        every { node.text } returns ""
        return node
    }

    private fun stubCommon(node: ViewNode, children: List<ViewNode>) {
        every { node.hint } returns null
        every { node.htmlInfo } returns null
        every { node.webDomain } returns null
        every { node.idEntry } returns null
        every { node.idPackage } returns null
        every { node.visibility } returns View.VISIBLE
        every { node.isFocused } returns false
        every { node.childCount } returns children.size
        children.forEachIndexed { i, child -> every { node.getChildAt(i) } returns child }
    }
}
