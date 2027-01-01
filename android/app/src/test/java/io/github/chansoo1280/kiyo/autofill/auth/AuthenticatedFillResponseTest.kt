package io.github.chansoo1280.kiyo.autofill.auth

import android.app.assist.AssistStructure
import android.app.assist.AssistStructure.ViewNode
import android.content.ComponentName
import android.content.Context
import android.service.autofill.FillResponse
import android.view.View
import android.view.autofill.AutofillId
import android.view.inputmethod.InlineSuggestionsRequest
import io.github.chansoo1280.kiyo.autofill.detection.FieldDetector
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.github.chansoo1280.kiyo.autofill.response.FillResponseBuilder
import io.mockk.every
import io.mockk.mockk
import io.mockk.mockkObject
import io.mockk.unmockkAll
import io.mockk.verify
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [34])
class AuthenticatedFillResponseTest {

    private val context = mockk<Context>(relaxed = true)
    private val repository = mockk<AutofillRepository>(relaxed = true)
    private val response = mockk<FillResponse>()
    private val inlineRequest = mockk<InlineSuggestionsRequest>()
    private val usernameField = node(className = "android.widget.EditText")
    private val passwordField = node(
        className = "android.widget.EditText",
        inputType = 129,
        hints = arrayOf("password"),
    )
    private val root = node(
        className = "android.view.ViewGroup",
        children = listOf(usernameField, passwordField),
    )
    private val account = AutofillRepository.AutofillAccount(id = 1L, username = "user", password = "pw")

    @Before
    fun setUp() {
        mockkObject(FillResponseBuilder)
        every { FillResponseBuilder.createSaveInfo(any(), any(), any(), any()) } returns null
        every { FillResponseBuilder.createFillResponse(any(), any(), any(), any(), any(), any()) } returns response
        every { repository.findMatchingAccountIdsByIndex(any(), any()) } returns listOf(1L)
        every { repository.getAccountsByIds(listOf(1L)) } returns listOf(account)
    }

    @After
    fun tearDown() {
        unmockkAll()
    }

    private fun node(
        className: String,
        inputType: Int = 0,
        hints: Array<String>? = null,
        children: List<ViewNode> = emptyList(),
    ): ViewNode {
        val n = mockk<ViewNode>(relaxed = true)
        val id = mockk<AutofillId>()
        every { n.className } returns className
        every { n.inputType } returns inputType
        every { n.autofillHints } returns hints
        every { n.hint } returns null
        every { n.htmlInfo } returns null
        every { n.autofillId } returns id
        every { n.webDomain } returns null
        every { n.idEntry } returns null
        every { n.idPackage } returns null
        every { n.visibility } returns View.VISIBLE
        every { n.isFocused } returns false
        every { n.childCount } returns children.size
        children.forEachIndexed { i, child -> every { n.getChildAt(i) } returns child }
        return n
    }

    private fun load(packageName: String = "com.example.shop"): FillResponse? {
        val structure = mockk<AssistStructure>(relaxed = true)
        every { structure.activityComponent } returns ComponentName(packageName, "Login")
        every { structure.getWindowNodeAt(0).rootViewNode } returns root
        return runBlocking { AuthenticatedFillResponse.load(context, structure, inlineRequest) { repository } }
    }

    @Test
    fun `both fields found before unlocking are filled after unlocking`() {
        val usernameId = usernameField.autofillId
        val passwordId = passwordField.autofillId
        val before = FieldDetector.findLoginFields(root)
        assertSame(usernameId, before.username?.autofillId)
        assertSame(passwordId, before.password?.autofillId)

        assertSame(response, load())

        verify(exactly = 1) {
            FillResponseBuilder.createFillResponse(context, listOf(account), usernameId, passwordId, null, inlineRequest)
        }
    }

    @Test
    fun `the repository is closed after a response`() {
        load()

        verify(exactly = 1) { repository.close() }
    }

    @Test
    fun `the repository is closed when no account matches`() {
        every { repository.findMatchingAccountIdsByIndex(any(), any()) } returns emptyList()
        every { repository.getAccountsByIds(emptyList()) } returns emptyList()

        assertNull(load())

        verify(exactly = 1) { repository.close() }
    }

    @Test
    fun `the repository is closed when the lookup fails`() {
        every { repository.findMatchingAccountIdsByIndex(any(), any()) } throws IllegalStateException("lookup failed")

        assertThrows(IllegalStateException::class.java) { load() }

        verify(exactly = 1) { repository.close() }
    }

    @Test
    fun `an untrusted caller never opens the repository`() {
        assertNull(load(packageName = "android"))

        verify(exactly = 0) { repository.findMatchingAccountIdsByIndex(any(), any()) }
    }
}
