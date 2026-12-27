package io.github.chansoo1280.kiyo.autofill.auth

import android.app.assist.AssistStructure
import android.content.Context
import android.service.autofill.FillResponse
import android.util.Log
import android.view.inputmethod.InlineSuggestionsRequest
import io.github.chansoo1280.kiyo.autofill.caller.AutofillCaller
import io.github.chansoo1280.kiyo.autofill.detection.FieldDetector
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.github.chansoo1280.kiyo.autofill.response.FillResponseBuilder

object AuthenticatedFillResponse {

    private const val TAG = "AutofillAuthActivity"

    suspend fun load(
        context: Context,
        structure: AssistStructure,
        inlineRequest: InlineSuggestionsRequest? = null,
        openRepository: suspend () -> AutofillRepository,
    ): FillResponse? {
        val caller = AutofillCaller.fromStructure(structure)
        if (caller == null) {
            Log.w(TAG, "No trusted caller package after authentication")
            return null
        }
        val fields = FieldDetector.findLoginFields(structure.getWindowNodeAt(0).rootViewNode)
        val usernameId = fields.username?.autofillId
        val passwordId = fields.password?.autofillId
        Log.d(TAG, "Authenticated field detection: username=${usernameId != null}, password=${passwordId != null}")

        val repository = openRepository()
        val accounts = try {
            repository.getAccountsByIds(
                repository.findMatchingAccountIdsByIndex(caller.webDomain, listOf(caller.packageName))
            )
        } finally {
            repository.close()
        }
        Log.d(TAG, "Authenticated lookup found ${accounts.size} accounts")
        if (accounts.isEmpty()) return null

        return FillResponseBuilder.createFillResponse(
            context,
            accounts,
            usernameId,
            passwordId,
            FillResponseBuilder.createSaveInfo(context, caller.packageName, usernameId, passwordId),
            inlineRequest,
        )
    }
}
