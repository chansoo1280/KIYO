package io.github.chansoo1280.kiyo.passkeytest

import java.math.BigInteger
import java.nio.ByteBuffer
import java.security.AlgorithmParameters
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.PublicKey
import java.security.SecureRandom
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import java.security.spec.ECParameterSpec
import java.security.spec.ECPoint
import java.security.spec.ECPublicKeySpec
import java.util.Base64
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

internal object SyntheticRp {
    const val RP_ID = "kiyo.test"
    const val ORIGIN = "https://login.kiyo.test"
    // 참고: docs/specs/018-passkey/spec.md FR-N07
    private val NATIVE_ORIGIN = "android:apk-key-hash:" +
        b64("4650b29fca4bc263e93002c077312cb984a2d1551e0cadbf6d18b1e6b7233440".chunked(2).map { it.toInt(16).toByte() }.toByteArray())
    private val KIYO_AAGUID = UUID.fromString("3a662a79-e250-47d2-bfc5-6c27cfbc3956")
    fun b64(bytes: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    fun decode(value: String): ByteArray = Base64.getUrlDecoder().decode(value).also { require(b64(it) == value) }
    fun hash(bytes: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(bytes)
    fun random(): ByteArray = ByteArray(32).also(SecureRandom()::nextBytes)

    data class Request(val json: String, val clientDataHash: ByteArray, val handle: ByteArray, val nativeData: ByteArray? = null)
    data class Registered(val id: String, val userHandle: ByteArray, val publicKey: PublicKey)

    private fun clientData(type: String, challenge: ByteArray, native: Boolean): ByteArray =
        JSONObject().put("type", type).put("challenge", b64(challenge)).put("origin", if (native) NATIVE_ORIGIN else ORIGIN)
            .put("crossOrigin", false).toString().toByteArray(Charsets.UTF_8)

    fun create(name: String, algorithm: Int = -7, native: Boolean = false, rpId: String = RP_ID, handleName: String = name): Request {
        val challenge = random()
        val handle = hash(handleName.toByteArray(Charsets.UTF_8))
        val json = JSONObject()
            .put("challenge", b64(challenge))
            .put("rp", JSONObject().put("id", rpId).put("name", "KIYO E2E"))
            .put("user", JSONObject().put("id", b64(handle)).put("name", name).put("displayName", name))
            .put("pubKeyCredParams", JSONArray().put(JSONObject().put("type", "public-key").put("alg", algorithm)))
            .put("authenticatorSelection", JSONObject().put("residentKey", "required").put("userVerification", "required"))
            .put("attestation", "none")
            .put("timeout", 120000)
        val data = clientData("webauthn.create", challenge, native)
        return Request(json.toString(), hash(data), handle, data.takeIf { native })
    }

    fun get(registered: Registered?, unknown: Boolean, native: Boolean = false): Request {
        val challenge = random()
        val json = JSONObject().put("challenge", b64(challenge)).put("rpId", RP_ID)
            .put("userVerification", "required").put("timeout", 120000)
        if (unknown || registered != null) {
            val id = if (unknown) b64(random()) else requireNotNull(registered).id
            json.put("allowCredentials", JSONArray().put(JSONObject().put("type", "public-key").put("id", id)))
        }
        val data = clientData("webauthn.get", challenge, native)
        return Request(json.toString(), hash(data), registered?.userHandle ?: ByteArray(0), data.takeIf { native })
    }

    private fun checkPrefix(auth: ByteArray, expectedFlags: Int) {
        require(auth.size >= 37)
        require(auth.copyOfRange(0, 32).contentEquals(hash(RP_ID.toByteArray(Charsets.UTF_8))))
        require(auth[32].toInt() and 0xff == expectedFlags)
        require(auth.copyOfRange(33, 37).all { it == 0.toByte() })
    }

    fun verifyRegistration(json: String, request: Request): Registered {
        val result = JSONObject(json)
        val id = result.getString("id")
        val idBytes = decode(id)
        require(result.getString("type") == "public-key" && result.getString("rawId") == id && idBytes.size == 32)
        val response = result.getJSONObject("response")
        request.nativeData?.let { require(decode(response.getString("clientDataJSON")).contentEquals(it)) }
        val attestation = CborReader(decode(response.getString("attestationObject"))).readFullMap()
        require(attestation["fmt"] == "none")
        require((attestation["attStmt"] as Map<*, *>).isEmpty())
        val auth = attestation["authData"] as ByteArray
        checkPrefix(auth, 0x4d)
        require(auth.size > 87 && ByteBuffer.wrap(auth, 37, 16).let { UUID(it.long, it.long) } == KIYO_AAGUID)
        val length = ((auth[53].toInt() and 0xff) shl 8) or (auth[54].toInt() and 0xff)
        require(length == 32 && auth.copyOfRange(55, 55 + length).contentEquals(idBytes))
        val cose = CborReader(auth.copyOfRange(55 + length, auth.size)).readFullMap()
        require(cose[1] == 2 && cose[3] == -7 && cose[-1] == 1)
        val x = cose[-2] as ByteArray
        val y = cose[-3] as ByteArray
        require(x.size == 32 && y.size == 32)
        val params = AlgorithmParameters.getInstance("EC").apply { init(ECGenParameterSpec("secp256r1")) }
        val point = ECPoint(BigInteger(1, x), BigInteger(1, y))
        val key = KeyFactory.getInstance("EC")
            .generatePublic(ECPublicKeySpec(point, params.getParameterSpec(ECParameterSpec::class.java)))
        require(key.encoded.contentEquals(decode(response.getString("publicKey"))))
        require(response.getInt("publicKeyAlgorithm") == -7)
        return Registered(id, request.handle, key)
    }

    fun verifyAssertion(json: String, request: Request, credentials: Collection<Registered>) {
        val result = JSONObject(json)
        val registered = credentials.single { it.id == result.getString("id") }
        require(result.getString("type") == "public-key" && result.getString("rawId") == registered.id)
        val response = result.getJSONObject("response")
        request.nativeData?.let { require(decode(response.getString("clientDataJSON")).contentEquals(it)) }
        require(decode(response.getString("userHandle")).contentEquals(registered.userHandle))
        if (request.handle.isNotEmpty()) require(request.handle.contentEquals(registered.userHandle))
        val auth = decode(response.getString("authenticatorData"))
        require(auth.size == 37)
        checkPrefix(auth, 0x0d)
        val verifier = Signature.getInstance("SHA256withECDSA")
        verifier.initVerify(registered.publicKey)
        verifier.update(auth + request.clientDataHash)
        require(verifier.verify(decode(response.getString("signature"))))
    }

    private class CborReader(private val data: ByteArray) {
        private var offset = 0
        private fun readByte(): Int = data[offset++].toInt() and 0xff
        private fun readLength(ai: Int): Int = when (ai) {
            in 0..23 -> ai
            24 -> readByte()
            25 -> (readByte() shl 8) or readByte()
            else -> error("unsupported test response CBOR length")
        }
        private fun read(): Any {
            val head = readByte()
            val length = readLength(head and 31)
            return when (head shr 5) {
                0 -> length
                1 -> -1 - length
                2, 3 -> {
                    require(length <= data.size - offset)
                    val bytes = data.copyOfRange(offset, offset + length)
                    offset += length
                    if (head shr 5 == 2) bytes else bytes.toString(Charsets.UTF_8)
                }
                5 -> {
                    require(length <= 32)
                    buildMap<Any, Any> {
                        repeat(length) {
                            val key = read()
                            require(!containsKey(key))
                            put(key, read())
                        }
                    }
                }
                else -> error("unsupported test response CBOR type")
            }
        }
        fun readFullMap(): Map<*, *> = (read() as Map<*, *>).also { require(offset == data.size) }
    }
}
