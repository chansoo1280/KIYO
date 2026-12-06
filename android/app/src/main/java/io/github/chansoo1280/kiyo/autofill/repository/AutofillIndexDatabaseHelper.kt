package io.github.chansoo1280.kiyo.autofill.repository

import android.content.Context
import android.util.Log
import net.zetetic.database.sqlcipher.SQLiteDatabase

class AutofillIndexDatabaseHelper(
    private val context: Context,
    private val encryptionKey: ByteArray
) {

    companion object {
        private const val DATABASE_NAME = "kiyo_autofill_index.db"
        private const val DATABASE_VERSION = 1
        private const val TAG = "AutofillIndexDatabaseHelper"

        const val TABLE_INDEX = "autofill_index"
        const val COLUMN_ID = "_id"
        const val COLUMN_ACCOUNT_ID = "account_id"
        const val COLUMN_DOMAIN = "domain"
        const val COLUMN_PACKAGE_NAMES = "package_names"
        const val COLUMN_UPDATED_AT = "updated_at"
    }

    private var database: SQLiteDatabase? = null

    fun getReadableDatabase(): SQLiteDatabase {
        return getDatabase(SQLiteDatabase.OPEN_READONLY)
    }

    fun getWritableDatabase(): SQLiteDatabase {
        return getDatabase(SQLiteDatabase.OPEN_READWRITE)
    }

    private fun getDatabase(flags: Int): SQLiteDatabase {
        val db = database
        if (db != null && db.isOpen) {
            return db
        }

        val dbFile = context.getDatabasePath(DATABASE_NAME)
        dbFile.parentFile?.mkdirs()

        // 결정: docs/decisions/0001-sqlcipher-no-hook.md
        val newDb = SQLiteDatabase.openOrCreateDatabase(
            dbFile,
            encryptionKey,
            null,
            null
        )

        database = newDb

        val cursor = newDb.rawQuery("PRAGMA user_version", null)
        var version = 0
        if (cursor.moveToFirst()) {
            version = cursor.getInt(0)
        }
        cursor.close()

        when {
            version == 0 -> {
                onCreate(newDb)
                newDb.execSQL("PRAGMA user_version = $DATABASE_VERSION")
            }
            version < DATABASE_VERSION -> {
                onUpgrade(newDb, version, DATABASE_VERSION)
                newDb.execSQL("PRAGMA user_version = $DATABASE_VERSION")
            }
        }

        return newDb
    }

    fun close() {
        database?.close()
        database = null
    }

    private fun onCreate(db: SQLiteDatabase) {
        val createTableSql = """
            CREATE TABLE $TABLE_INDEX (
                $COLUMN_ID INTEGER PRIMARY KEY AUTOINCREMENT,
                $COLUMN_ACCOUNT_ID INTEGER NOT NULL,
                $COLUMN_DOMAIN TEXT NOT NULL DEFAULT '',
                $COLUMN_PACKAGE_NAMES TEXT NOT NULL DEFAULT '[]',
                $COLUMN_UPDATED_AT INTEGER NOT NULL,
                UNIQUE($COLUMN_ACCOUNT_ID)
            )
        """.trimIndent()

        db.execSQL(createTableSql)
        Log.d(TAG, "Independent index database created (SQLCipher + INDEX_KEY, non-auth)")
    }

    private fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        Log.w(TAG, "Upgrading index database from $oldVersion to $newVersion")
        db.execSQL("DROP TABLE IF EXISTS $TABLE_INDEX")
        onCreate(db)
    }
}