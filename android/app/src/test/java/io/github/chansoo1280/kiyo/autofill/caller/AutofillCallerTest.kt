package io.github.chansoo1280.kiyo.autofill.caller

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AutofillCallerTest {

    @Test
    fun `web domain from a trusted browser is kept`() {
        val caller = AutofillCaller.resolve("com.android.chrome", "mybank.com")

        assertEquals("com.android.chrome", caller?.packageName)
        assertEquals("mybank.com", caller?.webDomain)
    }

    @Test
    fun `web domain reported by a non-browser app is dropped`() {
        val caller = AutofillCaller.resolve("com.evil.app", "mybank.com")

        assertEquals("com.evil.app", caller?.packageName)
        assertNull(caller?.webDomain)
    }

    @Test
    fun `blank web domain from a browser is dropped`() {
        assertNull(AutofillCaller.resolve("com.sec.android.app.sbrowser", "  ")?.webDomain)
    }

    @Test
    fun `missing or blank activity package gives no caller`() {
        assertNull(AutofillCaller.resolve(null, "mybank.com"))
        assertNull(AutofillCaller.resolve("", "mybank.com"))
    }

    @Test
    fun `KIYO itself and android system packages give no caller`() {
        assertNull(AutofillCaller.resolve("io.github.chansoo1280.kiyo", null))
        assertNull(AutofillCaller.resolve("android", null))
        assertNull(AutofillCaller.resolve("android.autofillservice.cts", null))
    }

    @Test
    fun `KIYO build with a suffixed app id gives no caller for its own screens`() {
        val suffixed = "io.github.chansoo1280.kiyo.devicechecks"

        assertNull(AutofillCaller.resolve(suffixed, null, selfPackage = suffixed))
        assertEquals("com.example.app", AutofillCaller.resolve("com.example.app", null, selfPackage = suffixed)?.packageName)
    }

    @Test
    fun `browser look-alike package is not trusted`() {
        assertNull(AutofillCaller.resolve("com.android.chrome.fake", "mybank.com")?.webDomain)
    }
}
