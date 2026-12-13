package io.github.chansoo1280.kiyo.capacitor

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.webkit.ConsoleMessage
import android.webkit.WebView
import com.getcapacitor.BridgeWebChromeClient
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import io.github.chansoo1280.kiyo.BuildConfig

@CapacitorPlugin(name = "KiyoSupport")
class KiyoSupportPlugin : Plugin() {

    companion object {
        private const val MAX_BODY_LENGTH = 100_000

        @Volatile
        @JvmStatic
        var debugForceShareFallback: Boolean = false
    }

    fun installConsoleHook() {
        val currentBridge = bridge ?: return
        val webView = currentBridge.webView ?: return
        webView.webChromeClient = object : BridgeWebChromeClient(currentBridge) {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
                if (consoleMessage.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                    parseUncaughtRejection(
                        consoleMessage.message(),
                        consoleMessage.sourceId(),
                        consoleMessage.lineNumber(),
                    )?.let { notifyUncaughtRejection(it) }
                }
                return super.onConsoleMessage(consoleMessage)
            }
        }
    }

    private fun notifyUncaughtRejection(rejection: UncaughtRejection) {
        val data = JSObject()
        data.put("kind", rejection.kind)
        data.put("frame", rejection.frame ?: "")
        notifyListeners("uncaughtRejection", data, true)
    }

    @PluginMethod
    fun getEnvironment(call: PluginCall) {
        val webViewVersion = try {
            WebView.getCurrentWebViewPackage()?.versionName ?: "unknown"
        } catch (e: Exception) {
            "unknown"
        }
        val result = JSObject()
        result.put("androidVersion", Build.VERSION.RELEASE ?: "unknown")
        result.put("model", "${Build.MANUFACTURER} ${Build.MODEL}")
        result.put("webViewVersion", webViewVersion)
        call.resolve(result)
    }

    @PluginMethod
    fun sendReport(call: PluginCall) {
        val to = call.getString("to")
        val subject = call.getString("subject") ?: ""
        val body = call.getString("body") ?: ""
        if (to.isNullOrBlank()) {
            call.reject("to is required", "INVALID_ARGUMENT")
            return
        }
        if (body.length > MAX_BODY_LENGTH) {
            call.reject("body is too long", "INVALID_ARGUMENT")
            return
        }
        val currentActivity = activity
        if (currentActivity == null) {
            call.reject("Activity is null", "NO_ACTIVITY")
            return
        }

        val mailIntent = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:")).apply {
            putExtra(Intent.EXTRA_EMAIL, arrayOf(to))
            putExtra(Intent.EXTRA_SUBJECT, subject)
            putExtra(Intent.EXTRA_TEXT, body)
        }
        try {
            if (BuildConfig.DEBUG && debugForceShareFallback) {
                throw ActivityNotFoundException("forced share fallback")
            }
            currentActivity.startActivity(mailIntent)
            call.resolve(JSObject().put("method", "mail"))
            return
        } catch (e: ActivityNotFoundException) {
            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_EMAIL, arrayOf(to))
                putExtra(Intent.EXTRA_SUBJECT, subject)
                putExtra(Intent.EXTRA_TEXT, body)
            }
            try {
                currentActivity.startActivity(Intent.createChooser(shareIntent, subject))
                call.resolve(JSObject().put("method", "share"))
            } catch (inner: ActivityNotFoundException) {
                call.reject("No app can send the report", "NO_APP")
            }
        }
    }
}
