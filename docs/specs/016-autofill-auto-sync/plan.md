# Implementation Plan: 자동완성 자동 동기화

**Branch**: `claude/project-thread-4oohvk` (014·015·016·003 US4를 한 PR로 `dev`에 올린다) | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

## Summary

"언제 동기화할지"는 여러 곳에서 요청만 하고, "무엇을 할지"는 `persistence/autofillSync.ts` 한 곳이 실행하는 순간의 상태로 정한다.

1. 요청은 한 줄로 선다. 네이티브 호출은 한 번에 하나이고, 기다리는 요청은 하나로 합친다. 인증을 취소하면 기다리던 자동 요청은 인증 창 없이 실행한다.
2. 실행 순간의 판단:

| 상태 | 동작 |
| --- | --- |
| 볼트가 잠김 | 아무것도 안 함(FR-004, FR-011) |
| 볼트 저장이 실패한 상태 | 보내지 않고 반영 대기(US1-3) |
| 켜진 볼트, KIYO가 서비스 | 대상 계정 전체를 보냄 |
| 꺼진 볼트이거나 다른 볼트의 계정이 남음 | 빈 목록을 보냄 |
| 그 밖 | 아무것도 안 함(인증 창 없음) |

3. 인증 창: 계정 변경·스위치·수동은 띄운다. 볼트를 열 때는 다른 볼트의 계정이 남았거나 반영 대기일 때만 띄운다. 볼트를 닫을 때는 띄우지 않고, 지우지 못하면 반영 대기로 둔다.

## 상태

| 값 | 위치 | 저장 |
| --- | --- | --- |
| `autofillEnabledFiles`(켜진 볼트 이름 목록) | `settingsStore` | localStorage. 예전 `autofillEnabled`가 켜져 있으면 그때 볼트만 넣는다(P-5) |
| `autofillSource`(자동완성에 들어 있는 계정의 볼트) | `sessionStore` | localStorage |
| `autofillPending`(`null`·`waiting`·`failed`) | `sessionStore` | localStorage. 사실만 저장(FR-008) |
| `autofillSyncing`, `autofillFailedAccountIds` | `sessionStore` | 메모리만 |

네이티브를 부르기 전에 `autofillSource`와 `waiting`을 먼저 적는다. 도중에 앱이 꺼져도 남은 계정을 모르는 일이 없다.

## Constitution Check

| 항목 | 결과 |
| --- | --- |
| §3 주석 | 코드 주석 없음 |
| §4 레이어 | Store는 `persistence/autofillSyncPort.ts`로 요청만 하고, 실행은 persistence |
| §5 보안 | 새 키·권한 없음. `syncToAutofill()`이 유일한 브리지 호출. 볼트 이름만 이 기기에 저장 |
| §6 테스트 | 단위 테스트를 함께 쓰고 기존 기준을 낮추지 않음. Kotlin 테스트는 CI `android` 잡에서 확인 |
| §10 문서 | 같은 PR에서 관련 스펙을 고침 |

위반 없음.

## 바꿀 곳

```
src/persistence/autofillSyncPort.ts (새), autofillSync.ts (새)
src/persistence/vaultPersistence.ts    열기·만들기·가져오기·닫기·이름 변경·삭제
src/store/accountStore.ts              저장 성공 뒤 요청, syncToAutofill이 결과를 돌려줌
src/store/settingsStore.ts, sessionStore.ts
src/pages/Auth.tsx, Home.tsx, RootRedirect.tsx   볼트를 연 뒤 요청
src/pages/Settings/components/AutofillSection.tsx, AccountEdit 안내
android/.../capacitor/KiyoAutofillPlugin.kt      promptAuth 옵션
```

`useFileAuthGuard`는 PIN 없는 볼트를 화면마다 다시 읽으므로 `loadVaultToStores` 안에서는 요청하지 않는다.

## 검증

- `autofillSync.test.ts`: 위 표의 모든 줄, 인증 취소, 합치기, 볼트 전환, 잠금(SC-002·SC-003·SC-004)
- 저장 실패·이름 변경·삭제·이전 버전 값 옮기기 테스트
- 시간 목표(SC-001·SC-005)는 저장이 동기화를 기다리지 않는 것을 테스트로 확인하고, 실제 시간은 기기에서 본다.
