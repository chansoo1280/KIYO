package io.github.chansoo1280.kiyo.passkey.webauthn

import java.nio.ByteBuffer
import java.util.UUID
import java.security.AlgorithmParameters
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.spec.ECGenParameterSpec
import java.security.spec.ECParameterSpec
import java.security.spec.ECPoint
import java.security.spec.ECPublicKeySpec
import java.math.BigInteger
import java.util.Base64
import org.json.JSONArray
import org.json.JSONObject

internal object WebAuthn {
    private val productId = UUID.fromString("3a662a79-e250-47d2-bfc5-6c27cfbc3956")

    fun encode(value: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(value)

    fun decode(value: String, maxBytes: Int): ByteArray {
        require(value.length in 1..((maxBytes * 4 + 2) / 3))
        val decoded = Base64.getUrlDecoder().decode(value)
        require(decoded.size in 1..maxBytes && encode(decoded) == value)
        return decoded
    }

    internal data class ClientData(val json: ByteArray, val hash: ByteArray)

    // An origin validated by TrustedCallers is the only native origin accepted here.
    // Privileged browser mode preserves the provider-supplied hash and placeholder.
    fun clientData(nativeOrigin: String?, challenge: String, type: String, providedHash: ByteArray?): ClientData? {
        if (type !in setOf("webauthn.create", "webauthn.get")) return null
        return try {
            decode(challenge, 65535)
            if (nativeOrigin == null) {
                if (providedHash?.size != 32) return null
                return ClientData("{}".toByteArray(Charsets.UTF_8), providedHash.copyOf())
            }
            if (providedHash != null || !nativeOrigin.startsWith("android:apk-key-hash:") ||
                decode(nativeOrigin.removePrefix("android:apk-key-hash:"), 32).size != 32) return null
            val json = JSONObject().put("type", type).put("challenge", challenge)
                .put("origin", nativeOrigin).put("crossOrigin", false).toString().toByteArray(Charsets.UTF_8)
            ClientData(json, MessageDigest.getInstance("SHA-256").digest(json))
        } catch (_: IllegalArgumentException) { null }
    }

    private fun prefix(rpId: String, attested: Boolean): ByteArray {
        require(rpId.isNotEmpty())
        val hash = MessageDigest.getInstance("SHA-256").digest(rpId.toByteArray(Charsets.UTF_8))
        return hash + byteArrayOf(if (attested) 0x4d else 0x0d, 0, 0, 0, 0)
    }

    fun signatureBase(rpId: String, clientDataHash: ByteArray): ByteArray {
        require(clientDataHash.size == 32)
        return prefix(rpId, false) + clientDataHash
    }

    fun registrationAuthData(
        rpId: String, credentialId: ByteArray, x: ByteArray, y: ByteArray, product: UUID = productId
    ): ByteArray {
        require(credentialId.size == 32 && x.size == 32 && y.size == 32)
        val aaguid = ByteBuffer.allocate(16)
            .putLong(product.mostSignificantBits).putLong(product.leastSignificantBits).array()
        val cose = Cbor().apply {
            map(5)
            int(1); int(2)
            int(3); int(-7)
            int(-1); int(1)
            int(-2); bytes(x)
            int(-3); bytes(y)
        }.encoded()
        return prefix(rpId, true) + aaguid + byteArrayOf(0, 32) + credentialId + cose
    }

    fun attestation(authData: ByteArray) = Cbor().apply {
        map(3)
        text("fmt"); text("none")
        text("attStmt"); map(0)
        text("authData"); bytes(authData)
    }.encoded()

    private fun envelope(id: String, response: JSONObject) = JSONObject()
        .put("id", id).put("rawId", id).put("type", "public-key")
        .put("authenticatorAttachment", "platform").put("clientExtensionResults", JSONObject())
        .put("response", response).toString()

    private fun spki(x: ByteArray, y: ByteArray): ByteArray {
        val params = AlgorithmParameters.getInstance("EC").apply { init(ECGenParameterSpec("secp256r1")) }
        val point = ECPoint(BigInteger(1, x), BigInteger(1, y))
        return KeyFactory.getInstance("EC")
            .generatePublic(ECPublicKeySpec(point, params.getParameterSpec(ECParameterSpec::class.java))).encoded
    }

    fun registrationResponse(rpId: String, id: String, publicX: String, publicY: String, clientDataJson: ByteArray = "{}".toByteArray(Charsets.UTF_8)): String {
        val x = decode(publicX, 32)
        val y = decode(publicY, 32)
        val auth = registrationAuthData(rpId, decode(id, 32), x, y)
        return envelope(id, JSONObject().put("clientDataJSON", encode(clientDataJson))
            .put("attestationObject", encode(attestation(auth))).put("authenticatorData", encode(auth))
            .put("publicKeyAlgorithm", -7).put("publicKey", encode(spki(x, y)))
            .put("transports", JSONArray().put("internal").put("hybrid")))
    }

    fun assertionResponse(rpId: String, id: String, userHandle: String, derSignature: String, clientDataJson: ByteArray = "{}".toByteArray(Charsets.UTF_8)): String {
        require(decode(id, 32).size == 32)
        decode(userHandle, 64)
        val signature = decode(derSignature, 72)
        require(signature.size >= 8 && signature[0] == 0x30.toByte() && signature[1].toInt() == signature.size - 2)
        return envelope(id, JSONObject().put("clientDataJSON", encode(clientDataJson))
            .put("authenticatorData", encode(prefix(rpId, false)))
            .put("signature", derSignature).put("userHandle", userHandle))
    }
}
