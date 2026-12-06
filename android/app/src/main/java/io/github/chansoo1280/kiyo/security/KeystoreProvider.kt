package io.github.chansoo1280.kiyo.security

import javax.crypto.SecretKey

interface KeystoreProvider {
    fun getOrCreateKey(): SecretKey
    fun encrypt(masterKey: SecretKey, plainKey: ByteArray): EncryptedKey
    fun decrypt(masterKey: SecretKey, encrypted: EncryptedKey): ByteArray
}