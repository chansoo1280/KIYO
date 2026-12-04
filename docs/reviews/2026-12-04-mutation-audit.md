# 변이 테스트 감사 (Stryker)

- 일시: 2026-12-04
- 기준: `dev` 75a1f16 (PR 83 병합 직후)
- 실행: `npm run test:mutation` (Stryker + vitest, `coverageAnalysis: perTest`, 동시 4개), 14분
- 규칙: `docs/specs/testing.md`의 변이 테스트 항목. 점수는 기준이 아니며, 표시용 상수·로그 문구 변이는 잡음으로 보고, 동등 변이는 고치지 않는다.

## 1. 전체 결과

변이 1,081개: Killed 485, Timeout 2, Survived 219, NoCoverage 367, Ignored 6, RuntimeError 2.

| 파일 | Killed | Survived | NoCoverage | 점수 |
|------|-------:|---------:|-----------:|-----:|
| crypto/backupEncryption.ts | 78 | 23 | 1 | 76% |
| crypto/crypto.utils.ts | 22 | 12 | 11 | 49% |
| crypto/encryption.ts | 56 | 4 | 18 | 72% |
| crypto/pinStrength.ts | 14 | 1 | 0 | 93% |
| persistence/autoBackup.ts | 36 | 11 | 9 | 64% |
| persistence/backupSecrets.ts | 71 | 17 | 6 | 76% |
| persistence/persistencePort.ts | 3 | 0 | 0 | 100% |
| persistence/vaultPersistence.ts | 127 | 60 | 98 | 45% |
| store/accountStore.ts | 27 | 39 | 104 | 16% |
| store/autoBackupStatusStore.ts | 7 | 3 | 0 | 70% |
| store/metadataStore.ts | 8 | 3 | 0 | 73% |
| store/sessionStore.ts | 15 | 13 | 38 | 23% |
| store/settingsStore.ts | 14 | 21 | 42 | 18% |
| store/templateStore.ts | 9 | 12 | 40 | 15% |

NoCoverage는 단위 테스트가 한 번도 실행하지 않는 코드다. E2E가 일부를 지나가더라도 Stryker는 vitest만 보므로 여기서는 공백으로 센다.

## 2. 실제 테스트 공백 (우선순위 순)

### P1. 암호화·영속화, 보안 영향 있음

1. **`verifyPin` 테스트 없음** (`encryption.ts:114`, NoCoverage 13개). PIN 변경(`PinChangeDialog`)과 데이터 내보내기(`DataSection`)의 현재 PIN 확인에 쓰인다. `return false`를 `true`로 바꾸는 변이도 살아남는다. 즉 틀린 PIN을 통과시켜도 테스트가 모른다. 필요: 맞는 PIN → true, 틀린 PIN → false, 평문 데이터 → 예외.
2. **`openImportedDataFile` 암호화 경로 테스트 없음** (`vaultPersistence.ts:335`, NoCoverage 약 70개). 평문 복원만 테스트된다. 자동백업 파일(v2)의 비밀번호 누락(`BACKUP_PASSWORD_REQUIRED`), PIN/비밀번호 불일치(`BACKUP_CREDENTIALS_MISMATCH`), 복호화 결과가 Kiyo 파일이 아님, v1 암호화 파일의 salt 누락·길이 16 아님(`INVALID_SALT`), 잘못된 JSON, 빈 파일 이름이 모두 확인되지 않는다.
3. **`changePin` 테스트 없음** (`vaultPersistence.ts:466`, NoCoverage 전부). 새 키·salt로 세션을 바꾸고, 백업 키를 새 PIN으로 다시 만들고, 저장하는 흐름이다. 바꾼 뒤 새 PIN으로만 열리는지, 백업 키 회전 실패가 PIN 변경을 막지 않는지 확인이 필요하다.
4. **`isEncryptedKiyoBackupData` 거부 조건 테스트 없음** (`backupEncryption.ts:23`, Survived 19개). 각 필드 검사를 `true`로 바꿔도 살아남는다. 이 함수가 복원 분기를 결정하므로, 필드 하나가 틀린 파일마다 false가 나오는지 확인해야 한다.
5. **`passwordSetAt`이 null일 때** (`backupEncryption.ts:95`). 조건을 `true`로 바꾸면 `passwordSetAt: null`이 파일에 들어가고, 그 파일은 `isEncryptedKiyoBackupData`에서 거부된다(undefined나 number만 허용). `writeAutoBackup`은 실패 시 null을 넘기므로 실제로 일어날 수 있는 경로다. 필요: null로 암호화한 결과가 가드를 통과하는지.
6. **백업 키 캐시 동작** (`backupSecrets.ts`). `setBackupPassword`의 `keyCache.clear()` 제거, `getBackupKey`의 캐시 저장 제거, `moveBackupKey`의 캐시 이동 제거가 모두 살아남는다. 비밀번호를 바꾼 뒤 다른 볼트의 옛 키가 캐시에 남아 옛 비밀번호로 백업하는 상황을 잡지 못한다.
7. **`rotateBackupKeyForNewPin`에 비밀번호가 없을 때** (`backupSecrets.ts:129`). 옛 PIN으로 만든 백업 키를 지우는 분기가 테스트되지 않는다.
8. **`moveBackupKey` 같은 이름** (`backupSecrets.ts:137`). 같은 이름 검사를 없애면 키를 복사한 뒤 원본을 지워 키가 사라지는데, 테스트가 잡지 못한다.
9. **`ensureBackupKeyWithPin` 거부 분기** (`backupSecrets.ts:113,116`). 자동백업이 꺼져 있을 때, 비밀번호가 없을 때 키를 만들지 않는지 확인이 없다.
10. **잠금·닫기 시 정리** (`vaultPersistence.ts:180,225,230`). `lockVault`의 백업 키 캐시 삭제, `closeDataFile`의 캐시·회전 상태 초기화, Android에서 자동완성 계정과 SecureKey 삭제가 모두 제거돼도 살아남는다.
11. **키 생성 후 백업의 활성 파일 확인** (`vaultPersistence.ts:139`). 키 생성이 끝났을 때 다른 볼트로 바뀌었거나 잠겼으면 저장하지 않아야 한다. 이 검사가 없으면 현재 스토어 내용을 옛 파일 이름으로 저장할 수 있는데 테스트가 없다.
12. **`setCryptoKeyFromBase64` 테스트 없음** (`sessionStore.ts:77`). 생체인증 잠금 해제(`Auth.tsx`)가 쓴다. 키 용도 배열을 비워도 모른다.

### P2. 동작 분기

- `saveVault`의 자동백업 조건(`vaultPersistence.ts:83`): 꺼짐, URI 없음, 키 없음, 웹 플랫폼일 때 백업하지 않는지.
- `writeAutoBackup`의 비밀번호 누락 상태 표시(`vaultPersistence.ts:103`), `checkAutoBackupPassword` 분기(`autoBackup.ts:42-48`).
- `verifyAutoBackupFolder`: 꺼짐 상태에서 null, 폴더가 다시 보이면 `folderUnavailable`에서 `idle`로 돌아가는지(`autoBackup.ts:27,35`).
- `disableAutoBackup`: 사용자가 끌 때 권한 회수 안내를 띄우지 않는지(`autoBackup.ts:17`).
- `unlockVault`: 빈 파일 이름 예외, 평문 볼트 경로(`vaultPersistence.ts:241,248,261`).
- `activatePlaintextVault`: 없는 파일, 암호화된 파일 거부(`vaultPersistence.ts:209,210`).
- `sessionStore` persist: `cryptoKey`가 localStorage에 저장되지 않는지(`partialize`, `sessionStore.ts:114`). 옛 키 이름 마이그레이션(`migrateLastAutofillCount`)도 테스트 없음.
- `accountStore`: 새 계정 id(`nextAccountId`, 빈 목록 1·최대값+1), `syncToAutofill`의 Android·설정·서비스 확인, `getAutofillAccounts`의 아이디/비밀번호 추출과 URL에서 도메인 추출. 자동완성에 어떤 자격증명이 넘어가는지를 정하므로 스토어 중 가장 중요하다.
- `templateStore` 추가·수정·삭제, `settingsStore` 기본값(`autofillEnabled: false`)과 `partialize`.

## 3. 잡음·동등 변이 (고치지 않음)

- 로그·오류 문구(`console.warn` 문자열, 한국어 오류 메시지), Redux devtools 이름(`{ name: "..." }`), 개발용 `__KIYO_DEBUG__` 블록.
- `fromBase64`의 `i < length` → `i <= length`: 범위 밖 쓰기는 무시되므로 결과 같음.
- `isEncryptedKiyoVaultData`, `isEncryptedKiyoBackupData`의 `typeof value !== "object"` 검사 제거: 문자열·숫자는 뒤의 필드 검사에서 어차피 false라 결과 같음.
- `getBackupKey`의 `if (!value) return null` 제거: `JSON.parse(null)` 후 catch에서 null을 반환해 결과 같음.
- `writeAutoBackup`의 `.catch(() => null)` → `undefined`, `if (rotate)` → `true`: 결과 같음.
- `pinStrength.ts:32`의 빈 문자열 검사: 테스트 규칙에 적힌 예시 그대로 동등 변이.
- `assertCryptoAvailable()` 호출 제거, `isCryptoAvailable` 조건: 테스트 환경에 Web Crypto가 항상 있어서 살아남는다. 실제로는 HTTP 접속 시 안내 문구를 위한 것이라 `crypto.utils.test.ts`에 `crypto` 없는 경우 하나만 추가하면 충분하다(P2 이하).
- `backupEncryption.ts:67`의 AES 키 `extractable: false` → `true`: 모듈 내부 함수라 단위 테스트로 보기 어렵다. 보안 속성이지만 외부로 키가 나가지 않으므로 낮음.
- `createDataFile`의 `import.meta.env.DEV` 개발용 계정 분기, `settingsStore`의 테마·글자 크기 DOM 클래스: 표시용.
- `exportCryptoKey`, `toBase64Url`: 앱 코드에서 쓰이지 않음(NoCoverage). 테스트 대신 삭제 후보.

## 4. 제안

P1의 1~12를 테스트로 추가한다. 순서: `verifyPin` → `openImportedDataFile` 암호화 경로 → `changePin` → 백업 가드·`passwordSetAt` → `backupSecrets` 캐시·회전 → 잠금·닫기 정리 → `setCryptoKeyFromBase64`. P2는 `accountStore`의 자동완성 추출을 먼저 하고 나머지는 이후 감사에서 다시 본다. 사용하지 않는 `exportCryptoKey`, `toBase64Url`은 별도 PR로 지울지 정한다.

## 5. 후속 조치 (같은 PR)

P1의 1~12를 테스트로 추가했다. 새 파일 `src/persistence/vaultSecurity.integration.test.ts`(가져오기 암호화 경로, `changePin`, 잠금·닫기 정리, 키 생성 후 백업 가드)와 기존 `encryption`, `backupEncryption`, `backupSecrets`, `sessionStore` 테스트에 추가했다.

대상 파일만 다시 돌린 결과(`--mutate`로 5개 파일, 7분 49초):

| 파일 | 전 | 후 |
|------|---:|---:|
| crypto/backupEncryption.ts | 76% | 95% |
| crypto/encryption.ts | 72% | 90% |
| persistence/backupSecrets.ts | 76% | 90% |
| persistence/vaultPersistence.ts | 45% | 64% |
| store/sessionStore.ts | 23% | 38% |

P1 대상에서 남은 변이는 모두 동등하거나 로그만 다르다.
- `openImportedDataFile`의 JSON 파싱 catch 비우기, 파일 이름 검사 제거, salt 빈 값 검사 제거: 뒤의 검사(Kiyo 파일 확인, 파일 이름 정규화, salt 길이 16)가 같은 오류를 낸다.
- `changePin`, `renameVault`의 catch 비우기: `console.warn`만 사라진다.
- `ensureBackupKeyAndBackup`의 `if (!created) return` 제거: 키를 새로 만들지 않았을 때 한 번 더 저장할 뿐이다.

새로 보인 것: `importKey`의 `extractable: true`를 false로 바꿔도 살아남는다. 생체인증 등록(`SecuritySection`)이 세션 키를 다시 내보내므로 필요한 값이다. 다음 감사에서 함께 본다.
