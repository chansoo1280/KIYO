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

    private fun event(type: Int, id: String?, state: Bundle?): FillEventHistory.Event {
        val constructor = FillEventHistory.Event::class.java.declaredConstructors.maxBy { it.parameterCount }
        val rest = constructor.parameterTypes.drop(3).map { if (it == Int::class.javaPrimitiveType) 0 else null }
        constructor.isAccessible = true
        return constructor.newInstance(type, id, state, *rest.toTypedArray()) as FillEventHistory.Event
    }

    private fun history(vararg items: FillEventHistory.Event): FillEventHistory {
        val history = FillEventHistory::class.java
            .getDeclaredConstructor(Int::class.javaPrimitiveType, Bundle::class.java)
            .apply { isAccessible = true }
            .newInstance(1, null)
        val addEvent = FillEventHistory::class.java.getDeclaredMethod("addEvent", FillEventHistory.Event::class.java)
        items.forEach { addEvent.invoke(history, it) }
        return history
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
