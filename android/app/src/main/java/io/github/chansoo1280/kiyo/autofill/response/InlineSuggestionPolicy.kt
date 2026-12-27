package io.github.chansoo1280.kiyo.autofill.response

import android.content.Context
import android.os.Build
import android.view.inputmethod.InlineSuggestionsRequest

// 참고: docs/specs/019-keyboard-suggestions/plan.md
object InlineSuggestionPolicy {

    fun presentationsFor(
        context: Context,
        request: InlineSuggestionsRequest?,
    ): InlinePresentationFactory? {
        if (request == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
        if (!KeyboardSuggestionSettings(context).isActive()) return null
        if (request.maxSuggestionCount < 1) return null
        val specs = request.inlinePresentationSpecs
        if (specs.isEmpty() || !specs.all { InlinePresentationFactory.supports(it) }) return null
        return InlinePresentationFactory(context, specs, request.maxSuggestionCount)
    }
}
