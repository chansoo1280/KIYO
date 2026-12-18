---

description: "012 아이디 칸 자동완성 추천 작업 목록"
---

# Tasks: 아이디 칸 자동완성 추천

**Input**: `docs/specs/012-username-field-autofill/`의 설계 문서

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md)

**Tests**: 명세가 테스트를 요구한다(FR-006·FR-007·FR-008, 헌법 §6 재현 테스트). 테스트를 먼저 쓰고, 고치기 전에 실패하는지 본다.

**Organization**: 사용자 스토리별로 묶는다. US1(추천이 뜨게 고침), US2(E2E로 지킴), US3(진단 기록).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 다른 파일이고 앞 작업에 기대지 않아 함께 할 수 있음
- **[Story]**: US1, US2, US3

## 경로

- KIYO 앱: `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/`
- 단위 테스트: `android/app/src/test/java/io/github/chansoo1280/kiyo/autofill/`
- E2E: `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/`
- 테스트 앱: `android/autofill-test-host/src/main/`

## tasks에서 정한 것 (plan·research가 미룬 항목)

- 인증이 필요한 경우(FR-004, US1 시나리오 5): 이번에는 E2E 대신 단위 테스트로 확인한다(T022). 세 번째 인증 E2E는 만들지 않는다.
- 반복 실행(SC-001): 실행 스크립트에 인자를 더하지 않고, 같은 명령을 5번 돌린 결과를 PR 설명에 적는다(T028).
- 기존 `AutofillLoginPage.clickUsernameField`의 비밀번호 칸 대체 동작: 동작은 그대로 두고, 대체 동작을 탈 때 경고 기록 한 줄만 더한다(T029).

---

## Phase 1: Setup (테스트 앱 준비)

**Purpose**: 테스트 앱에서 앱 화면(Compose)과 웹 화면을 띄울 준비

- [x] T001 테스트 앱에만 Jetpack Compose를 더한다: Kotlin Compose 컴파일러 플러그인(`kotlinVersion` 2.1.0과 같은 버전), Compose BOM, `ui`·`material3`·`activity-compose`를 `android/autofill-test-host/build.gradle`에 넣고, 플러그인 경로가 필요하면 `android/build.gradle`에 더한다. KIYO 앱(`android/app`)에는 의존성을 더하지 않는다(plan Technical Context) — 실제로는 `material3` 없이 `ui`·`foundation`만 넣었다(테스트 화면에 필요 없음). 테스트 앱은 Java·JVM 17로 올렸다
- [x] T002 `android/autofill-test-host/src/main/AndroidManifest.xml`에 `ComposeLoginActivity`, `WebLoginActivity`를 등록한다(exported, 인터넷 권한은 더하지 않음, 헌법 §5)

---

## Phase 2: Foundational (모든 스토리가 기대는 것)

**Purpose**: 세 테스트 화면, 페이지 객체, 크롬 속성 읽기. US1·US2·US3 모두 이것을 쓴다.

**⚠️ CRITICAL**: 이 단계가 끝나야 스토리 작업을 시작한다.

- [x] T003 [P] `android/autofill-test-host/src/main/java/com/kiyo/autofilltest/ComposeLoginActivity.kt`를 만든다. data-model.md §2.4 그대로: 같은 부모 아래 아이디 칸(힌트·안내 문구 없음), 비밀번호 칸(자동완성 종류 비밀번호, 비밀번호 입력 종류), 로그인 버튼(아무 동작 없음). 칸 밖에 "아이디", "비밀번호" 글자. E2E가 찾을 수 있게 테스트용 태그는 칸 밖 묶음에만 붙이고, 칸 자체에는 자동완성 단서가 생기지 않게 한다
- [ ] T004 디버그 KIYO로 `ComposeLoginActivity`를 열어 `ViewNodeTraversal` 기록이 research.md R9(네이버 앱)와 같은 모양인지 본다: 아이디 칸 `EditText`, 힌트 없음, 입력 종류 0. 다르면 `onProvideAutofillVirtualStructure`로 두 칸을 직접 넘기는 가짜 화면으로 바꾼다(research R3). 결과를 research.md R3에 한 줄 적는다 (T003 뒤)
- [x] T005 [P] `android/autofill-test-host/src/main/assets/login-desktop.html`을 만든다. data-model.md §2.1 표의 요소와 속성, §2.3 상태 줄. 값은 모두 가짜, 외부 리소스 없음, 폼 제출은 막고 상태 줄에만 `submit=tried`로 남긴다
- [x] T006 [P] `android/autofill-test-host/src/main/assets/login-mobile.html`을 만든다. data-model.md §2.2(데스크톱형과 다른 점)와 §2.3
- [x] T007 `android/autofill-test-host/src/main/java/com/kiyo/autofilltest/WebLoginActivity.kt`를 만든다. 인텐트 값 `variant`(`desktop`/`mobile`)로 HTML을 골라 `loadDataWithBaseURL("https://login.kiyo-test.invalid/", ...)`로 띄운다. 자바스크립트 켬, 파일·콘텐츠 접근 끔 (T005, T006 뒤)
- [x] T008 [P] `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/e2e/pageobjects/WebLoginPage.kt`를 만든다. `launch(variant)`(`app`·`desktop`·`mobile`), `tapIdField()`, `waitForSuggestionUnderIdField(username)`, `selectSuggestion(username)`, `tapPasswordField()`, `waitForSuggestionUnderPasswordField(username)`, `dismissSuggestions()`, `readIdValue()`, `readUnrelatedFieldValue()`, `isPasswordFilled(length)`, `readState()`. 아이디 칸 추천이 안 뜨면 비밀번호 칸을 누르지 않고 실패를 돌려준다(FR-007). `BasePage`와 `e2e/testutil/`의 기존 도구를 쓴다 — 실제로는 `BasePage`가 KIYO 앱 화면용이라 `UiDevice`로 직접 만들었다
- [x] T009 [P] `autofill/viewnode/HtmlAttributeExtractor.kt`에 `getLabel`(htmlInfo `label`), `getChromeTypeHints`(`computed-autofill-hints`, `ua-autofill-hints` 두 값)를 더한다. 기존 `getAriaLabel`은 둔다. 단위 테스트를 `android/app/src/test/java/io/github/chansoo1280/kiyo/autofill/viewnode/HtmlAttributeExtractorTest.kt`에 더한다(research R1, data-model.md §1 신호 표)

**Checkpoint**: 세 화면이 테스트 앱에서 뜨고, 페이지 객체가 아이디 칸을 찾는다.

---

## Phase 3: User Story 1 - 아이디 칸을 먼저 눌러도 추천을 고를 수 있다 (Priority: P1) 🎯 MVP

**Goal**: 네이버 앱 모양 화면과 네이버형 웹 화면 두 벌에서 아이디 칸만 눌러도 추천이 뜨고, 고르면 두 칸이 채워진다.

**Independent Test**: T010~T013의 E2E와 T014~T016의 단위 테스트가 통과한다.

### Tests for User Story 1 (먼저 쓰고 실패를 확인) ⚠️

- [x] T010 [US1] `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/autofill/UsernameFieldAutofillE2ETest.kt`를 만든다. 테스트 `appScreenIdFieldFirst`, `desktopLikeIdFieldFirst`, `mobileLikeIdFieldFirst`. 계정 하나를 테스트 앱 패키지(`com.kiyo.autofilltest`)로 준비하고, 인증 상태는 기존 `noAuthFill`과 같게 맞춘다. 아이디 칸만 눌러 추천을 고르고 두 칸 값을 확인한다. 웹 화면은 상태 줄이 `hidden=same checkbox=same submit=none`인지도 본다(FR-007, FR-011, research R5) (T008 뒤)
- [x] T011 [US1] `UsernameFieldAutofillE2ETest.kt`에 `passwordFieldFirstWeb`을 더한다: 데스크톱형·모바일형에서 비밀번호 칸을 먼저 눌러 추천이 뜨고, 고르면 두 칸이 채워지며 상태 줄이 `hidden=same checkbox=same submit=none`인지 본다(관찰 문서 NAVER-02, US1 시나리오 3, FR-005) (T010 뒤)
- [x] T012 [US1] `UsernameFieldAutofillE2ETest.kt`에 `phoneShapedUsername`을 더한다: 아이디가 전화번호 모양인 가짜 계정(예: `010-0000-0000`)을 준비하고, 데스크톱형 아이디 칸만 눌러 고르면 그 값이 아이디 칸에 들어가고 무관한 텍스트 칸은 비어 있는지 본다(NAVER-10, FR-012) (T010 뒤)
- [x] T013 [US1] `UsernameFieldAutofillE2ETest.kt`에 `dismissSuggestionWithoutPicking`을 더한다: 데스크톱형 아이디 칸 추천을 띄운 뒤 뒤로 가기로 닫는다. 두 칸이 비어 있고 상태 줄이 `hidden=same checkbox=same submit=none`인지 본다(NAVER-12, FR-011, spec Edge Cases) (T010 뒤)
- [x] T014 [P] [US1] `android/app/src/test/java/io/github/chansoo1280/kiyo/autofill/detection/NaverLikeFormDetectionTest.kt`를 새로 만든다. 세 화면 구조(data-model.md §2.1·§2.2·§2.4)를 mockk 가짜 칸 트리로 만들어 `FieldDetector`가 아이디 1개, 비밀번호 1개만 뽑는지, 무관한 텍스트 칸·숨은 칸(`eccpw` 포함)·체크박스·버튼이 빠지는지 본다(FR-008). 앱 구조는 아이디 이유가 `before-password`인지 본다. 크롬 모양 칸은 className 없음, 입력 종류 0, htmlInfo `name`·`type`·`id`·`label`·`computed-autofill-hints`만 둔다(research R1)
- [x] T015 [P] [US1] `android/app/src/test/java/io/github/chansoo1280/kiyo/autofill/detection/FieldScorerTest.kt`에 칸 하나 단위 테스트를 더한다: `label` 키워드 +30(aria-label과 겹쳐도 한 번), 크롬 판단 `USERNAME`·`EMAIL_ADDRESS` +100, 안내 문구 "아이디"·"이메일" +30, 제외 HTML `type`은 아이디·비밀번호 모두 후보 아님(data-model.md §1 점수 표·제외 type)
- [x] T016 [P] [US1] 비밀번호 칸이 없는 화면(채팅칸 하나, 검색창 하나)에서 `before-password` 규칙이 쓰이지 않고 결과가 지금과 같은지 보는 테스트를 `NaverLikeFormDetectionTest.kt`에 더한다(FR-013 둘째 문장, research R10)
- [ ] T017 [US1] 판단 규칙을 고치기 **전에** T010~T016을 돌리고 결과를 기록한다. `appScreenIdFieldFirst`는 실패해야 한다(재현, 헌법 §6). 웹 두 개가 바로 통과하면 회귀 방지 테스트로 두고 그 사실을 research.md R5에 적는다(plan §5)

### Implementation for User Story 1

- [x] T018 [P] [US1] `autofill/viewnode/ViewNodePredicate.kt`에 제외할 HTML `type` 판단을 더한다(data-model.md §1 제외 type 목록)
- [x] T019 [US1] `autofill/detection/FieldScoringRules.kt`: `isValidInputField` 앞에서 제외 type을 빼고(T018 사용), 안내 문구 키워드에 "아이디", "이메일"을 더한다. `MIN_CANDIDATE_SCORE`와 기존 점수 상수는 바꾸지 않는다 (T018 뒤)
- [x] T020 [US1] `autofill/detection/FieldScorer.kt`: `calculateUsernameScore`에 `label`+`aria-label` 키워드(+30, 한 번만), 크롬 판단(+100)을 더한다. 기존 상수를 재사용한다(data-model.md §1) (T009, T019 뒤)
- [x] T021 [US1] `autofill/detection/FieldDetector.kt`: 아이디 후보가 없고 비밀번호 후보가 있을 때, 같은 부모의 자식 중 비밀번호 칸 바로 앞의 보이는 글 입력칸을 아이디로 고른다. 조건은 data-model.md §1 "비밀번호 칸 바로 앞 규칙" 표 그대로, 이유는 `before-password`(FR-013) (T019 뒤)
- [x] T022 [US1] 인증이 필요한 상태에서 아이디 칸이 잠금 해제 응답(`createAuthResponse`)의 대상에 들어가는지 단위 테스트를 `android/app/src/test/java/io/github/chansoo1280/kiyo/autofill/` 아래 알맞은 위치에 더한다(FR-004, US1 시나리오 5)
- [ ] T023 [US1] 단위 테스트 전체(`./gradlew :app:testDebugUnitTest --tests "io.github.chansoo1280.kiyo.autofill.*"`)와 T010~T013 E2E가 모두 통과하는지 확인한다. 기존 `FieldScorerTest`·`FieldScoringRulesTest`·`AutofillE2ETest`도 통과해야 한다(FR-005, SC-004)

**Checkpoint**: 세 화면에서 아이디 칸만 눌러 추천을 고를 수 있다.

---

## Phase 4: User Story 2 - 아이디 칸 추천을 자동 테스트로 지킨다 (Priority: P1)

**Goal**: 새 E2E가 실행 스크립트와 CI에서 돌고, 기능이 깨지면 실패한다.

**Independent Test**: 아이디 후보를 일부러 끈 로컬 빌드에서 새 E2E가 실패하고, 정상 빌드에서 5번 연속 통과한다.

- [x] T024 [US2] `android/run-autofill-e2e.ps1`: 인자 없는 전체 실행에 `UsernameFieldAutofillE2ETest`를 더하고, 도움말 목록(파일 위쪽 설명)에 테스트 세 개를 적는다
- [x] T025 [US2] `scripts/ci/android-e2e.sh` 잡 a에서 새 테스트가 도는지 확인한다. T024로 전체 실행에 들어가면 이 파일은 바꾸지 않는다. 테스트 앱 설치 줄(`:autofill-test-host:installDebug`)이 이미 있는지 확인한다
- [ ] T026 [US2] 오프라인으로 새 E2E를 한 번 돌려 같은 결과인지 본다(US2 시나리오 3). 에뮬레이터 비행기 모드로 확인
- [ ] T027 [US2] SC-003: 로컬에서만 `autofill/service/KiyoAutofillService.kt`의 아이디 칸을 null로 바꿔 빌드하고 새 E2E가 실패하는지 본다. 변경은 되돌리고 커밋하지 않는다. 결과는 PR 설명에 적는다(quickstart.md §3)
- [ ] T028 [US2] SC-001: 새 E2E를 같은 명령으로 5번 돌려 5번 모두 통과하는지 보고, 결과를 PR 설명에 적는다
- [x] T029 [P] [US2] `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/e2e/pageobjects/AutofillLoginPage.kt`: `clickUsernameField`가 비밀번호 칸으로 대체할 때 경고 기록 한 줄을 남긴다. 동작은 바꾸지 않는다(research R5)

**Checkpoint**: 새 E2E가 기본 실행과 CI에 들어가 있고, 깨뜨리면 실패한다.

---

## Phase 5: User Story 3 - 원인을 기기 기록으로 확인한다 (Priority: P2)

**Goal**: 디버그 빌드에서 칸마다 웹 속성과, 요청마다 뽑힌 칸·응답 종류를 기록한다. 값은 남기지 않는다.

**Independent Test**: 디버그 빌드로 웹 테스트 화면의 아이디 칸을 누르면 data-model.md §3 모양의 기록이 남고, 릴리스 빌드는 남지 않는다.

- [x] T030 [P] [US3] `autofill/viewnode/ViewNodeTraversal.kt`: 칸마다 `htmlTag`와 정해진 속성(`name`, `type`, `id`, `label`, `ua-autofill-hints`, `computed-autofill-hints`, `visibility`)만 기록한다. 목록 밖 속성은 남기지 않는다. `htmlInfo`가 없으면 `html=none`(data-model.md §3.1, `BuildConfig.DEBUG` 안)
- [x] T031 [US3] `autofill/service/KiyoAutofillService.kt`: `onFillRequest`가 끝나는 모든 갈래에서 요청 요약 한 줄을 남긴다. 형식과 `none` 이유는 data-model.md §3.2. 응답은 고치지 않는다(`BuildConfig.DEBUG` 안)
- [x] T032 [US3] `autofill/detection/FieldDetector.kt`의 기존 후보 기록에 `before-password` 이유가 보이는지 확인한다 (T021 뒤)
- [ ] T033 [US3] 디버그 빌드로 세 테스트 화면을 열어 기록을 받고, 입력값·계정 아이디·비밀번호가 없는지 눈으로 확인한다(FR-009, AFR-10). 릴리스 빌드에서 이 기록이 없는지도 한 번 본다

**Checkpoint**: 기기 기록으로 각 칸이 왜 뽑혔는지 볼 수 있다.

---

## Phase 6: Polish & Cross-Cutting

- [x] T034 [P] `docs/specs/autofill.md` AFR-3: 신호 목록에 `label`·크롬 판단·한국어 키워드·제외 type·비밀번호 칸 바로 앞 규칙, 시나리오 "표준 표시 없는 아이디 칸", 수락 기준에 아이디 칸 E2E·단위 테스트 항목(FR-010)
- [x] T035 [P] `docs/specs/testing.md`: 새 E2E 클래스, 테스트 앱의 앱 화면·웹 화면, 진단 기록 받는 법 한 줄(FR-010)
- [x] T036 `docs/specs/workflow.md`: CI 잡 목록이 바뀌었으면 고친다. 안 바뀌었으면 그대로 둔다 (T025 뒤) — CI 잡은 안 바뀌어 그대로 뒀다
- [ ] T037 커밋 전 `npm run check`, `npx cap sync android`(헌법 §5·§6)
- [ ] T038 quickstart.md §1~§3 순서대로 다시 확인한다
- [ ] T039 SC-005 수동 확인(릴리스 전, 사용자 기기): 네이버 앱 로그인 화면과 브라우저의 네이버 로그인 화면에서 아이디 칸을 먼저 눌러 추천이 뜨는지 각 1번. 로그인은 하지 않는다. 브라우저 쪽 기록은 quickstart.md §4로 받아 research.md에 적는다

---

## Dependencies & Execution Order

### Phase 순서

- Setup(1) → Foundational(2) → US1(3) → US2(4)·US3(5) → Polish(6)
- US2는 US1의 E2E 클래스(T010)와 고친 규칙(T018~T021)에 기댄다. 실행 스크립트·CI 작업(T024, T025, T029)은 T010 뒤 언제든 된다.
- US3은 Foundational 뒤 US1과 따로 할 수 있다. T032만 T021 뒤.

### US1 안에서

- 테스트(T010~T016) → 고치기 전 실행·기록(T017) → 구현(T018~T022) → 통과 확인(T023)
- T018 → T019 → T020·T021

### 함께 할 수 있는 것

- Foundational: T003, T005, T006, T008, T009
- US1 테스트: T014, T015, T016 (T010과도 파일이 다름)
- US3: T030은 US1과 함께 가능
- Polish: T034, T035

---

## Parallel Example: User Story 1

```text
Task: "NaverLikeFormDetectionTest.kt 세 화면 구조 단위 테스트" (T014)
Task: "FieldScorerTest.kt 칸 하나 단위 테스트" (T015)
Task: "비밀번호 칸 없는 화면 단위 테스트" (T016)
```

---

## Implementation Strategy

### MVP (US1만)

1. Phase 1·2로 세 화면과 페이지 객체를 만든다.
2. T010~T017로 앱 화면 실패를 재현한다.
3. T018~T023으로 고치고 통과를 본다.
4. 여기서 멈추고 확인: 네이버 앱 모양 화면에서 아이디 칸 추천이 뜬다.

### 그다음

1. US2: 실행 스크립트·CI, 깨뜨려 보기, 5번 반복.
2. US3: 진단 기록.
3. Polish: 문서, 전체 확인, 실제 기기 수동 확인.

PR 하나(`dev` 대상)에 모두 담는다. 푸시와 PR은 사용자 확인 뒤.

---

## Notes

- 칸 이름이나 사이트별 맞춤 규칙은 넣지 않는다(spec Out of Scope).
- 코드 주석은 헌법 §3대로, 필요하면 research.md를 가리키는 한 줄만.
- 테스트를 지우거나 기준을 낮추지 않는다(헌법 §6).
