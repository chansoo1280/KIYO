package com.kiyo.app.capacitor

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.kiyo.app.BuildConfig
import java.util.UUID

/**
 * 민감한 값(비밀번호 등)을 클립보드에 넣고 일정 시간 뒤 지운다.
 * Android 권장사항(Secure clipboard handling)을 따른다.
 *  - Android 13+: ClipDescription.EXTRA_IS_SENSITIVE로 붙여넣기 미리보기에서 값을 가림
 *  - 지정 시간 뒤 KIYO가 넣은 값이면 지움(API 28+ clearPrimaryClip, 이전 버전은 빈 값으로 덮어씀)
 *
 * 백그라운드에서는 Android 10+가 클립보드 읽기를 막아 "아직 KIYO 값인지" 확인할 수 없다.
 * 그때는 KIYO가 넣은 값일 가능성이 높으므로 지운다.
 */
@CapacitorPlugin(name = "KiyoClipboard")
class KiyoClipboardPlugin : Plugin() {

    companion object {
        private const val LABEL_PREFIX = "kiyo:"
        // API 33 미만에서도 일부 기기/키보드가 인식하는 키 (ClipDescription.EXTRA_IS_SENSITIVE와 같은 값)
        private const val EXTRA_IS_SENSITIVE_COMPAT = "android.content.extra.IS_SENSITIVE"
        private const val MAX_CLEAR_AFTER_SECONDS = 600

        /**
         * 디버그 빌드에서만 e2e 테스트가 삭제 시간을 줄일 때 쓴다(릴리스는 앱이 정한 값 그대로).
         * null이면 앱이 보낸 clearAfterSeconds를 쓴다.
         */
        @Volatile
        @JvmStatic
        var debugClearAfterSecondsOverride: Int? = null
    }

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
        call.resolve()
    }

    /** 지금 클립보드 값이 KIYO가 넣은 것이면 즉시 지운다 (잠금 시 등). */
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
            // 포그라운드면 설명을 읽을 수 있다. 다른 값으로 바뀌었으면 건드리지 않는다.
            val description = cm.primaryClipDescription
            if (description != null && description.label?.toString() != label) return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                cm.clearPrimaryClip()
            } else {
                cm.setPrimaryClip(ClipData.newPlainText("", ""))
            }
        } catch (_: Exception) {
            // 클립보드 접근이 막힌 경우 조용히 무시
        }
    }

    override fun handleOnDestroy() {
        pendingClear?.let { handler.removeCallbacks(it) }
        super.handleOnDestroy()
    }
}
