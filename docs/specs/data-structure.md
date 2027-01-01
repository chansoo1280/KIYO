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
`id`(number), `templateId`, `title`, `description?`, `tags[]`, `favorite`, `fields: AccountField[]`, `createdAt`, `updatedAt`, `websiteUrl?`, `domain?`, `packageName?`(구버전), `packageNames?[]`, `autofillEnabled?`, `iconId?`, `passkeys?: AccountPasskey[]`

`AccountField`: `id`, `accountId?`, `label`, `type`, `value`, `order`, `options?[]`

`AccountPasskey` (`src/models/passkey.ts`): `id`(32바이트 식별자), `rpId`, `rpName`, `userHandle`, `userName`, `privateKey`(ES256 PKCS#8), `createdAt`(ms). 식별자·사용자 핸들·키 바이트는 base64url을 쓴다. 선택 필드이므로 v1 버전은 유지한다. 일반 편집은 Store의 현재 패스키를 보존한다. 패스키 저장 대상은 [018 FR-009](018-passkey/spec.md)의 사이트·아이디 또는 동일 RP의 유효한 userHandle 증거로 충돌 없이 유일한 경우에만 기존 계정이다. 사이트·아이디 판별은 [017 FR-006](017-autofill-save-request/spec.md)과 공유한다. 나머지는 별도 계정이다.

패스키는 암호화된 볼트와 암호화된 백업·내보내기에만 들어간다. 평문을 읽거나 쓸 때와 자동완성 네이티브 호출 직전에는 `withoutPasskeys`로 필드 전체를 뺀다. 비밀번호 없는 패스키 전용 계정은 자동완성 추천·미동기화 안내에서 제외한다. 디버그 계정 조회 및 Redux DevTools로도 패스키를 내보내지 않는다([018](018-passkey/plan.md)).

### Template (`src/models/template.ts`)
`id`(string), `name`, `description?`, `icon`, `sortOrder`, `autofillEnabled?`, `fields: TemplateField[]`, `createdAt`, `updatedAt`

`TemplateField`: `id?`, `label`, `type`, `defaultValue?`, `options?[]`, `order?`

### 필드 타입 (`src/models/fieldTypes.ts`)
`text` | `password` | `secret` | `email` | `url` | `number` | `textarea` | `totp` | `select` | `date`

- `secret`(숨김 텍스트): 가려서 보이고 보이기·복사만 된다. 비밀번호 생성 버튼이 없고 자동완성 사용자명·비밀번호로 쓰지 않는다. 예전 앱은 텍스트로 보여 준다.
- `totp`: 저장·표시는 그대로지만 필드 종류 선택 목록에서는 숨긴다(이미 `totp`인 필드에서만 보임). 코드 생성은 없다.

## 2. 파일 형식

| 형식 | 판별 | 내용 |
| --- | --- | --- |
| v1 평문 | `version: 1` + `fileName`, `accounts` 등 (`isKiyoFile`) | `KiyoVaultData`, `accounts[].passkeys` 제외 |
| v1 암호화 | `version: 1, encrypted: true, salt, iv, ciphertext` (`isEncryptedKiyoVaultData`) | AES-GCM-256(JSON(`KiyoVaultData`)), 키는 PIN 기반([security.md](security.md) 2장) |
| v2 자동백업 | `version: 2, encrypted: true, protection: "pin+backup-password", kdf, salt, iv, ciphertext, passwordSetAt?` | 키는 PIN + 자동백업 비밀번호 기반([auto-backup.md](auto-backup.md) 4.1) |
| v3 내보내기 | `version: 3, encrypted: true, protection: "export-password", kdf, salt, iv, ciphertext` (`isEncryptedKiyoExportData`) | 키는 내보내기 비밀번호 기반([security.md](security.md) 4.1). 암호화 내보내기는 이 형식으로만 만든다 |

- `salt`, `iv`, `ciphertext`는 base64. salt 16바이트, iv 12바이트, iv는 저장마다 새로 만든다.
- `kdf.iterations`는 100,000~10,000,000 정수만 받아들인다(v2, v3).
- 하위 호환: 위 네 형식은 모두 계속 열 수 있어야 한다. `e2e/fixtures/vault-files/`의 샘플과 `e2e/16-vault-file-versions.spec.ts`가 이를 검증한다. 형식을 바꾸면 버전을 올리고 샘플과 테스트를 더한다. 선택 필드 추가(`autofillEnabled` 등)는 볼트 파일 버전을 올리지 않고 샘플과 테스트만 더한다.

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
| `kiyo-session` | `activeFileName`, `salt`, `lastSyncTime`, `lastSyncedAutofillCount`, `autofillSource`(자동완성에 들어 있는 계정의 볼트 이름, 모르면 빈 문자열, 없으면 `null`), `autofillPending`(`null`/`waiting`/`failed`) |
| `kiyo-settings` | `theme`, `fontSize`, `autoLockTimeout`, `autofillEnabledFiles`(자동완성을 켠 볼트 이름 배열), `askToSaveLogins`(로그인할 때 저장 물어보기), `keyboardSuggestions`(키보드 위에 추천 표시), `autoBackupEnabled`, `autoBackupUri`, `autoBackupNotice` |
| `kiyo_onboarding` | 온보딩 상태 문자열 `"guide"`(소개를 끝냈고 시작 안내 진행 중) 또는 `"done"`(끝남). 키가 없거나 다른 값이면 소개를 아직 보지 않은 상태로 읽는다. 사용자 데이터는 담지 않으며 볼트·백업·내보내기 파일에 들어가지 않는다([010-onboarding](010-onboarding/spec.md)) |
| `kiyo_password_symbols` | 비밀번호 생성기의 사용할 특수문자 문자열(zustand 아님). 기본값(`!@#$%^&*-_`)이면 키가 없다. 읽을 때 공백을 뺀 ASCII 기호만 남기고, 비면 기본값으로 읽는다. 볼트·백업·내보내기 파일에 들어가지 않는다([011-password-symbols](011-password-symbols/specification.md)) |
| `kiyo_error_log` | 오류 기록 항목 배열(zustand 아님). 항목: `kind`, `operation`, `route`, `frames`(최대 5개), `appVersion`, `firstAt`, `lastAt`, `count`. 최근 30일, 최대 200건. 읽을 때 형식이 맞지 않는 항목은 버린다([security.md](security.md) S-18) |

Android의 SharedPreferences `kiyo_autofill_save`에는 저장 창을 띄워도 되는지(`allowed`)만 둔다. 앱이 꺼져 있어도 자동완성 서비스가 읽기 위해서다([017](017-autofill-save-request/plan.md)). 같은 이유로 `kiyo_autofill_keyboard`에는 키보드 위에 추천을 띄워도 되는지(`allowed`, 값이 없으면 켜짐)만 둔다([019](019-keyboard-suggestions/plan.md)).

비밀이 아닌 값만 둔다. 볼트 키, PIN은 여기에 두지 않는다.

- `kiyo-session`은 persist `migrate`로 옛 항목을 옮긴다(버전 1, `migrateSession`). 예전에 동기화한 기기는 `autofillSource`를 빈 문자열로 시작해 다음에 볼트를 열 때 다시 맞춘다.
- `kiyo-settings`는 버전 1이다. 버전 0의 `autofillEnabled`가 `true`면 그때 쓰던 볼트(`kiyo-session`의 `activeFileName`)만 `autofillEnabledFiles`에 넣는다. 그 밖의 항목은 이름이나 값 형식을 바꾸면 마이그레이션을 더해야 한다.

## 5. Android 네이티브 저장소

### Autofill DB `kiyo_autofill.db` (SQLCipher, DB_KEY, `user_version` 6)
테이블 `accounts`: `_id`(PK), `username`, `password`, `title`, `package_names`(JSON 배열 문자열), `app_name`, `domain`, `created_at`, `updated_at`, `favorite`. 인덱스: `package_names`, `domain`, `username`, `app_name`.

### 인덱스 DB `kiyo_autofill_index.db` (SQLCipher, INDEX_KEY, `user_version` 2)
- 테이블 `autofill_index`: `_id`, `account_id`, `domain`, `package_names`, `updated_at`, `account_key`. `account_key`는 `"<볼트 계정 id>:<createdAt>"`이고 둘 중 하나가 없으면 비운다. 동기화할 때마다 `account_id`가 바뀌므로 같은 계정인지는 이 값으로 안다.
- 테이블 `autofill_usage`: `account_key`(PK), `used_at`. 추천에서 마지막으로 고른 시각 하나만 둔다([019](019-keyboard-suggestions/spec.md) FR-015).

자격증명은 두지 않는다. 버전 1에서 올릴 때 `autofill_index`의 행은 그대로 두고, `account_key`는 다음 동기화 때 채운다.

두 DB 모두 React 볼트에서 파생되며 동기화로 다시 만들 수 있다. `autofill_usage`만 예외로, 지워지면 처음부터 다시 쌓인다.

### 키·비밀 저장소
| 이름 | 종류 | 항목 |
| --- | --- | --- |
| `kiyo_security_prefs` | DataStore | `db_encrypted_key`, `current_master_key_alias`, `index_encrypted_key` |
| `kiyo_secure_prefs` | SharedPreferences | `encrypted_key` (생체 잠금 해제용 볼트 키) |
| `kiyo_backup_secrets` | SharedPreferences | `autoBackup.password`, `autoBackup.passwordSetAt`, `autoBackup.key.<fileName>` |

값은 모두 Keystore 키로 감싼 `{iv, ciphertext}`다([security.md](security.md) 3장).

## 6. 자동백업 폴더

사용자가 고른 SAF 폴더에 `foo.json`, `foo.prev1.json`, `foo.prev2.json` 식으로 세 세대를 둔다. 정확한 이름 규칙은 [auto-backup.md](auto-backup.md) 4.2.

## 7. 입력 검증 (미구현)

밖에서 들어온 데이터가 위 형식에 맞는지 레코드 단위로 검사하는 규칙이다. 아직 구현하지 않았다.

| 대상 | 언제 | 검사할 것 |
| --- | --- | --- |
| 볼트 파일 (`KiyoVaultData`) | 볼트를 열 때, 가져오기·복원할 때 | 1장의 `Account`, `AccountField`, `Template`, `TemplateField`, `metadata` 각 레코드의 필드와 타입, 필드 타입이 `fieldTypes.ts` 목록 안인지 |
| 설정 (`kiyo-settings`) | localStorage에서 읽을 때 | 4장의 각 항목이 허용된 값인지(예: `autoLockTimeout`은 `none`/`1m`/`10m`/`30m`) |

- 맞지 않는 볼트 파일은 열지 않고 오류를 보여 준다. 맞지 않는 설정 값은 기본값으로 되돌린다.
- 지금은 볼트 파일의 겉모양만 본다(`isKiyoFile`: `version`, `fileName`, `updatedAt`, 세 배열). 배열 안의 레코드와 설정 값은 검사하지 않는다.
