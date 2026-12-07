package io.github.chansoo1280.kiyo.capacitor

import android.content.Context
import android.util.Base64
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import io.github.chansoo1280.kiyo.security.EncryptedKey
import io.github.chansoo1280.kiyo.security.KeystoreManager

@CapacitorPlugin(name = "KiyoBackupSecret")
// 참고: docs/specs/auto-backup.md 3장
class KiyoBackupSecretPlugin : Plugin() {

    companion object {
        private const val KEY_ALIAS = "kiyo_backup_secret_key"
        private const val PREFS_NAME = "kiyo_backup_secrets"
    }

    override fun load() {
        KeystoreManager.init(context)
    }

    private fun prefs() = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @PluginMethod
    fun set(call: PluginCall) {
        val name = call.getString("name") ?: return call.reject("name is required")
        val value = call.getString("value") ?: return call.reject("value is required")
        try {
            val masterKey = KeystoreManager.getOrCreateKey(KEY_ALIAS, requireAuth = false)
            val encrypted = KeystoreManager.encryptBytes(masterKey, value.toByteArray(Charsets.UTF_8))
            prefs().edit().putString(name, EncryptedKey.toJson(encrypted)).commit()
            call.resolve()
        } catch (e: Exception) {
            call.reject("비밀값 저장 실패: ${e.javaClass.simpleName}")
        }
    }

    @PluginMethod
    fun get(call: PluginCall) {
        val name = call.getString("name") ?: return call.reject("name is required")
        val stored = prefs().getString(name, null)
        val result = JSObject()
        if (stored == null) {
            result.put("value", null)
            return call.resolve(result)
        }
        try {
            val masterKey = KeystoreManager.getOrCreateKey(KEY_ALIAS, requireAuth = false)
            val plain = KeystoreManager.decrypt(masterKey, EncryptedKey.fromJson(stored))
            result.put("value", String(plain, Charsets.UTF_8))
            call.resolve(result)
        } catch (e: Exception) {
            prefs().edit().remove(name).commit()
            result.put("value", null)
            call.resolve(result)
        }
    }

    @PluginMethod
    fun remove(call: PluginCall) {
        val name = call.getString("name") ?: return call.reject("name is required")
        prefs().edit().remove(name).commit()
        call.resolve()
    }

    @PluginMethod
    fun removeByPrefix(call: PluginCall) {
        val prefix = call.getString("prefix") ?: return call.reject("prefix is required")
        val editor = prefs().edit()
        prefs().all.keys.filter { it.startsWith(prefix) }.forEach { editor.remove(it) }
        editor.commit()
        call.resolve()
    }
}
