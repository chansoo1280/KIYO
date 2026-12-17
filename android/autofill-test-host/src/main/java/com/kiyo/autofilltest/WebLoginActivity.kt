package com.kiyo.autofilltest

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Bundle
import android.webkit.WebView
import android.webkit.WebViewClient

class WebLoginActivity : Activity() {

    companion object {
        const val EXTRA_VARIANT = "variant"
        const val VARIANT_DESKTOP = "desktop"
        const val VARIANT_MOBILE = "mobile"
        const val BASE_URL = "https://login.kiyo-test.invalid/"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val asset = when (intent.getStringExtra(EXTRA_VARIANT)) {
            VARIANT_MOBILE -> "login-mobile.html"
            else -> "login-desktop.html"
        }
        val html = assets.open(asset).bufferedReader(Charsets.UTF_8).use { it.readText() }

        val webView = WebView(this).apply {
            fitsSystemWindows = true
            settings.javaScriptEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = WebViewClient()
        }
        setContentView(webView)
        webView.loadDataWithBaseURL(BASE_URL, html, "text/html", "utf-8", null)
    }
}
