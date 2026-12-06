# Implementation Plan: 계정별 자동완성 사용 여부

**Branch**: `feat/account-autofill` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md) | **Data model**: [data-model.md](data-model.md) | **Tasks**: [tasks.md](tasks.md)

배경과 결정 경위는 [docs/plans/2026-12-06-ui-fr12-account-autofill.md](../../plans/2026-12-06-ui-fr12-account-autofill.md). 이 문서가 설계의 기준이다.

## Summary

`Account`와 `Template`에 선택 필드 `autofillEnabled`를 더한다. 계정 편집 화면 제목 아래에 스위치를 두고, 꺼지면 웹사이트·패키지명 입력을 숨긴다(값은 유지). 자동완성 동기화가 보내는 목록에서 꺼진 계정을 빼고, Android 쪽 `AccountMapper`도 꺼진 계정을 버린다. 동기화 시점은 그대로(수동)이고, 스위치를 바꾸면 설정에서 동기화하라는 안내를 보인다(FR-008).

## Technical Context

- TypeScript(strict), React 19, Zustand, Vitest + Testing Library, Playwright web e2e, Kotlin(JUnit 단위 테스트, 계측 e2e).
- 스위치 컴포넌트: `src/components/Switch.tsx`(FR-11, 이미 `dev`에 있음).

### 지금 코드에서 확인한 사실 (2026-12-06, `dev`)

1. **실제 동기화 경로는 하나다**: 설정 > 자동완성 화면의 "동기화" 버튼(`src/pages/Settings/components/AutofillSection.tsx`의 `syncAccounts`). 이 함수는 `useAccountStore`의 `accounts`(전체 `Account` 객체)를 그대로 `JSON.stringify`해서 `KiyoAutofill.syncAccountsFromReact`로 보낸다.
2. `src/store/accountStore.ts`의 `syncToAutofill`과 `getAutofillAccounts`는 **아무 곳에서도 호출되지 않는다**(테스트에서만 쓴다). 게다가 `getAutofillAccounts`가 만드는 `{ username, password, domain, … }` 모양은 Android `AccountMapper.parseReactAccount`가 읽는 모양(`fields` 배열)과 다르다. 그래서 **`getAutofillAccounts`에 필터를 넣는 것만으로는 아무 효과가 없다**(예전 계획 문서의 해당 단계는 이 문서로 대체한다).
3. Android `AutofillRepository.syncAndRebuildIndex`는 테이블을 비우고 받은 목록을 다시 넣는다(전체 교체). 빠진 계정을 지우는 추가 처리는 필요 없다.
4. Android `AccountMapper.parseReactAccount`(`android/app/src/main/java/com/kiyo/app/autofill/repository/AccountMapper.kt`)는 `fields`에서 `password`, `email`/`text`만 읽고, 아이디나 비밀번호가 없으면 `null`을 돌려 건너뛴다.
5. `AccountEdit`의 저장은 `{ ...effectiveAccount, title, … }`로 기존 계정을 펼친다. 그래서 `autofillEnabled`를 켜짐으로 되돌릴 때 **명시적으로 `undefined`를 넣어야** 예전 `false`가 남지 않는다.

## 설계

### 1. 해석 함수 한 곳 (`src/models/account.ts`)

```ts
export const isAutofillEnabled = (x: { autofillEnabled?: boolean }): boolean =>
  x.autofillEnabled !== false;
export const toStoredAutofillEnabled = (enabled: boolean): false | undefined =>
  enabled ? undefined : false;
export const selectAutofillSyncAccounts = (accounts: Account[]): Account[] =>
  accounts.filter(isAutofillEnabled);
```

### 2. 동기화 목록 (React)

- `AutofillSection.syncAccounts`: `JSON.stringify(accounts)` → `JSON.stringify(selectAutofillSyncAccounts(accounts))`.
- `accountStore.syncToAutofill`: `getAutofillAccounts()` 대신 `selectAutofillSyncAccounts(get().accounts)`를 보낸다(설정 화면 버튼과 같은 모양). 전역 설정·서비스 확인은 지금 코드 그대로 둔다. `getAutofillAccounts`에도 같은 필터를 넣어 두 함수가 어긋나지 않게 한다.

### 3. Android 방어 (`AccountMapper.parseReactAccount`)

- 함수 맨 앞에서 `if (json.has("autofillEnabled") && !json.optBoolean("autofillEnabled", true)) return null`. React 쪽이 빠뜨려도 꺼진 계정이 DB에 들어가지 않는다.
- `AccountMapperTest.kt`에 테스트 추가. Android 변경 후 `npx cap sync android`(헌법 §5).

### 4. 수동 동기화 안내 (FR-008)

- 저장할 때 동기화를 부르지 않는다(사용자 결정 2026-12-06). `accountStore.syncToAutofill`은 지금처럼 어디서도 부르지 않지만, 나중에 쓰일 때 어긋나지 않게 설계 2대로 고쳐 둔다.
- `AccountEdit`은 화면을 연 때의 값(`initialAutofillEnabled`)을 기억한다. 현재 스위치 값이 그것과 다르면 `AccountTitleSection`이 스위치 행 아래에 안내 문장 "저장한 뒤 설정 > 자동완성에서 '동기화'를 눌러야 자동완성에 반영됩니다"를 보인다. 새 계정은 처음 값이 템플릿 기본값이다.

### 5. 화면

- `AccountEdit/index.tsx`: `const [autofillEnabled, setAutofillEnabled] = useState<boolean>(초기값)`. 초기값: 수정이면 `isAutofillEnabled(account)`, 새 계정이면 템플릿을 찾아 `isAutofillEnabled(template)`, `default-template`이거나 못 찾으면 `true`. 템플릿은 이미 있는 `templates`(`useTemplateStore`)와 `effectiveAccount.templateId`로 찾는다(같은 파일 62~80줄 근처 템플릿 필드 로딩 코드와 같은 방식).
- 저장 객체에 `autofillEnabled: toStoredAutofillEnabled(autofillEnabled)`.
- `AccountTitleSection.tsx`: props `autofillEnabled: boolean`, `onAutofillEnabledChange: (v: boolean) => void` 추가. 제목 `Input` 바로 다음에 보이는 글자 "자동완성 사용"(설명 "끄면 이 계정은 자동완성 후보에 나오지 않습니다")과 `Switch label="자동완성 사용"`이 있는 행. `Switch`는 보이는 글자 없이 `aria-label`만 "자동완성 사용 켜짐/꺼짐"으로 만든다. `autofillEnabled`가 `false`면 웹사이트 URL `Input`, 패키지명 `Input`, 사이트 선택 버튼과 선택된 프리셋 표시 블록(`<div className="mt-3">` 전체)을 렌더하지 않는다. 태그 입력은 그대로.
- `TemplateEdit/index.tsx`: `form`에 `autofillEnabled` 포함(초기값은 템플릿의 `isAutofillEnabled`, 새 템플릿 `true`). 이름·설명 입력 다음에 같은 모양의 행(글자 "자동완성 사용 기본값", `Switch label="자동완성 사용 기본값"`). 저장 시 `toStoredAutofillEnabled`.

## Constitution Check (`CONSTITUTION.md`)

| 항목 | 결과 |
| --- | --- |
| §4 볼트 전체 객체 암호화 | 통과. 필드는 계정·템플릿 레코드 안에 있고 볼트와 함께 암호화된다 |
| §5 저장 형식 변경 | 선택 필드 추가. spec-kit 절차로 진행, `data-structure.md` 갱신, 호환 샘플 추가. 버전은 올리지 않는다(이유: [data-model.md](data-model.md)) |
| §5 Android 변경 후 `npx cap sync android` | `AccountMapper.kt` 변경이 있으므로 필요 |
| §3 주석 금지 | 통과(코드 주석 없음) |
| §6 테스트 | 단위(React, Kotlin), web e2e, 호환 샘플, Android 계측 e2e 추가 |
| §10 필수 스펙 갱신 | `data-structure.md`, `autofill.md`, `account-crud.md`, `template-crud.md`, `ui.md`(FR-12 "미구현" 문구 삭제), 흐름이 바뀌면 `ux.md` |

## 위험

- `data-structure.md` 2장의 "형식을 바꾸면 버전을 올린다" 문장과 다르다. 선택 필드 추가는 버전을 올리지 않는다는 예외를 같은 PR에서 그 문장에 덧붙인다.
- 끄고 저장한 뒤 동기화하지 않으면 그 계정이 계속 후보로 뜬다. 사용자가 고른 동작이며 편집 화면 안내로 알린다.
