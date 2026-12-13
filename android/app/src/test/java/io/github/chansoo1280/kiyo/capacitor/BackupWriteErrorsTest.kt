package io.github.chansoo1280.kiyo.capacitor

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class BackupWriteErrorsTest {
    @Test
    fun `ENOSPC 쓰기 실패는 공간 부족으로 본다`() {
        assertTrue(isNoSpaceError(IOException("write failed: ENOSPC (No space left on device)")))
    }

    @Test
    fun `원인 안쪽의 공간 부족도 찾는다`() {
        val wrapped = IllegalStateException("copy failed", IOException("No space left on device"))
        assertTrue(isNoSpaceError(wrapped))
    }

    @Test
    fun `그 밖의 쓰기 실패는 공간 부족이 아니다`() {
        assertFalse(isNoSpaceError(IOException("Broken pipe")))
        assertFalse(isNoSpaceError(IllegalStateException(null as String?)))
    }
}
