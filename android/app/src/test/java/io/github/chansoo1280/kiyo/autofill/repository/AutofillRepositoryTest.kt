package io.github.chansoo1280.kiyo.autofill.repository

import android.content.ContentValues
import android.content.Context
import android.database.MatrixCursor
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import io.mockk.verifyOrder
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import net.zetetic.database.sqlcipher.SQLiteDatabase
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [34])
class AutofillRepositoryTest {

    private val database = mockk<SQLiteDatabase>(relaxed = true)
    private val indexDatabase = mockk<SQLiteDatabase>(relaxed = true)
    private val helper = mockk<AutofillDatabaseHelper>(relaxed = true) {
        every { getReadableDatabase() } returns database
        every { getWritableDatabase() } returns database
    }
    private val indexHelper = mockk<AutofillIndexDatabaseHelper>(relaxed = true) {
        every { getReadableDatabase() } returns indexDatabase
        every { getWritableDatabase() } returns indexDatabase
    }
    private val repository = AutofillRepository(mockk<Context>(relaxed = true), helper, indexHelper)

    @After
    fun close() {
        repository.close()
    }

    private fun <T> withinSeconds(work: () -> T): T =
        CompletableFuture.supplyAsync { work() }.get(5, TimeUnit.SECONDS)

    private fun storedAccount() {
        every {
            database.query(
                any<String>(), any<Array<String>>(), any<String>(), any<Array<String>>(),
                any<String>(), any<String>(), any<String>(), any<String>(),
            )
        } answers {
            MatrixCursor(
                arrayOf(
                    AutofillDatabaseHelper.COLUMN_ID,
                    AutofillDatabaseHelper.COLUMN_USERNAME,
                    AutofillDatabaseHelper.COLUMN_PASSWORD,
                    AutofillDatabaseHelper.COLUMN_TITLE,
                    AutofillDatabaseHelper.COLUMN_PACKAGE_NAMES,
                    AutofillDatabaseHelper.COLUMN_APP_NAME,
                    AutofillDatabaseHelper.COLUMN_DOMAIN,
                    AutofillDatabaseHelper.COLUMN_CREATED_AT,
                    AutofillDatabaseHelper.COLUMN_UPDATED_AT,
                    AutofillDatabaseHelper.COLUMN_FAVORITE,
                )
            ).apply { addRow(arrayOf<Any?>(1L, "user", "pw", "title", "[]", null, "a.test", 1L, 1L, 0)) }
        }
        every {
            database.update(any<String>(), any<ContentValues>(), any<String>(), any<Array<String>>())
        } returns 1
    }

    private val accountsJson = """
        [{"id":3,"title":"t","domain":"a.test","fields":[
          {"type":"email","value":"me@a.test"},{"type":"password","value":"pw"}]}]
    """.trimIndent()

    @Test
    fun `toggling a favorite finishes`() {
        storedAccount()

        assertTrue(withinSeconds { repository.toggleFavorite(1L) })
    }

    @Test
    fun `adding a package name finishes`() {
        storedAccount()

        assertTrue(withinSeconds { repository.addPackageNameToAccount(1L, "com.example.app") })
    }

    @Test
    fun `sync succeeds only after the index is written`() {
        every { database.insert(any<String>(), any<String>(), any<ContentValues>()) } returns 11L

        val outcome = withinSeconds { repository.syncAndRebuildIndex(accountsJson) }

        assertEquals(AutofillRepository.SyncOutcome(syncedCount = 1, errorCount = 0), outcome)
        verify(exactly = 1) { indexDatabase.setTransactionSuccessful() }
    }

    @Test
    fun `sync fails when the index cannot be written`() {
        every { database.insert(any<String>(), any<String>(), any<ContentValues>()) } returns 11L
        every { indexHelper.getWritableDatabase() } throws IllegalStateException("index write failed")

        val outcome = withinSeconds { repository.syncAndRebuildIndex(accountsJson) }

        assertEquals(AutofillRepository.SyncOutcome(syncedCount = 0, errorCount = 1), outcome)
    }

    @Test
    fun `a failed index row makes the sync fail and rolls the index back`() {
        every { database.insert(any<String>(), any<String>(), any<ContentValues>()) } returns 11L
        every { indexDatabase.insertOrThrow(any(), any(), any()) } throws IllegalStateException("disk full")

        val outcome = withinSeconds { repository.syncAndRebuildIndex(accountsJson) }

        assertEquals(AutofillRepository.SyncOutcome(syncedCount = 0, errorCount = 1), outcome)
        verify(exactly = 0) { indexDatabase.setTransactionSuccessful() }
        verify(exactly = 1) { indexDatabase.endTransaction() }
    }

    @Test
    fun `clearing the index reports the original error`() {
        val failure = IllegalStateException("index write failed")
        every { indexHelper.getWritableDatabase() } throws failure

        assertSame(failure, assertThrows(IllegalStateException::class.java) { repository.rebuildIndexTable(emptyList()) })
    }

    @Test
    fun `close waits for running work before closing the databases`() {
        every { database.insert(any<String>(), any<String>(), any<ContentValues>()) } answers {
            Thread.sleep(300)
            11L
        }
        val sync = CompletableFuture.supplyAsync { repository.syncAndRebuildIndex(accountsJson) }
        verify(timeout = 3000) { database.insert(any<String>(), any<String>(), any<ContentValues>()) }

        repository.close()

        assertEquals(1, sync.get(5, TimeUnit.SECONDS).syncedCount)
        verifyOrder {
            indexDatabase.setTransactionSuccessful()
            indexHelper.close()
        }
    }
}
