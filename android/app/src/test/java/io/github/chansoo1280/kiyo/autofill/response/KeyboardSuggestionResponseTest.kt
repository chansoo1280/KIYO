package io.github.chansoo1280.kiyo.autofill.response

import android.app.slice.SliceItem
import android.content.Context
import android.os.Bundle
import android.service.autofill.Dataset
import android.service.autofill.FillResponse
import android.service.autofill.InlinePresentation
import android.util.Size
import android.view.autofill.AutofillId
import android.view.inputmethod.InlineSuggestionsRequest
import android.widget.inline.InlinePresentationSpec
import androidx.autofill.inline.UiVersions
import androidx.autofill.inline.v1.InlineSuggestionUi
import androidx.test.core.app.ApplicationProvider
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.mockk.mockk
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [34])
class KeyboardSuggestionResponseTest {

    private val context: Context = ApplicationProvider.getApplicationContext()
    private val usernameId = mockk<AutofillId>(relaxed = true)
    private val passwordId = mockk<AutofillId>(relaxed = true)

    private val supportedStyle: Bundle = UiVersions.newStylesBuilder()
        .addStyle(InlineSuggestionUi.newStyleBuilder().build())
        .build()

    private fun request(max: Int = 3, style: Bundle = supportedStyle): InlineSuggestionsRequest {
        val spec = InlinePresentationSpec.Builder(Size(100, 50), Size(700, 100)).setStyle(style).build()
        return InlineSuggestionsRequest.Builder(listOf(spec)).setMaxSuggestionCount(max).build()
    }

    private fun accounts(count: Int) = (1L..count).map {
        AutofillRepository.AutofillAccount(id = it, title = "제목$it", username = "user$it", password = "marker-pw$it")
    }

    private fun datasets(response: FillResponse): List<*> =
        FillResponse::class.java.getMethod("getDatasets").invoke(response) as List<*>

    private fun fill(
        count: Int,
        request: InlineSuggestionsRequest?,
        extraDatasets: Int = 0,
    ): List<InlinePresentation?> {
        val response = FillResponseBuilder.createFillResponse(
            context, accounts(count), usernameId, passwordId, null, request,
        )
        val datasets = datasets(response)
        assertEquals(count + extraDatasets, datasets.size)
        return datasets.map { dataset ->
            assertNotNull(
                "the dropdown must stay available",
                Dataset::class.java.getMethod("getFieldPresentation", Int::class.java).invoke(dataset, 0),
            )
            val inline = (0..1).map {
                Dataset::class.java.getMethod("getFieldInlinePresentation", Int::class.java)
                    .invoke(dataset, it) as InlinePresentation?
            }
            assertEquals("both fields use the same chip", inline[0], inline[1])
            inline[0]
        }
    }

    private fun unlock(request: InlineSuggestionsRequest?): InlinePresentation? {
        val response = FillResponseBuilder.createAuthResponse(context, usernameId, passwordId, null, request)
        assertNotNull(FillResponse::class.java.getMethod("getPresentation").invoke(response))
        return FillResponse::class.java.getMethod("getInlinePresentation").invoke(response) as InlinePresentation?
    }

    private fun texts(presentation: InlinePresentation): List<String> =
        presentation.slice.items.filter { it.format == SliceItem.FORMAT_TEXT }.map { it.text.toString() }

    @Test
    fun `accounts that fit are offered above the keyboard with only the username visible`() {
        val chips = fill(3, request(max = 3))

        assertEquals(listOf("user1", "제목1, user1"), texts(chips[0]!!))
        assertEquals("the last spec is reused", chips[0]!!.inlinePresentationSpec, chips[2]!!.inlinePresentationSpec)
        assertFalse(chips.any { chip -> texts(chip!!).any { it.contains("marker-pw") } })
    }

    @Test
    fun `more accounts than the keyboard takes leave the last place for show all`() {
        val chips = fill(3, request(max = 2), extraDatasets = 1)

        assertEquals(listOf("user1", "제목1, user1"), texts(chips[0]!!))
        assertNull(chips[1])
        assertNull(chips[2])
        assertEquals(listOf("모두 보기", "KIYO 계정 모두 보기"), texts(chips[3]!!))
    }

    @Test
    fun `a keyboard that takes one suggestion only shows show all`() {
        val chips = fill(2, request(max = 1), extraDatasets = 1)

        assertEquals(listOf(null, null), chips.take(2))
        assertEquals("모두 보기", texts(chips[2]!!).first())
    }

    @Test
    fun `show all holds no value and needs the picker`() {
        val response = FillResponseBuilder.createFillResponse(
            context, accounts(3), usernameId, passwordId, null, request(max = 2),
        )
        val showAll = datasets(response).last()

        assertEquals(listOf(null, null), Dataset::class.java.getMethod("getFieldValues").invoke(showAll))
        assertNotNull(Dataset::class.java.getMethod("getAuthentication").invoke(showAll))
        assertNull(Dataset::class.java.getMethod("getId").invoke(showAll))
    }

    @Test
    fun `recent use only changes the order above the keyboard`() {
        val accounts = accounts(3).mapIndexed { i, a -> a.copy(accountKey = "$i:1", lastUsedAt = i.toLong() + 1) }
        fun ids(request: InlineSuggestionsRequest?) = datasets(
            FillResponseBuilder.createFillResponse(context, accounts, usernameId, passwordId, null, request)
        ).map { Dataset::class.java.getMethod("getId").invoke(it) }

        assertEquals(listOf("2:1", "1:1", "0:1"), ids(request(max = 3)))
        assertEquals(listOf("0:1", "1:1", "2:1"), ids(null))
    }

    @Test
    fun `the unlock item tells nothing about the accounts`() {
        assertEquals(listOf("잠금 해제", "KIYO 잠금 해제"), texts(unlock(request())!!))
    }

    @Test
    fun `without a request from the keyboard only the dropdown is offered`() {
        assertNull(fill(1, null).single())
        assertNull(unlock(null))
    }

    @Test
    fun `a keyboard with an unknown chip version uses the dropdown`() {
        assertNull(fill(1, request(style = Bundle())).single())
        assertNull(unlock(request(style = Bundle())))
    }

    @Test
    fun `turning the switch off uses the dropdown`() {
        KeyboardSuggestionSettings(context).setAllowed(false)

        assertNull(fill(1, request()).single())
        assertNull(unlock(request()))

        KeyboardSuggestionSettings(context).setAllowed(true)
        assertNotNull(fill(1, request()).single())
    }

    @Test
    fun `android 10 is not supported`() {
        assertFalse(KeyboardSuggestionSettings.isSupported(29))
        assertTrue(KeyboardSuggestionSettings.isSupported(30))
    }
}
