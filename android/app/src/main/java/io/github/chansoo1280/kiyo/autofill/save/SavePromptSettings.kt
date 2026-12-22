package io.github.chansoo1280.kiyo.autofill.save

import android.content.Context
import android.os.Build

class SavePromptSettings(context: Context) {

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun setAllowed(allowed: Boolean) {
        prefs.edit().putBoolean(KEY_ALLOWED, allowed).apply()
    }

    fun isActive(): Boolean = isSupported() && prefs.getBoolean(KEY_ALLOWED, false)

    companion object {
        private const val PREFS_NAME = "kiyo_autofill_save"
        private const val KEY_ALLOWED = "allowed"

        fun isSupported(sdk: Int = Build.VERSION.SDK_INT): Boolean = sdk >= Build.VERSION_CODES.P
    }
}
