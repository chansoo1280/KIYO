package io.github.chansoo1280.kiyo.autofill.usage

import android.os.Bundle
import android.service.autofill.FillEventHistory
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.github.chansoo1280.kiyo.autofill.usage.SuggestionUsageRecorder.Selection
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [34])
class SuggestionUsageRecorderTest {

    private fun event(type: Int, id: String?, state: Bundle?) = mockk<FillEventHistory.Event> {
        every { getType() } returns type
        every { datasetId } returns id
        every { clientState } returns state
    }

    private fun history(vararg items: FillEventHistory.Event) = mockk<FillEventHistory> {
        every { events } returns items.toList()
    }

    @Test
    fun `only picked accounts with an offered time count`() {
        val state = SuggestionUsageRecorder.clientState(offeredAt = 7)

        assertEquals(
            listOf(Selection("1:2", 7)),
            SuggestionUsageRecorder.selections(
                history(
                    event(FillEventHistory.Event.TYPE_DATASETS_SHOWN, null, state),
                    event(FillEventHistory.Event.TYPE_DATASET_AUTHENTICATION_SELECTED, null, state),
                    event(FillEventHistory.Event.TYPE_DATASET_SELECTED, "1:2", state),
                    event(FillEventHistory.Event.TYPE_DATASET_SELECTED, null, state),
                    event(FillEventHistory.Event.TYPE_DATASET_SELECTED, "3:4", null),
                )
            ),
        )
        assertEquals(emptyList<Selection>(), SuggestionUsageRecorder.selections(null))
    }

    @Test
    fun `nothing is opened when nothing was picked`() {
        runBlocking { SuggestionUsageRecorder.record(emptyList()) { fail("must not open"); mockk() } }
    }

    @Test
    fun `a failed write is not passed on and the repository is closed`() {
        val repository = mockk<AutofillRepository>(relaxed = true)
        every { repository.markUsed(any(), any()) } throws IllegalStateException("locked")

        runBlocking { SuggestionUsageRecorder.record(listOf(Selection("1:2", 7))) { repository } }

        verify(exactly = 1) { repository.close() }
    }
}
