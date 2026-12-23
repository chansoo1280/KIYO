package io.github.chansoo1280.kiyo.capacitor

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.util.Log

// 참고: docs/specs/014-chrome-autofill-settings/plan.md
class ChromeAutofillSettings(private val context: Context) {

    fun readStatus(): String {
        if (!isChromeAvailable()) return NOT_INSTALLED
        return try {
            val cursor = context.contentResolver.query(STATE_URI, arrayOf(STATE_COLUMN), null, null, null)
                ?: return UNSUPPORTED
            cursor.use {
                val column = it.getColumnIndex(STATE_COLUMN)
                if (column < 0 || !it.moveToFirst()) return UNKNOWN
                if (it.getInt(column) == 0) OFF else ON
            }
        } catch (e: Exception) {
            Log.w(TAG, "Could not read Chrome autofill state", e)
            UNKNOWN
        }
    }

    fun settingsIntent(): Intent = Intent(Intent.ACTION_APPLICATION_PREFERENCES).apply {
        addCategory(Intent.CATEGORY_DEFAULT)
        addCategory(Intent.CATEGORY_APP_BROWSER)
        addCategory(Intent.CATEGORY_PREFERENCE)
        setPackage(CHROME_PACKAGE)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }

    private fun isChromeAvailable(): Boolean = try {
        context.packageManager.getApplicationInfo(CHROME_PACKAGE, 0).enabled
    } catch (e: PackageManager.NameNotFoundException) {
        false
    }

    companion object {
        private const val TAG = "ChromeAutofillSettings"
        private const val CHROME_PACKAGE = "com.android.chrome"
        private const val STATE_COLUMN = "autofill_third_party_state"
        private val STATE_URI: Uri = Uri.parse(
            "content://$CHROME_PACKAGE.AutofillThirdPartyModeContentProvider/autofill_third_party_mode"
        )

        const val NOT_INSTALLED = "notInstalled"
        const val UNSUPPORTED = "unsupported"
        const val ON = "on"
        const val OFF = "off"
        const val UNKNOWN = "unknown"
    }
}
