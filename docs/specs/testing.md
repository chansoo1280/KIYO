# 테스트

테스트 종류와 위치, 변경별로 필요한 테스트, 가짜 테스트를 걸러내는 규칙을 정한다. 헌법 §10에 따라 테스트 도구나 규칙을 바꾸는 PR은 같은 PR에서 이 문서를 고친다.

## 테스트 종류

| 종류 | 도구 | 위치 | 실행 | CI |
|------|------|------|------|----|
| 단위 | Vitest (jsdom) | `src/**/*.test.ts`, `src/**/*.test.tsx` (대상 파일 옆) | `npm run test` (unit 프로젝트) | 모든 PR (`test` 잡) |
| 통합 | Vitest (jsdom, `fake-indexeddb`, Web Crypto). 저장·암호화 모듈을 mock 없이 함께 돌린다 | `src/**/*.integration.test.ts` | `npm run test` (integration 프로젝트) | 모든 PR (`test` 잡) |
| 웹 E2E | Playwright (Chromium) | `e2e/specs/functional/NN-<흐름>.spec.ts`, 시드 검증 `e2e/specs/virtualization/seed-verification.spec.ts`, 페이지 객체 `e2e/pages/`, 도구 `e2e/utils/`, `e2e/fixtures/`, 디버그 훅 타입 `e2e/types/` | `npm run test:e2e` | 모든 PR (`e2e-web` 잡) |
| 가상화 성능 측정 | Playwright (Chromium), 시드한 IndexedDB를 storage state로 재사용 | `e2e/specs/virtualization/`, `e2e/specs/setup/`, 설정 `e2e/playwright.virtualization.config.ts` | `npm run test:e2e:virtualization` (결과 `e2e-results/`) | 측정용이라 CI에서 돌리지 않는다 |
| Android 단위 | JUnit, Robolectric, mockk | `android/app/src/test/java/io/github/chansoo1280/kiyo/` | `./gradlew testDebugUnitTest` | 모든 PR (`android` 잡) |
| Android E2E | UI Automator, 에뮬레이터 | `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/` (`<영역>/*E2ETest.kt`, 페이지 객체 `e2e/pageobjects/`, 도구 `e2e/testutil/`) | CI: `scripts/ci/android-e2e.sh`, 로컬: `npm run test:e2e:android`, `test:e2e:biometric`, `test:e2e:autosave`. 아이디 칸 추천은 `UsernameFieldAutofillE2ETest`가 테스트 앱(`autofill-test-host`)의 앱 화면(`ComposeLoginActivity`)과 웹 화면(`WebLoginActivity`, `assets/login-*.html`)으로 본다. 로그인이 아닌 칸에 추천이 안 뜨는지는 같은 클래스가 채팅창 모양 화면(`ChatScreenActivity`)으로 본다. 테스트 앱 아이디 칸은 값을 받는 입력칸이라, 값을 받지 않는 네이버 앱 아이디 칸과는 다르다. 진단 기록은 디버그 빌드에서 `adb logcat -d -s ViewNodeTraversal KiyoAutofillService FieldDetector FieldScorer`로 받는다 | `master` 대상 PR, 수동 실행 (`android-e2e` 워크플로, 잡 a: 자동완성·생체인증, 잡 b: 그 밖). 릴리스와 같은 R8 난독화 빌드로 돈다([workflow.md](workflow.md) "난독화 빌드 e2e") |

- 공통 설정은 `src/test/`(`unit.setup.ts`, `integration.setup.ts`, `common.setup.ts`, `fixtures/`)에 둔다. Vitest는 `globals: true`.
- `npm run check`(= typecheck + test)는 커밋 전에 돌린다.
- 웹 E2E는 사용자 중심 셀렉터(`getByRole`, `getByLabel`, `data-testid`)만 쓴다. 클래스 조합 셀렉터는 lint로 막는다.
- 시간에 따라 달라지는 동작(자동 잠금, 클립보드 지우기)은 가짜 시계로 테스트한다(Vitest `vi.useFakeTimers`, Playwright `page.clock.install()`).

## 변경별로 필요한 테스트

| 변경 | 필요한 테스트 |
|------|---------------|
| 암호화, 키, PIN, 인증 (헌법 §5, `security.md`) | 단위 + 통합 테스트 필수. 잘못된 PIN, 손상된 데이터 같은 실패 경우도 포함 |
| 저장 형식, 스키마, 마이그레이션 (`data-structure.md`) | 통합 테스트 필수. 이전 버전 파일을 열 수 있는지 포함 |
| 화면 흐름, 사용자에게 보이는 동작 (`ux.md`) | 해당 흐름의 웹 E2E 추가 또는 수정 |
| Android 네이티브 (자동완성, 생체인증, 백업, Keystore) | Android 단위 테스트, 기기 동작이 걸리면 Android E2E |
| 버그 수정 | 고치기 전에 실패하고 고친 뒤 통과하는 테스트 하나 이상 |
| 리팩터링 | 동작이 같으므로 기존 테스트 통과로 충분. 테스트를 고쳐야 했다면 이유를 PR 설명에 적는다 |
| 문서, CI, 스타일만 | 없음 |

## 가짜 테스트 걸러내기

CI가 통과해도 테스트가 실제로 아무것도 확인하지 않으면 의미가 없다. 아래 세 겹으로 걸러낸다.

### 1. 매 PR: lint (`npm run lint`, CI `test` 잡)

`eslint.config.js`에서 테스트 파일에만 적용한다.

| 대상 | 플러그인 | 규칙 |
|------|----------|------|
| `src/**/*.test.{ts,tsx}` | `@vitest/eslint-plugin` | `expect-expect`(단언 없는 테스트 금지), `no-disabled-tests`(`.skip`), `no-focused-tests`(`.only`), `valid-expect` |
| `e2e/**/*.spec.ts` | `eslint-plugin-playwright` | `expect-expect`, `no-skipped-test`, `no-focused-test`, `missing-playwright-await`, `valid-expect` |

- 웹 E2E 페이지 객체의 `expect...()` 메서드(예: `expectTemplateCount`)는 안에서 `expect`를 부르므로 단언으로 인정한다(`assertFunctionPatterns: ['^expect[A-Z]']`). 이런 메서드는 반드시 안에서 실제 단언을 해야 한다.
- Playwright는 CI에서 `forbidOnly`가 켜져 있다.

### 2. 테스트를 추가·수정하는 PR: 깨뜨려 보기

- 새 테스트는 대상 코드를 일부러 틀리게 바꿨을 때 실패하는지 한 번 확인한다. 실패하지 않으면 그 테스트는 아무것도 확인하지 않는 것이다.
- 다음은 가짜 테스트로 보고 고친다.
  - 검사 대상 모듈 자체를 mock 해서 mock 결과만 확인하는 테스트
  - "함수가 호출됐다"만 보고 결과나 상태를 보지 않는 테스트
  - `try/catch`로 실패를 삼키는 테스트, 항상 참인 단언(`expect(true).toBe(true)` 등)
  - 스냅숏만 있고 의미 있는 값을 확인하지 않는 테스트
- 테스트를 지우거나, 건너뛰게 하거나, 기준을 낮춰서 통과시키지 않는다.

### 3. 릴리스 전: 테스트 감사

`docs/specs/workflow.md` 릴리스 1단계에서 최신 `dev`로 한다.

- **변이 테스트**: `npm run test:mutation`(Stryker, `stryker.config.json`). 코드를 자동으로 조금씩 바꿔 보고 테스트가 잡는지 본다. 잡지 못한 변이(Survived)와 아무 테스트도 실행하지 않는 코드(NoCoverage)가 약한 곳이다.
  - 대상: `src/crypto/`, `src/persistence/`, `src/store/` (테스트 파일 제외)
  - 오래 걸려서 CI에 넣지 않고 수동 실행한다. 결과 HTML은 `reports/mutation/`에 생기며 커밋하지 않는다. 특정 파일만 보려면 `npx stryker run --mutate <파일>`.
  - 점수는 기준으로 쓰지 않는다. 화면 색상·문구 같은 표시용 상수의 변이는 잡음이므로 무시하고, 로직(조건, 경계값, 오류 처리)의 변이만 본다.
  - 화면 색상처럼 테스트로 확인할 대상이 아닌 상수는 `// Stryker disable all: <사유>` ... `// Stryker restore all`로 감싸 제외한다(헌법 §3의 도구 지시 주석, 사유 필수). 예: `src/crypto/pinStrength.ts`의 `STRENGTH_COLORS`.
  - 결과가 원래 코드와 같아지는 변이(동등 변이, 예: 빈 문자열이면 어차피 0점인데 빈 문자열 검사를 없애는 변이)는 남아도 고치지 않는다.
- **커버리지**: `npx vitest run --coverage`(`@vitest/coverage-v8`)로 위 모듈의 테스트되지 않은 분기를 찾는다. 숫자는 기준으로 쓰지 않는다.
- **Android 테스트**: 자동 도구 없이 2번 기준으로 훑는다.
- 결과는 `docs/reviews/YYYY-MM-DD-<감사 이름>.md`로 남긴다(예: `2026-12-04-mutation-audit.md`). 가짜·약한 테스트는 `dev` 대상 PR로 고치거나 GitHub 이슈로 남긴다.

## 실패와 불안정한 테스트

- 코드 문제로 실패하면 고친다.
- 환경 문제나 일시적인 오류로 보이면 로그로 원인을 확인한 뒤 실패한 잡만 다시 실행한다.
- 코드 변경 없이 성공과 실패를 오가는 테스트(flaky)는 무시하지 않고 GitHub 이슈로 남겨 따로 고친다. 재시도(`retries`)를 늘려 감추지 않는다(웹 E2E는 CI에서 1회만 재시도).
