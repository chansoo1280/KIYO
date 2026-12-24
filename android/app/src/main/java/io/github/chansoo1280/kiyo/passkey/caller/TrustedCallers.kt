package io.github.chansoo1280.kiyo.passkey.caller

import android.content.Context
import androidx.credentials.provider.CallingAppInfo
import io.github.chansoo1280.kiyo.BuildConfig
import io.github.chansoo1280.kiyo.R
import java.net.URI
import java.util.Locale

internal data class VerifiedSite(val origin: String, val rpId: String)

internal class TrustedCallers(private val allowlist: String) {
    fun verify(caller: CallingAppInfo?, requestedRpId: String?): VerifiedSite? {
        if (caller == null) return null
        val origin = try { caller.getOrigin(allowlist) } catch (_: RuntimeException) { null } ?: return null
        val site = matchOrigin(origin, requestedRpId) ?: return null
        if (BuildConfig.DEBUG && caller.packageName == "io.github.chansoo1280.kiyo.passkeytest" &&
            site.rpId != "kiyo.test" && !site.rpId.endsWith(".kiyo.test")) return null
        return site
    }

    companion object {
        fun bundled(context: Context) = TrustedCallers(
            context.resources.openRawResource(R.raw.passkey_trusted_callers).bufferedReader().use { it.readText() },
        )

        private val label = Regex("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
        private fun hostname(value: String): String? {
            val name = value.lowercase(Locale.ROOT)
            if (name.length !in 1..253 || name.split('.').any { !label.matches(it) }) return null
            if (name.all { it.isDigit() || it == '.' }) return null
            return name
        }

        internal fun matchOrigin(origin: String, requestedRpId: String?): VerifiedSite? {
            val uri = try { URI(origin) } catch (_: java.net.URISyntaxException) { return null }
            if (!uri.scheme.equals("https", true) || uri.isOpaque || uri.rawUserInfo != null ||
                uri.rawQuery != null || uri.rawFragment != null || uri.rawPath !in listOf("", "/") ||
                uri.port !in -1..65535 || uri.rawAuthority?.endsWith(':') == true) return null
            val host = hostname(uri.host ?: return null) ?: return null
            val rpId = hostname(requestedRpId ?: host) ?: return null
            if (rpId != host && !host.endsWith(".$rpId")) return null
            if (!rpId.contains('.') && rpId != "localhost") return null
            return VerifiedSite(origin, rpId)
        }
    }
}
