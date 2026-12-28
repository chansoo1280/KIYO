package io.github.chansoo1280.kiyo.autofill.caller

import android.app.assist.AssistStructure
import io.github.chansoo1280.kiyo.BuildConfig
import io.github.chansoo1280.kiyo.autofill.viewnode.ViewNodeExtractor

// 참고: docs/specs/security.md 5장 자동완성 매칭
object AutofillCaller {

    val TRUSTED_BROWSERS: Set<String> = setOf(
        "com.android.chrome",
        "com.chrome.beta",
        "com.chrome.dev",
        "com.chrome.canary",
        "com.sec.android.app.sbrowser",
        "com.sec.android.app.sbrowser.beta",
        "com.naver.whale",
        "org.mozilla.firefox",
        "org.mozilla.firefox_beta",
        "org.mozilla.fenix",
        "org.mozilla.focus",
        "com.microsoft.emmx",
        "com.brave.browser",
        "com.opera.browser",
        "com.vivaldi.browser",
        "com.duckduckgo.mobile.android",
    )

    data class Caller(val packageName: String, val webDomain: String?)

    fun isTrustedBrowser(packageName: String): Boolean = packageName in TRUSTED_BROWSERS

    fun resolve(
        activityPackage: String?,
        reportedWebDomain: String?,
        selfPackage: String = BuildConfig.APPLICATION_ID,
    ): Caller? {
        val pkg = activityPackage?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        if (pkg.equals(selfPackage, ignoreCase = true) || pkg.startsWith("android")) return null
        val domain = reportedWebDomain?.trim()?.takeIf { it.isNotEmpty() && isTrustedBrowser(pkg) }
        return Caller(pkg, domain)
    }

    fun fromStructure(structure: AssistStructure): Caller? {
        val root = structure.getWindowNodeAt(0).rootViewNode
        return resolve(
            structure.activityComponent?.packageName,
            ViewNodeExtractor.extractDomainFromStructure(root),
        )
    }
}
