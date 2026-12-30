package io.github.chansoo1280.kiyo.passkey.webauthn

import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.json.JSONObject
import java.security.KeyFactory
import java.security.interfaces.ECPublicKey
import java.security.spec.X509EncodedKeySpec
import java.math.BigInteger
import java.util.UUID

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [33])
class WebAuthnTest {
    private fun hex(value: String) = value.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
    private val x = "6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"
    private val y = "4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5"
    private val hash = "a379a6f6eeafb9a55e378c118034e2751e682fab9f2d30ab13d2125586ce1947"
    private val id = "01".repeat(32)
    private fun expectedAuth(aaguid: String) = hash + "4d00000000" + aaguid + "0020" + id + "a5010203262001215820" + x + "225820" + y

    @Test fun compareCanonicalCborAndFlagsAgainstIndependentFixedVectors() {
        val auth = expectedAuth("00".repeat(16))
        val data = WebAuthn.registrationAuthData("example.com", hex(id), hex(x), hex(y), UUID(0, 0))
        assertArrayEquals(hex(auth), data)
        assertArrayEquals(hex("a363666d74646e6f6e656761747453746d74a068617574684461746158a4" + auth), WebAuthn.attestation(data))
        assertArrayEquals(hex(hash + "0d00000000" + "ff".repeat(32)), WebAuthn.signatureBase("example.com", hex("ff".repeat(32))))
        assertThrows(IllegalArgumentException::class.java) { WebAuthn.signatureBase("example.com", ByteArray(31)) }
    }

    @Test fun writesProductUuidInNetworkByteOrder() {
        val product = UUID.fromString("fedcba98-7654-4321-8123-456789abcdef")
        val data = WebAuthn.registrationAuthData("example.com", hex(id), hex(x), hex(y), product)
        assertArrayEquals(hex(expectedAuth("fedcba98765443218123456789abcdef")), data)
    }

    @Test fun registrationAndAssertionExposeOnlyExpectedPublicDataAndPlaceholder() {
        val auth = expectedAuth("3a662a79e25047d2bfc56c27cfbc3956")
        val credentialId = WebAuthn.encode(hex(id))
        val created = JSONObject(WebAuthn.registrationResponse("example.com", credentialId, WebAuthn.encode(hex(x)), WebAuthn.encode(hex(y))))
        assertEquals(credentialId, created.getString("rawId"))
        val response = created.getJSONObject("response")
        assertEquals("{}", String(WebAuthn.decode(response.getString("clientDataJSON"), 2)))
        assertEquals(-7, response.getInt("publicKeyAlgorithm"))
        val transports = response.getJSONArray("transports")
        assertEquals(listOf("internal", "hybrid"), List(transports.length()) { transports.getString(it) })
        assertArrayEquals(hex(auth), WebAuthn.decode(response.getString("authenticatorData"), 200))
        val pub = KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(WebAuthn.decode(response.getString("publicKey"), 128))) as ECPublicKey
        assertEquals(BigInteger(x, 16), pub.w.affineX)
        assertEquals(BigInteger(y, 16), pub.w.affineY)
        val sig = WebAuthn.encode(hex("3006020101020102"))
        val get = JSONObject(WebAuthn.assertionResponse("example.com", credentialId, "YQ", sig)).getJSONObject("response")
        assertEquals("YQ", get.getString("userHandle"))
        assertEquals(sig, get.getString("signature"))
        assertArrayEquals(hex(hash + "0d00000000"), WebAuthn.decode(get.getString("authenticatorData"), 37))
    }

    @Test fun nativeClientDataIsGeneratedFromChallengeAndVerifiedOriginAndSignedAsReturned() {
        val native = "android:apk-key-hash:" + WebAuthn.encode(ByteArray(32) { 4 })
        val create = requireNotNull(WebAuthn.clientData(native, "AQ", "webauthn.create", null))
        val get = requireNotNull(WebAuthn.clientData(native, "Ag", "webauthn.get", null))
        assertEquals("webauthn.create", JSONObject(create.json.toString(Charsets.UTF_8)).getString("type"))
        val data = JSONObject(get.json.toString(Charsets.UTF_8))
        assertEquals("webauthn.get", data.getString("type"))
        assertEquals(native, data.getString("origin")); assertEquals("Ag", data.getString("challenge"))
        assertFalse(data.getBoolean("crossOrigin"))
        assertArrayEquals(java.security.MessageDigest.getInstance("SHA-256").digest(get.json), get.hash)
        val credentialId = WebAuthn.encode(hex(id))
        val registered = JSONObject(WebAuthn.registrationResponse("example.com", credentialId, WebAuthn.encode(hex(x)), WebAuthn.encode(hex(y)), create.json))
        assertArrayEquals(create.json, WebAuthn.decode(registered.getJSONObject("response").getString("clientDataJSON"), 65535))
        val key = java.security.KeyPairGenerator.getInstance("EC").apply { initialize(java.security.spec.ECGenParameterSpec("secp256r1")) }.generateKeyPair()
        val signer = java.security.Signature.getInstance("SHA256withECDSA")
        signer.initSign(key.private); signer.update(WebAuthn.signatureBase("example.com", get.hash))
        val sig = WebAuthn.encode(signer.sign())
        val response = JSONObject(WebAuthn.assertionResponse("example.com", credentialId, "YQ", sig, get.json)).getJSONObject("response")
        val returned = WebAuthn.decode(response.getString("clientDataJSON"), 65535)
        assertArrayEquals(get.json, returned)
        signer.initVerify(key.public)
        signer.update(WebAuthn.decode(response.getString("authenticatorData"), 37) + java.security.MessageDigest.getInstance("SHA-256").digest(returned))
        assertTrue(signer.verify(WebAuthn.decode(response.getString("signature"), 72)))
        assertNull(WebAuthn.clientData(native, "Ag", "webauthn.get", ByteArray(32)))
        assertNull(WebAuthn.clientData("https://example.com", "Ag", "webauthn.get", null))
        assertNull(WebAuthn.clientData(native, "!", "webauthn.get", null))
        assertNull(WebAuthn.clientData(null, "Ag", "webauthn.get", null))
        val browser = requireNotNull(WebAuthn.clientData(null, "Ag", "webauthn.get", ByteArray(32) { 6 }))
        assertEquals("{}", browser.json.toString(Charsets.UTF_8)); assertArrayEquals(ByteArray(32) { 6 }, browser.hash)
    }
    @Test fun optionsHonorEs256ExclusionAndAllowedCredentialFilters() {
        val options = """{"challenge":"AQ","rp":{"id":"example.com","name":"Demo"},"user":{"id":"Ag","name":"User"},"pubKeyCredParams":[{"type":"public-key","alg":-7}],"excludeCredentials":[{"type":"public-key","id":"Aw"}]}"""
        val create = PasskeyOptions.create(options)!!
        assertEquals("example.com", create.rpId); assertEquals(setOf("Aw"), create.excluded)
        assertNull(PasskeyOptions.create(options.replace("-7", "-257")))
        assertNull(PasskeyOptions.create(options.replace("Aw", "not canonical!")))
        assertNull(PasskeyOptions.create(options.replace("Ag", "A".repeat(88))))
        val get = PasskeyOptions.get("""{"challenge":"AQ","allowCredentials":[{"type":"public-key","id":"Aw"}]}""")!!
        assertNull(get.rpId); assertEquals(setOf("Aw"), get.allowed)
        assertNull(PasskeyOptions.get("""{"challenge":"AQ","allowCredentials":"oops"}"""))
        assertTrue(PasskeyOptions.get("""{"challenge":"AQ"}""")!!.allowed.isEmpty())
    }
}
