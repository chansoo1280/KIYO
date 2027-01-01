# 보안 스펙

- 성격: KIYO의 보안 모델을 정리한 필수 스펙 문서다(헌법 §10). 키, 암호화, 인증, 권한을 바꾸는 PR은 같은 PR에서 이 문서를 고친다.
- 기준: `dev` 2026-12-04. 옛 `.hermes/specs/security`, `android-security` 스펙의 요구사항을 합쳤다.

## 1. 보호 대상과 위협 모델

| 보호 대상 | 위치 |
| --- | --- |
| 볼트(계정, 템플릿) | IndexedDB `kiyo-db.files`(암호화 JSON), 사용자가 내보낸 파일, 자동백업 파일 |
| Autofill 사본(아이디, 비밀번호, 도메인) | SQLCipher DB `kiyo_autofill.db` |
| 매칭용 메타데이터(도메인, 패키지 이름)와 계정마다 추천에서 마지막으로 쓴 시각 | SQLCipher DB `kiyo_autofill_index.db` |

| 위협 | 대응 |
| --- | --- |
| 기기 밖으로 나간 파일(내보내기, 자동백업, 클라우드 폴더)이 유출 | 파일 전체 AES-GCM 암호화. 내보내기 파일은 12~20자 내보내기 비밀번호(600,000회), 자동백업 파일은 PIN + 자동백업 비밀번호(600,000회)가 있어야 풀림. 예전에 PIN으로 내보낸 v1 파일은 PIN 강도만큼만 버틴다(8장) |
| 앱 데이터 복사(adb backup, 기기 이전) | `allowBackup=false`, `data_extraction_rules.xml`로 제외. 디스크의 키는 모두 Keystore로 감싸 있어 Keystore 없이 풀 수 없음 |
| 화면 엿보기, 스크린샷, 최근 앱 썸네일 | `FLAG_SECURE` ([0004](../decisions/0004-android-platform-workarounds.md) 1절) |
| 클립보드에 남은 비밀번호 | 민감 표시 + 30초 뒤 자동 삭제, 잠글 때 삭제 ([0004](../decisions/0004-android-platform-workarounds.md) 5절). 30초 전에 앱이 종료되면 지우지 못한다. 삼성 키보드의 자체 클립보드 기록은 앱이 지울 수 없어 사용자에게 알린다([clipboard.md](clipboard.md) 2장) |
| 자리 비운 사이 열린 앱 | 자동 잠금 |
| 네트워크 유출 | 인터넷 권한 없음, `fetch`/XHR 없음 |

범위 밖: 루팅·악성코드로 앱 권한의 코드를 실행할 수 있는 공격자. 이 공격자는 비인증 Keystore 키로 감싼 값(자동백업 키 등)을 Keystore에 복호화시키거나, 짧은 PIN의 볼트를 오프라인 대입할 수 있다.

## 2. PIN과 볼트 키

- PIN은 4~20자, 문자·특수문자 허용. 강도 표시(zxcvbn)는 안내일 뿐 입력을 막지 않는다.
- 볼트 키 = PBKDF2-SHA256(PIN, 볼트별 16바이트 salt, **100,000회**) → AES-GCM-256. 횟수는 파일 호환을 위해 고정이다(헌법 §5).
- Base64는 기존 표준 알파벳과 패딩을 그대로 사용한다. 런타임이 제공하는 `Uint8Array.toBase64()`를 먼저 사용하고 미지원 환경은 기존 `btoa` 경로를 유지한다. KDF·AES-GCM·IV·파일 형식·디코딩·세션 검사에는 변화가 없다.
- PIN은 어떤 형태로도 저장하지 않는다. PIN 확인은 저장된 salt로 키를 다시 만들어 복호화가 되는지로 판단한다(`verifyPin`).
- 볼트 키는 `sessionStore`의 메모리에만 있다. 디스크(localStorage `kiyo-session`)에는 `activeFileName`, `salt`와 동기화 시각·개수, 자동완성에 들어 있는 계정의 볼트 이름과 반영 대기 여부만 저장한다. 저장하지 못한 계정의 id는 메모리에만 둔다.
- PIN 없는 평문 볼트도 만들 수 있다. 이 볼트는 IndexedDB에 평문 JSON으로 저장되며 자동백업 대상이 아니다.

## 3. 디스크에 두는 키 (모두 Keystore로 감쌈)

| 값 | 감싸는 Keystore 키 | 인증 | 저장 위치 | 용도 |
| --- | --- | --- | --- | --- |
| 볼트 키 (생체 잠금 해제) | `kiyo_secure_master_key` | BIOMETRIC_STRONG, 1분, 생체 재등록 시 무효화 | SharedPreferences `kiyo_secure_prefs` | 생체인증으로 잠금 해제 ([0002](../decisions/0002-biometric-no-cryptoobject.md)) |
| Autofill DB_KEY | `kiyo_master_key_N`(3.1), 구버전 `kiyo_master_key` | 보안 잠금화면이 있으면 필요(30분) | DataStore `kiyo_security_prefs` | Autofill DB 암호화 ([0003](../decisions/0003-autofill-key-lifecycle.md)) |
| INDEX_KEY | `kiyo_index_master_key` | 불필요 | DataStore `kiyo_security_prefs` | 인덱스 DB 암호화(자격증명 없음) |
| 자동백업 키(볼트마다), 자동백업 비밀번호 | `kiyo_backup_secret_key` | 불필요 | SharedPreferences `kiyo_backup_secrets` | 백그라운드 자동백업 ([auto-backup.md](auto-backup.md) 3장) |

이 목록에 없는 키를 디스크에 두려면 헌법을 먼저 고친다.

### 3.1 Autofill DB_KEY를 감싸는 키의 세대 (`kiyo_master_key_N`)

- `N`은 1부터 늘어나는 세대 번호다. 처음 만들 때는 `kiyo_master_key_1`이다. 지금 쓰는 세대는 DataStore `current_master_key_alias`가 가리킨다.
- Keystore 키는 만든 뒤 속성(인증 필요 여부 등)을 바꿀 수 없다. 그래서 속성이 바뀌어야 하면 같은 이름을 덮어쓰지 않고 다음 번호로 새 키를 만든다.
  - 잠금화면이 새로 생기면: 인증이 필요한 새 세대 키로 DB_KEY를 다시 감싼다.
  - 키가 무효화되면: Autofill 키와 DB를 지우고, 아직 쓰지 않은 다음 번호로 새로 만든 뒤 다시 동기화한다.
- 바꾸는 도중 실패하면 옛 세대 키와 DB_KEY가 그대로 남아 계속 쓸 수 있다. 새 세대 키와 포인터가 함께 저장된 뒤에만 옛 키를 지운다. 덮어쓰기로는 이 보장을 할 수 없어서 번호를 붙인다.
- `kiyo_master_key`(번호 없음)는 세대 규칙 이전 이름이다. 그 키가 이미 있는 기기에서만 쓴다.
- 이유와 세부 규칙: [0003](../decisions/0003-autofill-key-lifecycle.md) 4절.

## 4. 자동백업 키

- 자동백업 키 = PBKDF2-SHA256(PIN + 자동백업 비밀번호, 볼트별 salt, **600,000회**). PIN을 입력받는 순간에만 만든다.
- 파일에 KDF 이름과 횟수를 적어 나중에 횟수를 올려도 옛 파일을 열 수 있다.
- 자세한 수명은 [auto-backup.md](auto-backup.md) 2, 3, 5, 6장.

### 4.1 내보내기 키

- 내보내기 키 = PBKDF2-SHA256(내보내기 비밀번호, 파일마다 새 16바이트 salt, **600,000회**). 비밀번호는 12~20자이고 저장하지 않는다.
- 파일(v3)에 KDF 이름과 횟수를 적는다. 가져올 때는 100,000~10,000,000회만 받아들인다(자동백업 파일도 같음).
- 가져오면 내보내기 비밀번호가 그 볼트의 PIN이 된다. 짧은 PIN을 원하면 PIN 변경으로 바꾼다.
- 자세한 동작은 [vault-export-import.md](vault-export-import.md).

## 5. 잠금과 인증

- 자동 잠금: `none` / `1m` / `10m` / `30m`. 새로 설치하면 `30m`이고, 이미 저장된 값은 그대로 둔다. 마지막 사용자 활동 시각과 비교하며 활동이 있으면 다시 센다.
- 잠글 때(`lockVault`): 볼트 키 삭제, 자동백업 키 캐시 비움, 백업 세대 순환 기록 초기화, 클립보드 삭제, 복호화된 계정·템플릿·메타데이터 store 비움. 다시 열면 파일을 복호화해 채운다([vault-session.md](vault-session.md)).
- 잠긴 동안에는 암호화된 볼트를 저장하지 않는다. 키 없이 평문으로 덮어쓰지 않기 위해서다.
- 볼트 닫기(`closeDataFile`): 위에 더해 store 비움, Autofill DB 비움, 생체 키 삭제.
- PIN 오입력: Web/Android/iOS 공통 잠금 해제 화면에서 복호화 결과가 잘못된 PIN으로 판정되면 이전 입력값만 즉시 비운다. 오류 안내·실패 횟수·잠금 상태를 그대로 유지한다. 사용자는 삭제 동작 없이 새 PIN을 입력한다. 일반 저장소/파일 오류에는 오입력 실패 횟수 증가나 PIN 초기화를 적용하지 않는다.
- PIN 실패 대기: 잠금 해제 화면에서 PIN을 연속 5번 틀리면 30초를 기다려야 하고, 그 뒤로 틀릴 때마다 대기가 두 배로 늘어 최대 15분이다. 실패 횟수는 앱을 다시 켜도 이어지며(기기에 횟수와 대기 끝 시각만 저장), PIN이나 생체인증으로 열면 초기화한다. 데이터를 지우지는 않는다. 볼트 파일을 가진 공격자의 오프라인 대입은 막지 못하며, 이는 앱 안에서의 대입을 늦추기 위한 것이다.
- 생체 잠금 해제: 설정에서 켜면 현재 볼트 키를 감싸 저장한다. 저장 데이터가 현재 Keystore 키와 맞지 않으면 다시 등록하게 한다. PIN을 바꾸면 옛 키를 지우고 생체인증을 다시 받아 새 볼트 키를 저장하며, 취소하면 꺼진 채로 둔다([biometric-unlock.md](biometric-unlock.md) 3.1).
- Autofill: 메인 DB를 열 때 인증 필요 키가 만료됐으면 `AutofillAuthActivity`에서 기기 인증을 받는다. 매칭은 비인증 인덱스 DB로 먼저 해서 인증 프롬프트를 줄인다.
- Autofill 매칭 대상: 요청한 앱은 실행 중 액티비티의 패키지 이름으로만 정하고 정확히 같을 때만 맞춘다. 웹 도메인은 알려진 브라우저가 요청할 때만 믿는다. 앱이 화면에 넣은 웹 도메인으로 다른 사이트의 계정을 받아 가지 못하게 하기 위해서다([autofill.md](autofill.md) AFR-4).

## 6. Autofill DB 동기화

- React 볼트가 원본이고 Autofill DB는 파생 데이터다. `syncToAutofill()`이 `KiyoAutofill.syncAccountsFromReact`로 동기화한다.
- 자동 동기화는 "자동완성 사용"을 켠 볼트가 열려 있을 때만 그 볼트의 계정을 보낸다. 다른 볼트의 계정은 지운다. 잠긴 동안에는 보내지 않으며, 이를 위해 계정이나 키를 따로 저장하지 않는다([016](016-autofill-auto-sync/spec.md)).
- 이전 볼트의 계정을 인증이 없어 지우지 못하면 자동완성에 남을 수 있다. 이때는 다음에 볼트를 열 때 인증 창을 띄우고 설정에 알린다.
- 크롬에서 읽는 값은 다른 자동완성 서비스 허용 여부뿐이다. 매니페스트의 `<queries>`에 크롬 패키지를 넣고 권한은 추가하지 않으며, 읽은 값은 저장하지 않는다([014](014-chrome-autofill-settings/spec.md)).
- 로그인 저장 요청으로 받은 아이디와 비밀번호는 볼트에 저장하기 전까지 앱 메모리에만 최대 5분 둔다. 디스크와 로그에 남기지 않고, 볼트 잠금이 풀린 뒤에만 웹뷰로 넘긴다. 화면을 여는 Intent에는 값을 담지 않아 다른 앱이 읽거나 가짜 요청을 넣을 수 없다([017](017-autofill-save-request/spec.md)).
- 키보드 위 추천에는 사이트 아이콘과 아이디, 화면 낭독용 제목만 담는다. 인증 전에는 "잠금 해제"만 담아 계정이 몇 개인지도 알 수 없다. Android 구조상 키보드 앱은 추천의 글자를 읽지 못한다. 비밀번호는 담지 않고, 로그에는 키보드 위에 띄웠는지와 개수만 남긴다([019](019-keyboard-suggestions/spec.md)).
- 추천에서 고른 계정은 마지막으로 쓴 시각 하나만 인덱스 DB에 남긴다. 어디서 몇 번 썼는지는 남기지 않고, 볼트·백업·내보내기에도 넣지 않는다. 자동완성 목록에서 빠진 계정의 시각은 동기화 때 지우고, 목록을 비우면(다른 볼트로 이동, 자동완성 끄기) 모두 지운다.
- "모두 보기" 화면은 요청한 앱을 다시 확인해 맞는 계정의 제목과 아이디만 보인다. 인증이 만료됐으면 먼저 인증한다. `FLAG_SECURE`이고 다른 앱이 직접 열 수 없으며 최근 앱에 남지 않는다.
- 저장할 계정의 제목으로 쓸 앱 이름을 읽으려고 `<queries>`에 실행 아이콘이 있는 앱을 넣는다. 이름은 저장을 누른 앱 하나만 읽고, 앱 목록을 모으거나 저장하지 않는다.
- 잠금화면이 생기면 DB_KEY를 인증 필요 키로 원자적으로 재래핑하고, 잠금화면이 사라지거나 키가 무효화되면 Autofill 키와 DB를 지운 뒤 다시 동기화한다([0003](../decisions/0003-autofill-key-lifecycle.md)).

## 7. 요구사항

| ID | 요구사항 | 확인 방법 |
| --- | --- | --- |
| S-1 | PIN은 저장하지 않는다. 볼트 키는 메모리에만 두고 `kiyo-session`에는 `activeFileName`, `salt`, `lastSyncTime`, `lastSyncedAutofillCount`만 persist한다. 앱을 다시 켜면 PIN(또는 생체인증)으로 다시 열어야 한다 | `sessionStore` partialize 테스트 |
| S-2 | 볼트 키는 PBKDF2-SHA256 100,000회, AES-GCM-256. salt 16바이트·IV 12바이트는 `crypto.getRandomValues`, GCM 태그 16바이트 | `encryption.test.ts` |
| S-3 | `KiyoVaultData` 전체를 한 블록으로 암호화한다(레코드 단위 이중 암호화 없음) | `encryptData` 테스트 |
| S-4 | 자동 잠금: 마지막 활동 이후 경과 시간(절대 시간)으로 판단한다. 백그라운드에서 돌아왔을 때 시간이 지났으면 잠그고, 아니면 그대로 둔다. 활동 시 리셋 | `useAutoLock` 테스트 |
| S-5 | 잘못된 PIN과 데이터 손상을 사용자에게 구분해 드러내지 않는다(오라클 방지) | `mapError`, Auth 테스트 |
| S-6 | 볼트를 닫거나 바꾸면 이전 볼트의 계정·템플릿·메타데이터 store와 Autofill DB를 비운다 | 통합 테스트 |
| S-7 | 릴리스 빌드 로그(`console.*`, `Log.*`)에 PIN, 키, salt, 암호문, 계정 비밀번호, `packageNames`를 남기지 않는다. PIN, 키, 계정 비밀번호는 디버그 빌드에서도 남기지 않는다. 릴리스에서는 R8이 `Log.v/d/i`를 지운다(`proguard-release-logs.pro`). 웹 코드는 `console.*` 대신 개발 모드에서만 출력하는 `devLog`(`src/utils/devLog.ts`)를 쓴다 | 코드 리뷰, ESLint `no-console`, `check-release-dex-logs.sh`, `check-release-logs.sh` |
| S-8 | 용도마다 다른 Keystore 키를 쓰고(3장 표), 감싼 값은 AES-GCM으로 저장해 태그 검증 실패를 위조·손상으로 본다 | `KeystoreManagerTest`, `DatabaseKeyManagerTest` |
| S-9 | 비인증 Keystore 키(`kiyo_index_master_key`, `kiyo_backup_secret_key`)는 계정 비밀번호를 직접 보호하는 데 쓰지 않는다. 단, 자동백업 키는 백업 파일(볼트 전체)을 연다는 점에 유의한다(1장 범위 밖) | 코드 리뷰 |
| S-10 | 인터넷 권한, 네트워크 라이브러리(OkHttp 등), `fetch`/XHR/WebSocket을 추가하지 않는다. 오류 기록 보내기는 메일 앱을 Intent로 열기만 하므로 네트워크 사용이 아니다. 개발 후원 링크는 사용자 클릭 후 고정 공개 URL을 외부 브라우저로 열며 앱 안에서 네트워크·후원 추적이나 데이터 제공을 하지 않는다 | Manifest 검토, grep |
| S-11 | 볼트 내보내기는 잠금 해제 상태에서 한다. 암호화 여부를 고를 수 있고(기본 켜짐), 암호화하면 12~20자 내보내기 비밀번호를 두 번 입력받아 v3 형식으로 저장한다(4.1절). 끄면 평문으로 내보낸다. 가져올 때는 형식에 맞는 비밀(내보내기 비밀번호, PIN, PIN + 자동백업 비밀번호)을 입력해야 한다 | `vault-export-import.md`, `exportEncryption.test.ts`, `vaultSecurity.integration.test.ts` |
| S-12 | 기기를 바꾸거나 초기화해서 Keystore 키를 잃으면 옮기지 않고 새로 만든다. 사용자는 생체인증, 자동완성, 자동백업 비밀번호를 다시 설정한다 | 정책 |
| S-13 | 생체인증 시도 제한·락아웃은 BiometricPrompt 기본 동작에 맡긴다. 한 번 못 알아본 것은 실패로 끝내지 않고 다시 시도하게 한다. 생체인증 대신 PIN으로 시도하는 경우는 S-16 대기가 적용된다 | 정책, [0002](../decisions/0002-biometric-no-cryptoobject.md) |
| S-14 | 손상되거나 변조된 볼트 파일과 설정 값은 받아들이지 않는다. 자동백업(v2)·내보내기(v3) 파일의 KDF 횟수가 100,000~10,000,000회를 벗어나면 손상된 파일로 본다(구현됨). 그 밖의 항목은 미구현 | `kdf.test.ts`, `exportEncryption.test.ts`, [data-structure.md](data-structure.md) 7장 |
| S-15 | 비밀이나 난수가 필요한 값(생성 비밀번호, 키, salt, IV)은 모두 보안 난수(`crypto.getRandomValues`, Android는 Keystore·`SecureRandom`)로 만든다. `Math.random`은 쓰지 않고, 범위를 줄일 때는 나머지 편향이 없게 뽑는다 | `npm run lint`(`src`에서 `Math.random` 금지), `passwordGenerator.test.ts` |
| S-16 | 잠금 해제 화면의 PIN 실패 대기(5장): 5번 연속 실패 후 30초, 이후 두 배씩, 최대 15분. 성공하면 초기화 | `pinAttemptLimiter.test.ts`, `Auth.test.tsx` |
| S-16a | Web/Android/iOS 잠금 해제에서 오입력 PIN만 즉시 비우고 오류·시도 횟수·잠금 유지. 새 PIN 재입력 검증 | Auth.test.tsx, e2e/specs/functional/02-unlock.spec.ts, Android AutoLockE2ETest, KiyoUITests |
| S-17 | 외부에 열린 컴포넌트는 다른 앱이 넣은 extra로 동작을 바꾸지 않는다(`MainActivity`는 extra를 읽지 않는다). 테스트용 브리지 메서드(`getAccounts`, `updateAccount`, `deleteAccount`, `toggleFavorite`, `syncAccountsForTest`)는 디버그 빌드에서만 동작한다. 웹의 `window.__KIYO_DEBUG__`(스토어 상태, 시드·저장 헬퍼, Dexie 인스턴스)는 `import.meta.env.DEV`에서만 만들고 프로덕션 번들에 들어가지 않는다. 릴리스 WebView는 CSP(`script-src 'self'`, 외부 연결 없음)를 건다 | 코드 리뷰, `vite.config.ts` |
| S-18 | 오류 기록은 기기 안(localStorage `kiyo_error_log`)에만 두고 허용 목록 값(오류 코드·이름, 정해진 작업 이름, 경로 틀, 스택의 파일:줄:칸, 앱 버전, 시각, 횟수)만 담는다. 오류 메시지 문장, 계정·템플릿 값, 볼트 파일 이름, 폴더 경로, PIN·키·암호문은 남기지 않는다. 사용자가 오류 기록 화면에서 내용을 보고 메일 앱으로 직접 보낼 때만 기기 밖으로 나간다([009-error-log](009-error-log/spec.md)) | `sanitize.test.ts`, `errorLog.test.ts`, `errorLog.integration.test.ts` |

### 키 자료가 브리지를 넘는 경우
React와 Android는 각자 키를 관리하지만 아래 두 경우는 Capacitor 브리지를 거친다.
- 생체 잠금 해제: 볼트 키(raw, base64)를 등록할 때 Android로 보내고, 해제할 때 받아 온다.
- Autofill 동기화: 계정(아이디, 비밀번호 포함)을 JSON으로 Android에 보낸다.

### Android 패스키 계약 (018, PR 2)

- 호출자: AndroidX Credentials 1.6.0의 `CallingAppInfo.getOrigin`이 앱 패키지와 현재 서명을 함께 검증한다. 릴리스 목록은 [Google 공개 목록](https://www.gstatic.com/gpm-passkeys-privileged-apps/apps.json)에서 [FR-003](018-passkey/spec.md)의 정식 브라우저 9개와 Google Play 서비스(QR 로그인) 배포 서명만 사용한다. 개발용 서명은 넣지 않는다. 목록과의 일치는 패스키 E2E에서 `scripts/ci/check-passkey-trusted-source.py`로 확인한다. 디버그 리소스에는 공개 시험 키로 서명한 E2E 호출자를 추가한다. 이 호출자는 합성 RP `kiyo.test` 또는 그 하위 도메인과 대응하는 HTTPS 출처에만 접근할 수 있다. 공급된 브라우저 origin이 검증되지 않으면 일반 앱 분기로 전환하지 않는다. origin 없는 네이티브 호출은 FR-N01~N07의 별도 승인 카탈로그에서 현재 APK 서명 SHA-256, 패키지명, 정확한 RP ID 및 유효기간을 모두 검사한다. 다중 현재 서명·과거 키만 일치·누락/불일치 RP는 거부한다. release에는 테스트 서명을 넣지 않는다.
- 웹 출처: 브라우저가 검증한 원본 주소의 호스트가 RP ID와 같거나 점으로 나뉜 하위 도메인일 때만 처리한다. 브라우저가 수행한 공개 접미사 검증을 대체하지 않는다. 다른 도메인의 Related Origin Requests는 인터넷을 쓰지 않는 KIYO의 지원 범위 밖이다. 사용자 정보·경로·쿼리·프래그먼트를 붙인 주소는 허용하지 않는다.
- 키·서명: React Web Crypto가 P-256 키와 무작위 32바이트 식별자를 만든다. PKCS#8 비밀 키는 암호화 볼트에 넣을 값이고, 브리지로 보낼 값은 식별자·공개 좌표 또는 DER 서명뿐이다. 로그인은 RP ID 및 서명 데이터의 RP 해시를 다시 대조한다. 별도 PBKDF·기기 키·서명 카운터·네이티브 비밀 키 사본은 만들지 않는다.
- 브라우저 응답: [Android 공식 가이드](https://developer.android.com/identity/sign-in/credential-provider#obtain-an-allowlist-of-privileged-apps)와 [WebAuthn](https://www.w3.org/TR/webauthn-3/)에 따라 브라우저가 준 32바이트 clientDataHash로만 서명한다. 브라우저 응답 clientDataJSON에는 자리표시자만 쓴다. 네이티브는 검증된 앱 서명 SHA-256에서 만든 Android origin과 요청 challenge/type으로 clientDataJSON을 생성하여 동일한 반환 바이트의 SHA-256을 서명한다. 외부 native clientDataHash는 거부한다. 목록은 오프라인 정적이며 배포 전에 DAL을 다시 검증한다. 목록이 오래돼도 막지 않으므로, 그 사이 취소된 앱 권한이나 유출된 앱 서명 키는 KIYO를 업데이트해야 반영된다([018](018-passkey/spec.md) FR-N05). UP·UV·BE를 켜고 BS를 끄며, 카운터 0, none 증명을 사용한다. 신규 등록 시 AAGUID는 저장소에 고정한 KIYO의 공개 제품 UUID다. 사이트가 제품을 구별할 수 있으므로 사용자·볼트·기기 식별자를 넣지 않는다. 로그인 응답에는 포함하지 않는다.
- 요청은 네이티브 메모리에 하나만 둔다. 응답이 도착할 때에도 2분 제한을 확인한다. 취소·만료·실패한 요청은 복구하지 않고 늦은 응답을 거절한다. 생체 인증 콜백 시각부터 1분 미만인 선택표만 동일 RP·선택 창의 반환된 항목 한 개에 사용할 수 있다. 화면 잠금 인증은 생체 선택표를 만들지 않는다. 선택표는 다음 요청에 한 번만 쓰며 볼트 변경·잠금 시 무효화한다. 키의 유효시간을 인증으로 간주하지 않는다.
- 확인: `TrustedCallersTest`(AndroidX 실제 서명 판정), `PasskeyGateTest`(상태·시간 경계), `WebAuthnTest`(고정 CBOR/인증기 바이트), `passkeyCrypto.test.ts`(독립 공개 키로 서명 검증). CI는 조립된 릴리스 APK 내부 신뢰 목록도 검사한다(`scripts/ci/check-passkey-release.py`). 같은 검사가 서비스와 인증 재사용이 Android 14 이상에서만 켜지는지도 본다.

## 8. 알려진 문제

- 볼트 키 100,000회는 OWASP 권장(600,000회)보다 낮다. 올리려면 파일 형식 버전업이 필요하다. 기기 밖으로 나가는 내보내기 파일은 4.1절로 보완했다. 예전에 PIN으로 내보낸 v1 파일은 여전히 PIN 강도에 좌우된다.
