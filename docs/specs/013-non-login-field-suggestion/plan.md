# Implementation Plan: 로그인이 아닌 입력칸에 자동완성 추천 띄우지 않기

**Branch**: `fix/non-login-field-suggestion` (`dev` 대상 PR) | **Date**: 2026-12-17 | **Spec**: [spec.md](spec.md)

## Summary

제미나이 앱 채팅창을 누르면 KIYO 추천이 뜬다. 에뮬레이터 기록(research R1)으로 본 원인은 세 가지다.

1. 칸 이름 키워드를 `패키지:리소스이름` 전체에서 글자 단위로 찾아, 패키지 이름 `android` 안의 "id"가 아이디 키워드로 잡혔다(+30).
2. 비밀번호 칸이 없는 화면인데, 글 입력 종류(+10)와 EditText 기본 점수(+5)만 더해 45점으로 아이디 후보가 됐다.
3. 버튼·진행 표시줄도 입력칸으로 보고 점수를 매겼다.

고치는 방향은 이렇다.

- 키워드는 칸 자신의 리소스 이름만, 낱말 단위로 찾는다(FR-001·002).
- 버튼 같은 위젯은 후보에서 뺀다(FR-003).
- 여러 줄 입력칸은 명시 힌트가 없으면 아이디 후보가 아니다(FR-004).
- 비밀번호 칸이 없는 화면에서는 아이디 표시가 하나 이상 있어야 한다(FR-005).

012 동작(비밀번호 칸 앞 칸 규칙, 웹 라벨·크롬 판단, 제외 HTML 종류)은 그대로 둔다.

## Technical Context

- Kotlin(`android/app`), 테스트 앱 `android/autofill-test-host`. React 쪽 변경 없음, 새 의존성 없음.
- 저장 형식, 인증 흐름, 계정 매칭(AFR-4), 저장 경로(`onSaveRequest`) 변경 없음.
- 테스트: JVM 단위(Robolectric, mockk), Android E2E(UI Automator, CI `android-e2e` 잡 a).

## Constitution Check

| 항목 | 결과 |
| --- | --- |
| §5 네트워크 금지 | 통과. 테스트 화면은 앱 안 네이티브 화면 |
| §3 주석 | 코드 주석 없음 |
| §4 레이어 | 판단 규칙은 `autofill/detection`에만 |
| §6 테스트 | 재현 단위 테스트·E2E를 먼저 쓰고, 기존 테스트는 지우거나 기준을 낮추지 않음 |
| §10 필수 스펙 | 같은 PR에서 `autofill.md`(AFR-3, 수락 기준), `testing.md` 고침 |

위반 없음. Complexity Tracking 없음.

## 바꿀 곳

```
android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/detection/
  FieldScoringRules.kt   낱말 단위 키워드 찾기, 위젯 제외, 여러 줄 판단
  FieldScorer.kt         리소스 이름만 보기, 아이디 표시 여부 기록, 여러 줄 제외
  FieldCandidate.kt      hasUsernameSignal 필드
  FieldDetector.kt       비밀번호 칸 없는 화면에서 아이디 표시 없는 후보 버림
android/app/src/test/.../autofill/detection/
  GeminiChatScreenDetectionTest.kt (새)  FieldScoringRulesTest.kt (키워드 낱말 테스트)
android/autofill-test-host/src/main/
  java/com/kiyo/autofilltest/ChatScreenActivity.kt (새), res/values/ids.xml (새), AndroidManifest.xml
android/app/src/androidTest/.../
  autofill/UsernameFieldAutofillE2ETest.kt (채팅 화면 테스트), e2e/pageobjects/ChatScreenPage.kt (새)
docs/specs/autofill.md, docs/specs/testing.md, android/run-autofill-e2e.ps1 (목록 주석)
```

## 검증

- 새 단위 테스트가 고치기 전 코드에서 실패하고 고친 뒤 통과한다.
- `NaverLikeFormDetectionTest`, `FieldScorerTest`, `FieldScoringRulesTest`가 그대로 통과한다(012 동작 유지).
- CI `android-e2e` 잡 a에서 채팅 화면 E2E(5번 반복)와 기존 `UsernameFieldAutofillE2ETest`·`AutofillE2ETest`가 통과한다.
