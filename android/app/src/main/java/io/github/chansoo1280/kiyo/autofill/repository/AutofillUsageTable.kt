package io.github.chansoo1280.kiyo.autofill.repository

import androidx.sqlite.db.SupportSQLiteDatabase
import io.github.chansoo1280.kiyo.autofill.repository.AutofillIndexSchema.COLUMN_ACCOUNT_ID
import io.github.chansoo1280.kiyo.autofill.repository.AutofillIndexSchema.COLUMN_ACCOUNT_KEY
import io.github.chansoo1280.kiyo.autofill.repository.AutofillIndexSchema.COLUMN_USED_AT
import io.github.chansoo1280.kiyo.autofill.repository.AutofillIndexSchema.TABLE_INDEX
import io.github.chansoo1280.kiyo.autofill.repository.AutofillIndexSchema.TABLE_USAGE

// 참고: docs/specs/019-keyboard-suggestions/plan.md
class AutofillUsageTable(private val db: SupportSQLiteDatabase) {

    data class Usage(val accountKey: String, val usedAt: Long?)

    fun markUsed(accountKey: String, usedAt: Long) {
        db.execSQL(
            """
            INSERT INTO $TABLE_USAGE ($COLUMN_ACCOUNT_KEY, $COLUMN_USED_AT)
            SELECT ?, ? WHERE EXISTS (SELECT 1 FROM $TABLE_INDEX WHERE $COLUMN_ACCOUNT_KEY = ?)
            ON CONFLICT($COLUMN_ACCOUNT_KEY) DO UPDATE SET $COLUMN_USED_AT = excluded.$COLUMN_USED_AT
            WHERE excluded.$COLUMN_USED_AT > $TABLE_USAGE.$COLUMN_USED_AT
            """.trimIndent(),
            arrayOf<Any?>(accountKey, usedAt, accountKey),
        )
    }

    fun removeUnknownAccounts() {
        db.execSQL(
            """
            DELETE FROM $TABLE_USAGE WHERE $COLUMN_ACCOUNT_KEY NOT IN (
                SELECT $COLUMN_ACCOUNT_KEY FROM $TABLE_INDEX WHERE $COLUMN_ACCOUNT_KEY IS NOT NULL
            )
            """.trimIndent()
        )
    }

    fun findByAccountIds(ids: List<Long>): Map<Long, Usage> {
        if (ids.isEmpty()) return emptyMap()
        val cursor = db.query(
            """
            SELECT i.$COLUMN_ACCOUNT_ID, i.$COLUMN_ACCOUNT_KEY, u.$COLUMN_USED_AT
            FROM $TABLE_INDEX i LEFT JOIN $TABLE_USAGE u ON u.$COLUMN_ACCOUNT_KEY = i.$COLUMN_ACCOUNT_KEY
            WHERE i.$COLUMN_ACCOUNT_KEY IS NOT NULL
            AND i.$COLUMN_ACCOUNT_ID IN (${ids.joinToString(",") { "?" }})
            """.trimIndent(),
            ids.toTypedArray<Any?>(),
        )
        return cursor.use { c ->
            buildMap {
                while (c.moveToNext()) {
                    put(c.getLong(0), Usage(c.getString(1), if (c.isNull(2)) null else c.getLong(2)))
                }
            }
        }
    }
}
