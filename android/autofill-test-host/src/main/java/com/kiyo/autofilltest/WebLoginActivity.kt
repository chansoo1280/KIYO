package com.kiyo.autofilltest

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient

class WebLoginActivity : Activity() {

    companion object {
        const val EXTRA_VARIANT = "variant"
        const val VARIANT_DESKTOP = "desktop"
        const val VARIANT_MOBILE = "mobile"
        const val VARIANT_SAVE_FORM = "save-form"
        const val VARIANT_SAVE_SCRIPT = "save-script"
        const val LOGGED_IN_PATH = "/logged-in"
        const val BASE_URL = "https://login.kiyo-test.invalid/"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val asset = when (intent.getStringExtra(EXTRA_VARIANT)) {
            VARIANT_MOBILE -> "login-mobile.html"
            VARIANT_SAVE_FORM -> "login-save-form.html"
            VARIANT_SAVE_SCRIPT -> "login-save-script.html"
            else -> "login-desktop.html"
        }
        val html = assets.open(asset).bufferedReader(Charsets.UTF_8).use { it.readText() }

        val webView = WebView(this).apply {
            fitsSystemWindows = true
            settings.javaScriptEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = LocalLoginClient()
        }
        setContentView(webView)
        webView.loadDataWithBaseURL(BASE_URL, html, "text/html", "utf-8", null)
    }

    private class LocalLoginClient : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            if (request.url.path != LOGGED_IN_PATH) return null
            val page = "<!DOCTYPE html><html lang=\"ko\"><meta charset=\"utf-8\"><body><p>로그인됨</p></body></html>"
            return WebResourceResponse("text/html", "utf-8", page.byteInputStream(Charsets.UTF_8))
        }
    }
}
