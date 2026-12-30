package io.github.chansoo1280.kiyo.passkey.webauthn

import org.json.JSONException
import org.json.JSONObject

internal data class CreateOptions(val rpId: String?, val rpName: String, val userHandle: String, val userName: String, val excluded: Set<String>, val challenge: String)
internal data class GetOptions(val rpId: String?, val allowed: Set<String>, val challenge: String)

internal object PasskeyOptions {
    private fun JSONObject.requiredString(key: String) = (opt(key) as? String)?.takeIf { it.isNotEmpty() } ?: throw JSONException("invalid field")
    private fun JSONObject.optionalString(key: String) = if (has(key)) requiredString(key) else null

    private fun JSONObject.ids(key: String): Set<String> {
        if (!has(key)) return emptySet()
        val field = getJSONArray(key)
        return buildSet {
            for (i in 0 until field.length()) {
                val entry = field.getJSONObject(i)
                require(entry.requiredString("type") == "public-key")
                val id = entry.requiredString("id")
                WebAuthn.decode(id, 1023)
                add(id)
            }
        }
    }

    private fun <T> parse(json: String, read: (JSONObject) -> T): T? = try {
        val body = JSONObject(json)
        WebAuthn.decode(body.requiredString("challenge"), 65535)
        read(body)
    } catch (_: JSONException) { null } catch (_: IllegalArgumentException) { null }

    fun create(json: String): CreateOptions? = parse(json) { body ->
        val rp = body.getJSONObject("rp")
        val user = body.getJSONObject("user")
        val algorithms = body.getJSONArray("pubKeyCredParams")
        require((0 until algorithms.length()).any { i ->
            val param = algorithms.optJSONObject(i)
            param?.opt("type") == "public-key" && param.opt("alg") == -7
        })
        val handle = user.requiredString("id")
        WebAuthn.decode(handle, 64)
        CreateOptions(rp.optionalString("id"), rp.requiredString("name"), handle, user.requiredString("name"), body.ids("excludeCredentials"), body.requiredString("challenge"))
    }

    fun get(json: String): GetOptions? = parse(json) { GetOptions(it.optionalString("rpId"), it.ids("allowCredentials"), it.requiredString("challenge")) }
}
