# Tasks: 자동완성 자동 동기화

**Input**: [spec.md](spec.md), [plan.md](plan.md)

- [x] T001 [US2] `settingsStore` 볼트별 켜짐과 이전 값 옮기기(FR-003, FR-013), 테스트
- [x] T002 [US2] `sessionStore` 상태와 이전 값 옮기기, 테스트
- [x] T003 [US3] 플러그인 `promptAuth` 옵션
- [x] T004 [US1] `syncToAutofill`이 결과를 돌려주게 하고 `autofillSyncPort`·`autofillSync` 만들기, 테스트(FR-002~FR-006)
- [x] T005 [US1] 계정 추가·수정·삭제 저장 뒤 요청, 저장 실패 뒤 다시 저장되면 요청
- [x] T006 [US2] 볼트 열기·잠금 해제·만들기·가져오기·닫기·이름 변경·삭제 연결
- [x] T007 [US3] 자동완성 설정: 스위치, 수동 동기화, 반영 대기·실패·지우기 안내(FR-007, FR-009, FR-012)
- [x] T008 [US1] 계정 편집·미동기화 목록 안내는 자동 동기화가 동작하지 않을 때만(FR-010)
- [x] T009 [US3] 자동 인증 창이 생긴 뒤에도 Android E2E가 통과하는지 확인 (2026-12-22, 두 그룹 모두 통과해 테스트 수정은 필요 없었음)
- [x] T010 `autofill.md`, `security.md`, `settings.md`, `ui.md`, `ux.md`, `data-structure.md` 고치기(FR-014)

## 남는 일

- 실제 기기에서 SC-001·SC-005 시간 확인
