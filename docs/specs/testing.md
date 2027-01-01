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
| Android E2E | UI Automator, 에뮬레이터 | `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/` (`<영역>/*E2ETest.kt`, 페이지 객체 `e2e/pageobjects/`, 도구 `e2e/testutil/`) | CI: `scripts/ci/android-e2e.sh`, 로컬: `npm run test:e2e:android`, `test:e2e:biometric`, `test:e2e:autosave`(실행 스크립트 `android/ps1/`). 아이디 칸 추천은 `UsernameFieldAutofillE2ETest`가 테스트 앱(`autofill-test-host`)의 앱 화면(`ComposeLoginActivity`)과 웹 화면(`WebLoginActivity`, `assets/login-*.html`)으로 본다. 로그인이 아닌 칸에 추천이 안 뜨는지는 같은 클래스가 채팅창 모양 화면(`ChatScreenActivity`)으로 본다. 테스트 앱 아이디 칸은 값을 받는 입력칸이라, 값을 받지 않는 네이버 앱 아이디 칸과는 다르다. 키보드 위 추천은 `KeyboardSuggestionE2ETest`가 테스트 앱에 든 테스트용 키보드 셋(추천을 2개 받는 것, 3개 받는 것, 받지 않는 것)로 본다. 최근 사용 순서와 "모두 보기"는 계정 3개인 볼트로 본다. 에뮬레이터에 Gboard가 있으면 밝은 화면과 어두운 화면에서 글자와 아이콘의 명암비도 본다. 삼성 키보드는 에뮬레이터에 없어 실제 기기에서 본다. 계정을 추가·수정·삭제한 뒤 "동기화"를 누르지 않아도 추천이 바뀌는지는 `AutoSyncE2ETest`가 본다(정식 앱 ID, 기기 잠금 없음). Chrome 설정 안내는 `ChromeAutofillGuideE2ETest`가 본다. 켜짐·꺼짐은 Chrome 대신 값을 주는 테스트 앱(`android/e2e/chrome-autofill-stub`)으로 바꾸고, 오래된 Chrome과 Chrome 없음은 에뮬레이터의 Chrome으로 본다. 실제 Chrome의 값 읽기와 설정 화면 열기는 실제 기기에서 본다. 검색과 편집 중 키보드가 올라왔을 때 하단 탭·상태 줄이 숨고 입력칸이 보이는지는 `KeyboardBottomBarE2ETest`가 본다. 다른 자동완성 테스트는 `E2EEnv`가 "키보드 위에 추천 표시"를 끄고 돌려 칸 아래 목록을 본다. 진단 기록은 디버그 빌드에서 `adb logcat -d -s ViewNodeTraversal KiyoAutofillService FieldDetector FieldScorer`로 받는다 | `master` 대상 PR, 수동 실행 (`android-e2e` 워크플로, 잡 a: 자동완성·생체인증, 잡 b: 그 밖). 릴리스와 같은 R8 난독화 빌드로 돈다([workflow.md](workflow.md) "난독화 빌드 e2e") |

- Android E2E를 쓰고 디버깅하는 방법은 `.claude/skills/android-e2e/SKILL.md`에 있다(`.agents/skills/`에도 같은 내용을 둔다. 고칠 때 둘 다 고친다). 셀렉터는 화면에 보이는 문구, 라벨·`aria-label`(역할과 함께) 순으로 고르고, `data-testid`와 `id`는 둘 다로 구분할 수 없을 때와, 지금 어느 화면인지 확인하는 표시(페이지 객체의 마커, 화면마다 하나)에만 쓴다. 버튼·메뉴·결과 메시지는 화면 확인용 예외에 들지 않는다.
- 공통 설정은 `src/test/`(`unit.setup.ts`, `integration.setup.ts`, `common.setup.ts`, `fixtures/`)에 둔다. Vitest는 `globals: true`.
- `npm run check`(= typecheck + test)는 커밋 전에 돌린다.
- 웹 E2E는 사용자 중심 셀렉터(`getByRole`, `getByLabel`, `data-testid`)만 쓴다. 클래스 조합 셀렉터는 lint로 막는다.
- 시간에 따라 달라지는 동작(자동 잠금, 클립보드 지우기)은 가짜 시계로 테스트한다(Vitest `vi.useFakeTimers`, Playwright `page.clock.install()`).

## 브라우저 시각 회귀 (성능·UI 변경 전후)

- `npm run test:visual -- --base <기준 커밋>`: 기준 코드를 별도 임시 Git worktree에 체크아웃·lockfile로 설치하고, **현재 테스트 코드의 동일 사용자 동선**을 기준 앱과 변경 앱에 각각 실행한다. 앱 서버는 서로 동시에 사용하지 않는다. 실제 기준 코드를 먼저 캡처하며 candidate에서 `--update-snapshots=none`을 강제해 자동 기준 갱신하지 않는다.
- `playwright.visual.config.ts`의 Chromium, 동일 실행 환경·한국어 locale·Asia/Seoul·DPR 1·고정된 시각·감소된 모션과 384×796 / 320×568 뷰포트를 사용한다. 별도 wide drag 표본은 820×1100이다. 동일 브라우저가 두 버전 모두의 렌더링을 담당한다. CI는 한국어 글꼴을 설치한다. 네이티브에서만 보이는 웹 설정은 합성 플러그인 응답으로 그리되 실제 Android/iOS 기능 검증이라 표시하지 않는다.
- `e2e/visual/all-pages.spec.ts`: 모든 AppRoutes 화면 템플릿과 대표 변형·폼/모달/상세 패널을 검사한다. 비밀번호 생성기 무작위 값은 RNG를 바꾸거나 덮지 않고 실제 모든 문자 옵션을 끈 결정론적 오류 상태를 캡처한다. 테스트 전용 합성 볼트 이외의 실제 계정·패스키·PIN·클립보드에 접근하지 않는다. 화면에 보이는 문구·역할·입력값으로 조작하고 실제 드래그 슬롯 상태만 계측에 사용한다.
- 실제 픽셀 차이 허용 수 0, 비교 임계값 0.01(YIQ의 미세 색상 반올림 오차만 허용; 측정 근거는 시각 회귀 리뷰), 화면 마스크 없음. 각 캡처 전 visible 검사 및 폰트·프레임 안정화를 사용한다. 기준/변경 상태 파일 목록 불일치도 실패한다. 의도한 디자인 변경은 diff로 검토 대상에 남겨 승인 없이 기준을 바꾸지 않는다. 새로운 화면이 추가되어 기준 코드에 없는 경우 기준 시나리오 실패를 숨기지 않고 별도 리뷰한다.
- `e2e-results/visual/<run>/`: `manifest.json`에 기준/변경 커밋, 작업트리 미커밋 여부, 상태와 캡처 개수가 기록된다. `expected` 원본 기준 이미지, `candidate-captures` 변경 이미지, 각 단계 HTML report·trace 및 실패 시 Playwright actual/expected/diff를 보관한다. 이미지는 git에 넣지 않는다.
- PR CI의 필수 `e2e-web` 잡은 기능 E2E 이후 PR base SHA를 지정하여 동일 비교를 수행한다. 실제 baseline 실패·missing state·픽셀 차이는 잡을 실패시킨다. `visual-regression` GitHub Actions artifact로 7일간 확인한다. push 이벤트에서는 PR 기준이 없으므로 기존 기능 E2E만 수행한다. CI remote 검증 및 리뷰는 push 이후 확인한다.

- 결과의 `gallery/index.html`은 비교기의 실제 실패 상태와 누락/신규 상태만 전/후/diff로 나열한다. 비교 기준을 통과한 상태는 갤러리에서 제외하되 전체 원본은 별도 보관한다. 무변경은 0개로 표시하고, 검사가 완료되지 않았는데 diff가 없으면 같다고 안내하지 않는다. PR CI 요약에서 기준/후보 SHA와 상태 개수 및 공식 GitHub Actions artifact 다운로드 링크를 제공한다. 동일 저장소 PR에서는 별도 최소 권한 댓글 작업이 한 개의 봇 댓글을 신규 작성 또는 갱신한다. 후보 체크아웃/코드 또는 artifact 실행은 하지 않으며 fork, 오래된 SHA 및 글쓰기 권한 부족은 건너뛴다. 이미지 바이너리는 커밋하지 않는다.

### 특정 승인 화면 변경

실제 화면 차이를 의도적으로 허용해야 할 때 기준 화면을 후보로 자동 갱신하지 않는다. 2027-01-01 승인된 PIN 오류 입력란 초기화는 PR #221의 실제 이미지 2쌍만 예외로 지정한다. 기준 커밋 SHA와 상태명, 승인 출처, 변경 전후의 **PNG 파일 SHA256 전체**가 모두 일치할 때에만 적용한다. 이 두 상태도 기존 엄격 matcher를 실행한다. matcher가 생성한 실제 expected/actual/diff의 경로와 SHA256 쌍을 확인하고 승인된 actual을 후보 캡처로 복사한다. 전체 runner는 각 감사 기록과 원본 및 후보 캡처를 다시 검사한다. 승인 상태의 누락, 예기치 않은 비교 일치, 원본/변경 해시 불일치, 다른 UI 변화, functional assertion 실패는 검사 실패다. 새 기준 커밋에는 예외가 적용되지 않는다. 일반 비교 임계값·허용 픽셀 수·마스크 정책은 이전 그대로다.

갤러리·PR 댓글은 명시 승인된 변화와 미승인 변화를 분리한다. 승인 항목 역시 실제 전/후/diff 및 승인 해시를 보여 주며, 미승인 변화 개수는 0이어야 성공이다. 승인 없이 해시를 재갱신하거나 임계값을 완화하지 않는다. 근거와 정확한 해시는 2027-01-01 iOS PIN 시각 변경 승인 리뷰를 참조한다.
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

## 오픈소스 라이선스 검증

- `ossLicenses.test.ts`는 Vite가 실제 생성한 라이선스 데이터에 전문과 고지가 들어 있는지, Android 구성 요소가 다른 항목에 중복되거나 와일드카드로 분류되지 않는지 검사한다. `26-oss-licenses.spec.ts`는 앱 정보에서 Okio와 Protocol Buffers의 고지 전문을 직접 연다.
- Android 빌드의 `:app:verifyAndroidOssLicenses`(preBuild 선행 작업)는 Gradle의 `debugRuntimeClasspath`·`releaseRuntimeClasspath` 전체 해석 그래프에서 프로젝트와 Maven 좌표(버전 포함)를 수집해 `scripts/licenses/android-libraries.json`과 정확히 대조한다. 간접 의존성과 버전 변경, 누락·중복·사용하지 않는 고지, 해석 실패, 미분류 로컬 파일 의존성은 실패로 처리한다. BOM·메타데이터만 있는 모듈도 보수적으로 대조하며 테스트 전용 classpath는 제외한다.
- 의존성 변경 시 실패 메시지에 표시된 정확한 버전의 원본 라이선스, 저작권과 NOTICE를 확인해 카탈로그와 고지 전문을 갱신한다. 다른 라이선스를 쓰는 재패키징된 코드는 소속 그룹의 라이선스로 가정하지 않는다. 이 검사는 좌표의 누락을 막는 장치이며, 라이선스 내용 자체와 내장 자산·네이티브 바이너리 내부 제3자 코드는 별도로 점검한다.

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

## 패스키 요청 연결 (018)

`scripts/ci/check-passkey-native-source.py --online`으로 일반 앱 목록을 각 사이트의 공식 `assetlinks.json`과 비교하고 확인한 지 150일이 지나지 않았는지 본다. CI 전용 관측 기준선(실제 Play 서명으로 승인되지 않은 기존 공개 지문 포함)을 사용해 두 필수 관계별 지문의 추가·삭제 및 일부 관계만의 변화를 검출한다. 정확한 HTTPS 파일의 전체 응답을 확인하지 못하면 실패하며, 캐시된 Google API 응답으로 통과시키지 않는다. `python -B -m unittest discover -s scripts/ci -p test_passkey_native_source.py`는 네트워크 없이 변경·누락·중복·별도 관계·HTTP/불완전 응답의 회귀를 검증하며 일반 Android CI에서도 실행한다. `scripts/ci/check-passkey-trusted-source.py`로 릴리스와 디버그의 브라우저 배포 서명을 Google 공개 목록과 비교한다. 합성 RP 전용 호출자는 비교에서 제외한다. `scripts/ci/check-passkey-release.py`로 릴리스 신뢰 목록이 정한 브라우저와 같고 시험 호출자가 들어가지 않았는지 확인한다. 브라우저는 실기기 등록과 로그인을 구분해 기록한다.

`src/persistence/passkeyRequests.integration.test.ts`에서 네이티브 브리지의 요청·종료 응답만 합성하고 실제 Store, 저장 Coordinator, Web Crypto, fake-indexeddb 파일을 연결한다. 앱 시작·재개·이벤트 중복, 잠금 해제 대기와 별도 로그인, 내보내지 않는 비밀 키, 인증기 서명의 공개키 검증, 잘못된 RP·식별자·중복, 사용자 취소·브라우저 취소·잠금·파일 전환·시간 초과·저장 실패의 실제 저장 상태를 확인한다. 생체 키로 실제 합성 볼트를 열고 다른 볼트 선택 뒤 도착한 이전 인증 응답은 거절되는지도 본다.

이 통합 테스트는 Android의 실제 인증 UI, Credential Manager 선택 창, 사이트와의 통신을 시험하지 않는다. 이는 Android JVM 테스트 및 에뮬레이터 E2E, 마지막에 갤럭시 실기기의 수동 확인으로 구분한다. 실제 사이트 또는 실제 계정의 키·요청 값은 시험 기록에 넣지 않는다.

패스키 E2E는 `master` 대상 PR에서 난독화 빌드로 자동으로 돈다. 시험용 앱이 브라우저처럼 주소를 넘기는 요청과 일반 앱처럼 주소 없이 보내는 요청을 모두 보내, 한쪽에서 만든 패스키로 다른 쪽에서도 로그인되는지와 목록에 없는 사이트 요청이 거절되는지 본다. 계정을 편집하는 중에 온 등록과 로그인 요청이 저장하지 않은 입력을 지우지 않는지, 저장한 뒤에도 새 패스키가 남는지도 본다.

에뮬레이터 E2E는 생체 잠금 해제를 켠 볼트가 잠겨 있을 때 지문 한 번으로 등록과 로그인이 끝나는지도 본다. 지문을 한 번만 넣고, 두 번째 인증 창이 뜨면 실패한다. 볼트 키는 인증 뒤 1분 동안 열려 있어 이전 지문과 구분되지 않으므로, 유효 시간이 30초인 시험용 키로 이번 요청의 지문이 생체 키를 여는지 확인한다. 바로 다음 로그인에서는 지문을 다시 묻는지도 확인한다.

전달 확인 통신이 끊긴 경우 종료 결과가 완료·거절·불확정인 세 가지가 실제 볼트 및 뒤이은 일반 저장에 반영되는지, 동일 파일 PIN 변경 시 이전 선택 표가 거절되는지 검증한다. `src/persistence/passkeyHandoff.test.ts`는 가짜 시계로 브리지 호출당 2초 제한, 전체 응답 손실, 아직 처리 중일 때 취소와 원래 요청 시간까지 대기 후 한 번 조회, 확정 종료가 먼저 도착하는 경우를 확인한다. 전달 결과는 다시 보내지 않고, 종료 여부를 확인할 수 없는 상태에서 쓰기 줄을 무한히 붙잡지 않는다.

브리지 함수 호출 자체가 실패하거나 Capacitor의 명시적인 미지원(UNIMPLEMENTED, UNAVAILABLE) 응답으로 성공 전달을 시도하지 못한 세 경우는 실제 볼트 및 다음 일반 저장까지 실패 후보가 없는지 확인한다. 전달 뒤 ACK 손실과 구분한다.
