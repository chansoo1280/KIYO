package com.kiyo.app.capacitor

import android.content.Context
import android.util.Base64
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.kiyo.app.security.EncryptedKey
import com.kiyo.app.security.KeystoreManager

/**
 * 자동백업 비밀번호와 볼트별 자동백업 키를 Android Keystore로 감싸 저장한다.
 *
 * - 전용 비인증 Keystore 키(kiyo_backup_secret_key)로 AES-GCM 암호화 → SharedPreferences
 * - 비인증 키라 백그라운드 자동저장에서도 꺼낼 수 있다(볼트가 열려 있을 때만 호출됨).
 *   Keystore 키는 TEE 밖으로 나오지 않으므로, 앱 데이터만 복사해서는 값을 풀 수 없다.
 * - 앱 데이터는 백업/기기 이전에서 제외되어 있다(data_extraction_rules.xml).
 */
@CapacitorPlugin(name = "KiyoBackupSecret")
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
            // 키가 무효화되었거나 데이터가 손상된 경우: 값을 버리고 "없음"으로 처리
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
