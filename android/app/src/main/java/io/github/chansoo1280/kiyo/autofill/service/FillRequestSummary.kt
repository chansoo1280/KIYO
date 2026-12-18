package io.github.chansoo1280.kiyo.autofill.service

import android.view.autofill.AutofillId
import io.github.chansoo1280.kiyo.autofill.detection.FieldCandidate

object FillRequestSummary {

    fun format(
        focusedId: AutofillId?,
        username: FieldCandidate?,
        password: FieldCandidate?,
        caller: String,
        response: String
    ): String =
        "fillRequest focused=${focusedId ?: "none"} username=${describe(username)} " +
            "password=${describe(password)} caller=$caller response=$response"

    private fun describe(candidate: FieldCandidate?): String =
        candidate?.let { "${it.autofillId}(${it.score}, ${it.reason})" } ?: "none"
}
