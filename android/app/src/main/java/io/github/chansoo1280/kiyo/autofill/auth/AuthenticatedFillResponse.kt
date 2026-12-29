package io.github.chansoo1280.kiyo.autofill.auth

import android.app.assist.AssistStructure
import android.content.Context
import android.service.autofill.FillResponse
import android.view.inputmethod.InlineSuggestionsRequest
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.github.chansoo1280.kiyo.autofill.response.FillResponseBuilder

object AuthenticatedFillResponse {

    suspend fun load(
        context: Context,
        structure: AssistStructure,
        inlineRequest: InlineSuggestionsRequest? = null,
        openRepository: suspend () -> AutofillRepository,
    ): FillResponse? {
        val login = MatchedLogin.find(structure, openRepository) ?: return null
        return FillResponseBuilder.createFillResponse(
            context,
            login.accounts,
            login.usernameId,
            login.passwordId,
            FillResponseBuilder.createSaveInfo(context, login.callerPackage, login.usernameId, login.passwordId),
            inlineRequest,
        )
    }
}
