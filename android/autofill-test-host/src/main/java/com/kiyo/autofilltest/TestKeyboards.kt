package com.kiyo.autofilltest

import android.graphics.Color
import android.inputmethodservice.InputMethodService
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.util.Size
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.InlineSuggestionsRequest
import android.view.inputmethod.InlineSuggestionsResponse
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.inline.InlinePresentationSpec
import androidx.annotation.RequiresApi
import androidx.autofill.inline.UiVersions
import androidx.autofill.inline.v1.InlineSuggestionUi

open class PlainKeyboard : InputMethodService() {

    protected val strip: LinearLayout by lazy {
        LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
    }

    private val keyboard: View by lazy {
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.LTGRAY)
            addView(strip, ViewGroup.LayoutParams.MATCH_PARENT, dp(STRIP_HEIGHT_DP))
            addView(
                TextView(context).apply {
                    text = KEYBOARD_TEXT
                    gravity = Gravity.CENTER
                },
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(KEYS_HEIGHT_DP),
            )
        }
    }

    override fun onCreateInputView(): View {
        (keyboard.parent as? ViewGroup)?.removeView(keyboard)
        return keyboard
    }

    override fun onEvaluateInputViewShown(): Boolean {
        super.onEvaluateInputViewShown()
        return true
    }

    override fun onEvaluateFullscreenMode(): Boolean = false

    protected fun dp(value: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    companion object {
        const val KEYBOARD_TEXT = "KIYO test keyboard"
        const val STRIP_HEIGHT_DP = 48
        private const val KEYS_HEIGHT_DP = 160
    }
}

@RequiresApi(Build.VERSION_CODES.R)
open class InlineSuggestionKeyboard : PlainKeyboard() {

    protected open val maxSuggestions = 2
    protected open val slotWidthDp = 180

    override fun onCreateInlineSuggestionsRequest(uiExtras: Bundle): InlineSuggestionsRequest {
        val style = UiVersions.newStylesBuilder()
            .addStyle(InlineSuggestionUi.newStyleBuilder().build())
            .build()
        val spec = InlinePresentationSpec.Builder(
            Size(dp(48), dp(STRIP_HEIGHT_DP)),
            Size(dp(200), dp(STRIP_HEIGHT_DP)),
        ).setStyle(style).build()
        return InlineSuggestionsRequest.Builder(listOf(spec))
            .setMaxSuggestionCount(maxSuggestions)
            .build()
    }

    override fun onInlineSuggestionsResponse(response: InlineSuggestionsResponse): Boolean {
        Log.i(TAG, "inline suggestions: ${response.inlineSuggestions.size}")
        strip.removeAllViews()
        response.inlineSuggestions.forEachIndexed { index, suggestion ->
            val slot = FrameLayout(this)
            strip.addView(slot, ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.MATCH_PARENT)
            suggestion.inflate(this, Size(dp(slotWidthDp), dp(STRIP_HEIGHT_DP)), mainExecutor) { view ->
                if (view == null) return@inflate
                slot.addView(view)
                slot.contentDescription = "$SLOT_DESCRIPTION$index"
            }
        }
        return true
    }

    companion object {
        const val SLOT_DESCRIPTION = "inline-suggestion-"
        private const val TAG = "InlineTestKeyboard"
    }
}

@RequiresApi(Build.VERSION_CODES.R)
class WideInlineSuggestionKeyboard : InlineSuggestionKeyboard() {
    override val maxSuggestions = 3
    override val slotWidthDp = 120
}
