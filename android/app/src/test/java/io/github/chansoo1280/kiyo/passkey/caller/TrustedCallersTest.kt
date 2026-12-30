package io.github.chansoo1280.kiyo.passkey.caller

import android.content.pm.Signature
import android.content.pm.SigningInfo
import androidx.credentials.provider.CallingAppInfo
import org.robolectric.shadow.api.Shadow
import org.robolectric.shadows.ShadowSigningInfo
import java.io.File
import java.security.KeyStore
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [33])
class TrustedCallersTest {
    private val testPackage = "io.github.chansoo1280.kiyo.passkeytest"
    private val origin = "https://login.example.test"
    private fun source(file: String): File = listOf(File(file), File("app", file), File("android/app", file)).first { it.isFile }
    private fun list(variant: String) = TrustedCallers(source("src/$variant/res/raw/passkey_trusted_callers.json").readText())
    private val fixture: Signature get() {
        val store = KeyStore.getInstance("PKCS12")
        source("../e2e/passkey-test-caller/public-test-fixture.p12").inputStream().use { store.load(it, "test-only".toCharArray()) }
        return Signature(store.getCertificate("synthetic-passkey-caller").encoded)
    }
    private fun caller(pkg: String, signature: Signature, uri: String? = origin): CallingAppInfo {
        val signing = Shadow.newInstanceOf(SigningInfo::class.java)
        Shadow.extract<ShadowSigningInfo>(signing).setSignatures(arrayOf(signature))
        return CallingAppInfo(pkg, signing, uri)
    }

    @Test fun androidXUsesBothSignatureAndPackageAndOnlyDebugTrustsTestCaller() {
        val valid = caller(testPackage, fixture, "https://sign-in.kiyo.test")
        assertEquals("kiyo.test", list("debug").verify(valid, "kiyo.test")?.rpId)
        assertNull(list("main").verify(valid, "kiyo.test"))
        assertNull(list("debug").verify(caller("org.example.other", fixture, "https://kiyo.test"), "kiyo.test"))
        assertNull(list("debug").verify(caller(testPackage, Signature(byteArrayOf(1, 2, 3)), "https://kiyo.test"), "kiyo.test"))
        assertNull(list("debug").verify(caller(testPackage, fixture, null), "kiyo.test"))
        assertNull(list("debug").verify(valid, "other.test"))
    }

    @Test fun absentOriginRequiresCurrentNativeSignerAndExactRpButRejectedOriginNeverFallsBack() {
        val native = requireNotNull(NativeCatalog.parse(source("src/debug/res/raw/passkey_native_test_callers.json").readText()))
        val prod = requireNotNull(NativeCatalog.parse(source("src/main/res/raw/passkey_native_callers.json").readText()))
        val now = { java.time.LocalDate.parse("2026-12-30") }
        val debug = TrustedCallers(source("src/debug/res/raw/passkey_trusted_callers.json").readText(), prod, native, now)
        val release = TrustedCallers(source("src/main/res/raw/passkey_trusted_callers.json").readText(), prod, null, now)
        val normal = caller(testPackage, fixture, null)
        val accepted = requireNotNull(debug.verify(normal, "kiyo.test"))
        assertEquals(testPackage, accepted.native?.packageName)
        assertTrue(accepted.origin.startsWith("android:apk-key-hash:"))
        assertTrue(debug.matchesFinal(normal, "kiyo.test", testPackage, accepted))
        assertFalse(debug.matchesFinal(normal, "other.test", testPackage, accepted))
        assertFalse(debug.matchesFinal(normal, "kiyo.test", "org.example.other", accepted))
        assertFalse(debug.matchesFinal(caller(testPackage, Signature(byteArrayOf(1, 2, 3)), null), "kiyo.test", testPackage, accepted))
        assertFalse(debug.matchesFinal(caller(testPackage, fixture, "https://kiyo.test"), "kiyo.test", testPackage, accepted))
        assertFalse(debug.matchesFinal(normal, "kiyo.test", testPackage,
            accepted.copy(native = requireNotNull(accepted.native).copy(catalogVersion = "2026-12-30.99"))))
        assertFalse(release.matchesFinal(normal, "kiyo.test", testPackage, accepted))
        assertNull(release.verify(normal, "kiyo.test"))
        assertNull(debug.verify(normal, "accounts.kiyo.test"))
        assertNull(debug.verify(normal, null))
        assertNull(debug.verify(caller("org.example.other", fixture, null), "kiyo.test"))
        assertNull(debug.verify(caller(testPackage, Signature(byteArrayOf(1, 2, 3)), null), "kiyo.test"))
        assertNull(debug.verify(caller(testPackage, fixture, "android:apk-key-hash:forged"), "kiyo.test"))
        val signing = Shadow.newInstanceOf(SigningInfo::class.java)
        Shadow.extract<ShadowSigningInfo>(signing).setSignatures(arrayOf(fixture, Signature(byteArrayOf(1, 2, 3))))
        assertNull(debug.verify(CallingAppInfo(testPackage, signing, null), "kiyo.test"))
    }
    @Test fun browsersRequireTheirOwnReleaseSignature() {
        val lists = listOf("main", "debug").map(::list)
        val signature = fixture
        for (pkg in listOf(
            "com.android.chrome", "com.sec.android.app.sbrowser", "com.naver.whale", "com.microsoft.emmx", "org.mozilla.firefox",
            "com.brave.browser", "com.opera.browser", "com.vivaldi.browser", "com.duckduckgo.mobile.android"
        )) {
            for (trusted in lists) assertNull(pkg, trusted.verify(caller(pkg, signature), "example.test"))
        }
    }

    @Test fun playServicesPackageWithAnotherSignatureIsRejected() {
        for (variant in listOf("main", "debug")) {
            for (signature in listOf(fixture, Signature(byteArrayOf(1, 2, 3)))) {
                assertNull(list(variant).verify(caller("com.google.android.gms", signature), "example.test"))
            }
        }
    }

    @Test fun publicTestCertificateCannotRequestRealAccountsEvenOnDebug() {
        val debug = list("debug")
        for (rp in listOf("example.com", "kiyo.test.example", "notkiyo.test")) {
            assertNull(debug.verify(caller(testPackage, fixture, "https://login.$rp"), rp))
        }
        assertNull(debug.verify(caller(testPackage, fixture, "https://example.com"), "kiyo.test"))
        assertNotNull(debug.verify(caller(testPackage, fixture, "https://login.accounts.kiyo.test"), "accounts.kiyo.test"))
    }

    @Test fun httpsHostAndRpMustBeEqualOrOnAnExplicitLabelBoundary() {
        assertEquals("login.example.test", TrustedCallers.matchOrigin(origin, null)?.rpId)
        assertEquals("example.test", TrustedCallers.matchOrigin("https://login.example.test:8443", "EXAMPLE.TEST")?.rpId)
        assertNotNull(TrustedCallers.matchOrigin("https://localhost:8443", "localhost"))
        for (value in listOf("http://example.test", "https://example.test.bad.test", "https://notexample.test",
            "https://example.test@other.test", "https://user@example.test", "https://example.test/a",
            "https://example.test?x", "https://example.test#x", "https://example.test:65536", "android:apk-key-hash:dummy")) {
            assertNull(value, TrustedCallers.matchOrigin(value, "example.test"))
        }
        for (bad in listOf("", "test", ".example.test", "example.test:443", "example.test/", "example..test")) {
            assertNull(bad, TrustedCallers.matchOrigin(origin, bad))
        }
    }
}
