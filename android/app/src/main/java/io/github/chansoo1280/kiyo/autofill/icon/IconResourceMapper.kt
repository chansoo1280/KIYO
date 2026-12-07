package io.github.chansoo1280.kiyo.autofill.icon

import android.content.Context
import android.util.Log
import io.github.chansoo1280.kiyo.R
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository

object IconResourceMapper {

    private const val TAG = "IconResourceMapper"

    private val websiteIconMap = mapOf(
        "google.com" to R.drawable.google,
        "accounts.google.com" to R.drawable.google,
        // 결정: docs/decisions/0005-no-microsoft-icon.md
        "microsoft.com" to R.drawable.ic_default_site,
        "accounts.microsoft.com" to R.drawable.ic_default_site,
        "login.microsoftonline.com" to R.drawable.ic_default_site,
        "apple.com" to R.drawable.apple,
        "appleid.apple.com" to R.drawable.apple,
        "naver.com" to R.drawable.naver,
        "id.naver.com" to R.drawable.naver,
        "kakao.com" to R.drawable.ic_kakao,
        "accounts.kakao.com" to R.drawable.ic_kakao,
        "auth.kakao.com" to R.drawable.ic_kakao,
        "github.com" to R.drawable.github,
        "facebook.com" to R.drawable.facebook,
        "twitter.com" to R.drawable.ic_twitter,
        "x.com" to R.drawable.ic_twitter,
        "instagram.com" to R.drawable.instagram,
        "amazon.com" to R.drawable.amazon,
        "netflix.com" to R.drawable.netflix,
        "discord.com" to R.drawable.discord,
        "dropbox.com" to R.drawable.dropbox,
        "steam.com" to R.drawable.steam
    )

    fun getSiteIconResource(account: AutofillRepository.AutofillAccount): Int {

        val domain = account.domain?.lowercase() ?: ""
        val packageNames = account.packageNames

        for ((key, iconRes) in websiteIconMap) {
            if (domain.contains(key, true)) {
                Log.d(TAG, "Matched website icon for domain '$domain': $key -> $iconRes")
                return iconRes
            }
        }

        for (pkg in packageNames) {
            val pkgLower = pkg.lowercase()
            for ((key, iconRes) in websiteIconMap) {
                if (pkgLower.contains(key, true)) {
                    Log.d(TAG, "Matched website icon for package '$pkg': $key -> $iconRes")
                    return iconRes
                }
            }
        }

        Log.d(TAG, "Using default icon for domain='$domain', packages=$packageNames")
        return R.drawable.ic_default_site
    }

    fun getIconResourceForDomain(domain: String): Int {
        val domainLower = domain.lowercase()
        for ((key, iconRes) in websiteIconMap) {
            if (domainLower.contains(key, true)) {
                return iconRes
            }
        }
        return R.drawable.ic_default_site
    }
}