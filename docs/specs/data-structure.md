# 데이터 구조 스펙

- 성격: KIYO가 저장하는 모든 데이터의 형식과 위치를 정리한 필수 스펙 문서다(헌법 §10). 저장 형식이나 스키마를 바꾸는 PR은 같은 PR에서 이 문서를 고친다.
- 기준: `dev` 2026-12-04

## 1. 볼트 (`KiyoVaultData`, `src/models/vault.ts`)

볼트 하나는 아래 객체 하나다. 암호화할 때는 이 객체 전체를 JSON으로 만들어 한 블록으로 암호화한다(계정 단위 암호화 아님).

```ts
interface KiyoVaultData {
  version: 1;
  fileName: string;      // 볼트 이름 = 파일 이름 (예: "foo.json")
  updatedAt: number;     // ms
  accounts: Account[];
  templates: Template[];
  metadata: { id: number; version: string; createdAt: number }[];
}
```

### Account (`src/models/account.ts`)
`id`(number), `templateId`, `title`, `description?`, `tags[]`, `favorite`, `fields: AccountField[]`, `createdAt`, `updatedAt`, `websiteUrl?`, `domain?`, `packageName?`(구버전), `packageNames?[]`

`AccountField`: `id`, `accountId?`, `label`, `type`, `value`, `order`, `options?[]`

### Template (`src/models/template.ts`)
`id`(string), `name`, `description?`, `icon`, `sortOrder`, `fields: TemplateField[]`, `createdAt`, `updatedAt`

`TemplateField`: `id?`, `label`, `type`, `defaultValue?`, `options?[]`, `order?`

### 필드 타입 (`src/models/fieldTypes.ts`)
`text` | `password` | `email` | `url` | `number` | `textarea` | `totp` | `select` | `date`

## 2. 파일 형식

| 형식 | 판별 | 내용 |
| --- | --- | --- |
| v1 평문 | `version: 1` + `fileName`, `accounts` 등 (`isKiyoFile`) | `KiyoVaultData` 그대로 |
| v1 암호화 | `version: 1, encrypted: true, salt, iv, ciphertext` (`isEncryptedKiyoVaultData`) | AES-GCM-256(JSON(`KiyoVaultData`)), 키는 PIN 기반([security.md](security.md) 2장) |
| v2 자동백업 | `version: 2, encrypted: true, protection: "pin+backup-password", kdf, salt, iv, ciphertext, passwordSetAt?` | 키는 PIN + 자동백업 비밀번호 기반([auto-backup.md](auto-backup.md) 4.1) |

- `salt`, `iv`, `ciphertext`는 base64. salt 16바이트, iv 12바이트, iv는 저장마다 새로 만든다.
- 하위 호환: 위 세 형식은 모두 계속 열 수 있어야 한다. `e2e/fixtures/vault-files/`의 샘플과 `e2e/16-vault-file-versions.spec.ts`가 이를 검증한다. 형식을 바꾸면 버전을 올리고 샘플과 테스트를 더한다.

## 3. IndexedDB (Dexie, `src/database/db.ts`)

데이터베이스 `kiyo-db`, 스키마 버전 15, 테이블 하나.

| 테이블 | 키 | 인덱스 | 행 |
| --- | --- | --- | --- |
| `files` | `id`(= fileName) | `fileName`, `createdAt`, `updatedAt` | `{ id, fileName, fileData, encrypted, salt?, createdAt, updatedAt }` |

- `fileData`는 볼트 파일 문자열(암호화 볼트는 v1 암호화 JSON, 평문 볼트는 v1 평문 JSON).
- 예전 버전의 `accounts`, `templates`, `metadata`, `settings` 테이블은 버전 15 업그레이드에서 비운다.
- 접근은 `src/database/fileTable.ts`를 통한다.

## 4. localStorage (zustand persist, 평문)

| 키 | 항목 |
| --- | --- |
| `kiyo-session` | `activeFileName`, `salt`, `lastSyncTime`, `lastSyncedAutofillCount` |
| `kiyo-settings` | `theme`, `fontSize`, `autoLockTimeout`, `autofillEnabled`, `autoBackupEnabled`, `autoBackupUri`, `autoBackupNotice` |

비밀이 아닌 값만 둔다. 볼트 키, PIN은 여기에 두지 않는다.

## 5. Android 네이티브 저장소

### Autofill DB `kiyo_autofill.db` (SQLCipher, DB_KEY, `user_version` 6)
테이블 `accounts`: `_id`(PK), `username`, `password`, `title`, `package_names`(JSON 배열 문자열), `app_name`, `domain`, `created_at`, `updated_at`, `favorite`. 인덱스: `package_names`, `domain`, `username`, `app_name`.

### 인덱스 DB `kiyo_autofill_index.db` (SQLCipher, INDEX_KEY, `user_version` 1)
`_id`, `account_id`, `domain`, `package_names`, `updated_at`. 자격증명은 두지 않는다.

두 DB 모두 React 볼트에서 파생되며 동기화로 다시 만들 수 있다.

### 키·비밀 저장소
| 이름 | 종류 | 항목 |
| --- | --- | --- |
| `kiyo_security_prefs` | DataStore | `db_encrypted_key`, `current_master_key_alias`, `index_encrypted_key` |
| `kiyo_secure_prefs` | SharedPreferences | `encrypted_key` (생체 잠금 해제용 볼트 키) |
| `kiyo_backup_secrets` | SharedPreferences | `autoBackup.password`, `autoBackup.passwordSetAt`, `autoBackup.key.<fileName>` |

값은 모두 Keystore 키로 감싼 `{iv, ciphertext}`다([security.md](security.md) 3장).

## 6. 자동백업 폴더

사용자가 고른 SAF 폴더에 `foo.json`, `foo.prev1.json`, `foo.prev2.json` 식으로 세 세대를 둔다. 정확한 이름 규칙은 [auto-backup.md](auto-backup.md) 4.2.
