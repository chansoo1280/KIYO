package io.github.chansoo1280.kiyo.autofill.response

import android.content.Context
import android.os.Build
import android.service.autofill.Dataset
import android.service.autofill.InlinePresentation
import android.util.Log
import android.view.autofill.AutofillId
import android.view.autofill.AutofillValue
import android.widget.RemoteViews
import io.github.chansoo1280.kiyo.R
import io.github.chansoo1280.kiyo.autofill.icon.IconResourceMapper
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository

class DatasetFactory(private val context: Context) {

    private val TAG = "DatasetFactory"

    fun createDataset(
        account: AutofillRepository.AutofillAccount,
        usernameId: AutofillId?,
        passwordId: AutofillId?,
        inlinePresentation: InlinePresentation? = null,
    ): Dataset? {
        val siteName = account.title ?: account.appName ?: account.packageNames.firstOrNull() ?: "Unknown Site"
        val domain = account.domain ?: account.packageNames.firstOrNull() ?: ""

        val presentation = RemoteViews(context.packageName, R.layout.autofill_dataset_item)
        presentation.setTextViewText(R.id.tv_site_name, siteName)
        presentation.setTextViewText(R.id.tv_domain, domain)
        presentation.setTextViewText(R.id.tv_username, account.username)

        val iconResId = IconResourceMapper.getSiteIconResource(account)
        presentation.setImageViewResource(R.id.iv_site_icon, iconResId)

        val datasetBuilder = Dataset.Builder(presentation)
        var hasValue = false
        usernameId?.let { id ->
            datasetBuilder.setFieldValue(id, account.username, presentation, inlinePresentation)
            Log.d(TAG, "Set username value for id=$id")
            hasValue = true
        }
        passwordId?.let { id ->
            datasetBuilder.setFieldValue(id, account.password, presentation, inlinePresentation)
            Log.d(TAG, "Set password value for id=$id")
            hasValue = true
        }

        if (hasValue) {
            return datasetBuilder.build()
        } else {
            Log.d(TAG, "Skipping dataset: no field IDs available")
            return null
        }
    }

    private fun Dataset.Builder.setFieldValue(
        id: AutofillId,
        text: String,
        presentation: RemoteViews,
        inlinePresentation: InlinePresentation?,
    ) {
        if (inlinePresentation != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            setValue(id, AutofillValue.forText(text), presentation, inlinePresentation)
        } else {
            setValue(id, AutofillValue.forText(text))
        }
    }
}
