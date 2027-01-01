# 자동백업 스펙

- 기준: `dev` 2026-12-04
- 성격: 자동백업이 어떻게 동작하는지 정리한 문서다. 처음 정리할 때(`dev` 316215a) 찾은 문제 10개와 해결은 10장에 있다.

## 1. 개요

자동백업은 Android 앱에서 볼트를 저장할 때마다, 사용자가 고른 폴더(SAF)에 볼트 사본을 써 두는 기능이다.

- 플랫폼: Android 네이티브만. 웹에서는 켤 수 없다(`자동 백업: 지원 안 함 (웹)`).
- 대상: 암호화된(PIN) 볼트만. 평문 볼트에서는 켜기 버튼이 비활성이다.
- 백업 파일은 볼트 파일과 다른 키로 암호화한다. 열려면 **PIN + 자동백업 비밀번호** 둘 다 필요하다.
- 자동백업 비밀번호는 기기 전체에 하나(전역)다. 자동백업 키는 볼트마다 따로 있다.
- 볼트마다 최신 파일과 이전 두 세대까지, 최대 세 파일을 남긴다.

관련 코드

| 역할 | 파일 |
| --- | --- |
| 키 유도, 백업 파일 암·복호화 | `src/crypto/backupEncryption.ts` |
| 비밀번호와 볼트별 키 저장/조회 | `src/persistence/backupSecrets.ts` |
| 해제, 폴더 권한 확인, 비밀번호 유실 확인, 세대 순환 | `src/persistence/autoBackup.ts` |
| 저장 시 백업 쓰기, 잠금 해제, 생성, 삭제, PIN 변경, 복원 | `src/persistence/vaultPersistence.ts` |
| 마지막 백업 결과 (메모리) | `src/store/autoBackupStatusStore.ts` |
| 설정값 (`autoBackupEnabled`, `autoBackupUri`, `autoBackupNotice`) | `src/store/settingsStore.ts` |
| 설정 화면 (켜기/해제, 비밀번호 보기/변경, 경고) | `src/pages/Settings/components/DataSection.tsx`, `AutoBackupPasswordDialog.tsx` |
| 계정 목록 위 안내/경고 | `src/components/AutoBackupNotice.tsx` |
| 복원 다이얼로그 | `src/components/dialogs/FileOpenDialog.tsx` |
| Keystore 저장소 | `android/.../capacitor/KiyoBackupSecretPlugin.kt` |
| 폴더 쓰기, 세대 순환, 권한 확인/반납 | `android/.../capacitor/KiyoFilePlugin.kt` (`writeToUri`, `checkUriPermission`, `releaseUriPermission`) |

## 2. 키 유도

```
keyBytes = PBKDF2-SHA256(
  password   = UTF-8(PIN + "\u0000" + 자동백업 비밀번호),
  salt       = 16바이트 랜덤 (볼트별, 키를 만들 때마다 새로),
  iterations = 600,000,
  length     = 256비트
)
```

- `\u0000` 구분자는 PIN과 비밀번호의 경계를 모호하지 않게 한다.
- 볼트 잠금 해제 키(10만 회)와 별개다. 60만 회는 비싸므로 매 저장마다 계산하지 않고, 만들어 둔 키 바이트를 Keystore에 보관해 쓴다(3장).
- 반복 횟수와 salt는 백업 파일에 기록되므로, 나중에 반복 횟수를 올려도 옛 파일을 열 수 있다.

## 3. 비밀 저장소 (Android Keystore)

`KiyoBackupSecret` 플러그인이 값을 Keystore 키 `kiyo_backup_secret_key`(사용자 인증 불필요)로 AES-GCM 암호화해 SharedPreferences `kiyo_backup_secrets`에 저장한다. Keystore 키는 TEE 밖으로 나오지 않으므로 앱 데이터만 복사해서는 풀 수 없다. 복호화에 실패한 항목은 지우고 "없음"으로 돌려준다(8장 비밀번호 유실).

| 이름 | 값 | 개수 |
| --- | --- | --- |
| `autoBackup.password` | 자동백업 비밀번호 평문 | 전역 1개 |
| `autoBackup.passwordSetAt` | 비밀번호를 정한 시각(ms). 비밀 아님 | 전역 1개 |
| `autoBackup.key.<fileName>` | `{"key": base64(keyBytes), "salt": base64(salt)}` | 볼트마다 1개 |

- `<fileName>`은 볼트 이름 그 자체다(예: `foo.json`). KIYO에는 별도 표시 이름이 없다.
- 메모리 캐시: `getBackupKey`가 읽은 키를 `keyCache`(Map)에 둔다. `lockVault()`와 `closeDataFile()`에서 비운다.
- 자동백업 비밀번호는 설정 > 자동백업 비밀번호 > 보기에서 PIN 또는 생체인증으로 확인 후 30초간 보여 준다.
- 경합 방지: "저장된 비밀번호 확인 + 키 저장"과 "비밀번호 변경 + 모든 키 삭제"는 한 번에 하나씩만 돈다(`withSecretLock`). 느린 키 유도는 잠금 밖에서 한다. 키를 저장하기 직전에 저장된 비밀번호가 유도에 쓴 값과 다르면 그 키는 버린다.

## 4. 백업 파일

### 4.1 형식 (v2)

```json
{
  "version": 2,
  "encrypted": true,
  "protection": "pin+backup-password",
  "kdf": { "name": "PBKDF2", "hash": "SHA-256", "iterations": 600000 },
  "salt": "<base64, 16바이트>",
  "iv": "<base64, 12바이트>",
  "ciphertext": "<base64, AES-256-GCM(JSON(KiyoVaultData))>",
  "passwordSetAt": 1764590400000
}
```

- 평문은 `buildSnapshotFromStores`가 만든 `KiyoVaultData` 전체(계정, 템플릿, 메타데이터, `fileName`, `updatedAt`)다.
- `iv`는 저장할 때마다 새로 만든다. `salt`는 그 볼트 키의 salt라서 키를 다시 만들기 전까지 같다.
- `protection`이 자동백업 파일임을 나타낸다. 일반 볼트 파일(`version: 1`)에는 없다. 복원은 이 필드로 자동백업 파일을 구분한다(7장).
- `passwordSetAt`은 어떤 비밀번호로 만든 파일인지 안내하는 데만 쓴다. 암호문 밖에 있으므로 드러나는 정보는 시각뿐이다. 이 필드가 없는 예전 파일도 그대로 열린다(형식 버전은 올리지 않음).

### 4.2 파일 위치, 이름, 세대

- 폴더: 자동백업을 켤 때 고른 SAF 트리 URI(`autoBackupUri`, 전역 1개). 고를 때 영구 권한(읽기+쓰기)을 받는다. 받지 못하면 폴더 선택을 실패로 처리한다(`PERSIST_FAILED`).
- 파일 이름: 볼트 `fileName` 그대로(`foo.json`). 이전 세대는 `foo.prev1.json`(직전), `foo.prev2.json`(그 전).
- 쓰기: 폴더에서 같은 이름의 (폴더가 아닌) 파일을 직접 찾아 있으면 그 파일을, 없으면 새로 만들어 `"wt"`로 통째로 덮어쓴다.
- 세대 순환: **잠금 해제 후 볼트마다 첫 백업 때만** 쓰기 전에 `prev1` 내용을 `prev2`로, 최신 내용을 `prev1`로 복사한다. 같은 세션 안의 이후 저장은 최신 파일만 덮어쓴다.
  - 이름 변경 대신 내용 복사로 민다. rename을 지원하지 않는 provider에서도 동작하고, 새 파일을 쓰다 실패해도 `prev1`은 온전하다.
  - 순환한 볼트 이름은 메모리(`rotatedThisSession`)에 두고 잠금/닫기 때 비운다. 첫 쓰기가 실패하면 순환한 것으로 치지 않는다.
- 볼트 삭제와 이름 변경 때 폴더의 파일(세대 파일 포함)은 지우지 않는다.

### 4.3 언제 쓰나

`saveVault()`가 볼트를 IndexedDB에 저장한 직후, 아래 조건을 **모두** 만족하면 백업 파일을 쓴다.

1. `autoBackupEnabled === true`
2. `autoBackupUri`가 있음
3. 세션에 볼트 `cryptoKey`와 `salt`가 있음 (암호화 볼트)
4. 네이티브 플랫폼
5. `getBackupKey(fileName)`가 키를 돌려줌 (캐시 → Keystore 순)

키가 없을 때

- 비밀번호는 있으면: 키가 아직 만들어지는 중이거나(5장) 생체인증으로만 연 볼트다. `[autoBackup] skipped: no backup key for this vault yet` 경고만 남긴다.
- 비밀번호도 없으면: Keystore 값이 사라진 것이다. 상태를 `passwordMissing`으로 두고 다시 설정하라고 안내한다(8장).

`saveVault()`는 계정/템플릿 CRUD 후 자동 저장, PIN 변경, 복원, 볼트 생성, 이름 변경, 자동백업 켜기 직후, 키를 새로 만든 직후 등에서 불린다. 백업 실패는 볼트 저장을 실패로 만들지 않는다.

## 5. 자동백업 키는 언제 만들어지나

세션은 볼트 `cryptoKey`만 들고 있고 **PIN은 보관하지 않는다.** 자동백업 키에는 PIN이 필요하므로 PIN을 실제로 입력받는 순간에만 만들 수 있다.

| 시점 | 동작 |
| --- | --- |
| 자동백업 켜기 / 비밀번호 변경 | `setBackupPassword`: 현재 볼트 키를 만든다(5.1, 6.2) |
| PIN으로 잠금 해제 | 자동백업이 켜져 있고, 이 볼트 키가 없고, 비밀번호가 있으면 백그라운드로 만들고 **만들자마자 바로 백업 파일을 쓴다** |
| 새 볼트 만들기 (PIN) | 같은 이름의 옛 키를 먼저 지우고, 입력한 PIN으로 새로 만들어 바로 백업한다 |
| 백업에서 복원 (PIN) | 새 볼트와 같다. 복원한 볼트 이름의 옛 키를 지우고 새로 만들어 바로 백업한다 |
| PIN 변경 | `rotateBackupKeyForNewPin`: 새 PIN으로 다시 만든다(6.1) |

- 키 생성(60만 회)은 백그라운드로 돌며 잠금 해제/생성/복원을 막지 않는다. 그 사이의 저장은 키가 없어 백업을 건너뛰고, 키가 생기면 바로 한 번 쓴다. 그 사이 다른 볼트로 바꿨거나 잠갔으면 바로 쓰기는 건너뛴다(그 볼트는 다음 저장 때 써진다).
- 생체인증 잠금 해제는 PIN을 모르므로 키를 만들지 않는다. 볼트를 닫으면(`closeDataFile`) 생체인증 키가 지워지므로 볼트는 처음에 항상 PIN으로 열린다. 설정에서 PIN을 입력해 키를 만드는 버튼은 없다(PR #72에서 제거).

### 5.1 켜기 흐름

1. 설정 > 백업 > 자동 백업 "켜기"
2. 자동백업 비밀번호 다이얼로그: 현재 PIN, 비밀번호, 비밀번호 확인 입력 (강도 표시 있음)
3. PIN 검증(`verifyPin`) → `setBackupPassword(현재 볼트, PIN, 비밀번호)`
   - `autoBackup.password`, `autoBackup.passwordSetAt` 저장
   - `autoBackup.key.*` 전부 삭제, 캐시 비움
   - 현재 볼트 키 생성
4. 남아 있는 `autoBackupUri`가 있으면 그 폴더의 권한을 확인한다(`checkBackupFolder`).
   - 권한이 있고 폴더도 쓸 수 있으면(`ok`) 폴더 선택 없이 `autoBackupEnabled = true`로 두고 첫 백업.
   - 아니면 그 URI를 지우고 권한을 반납한 뒤 폴더 선택으로 간다.
5. 폴더 선택 → 영구 권한을 받으면 URI 저장(이전 폴더와 다르면 이전 폴더 권한 반납), `autoBackupEnabled = true`, 즉시 첫 백업. "첫 백업이 완료되었습니다"는 백업 폴더 쓰기까지 성공했을 때(상태 `ok`)만 보이고, 아니면 첫 백업은 아직 하지 못했다고 알린다.
   - 취소하거나 영구 권한을 받지 못하면 `autoBackupEnabled = false`로 두고 방금 저장한 비밀번호와 키를 지운다. 권한을 못 받은 경우 "다른 폴더를 골라 주십시오"를 보여 준다.

다른 볼트는 그 볼트를 PIN으로 열 때 키가 생기고 바로 백업된다.

## 6. 상태 변경별 동작

### 6.1 PIN 변경 (`changePin`)

1. 새 PIN으로 볼트 `cryptoKey`/salt를 새로 만들어 세션에 둔다.
2. `rotateBackupKeyForNewPin(fileName, newPin)`
   - 저장된 비밀번호가 있으면 새 salt로 키를 다시 만든다.
   - 없으면 이 볼트 키를 지운다.
   - 실패해도 경고만 남기고 계속한다.
3. `saveStoresToFile()` → 볼트와 백업 파일 모두 새 PIN 기준으로 다시 쓴다.

결과: 이 볼트의 최신 백업 파일은 즉시 새 PIN + 기존 비밀번호로 열린다. 이전 세대 파일은 옛 PIN 그대로다. 다른 볼트는 영향 없다(PIN은 볼트마다 다르다).

### 6.2 자동백업 비밀번호 변경

설정 > 자동백업 비밀번호 > 변경. 현재 PIN과 새 비밀번호를 받는다.

1. PIN 검증 → `setBackupPassword(현재 볼트, PIN, 새 비밀번호)`
   - 새 비밀번호와 시각 저장
   - **모든 볼트의** `autoBackup.key.*`를 지운다(옛 비밀번호로 만든 키이므로).
   - 현재 볼트 키만 새로 만든다.
2. `saveStoresToFile()` → 현재 볼트의 백업 파일을 새 비밀번호로 다시 쓴다.
3. 안내: "다른 볼트는 다음에 PIN으로 열 때 새 비밀번호가 적용됩니다."

다른 볼트는 PIN으로 처음 열 때 키를 다시 만들고 **바로** 새 비밀번호로 백업한다. 그때까지 그 볼트의 백업 파일은 옛 비밀번호다. 복원 화면은 파일의 `passwordSetAt`으로 어느 비밀번호인지 알려 준다(7장).

### 6.3 자동백업 해제 (`disableAutoBackup`)

설정 > 자동 백업 "해제", 또는 폴더 권한이 사라졌을 때(8장).

- `autoBackupEnabled = false`, `autoBackupUri = null`
- `clearBackupSecrets()`: 모든 `autoBackup.key.*`, `autoBackup.password`, `autoBackup.passwordSetAt` 삭제, 캐시 비움
- 폴더의 영구 권한 반납(`releaseUriPermission`)
- 폴더에 있는 백업 파일은 건드리지 않는다. 그 파일을 만든 PIN + 비밀번호로 계속 복원할 수 있다.
- 다시 켜면 비밀번호를 새로 정하고 폴더도 다시 고른다.

### 6.4 볼트 삭제 (`deleteVault`)

- IndexedDB 행을 지운다.
- `autoBackup.key.<fileName>`도 지운다. 삭제 전 버전에서 남은 키는 같은 이름으로 볼트를 만들거나 복원할 때 덮어써진다(5장).
- 폴더의 백업 파일(세대 포함)은 남긴다. 삭제 후에도 복원할 수 있다. 같은 이름으로 새 볼트를 만들면 최신 파일은 새 볼트 백업으로 바뀌고, 이전 파일은 세대로 밀려 남는다.

### 6.5 볼트 이름 변경 (`renameVault`)

잠금 해제 상태에서 PIN 없이 이름을 바꾼다.

1. IndexedDB 행을 새 이름으로 옮긴다.
2. 세션 `activeFileName`을 새 이름으로 바꾼다.
3. `moveBackupKey(old, new)`: 키 값을 새 이름으로 복사하고 옛 항목을 지운다. 키는 이름과 무관하므로 다시 유도하지 않는다. 옛 키가 없으면 아무것도 하지 않는다.
4. `saveStoresToFile()` → 자동백업이 켜져 있으면 새 이름으로 백업 파일이 새로 생긴다. 이 저장이 실패해도 이름 변경은 성공이고, 저장 실패 배너로 알린다.

- 폴더의 **옛 이름 백업 파일과 세대 파일은 그대로 남는다**(사용자가 결정한 동작).
- 키 이동이 실패하면 경고만 남긴다. 그 경우 다음 PIN 잠금 해제 때 새 이름으로 키가 만들어진다.

## 7. 복원

첫 화면의 "파일 선택"(`FileOpenDialog`). 설정에서 바로 복원하는 기능은 없앴다(사용자 결정, 2026-12-29). 볼트가 열려 있으면 설정 > 파일 관리의 "다른 파일로 이동"으로 닫는다. 이때 생체인증 키도 지워지므로, 옛 볼트의 키가 복원한 볼트에 남지 않는다.

1. 파일을 고르는 순간 실제 복원과 같은 판정 함수로 형식을 정하고, 형식에 맞는 입력란만 보여 준다.

   | 형식 | 판정 | 입력 |
   | --- | --- | --- |
   | 자동백업 파일 | `isEncryptedKiyoBackupData` (`protection: "pin+backup-password"` 등) | PIN + 자동백업 비밀번호 |
   | 일반 암호화 볼트 | `isEncryptedKiyoVaultData` | PIN |
   | 평문 볼트 | `isKiyoFile` | 없음 |
   | 그 밖 (JSON 아님 포함) | | "지원하지 않는 형식입니다" 표시, 열기 비활성 |

   자동백업 파일에 `passwordSetAt`이 있으면 "2026-12-01에 설정한 자동백업 비밀번호로 만든 파일입니다"를 보여 준다.
2. `openImportedDataFile(data, pin, file.name, backupPassword)`
   - 자동백업 파일인데 비밀번호가 없으면 `BACKUP_PASSWORD_REQUIRED`.
   - 파일에 적힌 salt와 반복 횟수로 PIN + 비밀번호에서 키를 **다시 유도**해 복호화한다. 틀리면 `BACKUP_CREDENTIALS_MISMATCH`("PIN 또는 자동백업 비밀번호 불일치").
3. 복원한 데이터를 같은 PIN으로 일반 볼트(PIN만으로 여는 형식)로 다시 암호화해 IndexedDB에 저장하고 세션을 연다. 이후에는 PIN(또는 생체인증)만으로 열린다.
4. 볼트 이름은 **고른 파일의 이름**에서 세대 표시(`.prev1`, `.prev2`)를 떼고 정규화한 것이다. 같은 이름의 볼트가 이미 있으면 `foo(1).json`처럼 번호를 붙인다.
5. 그 이름의 옛 자동백업 키를 지우고 입력한 PIN으로 새로 만든 뒤 바로 백업한다(5장).

- Keystore에 저장된 키나 비밀번호는 복원에 **쓰지 않는다.** 다른 기기, 앱 재설치 후에도 PIN과 비밀번호만 알면 복원된다.
- 백업 당시 PIN을 그대로 써야 한다. 복원 후 볼트 PIN도 그 PIN이 된다.

## 8. 오류와 상태 표시

백업 실패는 볼트 저장을 막지 않는다. 대신 마지막 결과를 `autoBackupStatusStore`(메모리)에 두고 설정 > 백업와 계정 목록 위에 보여 준다. 계정 목록의 "자동 백업됨"은 저장과 백업 쓰기가 모두 성공했을 때(상태 `ok`)만 보인다([ux.md](ux.md) 4장). 키가 아직 없어 백업을 건너뛰면 상태를 `idle`로 되돌린다.

| 상황 | 처리 | 표시 |
| --- | --- | --- |
| 쓰기 성공 | 상태 `ok` | 없음 |
| 폴더 권한 철회 (`PERMISSION_REVOKED`) | **해제와 같게 처리**(6.3) | 다음에 한 번 "백업 폴더 접근 권한이 없어져 자동백업을 껐습니다"(`autoBackupNotice`, "확인"으로 닫음) |
| 백업 폴더 공간 부족 | 켜 둔 채 다음 저장에서 다시 시도 | "자동백업 실패: 백업 폴더의 저장 공간이 부족합니다. 공간을 비우거나 다른 폴더를 골라 주십시오." (네이티브가 `ENOSPC`를 `NO_SPACE`로 돌려주고, 상태는 `noSpace`) |
| 그 밖의 쓰기 실패 (`WRITE_FAILED`, 예외) | 켜 둔 채 다음 저장에서 다시 시도 | "자동백업 실패: 다음에 저장할 때 다시 시도합니다." |
| 켜져 있는데 비밀번호 없음 (Keystore 값 유실) | 쓰지 않음 | "자동백업 비밀번호를 다시 설정해 주십시오." 설정에 "다시 설정" 버튼 |
| 폴더를 확인할 수 없음 | 끄지 않음 | "자동백업 폴더를 확인할 수 없습니다. 폴더가 지워졌다면 설정에서 다시 골라 주십시오." |

### 8.1 폴더 권한 확인 (`verifyAutoBackupFolder`)

계정 목록이 열릴 때(잠금 해제 직후 등)와 설정 화면에 들어올 때, 자동백업이 켜져 있으면 확인한다. 같은 확인을 켜기 흐름(5.1)에서도 한다. 네이티브 `checkUriPermission`은 IO 스레드에서 돈다.

- `hasPermission`: `contentResolver.persistedUriPermissions`에 그 URI가 있고 `isWritePermission`인지. **없으면 해제와 같게 처리하고 안내한다.** 자동백업을 끄는 건 이 경우뿐이다.
- `folderAccessible`: 폴더 문서를 조회해 폴더이고 `FLAG_DIR_SUPPORTS_CREATE`인지. 클라우드 provider는 네트워크 문제로 일시적으로 실패할 수 있으므로, 실패하거나 확인하지 못하면 경고만 한다.

### 8.2 영구 권한 개수

앱이 가질 수 있는 영구 URI 권한은 Android 10 이하 128개, 11 이상 512개다. 그래서 자동백업 폴더에만 영구 권한을 받는다. 수동 백업(`saveFile`)과 복원(`openFile`) 같은 일회성 파일 작업은 받지 않는다. 자동백업을 끄거나 폴더를 바꾸면 옛 폴더 권한을 반납한다.

## 9. 테스트

- 단위/통합: `src/persistence/backupSecrets.test.ts`(키 생성·덮어쓰기·경합·시각), `src/persistence/autoBackup.integration.test.ts`(세대, 권한 철회, 쓰기 실패, 비밀번호 유실, 잠금 해제 후 바로 백업, 삭제, 같은 이름 재사용, 세대 파일 복원 이름, 폴더 확인), `src/files/externalFile.test.ts`(플러그인 경계), `src/components/dialogs/FileDialogs.test.tsx`(형식 판정, 날짜 안내), `src/components/AutoBackupNotice.test.tsx`
- 웹 e2e: `e2e/15-restore-auto-backup-file.spec.ts`(자동백업 세대 파일 복원, 지원하지 않는 형식)
- 웹 e2e: `e2e/16-vault-file-versions.spec.ts`(파일 형식 버전별 복원). `e2e/fixtures/vault-files/`에 커밋해 둔 샘플(평문 v1, 암호화 v1, `passwordSetAt` 없는 옛 자동백업 v2, 세대 파일 자동백업 v2)을 그대로 불러와 옛 파일을 계속 열 수 있는지 본다. 모르는 버전은 고르는 순간 막는지도 본다. 새 형식을 만들면 `generate.mjs`에 샘플을 추가한다(기존 샘플은 다시 만들지 않는다).
- Android e2e: `BackupRestoreE2ETest.autoBackup_keepsTwoPreviousGenerations`(세션별 세대 순환, 세대 파일 복원). `revokedFolderPermission_turnsAutoBackupOffAndTellsTheUser`(폴더 권한이 없어지면 자동백업을 끄고 한 번 안내).
- Android e2e: `AutoBackupPinHintE2ETest`(PIN 없는 볼트에서 자동 백업 "켜기"가 막히고 PIN 설정 안내가 보이는지, Security에서 PIN을 정하면 안내가 사라지고 "켜기"가 풀리는지). 웹에서는 "지원 안 함 (웹)" 분기라 이 안내가 나오지 않는다.

## 10. 변경 이력 (처음 정리할 때의 미결 이슈와 해결)

| # | 문제 (dev 316215a) | 해결 |
| --- | --- | --- |
| 1 | 볼트를 지워도 키가 남아, 같은 이름의 새 볼트가 다른 PIN으로 만든 옛 키로 백업됨 | 삭제 때 키 삭제, 새 볼트/복원 때 옛 키를 지우고 새로 만듦 |
| 2 | 비밀번호 변경 후 다른 볼트 백업이 그 볼트에서 저장이 일어날 때까지 옛 비밀번호에 머무름 | PIN 잠금 해제로 키를 만들면 바로 백업 |
| 3 | `writeBackupToUri` 반환값을 보지 않아 권한 철회를 감지하지 못하고 실패가 조용히 넘어감 | 반환값 확인. 권한 철회는 해제 + 안내, 그 밖의 실패는 재시도 + "백업 실패" 표시 |
| 4 | 새 볼트와 복원한 볼트가 다음 PIN 잠금 해제 전까지 백업되지 않음 | 생성/복원 때 키를 만들고 바로 백업 |
| 5 | 다시 켤 때 URI가 있는지만 보고 권한은 확인하지 않음 | 네이티브 권한 확인 추가, 켜기 흐름·화면 진입 때 확인, 일회성 영구 권한 제거, 해제/폴더 변경 때 반납, 영구 권한을 못 받으면 폴더 선택 실패 |
| 6 | 복원 다이얼로그가 `version === 2`만 보고 자동백업 파일로 판정해 실제 복원 판정과 어긋남 | 실제 복원과 같은 판정 함수 사용, 지원하지 않는 형식은 고를 때 막음 |
| 7 | 백업 파일이 하나뿐이고 매번 통째로 덮어씀 | 이전 두 세대 보관, 잠금 해제 후 첫 백업 때만 순환, 세대 파일 복원 시 이름에서 세대 표시 제거 |
| 8 | Keystore 값을 못 읽으면 자동백업이 "켜짐"인 채 조용히 멈춤 | 비밀번호가 없으면 "다시 설정해 주십시오" 표시와 버튼 |
| 9 | 키 생성과 비밀번호 변경이 겹치면 옛 비밀번호로 만든 키가 남을 수 있음 | 키 저장 직전 비밀번호 재확인, 확인과 저장을 직렬화 |
| 10 | 어떤 비밀번호로 만든 백업인지 알 수 없음 | `passwordSetAt`을 파일에 넣고 복원 화면에서 안내 |
