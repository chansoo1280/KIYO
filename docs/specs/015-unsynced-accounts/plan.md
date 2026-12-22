# Implementation Plan: 동기화되지 않는 계정과 사유 보기

**Branch**: `claude/project-thread-4oohvk` (014·015·016·003 US4를 한 PR로 `dev`에 올린다) | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

## Summary

빠지는 이유를 정하는 함수 하나를 `models/autofillEligibility.ts`에 두고, 화면과 동기화가 함께 쓴다. 동기화는 이유가 없는 계정만 보낸다.

- 아이디: 값이 있는 첫 `email`·`text` 필드. 비밀번호: 마지막 `password` 필드의 값. 공백은 다듬지 않는다(Android `AccountMapper`와 같다)
- Android는 저장하지 못한 계정의 `id`를 `failedIds`로 돌려준다. 읽다가 빠진 계정도 실패로 센다
- 실패한 계정은 `sessionStore`의 메모리 값으로만 두고 잠금·볼트 변경 때 지운다
- 판단이 어긋나지 않게 `android/app/src/test/resources/autofill-eligibility.json` 하나를 Vitest와 `AccountMapperTest`가 함께 읽는다(SC-003)

## Constitution Check

| 항목 | 결과 |
| --- | --- |
| §3 주석 | 코드 주석 없음 |
| §4 레이어 | 판단은 `models`, 화면은 `pages/Settings` |
| §5 보안 | 필드 값은 화면·로그·저장소에 남기지 않음 |
| §6 테스트 | 단위 테스트를 함께 쓰고 기존 기준을 낮추지 않음. Kotlin 테스트는 CI `android` 잡에서 확인 |
| §10 문서 | 같은 PR에서 관련 스펙을 고침 |

위반 없음.

## 바꿀 곳

```
src/models/autofillEligibility.ts (새), src/models/account.ts
src/pages/Settings/UnsyncedAccountsPage.tsx (새), src/App.tsx   /settings/autofill/unsynced
src/pages/Settings/components/AutofillSection.tsx               개수 항목
src/pages/Accounts/AccountEdit/index.tsx                        목록에서 왔으면 저장 뒤 목록으로
android/.../autofill/repository/AutofillRepository.kt           SyncOutcome(failedIds)
android/.../capacitor/AutofillSyncManager.kt, KiyoAutofillPlugin.kt
```

## 검증

- `autofillEligibility.test.ts`(공유 자료, 사유 겹침, 순서), `UnsyncedAccountsPage.test.tsx`, `AccountEdit` 돌아가기 테스트, `AccountMapperTest` 공유 자료 테스트
