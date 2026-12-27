package io.github.chansoo1280.kiyo.autofill.usage

import android.os.Build
import android.os.Bundle
import android.service.autofill.FillEventHistory
import android.util.Log
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository

// 참고: docs/specs/019-keyboard-suggestions/plan.md
object SuggestionUsageRecorder {

    data class Selection(val accountKey: String, val offeredAt: Long)

    private const val TAG = "SuggestionUsageRecorder"
    private const val KEY_OFFERED_AT = "offered_at"

    fun clientState(offeredAt: Long = System.currentTimeMillis()): Bundle =
        Bundle().apply { putLong(KEY_OFFERED_AT, offeredAt) }

    fun selections(history: FillEventHistory?): List<Selection> {
        if (history == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return emptyList()
        return history.events.orEmpty()
            .filter { it.type == FillEventHistory.Event.TYPE_DATASET_SELECTED }
            .mapNotNull { event ->
                val accountKey = event.datasetId ?: return@mapNotNull null
                val offeredAt = event.clientState?.getLong(KEY_OFFERED_AT) ?: 0L
                if (offeredAt > 0L) Selection(accountKey, offeredAt) else null
            }
    }

    suspend fun record(selections: List<Selection>, openRepository: suspend () -> AutofillRepository) {
        if (selections.isEmpty()) return
        try {
            val repository = openRepository()
            try {
                selections.forEach { repository.markUsed(it.accountKey, it.offeredAt) }
            } finally {
                repository.close()
            }
            Log.d(TAG, "Recorded ${selections.size} selections")
        } catch (e: Exception) {
            Log.w(TAG, "Failed to record selections: ${e.javaClass.simpleName}")
        }
    }
}
