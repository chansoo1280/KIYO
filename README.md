# KIYO

**오프라인 계정정보 관리 앱 (Android)**

KIYO는 비밀번호와 로그인 계정을 기기 안에만 저장하는 Android 앱입니다. 네트워크 권한이 없고 클라우드 동기화도 없습니다. 데이터는 PIN으로 만든 키로 암호화되어 기기에 남습니다.

> 상태: Google Play 비공개 테스트 중이며 정식 출시를 준비하고 있습니다. 현재 버전은 `package.json`의 `version`을 따릅니다.

## 주요 기능

- **로컬 암호화 저장**: PBKDF2 + AES-GCM으로 볼트 전체를 암호화합니다. PIN 없는 평문 볼트도 만들 수 있습니다(자동백업 대상 아님).
- **오프라인 퍼스트**: 네트워크 권한과 클라우드 동기화가 없습니다.
- **여러 볼트**: 볼트(암호화 파일)를 여러 개 만들고 가져오기·내보내기·백업·복원할 수 있습니다.
- **자동완성**: Android AutofillService(API 26+)로 앱·웹 로그인 폼을 채우고, 도메인과 앱 패키지명으로 계정을 맞춥니다. 채팅창처럼 로그인이 아닌 입력칸에는 추천을 띄우지 않습니다. 새 계정으로 로그인하면 KIYO에 저장할지 물어봅니다(Android 9 이상).
- **패스키**: Android 14 이상에서 Chrome, 삼성 인터넷, 웨일, Edge, Firefox, Brave, Opera, Vivaldi, DuckDuckGo로 연 웹사이트의 패스키를 저장하고 로그인합니다. 비밀 키는 암호화된 볼트에만 둡니다. 일반 앱은 공식 서명이 확인된 13개 앱과 정확한 사이트 관계를 오프라인 신뢰 목록으로 제공하며, 실제 로그인 지원은 앱 및 서비스에 따라 다릅니다. 목록을 확인한 날짜는 설정 > 패스키에 표시합니다. 오래된 목록도 계속 쓸 수 있고, KIYO를 업데이트하면 최신 목록으로 바뀝니다. 목록에 없는 앱은 설정에서 지원 요청할 수 있습니다.
- **생체인증 잠금 해제**: 지문·얼굴(STRONG)로 볼트를 엽니다.
- **자동 백업**: 고른 폴더에 저장할 때마다 암호화된 백업을 남깁니다.
- **오류 기록**: 오류를 기기 안에만 기록하고, 사용자가 직접 골라 개발자에게 보낼 수 있습니다.
- **비밀번호 생성기, 즐겨찾기, 태그, 템플릿**, 자동 잠금, 테마·글꼴 설정

## 지원 환경

- Android 8.0(API 26) 이상 (패스키는 Android 14 이상)
- iOS 17 이상 개발 검증용 작업 브랜치가 있습니다. Simulator 비밀번호 자동완성을 검증하며, iOS 시스템 패스키·실기기 공식 지원 및 App Store 출시는 보류합니다. [iOS 개발 검증 스펙](docs/specs/021-ios-development/spec.md)

## 사용법

1. **시작**: 처음 실행하면 앱 소개가 나옵니다 → "시작하기" → "새 파일 생성" → 파일명과 PIN 입력(PIN은 4~20자, 문자·특수문자 허용). PIN 없이 만들 수도 있습니다.
2. **계정 추가**: 하단 '+' 버튼 → 웹사이트/앱 선택 또는 직접 입력 → 필드 편집
3. **자동완성 켜기**: Android 설정 → 자동완성 서비스 → KIYO 선택
4. **자동완성 사용**: 로그인 화면에서 필드 선택 → KIYO 제안 → PIN 또는 생체인증 → 자동 채우기
5. **내보내기·가져오기**: 설정에서 볼트를 내보내기 비밀번호(12~20자)로 암호화한 파일로 저장하고, 다시 가져올 수 있습니다.
6. **자동 백업**: 설정 → 자동 백업 켬 → 자동백업 비밀번호 설정 → 폴더 선택. 복원할 때는 PIN과 자동백업 비밀번호가 모두 필요합니다.

## 보안

자세한 위협 모델과 요구사항은 [docs/specs/security.md](docs/specs/security.md)에 있습니다.

- **볼트 키**: PBKDF2-HMAC-SHA256(100,000회, 볼트별 16바이트 salt) → AES-GCM 256비트. 키는 메모리에만 두고 PIN은 저장하지 않습니다.
- **내보내기 파일**: 내보내기 비밀번호(12~20자)로 암호화합니다(PBKDF2 600,000회).
- **자동백업 파일**: PIN + 자동백업 비밀번호로 암호화합니다(PBKDF2 600,000회). 키와 비밀번호는 Android Keystore로 감싸 기기에만 보관합니다.
- **Android Keystore**: 자동완성용 키와 생체인증용 키를 분리하고, 생체인증은 STRONG만 허용합니다.
- **클립보드**: 복사한 값은 민감 데이터로 표시하고(Android 13+), 30초 뒤 또는 잠금 시 지웁니다.
- **화면 보호**: `FLAG_SECURE`로 스크린샷, 화면 녹화, 최근 앱 썸네일을 막습니다.
- **백업 제외**: Android 자동 백업과 기기 간 이전에서 앱 데이터를 제외합니다.
- **범위 밖**: 루팅이나 악성코드로 앱 권한의 코드를 실행할 수 있는 공격자는 막지 못합니다.

보안 취약점은 공개 이슈 대신 GitHub의 [비공개 취약점 신고(Security Advisories)](https://github.com/chansoo1280/KIYO/security/advisories/new)로 알려 주세요.

## 기술 스택

| 영역 | 기술 |
|------|------|
| 프론트엔드 | React 19, TypeScript, Vite, Tailwind CSS 4, Zustand 5, React Router 7 |
| 네이티브 브리지 | Capacitor 8 (Android) |
| 로컬 저장 | Dexie.js (IndexedDB), 볼트 전체를 암호화한 JSON |
| 암호화 | Web Crypto API (PBKDF2, AES-GCM) |
| Android 네이티브 | Kotlin, AutofillService, Android Keystore |
| 테스트 | Vitest, Playwright, Robolectric, Espresso, UI Automator, Stryker(뮤테이션) |

## 개발 환경 설정

필요한 것: Node.js 22, Android Studio, JDK 21 (CI와 같은 버전)

```bash
npm install
npm run dev        # 웹 프리뷰
npm run lint
npm run check      # 타입 체크 + 단위/통합 테스트
```

## 빌드

```bash
npm run android:build         # 웹 빌드 + Capacitor 동기화 + 디버그 APK
npm run android:run           # 디버그 APK를 기기에 설치·실행
npm run android:open          # Android Studio 열기
```

iOS 개발: macOS + Xcode 26 이상에서 `npm run ios:build` → `npm run ios:open`. 무료 Simulator 테스트와 시스템 기능의 별도 실기기·서명 제한은 [iOS 개발 검증 스펙](docs/specs/021-ios-development/spec.md)을 참고합니다.

Android 코드를 바꾼 뒤에는 `npx cap sync android`가 필요합니다(위 명령은 자동으로 실행).

## 테스트

```bash
npm run test             # 단위/통합 (Vitest)
npm run test:e2e         # 웹 E2E (Playwright)
npm run test:all         # check + 웹 E2E
npm run test:mutation    # 뮤테이션 테스트 (Stryker)
```

Android 에뮬레이터 E2E(자동완성, 생체인증, 자동저장)는 `npm run test:e2e:android`, `test:e2e:biometric`, `test:e2e:autosave`로 실행하고, 빌드를 건너뛰려면 `:fast`를 붙입니다. 이 E2E와 패스키 E2E는 `master` 대상 PR에서만 CI가 자동 실행합니다. 테스트 규칙은 [docs/specs/testing.md](docs/specs/testing.md)를 따릅니다.

## 문서

| 문서 | 내용 |
|------|------|
| [CONSTITUTION.md](CONSTITUTION.md) | 프로젝트 원칙과 구조 규칙 |
| [docs/specs/](docs/specs) | 기능·보안·데이터 구조·UX 스펙 (현재 동작의 기준) |
| [docs/specs/workflow.md](docs/specs/workflow.md) | 브랜치, PR, 릴리스 규칙 |
| [docs/plans/](docs/plans) | 구현 계획 |
| [docs/decisions/](docs/decisions) | 설계 결정 기록 |
| [docs/reviews/](docs/reviews) | 감사·검토 보고서 |
| [docs/GLOSSARY.md](docs/GLOSSARY.md) | 용어 사전 |
| [docs/STRATEGY.md](docs/STRATEGY.md) | 제품 전략과 설계 경계 |
| [개인정보처리방침](https://chansoo1280.github.io/KIYO/privacy/) | 원본: `site/privacy/index.html` |

## 기여하기

1. 최신 `dev`에서 작업 브랜치를 만듭니다(`feat/*`, `fix/*`, `docs/*`, `chore/*`).
2. 새 기능이나 사용자에게 보이는 동작 변경은 spec-kit 절차(`/speckit-specify` → … → `/speckit-implement`)를 따릅니다.
3. 머지 전에 `npm run check`와 `npm run lint`를 통과시킵니다.
4. `dev`를 대상으로 PR을 엽니다. `master`에는 직접 PR을 올리지 않습니다(릴리스 제외).

브랜치, 병합, 릴리스 규칙의 전체 내용은 [docs/specs/workflow.md](docs/specs/workflow.md)에 있습니다.

## 로드맵

- Google Play 배포(진행 중), F-Droid 배포
- 웹뷰/브라우저 자동완성 확대
- 데이터 가져오기/내보내기 포맷 표준화(CSV, Bitwarden JSON)
- 다국어(영어, 일본어), 접근성(TalkBack) 개선
- iOS 지원

## 라이선스

[MIT](LICENSE)
