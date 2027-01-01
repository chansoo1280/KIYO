# 개발 작업 흐름

브랜치, PR, 병합, 릴리스, 버전 규칙을 정한다. 헌법 §7·§10에 따라 이 흐름을 바꾸는 PR은 같은 PR에서 이 문서를 고친다.

## 브랜치

| 브랜치 | 역할 | 보호 |
|--------|------|------|
| `master` | 릴리스된 코드. 기본 브랜치 | 승인 리뷰 1개 필수. 관리자 우회 가능. 선형 기록 요구는 쓰지 않는다(릴리스를 merge commit으로 넣기 위해) |
| `dev` | 개발 통합 브랜치. 모든 작업 PR의 대상 | 필수 CI(`test`, `e2e-web`, `android`) 통과. 코드가 바뀌는 변경은 PR로만 넣는다. 문서만 바꾸는 변경은 바로 커밋한다(아래 "PR") |
| 작업 브랜치 | 기능·수정 하나 | `feat/*`, `fix/*`, `docs/*`, `chore/*` 또는 Claude 세션의 `claude/*` |
| `hotfix/*` | 릴리스된 버전의 긴급 수정. `master`에서 만든다 | 아래 "긴급 수정" |

- 작업 브랜치는 항상 최신 `dev`에서 만든다(`hotfix/*`만 예외).
- 작업 브랜치의 PR이 병합된 뒤 같은 브랜치에서 다시 일하면, 최신 `dev`에서 브랜치를 새로 만든다.

## 기능 개발 절차 (spec-kit)

### 언제 따르나

| 변경 | spec-kit 절차 |
|------|---------------|
| 새 기능, 사용자가 보는 동작이 바뀌는 변경, 보안·저장 형식(헌법 §5, `data-structure.md`)을 바꾸는 변경 | 필수 |
| 버그 수정, 문구·스타일 수정, 리팩터링, 테스트·CI·문서만 바꾸는 변경 | 생략. PR 설명(문서만 바꾸면 커밋 메시지)에 목적과 범위를 적는다 |

판단이 애매하면 절차를 따른다.

### 단계

| 단계 | 명령 | 결과물 (`docs/specs/NNN-<기능>/`) |
|------|------|-----------------------------------|
| 1. 명세 | `/speckit-specify` | `spec.md`: 무엇을, 왜 (구현 방법 없이) |
| 2. 명확화 | `/speckit-clarify` | `spec.md`의 미결 사항 정리. 열린 질문이 있으면 필수 |
| 3. 계획 | `/speckit-plan` | `plan.md`(+ `research.md`, `data-model.md` 등). 헌법 점검(Constitution Check) 통과 필수 |
| 4. 작업 분해 | `/speckit-tasks` | `tasks.md` |
| 5. 일관성 점검 | `/speckit-analyze` | 결과는 대화로 확인, 문제는 위 문서에 반영 |
| 6. 구현 | `/speckit-implement` | 코드, 테스트. `tasks.md` 체크 |
| 7. 남은 작업 점검 | `/speckit-converge` | 빠진 작업을 `tasks.md`에 추가하고 6단계로 돌아감 |

- 사용자 확인: 1·2단계 뒤(`spec.md`)와 3단계 뒤(`plan.md`)에 사용자가 확인한 다음 넘어간다.
- `/speckit-checklist`는 필요할 때 쓴다(선택).
- 헌법은 루트 `CONSTITUTION.md`가 원본이다. `/speckit-constitution`으로 `.specify/memory/constitution.md`를 덮어쓰지 않는다.

### 브랜치와 PR

- 기능 하나 = 기능 폴더 하나 = 작업 브랜치 하나. 브랜치는 최신 `dev`에서 만든다.
- `spec.md`, `plan.md`, `tasks.md`는 문서만 바뀌므로 구현 전에 `dev`에 바로 커밋한다. 구현하면서 고친 내용과 `tasks.md` 체크는 구현 PR에 함께 넣는다.
- 기능이 커서 PR을 나누면 각 PR에 그 PR의 `tasks.md` 체크와 문서 수정을 함께 넣는다.
- 구현이 끝나면 확정된 내용을 필수 스펙 문서(`security.md`, `data-structure.md`, `ux.md`, `<기능>.md`)에 반영한다(헌법 §10·§11). 기능 폴더는 기록으로 남긴다.

## PR

- 코드가 바뀌는 변경(코드, 설정, 스크립트, 테스트, CI, 의존성)은 `dev`를 대상으로 한 PR로 들어간다.
- 문서만 바꾸는 변경은 PR 없이 `dev`에 바로 커밋한다. 커밋 전에 최신 `dev`를 받고(상태 확인 → pull → 로그 확인), 커밋 메시지는 `docs(<scope>): <한글 제목>` 형식으로 목적과 범위를 적는다. 외부 기여는 문서도 PR로 받는다.
- `master`에는 `dev`에서 올린 릴리스 PR과 긴급 수정(아래 "긴급 수정") PR만 들어간다. `master`에 직접 push 하지 않는다.
- PR 제목은 Conventional Commits 형식(`<type>(<scope>): <한글 제목>`)을 따른다.
- PR 설명에는 변경 목적과 주요 변경 사항을 적는다.
- **코드와 함께 바뀌는 문서는 그 코드 PR에 함께 넣는다.**
- 바뀐 영역의 필수 스펙 문서(헌법 §10)는 같은 PR에서 고친다. 문서와 구현이 다르다는 걸 발견하면 구현을 기준으로 문서를 고친다(구현이 틀렸다면 코드 수정 PR에서 함께).

### PR 전 확인

| 확인 | 실행 위치 | 필수 |
|------|-----------|------|
| `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` | 로컬 + CI `test` 잡(PR 자동) | 필수 |
| 웹 E2E (`npm run test:e2e`, Playwright) 및 PR 기준 대비 시각 회귀 (`npm run test:visual -- --base <commit>`) | CI(PR 자동, `e2e-web` 동일 잡) | 필수 |
| Android 단위 테스트 + release 빌드 | CI `android` 잡(PR 자동) | 필수 |
| Android 에뮬레이터 E2E | `android-e2e` 워크플로. `master` 대상 PR(릴리스)에서만 자동 실행(문서만 바뀐 경우 제외). 새 커밋을 올리면 이전 실행은 취소되고 다시 돈다. `dev` 대상 PR과 push에서는 돌지 않는다 | 릴리스 PR에서 필수 (15~20분). `dev` 대상 PR은 필요할 때 PR 브랜치에서 수동 실행(`workflow_dispatch`) |
| **버그 수정 시 회귀 테스트 포함** (`testing.md` §20: "고치기 전에 실패하고 고친 뒤 통과하는 테스트 하나 이상") | PR 설명/코드 리뷰에서 확인 | **버그 수정 PR만 필수** |

- Android 코드를 바꿨으면 `npx cap sync android`를 실행한다.

### 병합 조건

- 위 표의 필수 확인이 모두 성공해야 병합한다.
- 실패한 채로 병합해야 하는 경우(예: 이 PR과 무관한 실패)는 PR 설명에 실패한 잡과 사유를 적는다.
- 별도 리뷰어는 두지 않는다. `master`의 "승인 리뷰 1개"는 관리자 우회로 넘기며, 병합 결정과 책임은 개발자에게 있다.

### 자동 병합 (`dev` 대상 PR)

- 작업 브랜치 → `dev` PR은 PR을 열 때 자동 병합(merge commit)을 켠다. 필수 CI(`test`, `e2e-web`, `android`)가 모두 통과하면 GitHub가 바로 병합한다.
- 개발자는 자동 병합을 켜 두는 것으로 병합을 맡긴다. 병합 전에 직접 보고 싶은 PR은 자동 병합을 켜지 않거나 Draft로 연다.
- CI가 실패하면 자동 병합되지 않는다. 실패한 채로 병합하는 경우는 자동 병합이 아니라 직접 병합하고, 위 규칙대로 사유를 적는다.
- `master` 대상 PR(릴리스, 긴급 수정)은 자동 병합하지 않는다. 실사용 검토를 마친 뒤 직접 병합한다.
- 필요한 저장소 설정: Settings > General > "Allow auto-merge" 켜기, Settings > Branches에 `dev` 규칙을 만들고 "Require status checks to pass"에 `test`, `e2e-web`, `android`를 지정. GitHub는 필수 확인이 있는 브랜치에서만 자동 병합을 기다린다.

### 로컬과 CI 공용 Linux 검사 환경

- Docker Desktop에서 Linux 컨테이너가 실행 중이어야 한다. 커밋한 후보를 대상으로 `node scripts/ci/run-docker.mjs test` (typecheck, lint, Vitest, build), `node scripts/ci/run-docker.mjs android` (Android 단위 테스트·서명 없는 release/R8 빌드 및 기존 release 보안 검사)를 실행한다. Windows에서도 Node와 Git만으로 호출한다.
- Ubuntu 24.04 기반 Temurin JDK 21과 Node 22 공식 이미지 digest, SDK command-line tools 19.0/Android SDK 36/build-tools 36.0.0(AGP 8.13에서 사용하는 35.0.0도 함께 설치), 저장소의 Gradle wrapper 8.14.3을 공유한다. SDK 플랫폼·platform-tools와 Ubuntu apt 패키지의 세부 revision은 업스트림 갱신 여지가 있으므로 완전한 byte-for-byte 재현성까지 보장하지 않는다.
- CI의 필수 `test`, `android` 잡은 같은 Dockerfile 및 실행 스크립트를 사용하며, 별도의 레지스트리 공개/푸시 없이 CI 이미지 빌드 캐시를 사용한다. GitHub에서는 npm·Gradle 공개 의존성 캐시를 사용한다. 로컬 Docker 볼륨은 npm·Gradle 공개 의존성 캐시 용도로만 사용한다.
- 소스는 현재 커밋의 Git archive로 전달하며 dirty tracked changes는 거절한다. .git, 미추적·ignored 파일, 개인 볼트 및 실제 릴리스 서명 자격증명, 로컬 Android SDK·node_modules는 전달하지 않는다. 빌드 결과는 컨테이너 내부 임시 검사 결과로만 사용하며 실제 서명·배포는 기존 릴리스 방식 그대로 수행한다.
- Windows Robolectric 환경에서 SQLite UPSERT 문법 오류가 난 경우 `node scripts/ci/run-docker.mjs android-sqlite`로 같은 `AutofillUsageTableTest` 5건을 빠르게 확인할 수 있다. 이 비교 테스트는 전체 Android 검사나 E2E를 대신하지 않는다.
- 웹 E2E 및 시각 회귀는 기존 CI, Android 에뮬레이터 테스트는 기존 Linux 러너/API34, iOS는 macOS 러너/Xcode를 유지한다. Docker Linux 단위 테스트 통과만으로 실제 기기 검증을 대체하지 않는다.

### CI 실패 처리

- 코드 문제, 환경 문제, 불안정한 테스트를 다루는 기준은 `docs/specs/testing.md` "실패와 불안정한 테스트"를 따른다.
- 테스트를 지우거나, 건너뛰게 하거나, 기준을 낮춰서 CI를 통과시키지 않는다.

## 테스트

테스트 종류, 변경별로 필요한 테스트, 가짜 테스트를 걸러내는 규칙(lint, 깨뜨려 보기, 릴리스 전 테스트 감사)은 `docs/specs/testing.md`를 따른다.

## 병합

| PR | 방식 | 이유 |
|----|------|------|
| 작업 브랜치 → `dev` | merge commit, CI 통과 시 자동 병합 | 작업 단위 커밋 기록을 남긴다 |
| `dev` → `master` (릴리스) | merge commit (squash 금지) | `master`가 `dev`의 기록을 그대로 이어받아, 릴리스 후 `master`를 `dev`에 다시 이을 필요가 없다 |
| `hotfix/*` → `master`, 이어서 `master` → `dev` | merge commit | 긴급 수정을 `dev`에도 같은 기록으로 반영한다 |

## 릴리스

1. **실사용 검토(웹)**: 최신 `dev`로 `.agents/skills/browser-automation-usability-review` 스킬을 실행해 주요 사용자 흐름을 실제로 써 보며 검토한다.
   - 검토 보고서는 Hermes에서 무료 AI로 작성한다. Claude는 보고서를 쓰지 않고, 보고서의 지적을 코드로 확인하고 분류하는 일만 한다. 무료 AI를 쓸 수 없을 때만 Claude가 작성하고, 그 사실을 보고서와 릴리스 PR 설명에 적는다.
   - 결과는 `docs/reviews/YYYY-MM-DD-browser-automation-usability-review.md`로 남긴다.
   - 지적마다 코드로 확인하고 결함 / 의도된 동작 / 웹 전용으로 나눈다(스킬의 "코드로 확인", "문제 분류" 단계). 확인 결과는 보고서 끝에 "코드 확인 결과" 절로 덧붙인다.
   - 중요도 "높음" 결함은 릴리스 전에 `dev` 대상 PR로 고친다. 이번에 고치지 않기로 한 결함은 릴리스 PR 설명에 이유와 함께 적는다.
   - 같은 때 `docs/specs/testing.md`의 **"릴리스 전: 테스트 감사"**도 한다:
     - **변이 테스트**: `npm run test:mutation`(Stryker) 실행 → `reports/mutation/` HTML 확인
     - **커버리지**: `npx vitest run --coverage`로 `src/crypto/`, `src/persistence/`, `src/store/` 미테스트 분기 확인
     - **Android 테스트**: `testing.md` 2번 기준(깨뜨려 보기)로 훑기
     - **결과 문서화**: `docs/reviews/YYYY-MM-DD-<감사 이름>.md`(예: `2026-12-04-mutation-audit.md`)로 저장
     - 가짜·약한 테스트는 `dev` 대상 PR로 고치거나 GitHub 이슈로 남김
2. `dev` 대상 PR로 `package.json`의 `version`을 릴리스 버전으로 바꾼다(예: `0.2.0-dev.3` → `0.2.0`). 1단계 검토 문서(**브라우저 자동화 사용성 검토 + 테스트 감사 문서**)도 이 PR에 넣는다.
3. `dev` → `master` PR을 올리고, PR에서 자동으로 도는 CI와 `android-e2e`가 모두 통과했는지 확인한다. 일반 앱 패스키는 공식 DAL의 패키지·RP·두 관계별 공개 SHA-256 전체 집합을 자동 비교한다. 변화가 없으면 매 릴리스마다 설치 앱을 재검증할 필요가 없다. 추가·삭제·단독 관계 변화가 발견되면 릴리스를 중단하고 변경된 앱만 공식 Play APK의 현재 서명을 수동 대조한다. 조회 실패·불완전 응답은 변경 없음으로 간주하지 않고 다시 확인한다. 수동 검토 후 비교 기준선과 필요한 경우에만 실제 허용 목록을 수정하고 PR 검사를 다시 실행한다. 확인한 지 150일 이상 지난 목록은 이 PR의 검사에서 실패한다([018](018-passkey/spec.md) FR-N05).
4. **실사용 검토(Android)**: 릴리스 PR 브랜치로 서명된 릴리스 APK를 만들어(`npm run android:release:apk`) 실제 기기에 설치하고, [device-checks.md](device-checks.md)의 "출시 전 필수"를 확인한다. 문제가 있으면 `dev`에서 고친 뒤 3단계부터 다시 한다.
5. 이상이 없으면 merge commit으로 병합한다.
6. 병합 커밋에 `v<버전>` 태그를 달고, `master`에서 서명된 AAB를 빌드한다(아래 "서명된 릴리스 빌드"). Play 테스트 트랙에 올린 뒤 [device-checks.md](device-checks.md)의 "Play에 처음 올린 뒤에만 할 수 있는 것"을 확인하고 공개한다.
7. `dev` 대상 PR로 버전을 다음 개발 버전으로 올린다(예: `0.3.0-dev.1`, 아래 "버전").

### 서명된 릴리스 빌드 (Play 업로드)

공개 테스트용 AAB를 비롯해 Play에 올릴 빌드는 위 PR 검사 결과(동일 후보 커밋)를 확인한다. 별도 릴리스 후보 브랜치에서 빌드할 경우에도 먼저 `python scripts/ci/check-passkey-native-source.py --online`이 통과해야 한다. 실패한 연결과 앱을 확인하고 변경 검토를 완료하기 전에는 공개 테스트용으로도 배포하지 않는다.

1. 업로드 키를 만든다(최초 1회, 키와 비밀번호는 안전한 곳에 따로 백업).
   ```bash
   keytool -genkeypair -v -keystore android/kiyo-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
2. `android/keystore.properties.example`을 `android/keystore.properties`로 복사해 값을 채운다. CI에서는 환경변수 `KIYO_KEYSTORE_FILE`, `KIYO_KEYSTORE_PASSWORD`, `KIYO_KEY_ALIAS`, `KIYO_KEY_PASSWORD`를 쓴다.
3. 빌드한다.
   ```bash
   npm run android:release       # AAB → android/app/build/outputs/bundle/release/
   npm run android:release:apk   # 서명된 APK (실기기 테스트용)
   ```

- `versionName`은 `package.json`의 `version`을 쓴다. `versionCode`는 Play 업로드마다 1씩 올려야 하며 `KIYO_VERSION_CODE` 환경변수로 지정한다(기본 1).
- 웹 빌드는 소스맵을 만들되 번들(APK/AAB)에는 넣지 않고 `release-sourcemaps/<버전>/`으로 옮긴다(git 제외). 오류 기록의 "파일:줄:칸"을 원래 코드 위치로 바꾸는 데 쓰므로, 업로드한 버전의 이 폴더를 압축해 업로드 키와 별도로 보관한다.
- 릴리스 빌드는 R8 난독화가 켜져 있다. `master` 대상 PR의 Android E2E는 이 설정으로 빌드한 앱으로 돈다(아래 "난독화 빌드 e2e"). 그래도 서명된 AAB/APK를 실기기에서 한 번 열어 자동완성, 생체인증, 파일 가져오기를 확인한다(Play 서명, 실제 기기의 생체 센서와 자동완성 화면은 에뮬레이터로 대신할 수 없다).

### 난독화 빌드 e2e

- Gradle 속성 `e2eMinified=true`(`-Pe2eMinified=true` 또는 환경변수 `ORG_GRADLE_PROJECT_e2eMinified=true`)를 주면 `debug` 빌드가 릴리스와 같은 R8 설정(`minifyEnabled`, `shrinkResources`, `proguard-rules.pro`)과 `debuggable false`로 만들어진다. 로그 제거 규칙(`proguard-release-logs.pro`)은 빼는데, 계측 테스트 일부가 `Log.d/i` 줄로 앱 동작을 확인하기 때문이다. `proguard-e2e.pro`는 계측 테스트가 쓰는 디버그 훅과, 테스트 APK가 앱에서 빌려 쓰는 라이브러리(AndroidX, Kotlin, 코루틴, Guava)를 남긴다. 그래서 이 e2e는 앱 자체 코드, Capacitor, SQLCipher의 R8 처리를 확인하고, 그 라이브러리들의 축소는 확인하지 못한다. 테스트 APK는 `proguard-e2e-test.pro`로 줄이지 않는다.
- `android-e2e` 워크플로는 `master` 대상 PR에서 늘 이 빌드로 돈다. 수동 실행은 `build` 입력으로 `minified`(기본)와 `debug`를 고른다. 패스키 E2E(`passkey` 잡)도 같다. `autofill_class`에 클래스 이름을 넣으면 a 잡에서 그 자동완성 테스트만, `none`을 넣으면 생체인증 테스트만 돈다.
- 로그 확인([security.md](security.md) S-7): 난독화 e2e에서는 `scripts/ci/check-release-logs.sh`가 logcat에 `Capacitor/Console`(웹 콘솔) 줄이 없는지 본다. 앱의 `Log.v/d/i` 제거는 CI `android` 잡이 서명 없는 릴리스 APK에서 `scripts/ci/check-release-dex-logs.sh`로 확인한다(그 호출에만 쓰이던 문자열이 dex에 없고, `Log.w` 문자열은 있는지).
- 플러그인이나 리플렉션으로 부르는 클래스를 추가했는데 이 e2e가 실패하면 `proguard-rules.pro`에 keep 규칙을 더한다. `proguard-e2e.pro`에 넣으면 릴리스에는 적용되지 않는다.
- Play Console에서는 Play App Signing을 쓰고 위 키를 업로드 키로 등록한다.
- Windows에서 `npm run android:release`가 `gradlew.bat`을 찾지 못하면 웹 빌드와 `npx cap sync android` 뒤 `android` 폴더에서 Gradle(`gradlew.bat bundleRelease`)을 직접 실행한다.

## 긴급 수정

릴리스된 버전에서 치명적인 문제가 나오면:

1. `master`에서 `hotfix/*` 브랜치를 만들어 고치고, PATCH 버전을 올린다(예: `0.2.0` → `0.2.1`).
2. `master` 대상 PR로 병합하고 `v<버전>` 태그를 단다.
3. 바로 `master`를 `dev`에 merge commit PR로 반영한다.

사용자가 없는 동안에는 쓰지 않고, 일반 릴리스로 고친다.

## 버전

- `package.json`의 `version`이 유일한 기준이다. Android `versionName`은 빌드 때 이 값을 읽는다.
- SemVer를 따른다. 정식 출시 전에는 `0.y.z`를 쓴다.
  - MAJOR: 이전 볼트 파일을 열 수 없게 되는 등 호환이 깨지는 변경, 보안 모델 변경
  - MINOR: 기능 추가. 일반 릴리스는 MINOR를 올린다
  - PATCH: 버그·보안 수정만 있는 릴리스, 긴급 수정
- `dev`에서는 다음 릴리스 버전 뒤에 `-dev.N`을 붙인다(예: `0.2.0-dev.1`). 릴리스 직후 `dev`는 다음 마이너의 `-dev.1`로 올린다.
- Android `versionCode`는 `versionName`과 따로 관리하는 정수다. Play 스토어는 이 값으로 새 빌드를 판단하므로 업로드할 때마다 직전 값보다 1 크게 하고, 한 번 쓴 값은 다시 쓰지 않는다. `-dev.N` 같은 개발 빌드도 스토어 트랙에 올리면 똑같이 올린다.
- `versionCode`는 빌드 환경변수 `KIYO_VERSION_CODE`로 넣는다. 스토어에 올리지 않는 빌드는 기본값 1을 쓴다.
- 스토어에 제출한 `versionCode`는 업로드가 실패했거나 다시 올리는 경우에도 재사용하지 않는다. 다른 빌드를 제출하면 항상 새 번호를 쓴다.
- 스토어에 올린 빌드는 `v<versionName>` 태그 메시지에 `versionCode`를 적어 다음 값을 알 수 있게 한다.
- 태그는 `v<버전>` 형식(예: `v0.2.0`)으로, `master` 병합 커밋에만 단다. 한 번 단 릴리스 태그는 옮기거나 지우지 않는다. 잘못됐으면 다음 PATCH 버전으로 다시 릴리스한다.

## AI로 작업할 때

- 구현 전에 변경 목적과 범위를 정한다(스펙·계획 문서나 PR 설명).
- AI가 만든 결과물에도 위와 같은 검증 기준을 적용한다.
- 검증 결과와 실제 동작을 확인한 뒤 개발자가 병합을 결정한다. `dev` 대상 PR은 필수 CI 통과를 조건으로 자동 병합에 맡길 수 있다(위 "자동 병합").
- 자세한 배경은 `docs/plans/2026-08-24-versioning-strategy.md`를 참고하되, 이 문서와 다르면 이 문서를 따른다.
