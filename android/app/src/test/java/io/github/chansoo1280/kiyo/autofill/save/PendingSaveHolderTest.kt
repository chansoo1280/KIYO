package io.github.chansoo1280.kiyo.autofill.save

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PendingSaveHolderTest {

    private var time = 1_000L
    private val holder = PendingSaveHolder { time }

    private fun save(username: String) = PendingSave(username, "marker-password", null, "com.shop", "Shop")

    @Test
    fun `a request can be taken only once`() {
        val request = save("a")
        holder.put(request)
        time += 60_000

        assertEquals(request.id, holder.status().id)
        val taken = holder.take(request.id)!!
        assertEquals("a", taken.save.username)
        assertEquals(PendingSaveHolder.TTL_MS - 60_000, taken.remainingMs)
        assertNull(holder.take(request.id))
        assertNull(holder.status().id)
    }

    @Test
    fun `a newer request replaces the older one`() {
        val older = save("older")
        val newer = save("newer")
        holder.put(older)
        holder.put(newer)

        assertNull(holder.take(older.id))
        assertEquals("newer", holder.take(newer.id)!!.save.username)
    }

    @Test
    fun `a request expires after five minutes and only the fact remains`() {
        val request = save("a")
        holder.put(request)

        time += PendingSaveHolder.TTL_MS - 1
        assertEquals(request.id, holder.status().id)

        time += 1
        assertNull(holder.take(request.id))
        assertNull(holder.status().id)
        assertTrue(holder.status().expired)

        holder.discard()
        assertFalse(holder.status().expired)
    }

    @Test
    fun `discard removes the request`() {
        val request = save("a")
        holder.put(request)
        holder.discard()

        assertNull(holder.take(request.id))
        assertFalse(holder.status().expired)
    }

    @Test
    fun `text form does not reveal the credentials`() {
        assertFalse(save("marker-user").toString().contains("marker"))
    }
}
