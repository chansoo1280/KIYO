package io.github.chansoo1280.kiyo.capacitor

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UncaughtRejectionTest {
    private val canary = "KIYO_CANARY_secret-vault.json"

    @Test
    fun `오류 이름과 파일 위치만 남긴다`() {
        val result = parseUncaughtRejection(
            "Uncaught (in promise) TypeError: $canary",
            "https://localhost/assets/index-Ab12.js?v=1",
            42,
        )
        assertEquals(UncaughtRejection("TypeError", "index-Ab12.js:42:0"), result)
    }

    @Test
    fun `오류 이름이 아닌 값은 UNKNOWN으로 버린다`() {
        assertEquals("UNKNOWN", parseUncaughtRejection("Uncaught (in promise) mysecretpassword", null, 0)?.kind)
        assertEquals("UNKNOWN", parseUncaughtRejection("Uncaught (in promise) #<Object>", null, 0)?.kind)
        assertEquals("UNKNOWN", parseUncaughtRejection("Uncaught (in promise) $canary", null, 0)?.kind)
        assertEquals("UNKNOWN", parseUncaughtRejection("Uncaught (in promise)", null, 0)?.kind)
        assertEquals("UNKNOWN", parseUncaughtRejection("Uncaught (in promise) 비밀Error: x", null, 0)?.kind)
    }

    @Test
    fun `스크립트 파일이 아닌 위치는 남기지 않는다`() {
        assertNull(parseUncaughtRejection("Uncaught (in promise) Error: x", "https://localhost/accounts", 1)?.frame)
        assertNull(parseUncaughtRejection("Uncaught (in promise) Error: x", "", 1)?.frame)
        assertNull(parseUncaughtRejection("Uncaught (in promise) Error: x", "https://localhost/$canary", 1)?.frame)
        assertNull(parseUncaughtRejection("Uncaught (in promise) Error: x", "https://localhost/a.js", 0)?.frame)
    }

    @Test
    fun `처리 안 된 거부가 아닌 메시지는 무시한다`() {
        assertNull(parseUncaughtRejection("Uncaught TypeError: x", "https://localhost/a.js", 1))
        assertNull(parseUncaughtRejection("PIN verification failed: $canary", "https://localhost/a.js", 1))
        assertNull(parseUncaughtRejection(null, null, 0))
    }
}
