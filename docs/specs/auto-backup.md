# 자동백업 스펙

- 기준: `dev` 브랜치 316215a (2026-12-03)
- 성격: 지금 코드가 어떻게 동작하는지 정리한 문서다. 바꿀 점은 맨 아래 "미결 이슈"에만 적고, 이 문서에서 고치지 않는다.
- 리뷰 중인 PR: #71(볼트 이름 변경), #72(설정의 "PIN 입력" 안내 제거). 두 PR이 머지되면 바뀌는 부분은 따로 표시했다.

## 1. 개요

자동백업은 Android 앱에서 볼트를 저장할 때마다, 사용자가 고른 폴더(SAF)에 볼트 사본을 하나씩 써 두는 기능이다.

- 플랫폼: Android 네이티브만. 웹에서는 켤 수 없다(`자동 백업: 지원 안 함 (웹)`).
- 대상: 암호화된(PIN) 볼트만. 평문 볼트에서는 켜기 버튼이 비활성이다.
- 백업 파일은 볼트 파일과 다른 키로 암호화한다. 열려면 **PIN + 자동백업 비밀번호** 둘 다 필요하다.
- 자동백업 비밀번호는 기기 전체에 하나(전역)다. 자동백업 키는 볼트마다 따로 있다.

관련 코드

| 역할 | 파일 |
| --- | --- |
| 키 유도, 백업 파일 암·복호화 | `src/crypto/backupEncryption.ts` |
| 비밀번호와 볼트별 키 저장/조회 | `src/persistence/backupSecrets.ts` |
| 저장 시 미러링, 잠금 해제, PIN 변경, 복원 | `src/persistence/vaultPersistence.ts` |
| 설정 화면 (켜기/해제, 비밀번호 보기/변경) | `src/pages/Settings/components/DataSection.tsx`, `AutoBackupPasswordDialog.tsx` |
| 복원 다이얼로그 | `src/components/dialogs/FileOpenDialog.tsx` |
| Keystore 저장소 | `android/.../capacitor/KiyoBackupSecretPlugin.kt` |
| 폴더에 파일 쓰기 | `android/.../capacitor/KiyoFilePlugin.kt` (`writeToUri`) |
| 설정값 (`autoBackupEnabled`, `autoBackupUri`) | `src/store/settingsStore.ts` |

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

`KiyoBackupSecret` 플러그인이 값을 Keystore 키 `kiyo_backup_secret_key`(사용자 인증 불필요)로 AES-GCM 암호화해 SharedPreferences `kiyo_backup_secrets`에 저장한다. Keystore 키는 TEE 밖으로 나오지 않으므로 앱 데이터만 복사해서는 풀 수 없다. 복호화에 실패한 항목은 지운다.

| 이름 | 값 | 개수 |
| --- | --- | --- |
| `autoBackup.password` | 자동백업 비밀번호 평문 | 전역 1개 |
| `autoBackup.key.<fileName>` | `{"key": base64(keyBytes), "salt": base64(salt)}` | 볼트마다 1개 |

- `<fileName>`은 볼트 이름 그 자체다(예: `foo.json`). KIYO에는 별도 표시 이름이 없다.
- 메모리 캐시: `getBackupKey`가 읽은 키를 `keyCache`(Map)에 둔다. `lockVault()`에서 `clearBackupKeyCache()`로 비운다.
- 자동백업 비밀번호는 설정 > 자동백업 비밀번호 > 보기에서 PIN 또는 생체인증으로 확인 후 30초간 보여 준다.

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
  "ciphertext": "<base64, AES-256-GCM(JSON(KiyoVaultData))>"
}
```

- 평문은 `buildSnapshotFromStores`가 만든 `KiyoVaultData` 전체(계정, 템플릿, 메타데이터, `fileName`, `updatedAt`)다.
- `iv`는 저장할 때마다 새로 만든다. `salt`는 그 볼트 키의 salt라서 키를 다시 만들기 전까지 같다.

### 4.2 파일 위치와 이름

- 폴더: 자동백업을 켤 때 고른 SAF 트리 URI(`autoBackupUri`, 전역 1개).
- 파일 이름: 볼트 `fileName` 그대로. 볼트 하나에 파일 하나다.
- 쓰기: 폴더에서 같은 이름의 (폴더가 아닌) 파일을 직접 찾아 있으면 그 파일을, 없으면 새로 만든다. `"wt"` 모드로 열어 **매번 통째로 덮어쓴다.** 이력은 남지 않는다.

### 4.3 언제 쓰나

`saveVault()`가 볼트를 IndexedDB에 저장한 직후, 아래 조건을 **모두** 만족하면 백업 파일을 쓴다.

1. `autoBackupEnabled === true`
2. `autoBackupUri`가 있음
3. 세션에 볼트 `cryptoKey`와 `salt`가 있음 (암호화 볼트)
4. 네이티브 플랫폼
5. `getBackupKey(fileName)`가 키를 돌려줌 (캐시 → Keystore 순)

키가 없으면 `[autoBackup] skipped: no backup key for this vault yet` 경고만 남기고 넘어간다. 볼트 저장 자체는 이미 끝났으므로 영향이 없다.

`saveVault()`는 계정/템플릿 CRUD 후 자동 저장, PIN 변경, 복원, 볼트 생성, 자동백업 켜기 직후 등에서 불린다.

## 5. 자동백업 키는 언제 만들어지나

세션은 볼트 `cryptoKey`만 들고 있고 **PIN은 보관하지 않는다.** 자동백업 키에는 PIN이 필요하므로 PIN을 실제로 입력받는 순간에만 만들 수 있다.

| 시점 | 함수 | 동작 |
| --- | --- | --- |
| 자동백업 켜기 / 비밀번호 변경 | `setBackupPassword` | 현재 볼트 키를 만든다(5.1, 6.2) |
| PIN으로 잠금 해제 | `ensureBackupKeyWithPin` | 자동백업이 켜져 있고, 이 볼트 키가 없고, 비밀번호가 저장돼 있으면 만든다. 백그라운드(`void`)로 돌며 실패해도 잠금 해제는 계속된다 |
| PIN 변경 | `rotateBackupKeyForNewPin` | 새 PIN으로 다시 만든다(6.1) |
| 설정 "PIN 입력" 버튼 | `createBackupKey` | 키가 없는 볼트에서 PIN을 받아 만든다. **PR #72에서 제거 예정** |

만들어지지 않는 경우

- **생체인증 잠금 해제**: PIN을 모르므로 키를 만들지 않는다. 다만 볼트를 닫으면(`closeDataFile`) 생체인증 키가 지워지므로 볼트는 처음에 항상 PIN으로 열린다. 생체인증으로만 열리면서 키가 없는 경우는 자동백업 키 기능 이전 버전에서 업데이트한 볼트 정도다.
- **새 볼트 만들기, 백업에서 복원**: PIN을 입력받지만 `ensureBackupKeyWithPin`을 부르지 않는다. 다음 PIN 잠금 해제 때까지 이 볼트는 백업되지 않는다(미결 이슈 4).
- `ensureBackupKeyWithPin`은 백그라운드에서 60만 회를 도는 동안 끝나지 않으므로, 잠금 해제 직후의 저장은 키가 없어 건너뛸 수 있다.

### 5.1 켜기 흐름

1. 설정 > Data > 자동 백업 "켜기"
2. 자동백업 비밀번호 다이얼로그: 현재 PIN, 비밀번호, 비밀번호 확인 입력 (강도 표시 있음)
3. PIN 검증(`verifyPin`) → `setBackupPassword(현재 볼트, PIN, 비밀번호)`
   - `autoBackup.key.*` 전부 삭제, 캐시 비움
   - `autoBackup.password` 저장
   - 현재 볼트 키 생성
4. `autoBackupUri`가 없으면 폴더 선택 → 선택하면 URI 저장, `autoBackupEnabled = true`, 즉시 첫 백업(`saveStoresToFile`)
   - 폴더 선택을 취소하면 `autoBackupEnabled = false`로 두고 방금 저장한 비밀번호와 키를 지운다.
5. URI가 이미 있으면 바로 `autoBackupEnabled = true`로 두고 첫 백업.
   - URI가 있는지만 보고, 그 URI에 대한 쓰기 권한이 아직 유지되는지는 확인하지 않는다(미결 이슈 5).
   - 해제할 때 URI를 지우므로, 꺼진 상태에서 URI가 남는 경우는 권한 철회로 자동백업이 꺼졌을 때 정도다. 즉 이 분기는 URI가 쓸 수 없는 상태일 가능성이 가장 높을 때 탄다.

다른 볼트는 그 볼트를 PIN으로 열 때 키가 생기고, 그 뒤 첫 저장부터 백업된다.

## 6. 상태 변경별 동작

### 6.1 PIN 변경 (`changePin`)

1. 새 PIN으로 볼트 `cryptoKey`/salt를 새로 만들어 세션에 둔다.
2. `rotateBackupKeyForNewPin(fileName, newPin)`
   - 저장된 비밀번호가 있으면 새 salt로 키를 다시 만든다.
   - 없으면 이 볼트 키를 지운다.
   - 실패해도 경고만 남기고 계속한다.
3. `saveStoresToFile()` → 볼트와 백업 파일 모두 새 PIN 기준으로 다시 쓴다.

결과: 이 볼트의 백업 파일은 즉시 새 PIN + 기존 비밀번호로 열린다. 다른 볼트는 영향 없다(PIN은 볼트마다 다르다).

### 6.2 자동백업 비밀번호 변경

설정 > 자동백업 비밀번호 > 변경. 현재 PIN과 새 비밀번호를 받는다.

1. PIN 검증 → `setBackupPassword(현재 볼트, PIN, 새 비밀번호)`
   - **모든 볼트의** `autoBackup.key.*`를 지운다(옛 비밀번호로 만든 키이므로).
   - 새 비밀번호 저장, 현재 볼트 키만 새로 만든다.
2. `saveStoresToFile()` → 현재 볼트의 백업 파일을 새 비밀번호로 다시 쓴다.
3. 안내: "다른 볼트는 다음에 PIN으로 열 때 새 비밀번호가 적용됩니다."

결과: 다른 볼트의 백업 파일은 폴더에 **옛 비밀번호로 암호화된 채** 남는다. 그 볼트는 키가 없어 저장해도 백업을 건너뛰고, PIN으로 다시 열어 키가 생긴 뒤 첫 저장이 일어나야 새 비밀번호로 바뀐다(미결 이슈 2).

### 6.3 자동백업 해제

설정 > 자동 백업 "해제".

- `autoBackupUri = null`, `autoBackupEnabled = false`
- `clearBackupSecrets()`: 모든 `autoBackup.key.*`와 `autoBackup.password` 삭제, 캐시 비움
- 폴더에 있는 백업 파일은 건드리지 않는다. 기존 PIN + 기존 비밀번호로 계속 복원할 수 있다.
- 다시 켜면 비밀번호를 새로 정하고 폴더도 다시 고른다.

### 6.4 볼트 삭제

홈 화면에서 볼트를 지우면 `fileTable.deleteFileRecord(fileName)`만 호출한다.

- IndexedDB 행만 지운다.
- `autoBackup.key.<fileName>`은 **남는다**(미결 이슈 1, 삭제 시 키도 지우기로 결정).
- 폴더의 백업 파일도 남는다. 이것은 의도된 동작으로 볼 수 있다(삭제 후에도 복원 가능).

### 6.5 볼트 이름 변경 (PR #71, 리뷰 중)

`renameVault(newName)`: 잠금 해제 상태에서 PIN 없이 이름을 바꾼다.

1. IndexedDB 행을 새 이름으로 옮긴다.
2. 세션 `activeFileName`을 새 이름으로 바꾼다.
3. `moveBackupKey(old, new)`: `autoBackup.key.<old>` 값을 `autoBackup.key.<new>`로 복사하고 옛 항목을 지운다. 키는 PIN + 비밀번호 + salt로 만든 것이라 이름과 무관하므로 다시 유도할 필요가 없다. 옛 키가 없으면 아무것도 하지 않는다.
4. `saveStoresToFile()` → 자동백업이 켜져 있으면 새 이름으로 백업 파일이 새로 생긴다.

- 폴더의 **옛 이름 백업 파일은 그대로 남는다**(지우거나 이름을 바꾸지 않음). 사용자가 결정한 동작이다.
- 키 이동이 실패하면 경고만 남긴다. 그 경우 다음 PIN 잠금 해제 때 새 이름으로 키가 만들어진다.

## 7. 복원

설정 > Data > 복원 > 불러오기(`FileOpenDialog`).

1. 파일을 고르면 JSON을 읽어 `version === 2 && encrypted === true`이면 자동백업 파일로 보고 "자동백업 비밀번호" 입력란을 보여 준다.
   - 이 판정은 `openImportedDataFile`이 쓰는 `isEncryptedKiyoBackupData`(`protection`, `kdf`, `salt`, `iv`, `ciphertext`까지 확인)와 다르다(미결 이슈 6).
2. `openImportedDataFile(data, pin, file.name, backupPassword)`
   - 비밀번호가 없으면 `BACKUP_PASSWORD_REQUIRED`.
   - 파일에 적힌 salt와 반복 횟수로 PIN + 비밀번호에서 키를 **다시 유도**해 복호화한다. 틀리면 `BACKUP_CREDENTIALS_MISMATCH`("PIN 또는 자동백업 비밀번호 불일치").
3. 복원한 데이터를 같은 PIN으로 일반 볼트(PIN만으로 여는 형식)로 다시 암호화해 IndexedDB에 저장하고 세션을 연다.
4. 볼트 이름은 **복원한 파일의 이름**을 정규화한 것이다. 같은 이름의 볼트가 이미 있으면 `foo(1).json`처럼 번호를 붙인다.
5. 마지막에 `saveStoresToFile()`을 부른다.

특징

- Keystore에 저장된 키나 비밀번호는 **쓰지 않는다.** 다른 기기, 앱 재설치 후에도 PIN과 비밀번호만 알면 복원된다.
- 복원한 볼트의 자동백업 키는 만들지 않는다(5장). 단, 같은 이름의 옛 키가 Keystore에 남아 있으면 5번 저장에서 그 키를 쓴다(미결 이슈 1).
- 백업 당시 PIN을 그대로 써야 한다. 복원 후 볼트 PIN도 그 PIN이 된다.

## 8. 오류 처리

- 자동백업 쓰기 실패는 볼트 저장을 막지 않는다. `try/catch`로 경고만 남긴다.
- 키 생성(잠금 해제 시), 키 회전(PIN 변경 시), 키 이동(이름 변경 시) 실패도 경고만 남기고 본 동작은 계속한다.
- `saveVault`는 폴더 권한이 철회되면(`PERMISSION_REVOKED`) 자동백업을 끄도록 작성돼 있다. 실제로는 동작하지 않는다(미결 이슈 3).

## 9. 미결 이슈

코드에 아직 반영되지 않은 항목이다. 해결 방향이 정해진 것은 "결정됨"으로 표시했다. 이 문서에서는 코드를 고치지 않는다.

### 1) 볼트 삭제 시 자동백업 키가 남음 (같은 이름 재사용 버그, 해결 방향 결정됨)

- 현상: 볼트를 지워도 `autoBackup.key.<fileName>`이 Keystore에 남는다.
- 영향: 같은 이름으로 새 볼트를 만들거나 복원하면, 다른 PIN으로 만든 옛 키를 그대로 써서 백업 파일을 암호화한다. 사용자는 새 볼트의 PIN + 비밀번호로 그 백업을 열 수 없다. 또 `hasBackupKey`가 참이라 PIN 잠금 해제 때도 키를 다시 만들지 않으므로, 비밀번호를 바꾸기 전까지 계속 그 상태다.
- **결정됨 (미구현)**
  - 주 해결: 새 볼트 만들기와 복원에서 PIN을 받을 때, 같은 이름의 기존 키가 있든 없든 그 볼트의 자동백업 키를 **새로 만들어 덮어쓴다**(`createBackupKey`는 새 salt로 같은 이름 항목을 덮어쓴다). 자동백업이 꺼져 있거나 비밀번호가 없으면 대신 `removeBackupKey`로 지운다. `ensureBackupKeyWithPin`처럼 "키가 있으면 건너뜀"을 쓰면 옛 키가 살아남으므로 쓰지 않는다. 미결 이슈 4도 같이 해결된다.
  - 정리: 볼트를 삭제할 때도 `removeBackupKey(fileName)`로 키를 지운다. PIN이 필요 없으므로 홈 화면 삭제에서 바로 호출할 수 있다.
  - 이렇게 하면 이미 볼트를 지운 기존 사용자에게 남은 고아 키도, 같은 이름을 다시 쓰는 순간 덮어써지므로 따로 일괄 정리하지 않아도 된다.
- 폴더의 백업 파일은 남긴다. 같은 이름으로 새 볼트를 만들면 그 파일은 새 볼트 백업으로 덮어써진다.

### 2) 비밀번호 변경 후 다른 볼트 백업이 옛 비밀번호에 머무름 (해결 방향 결정됨)

- 현상: 6.2처럼 다른 볼트의 백업 파일은 그 볼트를 PIN으로 열고 저장이 한 번 일어날 때까지 옛 비밀번호로 남는다. 열기만 하고 아무것도 바꾸지 않으면 계속 옛 비밀번호다.
- 영향: 사용자는 볼트마다 어느 비밀번호로 열어야 할지 알 수 없다. 옛 비밀번호를 잊으면 그 백업은 못 연다.
- **결정됨 (미구현)**: 다른 볼트를 열 때 첫 PIN 입력으로 키를 만들면(`ensureBackupKeyWithPin`), 그 직후 바로 백업 파일을 새 비밀번호로 다시 쓴다. 저장이 일어나길 기다리지 않는다.

### 3) 폴더 권한 철회를 감지하지 못함 (코드 확인 중 발견, 해결 방향 결정됨)

- 현상: `writeBackupToUri`는 실패해도 예외를 던지지 않고 `{ success: false, errorCode }`를 돌려준다. `saveVault`는 이 반환값을 보지 않고, `catch`에서 `PERMISSION_REVOKED`를 찾는다. 그래서 권한이 철회돼도 자동백업이 꺼지지 않고, 쓰기 실패가 조용히 넘어간다.
- 덧붙여: 계정 화면의 저장 상태(`syncStatus`)는 볼트 저장만 반영하고 자동백업이 켜져 있을 때만 보인다. 백업 쓰기가 실패해도 "저장됨"으로 보여서, 사용자는 백업이 되고 있다고 오해한다.
- **결정됨 (미구현)**
  1. `saveVault`에서 `writeBackupToUri`의 반환값을 확인한다. 반환 대신 예외로 바꾸지는 않는다(볼트 저장은 백업 실패와 무관하게 성공해야 하므로).
  2. `PERMISSION_REVOKED`: 해제와 같은 상태로 만든다. `autoBackupEnabled = false`, `autoBackupUri = null`, `clearBackupSecrets()`. URI를 지우므로 다시 켤 때 폴더 선택으로 가고(미결 이슈 5와 맞물림), 다음에 앱을 열었을 때 "백업 폴더 접근 권한이 없어져 자동백업을 껐어요"를 한 번 보여 준다.
  3. 그 밖의 실패(`WRITE_FAILED`, `EXCEPTION`): 일시적일 수 있으므로 켜 둔 채 다음 저장에서 다시 시도한다. 대신 마지막 백업 결과를 상태로 두고 계정 화면에 "백업 실패"로 보여 준다.

### 4) 새로 만든 볼트와 복원한 볼트는 다음 PIN 잠금 해제 전까지 백업되지 않음 (해결 방향 결정됨)

- 현상: 둘 다 PIN을 입력받는데도 자동백업 키를 만들지 않는다(5장). 자동백업이 켜진 상태에서 볼트를 만들거나 복원해도, 한 번 닫고 PIN으로 다시 열기 전에는 백업 파일이 생기지 않는다.
- **결정됨 (미구현)**: 미결 이슈 1의 해결과 같다. 두 경로에서 키를 새로 만들어 덮어쓰고, 바로 백업 파일을 쓴다.

### 5) 다시 켤 때 폴더 권한을 확인하지 않음 (해결 방향 결정됨)

- 현상: 켜기 흐름 5번(5.1)은 `autoBackupUri`가 있으면 폴더를 다시 고르지 않고 바로 켠다. 그 URI에 대한 영구 권한(`takePersistableUriPermission`)이 아직 있는지는 보지 않는다.
- 영향: 사용자가 폴더를 지웠거나, 다른 앱/시스템이 권한을 거뒀거나, 앱 데이터만 복원된 경우에도 "켜짐"으로 보이지만 백업은 써지지 않는다. 미결 이슈 3 때문에 실패도 드러나지 않는다.
- **결정됨 (미구현)**: URI 존재 여부 대신 권한 여부로 분기한다. 네이티브에 확인 메서드(예: `KiyoFile.hasUriPermission`, **현재 없음**)를 새로 추가하고, 권한이 없으면 URI를 지우고 폴더 선택으로 보낸다.
  - `contentResolver.persistedUriPermissions`에 그 URI가 있고 `isWritePermission`이 참인지 본다. 폴더를 고를 때 `takePersistableUriPermission`(읽기+쓰기)으로 받아 두므로 이 기록으로 판단할 수 있다.
  - 권한 기록만으로는 폴더가 지워진 경우를 못 잡으므로 `DocumentFile.fromTreeUri(...)`의 `exists()`와 `canWrite()`도 확인한다.
  - 지금 `pickBackupFolder`는 `takePersistableUriPermission`이 실패해도 경고만 남기고 URI를 저장한다. 이 경우 재시작 후 쓰기가 실패하는데, 같은 확인으로 잡힌다. 같은 확인을 앱 시작 시나 설정 화면 진입 시에도 하면 상태 표시가 실제와 맞는다.
  - 주의할 점
    - 폴더 확인(`exists()`)은 문서 provider에 질의하므로, 클라우드 provider(예: Google Drive)는 네트워크가 없을 때 일시적으로 실패할 수 있다. 이 결과만으로 자동백업을 끄면 멀쩡한 설정을 지우게 된다. **해제는 권한 기록이 없을 때만** 하고, 폴더 확인이 실패하면 상태에 경고만 보여 준다.
    - 권한이 없어서 끌 때는 미결 이슈 3의 결정(해제와 같게 처리 + 한 번 안내)을 그대로 따른다.
    - provider 질의는 IO 스레드에서 한다. 앱 시작을 막지 않는다.
    - 영구 권한 개수 제한: Android 10 이하는 앱당 128개, 11 이상은 512개다. 지금 `saveFile`(수동 백업)과 `openFile`(복원)도 매번 `takePersistableUriPermission`을 받고, 어디서도 `releasePersistableUriPermission`을 하지 않는다. 수동 백업/복원을 많이 하면 한도에 닿아 자동백업 폴더 권한을 못 받을 수 있다. 일회성 파일 작업에서는 영구 권한을 받지 않고, 자동백업을 해제하거나 폴더를 바꿀 때 옛 폴더 권한을 반납한다.

### 6) 복원 다이얼로그의 자동백업 파일 판정이 실제 복원 판정과 다름 (해결 방향 결정됨)

- 현상: `FileOpenDialog`는 `version === 2 && encrypted === true`만 보고 자동백업 파일로 판단해 비밀번호 입력란을 띄운다. 실제 복원(`openImportedDataFile`)은 `isEncryptedKiyoBackupData`로 `protection === "pin+backup-password"`, `kdf`(PBKDF2/SHA-256/반복 횟수), `salt`, `iv`, `ciphertext`를 모두 확인한다.
- 영향
  - 두 판정이 어긋나는 파일(예: `version: 2, encrypted: true`인데 `protection`이나 `kdf`가 없는 파일)은 다이얼로그에서 비밀번호를 받은 뒤, 복원 단계에서 자동백업 파일로 인정되지 않고 일반 볼트 판정으로 넘어가 "is not KiyoFile"로 실패한다. 사용자는 비밀번호가 틀렸는지 파일이 잘못됐는지 알 수 없다.
  - 형식을 `version` 숫자로 구분하므로, 나중에 일반 볼트 형식이 `version: 2`가 되면 일반 볼트를 자동백업 파일로 오인한다. 자동백업 파일을 구분하는 필드는 `protection`이다.
- **결정됨 (미구현)**: 자동백업 파일임을 나타내는 플래그로 구분한다. 이 플래그는 이미 `protection: "pin+backup-password"`로 모든 자동백업 파일에 들어 있으므로 형식을 바꾸지 않는다(기존 파일도 그대로 판정된다). 다이얼로그도 `isEncryptedKiyoBackupData`를 그대로 써서 한 곳에서 판정한다. 일반 암호화 볼트도 `isEncryptedKiyoVaultData`로 판정하고, 둘 다 아니고 `isKiyoFile`도 아니면 파일을 고른 시점에 "지원하지 않는 형식"을 보여 준다.

### 7) 백업 파일이 하나뿐이고 매번 통째로 덮어씀 (해결 방향 결정됨)

- 현상: 볼트마다 백업 파일이 하나이고, `"wt"`로 비운 뒤 쓴다. 쓰는 도중 앱이 죽거나 저장소 오류가 나면 그 하나뿐인 파일이 잘리거나 깨진다.
- 영향: 깨진 백업은 복원할 수 없고, 이전 버전도 없다. 실수로 계정을 지우고 저장해도 바로 백업에 반영되어 되돌릴 수 없다.
- **결정됨 (미구현)**: 이전 두 세대까지 남긴다. 볼트마다 최대 3개 파일.
  - 이름: `foo.json`(최신), `foo.prev1.json`(직전), `foo.prev2.json`(그 전).
  - 순환: `prev2` 삭제 → `prev1`을 `prev2`로 → 최신을 `prev1`로 이름 변경 → 새 `foo.json` 쓰기. 쓰는 도중 실패해도 `prev1`은 온전하다.
  - 순환 단위: 저장마다 돌리면 세대 간 차이가 몇 초뿐이라 실수 복구에 쓸모가 없다. 잠금 해제 후 첫 백업 때만 돌리고, 같은 세션 안의 이후 저장은 `foo.json`만 덮어쓴다(결정됨).
  - 복원: 복원한 볼트 이름은 고른 파일 이름을 따르므로 `prev` 파일을 복원하면 `foo.prev1.json` 볼트가 생긴다. 복원 시 `.prevN`을 떼고 이름을 정한다.
  - 볼트 삭제/이름 변경 때 `prev` 파일도 기존 결정대로 남긴다.

### 8) Keystore 값을 못 읽으면 자동백업이 조용히 멈춤 (해결 방향 결정됨)

- 현상: `KiyoBackupSecret.get`은 복호화에 실패하면(Keystore 키 무효화, 데이터 손상) 그 항목을 지우고 "없음"을 돌려준다. 비밀번호가 사라지면 `ensureBackupKeyWithPin`은 아무것도 하지 않고, 저장은 키가 없어 계속 건너뛴다.
- 영향: 설정에는 "켜짐"으로 보이는데 백업이 영영 써지지 않는다.
- **결정됨 (미구현)**: 자동백업이 켜져 있는데 비밀번호가 없으면 "자동백업 비밀번호를 다시 설정해 주세요"를 보여 주고 다시 설정하게 한다. 미결 이슈 3의 "백업 실패" 표시와 같은 자리에 둔다.

### 9) 키 생성과 비밀번호 변경이 겹치면 옛 비밀번호 키가 남을 수 있음 (드묾, 해결 방향 결정됨)

- 현상: PIN 잠금 해제 직후 `ensureBackupKeyWithPin`이 옛 비밀번호를 읽고 백그라운드로 60만 회를 도는 동안, 사용자가 설정에서 비밀번호를 바꾸면 `setBackupPassword`도 키를 만든다. 늦게 끝난 쪽이 Keystore에 저장되므로, 백그라운드 쪽이 늦으면 새 비밀번호 상태인데 키는 옛 비밀번호로 만든 것이 된다.
- 영향: 그 볼트 백업이 다음 비밀번호 변경 전까지 옛 비밀번호로 써진다. 잠금 해제 후 몇 초 안에 비밀번호를 바꿔야 생기므로 드물다.
- **결정됨 (미구현)**: 키를 저장하기 직전에 저장된 비밀번호가 유도에 쓴 값과 같은지 다시 확인하고, 다르면 버린다.

### 10) 어떤 비밀번호로 만든 백업인지 알 수 없음 (해결 방향 결정됨)

- 현상: 비밀번호를 바꾸거나 자동백업을 껐다 켜면, 폴더에는 서로 다른 비밀번호로 만든 파일이 섞일 수 있다(미결 이슈 2의 해결 후에도, 다시 열지 않은 볼트나 이름 변경 전 옛 파일은 남는다). 파일에는 비밀번호를 구분할 단서가 없다.
- **결정됨 (미구현)**: 비밀번호를 정한 시각(`passwordSetAt`, 비밀 아님)을 파일에 넣고, 복원 화면에서 "2026-12-01에 설정한 자동백업 비밀번호로 만든 파일이에요"처럼 보여 준다.
  - `setBackupPassword` 때 시각을 Keystore 저장소에 함께 저장(`autoBackup.passwordSetAt`)하고, `encryptBackupData`가 파일 평문 헤더에 넣는다. 암호문 밖에 있으므로 노출되는 정보는 시각뿐이다.
  - 형식 버전은 올리지 않는다. 이 필드가 없는 기존 파일은 안내 문구 없이 그대로 복원한다.
