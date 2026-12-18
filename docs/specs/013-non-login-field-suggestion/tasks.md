---

description: "013 로그인이 아닌 입력칸 추천 막기 작업 목록"
---

# Tasks: 로그인이 아닌 입력칸에 자동완성 추천 띄우지 않기

**Input**: [spec.md](spec.md), [plan.md](plan.md), [research.md](research.md)

**Tests**: 재현 테스트를 먼저 쓰고, 고치기 전 커밋에서 CI로 실패하는지 본다(SC-004, 헌법 §6).

## 경로

- KIYO 앱: `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/`
- 단위 테스트: `android/app/src/test/java/io/github/chansoo1280/kiyo/autofill/detection/`
- E2E: `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/`
- 테스트 앱: `android/autofill-test-host/src/main/`

## tasks에서 정한 것

- 반복 실행(SC-002): 실행 스크립트에 인자를 더하지 않고, E2E 테스트 안에서 채팅 화면을 5번 다시 띄워 확인한다.
- 재현 확인(SC-004): 테스트만 담은 첫 커밋을 PR에 먼저 올려 CI 단위 테스트와 `android-e2e` 잡 a가 실패하는지 보고, 고친 커밋을 그 뒤에 올린다.

## Phase 1: 재현 테스트 (US3)

- [x] T001 [P] [US3] `GeminiChatScreenDetectionTest.kt`: 제미나이 채팅 화면(여러 줄 입력칸, 리소스 이름 붙은 버튼 5개, 진행 표시줄 1개, 비밀번호 칸 없음)에서 아이디·비밀번호 칸이 없다고 판단하는지(FR-007). 패키지 이름을 안 보는지, 위젯 제외, 여러 줄 제외, 비밀번호 칸 없는 화면의 아이디 표시 요구, 아이디만 받는 화면과 로그인 화면이 그대로인지도 함께 본다
- [x] T002 [P] [US3] `FieldScoringRulesTest.kt`: 키워드 낱말 단위 인정·불인정 목록(FR-008)
- [x] T003 [P] [US3] 테스트 앱 `ChatScreenActivity.kt`, `res/values/ids.xml`(이름에 "id"가 다른 낱말 안에 든 `guide_prompt_input`), 매니페스트 등록(FR-009)
- [x] T004 [US3] `e2e/pageobjects/ChatScreenPage.kt`, `UsernameFieldAutofillE2ETest.chatScreenShowsNoSuggestion`: 채팅창을 5번 눌러 추천이 안 뜨는지 보고, 마지막에 앱 로그인 화면 추천이 그대로 뜨는지 확인한다
- [x] T005 [US3] 테스트만 담은 커밋을 올려 CI에서 실패하는지 본다(SC-004)

## Phase 2: 감지 규칙 (US1, US2)

- [x] T006 [US1] `FieldScoringRules.kt`: `keywordWords`·`containsUsernameKeyword`(FR-002), `isMultiLineText`, 위젯 클래스 제외(FR-003)
- [x] T007 [US1] `viewnode/HtmlAttributeExtractor.kt`: 대소문자 그대로의 HTML 속성 읽기(`getRawAttribute`)
- [x] T008 [US1] `FieldScorer.kt`: 아이디 키워드는 리소스 이름·안내 문구·`aria-label`·HTML `name`·`id`에서 낱말 단위로(FR-001·002), 비밀번호 키워드도 리소스 이름만(FR-001), 여러 줄 입력칸 제외(FR-004), 아이디 표시 여부 기록
- [x] T009 [US1] `FieldCandidate.kt`에 `hasUsernameSignal`, `FieldDetector.findUsernameCandidate`에서 비밀번호 칸이 없으면 아이디 표시 있는 후보만 고른다(FR-005)
- [x] T010 [US2] 기존 단위 테스트(`NaverLikeFormDetectionTest`, `FieldScorerTest`, `FieldScoringRulesTest`)와 E2E(`UsernameFieldAutofillE2ETest`, `AutofillE2ETest`)가 그대로 통과하는지 CI로 본다(FR-006, SC-003)

## Phase 3: 문서

- [x] T011 [P] `docs/specs/autofill.md` AFR-3 시나리오와 수락 기준 AC-14(FR-010)
- [x] T012 [P] `docs/specs/testing.md` 채팅 화면, `android/run-autofill-e2e.ps1` 테스트 목록(FR-010)

## 남는 일

- SC-005 실제 기기 수동 확인(제미나이 채팅창, 네이버 앱·웹 로그인)은 릴리스 전에 사용자가 한다.
