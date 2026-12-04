# KIYO dev 브랜치 출시 준비 점검

2026-12-03

## 요약

출시를 직접 막는 항목은 5개예요. 릴리스 서명, 잘못된 Manifest 클래스 경로, 백업 설정, 클립보드 정리, 스토어 필수 문서가 여기에 해당해요. 웹 쪽 기본 품질은 좋은 편이에요. dev 브랜치(커밋 `e1f24c9`)에서 typecheck, lint, Vitest 단위 테스트 442개, 웹 빌드가 모두 통과했어요.

이번 점검은 코드를 읽기만 했어요. Android Gradle 빌드와 에뮬레이터 e2e 테스트는 실행하지 않았어요.

## 출시 전 필수 (P0)

이 다섯 가지가 해결되지 않으면 스토어 제출이 막히거나 심사에서 반려될 수 있어요.

| # | 문제 | 위치 | 권장 조치 |
| --- | --- | --- | --- |
| 1 | 릴리스 서명 설정이 없고 `minifyEnabled false`예요. versionName은 `0.1.0-dev.1`이고, `android:build` 스크립트는 debug APK만 만들어요. | `android/app/build.gradle`, `package.json` | 업로드 키스토어로 release `signingConfig`를 추가하고(비밀값은 `keystore.properties`나 환경변수로), R8을 켜세요(`minifyEnabled true`, `shrinkResources true`). `bundleRelease`로 AAB를 만드는 스크립트를 추가하고 versionName/versionCode 규칙을 정하세요. |
| 2 | Manifest가 존재하지 않는 클래스를 가리켜요. `.autofill.AutofillSettingsActivity`와 `.autofill.KiyoBiometricActivity`는 실제로 `autofill.settings`와 `autofill.biometric` 패키지에 있어요. `autofill_service.xml`의 settingsActivity도 같은 잘못된 경로라서, 시스템 자동완성 설정의 톱니바퀴를 누르면 크래시가 날 수 있어요. | `AndroidManifest.xml`, `res/xml/autofill_service.xml`, `autofill/settings/AutofillSettingsActivity.kt` | 경로를 실제 패키지로 고치세요. 빈 `AutofillSettingsActivity`는 메인 앱 설정 화면으로 이동시키거나 등록을 빼세요. 쓰이지 않는 `KiyoBiometricActivity` 등록도 정리하세요. |
| 3 | `android:allowBackup="true"`인데 백업 규칙이 없어요. 자동완성 DB(SQLCipher)와 볼트 파일이 클라우드 백업이나 기기 이전으로 복사돼요. Keystore 키는 함께 옮겨지지 않아서, 복원 후 DB를 열지 못하는 상태가 될 수도 있어요. | `AndroidManifest.xml` | `allowBackup="false"`로 바꾸거나 `dataExtractionRules`와 `fullBackupContent`로 DB, SharedPreferences, 볼트 파일을 제외하세요. 백업은 앱의 자체 백업 기능을 쓰도록 안내하세요. |
| 4 | 클립보드가 실제로 지워지지 않아요. 30초 카운트다운은 UI 표시일 뿐이에요. Android 13 이상에서 쓰는 민감 데이터 플래그도 없어서 붙여넣기 미리보기에 비밀번호가 보여요. | `src/hooks/useClipboard.ts` | 타이머가 끝나면 클립보드를 비우세요(같은 값일 때만). 네이티브 플러그인에서 `ClipDescription.EXTRA_IS_SENSITIVE`를 설정해 복사하세요. |
| 5 | 스토어 필수 항목이 빠져 있어요. 개인정보처리방침이 없고, README가 링크하는 `LICENSE` 파일도 없어요. 앱 이름은 소문자 `kiyo`예요. | 저장소 루트, `res/values/strings.xml`, `capacitor.config.ts` | 개인정보처리방침 URL을 만드세요(오프라인 앱이어도 Play에서 필요해요). 데이터 보안 섹션 답변도 준비하세요. `LICENSE`를 추가하고 표시 이름을 정하세요. |

## 보안 및 품질 (P1)

비밀번호 관리 앱이라 심사나 사용자 리뷰에서 바로 문제가 될 수 있는 항목이에요.

| # | 문제 | 위치 | 권장 조치 |
| --- | --- | --- | --- |
| 6 | `FLAG_SECURE`가 없어서 최근 앱 썸네일과 스크린샷에 비밀번호가 그대로 보여요. | `MainActivity` | 창에 `FLAG_SECURE`를 설정하세요. 원하면 설정에서 끌 수 있게 하세요. |
| 7 | 로그에 계정 정보가 남아요. `Log` 호출 116곳 가운데 `BuildConfig.DEBUG`로 막힌 곳은 1곳뿐이고, username을 그대로 출력하는 곳도 있어요. | `AutofillRepository.kt`(151, 318, 326, 341행), `DatasetFactory.kt`(46행) | 계정 값은 로그에서 빼세요. 릴리스 빌드에서는 R8 `-assumenosideeffects`로 `Log.d/v/i`를 제거하세요. |
| 8 | 테스트용 코드가 프로덕션에 들어가요. `/autofill-test` 라우트가 열려 있고, `@redux-devtools/core`가 dependencies에 있어요. | `src/App.tsx` 39행, `package.json` | 라우트는 `import.meta.env.DEV`일 때만 등록하세요. devtools는 devDependencies로 옮기세요. `autofill-test-host` 모듈이 릴리스 산출물에 섞이지 않는지 확인하세요. |
| 9 | PIN 기반 암호화가 약해요. 볼트와 백업 파일이 4자리 이상 PIN과 PBKDF2 10만 회로만 보호돼요. 백업 파일이 유출되면 숫자 PIN은 오프라인 대입 공격으로 빠르게 풀려요. | `src/crypto/encryption.ts`, `src/crypto/pinStrength.ts` | 반복 횟수를 올리세요(OWASP 권장 PBKDF2-SHA256 60만 회 이상, 파일 헤더에 횟수 기록). 백업 파일에는 더 긴 비밀번호를 요구하는 방안을 검토하세요. |
| 10 | `androidx.biometric`을 alpha 버전(`1.2.0-alpha04`)으로 써요. | `android/app/build.gradle` | 안정 버전으로 올리고 생체인증 e2e를 다시 돌리세요. |
| 11 | 앱이 백그라운드로 가도 바로 잠기지 않아요. 시간 기반 잠금만 있어요. | `src/hooks/useAutoLock.ts` | Capacitor `appStateChange` 이벤트로 백그라운드 전환 시 즉시 잠그는 옵션을 추가하세요. |
| 12 | React ErrorBoundary가 없어서 렌더링 오류가 나면 흰 화면이 떠요. | `src/App.tsx`, `src/main.tsx` | 최상위 ErrorBoundary를 두고 기존 `ErrorScreen`을 재사용하세요. |

## CI, 테스트, 문서 (P2)

| # | 문제 | 위치 | 권장 조치 |
| --- | --- | --- | --- |
| 13 | CI가 dev에서 돌지 않아요. 대상 브랜치는 `main/develop/v2`인데, 실제 브랜치는 `dev`와 `master`예요. Android 빌드와 Robolectric 단위 테스트도 CI에 없어요. | `.github/workflows/ci.yml` | 트리거를 `dev`와 `master`로 바꾸세요. `./gradlew testDebugUnitTest assembleRelease` 잡도 추가하세요. |
| 14 | Android e2e와 빌드 스크립트가 PowerShell과 `gradlew.bat` 전용이라 Windows에서만 돌아가요. | `package.json`, `android/run-*-e2e.ps1` | 크로스 플랫폼 스크립트(Node나 bash)를 추가하거나 `./gradlew`를 직접 호출하세요. |
| 15 | README의 `STRATEGY.md` 링크가 깨져 있어요(실제 위치는 `docs/`). Features 문단에는 두 문장이 섞인 줄이 있어요. | `README.md` | 링크와 문장을 고치세요. |
| 16 | JS 번들 하나가 525KB예요. `.eslintignore`는 deprecated 경고가 나요. | `vite.config.ts`, `.eslintignore` | 라우트 단위로 코드를 분할하세요. ignore 목록은 `eslint.config.js`의 `ignores`로 옮기세요. |

화면 테스트는 컴포넌트 위주로 잘 갖춰져 있어요. 다만 Settings, Home, 계정 목록, 계정 편집 페이지 단위 테스트는 없어요. 릴리스 빌드에서는 수동 확인 항목도 필요해요(R8 적용 후 Capacitor 플러그인 동작, 자동완성 서비스 등록).

## 권장 작업 순서

작은 수정부터 처리하고, 릴리스 빌드를 만든 다음 실기기에서 검증하는 순서를 추천해요.

- [ ] 2번 Manifest 경로, 3번 백업 설정, 13번 CI 트리거 수정 (각각 몇 줄짜리 수정)
- [ ] 4번 클립보드 정리, 6번 FLAG_SECURE, 7번 로그 정리, 8번 테스트 라우트 제거
- [ ] 1번 릴리스 서명과 R8 설정, AAB 빌드, 실기기에서 자동완성과 생체인증 검증
- [ ] 5번 개인정보처리방침, LICENSE, 앱 이름, 스토어 등록 정보 준비
- [ ] 9번부터 12번은 출시 직후 업데이트로 처리해도 돼요. 단, 9번(암호화 강도)은 파일 형식이 바뀌므로 첫 출시 전에 정하는 게 좋아요.



## 결정 기록

| # | 결정 | 반영 |
| --- | --- | --- |
| 1 | 서명 정보는 `keystore.properties`(로컬)와 환경변수(CI) 둘 다 지원. R8 켜기, AAB 빌드 스크립트 추가. | [PR #63](https://github.com/chansoo1280/KIYO/pull/63) 머지됨 |
| 2 | 자동완성 설정 톱니바퀴는 앱 설정 탭으로 연결(`kiyo://settings`). 쓰이지 않던 `KiyoBiometricActivity` 삭제. | [PR #64](https://github.com/chansoo1280/KIYO/pull/64) |
| 3 | Android 자동 백업과 기기 간 이전을 완전히 끔. 기기 이전은 앱의 백업 파일로 함. | [PR #64](https://github.com/chansoo1280/KIYO/pull/64) |
| 4 | Android [안전한 클립보드 처리](https://developer.android.com/privacy-and-security/risks/secure-clipboard-handling) 권장사항을 따름. 민감 데이터 표시, 30초 뒤 KIYO 값 삭제, 잠금 시 즉시 삭제. (처음엔 "자동 삭제 안 함"이었으나 공식 문서 확인 후 변경) | [PR #64](https://github.com/chansoo1280/KIYO/pull/64) |
| 5 | 개인정보처리방침은 `site/`에 두고 GitHub Pages로 공개. MIT LICENSE 추가. 앱 표시 이름 `KIYO`. | [PR #64](https://github.com/chansoo1280/KIYO/pull/64) |
| 6 | 화면 캡처 차단(FLAG_SECURE) 항상 켬. 디버그 빌드의 e2e 테스트 중에만 예외. | [PR #64](https://github.com/chansoo1280/KIYO/pull/64) |
| 7 | 로그에서 계정 정보 제거, 릴리스에서 디버그 로그 제거. | [PR #64](https://github.com/chansoo1280/KIYO/pull/64) |
| 8 | `/autofill-test`는 개발 빌드에서만, 안 쓰는 devtools 의존성 삭제. | [PR #64](https://github.com/chansoo1280/KIYO/pull/64) |
| 9 | 자동백업 파일은 PIN + 자동백업 비밀번호로 암호화(PBKDF2 60만 회). 매일 잠금 해제는 10만 회 유지. 비밀번호는 길이 강제 없이 강도 경고만. 키와 비밀번호는 Keystore로 감싸 보관하고, 설정에서 PIN/생체인증 확인 후 볼 수 있음. PIN 최소 길이는 4자리 유지. | [PR #64](https://github.com/chansoo1280/KIYO/pull/64) |
| 10 | 생체인증 라이브러리를 안정 버전 1.1.0으로. | [PR #64](https://github.com/chansoo1280/KIYO/pull/64) |
| 11 | 백그라운드 즉시 잠금은 추가하지 않음. 시간 기반 자동 잠금만 유지. | 구현 안 함 |
| 12~16 | 오류 화면, CI(dev/master + Android), 크로스 플랫폼 e2e 스크립트, README, 코드 분할. | [PR #64](https://github.com/chansoo1280/KIYO/pull/64) |
