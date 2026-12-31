# iOS 개발 검증 스펙 (021)

- 상태: 구현 초안, Windows에서 공통 코드 검증 중. Xcode/Simulator 및 실기기 검증 전.
- 사용자 결정: App Store 출시·실기기 서명은 보류하고 iOS 개발/Simulator E2E를 진행한다.
- 원칙: `docs/reviews/2026-12-31-ios-support-feasibility.md` 조사, 기존 Android 보안 정책 유지. 별도 iOS 작업 브랜치에서만 변경.

## 범위와 수용 기준

| 기능 | 개발 구현 | 검증과 지원 경계 |
|---|---|---|
| 기본 앱 | 동일 React/Vite/Capacitor8.7.1, iOS17+, 로컬 자산 | Xcode simulator 사용자 화면 테스트: 새 암호화 볼트 생성 → 계정 등록 → 종료/재실행 → PIN 해제 |
| 저장 | native `KiyoVaultStore`가 iOS에서 유일 원본. 기기 내 AES-GCM wrapper + 기존 PIN envelope | 원본 암호화 형식 및 데이터 이식성 유지. revision 일치 조건/원자 저장/실패 시 IndexedDB fallback 금지. Xcode XCTest + TS 브리지 mock |
| 생체인증 | `KiyoSecureKey`, Keychain access control biometryCurrentSet + WhenPasscodeSetThisDeviceOnly | 시뮬레이터 native UI/키 접근 별도 검증. 실제 Face ID 보안/기기 암호 삭제는 실기기 필요 |
| 파일 | UIDocumentPicker, 사용자 선택 import/export; security scoped bookmark 자동백업, 3세대 회전 | 파일 저장 및 기존 암호화 백업 복원 호환. 권한 회수·폴더 이동·강제 종료는 후속 Simulator 및 실기기 테스트 |
| clipboard | UIPasteboard localOnly, expirationDate, 복사값 변경 시 타 앱 값 삭제 금지 | native Simulator/실기기 동작 검증 필요 |
| 외부 통신 | 기존 CSP를 iOS에서 더 강화(connect-src none), WKWebView 콘텐츠 규칙; native 네트워크 요청 없음 | Android INTERNET 권한 차단과 동일하지 않음. 외부 통신/스크린샷 차단 보장 문구 금지 |
| 자동완성 provider | 별도 Swift extension target, 엄격 domain match, PIN 확인·revision 확인, 의도적 fail-closed 비활성 | CI에서 unsigned *컴파일만* 및 조회 코어 XCTest. 앱에 embed/enable/설정 쓰기 하지 않음. 최초 실기기 provider 검증은 유료 Apple Developer Program 필요 |
| 패스키 | 기존 encrypted PKCS#8 데이터 import/export 유지, Swift 서명 코어 및 RP 불일치 거절 XCTest 추가 | **iOS OS 패스키 등록/assertion 미구현 및 미검증**, ProvidesPasskeys 선언 금지. 기존 Android 경로 변경 없음 |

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
