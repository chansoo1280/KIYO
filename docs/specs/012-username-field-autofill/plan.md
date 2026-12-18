# Implementation Plan: 아이디 칸 자동완성 추천

**Branch**: `fix/username-field-autofill` (로컬, `dev` 대상 PR 예정) | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md)

## Summary

네이버 로그인에서 아이디 칸을 먼저 누르면 KIYO 추천이 뜨지 않는다(비밀번호 칸은 뜬다). 크롬·WebView가 자동완성 서비스에 넘기는 정보를 Chromium 소스로 확인해 보니, KIYO가 웹 화면에서 찾는 `autocomplete`·`aria-label`은 `htmlInfo`로 오지 않고 화면 라벨은 `label`로 오는데 읽지 않는다([research.md](research.md) R1). **네이버 앱 원인은 확인됐다**(2026-12-17 사용자 에뮬레이터 기록, research R9). 네이버 앱 로그인은 앱 자체 화면이고, 아이디 칸에 힌트·안내 문구·리소스 ID·입력 종류가 모두 없어 0점이다. 비밀번호 칸만 응답에 들어가 아이디 칸에는 추천이 안 뜬다. 단서는 "비밀번호 칸 바로 앞의 글 입력칸"이라는 위치뿐이다.

그래서 순서를 이렇게 잡는다.

1. 테스트 앱에 네이버 앱과 같은 모양의 앱 화면 한 벌과 네이버형 웹 화면 두 벌을 띄우고, 아이디 칸만 누르는 엄격한 E2E를 먼저 만든다. 앱 화면 테스트는 고치기 전에 실패해야 한다(재현).
2. 판단 규칙을 보완한다: 비밀번호 칸 바로 앞 글 입력칸 규칙(네이버 앱), `label`·크롬 판단 읽기와 한국어 안내 문구(웹), 체크박스 같은 칸 제외.
3. 단위 테스트로 세 화면 구조를 확인한다.
4. 디버그 진단 기록에 웹 속성과 요청 요약을 더한다(브라우저 확인용).

## Technical Context

- Kotlin(Android 네이티브, `android/app`), 테스트 앱 `android/autofill-test-host`(패키지 `com.kiyo.autofilltest`). React 쪽 변경 없음.
- KIYO 앱에는 새 의존성 없음. 테스트 앱에만 Jetpack Compose를 더한다(앱 화면 재현용, research R3). 웹 테스트 화면은 `WebView.loadDataWithBaseURL`로 앱 안 HTML을 띄운다.
- 저장 형식, 키, 인증 흐름, 계정 매칭(AFR-4) 변경 없음.
- 테스트: JVM 단위(JUnit, Robolectric, mockk, 기존 `FieldScorerTest` 방식), Android E2E(UI Automator, 실행 `run-autofill-e2e.ps1`, CI `scripts/ci/android-e2e.sh` 잡 a).
- 대상: Android 14 이상에서 확인(결정 0004 배경). 최소 SDK는 지금 그대로.
- 제약: 네트워크 없음(KIYO·테스트 화면 모두), 로그에 입력값·비밀번호·키 없음(AFR-10).

## Constitution Check

| 항목 | 결과 |
| --- | --- |
| §5 네트워크 금지 | 통과. KIYO 매니페스트 그대로. 테스트 화면은 `.invalid` 기준 주소, 외부 리소스 없음, 테스트 앱에도 인터넷 권한 없음 |
| §5 그 밖의 보안 규칙 | 해당 없음(키·PIN·저장 형식 안 바꿈) |
| §3 주석 | 코드 주석 없음. 필요하면 `// 참고: docs/specs/012-username-field-autofill/research.md R1` 한 줄 |
| §4 레이어 | 판단 규칙은 `autofill/detection`, 속성 읽기는 `autofill/viewnode`에만. 서비스·응답 흐름은 기록 한 줄만 더함 |
| §6 테스트 | 재현 E2E 2개, 단위 테스트, 기존 테스트 유지. 테스트를 지우거나 기준을 낮추지 않음. 기존 비밀번호 대체 동작도 지우지 않음 |
| §6 `npm run check`, §5 `npx cap sync android` | 커밋 전에 실행 |
| AFR-10 로그 | 진단 기록은 디버그 빌드만, 값 없음(data-model §3) |
| §10 필수 스펙 | 같은 PR에서 `autofill.md`(AFR-3, 수락 기준), `testing.md`(새 E2E, 테스트 앱 웹 화면) 고침. `workflow.md`는 CI 잡 목록이 바뀌면 고침 |

설계 뒤 다시 봄: 위반 없음. Complexity Tracking 없음.

## Project Structure

### 문서

```
docs/specs/012-username-field-autofill/
  spec.md, plan.md, research.md, data-model.md, quickstart.md
  checklists/requirements.md
  tasks.md            (/speckit-tasks에서)
```

`contracts/`는 만들지 않는다. 밖으로 드러나는 인터페이스가 없다(Android 자동완성 프레임워크와의 약속은 그대로).

### 코드

```
android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/
  viewnode/HtmlAttributeExtractor.kt   label, computed·ua 판단 읽기
  viewnode/ViewNodePredicate.kt        제외할 HTML type 판단
  viewnode/ViewNodeTraversal.kt        htmlInfo 기록 추가
  detection/FieldScoringRules.kt       한국어 키워드, 제외 type, 점수 상수 재사용
  detection/FieldScorer.kt             새 신호 반영(제외 type은 아이디·비밀번호 둘 다)
  detection/FieldDetector.kt           비밀번호 칸 바로 앞 글 입력칸 규칙
  service/KiyoAutofillService.kt       요청 요약 기록 한 줄(디버그)
android/app/src/test/java/io/github/chansoo1280/kiyo/autofill/
  detection/FieldScorerTest.kt         크롬 모양 칸 테스트 추가
  detection/NaverLikeFormDetectionTest.kt  세 화면 구조 전체로 FieldDetector 확인(새 파일)
  viewnode/HtmlAttributeExtractorTest.kt
android/app/src/androidTest/java/io/github/chansoo1280/kiyo/
  autofill/UsernameFieldAutofillE2ETest.kt   (새 파일)
  e2e/pageobjects/WebLoginPage.kt            (새 파일)
android/autofill-test-host/src/main/
  java/com/kiyo/autofilltest/WebLoginActivity.kt   (새 파일)
  java/com/kiyo/autofilltest/ComposeLoginActivity.kt   (새 파일, 네이버 앱 모양)
  assets/login-desktop.html, assets/login-mobile.html   (새 파일)
  AndroidManifest.xml                        액티비티 등록
android/run-autofill-e2e.ps1, scripts/ci/android-e2e.sh   새 테스트 클래스 추가
docs/specs/autofill.md, docs/specs/testing.md
```

## Design

### 1. 판단 규칙 (research R2, data-model §1)

- `HtmlAttributeExtractor`에 `getLabel`, `getChromeTypeHints`(computed, ua 두 값)를 더한다. 기존 `getAriaLabel`은 둔다.
- `FieldScorer.calculateUsernameScore`:
  - `label`과 `aria-label`을 합쳐 라벨 키워드를 한 번만 본다(+30).
  - 크롬 판단이 `USERNAME`·`EMAIL_ADDRESS`면 +100.
  - `hint` 키워드에 "아이디", "이메일"을 더한다(기존 +30 항목).
- `FieldScoringRules.isValidInputField` 앞에서, `htmlInfo` `type`이 제외 목록이면 아이디·비밀번호 모두 후보가 아니다.
- `FieldDetector`: 아이디 후보가 없고 비밀번호 후보가 있으면, 비밀번호 칸과 같은 부모의 자식 중 바로 앞에 있는 보이는 글 입력칸(EditText 계열, 비밀번호 입력 종류 아님, autofillId 있음)을 아이디로 쓴다. 이유는 `before-password`로 남긴다. 비밀번호 칸이 없으면 쓰지 않는다(research R10의 채팅칸 문제를 키우지 않음).
- 기존 점수, 기준 점수, 동점 처리, Google 화면 규칙은 그대로.

### 2. 진단 기록 (research R6, data-model §3)

- 칸마다 `htmlInfo` 태그와 정해진 속성만 남긴다. 목록에 없는 속성은 남기지 않는다(앞으로 크롬이 값을 담는 속성을 더해도 새지 않게).
- `onFillRequest`가 끝나는 모든 갈래에서 요청 요약 한 줄을 남긴다. 응답을 고치지 않고 기록만 더한다.
- 모두 `BuildConfig.DEBUG` 안에서.

### 3. 테스트 앱 화면 (research R3·R4, data-model §2)

- `ComposeLoginActivity`: Compose로 아이디 칸(표시 없음), 비밀번호 칸(비밀번호 종류)을 한 묶음에 둔다. 만든 뒤 진단 기록이 네이버 앱 기록(research R9)과 같은 모양인지 먼저 본다. 다르면 직접 칸을 넘기는 가짜 화면으로 바꾼다.

- `WebLoginActivity`: 인텐트 값 `variant`(`desktop`/`mobile`)로 HTML을 고른다. 자바스크립트 켬(상태 줄용), 파일·콘텐츠 접근 끔.
- 기존 `AutofillTestHostActivity`는 건드리지 않는다.

### 4. E2E (research R5)

- `WebLoginPage`: `launch(variant)`, `tapIdField()`, `waitForSuggestionUnderIdField(username)`, `selectSuggestion(username)`, `readIdValue()`, `isPasswordFilled(length)`, `readState()`.
  - 칸은 접근성 라벨·리소스 이름으로 찾는다. WebView 안 칸은 UI Automator가 `EditText`로 본다.
- `UsernameFieldAutofillE2ETest`: 테스트 3개(`appScreenIdFieldFirst`, `desktopLikeIdFieldFirst`, `mobileLikeIdFieldFirst`), 모두 같은 흐름. 여기에 관찰 문서 항목 세 개를 더한다(사용자 요청, 2026-12-17): `passwordFieldFirstWeb`(NAVER-02), `phoneShapedUsername`(NAVER-10), `dismissSuggestionWithoutPicking`(NAVER-12). 앱 화면은 값과 상태 줄 대신 두 칸 값만 확인한다. 계정 하나를 테스트 앱 패키지로 준비하고, 인증 상태는 기존 `noAuthFill`과 같게 맞춘 뒤, 아이디 칸만 눌러 추천을 고르고 값과 상태 줄(`hidden=same checkbox=same submit=none`)을 확인한다.
- 인증이 필요한 경우(FR-004, 잠금 해제 항목)는 기존 `authResync` 흐름을 재사용한 세 번째 테스트로 둘지 tasks에서 정한다. 최소로는 단위 테스트(`createAuthResponse`에 아이디 칸이 들어가는지)로 확인한다.

### 5. 재현 순서

E2E를 판단 규칙 변경 **전에** 한 번 돌린다.

- 앱 화면 테스트: 실패해야 한다(네이버 앱과 같은 원인). §1 변경 뒤 통과를 확인한다(헌법 §6 재현 테스트).
- 웹 화면 테스트: 브라우저 쪽은 기기로 아직 못 봤다. 실패하면 재현이고, 바로 통과하면 웹 구조로는 문제가 없다는 기록으로 남기고 회귀 방지 테스트로 둔다.

§1의 웹 규칙 보완(`label`, 크롬 판단, 제외 type, 한국어 안내 문구)은 결과와 상관없이 넣는다. R1에서 확인한 빈틈이고 단위 테스트로 확인된다.

### 6. 문서 (FR-010)

- `autofill.md` AFR-3: 신호 목록에 `label`·크롬 판단·한국어 키워드·제외 type, 시나리오 "표준 표시 없는 웹 아이디 칸". 수락 기준에 아이디 칸 E2E와 단위 테스트 항목.
- `testing.md`: 새 E2E 클래스, 테스트 앱 웹 화면, 진단 기록 받는 법 한 줄.

## 남은 확인

- 네이버 앱 로그인 화면: 확인됨, 앱 자체 화면(research R9).
- 브라우저의 네이버 로그인: 기기 기록은 아직 없다. 웹 테스트 화면과 SC-005 수동 확인으로 본다.
- 제미나이 채팅칸에 추천이 뜨는 문제(research R10): 012 밖, 별도 명세(013)로 제안.
- 크롬의 자동완성 서비스 설정 이름과 버전: 수동 확인(SC-005) 때 다시 본다.

## 결정 기록

- `contracts/` 없음: 외부 인터페이스 변경 없음.
- 응답 흐름(null 응답)은 이번에 안 바꿈: research R7. 네이버 앱 기록에서 요청은 매번 왔다(R9).
- 기존 E2E의 비밀번호 칸 대체 동작은 이번에 안 바꿈: research R5.
