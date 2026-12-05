# KIYO

**Offline-first account information manager app.**

KIYO는 오프라인에서 작동하는 계정정보 관리앱입니다. 사용자의 계정정보(비밀번호, 로그인 계정 등)를 로컬에만 저장합니다. 네트워크 권한이 없고 클라우드 동기화도 없습니다.

## Features

- **로컬 암호화 저장** - PBKDF2(100,000회) + AES-GCM으로 PIN 기반 데이터 암호화
- **오프라인 퍼스트** - 네트워크 권한 없음, 클라우드 동기화 없음, 모든 데이터 로컬 저장
- **다중 데이터 파일 (Files-only Vault)** - 여러 암호화된 볼트 생성/가져오기/백업/복원 지원
- **비밀번호 생성기** - 길이, 문자 종류 커스터마이징 가능한 안전한 비밀번호 생성
- **즐겨찾기·태그·템플릿** - 계정 분류와 자주 쓰는 필드 템플릿 관리
- **자동 잠금 (Auto-lock)** - `none` / `1m` / `10m` / `30m` 4단계 설정
- **자동완성 및 계정 매칭(Autofill)** - Android AutofillService(API 26+)로 앱/웹 로그인 폼을 자동 채우고, 도메인과 앱 패키지명으로 계정을 자동 매칭
- **생체인증 로그인 (Biometric Unlock)** - 지문/얼굴 인증으로 볼트 잠금 해제
- **자동 백업 (Auto-backup)** - 고른 폴더에 저장할 때마다 백업. 백업 파일은 PIN + 자동백업 비밀번호(PBKDF2 600,000회)로 암호화

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Zustand 5, React Router 7 |
| Native Bridge | Capacitor 8 (Android) |
| Local DB | Dexie.js (IndexedDB) — `files` 테이블만, 볼트 전체 암호화 JSON |
| App Settings | Zustand → localStorage persist |
| Crypto | Web Crypto API (PBKDF2 + AES-GCM) |
| Android Native | Kotlin, AutofillService, SQLiteOpenHelper, Android Keystore, DataStore, SharedPreferences |
| Testing | Vitest, Playwright, Robolectric + Espresso |

## Security

- **키 파생**: PBKDF2-HMAC-SHA256, 100,000회 반복, 16바이트 랜덤 솔트
- **데이터 암호화**: AES-GCM 256비트, 12바이트 IV, 인증 태그 내장
- **암호화 단위**: 볼트 전체를 단일 AES-GCM 블롭으로 암호화 (파일 단위)
- **키 관리**: `cryptoKey`는 메모리에만 보관 (디스크 미Persist)
- **Android Keystore**: `kiyo_master_key`(autofill DB)와 `kiyo_secure_master_key`(biometric vault) 완전 분리, 생체인증 STRONG만 허용
- **자동 잠금**: 키 상실 시 즉시 잠금
- **자동백업 파일**: PIN + 자동백업 비밀번호로 만든 키(PBKDF2 600,000회)로 암호화. 키와 비밀번호는 Android Keystore로 감싸 기기에만 보관
- **클립보드**: 복사한 값은 민감 데이터로 표시(Android 13+), 30초 뒤 또는 잠금 시 삭제
- **화면 보호**: `FLAG_SECURE`로 스크린샷·화면 녹화·최근 앱 썸네일 차단
- **백업 제외**: 앱 데이터는 Android 자동 백업과 기기 간 이전에서 제외

## Installation

### Prerequisites

- Node.js 20+
- Android Studio (Android 빌드용)
- JDK 17+

### Development

```bash
# 의존성 설치
npm install

# 개발 서버 (웹 프리뷰)
npm run dev

# 타입 체크 + 테스트
npm run check

# 단위/통합 테스트만
npm run test
```

### Android Build

```bash
# 웹 빌드 + Capacitor 동기화 + 디버그 APK 빌드
npm run android:build

# Android Studio 열기
npm run android:open

# 디버그 APK 빌드 후 기기에 설치/실행
npm run android:run
```

### Release Build (스토어 업로드용)

1. 업로드 키 생성 (최초 1회, 키와 비밀번호는 안전한 곳에 따로 백업):
   ```bash
   keytool -genkeypair -v -keystore android/kiyo-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
2. `android/keystore.properties.example`을 `android/keystore.properties`로 복사하고 값을 채웁니다.
   CI에서는 파일 대신 환경변수 `KIYO_KEYSTORE_FILE`, `KIYO_KEYSTORE_PASSWORD`, `KIYO_KEY_ALIAS`, `KIYO_KEY_PASSWORD`를 씁니다.
3. 빌드:
   ```bash
   npm run android:release        # AAB → android/app/build/outputs/bundle/release/
   npm run android:release:apk    # 서명된 APK (실기기 테스트용)
   ```

- `versionName`은 `package.json`의 `version`을 그대로 씁니다.
- `versionCode`는 업로드마다 올려야 하며 `KIYO_VERSION_CODE` 환경변수로 지정합니다 (기본값 1).
- 릴리스 빌드는 R8(코드 축소/난독화)이 켜져 있으므로, 업로드 전 실기기에서 자동완성·생체인증·파일 가져오기를 확인하세요.
- Play Console에서는 Play App Signing을 사용하고, 위 키는 업로드 키로 등록합니다.

### E2E Tests

```bash
# React E2E (Playwright)
npm run test:e2e

# Autofill E2E (emulator required)
npm run test:e2e:android
npm run test:e2e:android:fast

# Biometric Unlock E2E (emulator required)
npm run test:e2e:biometric
npm run test:e2e:biometric:fast

# Autosave E2E (emulator required)
npm run test:e2e:autosave
npm run test:e2e:autosave:fast
```

## Usage

1. **초기 설정**: 앱 실행 → "새 파일 만들기" → 파일명 입력 → PIN 설정 (4~6자리)
2. **계정 추가**: 하단 '+' 버튼 → 웹사이트/앱 선택 또는 직접 입력 → 필드 커스터마이징
3. **자동완성 활성화**: Android 설정 → 자동완성 서비스 → KIYO 선택 → 권한 허용
4. **사용**: 앱/웹 로그인 화면에서 필드 포커스 → KIYO 제안 표시 → PIN/생체인증으로 잠금 해제 → 자동 채우기
5. **백업/복원**: 설정 → 데이터 백업 (PIN 입력) → 암호화된 JSON 파일 저장/가져오기
6. **자동 백업**: 설정 → 자동 백업 켬 → 자동백업 비밀번호 설정 → 폴더 선택 → 계정 생성/변경 시 자동 백업. 복원할 때는 PIN과 자동백업 비밀번호를 함께 입력

## Development Status

### Implemented ✅

- React + Capacitor 하이브리드 앱 구조
- PBKDF2 + AES-GCM 암호화/복호화 (React Vault)
- Files-only Vault: 단일 암호화 JSON 파일 소스 오브 트루스
- 다중 데이터 파일 생성/열기/백업/가져오기
- PIN 기반 인증 및 세션 관리
- Android AutofillService (API 26+) - 필드 탐지, 도메인/패키지 매칭, FillResponse
- Capacitor 플러그인 브리지 (KiyoAutofill, KiyoSecureKey, KiyoFile, KiyoClipboard, KiyoBackupSecret)
- IndexedDB (Dexie) 로컬 데이터베이스 (`files` 테이블, 볼트 전체 암호화 JSON)
- 계정 CRUD, 즐겨찾기, 태그, 템플릿
- 비밀번호 생성기
- 테마/폰트/자동잠금 설정
- 단위/통합 테스트 (Vitest)
- 자동 완성 필드 탐지/점수/매칭 단위 테스트
- KiyoAutofillPlugin 스모크 테스트
- 자동 백업 (Auto-backup) 트리거 및 로그
- 에러 타입 분할 (FileStorageError by concern)
- 용어 사전 (GLOSSARY.md)
- APP_VERSION 상수 (package.json 기반)

### In Progress 🚧

- 앱스토어 배포준비

### Planned 📋

- iOS 지원 (iOS Password AutoFill + Secure Enclave, 볼트 관리)
- 자동완성 저장 UI (SaveInfo) 개선
- 웹뷰/브라우저 자동완성 지원 확대
- 데이터 내보내기/가져오기 포맷 표준화 (CSV, Bitwarden JSON)
- 다국어 지원 (영어, 일본어)
- 접근성 개선 (TalkBack)
- F-Droid 및 Google Play Store 배포 준비

## License

MIT License - see [LICENSE](LICENSE) for details.

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

> **Note**: Android 변경 후 `npx cap sync android` 필수. `npm run check` (typecheck + test) 통과 필수.

## Links

- [Capacitor Documentation](https://capacitorjs.com/docs)
- [Android AutofillService Guide](https://developer.android.com/guide/topics/text/autofill-services)
- [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API)
- [Dexie.js Documentation](https://dexie.org/)
- [GLOSSARY.md](docs/GLOSSARY.md) — 프로젝트 캐노니컬 용어 사전
- [STRATEGY.md](docs/STRATEGY.md) — KIYO 제품 전략 및 설계 경계
- [개인정보처리방침](https://chansoo1280.github.io/KIYO/privacy/) — 원본: `site/privacy/index.html`