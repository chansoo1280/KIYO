package io.github.chansoo1280.kiyo.capacitor

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import com.getcapacitor.Bridge
import com.getcapacitor.JSObject
import com.getcapacitor.PluginCall
import io.mockk.every
import io.mockk.mockk
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE)
class KiyoFileIoContractTest {
    private val uri = Uri.parse("content://fixture/document")

    private class Response {
        val complete = CountDownLatch(1)
        var result: JSObject? = null
        var rejected = false
        val call = mockk<PluginCall>(relaxed = true)

        init {
            every { call.resolve(any<JSObject>()) } answers {
                result = firstArg()
                complete.countDown()
            }
            every { call.reject(any<String>()) } answers {
                rejected = true
                complete.countDown()
            }
        }

        fun success(): Boolean {
            assertTrue("mock document boundary did not complete", complete.await(5, TimeUnit.SECONDS))
            return !rejected && result?.optBoolean("success", false) == true
        }
    }

    private fun plugin(resolver: ContentResolver): KiyoFilePlugin {
        val context = mockk<Context>()
        every { context.contentResolver } returns resolver
        val bridge = mockk<Bridge>()
        every { bridge.context } returns context
        return KiyoFilePlugin().also { it.setBridge(bridge) }
    }

    private fun documentCallback(plugin: KiyoFilePlugin, field: String, callback: String, response: Response) {
        KiyoFilePlugin::class.java.getDeclaredField(field).apply {
            isAccessible = true
            set(plugin, response.call)
        }
        KiyoFilePlugin::class.java.getDeclaredMethod(callback, Uri::class.java).apply {
            isAccessible = true
            invoke(plugin, uri)
        }
    }

    @Test
    fun `missing output stream must not report a saved file`() {
        val resolver = mockk<ContentResolver>()
        every { resolver.openOutputStream(uri, "wt") } returns null
        val response = Response()
        every { response.call.getString("data") } returns "{}"
        documentCallback(plugin(resolver), "pendingSaveCall", "handleCreateDocumentResult", response)

        assertFalse("save succeeded with no output stream", response.success())
    }

    @Test
    fun `successful output stream is written and reported successful`() {
        val resolver = mockk<ContentResolver>()
        val sink = ByteArrayOutputStream()
        every { resolver.openOutputStream(uri, "wt") } returns sink
        val response = Response()
        every { response.call.getString("data") } returns """{"fixture":true}"""
        documentCallback(plugin(resolver), "pendingSaveCall", "handleCreateDocumentResult", response)

        assertTrue(response.success())
        assertEquals("""{"fixture":true}""", sink.toString("UTF-8"))
    }

    @Test
    fun `missing input stream must not report an opened file`() {
        val resolver = mockk<ContentResolver>()
        every { resolver.openInputStream(uri) } returns null
        val response = Response()
        documentCallback(plugin(resolver), "pendingOpenCall", "handleOpenDocumentResult", response)

        assertFalse("open succeeded with no input stream", response.success())
    }

    @Test
    fun `missing input stream must not report a successful readFromUri`() {
        val resolver = mockk<ContentResolver>()
        every { resolver.openInputStream(uri) } returns null
        val response = Response()
        every { response.call.getString("uri") } returns uri.toString()
        plugin(resolver).readFromUri(response.call)

        assertFalse("readFromUri succeeded with no input stream", response.success())
    }

    @Test
    fun `readFromUri returns the actual contents of a readable document`() {
        val resolver = mockk<ContentResolver>()
        every { resolver.openInputStream(uri) } returns ByteArrayInputStream("fixture".toByteArray())
        val response = Response()
        every { response.call.getString("uri") } returns uri.toString()
        plugin(resolver).readFromUri(response.call)

        assertTrue(response.success())
        assertEquals("fixture", response.result?.optString("data"))
    }
}
