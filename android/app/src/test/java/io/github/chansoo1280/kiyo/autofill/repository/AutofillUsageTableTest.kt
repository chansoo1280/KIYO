package io.github.chansoo1280.kiyo.autofill.repository

import android.content.Context
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory
import androidx.test.core.app.ApplicationProvider
import io.github.chansoo1280.kiyo.autofill.repository.AutofillUsageTable.Usage
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [34])
class AutofillUsageTableTest {

    private val context: Context = ApplicationProvider.getApplicationContext()
    private val helper = FrameworkSQLiteOpenHelperFactory().create(
        SupportSQLiteOpenHelper.Configuration.builder(context)
            .callback(object : SupportSQLiteOpenHelper.Callback(1) {
                override fun onCreate(db: SupportSQLiteDatabase) = Unit
                override fun onUpgrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit
            })
            .build()
    )
    private val db = helper.writableDatabase.apply { version = 0 }

    @After
    fun close() = helper.close()

    private fun createVersion1() {
        db.execSQL(
            """
            CREATE TABLE autofill_index (
                _id INTEGER PRIMARY KEY AUTOINCREMENT,
                account_id INTEGER NOT NULL,
                domain TEXT NOT NULL DEFAULT '',
                package_names TEXT NOT NULL DEFAULT '[]',
                updated_at INTEGER NOT NULL,
                UNIQUE(account_id)
            )
            """.trimIndent()
        )
        db.version = 1
    }

    private fun sync(vararg accounts: Pair<Long, String?>) {
        db.execSQL("DELETE FROM autofill_index")
        accounts.forEach { (id, key) ->
            db.execSQL(
                "INSERT INTO autofill_index (account_id, account_key, updated_at) VALUES (?, ?, 1)",
                arrayOf<Any?>(id, key),
            )
        }
        AutofillUsageTable(db).removeUnknownAccounts()
    }

    private fun usageOf(vararg ids: Long) = AutofillUsageTable(db).findByAccountIds(ids.toList())

    @Test
    fun `upgrading keeps the matching rows`() {
        createVersion1()
        db.execSQL("INSERT INTO autofill_index (account_id, domain, updated_at) VALUES (4, 'a.test', 1)")

        AutofillIndexSchema.prepare(db)
        AutofillIndexSchema.prepare(db)

        assertEquals(AutofillIndexSchema.VERSION, db.version)
        db.query("SELECT account_id, domain, account_key FROM autofill_index").use { c ->
            assertEquals(1, c.count)
            c.moveToFirst()
            assertEquals(4L, c.getLong(0))
            assertEquals("a.test", c.getString(1))
            assertEquals(null, c.getString(2))
        }
        assertEquals(emptyMap<Long, Usage>(), usageOf(4))
    }

    @Test
    fun `the later time is kept`() {
        AutofillIndexSchema.prepare(db)
        sync(1L to "1:100", 2L to "2:100")

        listOf(5L, 5L, 3L).forEach { AutofillUsageTable(db).markUsed("1:100", it) }
        assertEquals(mapOf(1L to Usage("1:100", 5), 2L to Usage("2:100", null)), usageOf(1, 2))

        AutofillUsageTable(db).markUsed("1:100", 9)
        assertEquals(Usage("1:100", 9), usageOf(1)[1])
    }

    @Test
    fun `usage follows the account through a sync that changes the row id`() {
        AutofillIndexSchema.prepare(db)
        sync(1L to "1:100", 2L to "2:100")
        AutofillUsageTable(db).markUsed("1:100", 5)

        sync(11L to "1:100", 12L to "2:100", 13L to null)

        assertEquals(mapOf(11L to Usage("1:100", 5), 12L to Usage("2:100", null)), usageOf(11, 12, 13))
    }

    @Test
    fun `usage is deleted with the account and does not move to another vault`() {
        AutofillIndexSchema.prepare(db)
        sync(1L to "1:100")
        AutofillUsageTable(db).markUsed("1:100", 5)

        sync(2L to "1:200")
        assertEquals(mapOf(2L to Usage("1:200", null)), usageOf(2))

        sync()
        db.query("SELECT COUNT(*) FROM autofill_usage").use { c ->
            c.moveToFirst()
            assertEquals(0, c.getInt(0))
        }
    }

    @Test
    fun `a pick reported after the account was removed is ignored`() {
        AutofillIndexSchema.prepare(db)
        sync(1L to "1:100")
        sync()

        AutofillUsageTable(db).markUsed("1:100", 5)
        sync(1L to "1:100")

        assertEquals(mapOf(1L to Usage("1:100", null)), usageOf(1))
    }
}
