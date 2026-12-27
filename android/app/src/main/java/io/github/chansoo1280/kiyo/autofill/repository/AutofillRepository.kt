package io.github.chansoo1280.kiyo.autofill.repository

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.util.Log
import android.util.Pair

import io.github.chansoo1280.kiyo.security.DatabaseKeyManager

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

import kotlin.jvm.JvmField
import kotlin.jvm.JvmStatic
import kotlin.jvm.JvmOverloads

import org.json.JSONArray
import org.json.JSONObject

import java.util.concurrent.ExecutionException
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit
import net.zetetic.database.sqlcipher.SQLiteDatabase as SQLCipherDatabase

class AutofillRepository internal constructor(
    private val context: Context,
    private val dbHelper: AutofillDatabaseHelper?,
    private val indexDbHelper: AutofillIndexDatabaseHelper? = null
) {
    private val executor: ExecutorService = Executors.newSingleThreadExecutor()
    private val accountMapper = AccountMapper()
    private val domainMatcher = DomainMatcher()

    companion object {
        private const val TAG = "AutofillRepository"

        @JvmStatic
        fun create(context: Context, dbKey: ByteArray, indexKey: ByteArray): AutofillRepository {
            val helper = AutofillDatabaseHelper(context, dbKey)
            val indexHelper = AutofillIndexDatabaseHelper(context, indexKey)
            Log.d(TAG, "Repository created with index helper (production path)")
            return AutofillRepository(context, helper, indexHelper)
        }

        @JvmStatic
        fun create(context: Context, dbKey: ByteArray): AutofillRepository {
            val helper = AutofillDatabaseHelper(context, dbKey)
            return AutofillRepository(context, helper)
        }

        @JvmStatic
        fun createForIndexOnly(context: Context, indexKey: ByteArray): AutofillRepository {
            val indexHelper = AutofillIndexDatabaseHelper(context, indexKey)
            return AutofillRepository(context, null, indexHelper)
        }

        @Deprecated(
            message = "Use create(context, dbKey, indexKey) for production. Index DB required for suppression flow.",
            replaceWith = ReplaceWith("create(context, DatabaseKeyManager.getKey(context).encoded, DatabaseKeyManager.getIndexKey(context))")
        )
        @JvmStatic
        suspend fun create(context: Context): AutofillRepository = withContext(Dispatchers.IO) {
            val encryptionKey = DatabaseKeyManager.getKey(context).encoded
            val dbHelper = AutofillDatabaseHelper(context, encryptionKey)
            AutofillRepository(context, dbHelper)
        }
    }

    data class AutofillAccount(
        @JvmField val id: Long = -1,
        @JvmField val username: String,
        @JvmField val password: String,
        @JvmField val title: String? = null,
        @JvmField val packageNames: List<String> = emptyList(),
        @JvmField val appName: String? = null,
        @JvmField val domain: String? = null,
        @JvmField val createdAt: Long = System.currentTimeMillis(),
        @JvmField val updatedAt: Long = System.currentTimeMillis(),
        @JvmField val favorite: Boolean = false,
        @JvmField val accountKey: String? = null,
        @JvmField val lastUsedAt: Long? = null,
    ) {
        fun hasPackageName(packageName: String): Boolean {
            return packageNames.contains(packageName)
        }

        fun addPackageName(newPackageName: String): AutofillAccount {
            val currentNames = packageNames.toMutableList()
            if (currentNames.contains(newPackageName)) {
                return this
            }
            currentNames.add(newPackageName)
            return copy(packageNames = currentNames, updatedAt = System.currentTimeMillis())
        }

        fun packageNamesToJson(): String? {
            return if (packageNames.isNotEmpty()) {
                JSONArray(packageNames).toString()
            } else {
                null
            }
        }
    }

    fun insertAccount(account: AutofillAccount): Long {
        return executor.submit<Long> {
            val db = dbHelper!!.getWritableDatabase()
            val values = accountToContentValues(account)
            val id = db.insert(AutofillDatabaseHelper.TABLE_ACCOUNTS, null, values)
            Log.d(TAG, "Inserted account with id: $id")
            id
        }.get()
    }

    fun updateAccount(account: AutofillAccount): Int {
        return executor.submit<Int> { updateAccountRow(account) }.get()
    }

    private fun updateAccountRow(account: AutofillAccount): Int {
        val count = dbHelper!!.getWritableDatabase().update(
            AutofillDatabaseHelper.TABLE_ACCOUNTS,
            accountToContentValues(account),
            "${AutofillDatabaseHelper.COLUMN_ID} = ?",
            arrayOf(account.id.toString())
        )
        Log.d(TAG, "Updated $count account(s) with id: ${account.id}")
        return count
    }

    fun deleteAccount(id: Long): Int {
        return executor.submit<Int> {
            val db = dbHelper!!.getWritableDatabase()
            val count = db.delete(
                AutofillDatabaseHelper.TABLE_ACCOUNTS,
                "${AutofillDatabaseHelper.COLUMN_ID} = ?",
                arrayOf(id.toString())
            )
            Log.d(TAG, "Deleted $count account(s) with id: $id")
            count
        }.get()
    }

    fun findMatchingAccounts(domain: String?): List<AutofillAccount> {
        return executor.submit<List<AutofillAccount>> {
            domainMatcher.findMatchingAccounts(dbHelper!!.getReadableDatabase(), domain)
        }.get()
    }

    fun searchByUsername(query: String): List<AutofillAccount> {
        return executor.submit<List<AutofillAccount>> {
            domainMatcher.searchByUsername(dbHelper!!.getReadableDatabase(), query)
        }.get()
    }

    fun findByPackageName(packageName: String): List<AutofillAccount> {
        return executor.submit<List<AutofillAccount>> {
            domainMatcher.findByPackageName(dbHelper!!.getReadableDatabase(), packageName)
        }.get()
    }

    fun findByDomain(domain: String): List<AutofillAccount> {
        return executor.submit<List<AutofillAccount>> {
            domainMatcher.findByDomain(dbHelper!!.getReadableDatabase(), domain)
        }.get()
    }

    fun getAllAccounts(): List<AutofillAccount> {
        return executor.submit<List<AutofillAccount>> {
            domainMatcher.getAllAccounts(dbHelper!!.getReadableDatabase())
        }.get()
    }

    fun getFavoriteAccounts(): List<AutofillAccount> {
        return executor.submit<List<AutofillAccount>> {
            domainMatcher.getFavoriteAccounts(dbHelper!!.getReadableDatabase())
        }.get()
    }

    fun toggleFavorite(id: Long): Boolean {
        return executor.submit<Boolean> {
            val account = readAccountRow(id)
            if (account == null) return@submit false

            val updated = account.copy(favorite = !account.favorite, updatedAt = System.currentTimeMillis())
            updateAccountRow(updated) > 0
        }.get()
    }

    fun getAccountById(id: Long): AutofillAccount? {
        return executor.submit<AutofillAccount?> { readAccountRow(id) }.get()
    }

    private fun readAccountRow(id: Long): AutofillAccount? {
        val cursor = dbHelper!!.getReadableDatabase().query(
            AutofillDatabaseHelper.TABLE_ACCOUNTS,
            null,
            "${AutofillDatabaseHelper.COLUMN_ID} = ?",
            arrayOf(id.toString()),
            null,
            null,
            null,
            "1"
        )
        return cursor.use { c -> if (c.moveToFirst()) accountMapper.fromCursor(c) else null }
    }

    fun addPackageNameToAccount(accountId: Long, packageName: String): Boolean {
        return executor.submit<Boolean> { addPackageNameToRow(accountId, packageName) }.get()
    }

    private fun addPackageNameToRow(accountId: Long, packageName: String): Boolean {
        val account = readAccountRow(accountId)
        if (account == null) {
            Log.w(TAG, "Account not found for id: $accountId")
            return false
        }
        if (account.hasPackageName(packageName)) {
            Log.d(TAG, "Package name already exists for account id=$accountId")
            return false
        }
        return updateAccountRow(account.addPackageName(packageName)) > 0
    }

    fun addPackageNameToAccountByUsername(username: String, packageName: String): Boolean {
        return executor.submit<Boolean> {
            val account = domainMatcher.findByUsername(dbHelper!!.getReadableDatabase(), username)
            if (account == null) {
                Log.w(TAG, "Account not found for username")
                return@submit false
            }
            addPackageNameToRow(account.id, packageName)
        }.get()
    }

    fun syncAccountsFromReact(accountsJson: String): Pair<Int, Int> {
        return executor.submit<Pair<Int, Int>> {
            var syncedCount = 0
            var errorCount = 0

            try {
                val jsonArray = JSONArray(accountsJson)
                val db = dbHelper!!.getWritableDatabase()
                db.beginTransaction()

                try {
                    db.delete(AutofillDatabaseHelper.TABLE_ACCOUNTS, null, null)

                    for (i in 0 until jsonArray.length()) {
                        try {
                            val accountJson = jsonArray.getJSONObject(i)
                            val autofillAccount = accountMapper.parseReactAccount(accountJson)
                            if (autofillAccount != null) {
                                val values = accountToContentValues(autofillAccount)
                                val id = db.insert(AutofillDatabaseHelper.TABLE_ACCOUNTS, null, values)
                                if (id != -1L) {
                                    syncedCount++
                                } else {
                                    errorCount++
                                }
                            }
                        } catch (e: Exception) {
                            Log.e(TAG, "Error syncing account at index $i", e)
                            errorCount++
                        }
                    }

                    db.setTransactionSuccessful()
                } finally {
                    db.endTransaction()
                }

                Log.d(TAG, "Sync completed: synced=$syncedCount, errors=$errorCount")
            } catch (e: Exception) {
                Log.e(TAG, "Failed to parse accounts JSON", e)
                errorCount++
            }

            Pair(syncedCount, errorCount)
        }.get()
    }

    data class SyncOutcome(
        val syncedCount: Int,
        val errorCount: Int,
        val failedIds: List<Long> = emptyList(),
    )

    fun syncAndRebuildIndex(accountsJson: String): SyncOutcome {
        return executor.submit<SyncOutcome> {
            val failedIds = mutableListOf<Long>()
            val syncedAccounts = mutableListOf<AutofillAccount>()
            var errorCount = 0

            try {
                val jsonArray = JSONArray(accountsJson)
                val db = dbHelper!!.getWritableDatabase()
                db.beginTransaction()

                try {
                    db.delete(AutofillDatabaseHelper.TABLE_ACCOUNTS, null, null)

                    for (i in 0 until jsonArray.length()) {
                        val accountJson = jsonArray.optJSONObject(i)
                        val synced = try {
                            accountJson?.let { insertReactAccount(db, it) }
                        } catch (e: Exception) {
                            Log.e(TAG, "Error syncing account at index $i", e)
                            null
                        }
                        if (synced != null) {
                            syncedAccounts.add(synced)
                        } else {
                            errorCount++
                            accountJson?.optLong("id", -1L)?.takeIf { it >= 0 }?.let { failedIds.add(it) }
                        }
                    }

                    db.setTransactionSuccessful()
                } finally {
                    db.endTransaction()
                }
            } catch (e: Exception) {
                Log.e(TAG, "Failed to sync accounts", e)
                return@submit SyncOutcome(syncedCount = 0, errorCount = 1)
            }

            Log.d(TAG, "Sync completed: synced=${syncedAccounts.size}, errors=$errorCount")
            try {
                replaceIndexRows(syncedAccounts)
            } catch (e: Exception) {
                Log.e(TAG, "Index rebuild failed", e)
                return@submit SyncOutcome(syncedCount = 0, errorCount = 1)
            }

            SyncOutcome(syncedAccounts.size, errorCount, failedIds)
        }.get()
    }

    private fun insertReactAccount(db: SQLCipherDatabase, json: JSONObject): AutofillAccount? {
        val account = accountMapper.parseReactAccount(json) ?: return null
        val id = db.insert(AutofillDatabaseHelper.TABLE_ACCOUNTS, null, accountToContentValues(account))
        return if (id != -1L) account.copy(id = id) else null
    }

    private fun accountToContentValues(account: AutofillAccount): ContentValues {
        val values = ContentValues()
        values.put(AutofillDatabaseHelper.COLUMN_USERNAME, account.username)
        values.put(AutofillDatabaseHelper.COLUMN_PASSWORD, account.password)
        values.put(AutofillDatabaseHelper.COLUMN_TITLE, account.title)
        values.put(AutofillDatabaseHelper.COLUMN_PACKAGE_NAMES, account.packageNamesToJson())
        values.put(AutofillDatabaseHelper.COLUMN_APP_NAME, account.appName)
        values.put(AutofillDatabaseHelper.COLUMN_DOMAIN, account.domain)
        values.put(AutofillDatabaseHelper.COLUMN_CREATED_AT, account.createdAt)
        values.put(AutofillDatabaseHelper.COLUMN_UPDATED_AT, account.updatedAt)
        values.put(AutofillDatabaseHelper.COLUMN_FAVORITE, if (account.favorite) 1 else 0)
        return values
    }

    fun getAccountCount(): Int {
        return executor.submit<Int> {
            val db = dbHelper!!.getReadableDatabase()
            val cursor = db.rawQuery("SELECT COUNT(*) FROM ${AutofillDatabaseHelper.TABLE_ACCOUNTS}", null)
            cursor.use { c ->
                if (c.moveToFirst()) c.getInt(0) else 0
            }
        }.get()
    }

    fun deleteAllAccounts(): Int {
        return executor.submit<Int> {
            val db = dbHelper!!.getWritableDatabase()
            db.delete(AutofillDatabaseHelper.TABLE_ACCOUNTS, null, null)
        }.get()
    }

    fun close() {
        executor.shutdown()
        try {
            if (!executor.awaitTermination(5, TimeUnit.SECONDS)) {
                executor.shutdownNow()
            }
        } catch (e: InterruptedException) {
            executor.shutdownNow()
            Thread.currentThread().interrupt()
        } finally {
            dbHelper?.close()
            indexDbHelper?.close()
        }
    }

    fun findMatchingAccountIdsByIndex(domain: String?, packageNames: List<String>): List<Long> {
        val helper = indexDbHelper ?: return emptyList()
        return executor.submit<List<Long>> {
            val indexDb = helper.getReadableDatabase()
            val cursor = indexDb.query(
                AutofillIndexSchema.TABLE_INDEX,
                arrayOf(
                    AutofillIndexSchema.COLUMN_ACCOUNT_ID,
                    AutofillIndexSchema.COLUMN_DOMAIN,
                    AutofillIndexSchema.COLUMN_PACKAGE_NAMES
                ),
                null, null, null, null, null
            )
            val matchingIds = mutableListOf<Long>()
            cursor.use { c ->
                while (c.moveToNext()) {
                    val accountId = c.getLong(c.getColumnIndexOrThrow(AutofillIndexSchema.COLUMN_ACCOUNT_ID))
                    val storedDomain = c.getString(c.getColumnIndexOrThrow(AutofillIndexSchema.COLUMN_DOMAIN)) ?: ""
                    val storedPkgJson = c.getString(c.getColumnIndexOrThrow(AutofillIndexSchema.COLUMN_PACKAGE_NAMES)) ?: "[]"

                    if (domainMatcher.matchesDomain(storedDomain, domain) ||
                        domainMatcher.matchesPackage(storedPkgJson, packageNames)) {
                        matchingIds.add(accountId)
                    }
                }
            }
            Log.d(TAG, "Index matched ${matchingIds.size} account IDs for domain='$domain', packages=$packageNames")
            matchingIds
        }.get()
    }

    fun getAccountsByIds(ids: List<Long>): List<AutofillAccount> {
        if (ids.isEmpty()) return emptyList()
        return executor.submit<List<AutofillAccount>> {
            val db = dbHelper!!.getReadableDatabase()
            val placeholders = ids.joinToString(",") { "?" }
            val cursor = db.rawQuery(
                "SELECT * FROM ${AutofillDatabaseHelper.TABLE_ACCOUNTS} WHERE ${AutofillDatabaseHelper.COLUMN_ID} IN ($placeholders)",
                ids.map { it.toString() }.toTypedArray()
            )
            val results = mutableListOf<AutofillAccount>()
            cursor.use { c ->
                while (c.moveToNext()) {
                    accountMapper.fromCursor(c)?.let { results.add(it) }
                }
            }
            Log.d(TAG, "getAccountsByIds: requested=${ids.size}, returned=${results.size}")
            withUsage(results)
        }.get()
    }

    private fun withUsage(accounts: List<AutofillAccount>): List<AutofillAccount> {
        val helper = indexDbHelper ?: return accounts
        val usages = try {
            AutofillUsageTable(helper.getReadableDatabase()).findByAccountIds(accounts.map { it.id })
        } catch (e: Exception) {
            Log.w(TAG, "Failed to read suggestion usage", e)
            return accounts
        }
        return accounts.map { account ->
            usages[account.id]?.let { account.copy(accountKey = it.accountKey, lastUsedAt = it.usedAt) } ?: account
        }
    }

    fun markUsed(accountKey: String, usedAt: Long) {
        val helper = indexDbHelper ?: return
        executor.submit { AutofillUsageTable(helper.getWritableDatabase()).markUsed(accountKey, usedAt) }.get()
    }

    fun syncIndexTable(accountId: Long, account: AutofillAccount) {
        val helper = indexDbHelper ?: return
        executor.submit {
            val indexDb = helper.getWritableDatabase()
            val values = android.content.ContentValues().apply {
                put(AutofillIndexSchema.COLUMN_ACCOUNT_ID, accountId)
                put(AutofillIndexSchema.COLUMN_DOMAIN, account.domain ?: "")
                put(AutofillIndexSchema.COLUMN_PACKAGE_NAMES, account.packageNamesToJson() ?: "[]")
                put(AutofillIndexSchema.COLUMN_ACCOUNT_KEY, account.accountKey)
                put(AutofillIndexSchema.COLUMN_UPDATED_AT, System.currentTimeMillis())
            }
            indexDb.insertWithOnConflict(
                AutofillIndexSchema.TABLE_INDEX,
                null,
                values,
                SQLiteDatabase.CONFLICT_REPLACE
            )
        }.get()
    }

    fun deleteIndexEntry(accountId: Long) {
        val helper = indexDbHelper ?: return
        executor.submit {
            helper.getWritableDatabase().delete(
                AutofillIndexSchema.TABLE_INDEX,
                "${AutofillIndexSchema.COLUMN_ACCOUNT_ID} = ?",
                arrayOf(accountId.toString())
            )
        }.get()
    }

    fun rebuildIndexTable(accounts: List<AutofillAccount>) {
        try {
            executor.submit { replaceIndexRows(accounts) }.get()
        } catch (e: ExecutionException) {
            throw e.cause ?: e
        }
    }

    private fun replaceIndexRows(accounts: List<AutofillAccount>) {
        val helper = indexDbHelper ?: return
        val indexDb = helper.getWritableDatabase()
        indexDb.beginTransaction()
        try {
            indexDb.delete(AutofillIndexSchema.TABLE_INDEX, null, null)
            for (account in accounts) {
                val values = android.content.ContentValues().apply {
                    put(AutofillIndexSchema.COLUMN_ACCOUNT_ID, account.id)
                    put(AutofillIndexSchema.COLUMN_DOMAIN, account.domain ?: "")
                    put(AutofillIndexSchema.COLUMN_PACKAGE_NAMES, account.packageNamesToJson() ?: "[]")
                    put(AutofillIndexSchema.COLUMN_ACCOUNT_KEY, account.accountKey)
                    put(AutofillIndexSchema.COLUMN_UPDATED_AT, System.currentTimeMillis())
                }
                indexDb.insertOrThrow(AutofillIndexSchema.TABLE_INDEX, null, values)
            }
            AutofillUsageTable(indexDb).removeUnknownAccounts()
            indexDb.setTransactionSuccessful()
            Log.d(TAG, "Index table rebuilt with ${accounts.size} entries")
        } finally {
            indexDb.endTransaction()
        }
    }
}