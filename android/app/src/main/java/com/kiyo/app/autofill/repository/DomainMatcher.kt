package com.kiyo.app.autofill.repository

import android.database.Cursor
import android.util.Log
import com.kiyo.app.autofill.repository.AutofillRepository.AutofillAccount
import net.zetetic.database.sqlcipher.SQLiteDatabase as SQLCipherDatabase
import org.json.JSONArray

class DomainMatcher {

    private val TAG = "DomainMatcher"

    fun findMatchingAccounts(db: SQLCipherDatabase, domain: String?): List<AutofillAccount> {
        if (domain == null || domain.isEmpty()) {
            return emptyList()
        }

        val normalizedDomain = normalizeDomain(domain)

        val cursor = db.query(
            AutofillDatabaseHelper.TABLE_ACCOUNTS,
            null,
            null,
            null,
            null,
            null,
            "${AutofillDatabaseHelper.COLUMN_FAVORITE} DESC, ${AutofillDatabaseHelper.COLUMN_UPDATED_AT} DESC"
        )

        return cursor.use { c ->
            val accounts = mutableListOf<AutofillAccount>()
            while (c.moveToNext()) {
                val account = AccountMapper().fromCursor(c) ?: continue
                val accountDomain = account.domain ?: ""

                if (matchesDomainInternal(normalizedDomain, accountDomain)) {
                    accounts.add(account)
                }
            }
            accounts
        }
    }

    private fun matchesDomainInternal(normalizedDomain: String, accountDomain: String): Boolean {
        val normalizedAccountDomain = normalizeDomain(accountDomain)

        if (normalizedAccountDomain == normalizedDomain) {
            return true
        }

        if (normalizedAccountDomain.startsWith("*.")) {
            val baseDomain = normalizedAccountDomain.removePrefix("*.")
            return normalizedDomain == baseDomain || normalizedDomain.endsWith(".$baseDomain")
        }

        val accountParts = normalizedAccountDomain.split(".")
        val queryParts = normalizedDomain.split(".")

        if (queryParts.size > accountParts.size && accountParts.size >= 2) {
            val querySuffix = queryParts.subList(queryParts.size - accountParts.size, queryParts.size).joinToString(".")
            return querySuffix == normalizedAccountDomain
        }

        return false
    }

    private fun normalizeDomain(domain: String): String {
        var normalized = domain.lowercase()

        normalized = normalized
            .removePrefix("https://")
            .removePrefix("http://")

        if (normalized.startsWith("www.")) {
            normalized = normalized.substring(4)
        }

        val slashIndex = normalized.indexOf('/')
        if (slashIndex != -1) {
            normalized = normalized.substring(0, slashIndex)
        }

        val colonIndex = normalized.indexOf(':')
        if (colonIndex != -1) {
            normalized = normalized.substring(0, colonIndex)
        }

        return normalized
    }

    fun findByUsernameAndPackage(db: SQLCipherDatabase, username: String, packageName: String?, domain: String?): AutofillAccount? {
        val selection = StringBuilder("${AutofillDatabaseHelper.COLUMN_USERNAME} = ?")
        val selectionArgs = mutableListOf(username)

        if (packageName != null && packageName.isNotEmpty()) {
            selection.append(" AND ${AutofillDatabaseHelper.COLUMN_PACKAGE_NAMES} LIKE ?")
            selectionArgs.add("%\"$packageName\"%")
        } else if (domain != null && domain.isNotEmpty()) {
            selection.append(" AND ${AutofillDatabaseHelper.COLUMN_DOMAIN} = ?")
            selectionArgs.add(domain)
        }

        val cursor = db.query(
            AutofillDatabaseHelper.TABLE_ACCOUNTS,
            null,
            selection.toString(),
            selectionArgs.toTypedArray(),
            null,
            null,
            "${AutofillDatabaseHelper.COLUMN_FAVORITE} DESC, ${AutofillDatabaseHelper.COLUMN_UPDATED_AT} DESC",
            "1"
        )

        return cursor.use { c ->
            if (c.moveToFirst()) {
                AccountMapper().fromCursor(c)
            } else {
                null
            }
        }
    }

    fun findByUsername(db: SQLCipherDatabase, username: String): AutofillAccount? {
        val cursor = db.query(
            AutofillDatabaseHelper.TABLE_ACCOUNTS,
            null,
            "${AutofillDatabaseHelper.COLUMN_USERNAME} = ?",
            arrayOf(username),
            null,
            null,
            "${AutofillDatabaseHelper.COLUMN_FAVORITE} DESC, ${AutofillDatabaseHelper.COLUMN_UPDATED_AT} DESC",
            "1"
        )

        return cursor.use { c ->
            if (c.moveToFirst()) {
                AccountMapper().fromCursor(c)
            } else {
                null
            }
        }
    }

    fun findByPackageName(db: SQLCipherDatabase, packageName: String): List<AutofillAccount> {
        val cursor = db.query(
            AutofillDatabaseHelper.TABLE_ACCOUNTS,
            null,
            null,
            null,
            null,
            null,
            "${AutofillDatabaseHelper.COLUMN_FAVORITE} DESC, ${AutofillDatabaseHelper.COLUMN_UPDATED_AT} DESC"
        )

        return cursor.use { c ->
            val accounts = mutableListOf<AutofillAccount>()
            while (c.moveToNext()) {
                val account = AccountMapper().fromCursor(c) ?: continue
                val packageList = account.packageNames
                val matches = packageList.any { accountPackage ->
                    packageName.equals(accountPackage) || packageName.startsWith("$accountPackage.")
                }
                if (matches) {
                    accounts.add(account)
                }
            }
            accounts
        }
    }

    fun findByDomain(db: SQLCipherDatabase, domain: String): List<AutofillAccount> {
        val cursor = db.query(
            AutofillDatabaseHelper.TABLE_ACCOUNTS,
            null,
            "${AutofillDatabaseHelper.COLUMN_DOMAIN} = ?",
            arrayOf(domain),
            null,
            null,
            "${AutofillDatabaseHelper.COLUMN_FAVORITE} DESC, ${AutofillDatabaseHelper.COLUMN_UPDATED_AT} DESC"
        )

        return cursor.use { c ->
            val accounts = mutableListOf<AutofillAccount>()
            while (c.moveToNext()) {
                val account = AccountMapper().fromCursor(c) ?: continue
                accounts.add(account)
            }
            accounts
        }
    }

    fun findBestMatch(db: SQLCipherDatabase, domain: String?, packageNames: List<String>?): AutofillAccount? {
        if (domain == null && (packageNames == null || packageNames.isEmpty())) {
            return null
        }

        val candidates = mutableListOf<Pair<AutofillAccount, Int>>()

        domain?.let { normalizedDomain ->
            val domainAccounts = findMatchingAccounts(db, normalizedDomain)
            for (account in domainAccounts) {
                val score = if (account.domain.equals(normalizedDomain, ignoreCase = true)) 100 else 50
                candidates.add(account to score)
            }
        }

        packageNames?.let { pkgList ->
            for (packageName in pkgList) {
                val packageAccounts = findByPackageName(db, packageName)
                for (account in packageAccounts) {
                    val packageNames = account.packageNames
                    val score = when {
                        packageNames.contains(packageName) -> 80
                        packageNames.any { packageName.startsWith("$it.") } -> 60
                        else -> 40
                    }
                    candidates.add(account to score)
                }
            }
        }

        if (candidates.isEmpty()) {
            return null
        }

        return candidates.maxByOrNull { it.second }?.first
    }

    fun searchByUsername(db: SQLCipherDatabase, query: String): List<AutofillAccount> {
        val cursor = db.query(
            AutofillDatabaseHelper.TABLE_ACCOUNTS,
            null,
            "${AutofillDatabaseHelper.COLUMN_USERNAME} LIKE ?",
            arrayOf("%$query%"),
            null,
            null,
            "${AutofillDatabaseHelper.COLUMN_FAVORITE} DESC, ${AutofillDatabaseHelper.COLUMN_UPDATED_AT} DESC"
        )

        return cursor.use { c ->
            val accounts = mutableListOf<AutofillAccount>()
            while (c.moveToNext()) {
                val account = AccountMapper().fromCursor(c) ?: continue
                accounts.add(account)
            }
            accounts
        }
    }

    fun getAllAccounts(db: SQLCipherDatabase): List<AutofillAccount> {
        val cursor = db.query(
            AutofillDatabaseHelper.TABLE_ACCOUNTS,
            null,
            null,
            null,
            null,
            null,
            "${AutofillDatabaseHelper.COLUMN_FAVORITE} DESC, ${AutofillDatabaseHelper.COLUMN_UPDATED_AT} DESC",
            null
        )

        return cursor.use { c ->
            val accounts = mutableListOf<AutofillAccount>()
            while (c.moveToNext()) {
                val account = AccountMapper().fromCursor(c) ?: continue
                accounts.add(account)
            }
            accounts
        }
    }

    fun getFavoriteAccounts(db: SQLCipherDatabase): List<AutofillAccount> {
        val cursor = db.query(
            AutofillDatabaseHelper.TABLE_ACCOUNTS,
            null,
            "${AutofillDatabaseHelper.COLUMN_FAVORITE} = ?",
            arrayOf("1"),
            null,
            null,
            "${AutofillDatabaseHelper.COLUMN_UPDATED_AT} DESC"
        )

        return cursor.use { c ->
            val accounts = mutableListOf<AutofillAccount>()
            while (c.moveToNext()) {
                val account = AccountMapper().fromCursor(c) ?: continue
                accounts.add(account)
            }
            accounts
        }
    }

    fun matchesDomain(storedDomain: String, queryDomain: String?): Boolean {
        if (queryDomain.isNullOrBlank()) return false
        val normalizedStored = normalizeDomainForIndex(storedDomain)
        val normalizedQuery = normalizeDomainForIndex(queryDomain)
        if (normalizedStored.isEmpty() || normalizedQuery.isEmpty()) return false

        if (normalizedStored == normalizedQuery) return true
        if (normalizedStored.startsWith("*.")) {
            val base = normalizedStored.removePrefix("*.")
            return normalizedQuery == base || normalizedQuery.endsWith(".$base")
        }
        if (normalizedQuery.endsWith(".$normalizedStored")) return true
        return false
    }

    fun matchesPackage(storedPkgJson: String, queryPackages: List<String>): Boolean {
        if (queryPackages.isEmpty()) return false
        val storedPackages = try {
            val arr = JSONArray(storedPkgJson)
            (0 until arr.length()).map { arr.getString(it) }
        } catch (e: Exception) {
            emptyList()
        }
        if (storedPackages.isEmpty()) return false
        return queryPackages.any { qpkg ->
            storedPackages.any { spkg -> spkg == qpkg || qpkg.startsWith("$spkg.") }
        }
    }

    private fun normalizeDomainForIndex(domain: String): String {
        var n = domain.lowercase().trim()
        n = n.removePrefix("https://").removePrefix("http://")
        if (n.startsWith("www.")) n = n.substring(4)
        val slash = n.indexOf('/')
        if (slash != -1) n = n.substring(0, slash)
        val colon = n.indexOf(':')
        if (colon != -1) n = n.substring(0, colon)
        return n
    }
}