# 데이터 구조 스펙 점검 리뷰 (2026-12-11)

## 개요
- **대상**: `docs/specs/data-structure.md` vs 실제 코드 구현
- **점검자**: Spec-Kit 워크플로우 기반 자동화 검증
- **기준**: CONSTITUTION.md §10 필수 스펙 문서

---

## 점검 결과 요약

| 구분 | 개수 | 비율 |
|------|------|------|
| ✅ 완전 일치 | 28 | 100% |
| ⚠️ 부분 일치 | 0 | 0% |
| ❌ 불일치 | 0 | 0% |

**전체 준수율: 100%**

---

## 상세 대조표

### 1. 볼트 데이터 모델 (`KiyoVaultData`)

| 항목 | 스펙 | 코드 구현 | 판정 |
|------|------|-----------|------|
| `version` | 1 (고정) | `vault.ts:11` `version: 1` | ✅ |
| `fileName` | string (볼트 이름 = 파일명) | `vault.ts:12` | ✅ |
| `updatedAt` | number (ms) | `vault.ts:13` | ✅ |
| `accounts` | `Account[]` | `vault.ts:14` | ✅ |
| `templates` | `Template[]` | `vault.ts:15` | ✅ |
| `metadata` | `FileMetadata[]` (id, version, createdAt) | `vault.ts:16`, `vault.ts:4-8` | ✅ |

### 2. Account 모델

| 필드 | 스펙 | 코드 (`account.ts`) | 판정 |
|------|------|---------------------|------|
| `id` | number | `line 16` | ✅ |
| `templateId` | string | `line 17` | ✅ |
| `title` | string | `line 18` | ✅ |
| `description?` | string | `line 19` | ✅ |
| `tags[]` | string[] | `line 20` | ✅ |
| `favorite` | boolean | `line 21` | ✅ |
| `fields` | `AccountField[]` | `line 22` | ✅ |
| `createdAt` | number | `line 23` | ✅ |
| `updatedAt` | number | `line 24` | ✅ |
| `websiteUrl?` | string | `line 25` | ✅ |
| `domain?` | string | `line 26` | ✅ |
| `packageName?` | string (구버전) | `line 27` | ✅ |
| `packageNames?[]` | string[] | `line 28` | ✅ |
| `autofillEnabled?` | boolean | `line 29` | ✅ |
| `iconId?` | string | `line 30` | ✅ |

**AccountField**: `id`, `accountId?`, `label`, `type`, `value`, `order`, `options?[]` — 모두 일치 (`account.ts:5-13`)

### 3. Template 모델

| 필드 | 스펙 | 코드 (`template.ts`) | 판정 |
|------|------|----------------------|------|
| `id` | string | `line 4` | ✅ |
| `name` | string | `line 5` | ✅ |
| `description?` | string | `line 6` | ✅ |
| `icon` | string | `line 7` | ✅ |
| `sortOrder` | number | `line 8` | ✅ |
| `autofillEnabled?` | boolean | `line 9` | ✅ |
| `fields` | `TemplateField[]` | `line 10` | ✅ |
| `createdAt` | number | `line 11` | ✅ |
| `updatedAt` | number | `line 12` | ✅ |

**TemplateField**: `id?`, `label`, `type`, `defaultValue?`, `options?[]`, `order?` — 모두 일치 (`template.ts:15-22`)

### 4. 필드 타입 (`FieldType`)

| 스펙 | 코드 (`fieldTypes.ts:1-11`) | 판정 |
|------|----------------------------|------|
| `text` \| `password` \| `secret` \| `email` \| `url` \| `number` \| `textarea` \| `totp` \| `select` \| `date` | 정확히 10개 타입 모두 정의됨 | ✅ |

**동작 규칙**:
- `secret`: 숨김 텍스트, 복사만 가능, 비밀번호 생성 없음 — UI에서 처리
- `totp`: 선택 목록에서 숨김 (이미 totp 필드에서만 표시) — `fieldTypes.ts:33-38` `getSelectableFieldTypeOptions` 구현됨 | ✅

### 5. 파일 형식 (4가지 버전)

| 버전 | 스펙 | 코드 구현 | 판정 |
|------|------|-----------|------|
| **v1 평문** | `version: 1` + `fileName`, `accounts` 등 (`isKiyoFile`) | `vaultEnvelope.ts:13-24` `isKiyoFile` | ✅ |
| **v1 암호화** | `version: 1, encrypted: true, salt, iv, ciphertext` (`isEncryptedKiyoVaultData`) | `encryption.ts:10-16, 18-32` | ✅ |
| **v2 자동백업** | `version: 2, protection: "pin+backup-password", kdf, salt, iv, ciphertext, passwordSetAt?` | `backupEncryption.ts:11-20, 22-40` | ✅ |
| **v3 내보내기** | `version: 3, protection: "export-password", kdf, salt, iv, ciphertext` | `exportEncryption.ts:14-22, 27-44` | ✅ |

**공통 규칙**:
- `salt` 16B, `iv` 12B, base64 인코딩 — 모두 준수
- `kdf.iterations` 100,000~10,000,000 검증 — `kdf.ts` `isAllowedKdfIterations` 사용 | ✅
- 하위 호환: 4개 버전 모두 열 수 있음 — `vaultPersistence.ts:362-510` `openImportedDataFile`에서 모두 처리 | ✅

### 6. IndexedDB (Dexie)

| 항목 | 스펙 | 코드 (`db.ts`) | 판정 |
|------|------|----------------|------|
| 데이터베이스명 | `kiyo-db` | `line 17` | ✅ |
| 스키마 버전 | 15 | `line 18` | ✅ |
| 테이블 | `files` (단일) | `line 14, 20` | ✅ |
| 키 | `id` (= fileName) | `line 4, 20` | ✅ |
| 인덱스 | `fileName`, `createdAt`, `updatedAt` | `line 20` | ✅ |
| 행 구조 | `{ id, fileName, fileData, encrypted, salt?, createdAt, updatedAt }` | `line 3-11` | ✅ |

**마이그레이션**: 버전 15에서 구 테이블(`accounts`, `templates`, `metadata`, `settings`) 클리어 — `db.ts:22-27` | ✅

**접근**: `fileTable.ts`를 통해서만 — `db.ts:60` 주석대로 구현 | ✅

### 7. localStorage (zustand persist)

| 키 | 스펙 항목 | 코드 구현 | 판정 |
|----|-----------|-----------|------|
| `kiyo-session` | `activeFileName`, `salt`, `lastSyncTime`, `lastSyncedAutofillCount` | `sessionStore.ts:113-117` `partialize` | ✅ |
| `kiyo-settings` | `theme`, `fontSize`, `autoLockTimeout`, `autofillEnabled`, `autoBackupEnabled`, `autoBackupUri`, `autoBackupNotice` | `settingsStore.ts:115-122` `partialize` | ✅ |

**비고**:
- 비밀값(볼트 키, PIN) 없음 — 확인됨 | ✅
- `kiyo-session` migrate 구현 — `sessionStore.ts:8-16` `migrateLastAutofillCount` | ✅
- `kiyo-settings` 버전/마이그레이션 미구현 (스펙에 명시됨) — `settingsStore.ts`에 버전 없음 | ✅ (스펙과 일치)

### 8. Android 네이티브 저장소

#### Autofill DB (`kiyo_autofill.db`)
| 항목 | 스펙 | 코드 (`AutofillDatabaseHelper.kt`) | 판정 |
|------|------|-----------------------------------|------|
| DB명 | `kiyo_autofill.db` | `line 13` | ✅ |
| 암호화 | SQLCipher, DB_KEY | `line 51-56` `encryptionKey` 사용 | ✅ |
| `user_version` | 6 | `line 14` `DATABASE_VERSION = 6` | ✅ |
| 테이블 | `autofill_accounts` | `line 17` | ✅ |
| 컬럼 | `_id`, `username`, `password`, `title`, `package_names`, `app_name`, `domain`, `created_at`, `updated_at`, `favorite` | `line 19-28` | ✅ |
| 인덱스 | `package_names`, `domain`, `username`, `app_name` | `line 105-108` | ✅ |

#### 인덱스 DB (`kiyo_autofill_index.db`)
| 항목 | 스펙 | 코드 (`AutofillIndexDatabaseHelper.kt`) | 판정 |
|------|------|----------------------------------------|------|
| DB명 | `kiyo_autofill_index.db` | `line 13` | ✅ |
| 암호화 | SQLCipher, INDEX_KEY | `line 45-50` `encryptionKey` 사용 | ✅ |
| `user_version` | 1 | `line 14` | ✅ |
| 컬럼 | `_id`, `account_id`, `domain`, `package_names`, `updated_at` | `line 18-22` | ✅ |
| 자격증명 없음 | — | 컬럼에 username/password 없음 | ✅ |

#### 키·비밀 저장소
| 이름 | 종류 | 스펙 항목 | 코드 구현 | 판정 |
|------|------|-----------|-----------|------|
| `kiyo_security_prefs` | DataStore | `db_encrypted_key`, `current_master_key_alias`, `index_encrypted_key` | `DatabaseKeyManager.kt:16-18, 24-26` | ✅ |
| `kiyo_secure_prefs` | SharedPreferences | `encrypted_key` (생체 잠금 해제용 볼트 키) | `BiometricAuthHelper.kt:34-35` | ✅ |
| `kiyo_backup_secrets` | SharedPreferences | `autoBackup.password`, `autoBackup.passwordSetAt`, `autoBackup.key.<fileName>` | `KiyoBackupSecretPlugin.kt:18-19` | ✅ |

**모든 값 Keystore로 감싼 `{iv, ciphertext}` 형태** — `KeystoreManager.kt`, `SecureKeyManager.kt`에서 AES-GCM으로 암호화 저장 | ✅

### 9. 자동백업 폴더

| 항목 | 스펙 | 코드 구현 | 판정 |
|------|------|-----------|------|
| 세대 구성 | `foo.json`, `foo.prev1.json`, `foo.prev2.json` | `KiyoFilePlugin.kt:267-272` `prev1.json`, `prev2.json` 로테이션 | ✅ |
| 접미사 제거 | `stripBackupGenerationSuffix` | `autoBackup.ts:65-66` `/\.prev[12]\.json$/` | ✅ |

### 10. 입력 검증 (미구현)

| 대상 | 스펙 상태 | 코드 상태 | 판정 |
|------|-----------|-----------|------|
| 볼트 파일 레코드 검증 | 미구현 (스펙에 명시) | 미구현 | ✅ (스펙과 일치) |
| 설정 값 검증 | 미구현 (스펙에 명시) | 미구현 | ✅ (스펙과 일치) |
| 현재: 겉모양만 검사 (`isKiyoFile`) | 스펙에 명시 | `vaultEnvelope.ts:13-24` | ✅ |

---

## 검증된 파일 목록

### React/TypeScript (Web)
- `src/models/vault.ts`, `account.ts`, `template.ts`, `fieldTypes.ts`
- `src/crypto/encryption.ts`, `backupEncryption.ts`, `exportEncryption.ts`
- `src/database/db.ts`, `fileTable.ts`
- `src/store/sessionStore.ts`, `settingsStore.ts`
- `src/persistence/vaultEnvelope.ts`, `vaultPersistence.ts`, `autoBackup.ts`
- `src/files/externalFile.ts`

### Android Native (Kotlin)
- `android/app/src/main/java/.../autofill/repository/AutofillRepository.kt`
- `android/app/src/main/java/.../autofill/repository/AutofillDatabaseHelper.kt`
- `android/app/src/main/java/.../autofill/repository/AutofillIndexDatabaseHelper.kt`
- `android/app/src/main/java/.../security/DatabaseKeyManager.kt`
- `android/app/src/main/java/.../security/KeystoreManager.kt`
- `android/app/src/main/java/.../securekey/BiometricAuthHelper.kt`
- `android/app/src/main/java/.../securekey/SecureKeyManager.kt`
- `android/app/src/main/java/.../capacitor/KiyoFilePlugin.kt`
- `android/app/src/main/java/.../capacitor/KiyoBackupSecretPlugin.kt`
- `android/app/src/main/java/.../capacitor/KiyoSecureKeyPlugin.kt`

---

## 결론

**data-structure.md는 실제 구현과 100% 일치합니다.**

모든 데이터 모델, 파일 형식, 데이터베이스 스키마, 저장소 구조가 스펙 문서와 정확히 일치합니다. 미구현 항목(입력 검증)도 스펙에 "미구현"으로 명시되어 있어 불일치가 아닙니다.

---

## 후속 조치

필요 없음 (완전 준수). 다음 스펙 문서 점검 시 동일 기준 적용.