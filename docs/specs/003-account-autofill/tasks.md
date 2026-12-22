# Tasks: 계정별 자동완성 사용 여부

**Input**: [spec.md](spec.md), [plan.md](plan.md), [data-model.md](data-model.md). 공통 규칙(브랜치, 주석 금지, 확인 명령, 테스트를 지우지 않기)은 [docs/plans/2026-12-06-ui-plans-index.md](../../plans/2026-12-06-ui-plans-index.md) "모든 계획에 공통인 규칙"을 따른다.

**읽는 법**: 위에서 아래 순서로 한다. `[P]`는 앞 작업이 끝났다면 서로 독립이라 순서를 바꿔도 된다. `[US1]` 등은 [spec.md](spec.md)의 사용자 이야기. 각 작업의 "완료 조건"을 모두 만족해야 체크한다. 줄 번호는 2026-12-06 `dev` 기준이라 달라졌을 수 있다. 이름으로 찾는다.

**시작 전**: `git fetch origin dev && git checkout -b feat/account-autofill origin/dev`. `src/components/Switch.tsx`가 있는지 확인한다(FR-11). 없으면 멈추고 사용자에게 알린다.

## Phase 1: 모델

- [x] T001 [US1] `src/models/account.ts`
  - `Account`에 `autofillEnabled?: boolean;`을 `packageNames?` 다음 줄에 추가.
  - 파일 끝에 [plan.md](plan.md) 설계 1의 세 함수 `isAutofillEnabled`, `toStoredAutofillEnabled`, `selectAutofillSyncAccounts`를 그대로 추가(`export const`).
  - 새 테스트 `src/models/account.test.ts`: `isAutofillEnabled({})`=true, `({autofillEnabled:true})`=true, `({autofillEnabled:false})`=false. `toStoredAutofillEnabled(true)`=undefined, `(false)`=false. `selectAutofillSyncAccounts`가 `false`인 계정만 빼고 순서를 유지.
  - 완료 조건: `npx vitest run src/models/account.test.ts` 통과.
- [x] T002 [US3] `src/models/template.ts`: `Template`에 `autofillEnabled?: boolean;`을 `fields` 위에 추가. 완료 조건: `npx tsc -b` 통과.

## Phase 2: 동기화에서 빼기 (React)

- [x] T003 [US1] `src/pages/Settings/components/AutofillSection.tsx`의 `syncAccounts`: `const accountsJson = JSON.stringify(accounts);` → `JSON.stringify(selectAutofillSyncAccounts(accounts))`. import는 `@/models/account`.
  - 테스트: 새 파일 `src/pages/Settings/components/AutofillSection.test.tsx`. `@capacitor/core`의 `Capacitor.getPlatform`을 `"android"`로 모킹하고(`vi.mock`), `useAccountStore`에 켜진 계정 1개와 `autofillEnabled: false` 계정 1개를 넣은 뒤 "동기화" 버튼을 누른다. `KiyoAutofill.syncAccountsFromReact`(이미 `src/test/common.setup.ts`에서 모킹됨)가 받은 `accountsJson`을 `JSON.parse`해서 길이 1이고 켜진 계정의 `id`만 있는지 확인. 버튼 이름은 화면에서 `getByRole("button", { name: /동기화/ })`로 찾는다. 다른 모킹이 필요하면 `src/pages/Settings/index.test.tsx`의 모킹 방식을 따라 한다.
  - 완료 조건: 새 테스트 통과. 필터를 지우면 테스트가 실패하는지 한 번 확인한다.
- [x] T004 [US1] `src/store/accountStore.ts`
  - `syncToAutofill`: `const accounts = await get().getAutofillAccounts();` → `const accounts = selectAutofillSyncAccounts(get().accounts);`. 나머지(전역 설정 확인, `isAutofillEnabled` 서비스 확인, 오류 처리)는 그대로.
  - `getAutofillAccounts`: `for (const account of accounts) {` 바로 다음 줄에 `if (!isAutofillEnabled(account)) continue;`.
  - 테스트(`src/store/accountStore.test.ts`): 기존 자동완성 추출 테스트 옆에 "`autofillEnabled: false` 계정은 `getAutofillAccounts`에서 빠진다", "값이 없는 계정은 포함된다" 추가. `syncToAutofill`이 플랫폼 android + 설정 켜짐 + 서비스 켜짐일 때 `syncAccountsFromReact`에 꺼진 계정 없이 `fields`를 가진 전체 계정 객체를 보내는지 테스트(모킹 방식은 같은 파일의 기존 테스트를 따른다).
  - 완료 조건: `npx vitest run src/store/accountStore.test.ts` 통과.

## Phase 3: Android 방어

- [x] T005 [P] [US1] `android/app/src/main/java/com/kiyo/app/autofill/repository/AccountMapper.kt`의 `parseReactAccount`: `try {` 바로 다음 줄에
  ```kotlin
  if (json.has("autofillEnabled") && !json.optBoolean("autofillEnabled", true)) return null
  ```
  - 테스트(`android/app/src/test/java/com/kiyo/app/autofill/repository/AccountMapperTest.kt`, 기존 테스트 형식을 따른다): 아이디·비밀번호가 있는 계정 JSON에 `"autofillEnabled": false` → `null`; `true` → 파싱됨; 키 없음 → 파싱됨.
  - 완료 조건: `cd android && ./gradlew testDebugUnitTest --tests "*AccountMapperTest*"` 통과. 이어서 저장소 루트에서 `npx cap sync android`.
  - 이 작업은 Android 빌드 도구가 있는 곳에서 한다. 로컬에 없으면 PR을 올려 CI `android` 잡 결과로 확인한다.

## Phase 4: 화면

- [x] T006 [US1][US2] `src/pages/Accounts/AccountEdit/components/AccountTitleSection.tsx`
  - props에 `autofillEnabled: boolean`, `onAutofillEnabledChange: (enabled: boolean) => void`, `showAutofillSyncHint: boolean` 추가.
  - 제목 `<Input label="제목" … />` 바로 다음에 한 줄 행을 추가한다: 왼쪽에 보이는 글자 "자동완성 사용"과 그 아래 작은 설명 "끄면 이 계정은 자동완성 후보에 나오지 않습니다", 오른쪽에 `<Switch label="자동완성 사용" checked={autofillEnabled} onChange={onAutofillEnabledChange} />`. `Switch`(`src/components/Switch.tsx`)는 보이는 글자를 그리지 않고 `aria-label`을 `"자동완성 사용 켜짐"`/`"자동완성 사용 꺼짐"`으로 만든다. 행 모양은 `src/pages/Settings/components/AutofillSection.tsx`에서 `Switch`를 둔 행을 참고한다.
  - `showAutofillSyncHint`가 `true`면 스위치 행 바로 아래에 `<p className="mt-1 text-left text-xs text-[var(--color-text-muted)]">저장한 뒤 설정 &gt; 자동완성에서 '동기화'를 눌러야 자동완성에 반영됩니다</p>`.
  - `autofillEnabled`가 `false`면 웹사이트 URL `Input`, 패키지명 `Input`, `<div className="mt-3">`(사이트 선택 버튼 + 선택된 프리셋 표시) 세 덩어리를 렌더하지 않는다(`{autofillEnabled && (<>…</>)}`). `TagInput`은 항상 렌더.
  - 완료 조건: `npx tsc -b`는 T007까지 끝나야 통과한다.
- [x] T007 [US1][US2][US3] `src/pages/Accounts/AccountEdit/index.tsx`
  - import: `isAutofillEnabled`, `toStoredAutofillEnabled`, `useAccountStore`(이미 있음).
  - 상태: `const [autofillEnabled, setAutofillEnabled] = useState<boolean>(() => …)`. 초기값: 수정 모드(`!isNew`)면 `isAutofillEnabled(effectiveAccount)`. 새 계정이면 `effectiveAccount.templateId`가 `"default-template"`이거나 비어 있으면 `true`, 아니면 `templates.find((t) => t.id === String(effectiveAccount.templateId))`가 있으면 `isAutofillEnabled(그 템플릿)`, 없으면 `true`. 같은 파일의 템플릿 필드 로딩 코드(`if (isNew && effectiveAccount.templateId) {`)가 템플릿을 찾는 방식을 따른다. 템플릿 목록이 늦게 들어오는 경우를 위해 그 로딩 코드가 `useEffect`라면 같은 `useEffect` 안에서 `setAutofillEnabled`도 한다.
  - `handleSave`의 `updatedAccount`에 `autofillEnabled: toStoredAutofillEnabled(autofillEnabled),`를 추가(`packageNames` 다음). 켜짐이면 `undefined`가 들어가 예전 `false`를 덮는다.
  - `handleSave`의 `useCallback` 의존성 배열에 `autofillEnabled`를 추가.
  - **(FR-008)** 초기값을 정할 때 같은 값을 `initialAutofillEnabled` 상태에도 넣는다(템플릿이 늦게 들어와 초기값을 다시 정하면 둘 다 갱신). 저장할 때 동기화를 부르지 **않는다**.
  - `<AccountTitleSection … autofillEnabled={autofillEnabled} onAutofillEnabledChange={setAutofillEnabled} showAutofillSyncHint={autofillEnabled !== initialAutofillEnabled} />`.
  - 테스트(`src/pages/Accounts/AccountEdit/index.test.tsx`, 기존 모킹을 따른다):
    1. 새 계정: 스위치 `getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ })`의 `aria-checked`가 `"true"`이고 `getByLabelText("웹사이트 URL (자동완성용)")`가 보인다.
    2. 스위치를 누르면 웹사이트 URL·패키지명 입력과 "자주 쓰는 사이트에서 선택" 버튼이 사라진다.
    3. 웹사이트 URL·패키지명이 있는 계정을 수정 → 끄고 저장 → `updateAccount`가 받은 객체에 `autofillEnabled: false`, `websiteUrl`, `packageNames`가 원래 값 그대로.
    4. `autofillEnabled: false`인 계정을 수정 → 켜고 저장 → 받은 객체의 `autofillEnabled`가 `undefined`.
    5. `autofillEnabled: false`인 템플릿으로 새 계정 → 스위치가 꺼진 채 시작.
    6. 스위치를 한 번 누르면 "저장한 뒤 설정 > 자동완성에서 '동기화'를 눌러야 자동완성에 반영됩니다" 문장이 보이고, 한 번 더 누르면 사라진다. 저장해도 `syncToAutofill`과 `KiyoAutofill.syncAccountsFromReact`는 호출되지 않는다.
  - 완료 조건: `npx vitest run src/pages/Accounts/AccountEdit` 통과.
- [x] T008 [US3] `src/pages/Templates/TemplateEdit/index.tsx`
  - `form` 상태 타입은 `Omit<Template, "id" | "createdAt" | "updatedAt">`이므로 `autofillEnabled`가 자동으로 들어간다. 기존 템플릿을 불러오는 곳(`name: template.name,` 근처)에 `autofillEnabled: toStoredAutofillEnabled(isAutofillEnabled(template)),`, 새 템플릿 초기값(`name: "",` 근처)에 `autofillEnabled: undefined,`.
  - 이름·설명 입력 다음에 T006과 같은 모양의 행(보이는 글자 "자동완성 사용 기본값", 설명 "이 템플릿으로 만든 계정의 자동완성 사용 초기값", `<Switch label="자동완성 사용 기본값" …>`). `checked={isAutofillEnabled(form)}`, 바뀌면 `setForm((f) => ({ ...f, autofillEnabled: toStoredAutofillEnabled(v) }))`.
  - `src/store/templateStore.ts`의 `addTemplate`(`...template`)과 `updateTemplate`(`{ ...t, ...patch }`)은 받은 객체를 펼쳐 저장하므로 고칠 필요가 없다. `autofillEnabled: undefined`를 넘기면 예전 `false`를 덮는다.
  - 테스트(`src/pages/Templates/TemplateEdit/index.test.tsx`): 기존 템플릿은 스위치 켜짐, 끄고 저장하면 `updateTemplate`이 `autofillEnabled: false`를 받는다, 다시 켜고 저장하면 `undefined`.
  - 완료 조건: `npx vitest run src/pages/Templates` 통과.

## Phase 5: 호환 샘플과 web e2e

- [x] T009 [US1][US2] web e2e `e2e/03-account-crud.spec.ts`(또는 새 `e2e/17-account-autofill.spec.ts`. 기존 파일 이름 규칙 `NN-이름.spec.ts`를 따른다)
  - 시나리오: 볼트 생성(`e2e/utils/vault-creation.ts`의 `createVault`) → "로그인" 템플릿으로 계정 생성, 웹사이트 URL `https://example.com`, 패키지명 `com.example.app` 입력, 저장 → 상세에서 편집 → "자동완성 사용" 스위치 끄기 → 웹사이트 URL 입력이 안 보이고 "'동기화'를 눌러야" 안내가 보임 확인 → 저장 → 다시 편집 → 스위치가 꺼져 있음 확인 → 켜기 → 웹사이트 URL 입력 값이 `https://example.com`, 패키지명이 `com.example.app`인지 확인.
  - 템플릿 시나리오: 템플릿 목록에서 "로그인" 편집 → "자동완성 사용 기본값" 끄기 → 저장 → 그 템플릿으로 새 계정 → 스위치가 꺼져 있음.
  - locator는 역할·이름으로 찾는다(`getByRole("switch", { name: /^자동완성 사용 (켜짐|꺼짐)$/ })`, 상태는 `aria-checked`). 페이지 객체가 필요하면 `e2e/pages/`에 메서드를 더한다.
  - 완료 조건: `npx playwright test e2e/<파일> --trace off` 통과.
- [x] T010 [P] 호환 샘플: `e2e/fixtures/vault-files/generate.mjs`에 v1 평문 샘플 `v1-plain-autofill-disabled.json`을 만드는 코드를 추가한다(기존 `legacyVault` 모양을 복사해 계정 하나에 `autofillEnabled: false`, 템플릿 하나에 `autofillEnabled: false`). `node e2e/fixtures/vault-files/generate.mjs`로 파일을 만든다(기존 파일은 `--force` 없이는 덮어쓰지 않는다).
  - `e2e/16-vault-file-versions.spec.ts`에 케이스 추가: 이 샘플을 불러오기로 열면 계정이 목록에 보이고, 편집 화면의 스위치가 꺼져 있다. 기존 샘플(값 없음)로 연 계정의 스위치는 켜져 있다.
  - 완료 조건: `npx playwright test e2e/16-vault-file-versions.spec.ts --trace off` 통과.

## Phase 6: Android 계측 e2e

- [x] T011 [US1] `android/app/src/androidTest/java/com/kiyo/app/autofill/AutofillE2ETest.kt`에 `@Test fun disabledAccountExcluded()` 추가.
  - 준비: `ensureEnvironment()`가 만드는 기본 계정(`env.account`)은 그대로 둔다. 같은 도메인(`env.account.domain`)에 아이디가 다른 두 번째 계정(예: `"disabled-" + env.account.username`)을 만들고, 편집 화면에서 "자동완성 사용" 스위치를 끈 뒤 저장한다. 페이지 객체에 필요한 메서드(`AccountEditPage.setAutofillEnabled(enabled: Boolean)`: 접근성 이름이 "자동완성 사용 켜짐" 또는 "자동완성 사용 꺼짐"인 스위치를 찾아 상태가 다르면 누른다. 같은 파일의 기존 메서드가 WebView 요소를 찾는 방식(`WebViewTestHelper`)을 따른다)를 `android/app/src/androidTest/java/com/kiyo/app/e2e/pageobjects/AccountEditPage.kt`에 더한다.
  - 실행: 설정 > 동기화(`env.settingsPage.navigateToSettings(); clickSyncAccounts()`) → `env.autofillLogin.launch(env.account.domain)` → `clickUsernameField(env.account.username)`.
  - 확인: `waitForDropdown(env.account.username)`가 true, `isDropdownVisible("disabled-" + …)`가 false.
  - 완료 조건: CI `android` 잡 통과(이 잡은 `master` 대상 PR에서만 Android e2e를 돌린다. `dev` PR에서는 빌드·단위 테스트만 돈다). 기기 확인은 사용자가 한다. PR 설명에 "Android 기기 미확인"을 적는다.

## Phase 7: 스펙 반영과 마무리

- [x] T012 같은 PR에서 스펙 갱신:
  - `docs/specs/data-structure.md` 1장 Account·Template 항목에 `autofillEnabled?`와 해석([data-model.md](data-model.md)). 2장 "형식을 바꾸면 버전을 올리고" 문장 뒤에 "선택 필드 추가는 버전을 올리지 않고 샘플과 테스트만 더한다"를 덧붙인다.
  - `docs/specs/autofill.md`: 동기화 대상에서 꺼진 계정 제외, 동기화는 여전히 수동이라는 점과 편집 화면 안내(FR-008), Android 방어.
  - `docs/specs/account-crud.md`, `docs/specs/template-crud.md`: 스위치와 기본값.
  - `docs/specs/ui.md` FR-12 제목의 "(미구현, spec-kit 별도 진행)" 삭제.
  - 이 폴더 `spec.md`의 Status를 `Implemented`로, 이 파일의 체크 표시 갱신.
- [x] T013 확인 명령 전부 통과: `npx tsc -b`, `npx eslint .`, `npx vitest run`, `npx playwright test --trace off`. PR 제목 `feat(autofill): 계정별 자동완성 사용 여부`, 대상 `dev`. 설명에 변경 요약, 실행한 명령, "Android 기기 미확인".

## 의존 관계

T001 → T002 → (T003, T004, T005 병렬) → T006 → T007 → T008 → (T009, T010 병렬) → T011 → T012 → T013.

## 계정 상세 표시 (US4, 2026-12-22)

방법: 추천에 쓰는 도메인과 패키지를 `src/models/autofillEligibility.ts`의 `getAutofillTargets`로 구한다. Android `AccountMapper`와 같은 규칙인지 015의 공유 자료로 비교한다(SC-004).

- [ ] T101 [US4] `getAutofillTargets`와 공유 자료 비교 테스트(FR-011)
- [ ] T102 [US4] `AccountAutofillInfo.tsx`를 계정 상세의 필드 아래에 넣기(FR-010~FR-012), 테스트
- [ ] T103 [US4] `ui.md`, `ux.md` 고치기
