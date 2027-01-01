package io.github.chansoo1280.kiyo.capacitor

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.provider.Settings
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import io.github.chansoo1280.kiyo.BuildConfig
import java.util.UUID

@CapacitorPlugin(name = "KiyoClipboard")
// 결정: docs/decisions/0004-android-platform-workarounds.md
class KiyoClipboardPlugin : Plugin() {

    companion object {
        private const val LABEL_PREFIX = "kiyo:"
        private const val EXTRA_IS_SENSITIVE_COMPAT = "android.content.extra.IS_SENSITIVE"
        private const val MAX_CLEAR_AFTER_SECONDS = 600

        @Volatile
        @JvmStatic
        var debugClearAfterSecondsOverride: Int? = null

        private val SAMSUNG_KEYBOARD_PACKAGES =
            setOf("com.samsung.android.honeyboard", "com.sec.android.inputmethod")

        internal fun isSamsungKeyboard(inputMethodId: String?): Boolean =
            inputMethodId?.substringBefore('/') in SAMSUNG_KEYBOARD_PACKAGES
    }

    private fun currentKeyboardId(): String? =
        Settings.Secure.getString(context.contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD)

    private val handler = Handler(Looper.getMainLooper())
    private var pendingClear: Runnable? = null
    private var currentLabel: String? = null

    private fun clipboard(): ClipboardManager =
        context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager

    @PluginMethod
    fun copy(call: PluginCall) {
        val text = call.getString("text") ?: return call.reject("text is required")
        val sensitive = call.getBoolean("sensitive", true) ?: true
        val requested = call.getInt("clearAfterSeconds", 0) ?: 0
        val override = if (BuildConfig.DEBUG) debugClearAfterSecondsOverride else null
        val clearAfterSeconds = (if (requested > 0 && override != null) override else requested)
            .coerceIn(0, MAX_CLEAR_AFTER_SECONDS)

        val label = LABEL_PREFIX + UUID.randomUUID().toString()
        val clip = ClipData.newPlainText(label, text)
        if (sensitive) {
            clip.description.extras = PersistableBundle().apply {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true)
                } else {
                    putBoolean(EXTRA_IS_SENSITIVE_COMPAT, true)
                }
            }
        }

        try {
            clipboard().setPrimaryClip(clip)
        } catch (e: Exception) {
            return call.reject("클립보드 복사 실패: ${e.message}")
        }

        currentLabel = label
        pendingClear?.let { handler.removeCallbacks(it) }
        pendingClear = null
        if (clearAfterSeconds > 0) {
            val runnable = Runnable { clearIfOurs(label) }
            pendingClear = runnable
            handler.postDelayed(runnable, clearAfterSeconds * 1000L)
        }
        call.resolve(JSObject().put("keyboardKeepsHistory", isSamsungKeyboard(currentKeyboardId())))
    }

    @PluginMethod
    fun clear(call: PluginCall) {
        val label = currentLabel
        pendingClear?.let { handler.removeCallbacks(it) }
        pendingClear = null
        if (label != null) clearIfOurs(label)
        call.resolve()
    }

    private fun clearIfOurs(label: String) {
        if (currentLabel != label) return
        currentLabel = null
        pendingClear = null
        try {
            val cm = clipboard()
            val description = cm.primaryClipDescription
            if (description != null && description.label?.toString() != label) return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                cm.clearPrimaryClip()
            } else {
                cm.setPrimaryClip(ClipData.newPlainText("", ""))
            }
        } catch (_: Exception) {
        }
    }

    override fun handleOnDestroy() {
        pendingClear?.let { handler.removeCallbacks(it) }
        super.handleOnDestroy()
    }
}
