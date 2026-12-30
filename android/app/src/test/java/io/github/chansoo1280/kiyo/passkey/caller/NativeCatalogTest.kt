package io.github.chansoo1280.kiyo.passkey.caller

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.time.LocalDate

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [33])
class NativeCatalogTest {
    private val date = LocalDate.parse("2026-12-30")
    private fun source(variant: String, name: String): String {
        val file = "src/$variant/res/raw/$name.json"
        return listOf(File(file), File("app", file), File("android/app", file)).first { it.isFile }.readText()
    }
    private fun bytes(hex: String) = hex.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
    private val raw = source("main", "passkey_native_callers")
    private val expected = setOf("com.nhn.android.search", "com.naver.labs.translator", "com.nhn.android.navercafe",
        "com.naverfin.payapp", "com.nhn.android.webtoon", "com.kakao.talk", "com.coupang.mobile", "com.coupang.mobile.eats",
        "com.elevenst", "com.discord", "com.amazon.mShop.android.shopping", "com.dropbox.android", "com.linkedin.android")

    @Test fun catalogHasOnlyApprovedPackagesAndAllExactRelationsAcceptTheCurrentVerifiedSigner() {
        val catalog = requireNotNull(NativeCatalog.parse(raw))
        val entries = JSONObject(raw).getJSONArray("entries")
        val actual = mutableSetOf<String>()
        for (i in 0 until entries.length()) {
            val row = entries.getJSONObject(i)
            val pkg = row.getString("packageName")
            assertTrue(actual.add(pkg))
            val signer = bytes(row.getString("sha256"))
            val rel = row.getJSONArray("associations")
            for (j in 0 until rel.length()) {
                val rp = rel.getJSONObject(j).getString("rpId")
                val site = requireNotNull(catalog.verify(pkg, signer, rp, date))
                assertEquals(rp, site.rpId)
                assertEquals(pkg, site.native?.packageName)
                assertTrue(site.origin.startsWith("android:apk-key-hash:"))
                assertNull(catalog.verify(pkg, ByteArray(32), rp, date))
                assertNull(catalog.verify("$pkg.test", signer, rp, date))
                assertNull(catalog.verify(pkg, signer, "sub.$rp", date))
                assertNull(catalog.verify(pkg, signer, "$rp.other", date))
                assertNull(catalog.verify(pkg, signer, rp.uppercase(), date))
                assertNull(catalog.verify(pkg, signer, rp, date.minusDays(1)))
                assertNull(catalog.verify(pkg, signer, rp, date.plusDays(181)))
            }
        }
        assertEquals(expected, actual)
        assertEquals((0 until entries.length()).map { entries.getJSONObject(it).getString("name") }, catalog.appNames)
        assertEquals(0, JSONObject(source("main", "passkey_native_test_callers")).getJSONArray("entries").length())
    }

    @Test fun rootDomainAndWwwStaySeparateAndUnverifiedAlternativeCertificateIsNotAccepted() {
        val catalog = requireNotNull(NativeCatalog.parse(raw))
        val naver = bytes("0b8b8523bb4aeffa346e4bdd4fbf7d193450569aa14aaad4adfd94a3f7b227bb")
        val amazon2 = bytes("7cac391937981b6134bdce1fd9834c253181f5abf91ded6078210d0f91ace360")
        assertNotNull(catalog.verify("com.nhn.android.search", naver, "naver.com", date))
        assertNotNull(catalog.verify("com.nhn.android.search", naver, "nid.naver.com", date))
        assertNull(catalog.verify("com.nhn.android.search", naver, "www.naver.com", date))
        assertNull(catalog.verify("com.nhn.android.search", naver, null, date))
        assertNull(catalog.verify("com.amazon.mShop.android.shopping", amazon2, "www.amazon.com", date))
        assertNull(catalog.verify("com.naverfin.payapp", bytes("89665e8ddb5a9b270c527fdea90d2a7071affa6624c3cd341f144d15c4f49647"), "naver.com", date))
    }

    @Test fun reportedExpiryMatchesTheLastDayRequestsAreAccepted() {
        val catalog = requireNotNull(NativeCatalog.parse(raw))
        val signer = bytes("0b8b8523bb4aeffa346e4bdd4fbf7d193450569aa14aaad4adfd94a3f7b227bb")
        val last = catalog.expiresAt
        assertEquals(LocalDate.parse(JSONObject(raw).getString("expiresAt")), last)
        assertFalse(catalog.expiredOn(last))
        assertNotNull(catalog.verify("com.nhn.android.search", signer, "naver.com", last))
        assertTrue(catalog.expiredOn(last.plusDays(1)))
        assertNull(catalog.verify("com.nhn.android.search", signer, "naver.com", last.plusDays(1)))
    }

    @Test fun malformedProvenanceDatesOrRelationCannotBeParsed() {
        assertNull(NativeCatalog.parse(raw.replace("get_login_creds", "get_login_creds_fake")))
        assertNull(NativeCatalog.parse(raw.replace("https://naver.com/", "http://naver.com/")))
        assertNull(NativeCatalog.parse(raw.replace("2027-06-28", "2028-06-28")))
        assertNull(NativeCatalog.parse(raw.replace("\"schemaVersion\": 1", "\"schemaVersion\": 2")))
    }
}
