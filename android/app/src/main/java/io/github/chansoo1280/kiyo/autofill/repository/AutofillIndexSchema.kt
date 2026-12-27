package io.github.chansoo1280.kiyo.autofill.repository

import androidx.sqlite.db.SupportSQLiteDatabase

// 참고: docs/specs/data-structure.md
object AutofillIndexSchema {

    const val VERSION = 2

    const val TABLE_INDEX = "autofill_index"
    const val COLUMN_ID = "_id"
    const val COLUMN_ACCOUNT_ID = "account_id"
    const val COLUMN_ACCOUNT_KEY = "account_key"
    const val COLUMN_DOMAIN = "domain"
    const val COLUMN_PACKAGE_NAMES = "package_names"
    const val COLUMN_UPDATED_AT = "updated_at"

    const val TABLE_USAGE = "autofill_usage"
    const val COLUMN_USED_AT = "used_at"

    fun prepare(db: SupportSQLiteDatabase) {
        if (db.version >= VERSION) return
        db.beginTransaction()
        try {
            when (db.version) {
                0 -> {
                    createIndexTable(db)
                    createUsageTable(db)
                }
                1 -> {
                    db.execSQL("ALTER TABLE $TABLE_INDEX ADD COLUMN $COLUMN_ACCOUNT_KEY TEXT")
                    createUsageTable(db)
                }
            }
            if (db.version < VERSION) db.version = VERSION
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    private fun createIndexTable(db: SupportSQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE $TABLE_INDEX (
                $COLUMN_ID INTEGER PRIMARY KEY AUTOINCREMENT,
                $COLUMN_ACCOUNT_ID INTEGER NOT NULL,
                $COLUMN_DOMAIN TEXT NOT NULL DEFAULT '',
                $COLUMN_PACKAGE_NAMES TEXT NOT NULL DEFAULT '[]',
                $COLUMN_UPDATED_AT INTEGER NOT NULL,
                $COLUMN_ACCOUNT_KEY TEXT,
                UNIQUE($COLUMN_ACCOUNT_ID)
            )
            """.trimIndent()
        )
    }

    private fun createUsageTable(db: SupportSQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE $TABLE_USAGE (
                $COLUMN_ACCOUNT_KEY TEXT PRIMARY KEY NOT NULL,
                $COLUMN_USED_AT INTEGER NOT NULL
            )
            """.trimIndent()
        )
    }
}
