package io.github.chansoo1280.kiyo.autofill.response

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.autofill.Dataset
import android.service.autofill.FillResponse
import android.service.autofill.SaveInfo
import android.util.Log
import android.view.autofill.AutofillId
import android.view.inputmethod.InlineSuggestionsRequest
import android.widget.RemoteViews
import io.github.chansoo1280.kiyo.R
import io.github.chansoo1280.kiyo.autofill.auth.AutofillAuthActivity
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.github.chansoo1280.kiyo.autofill.save.SavePromptSettings
import io.github.chansoo1280.kiyo.autofill.save.SystemScreens
import io.github.chansoo1280.kiyo.autofill.usage.SuggestionUsageRecorder

object FillResponseBuilder {

    private const val TAG = "FillResponseBuilder"

    fun createAuthResponse(
            context: Context,
            usernameId: AutofillId? = null,
            passwordId: AutofillId? = null,
            saveInfo: SaveInfo? = null,
            inlineRequest: InlineSuggestionsRequest? = null,
        ): FillResponse {

            val autofillIds = authenticationIds(usernameId, passwordId)

            require(autofillIds.isNotEmpty()) { "createAuthResponse requires at least one AutofillId" }

            val authIntent = Intent(
                context,
                AutofillAuthActivity::class.java
            )

            val pendingIntent = PendingIntent.getActivity(
                context,
                1001,
                authIntent,
                // 결정: docs/decisions/0004-android-platform-workarounds.md
                PendingIntent.FLAG_CANCEL_CURRENT or PendingIntent.FLAG_MUTABLE
            )

            val presentation = RemoteViews(
                context.packageName,
                R.layout.autofill_auth_item
            ).apply {
                setTextViewText(
                    R.id.tv_message,
                    "🔒 잠금 해제하여 자동완성을 사용하십시오."
                )
            }

            val inline = InlineSuggestionPolicy.presentationsFor(context, inlineRequest)

            Log.d(
                TAG,
                "createAuthResponse: " +
                    "usernameId=${usernameId != null}, " +
                    "passwordId=${passwordId != null}, " +
                    "autofillIds=${autofillIds.size}, " +
                    "inline=${inline != null}"
            )

            return FillResponse.Builder()
                .apply {
                    val ids = autofillIds.toTypedArray()
                    if (inline != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        setAuthentication(ids, pendingIntent.intentSender, presentation, inline.forUnlock())
                    } else {
                        setAuthentication(ids, pendingIntent.intentSender, presentation)
                    }
                }
                .apply { saveInfo?.let { setSaveInfo(it) } }
                .build()
        }

    internal fun authenticationIds(usernameId: AutofillId?, passwordId: AutofillId?): List<AutofillId> =
        listOfNotNull(usernameId, passwordId)

    // 결정: docs/decisions/0004-android-platform-workarounds.md
    fun createSaveInfo(
        context: Context,
        callerPackage: String,
        usernameId: AutofillId?,
        passwordId: AutofillId?,
    ): SaveInfo? {
        if (passwordId == null || !SavePromptSettings(context).isActive()) return null
        if (SystemScreens.isSystem(context, callerPackage)) return null
        val builder = SaveInfo.Builder(
            SaveInfo.SAVE_DATA_TYPE_USERNAME or SaveInfo.SAVE_DATA_TYPE_PASSWORD,
            arrayOf(passwordId)
        ).setFlags(SaveInfo.FLAG_SAVE_ON_ALL_VIEWS_INVISIBLE)
        usernameId?.takeIf { it != passwordId }?.let { builder.setOptionalIds(arrayOf(it)) }
        return builder.build()
    }

    fun createSaveOnlyResponse(saveInfo: SaveInfo?): FillResponse? =
        saveInfo?.let { FillResponse.Builder().setSaveInfo(it).build() }

    fun createFillResponse(
        context: Context,
        accounts: List<AutofillRepository.AutofillAccount>,
        usernameId: AutofillId?,
        passwordId: AutofillId?,
        saveInfo: SaveInfo? = null,
        inlineRequest: InlineSuggestionsRequest? = null,
    ): FillResponse {
        val responseBuilder = FillResponse.Builder()
        val datasets = mutableListOf<Dataset>()

        Log.d(TAG, "createFillResponse: usernameId=${usernameId != null}, passwordId=${passwordId != null}, accounts=${accounts.size}")

        val datasetFactory = DatasetFactory(context)
        val inline = InlineSuggestionPolicy.presentationsFor(context, inlineRequest)
        val slots = if (inline != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            SuggestionOrder.accountSlots(accounts.size, inline.maxSuggestions)
        } else {
            0
        }
        val ordered = if (inline != null) SuggestionOrder.byRecentUse(accounts) else accounts
        ordered.forEachIndexed { index, account ->
            val inlinePresentation = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && index < slots) {
                inline?.forAccount(account, index)
            } else {
                null
            }
            val dataset = datasetFactory.createDataset(account, usernameId, passwordId, inlinePresentation)
            if (dataset != null) {
                datasets.add(dataset)
                responseBuilder.addDataset(dataset)
            }
        }
        if (inline != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && slots < datasets.size) {
            responseBuilder.addDataset(
                datasetFactory.createShowAllDataset(usernameId, passwordId, inline.forShowAll(slots))
            )
        }
        responseBuilder.setClientState(SuggestionUsageRecorder.clientState())

        saveInfo?.let { responseBuilder.setSaveInfo(it) }
        val response = responseBuilder.build()
        Log.d(TAG, "FillResponse built with ${datasets.size} datasets (accounts: ${accounts.size}, usernameId: ${usernameId != null}, passwordId: ${passwordId != null}, inline: ${inline != null}, inlineAccounts: $slots)")
        return response
    }
}