# KIYO

**오프라인 계정정보 관리 앱 (Android)**

KIYO는 비밀번호와 로그인 계정을 기기 안에만 저장하는 Android 앱입니다. 네트워크 권한이 없고 클라우드 동기화도 없습니다. 데이터는 PIN으로 만든 키로 암호화되어 기기에 남습니다.

> 상태: 출시 준비 중입니다(Google Play 배포 전). 현재 버전은 `package.json`의 `version`을 따릅니다.

## 목차

- [주요 기능](#주요-기능)
- [지원 환경](#지원-환경)
- [사용법](#사용법)
- [보안](#보안)
- [기술 스택](#기술-스택)
- [개발 환경 설정](#개발-환경-설정)
- [빌드](#빌드)
- [테스트](#테스트)
- [문서](#문서)
- [기여하기](#기여하기)
- [로드맵](#로드맵)
- [라이선스](#라이선스)

## 주요 기능

- **로컬 암호화 저장**: PBKDF2 + AES-GCM으로 볼트 전체를 암호화합니다. PIN 없는 평문 볼트도 만들 수 있습니다(자동백업 대상 아님).
- **오프라인 퍼스트**: 네트워크 권한과 클라우드 동기화가 없습니다.
- **여러 볼트**: 볼트(암호화 파일)를 여러 개 만들고 가져오기·내보내기·백업·복원할 수 있습니다.
- **자동완성**: Android AutofillService(API 26+)로 앱·웹 로그인 폼을 채우고, 도메인과 앱 패키지명으로 계정을 맞춥니다.
- **생체인증 잠금 해제**: 지문·얼굴(STRONG)로 볼트를 엽니다.
- **자동 백업**: 고른 폴더에 저장할 때마다 암호화된 백업을 남깁니다.
- **비밀번호 생성기, 즐겨찾기, 태그, 템플릿**, 자동 잠금, 테마·글꼴 설정

## 지원 환경

- Android 8.0(API 26) 이상
- iOS는 지원하지 않습니다

## 사용법

1. **시작**: 앱 실행 → "새 파일 만들기" → 파일명과 PIN 입력(PIN은 4~20자, 문자·특수문자 허용)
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
| 테스트 | Vitest, Playwright, Robolectric, Espresso, Stryker(뮤테이션) |

## 개발 환경 설정

필요한 것: Node.js 20 이상, Android Studio, JDK 17 이상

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

Android 코드를 바꾼 뒤에는 `npx cap sync android`가 필요합니다(위 명령은 자동으로 실행).

### 릴리스 빌드

1. 업로드 키를 만듭니다(최초 1회, 키와 비밀번호는 안전한 곳에 따로 백업).
   ```bash
   keytool -genkeypair -v -keystore android/kiyo-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
2. `android/keystore.properties.example`을 `android/keystore.properties`로 복사해 값을 채웁니다. CI에서는 환경변수 `KIYO_KEYSTORE_FILE`, `KIYO_KEYSTORE_PASSWORD`, `KIYO_KEY_ALIAS`, `KIYO_KEY_PASSWORD`를 씁니다.
3. 빌드합니다.
   ```bash
   npm run android:release       # AAB → android/app/build/outputs/bundle/release/
   npm run android:release:apk   # 서명된 APK (실기기 테스트용)
   ```

- `versionName`은 `package.json`의 `version`을 씁니다. `versionCode`는 업로드마다 올려야 하며 `KIYO_VERSION_CODE` 환경변수로 지정합니다(기본 1).
- 릴리스 빌드는 R8 난독화가 켜져 있으므로 업로드 전에 실기기에서 자동완성, 생체인증, 파일 가져오기를 확인하세요.
- Play Console에서는 Play App Signing을 쓰고 위 키를 업로드 키로 등록합니다.

## 테스트

```bash
npm run test             # 단위/통합 (Vitest)
npm run test:e2e         # 웹 E2E (Playwright)
npm run test:all         # check + 웹 E2E
npm run test:mutation    # 뮤테이션 테스트 (Stryker)
```

Android 에뮬레이터 E2E(자동완성, 생체인증, 자동저장)는 `npm run test:e2e:android`, `test:e2e:biometric`, `test:e2e:autosave`로 실행하고, 빌드를 건너뛰려면 `:fast`를 붙입니다. 이 E2E는 `master` 대상 PR에서만 CI가 자동 실행합니다. 테스트 규칙은 [docs/specs/testing.md](docs/specs/testing.md)를 따릅니다.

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
- 자동완성 저장 UI(SaveInfo) 개선, 웹뷰/브라우저 자동완성 확대
- 데이터 가져오기/내보내기 포맷 표준화(CSV, Bitwarden JSON)
- 다국어(영어, 일본어), 접근성(TalkBack) 개선
- iOS 지원

## 라이선스

[MIT](LICENSE)
