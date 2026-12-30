package io.github.chansoo1280.kiyo.passkey.caller

import android.content.Context
import io.github.chansoo1280.kiyo.R
import io.github.chansoo1280.kiyo.passkey.webauthn.WebAuthn
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneOffset

// 참고: docs/specs/018-passkey/spec.md FR-N01, FR-N02
internal data class NativeBinding(
    val packageName: String, val sha256: String, val catalogVersion: String,
    val verifiedAt: LocalDate, val expiresAt: LocalDate,
) {
    fun validOn(today: LocalDate = LocalDate.now(ZoneOffset.UTC)) = today >= verifiedAt && today <= expiresAt
}

internal class NativeCatalog private constructor(
    private val version: String, private val verifiedAt: LocalDate, val expiresAt: LocalDate,
    private val entries: Set<Triple<String, String, String>>, val appNames: List<String>,
) {
    fun expiredOn(today: LocalDate = LocalDate.now(ZoneOffset.UTC)) = today > expiresAt

    fun verify(packageName: String, currentSigner: ByteArray, requestedRpId: String?, today: LocalDate): VerifiedSite? {
        if (today < verifiedAt || today > expiresAt || currentSigner.size != 32) return null
        val rp = requestedRpId ?: return null
        if (!validRp(rp)) return null
        val sha = currentSigner.joinToString("") { "%02x".format(it.toInt() and 255) }
        if (Triple(packageName, sha, rp) !in entries) return null
        return VerifiedSite("android:apk-key-hash:" + WebAuthn.encode(currentSigner), rp,
            NativeBinding(packageName, sha, version, verifiedAt, expiresAt))
    }

    companion object {
        fun bundled(context: Context): NativeCatalog? =
            parse(context.resources.openRawResource(R.raw.passkey_native_callers).bufferedReader().use { it.readText() })

        private val digest = Regex("[0-9a-f]{64}")
        private val packagePattern = Regex("[a-zA-Z0-9_]+(?:\\.[a-zA-Z0-9_]+)+")
        private val label = Regex("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
        private val requiredRelations = setOf("delegate_permission/common.get_login_creds", "delegate_permission/common.handle_all_urls")
        internal fun validRp(rp: String) = rp.length in 3..253 && rp.contains('.') &&
            rp.split('.').all(label::matches) && !rp.all { it.isDigit() || it == '.' }

        fun parse(json: String): NativeCatalog? = try {
            val obj = JSONObject(json)
            require(obj.getInt("schemaVersion") == 1)
            val version = obj.getString("catalogVersion")
            require(version.matches(Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}\\.[0-9]+")))
            val verified = LocalDate.parse(obj.getString("verifiedAt"))
            val expiry = LocalDate.parse(obj.getString("expiresAt"))
            require(!expiry.isBefore(verified) && !expiry.isAfter(verified.plusDays(180)))
            val rows = obj.getJSONArray("entries")
            val seen = mutableSetOf<String>()
            val names = mutableListOf<String>()
            val entries = buildSet {
                for (i in 0 until rows.length()) {
                    val row = rows.getJSONObject(i)
                    val pkg = row.getString("packageName")
                    val sha = row.getString("sha256")
                    require(packagePattern.matches(pkg) && digest.matches(sha) && seen.add(pkg))
                    require(row.getString("verifiedAt") == verified.toString())
                    names.add(row.getString("name").also { require(it.isNotBlank()) })
                    require(row.getString("versionName").isNotBlank() && row.getLong("versionCode") > 0L)
                    val associations = row.getJSONArray("associations")
                    require(associations.length() > 0)
                    for (j in 0 until associations.length()) {
                        val relation = associations.getJSONObject(j)
                        val rp = relation.getString("rpId")
                        require(validRp(rp) && relation.getString("source") == "https://$rp/.well-known/assetlinks.json")
                        val declared = relation.getJSONArray("relations")
                        require((0 until declared.length()).map { declared.getString(it) }.toSet() == requiredRelations)
                        require(add(Triple(pkg, sha, rp)))
                    }
                }
            }
            NativeCatalog(version, verified, expiry, entries, names)
        } catch (_: Exception) { null }
    }
}
