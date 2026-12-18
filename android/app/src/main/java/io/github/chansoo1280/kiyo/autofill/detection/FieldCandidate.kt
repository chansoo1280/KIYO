package io.github.chansoo1280.kiyo.autofill.detection

import android.view.autofill.AutofillId

data class FieldCandidate(
    val autofillId: AutofillId,
    val score: Int,
    val className: String,
    val autofillHints: String,
    val hint: String,
    val inputType: String,
    val htmlInputType: String?,
    val htmlAutocomplete: String?,
    val htmlName: String?,
    val webDomain: String,
    val reason: String,
    val hasUsernameSignal: Boolean = false
)