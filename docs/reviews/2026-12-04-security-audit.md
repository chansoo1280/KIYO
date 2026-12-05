# 보안 점검: 코드 vs 보안 스펙·표준 (2026-12-04)

- 대상: `dev` @ `66dd8ce` (PR 86 병합 시점). S-15(보안 난수)는 PR 87에서 추가 중이라 그 브랜치 기준으로 봤다.
- 기준 문서: [security.md](../specs/security.md) S-1~S-15, 3.1절, [CONSTITUTION.md](../../CONSTITUTION.md) §5.
- 기준 표준: OWASP MASVS v2 / MASTG(MASWE), OWASP Password Storage Cheat Sheet, NIST SP 800-63B-4, SP 800-132, SP 800-38D, Android 공식 가이드(자동완성, 클립보드, Keystore).
- 방법: 코드 정적 검토. 기기 실측은 하지 않았다. 각 항목의 "확인"은 무엇으로 확인했는지 적었다.
- 처리 결과는 항목마다 사용자 결정 후 이 문서 끝 "처리 결과"에 적는다.

## 요약

| ID | 심각도 | 제목 | 관련 |
| --- | --- | --- | --- |
| H-1 | 높음 | 자동완성이 앱이 보고한 웹 도메인·패키지 접두어를 그대로 믿음 | MASVS-PLATFORM-1, Android 자동완성 가이드 |
| H-2 | 높음 | 기기 밖 볼트 파일(내보내기 등)은 4자 PIN + PBKDF2 10만 회로만 보호 | OWASP PSC, NIST 800-132, 800-63B-4 |
| M-1 | 중간 | 자동 잠금 기본값이 `none` | MASVS-AUTH-2/3, NIST 800-63B-4 재인증 |
| M-2 | 중간 | 앱 안 PIN 입력 횟수 제한 없음 | NIST 800-63B-4 rate limiting, MASVS-AUTH-2 |
| M-3 | 낮음(조정) | 생체인증이 CryptoObject 없이 30분 유효창 키 사용, 첫 인식 실패에 중단 | MASTG(MASWE-0044), MASVS-AUTH-2 |
| M-4 | 중간 | 액티비티 종료·프로세스 종료 시 클립보드 30초 삭제가 취소됨 | MASVS-PLATFORM-3, Android 클립보드 가이드 |
| L-1 | 낮음 | 잠금 후에도 복호화된 볼트가 JS 메모리에 남음 | MASVS-STORAGE-2(MASWE-0118 계열) |
| L-2 | 낮음 | 쓰지 않는 FileProvider가 외부 저장소 전체(`.`)를 경로로 가짐 | MASVS-PLATFORM-1 |
| L-3 | 낮음 | export된 `MainActivity`가 외부 인텐트 extra로 인증 화면을 띄움 | MASVS-PLATFORM-1 |
| L-4 | 낮음 | 테스트용 브리지 메서드가 릴리스에 남음, WebView CSP 없음 | MASVS-CODE-4, MASVS-PLATFORM-2 |
| L-5 | 낮음 | 백업 파일의 KDF 반복 횟수를 범위 검사 없이 사용 | MASVS-CODE-4, S-14 |
| L-6 | 낮음 | 디버그 로그에 패키지 이름·도메인·테스트 비밀번호 | S-7, MASVS-STORAGE-2 |
| I-1~I-4 | 참고 | 하드닝 제안, 죽은 코드 | 아래 |

스펙·표준에 맞는 부분은 마지막 "충족 확인" 절에 정리했다.

## 높음

### H-1. 자동완성이 앱이 보고한 웹 도메인·패키지 접두어를 그대로 믿음
- 근거
  - `ViewNodeExtractor.kt:21` 화면 트리의 아무 노드의 `webDomain`을 도메인으로 쓴다. `webDomain`은 앱이 `ViewStructure.setWebDomain()`으로 마음대로 넣을 수 있는 값이다. 브라우저인지 확인하지 않는다.
  - `ViewNodeExtractor.kt:32` 노드의 `idPackage`도 패키지 후보에 넣는다. 신뢰할 수 있는 값은 `activityComponent.packageName`(`KiyoAutofillService.kt:100`)뿐이다.
  - `AutofillRepository.kt:435-436` 도메인 또는 패키지 중 하나만 맞아도 후보가 된다.
  - `DomainMatcher.kt:318`, `:161` 저장된 `com.bank`가 `com.bank.anything`과도 맞는다(패키지 접두어 매칭). 패키지 이름 접두어는 누구도 소유하지 않는다.
  - 같은 로직이 인증 후 경로 `AutofillAuthActivity.kt:140-159`에도 있다.
- 영향: 기기에 설치된 아무 앱이 로그인 화면에 `webDomain = "mybank.com"`을 넣거나 `com.mybank.x` 패키지를 쓰면 KIYO가 그 은행 계정을 제안한다. 사용자가 제안을 누르면 아이디·비밀번호가 그 앱에 들어간다. 사용자 눈에는 "은행 계정" 제안으로 보여 의심하기 어렵다. 이는 AutoSpill(Black Hat EU 2023), AutoFail(USENIX Security 2026)에서 다룬 공격 유형이다.
- 표준: MASVS-PLATFORM-1(IPC·플랫폼 기능을 안전하게 사용). Android "Build autofill services" 가이드는 웹 도메인은 브라우저가 줄 때만 믿고, 앱은 Digital Asset Links 등으로 앱과 도메인의 연결을 확인하라고 한다.
- 제안(결정 필요)
  1. `webDomain`은 알려진 브라우저 패키지(`activityComponent`가 Chrome, Samsung Internet, Firefox 등)일 때만 쓴다.
  2. 앱 매칭은 `activityComponent.packageName` 정확히 일치만. 접두어·`idPackage` 매칭 삭제.
  3. (선택) 저장된 도메인으로 앱을 매칭하려면 Digital Asset Links 또는 사용자 확인을 거친다. 저장 시 앱 서명 인증서 해시를 함께 저장해 비교하는 방법도 있다.
- 스펙: security.md 5장 "Autofill"에 매칭 규칙이 없다. 결정 후 추가.

### H-2. 기기 밖 볼트 파일은 4자 PIN + PBKDF2 10만 회로만 보호
- 근거
  - `encryption.ts:51` 볼트 키 PBKDF2-SHA256 100,000회. 볼트 파일, 수동 내보내기 파일(`fileStorage.ts:34`) 모두 이 함수를 쓴다.
  - `pinStrength.ts:6` `MIN_PIN_LENGTH = 4`, 강도 경고만 있고 막지 않는다(security.md 2장).
  - security.md 1장 위협 표는 "기기 밖으로 나간 파일은 PIN이 있어야 풀림"을 대응으로 적고 있다.
- 영향: 오프라인 대입에는 시도 횟수 제한이 없다. 숫자 4자리(1만 개)는 일반 GPU에서 PBKDF2-SHA256 10만 회로도 수 초~수십 초면 다 시도된다. 6자리도 몇 시간 수준이다. 반복 횟수를 60만으로 올려도 6배 늦어질 뿐이라 짧은 PIN에는 의미가 작다. 진짜 변수는 비밀의 엔트로피다. 자동백업 파일은 별도 비밀번호가 더해져 이 문제가 덜하다(단 비밀번호 최소 길이 없음).
- 표준
  - OWASP Password Storage Cheat Sheet: PBKDF2-HMAC-SHA256은 600,000회 이상.
  - NIST SP 800-132: 반복 횟수는 성능이 허용하는 한 크게(최소 1,000).
  - NIST SP 800-63B-4: 단일 요소 비밀번호는 15자 이상. 짧은 PIN(활성화 비밀)은 기기의 시도 제한이 있을 때만 허용된다. 파일이 기기를 떠나면 그 전제가 없다.
- 이미 정한 것: 볼트 100k 고정은 파일 호환 때문(헌법 §5, 2026-12-03 결정). 그래서 이 항목은 "버그"가 아니라 마이그레이션 결정이다.
- 제안(결정 필요, 셋 중 하나 이상)
  1. 내보내기 파일만 자동백업과 같은 v2 형식(KDF 메타데이터, 600k)으로 바꾼다. 일상 잠금 해제 속도는 그대로.
  2. 내보내기 암호에는 PIN이 아니라 긴 비밀번호를 요구(예: 12자 이상)하거나 강도 낮음일 때 막는다.
  3. 볼트 파일 형식에 KDF 메타데이터를 넣고 다음 잠금 해제 때 600k(또는 Argon2id)로 다시 암호화한다.
- 스펙: security.md 1장 위협 대응 문구를 "PIN 강도에 좌우됨"으로 정확히 고치고 8장 알려진 문제와 연결.

## 중간

### M-1. 자동 잠금 기본값이 `none`
- 근거: `settingsStore.ts:31` `autoLockTimeout: "none"`. `useAutoLock.ts` 는 `none`이면 타이머를 켜지 않는다.
- 영향: 사용자가 설정을 바꾸지 않으면 볼트는 앱 프로세스가 죽을 때까지 열려 있다. 백그라운드에서도 마찬가지다(백그라운드 즉시 잠금 안 함은 2026-12-03 결정).
- 표준: MASVS-AUTH-2/3(세션 만료), NIST SP 800-63B-4 비활동 재인증(AAL2 기준 30분 이하 비활동 시 재인증).
- 제안: 기본값을 `10m` 또는 `30m`로. 기존 사용자는 저장된 값 유지.

### M-2. 앱 안 PIN 입력 횟수 제한 없음
- 근거: `Auth.tsx`, `verifyPin`(`encryption.ts:114-129`)에 실패 횟수·지연이 없다(`attempt|lockout|throttle` 검색 결과 없음).
- 영향: 잠금 해제된 휴대폰을 잠깐 손에 넣은 사람은 앱 화면에서 PIN을 계속 넣어볼 수 있다. 한 번에 약 0.1~0.3초라 4자리 숫자는 1시간 안에 다 시도된다(자동화 도구를 쓰면 더 빠름).
- 표준: NIST SP 800-63B-4 rate limiting(연속 실패 100회 이하로 제한), MASVS-AUTH-2.
- 제안: 연속 실패 시 지연을 늘린다(예: 5회 후 30초, 이후 두 배). 데이터 삭제 옵션은 별도 결정.

### M-3. 생체인증: 이벤트 기반 + 30분 유효창, 첫 인식 실패에 중단
- 근거
  - `BiometricAuthHelper.kt:87-128` CryptoObject 없이 프롬프트 성공 콜백에서 복호화한다([0002](../decisions/0002-biometric-no-cryptoobject.md)).
  - `BiometricAuthHelper.kt:201` 키 유효창 30분.
  - `BiometricAuthHelper.kt:118-121` `onAuthenticationFailed()`에서 `completeExceptionally`. 이 콜백은 "한 번 인식 실패"로 프롬프트는 계속 떠 있는 상태라, 첫 오인식에 잠금 해제가 실패로 끝난다.
- 영향(2026-12-04 재검토로 낮음으로 조정): 키는 Keystore(TEE) 안에 있고 `setUserAuthenticationRequired(true)`, `setUserAuthenticationParameters(1800, AUTH_BIOMETRIC_STRONG)`, `setInvalidatedByBiometricEnrollment(true)`다(StrongBox는 지정 안 함). Keystore는 최근 30분 안에 실제 강한 생체인증이 있었다는 인증 토큰이 없으면 복호화를 거부하므로, 콜백만 후킹해서는 키를 꺼낼 수 없다. 남는 위험은 유효창 재사용뿐이다. 이 인증 토큰은 앱 구분 없이 발급되므로 기기를 지문으로 잠금 해제한 뒤 30분 안이면 앱 프로세스 안의 코드(후킹, 루팅)가 프롬프트 없이 복호화할 수 있다. 이는 security.md 1장 범위 밖 공격자라, 0002의 "보안상 동등" 주장은 범위 안에서는 대체로 맞다. 실사용 문제는 아래 실패 콜백 버그다.
- 표준: MASTG 생체인증 테스트(MASWE-0044): 키를 생체인증에 묶으려면 `setUserAuthenticationParameters(0, …)` + `CryptoObject`를 써야 한다. MASVS-AUTH-2.
- 제안: (a) 0002의 "동등" 문구를 고치고 남는 위험을 적는다(문서). (b) `onAuthenticationFailed`에서 중단하지 않게 고친다(버그). (c) 유효창 0 + CryptoObject 재시도는 기기 실측 후 별도 판단.

### M-4. 액티비티·프로세스 종료 시 클립보드 삭제가 취소됨
- 근거: `KiyoClipboardPlugin.kt:72` 메인 스레드 `Handler.postDelayed`로 30초 뒤 삭제. `:104-106` `handleOnDestroy`에서 예약을 취소만 하고 지우지 않는다.
- 영향: 비밀번호를 복사하고 뒤로가기로 앱을 닫거나(액티비티 종료) 시스템이 프로세스를 정리하면 비밀번호가 클립보드에 남는다. Android 13+는 약 1시간 뒤 시스템이 지우지만 12 이하는 계속 남는다. 스펙(clipboard.md, 0004 5절)은 "30초 뒤 자동 삭제"라고 약속한다.
- 표준: MASVS-PLATFORM-3, Android "Copy and paste" 보안 가이드(민감 데이터는 표시 + 빠른 삭제).
- 제안: `handleOnDestroy`에서 아직 우리 클립이면 즉시 지운다. 프로세스 종료까지 막으려면 `AlarmManager`/WorkManager로 예약한다.

## 낮음

### L-1. 잠금 후에도 복호화된 볼트가 JS 메모리에 남음
- 근거: `vaultPersistence.ts:179-187` `lockVault`는 키·캐시·클립보드만 비운다. security.md 5장, vault-session.md에 의도로 적혀 있다.
- 표준: MASVS-STORAGE-2(메모리의 민감 데이터 최소화). JS 문자열은 지울 수 없어 완전한 대응은 어렵지만 store 비우기는 가능하다.
- 제안: 잠글 때 store도 비우고 해제 시 다시 복호화(PIN이나 생체인증으로 키를 다시 얻으면 그 키로 파일을 복호화). 위험은 루팅/메모리 덤프 전제라 우선순위 낮음.

### L-2. 쓰지 않는 FileProvider
- 근거: `AndroidManifest.xml:47-55`, `file_paths.xml:3` `external-path path="."`(외부 저장소 전체), `cache-path "."`. 코드에서 `FileProvider`를 쓰는 곳이 없다(파일 저장은 SAF).
- 표준: MASVS-PLATFORM-1(노출 표면 최소화). `exported=false`라 직접 위험은 낮다.
- 제안: provider와 `file_paths.xml` 삭제.

### L-3. export된 `MainActivity`가 외부 extra로 인증 화면을 띄움
- 근거: `MainActivity.java:56` 인텐트 extra `reason=autofill_auth_required`면 `AutofillAuthActivity.startAuthForSync`. `MainActivity`는 런처라 `exported=true`.
- 영향: 다른 앱이 KIYO를 열면서 기기 인증 프롬프트를 띄우게 할 수 있다(사용자 혼동·피싱 유도 소지). 데이터 유출은 없다.
- 제안: 내부에서만 쓰는 신호이므로 명시적 내부 액션 + `PendingIntent`로 바꾸거나 호출자 검사.

### L-4. 테스트용 브리지 메서드가 릴리스에 남음, CSP 없음
- 근거: `KiyoAutofillPlugin.kt:459` `syncAccountsForTest`, `:246` `getAccounts`(비밀번호 반환), `updateAccount` 등. `index.html`에 Content-Security-Policy 없음.
- 영향: WebView에서 스크립트가 실행될 수 있다면(XSS) 이 메서드로 Autofill DB를 읽고 바꿀 수 있다. 현재 `innerHTML`/`dangerouslySetInnerHTML`/`eval` 사용이 없어 XSS 경로는 확인되지 않았다.
- 표준: MASVS-CODE-4, MASVS-PLATFORM-2(WebView).
- 제안: 테스트 메서드는 `BuildConfig.DEBUG`에서만 동작. `index.html`에 `default-src 'self'` 수준 CSP 추가.

### L-5. 백업 파일의 KDF 반복 횟수를 범위 검사 없이 사용
- 근거: `backupEncryption.ts:33` 숫자인지만 확인, `:109` 그대로 `deriveBits`에 넘긴다.
- 영향: 반복 횟수를 매우 크게 적은 파일을 가져오면 앱이 멈춘다(DoS). 너무 작은 값도 받는다.
- 제안: 허용 범위(예: 100,000~10,000,000)를 두고 벗어나면 손상 파일로 처리. S-14(미구현)와 함께.

### L-6. 디버그 로그에 패키지 이름·도메인·테스트 비밀번호
- 근거: `KiyoAutofillService.kt:107`, `:143` 패키지·도메인, `KiyoAutofillPlugin.kt:496` 테스트 계정 JSON(비밀번호 포함), `AutofillAuthActivity.kt:152`.
- 완화: 릴리스는 R8 `-assumenosideeffects`(`proguard-rules.pro`)로 `Log.d/v/i`를 없애고, Capacitor는 릴리스에서 JS 콘솔을 logcat으로 보내지 않는다. 릴리스 위험은 낮다.
- 스펙 차이: S-7은 빌드 종류를 구분하지 않고 "남기지 않는다"고 적었다. 코드를 고치거나 S-7에 "릴리스 빌드" 범위를 적는다.

## 참고

- I-1. 비인증 Keystore 키(`kiyo_index_master_key`, `kiyo_backup_secret_key`)에 `setUnlockedDeviceRequired(true)`(API 28+)를 주면 기기가 잠긴 동안 키 사용이 막힌다. 자동백업이 잠금 상태에서 돌 수 있는지 확인 후 적용.
- I-2. `securekey/SecureKeyManager.kt`는 아무 데서도 쓰지 않는다(`BiometricAuthHelper`와 중복). 삭제 후보.
- I-3. 자동백업 키와 자동백업 비밀번호를 같은 비인증 키로 감싼다. 설계대로이며 S-9, 1장 범위 밖 문구와 일치한다. 감싼 값에 이름(볼트)을 AAD로 묶지 않아 값 바꿔치기가 가능하지만 앱 권한 공격자 전제다.
- I-4. `sessionStore.ts`가 운영 빌드에도 zustand `devtools`를 쓴다. 확장 프로그램이 없는 WebView에서는 아무 일도 하지 않는다.

## 충족 확인

| 항목 | 결과 | 근거 |
| --- | --- | --- |
| AES-GCM 논스 (SP 800-38D 8.2.2) | 충족. 매 암호화마다 96비트 난수 IV, 128비트 태그. 볼트 하나에 2^32회 암호화에 한참 못 미침 | `encryption.ts:76`, `backupEncryption.ts:81`, `KeystoreManager.encrypt`(Keystore가 IV 생성) |
| salt (SP 800-132) | 충족. 16바이트 CSPRNG, 볼트·백업별 | `encryption.ts:37` |
| 보안 난수 (S-15) | 충족(PR 87 병합 시). 키·salt·IV는 `getRandomValues`/Keystore, 생성기는 PR 87에서 거부 샘플링으로 변경 | PR 87 |
| PIN 미저장 (S-1, 헌법 §5) | 충족. `partialize`에 키 없음, `verifyPin`은 복호화 시도 | `sessionStore.ts:114-119` |
| 키 저장 (S-8, 3장, 3.1) | 충족. 용도별 별칭, AES-GCM-256 감싸기, 세대 번호 규칙, 옛 키는 포인터 저장 후 삭제 | `DatabaseKeyManager.kt:115-144` |
| 생체 재등록 시 무효화 | 충족 | `BiometricAuthHelper.kt:204` |
| FLAG_SECURE | 충족. 디버그 계측 테스트에서만 끔 | `MainActivity.java:30-35` |
| 백업 차단 | 충족. `allowBackup=false`, 데이터 추출 규칙 전체 제외 | Manifest, `data_extraction_rules.xml` |
| 네트워크 (S-10) | 충족. INTERNET 권한·네트워크 라이브러리·`fetch` 없음 | grep |
| 클립보드 민감 표시 | 충족(삭제 타이밍은 M-4) | `KiyoClipboardPlugin.kt:50-57` |
| WebView | 대체로 충족. Capacitor 기본값(https 스킴, 릴리스 디버깅 꺼짐), 원격 URL·평문 통신 없음. CSP 없음(L-4) | `capacitor.config.ts` |
| export 컴포넌트 | 런처, 자동완성 설정(시스템 호출용), 자동완성 서비스(`BIND_AUTOFILL_SERVICE` 보호)만 export. `AutofillAuthActivity`·FileProvider는 비공개 | Manifest |
| 릴리스 빌드 | 충족. `minifyEnabled`, `shrinkResources`, 디버그 로그 제거 | `build.gradle:62-65` |
| 오라클 방지 (S-5) | 코드 리뷰 범위에서 충족 | `verifyPin`은 실패를 `false` 하나로 |

## 스펙과 코드 차이(작은 것)

- S-15는 PR 87이 병합돼야 `dev` security.md에 생긴다.
- S-7은 L-6 참고.
- 0002의 "보안상 동등하다"는 M-3 참고.

## 참고 자료

- OWASP MASVS v2, MASTG: https://mas.owasp.org/
- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- NIST SP 800-63B-4: https://pages.nist.gov/800-63-4/sp800-63b.html
- Android, Build autofill services: https://developer.android.com/identity/autofill/autofill-services
- AutoSpill (Black Hat EU 2023): https://i.blackhat.com/EU-23/Presentations/EU-23-Gangwal-AutoSpill-Zero-Effort-Credential-Stealing.pdf
- AutoFail (USENIX Security 2026): https://www.usenix.org/conference/usenixsecurity26/presentation/lamarca

## 처리 결과

- H-1 (2026-12-04 결정: 브라우저만 도메인 신뢰): 요청 앱은 `activityComponent` 패키지 하나로만 정하고(`AutofillCaller`), 웹 도메인은 알려진 브라우저일 때만 쓴다. 패키지는 정확히 같을 때만 맞는다(접두어 매칭·`idPackage` 사용 삭제). 자동 저장도 같은 규칙. 서명 확인은 하지 않기로 함. autofill.md AFR-4, security.md 5장 갱신.
- H-2 (2026-12-04 결정: 새 형식 + 내보내기 암호 강화): 암호화 내보내기는 12~20자 내보내기 비밀번호 + PBKDF2 600k v3 형식. 가져오면 그 비밀번호가 볼트 PIN이 되고 PIN 변경으로 줄일 수 있다고 안내. 파일의 KDF 반복 횟수는 100,000~10,000,000만 허용(L-5도 해결). 헌법 1.4.0에 내보내기 경로 추가. 명세 [001-export-password](../specs/001-export-password/spec.md).

- M-1 (2026-12-04 결정: 기본 30분): 저장된 설정이 없으면 자동 잠금 30분. 이미 저장된 값은 그대로 둔다. settings.md, vault-session.md, security.md 5장.
- M-2 (2026-12-04 결정: 실패 시 대기 시간 증가): 잠금 해제 화면에서 PIN 5번 연속 실패 후 30초, 이후 두 배씩 최대 15분. 앱을 다시 켜도 이어지고 PIN·생체인증으로 열면 초기화. 데이터는 지우지 않는다. 시계를 되돌려도 최대 대기를 넘지 않는다. 생체인증 자체의 제한은 BiometricPrompt에 맡긴다(S-13). security.md S-16.
- M-3 (2026-12-04 조정: 낮음): Keystore가 실제 강한 생체 인증 토큰을 확인하므로 인증 없이 키를 쓸 수는 없다. 30분 유효창 재사용만 남는 위험으로 받아들인다. 첫 인식 실패(`onAuthenticationFailed`)에 중단하던 버그를 고쳐 다시 시도할 수 있게 했고, ADR 0002의 "보안상 동등" 문구를 고쳤다.
- M-4 (2026-12-04 결정: 그대로 두고 기록): 30초 전에 앱이 종료되면 지우기가 취소된다는 점을 clipboard.md 2장, security.md 1장에 적었다. Android 13 이상은 시스템이 약 1시간 뒤 비운다.
- L-1 (2026-12-04 결정: 잠글 때 비움): 잠그면 계정·템플릿·메타데이터 store를 비우고, 다시 열 때 파일을 복호화해 채운다. 잠긴 동안 저장이 호출돼도 암호화된 볼트를 평문으로 덮어쓰지 않도록 막았다.
- L-2 (2026-12-04 결정: 삭제): FileProvider와 `file_paths.xml` 삭제. 이를 쓰는 곳은 Capacitor의 카메라 촬영 입력뿐이고 KIYO의 파일 입력은 `.json`만 받는다.
- L-3 (2026-12-04 결정: 내부 경로로): `MainActivity`는 extra를 읽지 않는다. 자동완성 인증은 앱 안에서 내보내지 않은 `AutofillAuthActivity`를 직접 띄운다. 쓰지 않던 `openKiyoApp`, `startAuthForSync` 삭제. S-17.
- L-4 (2026-12-04 결정: 디버그 전용 + CSP): `getAccounts`, `updateAccount`, `deleteAccount`, `toggleFavorite`, `syncAccountsForTest`는 릴리스 빌드에서 거절한다. 빌드 결과물에 CSP(`script-src 'self'`, `connect-src 'self'`, `object-src 'none'` 등)를 넣고, 인라인 스크립트는 `public/boot/`로 옮겼다. S-17.
- L-5: H-2에서 해결(KDF 횟수 100,000~10,000,000만 허용). S-14에 구현됨으로 적었다.
- L-6 (2026-12-04 결정: 비밀번호 로그 제거 + S-7 범위): 테스트 계정 JSON(비밀번호 포함)과 테스트 로그인 화면의 비밀번호 로그를 지웠다. S-7은 릴리스 빌드 기준으로 고치고, PIN·키·계정 비밀번호는 디버그에서도 남기지 않는다고 적었다. 릴리스는 R8이 `Log.v/d/i`를 지운다.
