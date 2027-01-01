# iOS 개발 검증 스펙 (021)

- 상태: 사용자 승인 범위의 실제 iOS Simulator full CI 통과, dev 병합 완료(2027-01-01). 실기기 및 iOS OS 패스키 미지원. 최종 증거는 아래에 기록한다.
- 사용자 결정: App Store 출시·실기기 서명은 보류하고 iOS 개발/Simulator E2E를 진행한다. 2027-01-01 사용자는 iOS 시스템 패스키를 보류하고 실제 비밀번호 자동완성까지 마무리하기로 결정했다.
- 원칙: `docs/reviews/2026-12-31-ios-support-feasibility.md` 조사, 기존 Android 보안 정책 유지. 별도 iOS 작업 브랜치에서만 변경.

## 범위와 수용 기준

| 기능 | 개발 구현 | 검증과 지원 경계 |
|---|---|---|
| 기본 앱 | 동일 React/Vite/Capacitor8.7.1, iOS17+, 로컬 자산 | Xcode simulator 사용자 화면 테스트: 새 암호화 볼트 생성 → 계정 등록 → 종료/재실행 → PIN 해제 |
| 저장 | native `KiyoVaultStore`가 iOS에서 유일 원본. 기기 내 AES-GCM wrapper + 기존 PIN envelope | 원본 암호화 형식 및 데이터 이식성 유지. revision 일치 조건/원자 저장/실패 시 IndexedDB fallback 금지. Xcode XCTest + TS 브리지 mock |
| 생체인증 | `KiyoSecureKey`, Keychain access control biometryCurrentSet + WhenPasscodeSetThisDeviceOnly | 시뮬레이터 native UI/키 접근 별도 검증. 실제 Face ID 보안/기기 암호 삭제는 실기기 필요 |
| 파일 | UIDocumentPicker, 사용자 선택 import/export; security scoped bookmark 자동백업, 3세대 회전 | 파일 저장 및 기존 암호화 백업 복원 호환. 권한 회수·폴더 이동·강제 종료는 후속 Simulator 및 실기기 테스트 |
| clipboard | UIPasteboard localOnly, expirationDate, 복사값 변경 시 타 앱 값 삭제 금지 | 실제 Safari paste 양성 대조, 30초 만료 및 다른 앱 값 보존 Simulator E2E. 실기기 미검증. |
| 외부 통신 | 기존 CSP를 iOS에서 더 강화(connect-src none), WKWebView 콘텐츠 규칙; native 네트워크 요청 없음 | Android INTERNET 권한 차단과 동일하지 않음. 외부 통신/스크린샷 차단 보장 문구 금지 |
| 자동완성 provider | 별도 Swift extension, 정확 도메인·PIN·revision·암호화 볼트. 기본 private/device 빌드는 비활성. | 별도 simulator-only App Group/Keychain 및 실제 OS 활성/해제, Safari password AutoFill E2E. 실제 기기 지원·서명·native 비밀번호 저장 요청 미검증. |
| 패스키 | 기존 encrypted PKCS#8 데이터 import/export 유지, Swift 서명 코어·상호운용·RP 불일치 거절 검증 | **iOS OS 패스키 보류/미지원**. 기본 app/extension ProvidesPasskeys=false 및 runtime fail closed. 명시적 manual diagnostic만 실험 경로(실제 OS NotAllowedError 증거 기록). Android 경로 변경 없음. |

## 저장 설계

- iOS에서 WebView의 IndexedDB 대신 `src/database/iosFileTable.ts`가 Swift 포트에 위임한다. Android/web IndexedDB 기존 동작 유지.
- `VaultStore`: 선택된 container에서 하나의 records file을 AES-GCM으로 감싼다. 기기 한정 Keychain 키가 없는데 기존 파일이 있으면 오류로 처리(덮어쓰기 금지). 저장은 프로세스 간 파일 lock, record revision compare-and-swap, atomic write, 파일 보호 및 백업 제외. PIN 있는 볼트의 기존 v1 및 backup/export v2 envelope는 그대로 유지된다.
- UI가 볼트 최초 접근 시 성공적으로 읽어온 revision을 저장한다. 조회만 하거나 저장을 재시도할 때 최신 revision을 몰래 채택하지 않는다. 오래된 상태에서 변경 시도는 실패한다. 잠금 해제 후 안전하게 재조회한다.
- 현재 기본 앱은 private 저장소만 사용한다. 향후 App Group의 공유 저장소 모드는 explicit config가 true일 경우에만 열고, 그룹 entitlement/keychain access group이 없으면 실패한다. 암호화 볼트만 허용하고 기존 private 데이터를 새 그룹으로 조용히 옮기지 않는다. Provider 선택/활성 볼트 metadata 및 정책은 별도 검증 필요. 비밀번호 제공 확장은 현재 host에 내장되지 않는다.
- PINless 볼트는 private store에만 저장되며 device-bound wrapper로 보호, 휴대용 PINless export 의미는 기존처럼 평문이다. passkey privateKey는 평문 볼트·로그·OS identity store·캐시·Keychain에 복제하지 않는다.
- 생체인증에 저장하는 것은 기존 UI에서 승인한 볼트 대칭키뿐이며 passkey 원본 키가 아니다. 사용자 인증 요구, 신규 생체 등록/암호 제거 시 무효화, PIN 복원은 기기 검증 전 인증 완료로 주장하지 않는다.
- 기기 OS의 스크린샷 차단과 complete no-backup 보장은 Android와 다르다. scene 비활성 시 앱 전환기 보호 적용. 일반 스크린샷 제한·파일 보호·백업 제외 및 네트워크 정책은 실제 테스트 후 문서 확정.

## macOS 개발/테스트

```sh
npm ci
npm run ios:build
gem install --user-install xcodeproj -v 1.27.0 --no-document
ruby scripts/ios/configure-test-targets.rb
xcodebuild -project ios/App/App.xcodeproj -target CredentialProvider -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO build
xcodebuild -project ios/App/App.xcodeproj -scheme KiyoSimulator -destination 'platform=iOS Simulator,name=iPhone 17' CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="-" test
```

실제 simulator 이름은 Xcode `xcrun simctl list devices available`에 따라 선택한다. Xcode 26.2, macOS15 이상 및 Capacitor 요구 조건은 실제 호환표 확인. GitHub Actions `.github/workflows/ios-simulator.yml`은 공개 저장소 표준 macos-15 runner에서만 실행, private이면 건너뛰어 비용 발생을 피한다. 빌드 후 만들어지는 테스트 targets와 scheme은 재현 가능한 script로 구성한다. 소스 및 생성된 프로젝트는 별도 워크트리.

- Windows: TS 단위/통합, lint, web E2E, 웹 빌드 및 cap sync 가능한 부분 검사.
- macOS: provider unsigned compile, VaultCoreTests(native 파일 암·복호화, CAS, exact site, 평문 공유 거절), KiyoUITests(실 앱 WKWebView 사용자 동선). 테스트는 숨은 test-id나 URL 직접 이동을 사용하지 않는다.
- CI가 실제 실행되지 않았다면 E2E 통과라고 명시하지 않는다. 실제 Safari/앱의 OS credential system invocation, iOS passkey 등록/로그인, FaceID 설정/재등록, 외부 파일 provider storage, 복원/교차기기, iOS17 레거시 런타임 등은 별도 gate이다.
- 비용: 공개 repo 표준 runner/Xcode 개발 무료. 실제 AutoFill entitlement 기기 검증을 위한 Apple Developer Program 연 $99는 별도 사용자 결정, App Store 공개하지 않는다.

## 완료 후속 항목

1. 실제 CI compile 및 UI test 성공 증거, 실패 수정(필수).
2. PIN/백업 파일 interoperability, native 생체/UI, 자동백업 파일 복원 E2E.
3. 앱·확장 공유 모드에서 사용자 명시한 활성 볼트 선택, keychain/app group 실제 signed 검증, extension과 app 동시 쓰기·정책 정확성, 기기 PIN/생체 인증 및 세션 정책.
4. iOS native passkey create/assertion, 기존 vault PKCS#8 복원·metadata 배출 금지, 실제 Safari/앱 RP mismatch 테스트.
5. 사용자 승인 전 실제 iPhone 설치, 유료 가입, App Store/TestFlight 배포 하지 않음.

## Android E2E 대비 iOS 검증 범위 (2026-12-31)

Android 기준은 `android/app/src/androidTest`의 17개 클래스, `@Test` 62건이다. 동일 화면·보안 결과를 기준으로 대응하며 Android OS 전용 기능을 억지로 동일하다고 표시하지 않는다. 아래는 **작성된 테스트 범위**이며 실행 성공과 다르다. 기존 Web 156 E2E/1,227 Vitest는 iOS native 검증의 대용이 아니다.

| Android E2E 클래스 (건수) | iOS 대응 검증 | 경계 |
|---|---|---|
| AutofillE2ETest (4), AutoSyncE2ETest (3), UsernameFieldAutofillE2ETest (7) | 확장 컴파일, 실제 암호화 볼트 조회 코어 exact RP/domain 및 disabled account 제외, revision 비교, PIN 실패 제한; 사용자 앱의 CRUD/삭제 재실행 검증 | 실제 iOS OS provider를 공유/활성화하고 Safari/앱의 필드 입력으로 시험하는 작업 미완(18+ 장치별 동작 상이). 확장 mock/코어 성공은 시스템 E2E 성공 아님 |
| ChromeAutofillGuideE2ETest (3), KeyboardSuggestionE2ETest (8) | iOS 앱의 지원 상태 안내; 사용자 계정 목록/키보드 동선 | Gboard·Android Chrome autofill 설정·인라인 서비스 플래그는 N/A. iOS 시스템 Password AutoFill/키보드 suggestion 진입은 provider 활성화 후 별도 |
| SaveRequestE2ETest (6) | 자동저장 기본 볼트 사용자 CRUD | iOS system save provider는 API 26.2+에 맞춘 별도 구현/검증 필요, 현재 OFF |
| AutosaveE2ETest (1), AutoBackupPinHintE2ETest (1), BackupRestoreE2ETest (7) | 기존 v1/portable 형식, XCTest의 실제 파일 3세대 회전·변경 전 유효성 검증 및 평문/경로 차단, 실제 UIDocumentPicker export/import 취소와 원래 볼트 복귀 | Files 성공 저장→다시 선택→내보내기 비밀번호/PIN 복원, 이름 변경·자동백업 비밀번호 변경·권한 회수·앱 재실행이 포함되는 실제 Files/북마크 E2E는 추가 검증 필요 |
| BiometricUnlockE2ETest (5) | 실제 Simulator Keychain CRUD, app PIN 변경, 오입력·재실행·잠금/해제. LocalAuthentication 제품 코드 | Keychain 일반 CRUD는 생체 프롬프트 성공 근거가 아님. Simulator Face ID 등록/일치/불일치/취소 및 생체 변경은 Xcode Simulator의 지원되는 모의 UI로 운영 테스트, Secure Enclave/생체 신규 등록/기기 암호 제거는 실기기 필요. API mock을 실제 Face ID로 표기하지 않음 |
| ClipboardE2ETest (3) | 제품 native copy 버튼 실제 호출과 결과 안내, localOnly 및 30초 expiration 구현 | 시스템 pasteboard 만료·다른 앱 복사값 유지·백그라운드 실제 결과는 별도 교차 앱 검증 필요 |
| ErrorLogReportE2ETest (3) | 기존 공통 errorLog 테스트, 앱 native 공유 sheet | iOS 공유 앱/메일 주소·사용자 취소 실제 검증 필요. 자동 전송 없음 |
| KeyboardBottomBarE2ETest (2), NavigationE2ETest (3), OnboardingIntroE2ETest (1) | 실제 시작 화면·계정 폼·키보드·설정/파일 이동 사용자 화면 E2E | Android system back·deep link는 그대로 적용하지 않음. iOS 제스처 및 전환 제약 별도 플랫폼 동선 |
| AutoLockE2ETest (1) | 설정에서 실제 1분 선택 → 짧은 백그라운드 복귀 유지 → 65초 후 PIN 필요, 내용 숨김 | 실제 Simulator E2E 실행 검증 전 |
| PasskeyProviderE2ETest (4) | CryptoKit P-256 서명·PKCS8·정확 RP·잘못된 hash 거절 XCTest, 비활성 상태 확인 | iOS system passkey credential identity 등록/create/assertion 연결 미완. 이 단계에서 시스템 등록 완료라고 주장하지 않음; 실제 OS 연동 E2E·실기기 FaceID는 후속 게이트 |

추가 iOS 보안 회귀: 8개 동시 쓰기 → 정확히 1건 성공, 7건 stale 거절; 실제 Keychain device-local test namespace 저장/갱신/조회/삭제; 암호화 DB tamper·잘못된 키 거절; 실제 파일 rotation 및 이름 제한/기존 평문 세대 복사 금지; native provider PIN limiter. UI 단에서 실제 PIN 오입력/변경, 앱 종료 및 재시작, 계정 등록/수정/삭제, disabled provider, Files 취소, 자동잠금까지 확인한다. 테스트용 값은 `example.invalid`와 합성 PIN/문자열 및 임시 데이터만 사용한다. 네트워크/실제 개인정보를 외부로 보내지 않는다.

### 아직 검증하지 못한 실제 플랫폼 사용 동선

- Files 성공 복원: 암호화된 수동 백업 저장(이 iPhone의 사용자가 고른 폴더), 새로 열기, 내보내기 비밀번호 확인, 계정 동일성 및 이전 볼트의 보존. 자동백업 세대와 폴더 권한 철회 검증은 실제 로컬 Files provider의 동작을 사용한다. 제품 단위 테스트의 real file 쓰기와 E2E 파일 선택기 취소를 성공 복원으로 합산하지 않는다.
- Simulator Face ID: Features > Face ID > Enrolled, 등록 화면에서 실제 biometric prompt를 띄운 뒤 Matching Face/Non-matching Face, 등록 삭제 후 PIN 대체. 해당 환경에서의 OS 모의 성공은 실기기 보안 검증과 분리 기록한다.
- 실제 system provider: App Group/Keychain Sharing/AutoFill entitlement 서명 검증, 명시적 공유 활성 볼트 및 데이터 이동 UX/검증, 시스템 설정에서 공급자 선택, synthetic 웹 페이지의 정상·악성 RP와 패스키 등록/assertion/취소, 최근 변경 및 자동 저장. 무료 Personal Team 실기기 AutoFill capability 부재/유료 가입 보류를 우회하지 않는다.
## Simulator 전용 실제 AutoFill 활성화 실험 (추가, 2026-12-31)

Apple DTS는 Simulator가 provisioning profile을 통한 entitlement 승인 강제를 하지 않음을 명시한다([DTS](https://developer.apple.com/forums/thread/791736)). 따라서 별도 실험 경로에서만 `configure-provider-simulator.rb`를 실행해 simulator용 App Group(`group.io.github.chansoo1280.kiyo.simulator`) 및 동일 Keychain access group, app/extension 양쪽 AutoFill entitlement, extension embed를 구성한다. 기본 앱의 private storage 모드와 실제 기기의 서명 설정은 바꾸지 않는다. 실험 빌드는 `SUPPORTED_PLATFORMS=iphonesimulator`, native simulator-only guard로 실제 iPhone 실행을 거부한다. 무료 Apple account의 기기 entitlement 제한이나 유료 가입 요건을 우회하지 않는다.

실험 화면에서 현재 암호화 볼트를 PIN으로 재인증해 선택하고, 공식 [ASSettingsHelper](https://developer.apple.com/documentation/authenticationservices/assettingshelper)의 사용자 동의 시스템 활성화 프롬프트를 호출한다. `ASCredentialIdentityStore.getState().isEnabled`가 실제 활성화됨을 반환했을 때만 성공 판정한다([Apple DTS 관련 설명](https://developer.apple.com/forums/thread/828372)). 공급자 화면에 표시된 것만으로 성공 판정하지 않는다. PINless 데이터, 평문 개인키, 자동 identity export를 허용하지 않는다. 현재 볼트 변경/이동 시 로컬 제공을 해제한다. 해제는 해당 볼트 제공 정책을 끄는 것이며 OS 전체 공급자 토글을 조용히 변경하지 않는다. 실제 OS 등록/설정 활성화와 로컬 선택/해제 시험은 별도의 `KiyoProviderUITests`로 분리한다. 실제 사이트 credential fill과 passkey 등록/assertion 연결은 아직 구현·검증 완료가 아니다.

이 실험은 기존 private 앱 E2E가 성공한 뒤에만 진행하며, 테스트용 합성 PIN/신규 볼트만 이용한다. CI 기록에서 시스템 프롬프트 API가 Simulator에서 실제로 동작하는지 확인한 후 추가 로컬 Safari 폼과 RP 요청 검증을 수행한다. 별도 실기기, 유료 가입, 배포, 실제 사용자 데이터 테스트는 범위 밖이다.
### 실제 Simulator 검증 증거 (2026-12-31)

[run 52913122054](https://github.com/chansoo1280/KIYO/actions/runs/52913122054), Xcode 26.2, 실제 Simulator: app/extension 빌드 성공. XCTest 10개 중 9개 통과 (실제 encrypted file, generation rotation, revision concurrent winner, WebCrypto envelope, strict domain matching, PIN limiter 및 portable PKCS8 signature 등). `testRealSimulatorKeychainRoundTripAndRemoval` 1개는 hostless xctest process에서 실제 Keychain이 inaccessible로 실패했다. App binary에는 Xcode가 `application-identifier=FAKETEAMID.io.github.chansoo1280.kiyo`를 넣은 반면 test bundle은 app host 없이 서명되었다. 제품 Keychain 보호를 낮추지 않고 앱 호스트 `TEST_HOST/BUNDLE_LOADER`로 다시 검증하며 OSStatus만 진단에 제공한다.

XCUITest는 최초 `파일 만들기` 접근 실패. 실제 `.xcresult` 접근성 snapshot에는 준비가 늦은 WKWebView 화면(처음에는 내용 없음, 이후 실제 온보딩의 `건너뛰기` 버튼)가 확인됐다. 사용자-visible 온보딩이 늦게 표시될 때도 실제 버튼으로 진행하도록 cold launch 대기 상한을 변경했다. 이는 locator를 약화하거나 초기 화면을 직접 건너뛰는 우회가 아니다. 이전 결과는 실패로 유지하고 다음 run에서 다시 검증한다.
추가 Files E2E: 실제 `UIDocumentPicker`에서 로컬 `On My iPhone > KIYO`로 암호화 내보내고 같은 Files 화면으로 가져온다. 틀린 내보내기 비밀번호는 거부, 올바른 비밀번호로 동일 계정 복원, 원본 볼트의 보존 검증을 별도 `KiyoFilesUITests`에 작성했다. 실행용 CI에서만 `UIFileSharingEnabled` 및 `LSSupportsOpeningDocumentsInPlace`를 지정해 시스템 Files에 합성 데이터의 로컬 Documents 목적지를 제공하며(Apple [File Provider 공식 문서](https://developer.apple.com/documentation/fileprovider)), 실제 비밀 원본은 ApplicationSupport/Keychain에 남는다. 이 Xcode script 변형은 simulator만 지원하는 범위로 제한되고 제품 Info.plist·유료 실기기 설정을 바꾸지 않는다. 실제 성공 여부는 결과 보고 전까지 보류한다.
[run 52916887647](https://github.com/chansoo1280/KIYO/actions/runs/52916887647)에서 실제 app-hosted Native security core XCTest 단계 전체 PASS(10개, Keychain 포함) 확인. UI는 온보딩 `건너뛰기` 버튼을 실제 tap했지만 화면이 유지되었고 AX hierarchy의 버튼 frame `{{312.0, 10.0}, {72.0, 45.0}}`가 iPhone 상단 status 영역(약 62pt) 아래에 가려졌다는 추가 원인을 확인했다. Capacitor8.7.1의 기본 root WKWebView는 `view = webView`, contentInset은 `.never`였으므로 native UIKit `safeAreaLayoutGuide` 내부에 WKWebView를 배치하여 첫 화면에서 실제 터치 가능한 제품 UI를 수정한다. Web/Android CSS 변경 없음. 다음 run에서 실제 터치 및 후속 흐름을 재검증한다.
[run 52918737893](https://github.com/chansoo1280/KIYO/actions/runs/52918737893): safe-area 수정 후 온보딩 통과 및 파일명, PIN 설정 화면까지 사용자 동선이 진전됐으며 native 코어 10/10 재통과. 앱 E2E는 PIN을 입력한 뒤 생성 버튼을 누르지 못해 계정 추가 화면에 도달하지 못했다. AX의 키보드 toolbar y481pt, 생성 버튼 x397~502/y490~550pt, 화면 폭402pt여서 focused input 자동 확대와 키보드 가림을 확인했다. WKWebView iOS bundle에서 입력 폰트를 최소16px로 유지해 자동 확대를 예방하고 테스트는 실제 키보드 Done 버튼으로 입력 완료 후 저장한다. 사용자 pinch zoom을 금지하지 않으며 공통 웹/Android 입력 스타일을 건드리지 않는다. Files E2E는 같은 초기 볼트 생성 사용자 단계에서 실패했고 시스템 provider는 이전 workflow 기본 조건에 의해 실행되지 않았다. 다음 workflow는 기본 앱·Files·실제 provider 단계 각각의 결과를 독립 실행 및 즉시 실패 증거로 보존한다. 실패 단계가 하나라도 있으면 최종 CI 실패 상태를 유지한다.
[run 52921209701](https://github.com/chansoo1280/KIYO/actions/runs/52921209701), 2026-12-31: **실제 시스템 자동완성 공급자 활성화 및 로컬 해제 XCUITest PASS(78.025초)**. Simulator 전용 entitlement 빌드에서 사용자의 암호화 볼트 선택·PIN 확인·OS 공급자 활성화 프롬프트와 실제 ASCredentialIdentityStore 활성 상태를 검증하였다. Safari/다른 앱에서 비밀번호를 채우는 것, OS 자체 공급자 비활성화, 실기기 서명·생체, 패스키 OS 연동은 이 테스트의 범위가 아니다. 네이티브 보안 코어 10개 PASS 및 빌드 성공 재확인.

일반 앱 E2E는 실제 암호화 볼트 생성과 계정 저장, 앱 종료/재시작 후 오입력 PIN 거절까지 통과했다. 그러나 두 번째 입력에서 XCUITest가 원래 PIN을 제거하지 못해 AX에 12자리 입력이 남았다. 제품에서 잘못된 PIN 제출 후 입력 비우기(오류·시도 횟수 보존)를 적용하고 다시 입력하는 동선으로 수정한다. 실제 Files 전용 E2E도 사용자 화면에서 암호화 수동 내보내기, On My iPhone > KIYO 폴더 선택, Save와 성공 안내까지 확인하였다. 이후 백업 상세 페이지에서 존재하지 않는 하단 설정 버튼을 찾는 테스트의 경로 오류가 있어 복원까지는 실패했다. 실제 보이는 뒤로 가기 버튼을 통해 설정 목록 복귀 후 파일 관리에 접근하도록 수정하였다. 실패한 가져오기 암호도 비우되 선택 파일을 유지하여 재입력을 명확하게 한다. 보안 검증을 더 약한 mock으로 대체하지 않으며 전체 E2E 통과 전 병합하지 않는다. 신규 PIN/백업 비밀번호 회귀 테스트 포함 대상 단위 테스트 34/34 통과.

[run 52923418183](https://github.com/chansoo1280/KIYO/actions/runs/52923418183): native security XCTest 10/10 및 실제 공급자 활성화 재통과. 일반 앱에서 오입력 PIN 거절 뒤 올바른 PIN으로 정상 복귀했으며 실패 시 AX에는 계정 1개와 제목, 이메일을 포함한 목록 버튼이 존재했다. StaticText로 목록 행을 찾던 XCTest의 사용성 선택자를 실제 Button/상세 제목 기반으로 정정한다. 실제 Files 내보내기 및 설정 경로 이동, 파일 선택 UI 진입까지 확인되었다. 내보낸 파일이 보이나 탭 뒤 picker가 유지되었으므로 외부 파일을 볼트로 가져오는 동작은 복사 모드로 변경하고, 실제 파일 이름 label 터치 이후 인계 여부를 명시적으로 검사한다. 아직 복원 완료는 아니다.

### 실제 Safari 자동완성 실증 추가(실행 전)

Safari의 로컬 합성 로그인 입력 페이지(`scripts/ios/fixtures/password-autofill.html`)는 CI runner IPv4 loopback에서만 제공한다. 폼은 외부 전송을 막고 합성 입력값 비교 결과만 화면으로 표시한다. 실제 앱 UI로 합성 계정과 URL을 등록 → 명시적 볼트 선택/PIN 인증 → iOS 공급자 활성화 → Safari에서 사용자에게 보이는 시스템 자동완성 메뉴 → 공급자의 재인증 PIN 및 정확한 요청 도메인 계정 선택 → Safari 두 입력값 실제 일치 → 로컬 접근 해제까지 검증한다. 실패를 민감한 실제 사이트나 테스트 ID, 직접 secret 주입 또는 mock으로 통과시키지 않는다. 시스템 메뉴는 OS 버전/저장된 identity 유무에 따라 안 보일 수 있고, Apple은 serviceIdentifier가 비어 있을 수 있다고 명시하므로 이 경우 KIYO는 fail-closed를 유지한다. Safari 실제 연동 실패는 불합격으로 보존한다. 기존 공급자 활성화와 새 Safari 테스트를 별도 단계로 실행한다. 최신 AuthenticationServices password request overload도 대응하되 다른 요청 및 무인 자동 반환은 거절한다.

Apple 공식 참고: https://developer.apple.com/documentation/security/enabling-password-autofill-on-an-html-input-element , https://developer.apple.com/documentation/authenticationservices/ascredentialproviderviewcontroller , https://developer.apple.com/documentation/authenticationservices/ascredentialrequest

[run 52928381709](https://github.com/chansoo1280/KIYO/actions/runs/52928381709), attempt 1은 macOS ARM64 hosted runner 미할당으로 15분 후 취소되어 빌드 및 테스트를 전혀 실행하지 못했다. attempt 2 실제 실행 결과는 **네이티브 보안 코어 10/10과 실제 시스템 공급자 활성화·로컬 해제 PASS**. 일반 앱은 실제 계정 생성, 재실행 잠금, 틀린 PIN 거절과 정상 PIN 복귀, 계정 읽기/복사/수정, PIN 변경, 이전 PIN 거절 및 새 PIN 복귀를 통과하였다. 다음 Files 취소에서 iOS native Cancel 접근성 요소의 탭 이후에도 picker가 남아 있어 실패했다. 명시적인 실제 취소 UI 및 native sheet dismiss delegate에서 현재 picker만 취소 처리하도록 보완하고, 닫힘 여부를 사용자에게 보이는 실제 다음 화면으로 검증한다.
Files 전용 E2E: 실제 암호화 백업 저장 → 실제 native picker 선택 → 틀린 백업 비밀번호 거절 → 올바른 비밀번호 복원 → 완료된 새 볼트와 복구된 계정 및 이메일 확인 성공. 마지막 원본 볼트 확인 동선에서는 상세 시트 닫힘 애니메이션 중 즉시 탐색해 설정을 찾지 못했다. 다음 사용자 접근 가능한 설정/뒤로 가기 버튼을 기다려 이동하도록 보완한다. 실제 복사 가져오기에서 앱 임시 저장소/Inbox 내부의 regular file임이 확인되는 복사본만 정리하며 원본 파일은 삭제하지 않는다. 실행은 전체 PASS 이전에 병합하지 않는다.

[run 52933056418](https://github.com/chansoo1280/KIYO/actions/runs/52933056418): 최신 Apple 요청 API/Native plugin 포함 확장 및 앱/XCTest 빌드 성공, 코어 10/10 PASS. **전체 실제 Files 암호화 내보내기/가져오기 XCUITest PASS(158.283초)**: 원본 볼트 보존 최종 확인 포함. **실제 OS 공급자 활성화·로컬 해제 XCUITest PASS(74.186초)**. 공통 CI [52933060901](https://github.com/chansoo1280/KIYO/actions/runs/52933060901) 성공. 일반 앱 UI는 이번 runner에서 재실행 후 WKWebView 접근성 트리가 내용 없는 상태였고 launch 31초, AX 조회 19초 지연으로 PIN 화면 20초 대기 제한 실패; 실제 PIN 화면/assertion은 유지하며 cold-start 대기 한도를 늘린다. 첫 Safari E2E는 실제 앱 계정에 URL 입력까지 진행했으나 확장된 사이트 설정 아래 키보드가 남아 있어 이메일 입력 포커스 확보 실패로 브라우저 진입 전 중단됐다. 합성 기본 입력 먼저 완료하고 키보드를 닫아 사이트 설정을 여는 순서로 변경, iOS 전용 화면에서 Android 패키지 입력 및 동기화 안내를 숨긴다(내부 portable metadata 미변경). 대상 회귀 33/33, 타입 검사 성공. 실제 Safari 필드 자동완성 검증은 아직 완료되지 않았다.

### 네이티브 패스키 생성 및 portable 암호문 호환성 코어 (OS 미연결)

Apple의 iOS17+ `ASPasskeyCredentialRequest`/등록·인증 완료 API는 확인했다. OS 등록은 실제 사용자 PIN 및 정확 RP, 지원 ES256, userHandle/credentialID/제외 목록 검증 뒤에만 허용할 계획이다. 앱·확장 양쪽 ProvidesPasskeys capability는 아직 켜지 않는다. 현재 코어 단계는 다음 테스트를 추가한다.

- 원래 v1 암호문을 PIN으로 인증한 후에만 갱신 transform 실행, 같은 salt/PBKDF2 100k 및 fresh AES-GCM nonce, 기존 WebCrypto 형식 유지. 틀린 PIN이면 변경 closure를 호출하지 않는다.
- CryptoKit P256 소프트웨어 키의 명시적 PKCS#8 wrapper, Android와 동일 제품 AAGUID·COSE EC2 ES256·fmt:none attestation, 32-byte CSPRNG credentialID. 생성한 키로 실제 native assertion 검증. RP/userHandle/hash/지원 알고리즘 거절.
- 합성 v1 envelope에 새 키를 넣어 실제 암호화 CAS 저장, stale revision 거절. 이는 portable 호환성 fixture이며 실제 AccountPasskey 등록은 아직 아니다.
- 실제 Simulator XCTest에서 생성된 합성 키는 PIN 암호문 안에만 담아 로컬 일회성 host 파일로 전달하며, 독립 Node WebCrypto가 v1 복호화→PKCS#8 import→sign/verify 및 native signature·RP hash·COSE·AAGUID·attestation을 검증한다. 확인 후 파일을 삭제하고 로그·artifact에는 private key를 넣지 않는다. Node verifier 및 DER 구조의 독립 합성 자체검사만 완료, native XCTest/실제 생성 키의 cross-runtime 확인은 실행 전이다.

이후 실제 OS 요청에서 등록 응답 전 정확한 AccountPasskey schema 내 durable CAS 및 재조회, 앱 foreground revision 충돌 처리/자동백업, PIN 및 취소 처리, 실제 Safari create/get E2E가 필요하다. Apple 완료 핸들러의 expired Bool은 RP 등록 성공이 아니므로 불확실한 완료 후 기존 데이터를 삭제하거나 자동 롤백하지 않는다. 실기기/유료 서명 미포함.

[run 52936827879](https://github.com/chansoo1280/KIYO/actions/runs/52936827879): 기존 네이티브 코어 10/10, 실제 Files 암호화 백업 저장·복원, 실제 OS 공급자 활성화/로컬 해제 PASS. 일반 앱은 PIN 변경 후 재실행·계정 읽기까지 통과했으나 Files 내보내기 취소 실패. 실제 녹화상 Files의 KIYO 하위 폴더에서 Cancel과 More 접근성 좌표가 겹치며 보이는 제어는 상위 위치 이동 화살표였다. 실제 page sheet grabber 및 상위 위치 접근 기반 취소로 수정하고 타임아웃 자동잠금 검증을 취소보다 앞에 배치한다. 이 수정 이후의 Simulator 증거는 아직 대기 상태다.

실제 Safari E2E는 합성 계정 저장, provider 활성화, loopback fixture 로딩과 password 필드 탐색까지 도달했으나 `IsSecure=false` HTTP Safari에서 Native AutoFill 메뉴를 찾지 못해 실패했다(126.780초). 원인을 HTTPS 정책으로 단정하지 않는다. 다음 반복은 실행마다 1일 로컬 CA/서버 인증서를 새로 생성하며 disposable Simulator에만 trust를 설정하는 HTTPS fixture를 사용한다. 개발자의 실제 컴퓨터·iPhone에는 인증서를 추가하지 않으며 인증서/키는 소스·로그·artifact에 저장하지 않도록 분리한다. 실제 OS PIN/정확 도메인/양쪽 synthetic field 검증은 동일하게 유지한다.

### 2027-01-01 — 최신 dev 통합 및 Simulator용 네이티브 패스키 실제 E2E 구현

- dev 0b8462e8 통합 시 기존 iOS 포트에 getFileList/hasFiles가 없는 오류를 재현했다. native metadata-only bridge 및 실제 암호화 storage integrity 검증을 추가했다. 목록/존재 여부는 vault payload·revision을 JS로 전송하지 않는다. 디스크의 암호화된 단일 container 형식은 변경하지 않았으므로 모든 레코드 복호화/파싱 비용 자체의 제거라고 주장하지 않는다. 기존 인증·CAS를 그대로 유지한다.
- 통합 커밋 2dbf3444는 관련 33/33, 전체 1247/1247, 타입 검사 통과. iOS 실제 CI https://github.com/chansoo1280/KIYO/actions/runs/53051837697 실행 중.
- Simulator 전용 기능 플래그로만 Apple AuthenticationServices의 실제 passkey 등록/인증 API 및 UI를 연결한다. 기본 app/extension Info.plist 및 실기기에서는 기존과 동일하게 지원을 광고하지 않는다. 사용자가 선택한 암호화 볼트에서 매 요청 PIN 확인, 정확 RP/credential ID/user handle 및 허용·제외 목록, ES256만 사용, 비활성 계정 차단, 모호한 기존 계정 선택 거부. 기존 비밀번호/기타 필드를 삭제하지 않고 portable AccountPasskey JSON을 암호화하고 CAS로 원자적 저장 및 재조회한 뒤에만 등록 응답한다. PIN 실패/권한 해제/동시 변경 시 응답을 거절한다. OS identity index는 현 단계에서 유지하지 않으므로 실제 시스템이 공급자를 표시하는지 테스트해야 한다.
- 실제 Safari 로컬 HTTPS WebAuthn fixture는 navigator.credentials.create/get 및 RP hash, challenge, 사용자 확인 flag, public key import와 assertion signature를 독립 WebCrypto로 검증한다. 실제 KIYO OS 선택, PIN, 등록과 인증 UI를 XCUITest로 실행하며 UI mock·secret 주입·실패 skip을 사용하지 않는다. 기존 password 및 passkey 검사를 각각 실행하여 한 검사 실패로 다른 검사를 생략하지 않는다. 새로운 iOS 코드 및 실제 Safari 등록/인증 결과는 아직 미검증 상태다.
- Apple 공식 API: https://developer.apple.com/documentation/authenticationservices/ascredentialproviderviewcontroller/prepareinterface(forpasskeyregistration:) , https://developer.apple.com/documentation/authenticationservices/ascredentialproviderviewcontroller/preparecredentiallist(for:requestparameters:) , https://developer.apple.com/documentation/authenticationservices/aspasskeycredentialrequest/excludedcredentials .
- 잔여: 실제 Face ID 등록/일치·불일치·취소·PIN 변경 후 재등록, 실제 시스템 비밀번호 저장 요청(API 조건 및 명시적 암호화 저장 UI), 자동백업 파일 세대 및 오류/권한, 30초 클립보드 만료·교차앱 값 보존, 실제 provider 생성/수정/삭제·재실행 및 악성 RP 거부, 실제 기기 서명. 모든 운영 지원은 미완으로 유지하며, simulator 결과와 구분한다.
추가 iOS UI 검증 후보(실제 실행 전): 자동백업 폴더를 Files에서 직접 선택하고 두 번의 실제 재실행·새 계정 저장 뒤 최신/prev1/prev2 확인 및 이전 세대 복원/원본 보존을 검사한다. Safari의 실제 OS Paste 메뉴에서 복사값 양성 대조, 34초 백그라운드 만료, Safari에서 새 clipboard write 후 다른 앱 값 보존을 검증한다. 생체인증은 실제 LAContext에서 미등록 안내 또는 시스템 인증 취소/거절 시 기능이 켜지지 않고 PIN으로 재실행이 가능한지를 검사한다. 실제 Face ID 성공/불일치/재등록은 Apple Simulator의 Hardware/Face ID 메뉴에서 지원하지만 headless CI에서 공식 자동화 동작을 확인하지 못했다. 가짜 인증 성공을 만들지 않는다. 각 추가 UI 검사는 독립 simulator app 재설치로 분리하고 기존 실패가 후속 검사를 skip하지 않도록 한다. Apple 공식: https://developer.apple.com/library/archive/documentation/IDEs/Conceptual/simulator_help_topics/Chapter/Chapter.html
[run 53051837697](https://github.com/chansoo1280/KIYO/actions/runs/53051837697) 실제 iOS 보안 XCTest 및 native-generated portable passkey의 독립 WebCrypto 호환성 PASS. 일반 앱 사용자 여정은 PIN 변경/재실행/계정 읽기 이후 자동잠금 메뉴에서 1분 StaticText가 없어 실패했다. 해당 CI artifact AX tree에서 native CollectionView의 실제 Button 1분, 10분, 30분 및 현재 자동잠금 값 30분 확인. 실제 메뉴 Button을 선택한 뒤 UI 값이 1분으로 바뀌는 것을 확인하고 기존 3초/65초 실제 background 잠금 검증을 유지한다. 이는 제품 잠금 성공 또는 실패의 증거가 아니며 해당 검증을 실행해야 한다.
[run 53051837697](https://github.com/chansoo1280/KIYO/actions/runs/53051837697) 실제 로컬 Files 암호화 내보내기/복원 및 시스템 provider 활성화·해제도 PASS. Safari 테스트는 HTTPS fixture 초기 macOS curl CA 검증 실패(20회)로 XCUITest가 시작되기 전에 실패했다. 무검증 TLS/HTTP를 허용하지 않고 Node/OpenSSL에 실제 일회용 CA를 명시해 IP SAN과 인증서 체인을 검증하며, CA 없는 기본 trust에서는 실패함도 독립 검증한다. 실제 Safari 결과는 미확정.
Windows 개발 PC의 합성 인증서와 별도 로컬 HTTPS 서버에서 동일 preflight 스크립트의 CA/127.0.0.1 인증서 성공, 기본 trust 거부, YAML parse 확인(PASS). Mac/Safari 결과는 별도 검증 대상이다.
[run 53054240247](https://github.com/chansoo1280/KIYO/actions/runs/53054240247) native passkey 후보의 Swift extension·UI test 빌드, 보안 core XCTest 및 독립 WebCrypto 호환성 PASS. 일반 UI는 실제 PIN 변경, 재실행, 1분 자동잠금 메뉴 선택, 짧은 3초 background 유지와 65초 후 잠금, PIN 재인증, 수정 계정 표시 및 Files export 취소를 통과했다. Files import 취소 중 covered WKWebView의 취소가 hittable로 보였으나 AX에 실제 native Files Cancel/Sheet Grabber가 계속 노출되어 실패했다. native modal의 존재 및 소멸을 독립 확인하도록 보완했으며 최종 취소/삭제까지는 재실행 증거가 필요하다.
동일 run의 실제 native core XCTest 13/13 PASS(등록 후 portable vault CAS, 정확한 RP/handle/exclusion, Keychain, 세대 파일 포함), 실제 Files 사용자 복원 PASS, 실제 생체 미등록/취소 후 PIN 대체 PASS, 시스템 공급자 활성/해제 PASS. 자동백업 E2E는 첫 폴더 권한·첫 백업 확인, 재시작 후 PIN 및 새 계정 저장 클릭까지 진행했으나 계정 상세 대신 목록 Button만 기다려 실패했다. 저장 후 실제 상세 제목/닫기 또는 목록 행을 확인하고 상세를 닫은 후 목록 행 및 자동 백업됨을 별도 확인한다. 세대 복원 최종 성공은 아직 미검증. 이전 curl을 사용하는 동일 run의 Safari 미실행 상태는 TLS 실패로 별도 기록한다.
[run 53056924471](https://github.com/chansoo1280/KIYO/actions/runs/53056924471): 코어 13/13, WebCrypto, 실제 Files 복원, 생체 거부, 시스템 공급자 활성/해제 PASS. Export 취소는 native Files import용 selector로 실제 export sheet의 존재를 찾지 못했고 자동백업은 기존 저장 후 목록 locator에서 실패했다. Export save view의 실제 Save/Browse/Recents도 modal 존재·소멸 조건으로 추가한다. Native Safari preflight는 curl뿐 아니라 명시 CA Node TLS에서도 UNABLE_TO_VERIFY_LEAF_SIGNATURE로 실패해 실제 Safari 미실행. runner 기본 LibreSSL 대신 OpenSSL 3의 명시 CA/leaf extension, IP 및 hostname SAN, issuer·fingerprint, 직접 TLS leaf fingerprint 검증을 추가하고 local OpenSSL 3 합성 인증서/검증 성공 및 CA 없는 기본 trust 거부를 확인했다. 정확한 Mac 차이는 다음 실행의 인증서/접속 진단으로 확인할 것이며 TLS 검사를 낮추지 않는다.
[run 53058086044](https://github.com/chansoo1280/KIYO/actions/runs/53058086044) Files round-trip에서 실제 save sheet가 이미 KIYO 폴더("KIYO, Actions Menu" + Save)에 위치했으나 뒤로가기 Browse 버튼이 On My iPhone으로 바뀌는 동안 기존 locator를 눌러 실패했다. 실제 현 위치 우선 확인 및 Files collection/표시된 위치 메뉴의 동적 locator를 사용하도록 수정했다. 자동백업 후보·OS 단계 결과는 별도로 확인한다.
전체 push CI는 동일 simulator job과 모든 검사 유지. 별도 workflow_dispatch suite=safari는 기존 앱/Files/자동백업/생체 UI를 생략하되 실제 iPhone simulator의 native build, core/interop, 시스템 provider 활성화 및 Safari password/passkey/clipboard 테스트는 모두 수행하는 집중 진단이다. job name 및 concurrency를 분리하여 전체 CI 게이트를 만족한 것으로 간주하지 않는다.
동일 53058086044 자동백업 UI는 실제 폴더 최초 권한/백업, 재시작과 PIN 후 두 차례 새 계정 생성, 자동 백업됨, 실제 Files 최신/prev1/prev2 총 3세대 표시까지 성공했다. 실패는 prev1 선택 후 자동백업 입력란 대기였다. 성공한 수동 Files 복원의 실제 파일명 우선 선택 방식과 picker가 아직 열려 있을 때만 재선택, 실제 prev1 파일명 및 PIN/별도 자동백업 비밀번호 입력 확인을 사용한다. 이전 세대 내용 복원은 추가 실제 실행 전까지 미완으로 유지한다. 현재 dev 33a39953의 성능/visual 게이트는 iOS 작업 브랜치에 충돌 없이 통합(73f16059), 공통 1255/1255 PASS; 최신 full iOS CI 및 visual CI 별도 결과 대기.
2027-01-01 사용자 승인: 잠금 해제 오입력 PIN 초기화를 Web/Android/iOS 공통 UX로 유지. 구현 2a572e95, 공통 스펙 security.md S-16a 및 vault-session.md FR-2 반영. 실제 잘못된 PIN 제출 후 기존 오류·잠금/시도 횟수는 보존하고 입력값만 비워 새 PIN 재입력을 허용한다. Web functional 02-unlock, Android AutoLockE2ETest, iOS KiyoUITests에 명시적 입력 초기화 및 정상 PIN 재입력 검사를 둔다. 실제 시각 CI의 승인된 차이는 phone/compact auth-wrong-pin 입력의 네 개 마스킹 점→빈 placeholder(각 266px)만이며 오류 문구와 나머지 배치는 같았다([run 53063984603 artifact](https://github.com/chansoo1280/KIYO/actions/runs/53063984603/artifacts/18370808888)). 승인되지 않은 화면/픽셀의 비교 게이트는 기존과 동일하다.
iOS 네이티브 라이선스: @capacitor/ios가 앱 화면 그룹에 섞이지 않도록 iOS 그룹을 별도 표시한다. 실제 SPM 제품 Capacitor/Cordova 8.7.1, CapacitorApp/CapacitorFilesystem, transitive IONFilesystemLib 2.0.1 및 Cordova Apache-2.0 호환 소스 고지를 포함한다. iOS에서만 해당 native 그룹을 표시하고 기존 Web/Android 목록은 그대로 둔다. iOS용 MIT 공식 원문은 capacitor-swift-pm 8.7.1 LICENSE.md 및 ion-ios-filesystem 2.0.1 LICENSE의 고지와 동일하게 저장하며, 실제 SPM 제품 목록 및 전문 존재를 테스트한다. 운영 기기 배포 전 binary xcframework의 별도 NOTICE도 추가 확인한다.
[run 53063980380](https://github.com/chansoo1280/KIYO/actions/runs/53063980380) 최신 dev 통합 native 13/13 및 WebCrypto PASS; 일반 앱은 실제 export sheet가 나타났으나 시스템 AX Cancel 조회 후 tap 재조회 시 스스로 사라지는 transient navigation element로 실패했다. 이전 실제 export에서 성공했던 native sheet swipe를 우선 사용하고, 실제 modal 등장·소멸과 뒤 화면 터치 가능 여부는 계속 엄격하게 검증한다. 필요 시 보이는 native Cancel 프레임으로만 선택하며, web dialog 취소로 시스템 picker 취소를 대체하지 않는다.
[focused run 53063702918](https://github.com/chansoo1280/KIYO/actions/runs/53063702918)에서 Mac 실제 OpenSSL 3 체인/leaf fingerprint/IP SAN 및 CA 없는 접속 거부 PASS, HTTPS Safari fixture 실제 페이지 로드와 WebAuthn Registration pending까지 진전. 다만 password는 동일 keyboard Passwords를 두 번 tap한 후 provider PIN을 못 찾았고, passkey도 실제 provider PIN UI를 못 찾았다. Clipboard는 새 계정 비밀번호 입력이 이전 keyboard 아래에서 focus되지 못해 실패했다. Apple 공식 ASCredentialProviderExtensionCapabilities의 ProvidesPasswords/ProvidesPasskeys/ShowsConfigurationUI를 simulator-only build에 명시하고, 실제 chooser 버튼/cell/menu/정확한 KIYO 텍스트를 한 번만 선택 및 Safari/SpringBoard AX 진단, 실제 Done 후 다음 input focus 검증으로 수정한다. Simulator provider 내부에는 비밀/RP/account를 기록하지 않는 상수 이벤트 이름만 추가해 OS callback 진입 여부를 분리한다. 사용자의 실제 identity metadata export는 추가하지 않으며 Safari OS 성공/실기기 지원은 아직 미검증이다. Apple 공식: https://developer.apple.com/documentation/bundleresources/information-property-list/nsextension/nsextensionattributes/ascredentialproviderextensioncapabilities .
[focused run 53066966445](https://github.com/chansoo1280/KIYO/actions/runs/53066966445)에서 실제 Safari password AutoFill **PASS(125.564초)**. OS의 실제 password-list 및 show-pin callback, PIN 인증, 요청 도메인과 정확히 일치하는 합성 계정 선택, Safari fixture의 실제 두 field 값 일치와 로컬 제공 해제 확인. OS 패스키는 registration pending 후 SpringBoard PasswordManagerUI가 Other Devices(Scan QR Code / Use Security key) 화면에 진입했고 실제 KIYO registration callback은 없었다. 이를 성공 처리하지 않는다. 실제 root picker로 Back하고 KIYO만 명시 선택; 선택 후 native Continue가 필요한 경우만 진행, 대체 OS default/QR/hardware key를 선택하지 않는다. 실제 Clipboard 테스트도 계정 detail과 복사 버튼 존재까지 확인됐으나 save 직후 비동기 detail이 나오기 전에 행을 찾던 locator가 실패하여 실제 복사 버튼 대기 후 진행하게 변경한다. 73f16059 Full run 53063980380의 자동백업 실제 3세대 및 prev1 내용 복원, 원본 보존 전체 PASS(179.954초), 수동 Files 복원 PASS, 생체 거부/취소 및 provider 활성/해제 PASS는 별도 확보했다.
[focused run 53069651149](https://github.com/chansoo1280/KIYO/actions/runs/53069651149) 실제 Safari password AutoFill 재통과(143.119초), **실제 OS clipboard E2E PASS(191.381초)**: 합성 비밀번호 복사/다른 앱 Safari paste 양성 대조, 실제 34초 경과 후 만료, Safari가 새 값을 복사한 뒤 34초 경과해도 새 소유값 보존 확인. 실제 passkey 시나리오는 이전 password test 이후 재설치 경로에서 provider 설정 available 안내를 15초 안에 찾지 못해 WebAuthn 미실행. 별도 suite=passkey는 같은 native/core/interop 빌드와 실제 앱 provider PIN 선택·활성화·Safari WebAuthn만 독립 수행하며 전용 job/concurrency로 full CI와 구분한다. provider 설정 재진입은 실제 사용자 뒤로가기/메뉴 선택 1회 및 실제 available/OS enabled 검사 유지. 실제 설치 App/embedded extension ProvidesPasskeys=true를 plutil로 각각 확인하고 누락 시 passkey 실패 처리한다. Android minified group b [53066982809](https://github.com/chansoo1280/KIYO/actions/runs/53066982809) 9클래스 22/22 PASS(오류 PIN 빈 칸 직접 검사 포함), 실제 일반 iOS XCUITest [53067873214](https://github.com/chansoo1280/KIYO/actions/runs/53067873214) PASS(오류 PIN 초기화·실제 계정 저장·삭제·잠금·Files 취소). 최신 adda4457 공통/visual PR CI 53069657412 전체 4 jobs PASS. 실기기 및 시스템 저장 요청은 별도 결정 대상이고 실제 OS passkey 등록/서명까지 통과로 표기하지 않는다.

- b0c72161 독립 passkey 실제 CI(53072579718): 설치된 App와 CredentialProvider에 ProvidesPasskeys=true 확인, 보안 core 13/13·WebCrypto 상호운용·strict TLS fixture 검증 통과. 실제 Safari 등록 버튼 누른 이후 Safari 원격 접근성 hierarchy의 kAXErrorServerNotFound와 snapshot 31초 재시도 3회로 실패했다. OS registration/assertion 성공 증거가 아니다. 다음 독립 검증은 SpringBoard 실제 선택창을 먼저 관측하고 사용자 화면 스크린샷을 보존하며, KIYO 명시 선택 이전에는 Safari background hierarchy 질의를 피한다. OS/QR/보안키 선택을 KIYO 성공으로 간주하지 않는다.

- Full b0c72161 실제 run 53072580459 일반 app CI는 GitHub XCUITest 480초 제한이 먼저 경과했다(재실행 36.38초 소요 포함). 보존된 artifact 18374638784의 실제 XCTest 기록은 최종 삭제·PIN 재실행·저장 확인 및 1/1 assertions 통과, 493.860초였다. 동일 사용자 동선·assertions·실제 sleep·test-timeouts-enabled를 유지하고 이 장시간 통합 시나리오에 한해 실행 제한 600초(최대720초)를 사용한다. 전체 CI 성공으로 취급하지 않고 새 full run으로 재검증한다.

- b23d8bd7 실제 passkey 독립 run 53075315499의 실제 스크린샷 3장 및 SpringBoard hierarchy로 실패 원인을 분리했다. 등록 버튼 tap 이후 웹 상태가 Not checked로 그대로였으며, broad KIYO locator가 상태바의 Return to KIYO breadcrumb를 눌러 원래 앱으로 전환했다(진짜 passkey 선택창이 아니었다). 이 경로는 실제 registration callback 전 실패다. 테스트는 fixture 스크립트 준비 상태를 먼저 확인하고, 직접 Safari 버튼 클릭 및 상태가 준비로 남아 있을 경우 한 번만 재클릭, 정확한 KIYO label 선택과 breadcrumb 명시 제외, 실제 foreground에서만 Safari hierarchy 검사로 수정한다. 로컬 브라우저 fixture readiness/클릭 동작 검증은 통과하되 iOS WebAuthn 성공으로 합산하지 않는다. 실제 설치 capability·native core 13/13·WebCrypto 상호운용·strict TLS는 다시 확인됐다.

- b0c72161 full run 53072580459의 실제 SpringBoard 계층에는 Add a passkey?, A passkey for “kiyo-fixture@example.invalid” will be saved in “KIYO”., Add Passkey, More Options가 확인됐다. OS가 이미 KIYO를 명시적으로 저장 대상으로 선택한 상태였다. 해당 합성 계정과 KIYO 목적지가 동시에 정확히 표시되는 경우에만 실제 Add Passkey 버튼을 눌러야 하며 More Options의 외부 기기(Scan QR/보안키)를 선택하지 않는다. 이후 실제 native PIN callback 및 독립 WebCrypto assertion 서명 모두 필요하다. 해당 run의 core13/13, 일반 앱 assertion1/1(시간 제한 초과 493.860초), Files147.258초, 자동백업189.702초, 생체 거부/취소64.373초, provider 활성/해제67.548초, Safari password AutoFill149.290초, Clipboard208.740초 각 PASS. 전체 workflow는 실패이며 OS passkey 성공은 미확인.
실제 CI 통과 판정에는 fixture의 독립 서명 검증뿐 아니라 simulator-only KIYO passkey-registration 및 passkey-list 또는 passkey-identity-request, show-pin 상수 이벤트 관측도 필요하다. 비밀번호 callback만으로 대체하지 않는다.

- 8cd1765e 독립 run 53078222565: 실제 첫 클릭 준비상태가 남아 정상 1회 재클릭 후 Safari Registration pending 및 OS가 KIYO에 저장한다는 실제 화면 확인(스크린샷 증거), Add Passkey 선택, 실제 KIYO passkey-registration 및 show-pin callback 관측, 실제 PIN 입력과 등록 버튼 tap까지 도달했다. 이후 Safari Registration verified를 30초 안에 얻지 못해 실패. native core13/13·WebCrypto 상호운용·strict TLS·설치 양쪽 capability는 PASS, registration/assertion은 완료가 아니다. 이전 진단에서는 PIN action/commit/response 별도 상수 event가 없었으므로 미확인 구간을 직접 관측한다. 실제 키나 PIN, 도메인·계정 값을 로그에 추가하지 않는다. Safari의 실제 RP 90초 요청 제한에 맞춰 결과/실패 이유를 최대95초 기다리고, 명시적 성공만 허용한다. 실패를 기록하고 서명을 건너뛰어 성공 처리하지 않는다. 8cd 공통 CI 53078224207 전체4 jobs 및 strict visual 승인2만 PASS; fcafd 일반 앱600초 재검증 53077115383 PASS.

- 31d77cb0 실제 run 53080778594에서 OS의 KIYO 저장 대상 확인→Add Passkey→KIYO 등록 callback→실제 PIN action, PIN 인증, registration material 생성, 암호화 볼트 CAS commit, completeRegistrationRequest 응답 호출을 모두 확인했다. 바로 뒤 Safari가 NotAllowedError를 표시했고 RP 등록/서명 검증은 실패했다. 실제 저장된 합성 credential의 RP 등록이 확인됐다고 간주하지 않는다. 기존 기록/계정 덮어쓰기·추정 rollback 없음.
- 공식 계약: Apple 문서 https://developer.apple.com/documentation/authenticationservices/ascredentialproviderextensioncontext/completeregistrationrequest%28using%3Acompletionhandler%3A%29 에서 completion handler Bool은 cleanup의 조기 종료(expired)이지 RP 승인 성공이 아니므로 분리 관측한다. Apple Systems Engineer https://developer.apple.com/forums/thread/745605 에서 BE/BS 모두 요구한다고 설명하고, Apple DTS https://developer.apple.com/forums/thread/813844 에서 2026-11에도 기기 전용 credential 제한이 고의적인 설계라고 답변했다. W3C https://www.w3.org/TR/webauthn-3/#sctn-credential-backup 의 BE는 backup 가능 여부, BS는 실제 현재 백업 여부이다. KIYO Android/iOS는 등록 0x4d, 인증 0x0d, 즉 BE=1, BS=0인 정확한 상태를 사용한다. 새로운 credential는 독립 백업이 보장되지 않아 OS 통과만을 위해 BS=1을 허위 설정하지 않는다. 동일한 NotAllowedError의 별도 사례 https://developer.apple.com/forums/thread/787629 는 필수 flag 누락을 보고한다. 우리 OS에서의 정확한 validation error는 disposable simulator의 Apple Authorization 로그에서 고정된 분류(이름, RP, credential ID/hash 및 raw 로그 제외)만 추가 관측한다. 근거가 나오기 전까지 OS 실제 registration/assertion은 미완, 기존 네이티브 core와 WebCrypto 상호운용 성공만 별도로 표기한다.

## 2027-01-01 사용자 결정: 시스템 패스키 보류/지원 범위 확정
- 기본/실기기 소스 App 및 extension의 ProvidesPasskeys=false, KiyoSimulatorPasskeysEnabled=false. 기본 private 빌드는 실제 기기 provider와 password advertisement 또한 비활성이다. simulator-only password provider full/safari suite에는 ProvidesPasswords=true, ProvidesPasskeys=false; 실제 설치된 App/embedded extension plist/flag 검사 실패는 CI 실패다. native 등록, 인증, 목록 callback 모두 runtime guard로 거절하며 비-simulator는 어떤 flag에도 비활성이다.
- 일반 지원 범위 full suite는 실제 앱 CRUD/PIN/자동잠금, 수동 Files/자동 backup, 생체 실패·취소, native core/portable WebCrypto, 실제 OS provider 활성·해제, Safari 비밀번호 자동완성, clipboard 양성대조/만료/다른 앱 값 보존을 유지한다. OS passkey는 이 suite의 성공 판정에 포함하지 않고, 별도의 수동 suite=passkey만 명시적 실험 광고/실제 registration+assertion 및 실제 KIYO callback gate를 유지한다. diagnostic failure를 성공/skip으로 바꾸지 않는다.
- 실제 31d77cb0의 registration 요청·PIN·key material·CAS commit·OS response 호출에 이어 발생한 Safari NotAllowedError와 Apple/W3C backup state 근거를 위에 기록했다. 저장된 합성 credential가 RP 등록에 성공한 것으로 간주하지 않으며 사용자 실제 credential rollback/overwrite를 하지 않는다. 기본 앱의 내보내기와 가져오기에 포함된 portable passkey 자료는 유지한다. iOS 설정의 패스키 메뉴 및 Android 전용 기능은 제공하지 않고 iOS 비밀번호 자동완성 화면에서 패스키 미지원/백업에 포함된 데이터 보존을 명시한다.
- 실제 iPhone/서명/App Store, 실제 Face ID 성공·재등록, OS native password save 및 third-party app association은 검증되지 않았으므로 지원을 주장하지 않는다. 이번 범위는 simulator 개발 검증용이며 Android에서 기존 OS 패스키 동작/암호 포맷은 변경하지 않는다.

## 최종 지원 범위 검증 및 병합 증거 (2027-01-01)
- 실제 검증 head bc8ef728e70a1cba1cf9f4dc8de96fe1608fe43a, base dev 33a3995303a4b39541a893d38762984fe10d6ba0. [iOS Simulator full CI 53083630300](https://github.com/chansoo1280/KIYO/actions/runs/53083630300) 전부 통과.
- Native VaultCoreTests 14/14, 0 failures, 실제 설치 기본 private 앱의 password/passkey 미광고·runtime deny, 기존 v1 envelope/PKCS#8/WebCrypto 서명·RP/COSE/AAGUID/attestation 상호운용 검증 통과.
- 실제 iOS 사용자 동선 7/7: 앱 CRUD/PIN 오류 초기화·변경·재실행·자동잠금/Files 취소 366.290초, 수동 Files 암호화 백업/복원 220.374초, 자동백업 3세대/복원 205.257초, 생체 미지원·취소 fail-closed 57.067초, OS 비밀번호 provider 활성·해제 및 iOS 미지원 안내 66.144초, Safari 비밀번호 자동완성 125.559초(실제 password-list/show-pin/pin-action), 다른 앱 Clipboard 양성대조·만료·새 값 보존 204.630초.
- 실제 설치 App와 embedded CredentialProvider 모두 ProvidesPasskeys=false 및 simulator passkey runtime flag=false, password-only simulator ProvidesPasswords=true 확인. 별도 opt-in manual passkey diagnostic은 미지원이며 실제 실패 증거를 보존한다. 53080778594의 RP NotAllowedError를 성공/skip 처리하지 않는다.
- [공통 CI 53083634987](https://github.com/chansoo1280/KIYO/actions/runs/53083634987) 4/4 jobs 통과: 단위 1,257/1,257, 타입·빌드, Web E2E 164/164, Android 및 엄격 158 화면 시각 회귀(사용자 승인 PIN 초기화 2개만 허용).
- [PR #221](https://github.com/chansoo1280/KIYO/pull/221) 사용자 승인 후 정상 병합: dev 4eb3a95340262d1cd35c152e2c607aefb5b3fa6f, 검증 head와 병합 tree SHA 8984101de3e7bd6063515914eb14adec99e4da6e 완전 동일. post-merge 공통 CI 53087938340 별도 실행. 실기기/서명/App Store, 양성 Face ID 및 native OS 비밀번호 저장·외부 앱 연동은 미검증/미지원이고 지원 완료로 표시하지 않는다.
