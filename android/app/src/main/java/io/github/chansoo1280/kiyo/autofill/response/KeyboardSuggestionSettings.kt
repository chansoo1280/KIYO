package io.github.chansoo1280.kiyo.autofill.response

import android.content.Context
import android.os.Build

class KeyboardSuggestionSettings(context: Context) {

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun setAllowed(allowed: Boolean) {
        prefs.edit().putBoolean(KEY_ALLOWED, allowed).apply()
    }

    fun isActive(): Boolean = isSupported() && prefs.getBoolean(KEY_ALLOWED, true)

    companion object {
        private const val PREFS_NAME = "kiyo_autofill_keyboard"
        private const val KEY_ALLOWED = "allowed"

        fun isSupported(sdk: Int = Build.VERSION.SDK_INT): Boolean = sdk >= Build.VERSION_CODES.R
    }
}
