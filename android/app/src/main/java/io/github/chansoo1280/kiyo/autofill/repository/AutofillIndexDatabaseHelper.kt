package io.github.chansoo1280.kiyo.autofill.repository

import android.content.Context
import net.zetetic.database.sqlcipher.SQLiteDatabase

class AutofillIndexDatabaseHelper(
    private val context: Context,
    private val encryptionKey: ByteArray
) {

    companion object {
        private const val DATABASE_NAME = "kiyo_autofill_index.db"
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

        try {
            AutofillIndexSchema.prepare(newDb)
        } catch (e: Exception) {
            newDb.close()
            throw e
        }

        database = newDb
        return newDb
    }

    fun close() {
        database?.close()
        database = null
    }
}
