# KIYO Glossary

Canonical vocabulary for KIYO. One term = one meaning. Cross-process ambiguities are called out explicitly.

참조는 줄 번호 없이 `파일 경로` + 심볼 이름으로 적는다. 줄 번호는 코드가 바뀌면 바로 틀어지기 때문이다. 심볼 위치는 `git grep -n <심볼>`로 찾는다.

---

### Account

**Definition**: A single credential record (title + fields) inside a vault. Encrypted as part of the vault blob, never stored in plain Dexie rows. Distinct from **AutofillAccount** (the same record projected to the native SQLCipher DB for AutofillService).

**Used in**:
- `src/models/account.ts` — React-side `Account` type (encrypted record)
- `src/store/accountStore.ts` — CRUD for accounts within an unlocked vault
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/repository/AutofillRepository.kt` — AutofillAccount projection for native DB

**Antipattern**: "Account" used to mean the native Autofill DB row — use `AutofillAccount` there.

**Origin**: Seed glossary (2026-09-04)

---

### AutofillAccount

**Definition**: The native projection of an Account into the AutofillService SQLCipher database. Contains decrypted fields suitable for autofill matching/filling. Lives only in the native process.

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/repository/AutofillRepository.kt` — Table schema, insert/update/delete
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/service/KiyoAutofillService.kt` — Query during autofill request

**Antipattern**: Confusing with React-side `Account` (encrypted, inside vault blob).

**Origin**: Seed glossary (2026-09-04)

---

### AutofillService

**Definition**: Android system service running in a separate process. Has its own auth state. Does NOT share the React app's `cryptoKey`. Any "shared" data goes through the Capacitor bridge as encrypted blobs.

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/service/KiyoAutofillService.kt` — Main service implementation
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/repository/AutofillRepository.kt` — Data access for autofill
- `src/plugins/kiyoautofill.ts` — Capacitor bridge TS wrapper

**Antipattern**: Assuming React auth state (SecuritySession) is visible to AutofillService.

**Origin**: Seed glossary (2026-09-04)

---

### KiyoAutofillPlugin

**Definition**: Capacitor plugin (TS + Kotlin) bridging React and native for autofill sync. Exposes `syncAccounts`, `getAutofillStatus`, `clearAllAccounts` to React. Native implementation creates `AutofillRepository` with keys from `DatabaseKeyManager` per-request.

**Used in**:
- `src/plugins/kiyoautofill.ts` — TS plugin definition
- `android/app/src/main/java/io/github/chansoo1280/kiyo/capacitor/KiyoAutofillPlugin.kt` — Native plugin implementation

**Antipattern**: Caching `AutofillRepository` across calls — each call must create fresh repository to pick up current key state.

**Origin**: Added 2026-09-04 (audit)

---

### cryptoKey

**Definition**: The PIN-derived AES-GCM key in the WebView process (React). Derived via PBKDF2 (100k iterations) from user PIN + vault salt. Used to encrypt/decrypt the whole vault blob (there is no per-record encryption). **Not the same** as the Keystore-wrapped DB key on the native side; never round-trip through Capacitor.

**Used in**:
- `src/crypto/encryption.ts` — Key derivation via `createCryptoKey`
- `src/crypto/encryption.ts` — Whole-vault encrypt/decrypt via `encryptData`/`decryptData`
- `src/store/sessionStore.ts` — Held in SecuritySession (memory only)

**Antipattern**: Calling the native SQLCipher key "cryptoKey" — that is `dbKey`.

**Origin**: Seed glossary (2026-09-04)

---

### dbKey

**Definition**: The SQLCipher encryption key for the AutofillService database. Wrapped by `kiyo_master_key` in the Android Keystore. Lives only in native process.

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/DatabaseKeyManager.kt` — wrap/unwrap DB key
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/repository/AutofillRepository.kt` — Open SQLCipher DB with this key

**Antipattern**: Confusing with `cryptoKey` (React PIN-derived key) or `kiyo_master_key` (Keystore alias).

**Origin**: Seed glossary (2026-09-04)

---

### kiyo_master_key

**Definition**: Android Keystore alias for the autofill DB-key wrapper (`dbKey`). Requires user authentication (PIN/pattern/biometric) to unwrap. Distinct from **kiyo_secure_master_key** (biometric vault wrapper) and **kiyo_index_master_key** (non-auth index key wrapper). Rotated aliases use the `kiyo_master_key_N` form.

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/KeystoreManager.kt` — `LEGACY_KEY_ALIAS = "kiyo_master_key"`; create/retrieve keystore entry
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/DatabaseKeyManager.kt` — Wrap/unwrap dbKey via KeystoreManager

**Antipattern**: Using this alias for the biometric vault key — that is `kiyo_secure_master_key`.

**Origin**: Seed glossary (2026-09-04)

---

### kiyo_secure_master_key

**Definition**: Android Keystore alias for the biometric vault key wrapper. Protects the key that encrypts the secure vault (biometric-unlocked vault). Distinct from `kiyo_master_key` (autofill) and `kiyo_index_master_key` (non-auth).

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/securekey/BiometricAuthHelper.kt` — `KEY_ALIAS = "kiyo_secure_master_key"`; wraps/unwraps the vault key after a non-crypto biometric prompt (see `docs/decisions/0002-biometric-no-cryptoobject.md`)
- `android/app/src/main/java/io/github/chansoo1280/kiyo/securekey/SecureKeyManager.kt` — Same alias; currently referenced only by androidTest setup

**Antipattern**: Using this for autofill DB — that is `kiyo_master_key`.

**Origin**: Seed glossary (2026-09-04)

---

### kiyo_index_master_key

**Definition**: Android Keystore alias (no user auth) that wraps the autofill index key (`indexKey`, used for searchable domain index). Distinct from `kiyo_master_key` and `kiyo_secure_master_key`.

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/DatabaseKeyManager.kt` — `INDEX_MASTER_ALIAS = "kiyo_index_master_key"`; used by `getIndexKey`
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/KeystoreManager.kt` — `INDEX_KEY_ALIAS = "kiyo_index_key"` and `getOrCreateIndexKey()` remain but are unused; do not use this old alias

**Antipattern**: Using for any auth-required data.

**Origin**: Seed glossary (2026-09-04), alias corrected 2026-12-04

---

### PIN

**Definition**: The user's secret string entered at vault unlock. Distinct from **password** (a field stored inside an Account) and **biometric token** (system auth, unlocks a separate secure vault).

**Used in**:
- `src/pages/Auth.tsx` — PIN entry UI (unlock form)
- `src/crypto/encryption.ts` — PBKDF2 input via `createCryptoKey`
- `src/persistence/vaultPersistence.ts` — Session creation via `setupVaultSession` (calls `sessionStore.setSession`)

**Antipattern**: Calling the vault encryption key "PIN" — PIN is the human input; the derived key is `cryptoKey`. Storing the PIN in any form (plaintext, encrypted, hash) — forbidden by CONSTITUTION.md §5.

**Origin**: Seed glossary (2026-09-04)

---

### SecuritySession

**Definition**: The in-memory unlocked state: `cryptoKey` (AES derived from PIN via PBKDF2) + the active vault's decrypted contents. `fileName` and `salt` are the only persisted pieces (in Zustand + localStorage for session restore). Keys never persisted.

**Used in**:
- `src/store/sessionStore.ts` — Session state, actions (lock/unlock)
- `src/persistence/vaultPersistence.ts` — Consumed by `setupVaultSession`, `lockVault`, `closeDataFile`, `unlockVault`
- `src/pages/Auth.tsx` — Consumes session for biometric unlock flow

**Antipattern**: Persisting `cryptoKey` to disk/IndexedDB — only `fileName` and `salt` persist.

**Origin**: Seed glossary (2026-09-04)

---

### lockVault (formerly lockDataFile)

**Definition**: Auto-lock trigger. Clears `cryptoKey` from session store (via `clearCryptoKey()`), keeping `activeFileName` and `salt` for unlock recovery. Also clears the cached auto-backup key and the clipboard. Called by `useAutoLock` when timer expires. Does NOT clear accounts/templates/metadata — those stay in memory until explicit `closeDataFile`.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation
- `src/hooks/useAutoLock.ts` — Timer expiry callback

**Antipattern**: Calling this expecting full vault close — it only locks (clears key). Use `closeDataFile` for full close.

**Origin**: Added 2026-09-04 (audit)

---

### unlockVault (formerly unlockFile)

**Definition**: Unlocks an encrypted vault file with PIN. Derives `cryptoKey` via PBKDF2, decrypts vault blob, populates stores (`accountStore`, `templateStore`, `metadataStore`), and sets up session via `setupVaultSession`. Returns decrypted `KiyoVaultData` or `null` on wrong PIN.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation
- `src/pages/Auth.tsx` — PIN verification flow

**Antipattern**: Calling without `fileName` + valid `salt` from fileTable.

**Origin**: Added 2026-09-04 (audit)

---

### clearCryptoKey

**Definition**: Clears only the `cryptoKey` from session store (sets to `null`). Keeps `activeFileName` and `salt` for potential unlock without re-entering file selection. Used by `lockVault` (auto-lock).

**Used in**:
- `src/store/sessionStore.ts` — Implementation
- `src/persistence/vaultPersistence.ts` — Called by `lockVault`

**Antipattern**: Expecting this to clear accounts/data — it only clears the key.

**Origin**: Added 2026-09-04 (audit)

---

### clearSession

**Definition**: Clears entire session state: `activeFileName`, `cryptoKey`, `salt`, `initialized = false`. Used by `closeDataFile` (user-initiated vault close). Does NOT clear stores — caller must clear accounts/templates/metadata separately.

**Used in**:
- `src/store/sessionStore.ts` — Implementation
- `src/persistence/vaultPersistence.ts` — Called by `closeDataFile`

**Antipattern**: Expecting this to clear stores or autofill data — it only clears session.

**Origin**: Added 2026-09-04 (audit)

---

### lockedRef (useAutoLock internal)

**Definition**: Internal `useRef` flag in `useAutoLock` that prevents timer restart after auto-lock has fired. Set to `true` when timer expires and `lockVault()` is called (reset to `false` if it fails). Reset to `false` only by `closeDataFile` (via session clear) or explicit unlock flow.

**Used in**:
- `src/hooks/useAutoLock.ts` — Guard checks

**Antipattern**: Treating as persistent lock state — it's an in-memory ref only.

**Origin**: Added 2026-09-04 (audit)

---

### Vault

**Definition**: A single encrypted JSON file in the Files table (Dexie + native). One PIN unlocks one vault. Distinct from **Account** (a record inside a vault) and **SecuritySession** (the in-memory unlocked state of one vault).

**Used in**:
- `src/persistence/vaultEnvelope.ts` — Encrypted vault I/O (`createEncryptedVault`, `decryptVaultData`)
- `src/persistence/vaultPersistence.ts` — Vault lifecycle (create, unlock, save, backup, rename, delete)
- `src/models/vault.ts` — `KiyoVaultData` type (decrypted vault contents)
- `src/store/accountStore.ts` — Accounts live inside a vault

**Antipattern**: "Vault" used to mean the unlocked in-memory state — that is `SecuritySession`.

**Origin**: Seed glossary (2026-09-04)

---

### AutofillRepository

**Definition**: Native Kotlin repository managing the AutofillService SQLCipher database. Handles AutofillAccount CRUD, DB key lifecycle (via DatabaseKeyManager), and query/match logic for autofill requests.

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/repository/AutofillRepository.kt` — Implementation
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/service/KiyoAutofillService.kt` — Injected dependency

**Antipattern**: Confusing with React-side accountStore — different process, different data model, different encryption.

**Origin**: Seed glossary (2026-09-04)

---

### DatabaseKeyManager

**Definition**: Native Kotlin manager for the Autofill DB key (`dbKey`). Wraps/unwraps `dbKey` using `kiyo_master_key` from Keystore. Persists wrapped key to DataStore. Handles security upgrade (re-wrap), key invalidation reset (PIN/biometric change), security downgrade detection (lock screen removal), and index key (wrapped by `kiyo_index_master_key`, non-auth).

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/DatabaseKeyManager.kt` — `getKey`, `rewrapDbKey`, `resetAutofillData`, `getIndexKey`
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/repository/AutofillRepository.kt` — Called on DB open (via factory methods)
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/service/KiyoAutofillService.kt` — Per-request repository creation

**Antipattern**: Performing auth-dependent init in AutofillService.onCreate() — use lazy init per-request.

**Origin**: Seed glossary (2026-09-04)

---

### DatabaseKeyGenerator

**Definition**: Simple utility object generating fresh 256-bit AES keys for DB_KEY and INDEX_KEY. Called by `DatabaseKeyManager.generateAndStoreKey` and `getIndexKey` (first call).

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/DatabaseKeyGenerator.kt` — Implementation (`generate()`)
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/DatabaseKeyManager.kt` — Called on first key creation

**Antipattern**: Using for any key that needs user auth binding — this generates raw random keys only.

**Origin**: Added 2026-09-04 (audit)

---

### KeystoreManager

**Definition**: Native Kotlin manager for Android Keystore entries: `kiyo_master_key` (autofill, auth-required when lock screen enabled), `kiyo_index_master_key` (non-auth index key wrapper, alias owned by DatabaseKeyManager), `kiyo_secure_master_key` (biometric vault, separate). Handles creation, retrieval, encryption/decryption of wrapping keys, security upgrade/downgrade checks. No caching — every call reads current Keystore state.

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/KeystoreManager.kt` — `createKey`, `getOrCreateKey`, `deleteKey`, `encrypt`/`decrypt`, `needsSecurityUpgrade`/`isSecurityDowngrade`
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/DatabaseKeyManager.kt` — Uses KeystoreManager for `kiyo_master_key[_N]` and `kiyo_index_master_key`

**Antipattern**: Direct Keystore API calls scattered — centralise here.

**Origin**: Seed glossary (2026-09-04)

---

### KeystoreProvider

**Definition**: Interface for keystore operations (`getOrCreateKey`, `encrypt`, `decrypt`) to enable testing (mockk). Implemented by `KeystoreManager`.

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/KeystoreProvider.kt` — Interface definition
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/KeystoreManager.kt` — Implementation

**Antipattern**: Direct KeystoreManager static calls in testable code — depend on interface.

**Origin**: Added 2026-09-04 (audit)

---

### SecureKeyManager

**Definition**: Native Kotlin manager for the `kiyo_secure_master_key` Keystore entry. **Not used by the production biometric flow** — `BiometricAuthHelper` owns that alias directly. Currently referenced only by androidTest setup (`TestSecurityInitializer`).

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/securekey/SecureKeyManager.kt` — Implementation
- `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/e2e/testutil/TestSecurityInitializer.kt` — Test setup

**Antipattern**: Confusing with DatabaseKeyManager — different key, different Keystore alias, different auth flow. Assuming per-vault keys — there is only one global biometric key.

**Origin**: Seed glossary (2026-09-04), updated 2026-12-04 (production usage removed)

---

### KiyoSecureKeyPlugin

**Definition**: Capacitor plugin (Kotlin) bridging React `KiyoSecureKey` TS plugin to native `BiometricAuthHelper`. Exposes `storeKey`, `unlockKeyWithBiometric`, `deleteKey`, `hasKey`, `isBiometryAvailable` without `vaultId` (global key).

**Used in**:
- `src/plugins/kiyosecurekey.ts` — TS plugin definition
- `android/app/src/main/java/io/github/chansoo1280/kiyo/capacitor/KiyoSecureKeyPlugin.kt` — Native plugin implementation
- `android/app/src/main/java/io/github/chansoo1280/kiyo/securekey/BiometricAuthHelper.kt` — Called for biometric operations

**Antipattern**: Passing `vaultId` — biometric key is global (removed 2026-09-04).

**Origin**: Added 2026-09-04 (audit)

---

### BiometricAuthHelper

**Definition**: Native Kotlin helper for biometric authentication using non-crypto prompt + init/doFinal pattern (CryptoObject causes Keystore2 crash, see `docs/decisions/0002-biometric-no-cryptoobject.md`). Handles BiometricPrompt, encryption/decryption of the exported vault key (raw `cryptoKey` bytes) with `kiyo_secure_master_key`. This is an allowed Keystore-wrapped exception in CONSTITUTION.md §5. Manages a **single global** biometric-protected key (not per-vault). Stores encrypted key in SharedPreferences (`ENCRYPTED_KEY_KEY`).

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/securekey/BiometricAuthHelper.kt` — `authenticate()`, `storeKey`, `unlockKeyWithBiometric`, `deleteKey`, `hasKey`, `isBiometryAvailable`
- `android/app/src/main/java/io/github/chansoo1280/kiyo/capacitor/KiyoSecureKeyPlugin.kt` — Capacitor bridge for biometric unlock

**Antipattern**: Using for autofill auth — autofill uses `kiyo_master_key` with standard Keystore auth, not CryptoObject. Assuming per-vault keys — there is only one global biometric key.

**Origin**: Seed glossary (2026-09-04), updated 2026-09-04 (global key)

---

### BiometricKeyCorruptedException

**Definition**: Exception thrown by `BiometricAuthHelper.unlockKeyWithBiometric` when stored encrypted key data fails GCM tag verification (AEADBadTagException). Indicates stored key material is corrupted or from a previous enrollment cycle. UI must guide user to re-enroll biometric.

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/securekey/BiometricAuthHelper.kt` — Exception definition (nested class), thrown on AEADBadTagException in `unlockKeyWithBiometric`

**Antipattern**: Silently swallowing — user must be informed to re-enroll.

**Origin**: Added 2026-09-04 (audit)

---

### EncryptedKey (data class)

**Definition**: Data class holding IV + ciphertext (with GCM tag) for wrapped keys. Used by `KeystoreManager`, `SecureKeyManager`, `DatabaseKeyManager` for wrapping/unwrapping `dbKey`, `indexKey`, and secure vault key. JSON serializable with base64 encoding.

**Used in**:
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/EncryptedKey.kt` — `EncryptedKey` definition
- `android/app/src/main/java/io/github/chansoo1280/kiyo/security/DatabaseKeyManager.kt` — DB_KEY / index key wrapping

**Antipattern**: Using raw ByteArray without IV — GCM requires IV for decryption.

**Origin**: Added 2026-09-04 (audit)

---

### Capacitor Bridge

**Definition**: The communication layer between React (WebView) and Android Native. KIYO uses `KiyoAutofillPlugin` (TS) ↔ `KiyoAutofillPlugin` (Kotlin) for autofill sync, and `KiyoSecureKeyPlugin` for biometric vault unlock. What crosses the bridge: autofill sync sends decrypted account data (including passwords) to the native SQLCipher DB, and biometric enrollment (`KiyoSecureKey.storeKey`) sends the vault key as base64 once, to be wrapped by `kiyo_secure_master_key`. Both are listed exceptions in `docs/specs/security.md`.

**Used in**:
- `src/plugins/kiyoautofill.ts` — TS plugin definition
- `android/app/src/main/java/io/github/chansoo1280/kiyo/capacitor/KiyoAutofillPlugin.kt` — Native plugin implementation
- `src/plugins/kiyosecurekey.ts` / `android/app/src/main/java/io/github/chansoo1280/kiyo/capacitor/KiyoSecureKeyPlugin.kt` — Biometric bridge

**Antipattern**: Sending keys across the bridge outside the documented paths above. `dbKey` never leaves the native process.

**Origin**: Seed glossary (2026-09-04)

---

### syncAutofillToken (deprecated)

**Definition**: Former bridge call to sync React auth state to AutofillService. **Deprecated/no-op** — Autofill now uses pure Keystore-based auth only. Kept in glossary as a historical marker.

**Used in**:
- Removed from code; no remaining references

**Antipattern**: Reviving this call — AutofillService must not depend on React process auth state.

**Origin**: Seed glossary (2026-09-04)

---

### AutofillTestLogin (dev page)

**Definition**: Development/test page at `/autofill-test` route. Provides a login form with proper `autoComplete` attributes (`username`/`current-password`) to test Android AutofillService integration. Not a production feature.

**Used in**:
- `src/pages/AutofillTestLogin.tsx` — Page component
- `src/App.tsx` — Route registration (lazy-loaded only when `import.meta.env.DEV`)

**Antipattern**: Including in production build — keep the `import.meta.env.DEV` gate.

**Origin**: Added 2026-09-04 (audit)

---

### buildSnapshotFromStores

**Definition**: Read-only helper that composes a `KiyoVaultData` JSON from current in-memory stores (`accountStore`, `templateStore`, `metadataStore`) plus `fileName` + timestamp. Does NOT persist — caller decides where to write (fileTable, backup export, etc.). Used by `saveStoresToFile`, `backupDataFile`.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation; called by `saveStoresToFile`, `backupDataFile`

**Antipattern**: Expecting this to save to disk — it only builds the JSON object.

**Origin**: Added 2026-09-04 (audit)

---

### loadVaultToStores

**Definition**: Distributes a decrypted `KiyoVaultData` into the three stores (`accountStore.init`, `templateStore.init`, `metadataStore.init`) and sets `sessionStore.initialized = true`. Called after unlock/import/plaintext activation. Does NOT touch session cryptoKey/salt — caller must set up session first via `setupVaultSession`.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation; called by `activatePlaintextVault`, `unlockVault`, `openImportedDataFile`
- `src/pages/Auth.tsx`, `src/pages/RootRedirect.tsx` — Biometric unlock / session restore

**Antipattern**: Calling without session already set up — stores will have data but session won't have cryptoKey for encryption.

**Origin**: Added 2026-09-04 (audit)

---

### saveStoresToFile

**Definition**: Orchestration function: builds snapshot via `buildSnapshotFromStores` and writes it through `saveVault` (encrypts if session has `cryptoKey`+`salt`). Stores do not call it directly: they call `requestSave()` from `src/persistence/persistencePort.ts`, and the Vault Persistence Coordinator handles the save (CONSTITUTION.md §4). No-op if no active file.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation
- `src/store/accountStore.ts`, `src/store/templateStore.ts` — Trigger saves via `requestSave()` after mutations

**Antipattern**: Calling manually when stores haven't changed — creates unnecessary write.

**Origin**: Added 2026-09-04 (audit)

---

### backupDataFile

**Definition**: Exports the current vault as a user-initiated backup file. Uses `buildSnapshotFromStores` to compose vault data, optionally encrypts with `createEncryptedVault` if PIN provided, then writes via `exportBackupFile`. Returns the decrypted `KiyoVaultData` for confirmation. Distinct from `saveStoresToFile` (auto-save) and `exportVaultFile` (higher-level backup with UI integration).

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation
- `src/pages/Settings/components/DataSection.tsx` — Backup dialog confirm handler

**Antipattern**: Confusing with `saveStoresToFile` (auto-save after mutations) or `exportVaultFile` (Settings UI backup flow — function does not exist in this codebase; backup is `backupDataFile`).

**Origin**: Added 2026-09-04 (audit)

---

### BUILTIN_TEMPLATES

**Definition**: Array of default templates seeded into every new vault. Includes common credential types (login, credit card, identity, etc.). Each template gets a deterministic ID (`String(i+1)`) and timestamps at vault creation.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Seeded in `createDataFile`
- `src/constants/builtinTemplates.ts` — Template definitions

**Antipattern**: Modifying built-in templates after vault creation — they are only seeds; user modifications create new templates in the vault.

**Origin**: Added 2026-09-04 (audit)

---

### changePin

**Definition**: Re-encrypts the active vault with a new PIN. Derives new `cryptoKey` + `salt` from the new PIN, calls `setupVaultSession` to update in-memory session, then persists via `saveStoresToFile`. Works for both encrypted and plaintext vaults (plaintext → encrypted transition).

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation (also rotates the auto-backup key)
- `src/pages/Settings/components/SecuritySection.tsx` — PIN change UI

**Antipattern**: Calling without active file — throws "활성 데이터 파일이 없습니다."

**Origin**: Added 2026-09-04 (audit)

---

### createDataFile

**Definition**: Creates a new vault file (encrypted or plaintext). Normalizes file name, resolves collisions with `(1)`, `(2)` suffixes, initializes stores with built-in templates and optional dev seed accounts, sets up session via `setupVaultSession`, encrypts if PIN provided, writes to `fileTable`. Returns the created `KiyoVaultData`.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation
- `src/pages/CreateVault/index.tsx` — Create vault page
- `src/persistence/vaultFileCompat.integration.test.ts` — Integration tests

**Antipattern**: Calling with empty fileName — throws "fileName is empty" via `normalizeDataFileName` guard.

**Origin**: Added 2026-09-04 (audit)

---

### devAccounts

**Definition**: Development-only seed accounts injected into new vaults when `import.meta.env.DEV && !import.meta.env.VITE_E2E`. Excluded from E2E tests and production builds. Provides sample data for manual testing.

**Used in**:
- `src/constants/devAccounts.ts` — Definition
- `src/persistence/vaultPersistence.ts` — Injected in `createDataFile`

**Antipattern**: Expecting dev accounts in E2E or production — they are explicitly gated out.

**Origin**: Added 2026-09-04 (audit)

---

### exportBackupFile / writeBackupToUri / readBackupFromUri / pickBackupFolder

**Definition**: File export/import operations via SAF (Android) or download/picker (web).
- `exportBackupFile`: Saves vault data (encrypted or plaintext) to user-chosen location.
- `writeBackupToUri` / `readBackupFromUri`: Persistent URI read/write for auto-backup.
- `pickBackupFolder`: SAF folder picker for auto-backup destination.

**Used in**:
- `src/files/externalFile.ts` — All implementations (`exportBackupFile`, `writeBackupToUri`, `readBackupFromUri`, `pickBackupFolder`)
- `src/pages/Settings/components/DataSection.tsx` — Backup/restore UI, auto-backup setup (`pickBackupFolder`)

**Antipattern**: Calling web-incompatible functions (`pickBackupFolder`, `writeBackupToUri`) without `isNativeFileStorageAvailable()` guard.

**Origin**: Added 2026-09-04 (audit)

---

### FileStorageError / FileStorageErrorCode

**Definition**: Structured error type for all file storage operations. Carries `code` (from `FileStorageErrorCode` enum), `message`, `originalError`, `fileName`, `operation`, `timestamp`. Static factory methods for common cases (`fileNotFound`, `encryptionError`, `pinMismatch`, etc.). `isFileStorageError` / `getErrorCode` / `getErrorMessage` helpers for type narrowing.

**Used in**:
- `src/database/fileStorage.error.ts` — Definition and factories
- `src/persistence/vaultEnvelope.ts` — Thrown/caught in pipeline functions
- `src/files/externalFile.ts` — Thrown/caught in export/import

**Antipattern**: Throwing raw `Error` in storage layer — always wrap via `FileStorageError.create()` for consistent handling.

**Origin**: Added 2026-09-04 (audit)

---

### normalizeDataFileName

**Definition**: Normalizes vault file names: trims whitespace, defaults to `"kiyo-data"`, ensures `.json` suffix. Pure function, no side effects. Used by `createDataFile`, `exportBackupFile`, and import flows.

**Used in**:
- `src/files/externalFile.ts` — Implementation; `exportBackupFile` input normalization
- `src/persistence/vaultPersistence.ts` — `createDataFile` input normalization

**Antipattern**: Passing unnormalized names to `fileTable.upsertFileRecord` — PK collision or missing extension.

**Origin**: Added 2026-09-04 (audit)

---

### openImportedDataFile

**Definition**: Imports a vault from a JSON string (backup file). Parses JSON, validates via `isKiyoFile`, decrypts if encrypted (requires PIN), resolves file name collisions, loads data into stores via `loadVaultToStores`, sets up session via `setupVaultSession`, and persists to `fileTable`. Returns decrypted `KiyoVaultData` or `null` on wrong PIN.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation
- `src/pages/Settings/components/DataSection.tsx`, `src/pages/Home.tsx` — Restore / open-file handlers

**Antipattern**: Calling without valid PIN for encrypted backups — returns `null`; caller must handle.

**Origin**: Added 2026-09-04 (audit)

---

### isKiyoFile

**Definition**: Type guard that validates an unknown value as `KiyoVaultData` (decrypted vault structure). Checks for version 1, string `fileName`, number `updatedAt`, and arrays for `accounts`, `templates`, `metadata`. Used to validate imported/decrypted data before loading into stores.

**Used in**:
- `src/persistence/vaultEnvelope.ts` — Implementation
- `src/persistence/vaultPersistence.ts` — Called in `openImportedDataFile`
- `src/persistence/vaultEnvelope.test.ts` — Type guard tests

**Antipattern**: Using as encryption format check — it validates decrypted structure only; use `isEncryptedKiyoVaultData` for on-disk format.

**Origin**: Added 2026-09-04 (audit)

---

### vaultId (bridge) — DEPRECATED

**Definition**: Former identifier used in Capacitor bridge calls (`KiyoSecureKey` plugin) to reference a vault file. **Removed** — biometric key is now global (single key for all vaults). The native `BiometricAuthHelper` uses a single `ENCRYPTED_KEY_KEY` in SharedPreferences regardless of vault.

**Used in**:
- *Removed from:* `src/plugins/kiyosecurekey.ts`, `src/pages/Auth.tsx`, `src/pages/Settings/components/SecuritySection.tsx`
- *Removed from native:* `KiyoSecureKeyPlugin.kt`, `BiometricAuthHelper.kt`

**Antipattern**: Assuming per-vault biometric keys — there is only one global biometric-protected key.

**Origin**: Deprecated 2026-09-04 (global key design)

---

### KiyoVaultData

**Definition**: The decrypted vault JSON structure (version 1): `{ fileName, updatedAt, accounts: Account[], templates: Template[], metadata: FileMetadata[] }`. This is the in-memory representation after decryption. Never stored to disk in plaintext.

**Used in**:
- `src/models/vault.ts` — Type definition
- `src/persistence/vaultEnvelope.ts` — `decryptVaultData`
- `src/persistence/vaultPersistence.ts` — `loadVaultToStores`, `buildSnapshotFromStores`
- `src/crypto/encryption.ts` — `encryptData`/`decryptData` input/output

**Antipattern**: Persisting this to disk — must be encrypted as `EncryptedKiyoVaultData` first.

**Origin**: Added 2026-09-04 (audit)

---

### EncryptedKiyoVaultData

**Definition**: The on-disk wire format for an encrypted vault: `{ version: 1, encrypted: true, salt: string (base64), iv: string (base64), ciphertext: string (base64) }`. This is what gets stored in the Files table and exported/imported as backup files.

**Used in**:
- `src/crypto/encryption.ts` — Type definition, `isEncryptedKiyoVaultData` guard (also declared in `src/models/vault.ts`)
- `src/database/fileTable.ts` — `upsertFileRecord`, `getFileInfo` return type
- `src/persistence/vaultEnvelope.ts` — `createEncryptedVault` output, `decryptVaultData` input
- `src/pages/Auth.tsx` — Biometric unlock flow

**Antipattern**: Treating as decrypted data — always decrypt via `decryptVaultData` before accessing accounts/templates.

**Origin**: Added 2026-09-04 (audit)

---

### FileMetadata

**Definition**: Per-file metadata stored inside the vault blob: `{ id: number, version: string, createdAt: number }`. Part of `KiyoVaultData.metadata` array. Used for vault version tracking and migration history.

**Used in**:
- `src/models/vault.ts` — Type definition
- `src/persistence/vaultPersistence.ts` — Included in vault snapshot

**Antipattern**: Confusing with `FileRecord` (the Dexie row metadata) — `FileMetadata` lives inside the encrypted blob; `FileRecord` is the Dexie table row.

**Origin**: Added 2026-09-04 (audit)

---

### FileRecord

**Definition**: The Dexie table row for the `files` table (v15+). PK = `id` (which equals `fileName`). Fields: `{ id, fileName, fileData (JSON string), encrypted, salt?, createdAt, updatedAt }`. This is the on-disk IndexedDB row — distinct from `FileMetadata` (inside encrypted blob) and `ActiveFileInfo` (parsed runtime type).

**Used in**:
- `src/database/db.ts` — Dexie schema definition (re-exported from `src/database/fileTable.ts`)
- `src/database/fileTable.ts` — CRUD methods, `getFileRecord`, `getAllFiles`
- `src/persistence/vaultPersistence.ts` — `upsertFileRecord` calls
- `src/pages/RootRedirect.test.tsx` — Test mocks

**Antipattern**: Confusing with `FileMetadata` (inside vault blob) or `ActiveFileInfo` (parsed runtime type with Uint8Array salt). The `salt` field here is base64 string, not Uint8Array.

**Origin**: Added 2026-09-04 (audit)

---

### ActiveFileInfo

**Definition**: The parsed runtime type returned by `fileTable.getFileInfo()`. Discriminated union: encrypted (`{ encrypted: true, fileData: EncryptedKiyoVaultData, salt: Uint8Array, activeFileName: string }`), plaintext (`{ encrypted: false, fileData: KiyoVaultData, salt: null, activeFileName: string }`), or missing/stale (`{ encrypted: false, fileData: null, salt: null, activeFileName: null }`). Salt is Uint8Array (not base64).

**Used in**:
- `src/database/fileTable.ts` — Type definition
- `src/hooks/useFileAuthGuard.ts` — Guard logic
- `src/pages/RootRedirect.tsx` — Routing decisions
- `src/pages/RootRedirect.test.tsx`, `src/pages/Home.test.tsx` — Test mocks

**Antipattern**: Confusing with `FileRecord` (raw DB row, salt is base64 string) or treating `activeFileName: null` as a valid file — it means stale/missing.

**Origin**: Added 2026-09-04 (audit)

---

### lastSyncedAutofillCount (née lastAutofillAccountCount)

**Definition**: The count of accounts in the native AutofillService SQLCipher DB, cached in React session store after a successful sync. Represents **native-side state** (AutofillRepository row count), not React account count. Persisted to localStorage via session store `partialize`.

**Used in**:
- `src/store/sessionStore.ts` — State field (persisted), initial value, `setLastSyncedAutofillCount`
- `src/pages/Settings/components/AutofillSection.tsx` — Displayed as "자동완성 DB: N개", updated on sync/clear

**Antipattern**: Treating as React account count — React accounts = `useAccountStore().accounts.length`. Autofill DB may have different count due to sync errors, filtering, or native-only entries.

**Origin**: Added 2026-09-04 (audit — drift detected)

---

### Files Table (Dexie)

**Definition**: The Dexie/IndexedDB table storing encrypted vault files. Each row = one vault file (encrypted blob + metadata: fileName, salt, version, createdAt). PK = fileName (string).

**Used in**:
- `src/database/db.ts` — Dexie schema definition
- `src/database/fileTable.ts` — CRUD methods (`getFileRecord`, `getFileInfo`, `upsertFileRecord`, `getAllFiles`)
- `src/persistence/vaultPersistence.ts` — `upsertFileRecord` calls

**Antipattern**: Storing decrypted accounts as separate rows — accounts are encrypted inside the vault blob.

**Origin**: Seed glossary (2026-09-04)

---

### setupVaultSession

**Definition**: Stores vault info (`fileName`, `cryptoKey`, `salt`) into session store. Autofill token sync is no longer performed — AutofillService relies purely on Android Keystore-based auth.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation; called by `unlockVault`, `createDataFile`, `openImportedDataFile`, `changePin`
- `src/pages/Home.tsx` — Session setup when opening a file

**Antipattern**: Expecting this to sync auth state to AutofillService — that was `syncAutofillToken`, now removed.

**Origin**: Added 2026-09-04 (audit)

---

### activatePlaintextVault

**Definition**: Activates a plaintext (unencrypted) vault file. Sets up session without cryptoKey/salt, loads data into stores via `loadVaultToStores`. Used by Home plaintext entry point.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation
- `src/hooks/useFileAuthGuard.ts` — Called for plaintext vault routing
- `src/pages/Home.tsx` — Called when user selects plaintext file

**Antipattern**: Calling on an encrypted vault — throws "vault is encrypted, use unlockVault".

**Origin**: Added 2026-09-04 (audit)

---

### closeDataFile

**Definition**: Full vault close: clears entire session (`clearSession`) and the cached auto-backup key, clears all stores (`clearAccounts`/`clearTemplates`/`clearMetadata`), and on Android clears autofill accounts + biometric key via Capacitor plugins.

**Used in**:
- `src/persistence/vaultPersistence.ts` — Implementation
- `src/pages/Auth.tsx`, `src/pages/Settings/index.tsx` — Back to home / close vault handlers

**Antipattern**: Expecting this to only lock — it fully clears session and stores. Use `lockVault` for lock-only.

**Origin**: Added 2026-09-04 (audit)
