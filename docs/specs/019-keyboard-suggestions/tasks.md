# Tasks: 키보드 위 자동완성 추천

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## 단계 A

- [x] T001 [US3] `keyboardSuggestions` 설정과 플러그인 `setKeyboardSuggestionsAllowed`, 상태 `keyboardSuggestionsSupported`, 자동완성 설정 스위치, 사용자 가이드, 테스트(FR-009)
- [x] T002 [US1] `kiyo://settings/autofill` 딥링크, 테스트(FR-008)
- [x] T003 [US1] `KeyboardSuggestionSettings`, `InlinePresentationFactory`, `autofill_service.xml` 선언, 단위 테스트(FR-002, FR-004, FR-007)
- [x] T004 [US1] `DatasetFactory`, `FillResponseBuilder`, `KiyoAutofillService`에 연결. 계정이 받는 개수보다 많으면 칸 아래 목록(단계 B에서 없앰)
- [x] T005 [US2] 잠금 해제 항목과 인증 뒤 응답(FR-005, FR-006)
- [x] T006 테스트용 키보드(지원, 미지원)와 `KeyboardSuggestionE2ETest`, 기존 E2E는 스위치를 끄고 실행(FR-012)
- [x] T007 문서 고치기(FR-016)
- [ ] T008 갤럭시 A35에서 SC-001, SC-002 확인. 병합 뒤로 미룸([device-checks.md](../device-checks.md))

## 단계 B

- [x] T009 [US4] 인덱스 DB 칸 `account_key`와 표 `autofill_usage`, 동기화 때 정리와 비우기, 단위 테스트(FR-015)
- [x] T010 [US4] `SuggestionUsageRecorder`(FR-015)
- [x] T011 [US4] `SuggestionOrder`와 응답 순서, 단계 A의 임시 처리 없애기(FR-013)
- [x] T012 [US4] "모두 보기"와 `AutofillPickerActivity`(FR-013, FR-014)
- [x] T013 [US4] E2E와 문서 고치기(FR-012, FR-016)
