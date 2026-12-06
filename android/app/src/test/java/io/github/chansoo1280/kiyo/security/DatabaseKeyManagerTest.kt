package io.github.chansoo1280.kiyo.security

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.test.core.app.ApplicationProvider
import io.mockk.every
import io.mockk.mockkObject
import io.mockk.unmockkAll
import io.mockk.verify
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.io.File
import javax.crypto.spec.SecretKeySpec

@RunWith(RobolectricTestRunner::class)
class DatabaseKeyManagerTest {

    private lateinit var context: Context

    private var newAliasCommittedAtDeleteTime: Boolean? = null

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        mockkObject(KeystoreManager)
        every { KeystoreManager.init(any()) } returns Unit
        newAliasCommittedAtDeleteTime = null
        clearPrefsDirectly()
        DatabaseKeyManager.wasSecurityUpgraded()
    }

    private fun clearPrefsDirectly() {
        val ds = dataStore()
        runBlocking {
            ds.edit { prefs -> prefs.asMap().keys.forEach { key -> prefs.remove(key) } }
        }
    }

    @Suppress("UNCHECKED_CAST")
    private fun dataStore(): DataStore<Preferences> {
        val field = Class.forName("io.github.chansoo1280.kiyo.security.DatabaseKeyManagerKt")
            .getDeclaredField("securityDataStore\$delegate")
        field.isAccessible = true
        val delegate = field.get(null)
        val getValue = delegate.javaClass.methods.first { it.name == "getValue" }
        return getValue.invoke(delegate, context, this::markerProp) as DataStore<Preferences>
    }

    @Suppress("unused")
    private val markerProp: String = ""

    private suspend fun clearPrefs() = clearPrefsDirectly()

    @After
    fun tearDown() {
        unmockkAll()
    }

    private fun stubLegacyAdoption(enabled: Boolean) {
        every { KeystoreManager.hasKey(KeystoreManager.LEGACY_KEY_ALIAS) } returns enabled
    }

    private suspend fun seedBlob(alias: String, plainBytes: ByteArray = ByteArray(32) { 7 }): String {
        val blob = EncryptedKey.toJson(EncryptedKey(ByteArray(12) { 1 }, plainBytes.copyOf()))
        seedRawBlob(blob)
        return blob
    }

    private suspend fun commitPointerViaFirstUsePath(aliasToResolve: String) {
        stubGetOrCreateKey()
        stubLegacyAdoption(aliasToResolve == KeystoreManager.LEGACY_KEY_ALIAS)
        if (aliasToResolve != KeystoreManager.LEGACY_KEY_ALIAS) {
            every { KeystoreManager.hasKey(any()) } answers {
                firstArg<String>() == KeystoreManager.LEGACY_KEY_ALIAS &&
                    aliasToResolve == KeystoreManager.LEGACY_KEY_ALIAS
            }
        }
        every { KeystoreManager.needsSecurityUpgrade(any()) } returns false
        every { KeystoreManager.encrypt(any(), any()) } returns EncryptedKey(ByteArray(12), ByteArray(48))
        DatabaseKeyManager.getKey(context)
        runBlocking { DatabaseKeyManager.deleteKey(context) }
    }

    private suspend fun seedRawBlob(json: String) {
    }

    private fun stubHappyDecrypt(plainBytes: ByteArray) {
        every { KeystoreManager.decrypt(any(), any()) } returns plainBytes
    }

    private fun stubGetOrCreateKey() {
        every { KeystoreManager.getOrCreateKey(any()) } answers {
            javax.crypto.spec.SecretKeySpec(firstArg<String>().toByteArray(), "AES")
        }
        every { KeystoreManager.createKey(any()) } answers {
            javax.crypto.spec.SecretKeySpec(firstArg<String>().toByteArray(), "AES")
        }
    }

    private fun stubHasKeys(vararg aliasesWithKeys: Pair<String, Boolean>) {
        every { KeystoreManager.hasKey(any()) } answers {
            aliasesWithKeys.firstOrNull { it.first == firstArg() }?.second ?: false
        }
    }

    private fun stubDeleteKeyRecordingCommit(expectedNewAlias: String) {
        every { KeystoreManager.deleteKey(any()) } answers {
            val alias = firstArg<String>()
            if (alias.startsWith("kiyo_master_key_")) {
                val committed = runBlocking {
                    DatabaseKeyManager.getCurrentAlias(context) == expectedNewAlias &&
                        DatabaseKeyManager.hasKey(context)
                }
                if (expectedNewAlias.isNotEmpty()) newAliasCommittedAtDeleteTime = committed
            }
            alias.isNotEmpty()
        }
    }

    private fun stubNoUpgradeNeeded() {
        every { KeystoreManager.needsSecurityUpgrade(any()) } returns false
    }

    private fun stubUpgradeNeeded() {
        every { KeystoreManager.needsSecurityUpgrade(any()) } returns true
        every { KeystoreManager.createKey(any()) } answers {
            javax.crypto.spec.SecretKeySpec(firstArg<String>().toByteArray(), "AES")
        }
    }

    @Test
    fun rewrapFromIndexedAlias_incrementsIndex(): Unit = runBlocking {
        val plain = ByteArray(32) { 9 }
        stubGetOrCreateKey()
        stubLegacyAdoption(false)
        stubNoUpgradeNeeded()
        every { KeystoreManager.encrypt(any(), any()) } returns EncryptedKey(ByteArray(12), ByteArray(48))
        DatabaseKeyManager.getKey(context)
        assertEquals("kiyo_master_key_1", DatabaseKeyManager.getCurrentAlias(context))
        assertTrue(DatabaseKeyManager.hasKey(context))

        stubHappyDecrypt(plain)
        stubUpgradeNeeded()
        stubDeleteKeyRecordingCommit("kiyo_master_key_2")

        val key = DatabaseKeyManager.getKey(context)

        assertEquals(SecretKeySpec(plain, "AES"), key)
        assertEquals("kiyo_master_key_2", DatabaseKeyManager.getCurrentAlias(context))
    }

    @Test
    fun rewrapFromLegacyAlias_usesIndexedAlias1(): Unit = runBlocking {
        val plain = ByteArray(32) { 9 }
        stubGetOrCreateKey()
        stubLegacyAdoption(true)
        stubNoUpgradeNeeded()
        every { KeystoreManager.encrypt(any(), any()) } returns EncryptedKey(ByteArray(12), ByteArray(48))
        DatabaseKeyManager.getKey(context)
        assertEquals(KeystoreManager.LEGACY_KEY_ALIAS, DatabaseKeyManager.getCurrentAlias(context))

        stubHappyDecrypt(plain)
        stubUpgradeNeeded()

        DatabaseKeyManager.getKey(context)

        assertEquals("kiyo_master_key_1", DatabaseKeyManager.getCurrentAlias(context))
    }

    @Test
    fun rewrapCommitsBlobAndPointerAtomically_beforeDeletingOldAlias(): Unit = runBlocking {
        val plain = ByteArray(32) { 9 }
        stubGetOrCreateKey()
        stubLegacyAdoption(false)
        stubNoUpgradeNeeded()
        every { KeystoreManager.encrypt(any(), any()) } returns EncryptedKey(ByteArray(12), ByteArray(48))
        DatabaseKeyManager.getKey(context)

        stubHappyDecrypt(plain)
        stubUpgradeNeeded()
        stubDeleteKeyRecordingCommit("kiyo_master_key_2")

        DatabaseKeyManager.getKey(context)

        assertTrue(DatabaseKeyManager.hasKey(context))
        assertEquals("kiyo_master_key_2", DatabaseKeyManager.getCurrentAlias(context))
        assertEquals(true, newAliasCommittedAtDeleteTime)
        verify(exactly = 1) { KeystoreManager.deleteKey("kiyo_master_key_1") }
    }

    @Test
    fun rewrapFailure_preservesOldAliasAndBlob_noRollbackSideEffects(): Unit = runBlocking {
        val plain = ByteArray(32) { 9 }
        stubGetOrCreateKey()
        stubLegacyAdoption(false)
        stubNoUpgradeNeeded()
        every { KeystoreManager.encrypt(any(), any()) } returns EncryptedKey(ByteArray(12), ByteArray(48))
        DatabaseKeyManager.getKey(context)

        stubHappyDecrypt(plain)
        stubUpgradeNeeded()
        every { KeystoreManager.encrypt(any(), any()) } throws RuntimeException("keystore boom")

        val thrown = runCatching { DatabaseKeyManager.getKey(context) }.exceptionOrNull()

        assertTrue("rewrap failure must propagate", thrown is RuntimeException)

        assertEquals("kiyo_master_key_1", DatabaseKeyManager.getCurrentAlias(context))
        assertTrue(DatabaseKeyManager.hasKey(context))
        assertFalse(DatabaseKeyManager.wasSecurityUpgraded())
        verify(exactly = 0) { KeystoreManager.deleteKey(any()) }
    }

    @Test
    fun kpInvalidated_resetsAndCommitsFreshState_neverReusesOldWrapping(): Unit = runBlocking {
        val plain = ByteArray(32) { 9 }
        stubGetOrCreateKey()
        stubLegacyAdoption(false)
        stubNoUpgradeNeeded()
        every { KeystoreManager.encrypt(any(), any()) } returns EncryptedKey(ByteArray(12), ByteArray(48))
        DatabaseKeyManager.getKey(context)

        stubHasKeys("kiyo_master_key_1" to true)
        stubDeleteKeyRecordingCommit("kiyo_master_key_2")
        every { KeystoreManager.decrypt(any(), any()) }
            .throws(android.security.keystore.KeyPermanentlyInvalidatedException())

        val key = DatabaseKeyManager.getKey(context)

        verify(exactly = 1) { KeystoreManager.decrypt(any(), any()) }
        verify(atLeast = 1) { KeystoreManager.deleteKey("kiyo_master_key_1") }
        assertEquals("kiyo_master_key_2", DatabaseKeyManager.getCurrentAlias(context))
        assertTrue(DatabaseKeyManager.hasKey(context))
        assertNotEquals(SecretKeySpec(plain, "AES"), key)
    }

    @Test
    fun aeadBadTag_resetsAndCommitsFreshState_neverReusesOldWrapping(): Unit = runBlocking {
        stubGetOrCreateKey()
        stubLegacyAdoption(false)
        stubNoUpgradeNeeded()
        every { KeystoreManager.encrypt(any(), any()) } returns EncryptedKey(ByteArray(12), ByteArray(48))
        DatabaseKeyManager.getKey(context)

        stubHasKeys("kiyo_master_key_1" to true)
        stubDeleteKeyRecordingCommit("kiyo_master_key_2")
        every { KeystoreManager.decrypt(any(), any()) }.throws(javax.crypto.AEADBadTagException())

        val key = DatabaseKeyManager.getKey(context)

        verify(exactly = 1) { KeystoreManager.decrypt(any(), any()) }
        assertEquals("kiyo_master_key_2", DatabaseKeyManager.getCurrentAlias(context))
        assertTrue(DatabaseKeyManager.hasKey(context))
        assertTrue(key is SecretKeySpec)
    }

    @Test
    fun resetRemovesMasterKeyBlobAndDbFile_thenKeyReturnsDifferentKey(): Unit = runBlocking {
        val knownPlain = ByteArray(32) { 42 }
        stubGetOrCreateKey()
        stubLegacyAdoption(false)
        stubNoUpgradeNeeded()
        stubHappyDecrypt(knownPlain)
        every { KeystoreManager.encrypt(any(), any()) } returns EncryptedKey(ByteArray(12), ByteArray(48))

        val keyBefore = DatabaseKeyManager.getKey(context)

        val dbFile: File = context.getDatabasePath("kiyo_autofill.db")
        dbFile.parentFile?.mkdirs()
        dbFile.writeText("pretend sqlcipher")
        assertTrue(dbFile.exists())
        assertTrue(DatabaseKeyManager.hasKey(context))

        stubDeleteKeyRecordingCommit("")
        val success = DatabaseKeyManager.resetAutofillData(context)

        assertTrue(success)
        assertFalse(dbFile.exists())
        assertFalse(DatabaseKeyManager.hasKey(context))
        assertEquals(
            "kiyo_master_key_1",
            DatabaseKeyManager.getCurrentAlias(context),
        )
        verify(atLeast = 1) { KeystoreManager.deleteKey("kiyo_master_key_1") }

        stubHappyDecrypt(knownPlain)
        val keyAfter = DatabaseKeyManager.getKey(context)
        assertNotEquals(keyBefore, keyAfter)
        assertTrue(keyAfter is SecretKeySpec)
    }

    @Test
    fun isSecurityDowngrade_delegatesToKeystoreManager() {
        every { KeystoreManager.isSecurityDowngrade("alias-a") } returns true
        every { KeystoreManager.isSecurityDowngrade("alias-b") } returns false

        assertTrue(DatabaseKeyManager.isSecurityDowngrade("alias-a"))
        assertFalse(DatabaseKeyManager.isSecurityDowngrade("alias-b"))
    }

    @Test
    fun isSecurityDowngrade_returnsFalseOnException() {
        every { KeystoreManager.isSecurityDowngrade("boom") } throws RuntimeException("ks down")
        assertFalse(DatabaseKeyManager.isSecurityDowngrade("boom"))
    }
}
