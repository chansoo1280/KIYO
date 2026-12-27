package io.github.chansoo1280.kiyo.autofill.response

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.BlendMode
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.service.autofill.InlinePresentation
import android.widget.inline.InlinePresentationSpec
import androidx.annotation.RequiresApi
import androidx.autofill.inline.UiVersions
import androidx.autofill.inline.v1.InlineSuggestionUi
import io.github.chansoo1280.kiyo.MainActivity
import io.github.chansoo1280.kiyo.R
import io.github.chansoo1280.kiyo.autofill.icon.IconResourceMapper
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository

@RequiresApi(Build.VERSION_CODES.R)
class InlinePresentationFactory(
    private val context: Context,
    private val specs: List<InlinePresentationSpec>,
    val maxSuggestions: Int,
) {

    fun forAccount(account: AutofillRepository.AutofillAccount, index: Int): InlinePresentation = create(
        index,
        Icon.createWithResource(context, IconResourceMapper.getSiteIconResource(account)),
        account.username,
        listOfNotNull(account.title?.takeIf(String::isNotBlank), account.username).joinToString(", "),
    )

    fun forUnlock(): InlinePresentation = create(
        0,
        Icon.createWithResource(context, R.drawable.ic_autofill_lock),
        UNLOCK_TITLE,
        UNLOCK_DESCRIPTION,
    )

    fun forShowAll(index: Int): InlinePresentation = create(
        index,
        Icon.createWithResource(context, R.mipmap.ic_launcher),
        SHOW_ALL_TITLE,
        SHOW_ALL_DESCRIPTION,
    )

    @SuppressLint("RestrictedApi")
    private fun create(index: Int, icon: Icon, title: String, description: String): InlinePresentation {
        val content = InlineSuggestionUi.newContentBuilder(settingsIntent())
            .setStartIcon(icon.setTintBlendMode(BlendMode.DST))
            .setTitle(title)
            .setContentDescription(description)
            .build()
        return InlinePresentation(content.slice, specs[index.coerceAtMost(specs.lastIndex)], false)
    }

    private fun settingsIntent(): PendingIntent = PendingIntent.getActivity(
        context,
        SETTINGS_REQUEST_CODE,
        Intent(Intent.ACTION_VIEW, Uri.parse(SETTINGS_LINK), context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    companion object {
        const val UNLOCK_TITLE = "잠금 해제"
        const val UNLOCK_DESCRIPTION = "KIYO 잠금 해제"
        const val SHOW_ALL_TITLE = "모두 보기"
        const val SHOW_ALL_DESCRIPTION = "KIYO 계정 모두 보기"
        const val SETTINGS_LINK = "kiyo://settings/autofill"
        private const val SETTINGS_REQUEST_CODE = 1002

        fun supports(spec: InlinePresentationSpec): Boolean =
            UiVersions.getVersions(spec.style).contains(UiVersions.INLINE_UI_VERSION_1)
    }
}
