# Implementation Plan: 첫 실행 앱 소개와 시작 안내(온보딩)

**Branch**: `claude/project-thread-k6qfvm` (스펙 PR 브랜치에서, 머지 뒤 `dev`로) | **Date**: 2026-12-14 | **Spec**: [spec.md](spec.md)

## Summary

처음 설치한 사람(볼트 없음, 소개 본 기록 없음)이 앱을 열면 `/onboarding`에서 소개 세 장을 보고, 끝내면 볼트 선택 화면부터 첫 계정 저장까지 실제 화면 위에 강조와 말풍선을 띄우는 시작 안내를 한다. 상태는 `localStorage` 키 하나(`kiyo_onboarding`)에만 둔다. 설정에 "사용자 가이드" 섹션을 새로 두어 소개를 다시 볼 수 있게 한다.

## Technical Context

- React 19 + TypeScript + Vite + Zustand, Capacitor 8. 새 npm·Android 의존성 없음.
- 그림은 이미 쓰는 `lucide-react` 아이콘(번들에 포함)만 쓴다. 네트워크 없음(FR-006, S-10).
- 상태 저장: `localStorage` 키 `kiyo_onboarding`. 값은 문자열 `"guide"`(소개를 끝냈고 시작 안내 진행 중) 또는 `"done"`(끝남). 키가 없거나 다른 값이면 `"intro"`(소개 안 봄)로 읽는다. 볼트·백업·내보내기에 들어가지 않는다(FR-003, FR-016). 앱 데이터를 지우면 함께 지워진다.

## Constitution Check

| 항목 | 결과 |
| --- | --- |
| §5 네트워크 금지 | 통과. 번들 아이콘만, fetch 없음 |
| §5 PIN·키 저장 금지 | 통과. 저장 값은 `"guide"`/`"done"` 두 문자열뿐. 입력값을 읽거나 보여 주지 않는다(FR-016) |
| §4 레이어 분리 | 통과. `src/onboarding/`는 store·persistence를 import하지 않는다(상태 읽기·쓰기와 순수 함수만). 페이지와 `GuideOverlay`가 이 모듈을 부른다 |
| §3 주석 | 코드 주석 없음. 필요하면 `// 참고: docs/specs/010-onboarding/spec.md FR-0xx` 한 줄만 |
| §6 테스트 | 단위(상태, 단계 판정, 소개 페이지, 덮개), 웹 E2E, Android E2E |
| §10 필수 스펙 | 같은 PR에서 `ux.md` 5장·흐름, `ui.md` FR-14, `data-structure.md`(localStorage 키)를 고친다 |

## Project Structure

```
src/onboarding/
  onboardingStore.ts     상태 저장소 (Zustand, localStorage 키 kiyo_onboarding)
  introSlides.ts         소개 세 장 문구와 아이콘
  guideSteps.ts          시작 안내 단계 판정(순수 함수)과 단계별 문구
  *.test.ts
src/pages/Onboarding/IntroPage.tsx (+ test)
src/pages/Settings/GuidePage.tsx (+ test)
src/components/GuideOverlay.tsx (+ test)
src/navigation/backButtonOverride.ts (+ test)
e2e/fixtures/onboarding.fixture.ts
e2e/specs/functional/21-onboarding.spec.ts
android/.../onboarding/OnboardingIntroE2ETest.kt
```

## Design

### 1. 상태 (`src/onboarding/onboardingStore.ts`)

```ts
export type OnboardingStatus = "intro" | "guide" | "done";
export type EditGuideStep = "fields" | "save";
export const ONBOARDING_STORAGE_KEY = "kiyo_onboarding";

interface OnboardingState {
  status: OnboardingStatus;
  editStep: EditGuideStep;
  doneNoticeVisible: boolean;
  finishIntro: () => void;      // status "guide" 저장
  endGuide: () => void;         // status "done" 저장, doneNoticeVisible false
  finishWithNotice: () => void; // status "done" 저장, doneNoticeVisible true
  dismissDoneNotice: () => void;
  setEditStep: (step: EditGuideStep) => void;
}
export function readOnboardingStatus(): OnboardingStatus
```

- `readOnboardingStatus`: `localStorage.getItem` 값이 `"guide"`나 `"done"`이면 그 값, 아니면 `"intro"`. `localStorage` 접근이 throw하면 `"done"`(안내를 못 띄울 뿐 앱은 그대로 쓴다).
- 저장소의 `status` 초깃값은 `readOnboardingStatus()`. 쓰기는 `localStorage.setItem` 실패를 조용히 무시하고 메모리 상태는 바꾼다.
- `endGuide`·`finishWithNotice`는 status가 이미 `"done"`이면 `doneNoticeVisible`을 바꾸지 않는다(`finishWithNotice`가 두 번 불려도 안내는 한 번).
- `persist` 미들웨어는 쓰지 않는다(테스트가 문자열 하나로 심을 수 있게).

### 2. 언제 소개를 보여 주나 (`RootRedirect.tsx`, FR-001, FR-015, Edge Cases)

`activeFileName`이 없을 때(지금은 바로 `/home`) 동작을 바꾼다:

1. status가 `"done"`이면 지금처럼 `/home`.
2. 아니면 `fileTable.getAllFiles()`로 볼트가 있는지 본다. 있으면 `endGuide()` 후 `/home`(업데이트한 기존 사용자, 또는 안내 중 볼트를 이미 만든 사람).
3. 볼트가 없고 status가 `"intro"`이면 `/onboarding`으로 `replace`.
4. 볼트가 없고 status가 `"guide"`이면 `/home`(안내는 첫 단계부터 다시 보인다).
5. `getAllFiles`가 실패하면 `/home`(지금과 같음).

`activeFileName`이 있으면(볼트가 있음) status가 `"done"`이 아닐 때 `endGuide()`를 부르고 지금 흐름 그대로 간다. 활성 볼트가 있으면 소개를 먼저 보여 주지 않는다.

`RootRedirect.test.tsx`(없으면 새로)에 위 다섯 경우를 테스트한다: 각 경우의 이동 경로와 `localStorage.getItem("kiyo_onboarding")` 값.

### 3. 소개 화면 (`src/pages/Onboarding/IntroPage.tsx`, 경로 `/onboarding`)

- `App.tsx`에 lazy 경로 `/onboarding` 추가. `useFileAuthGuard`는 쓰지 않는다. `useLockRedirect`의 `UNGUARDED_PATHS`는 그대로(첫 실행에는 활성 볼트가 없어 잠금 이동이 없다).
- 모드: `useSearchParams()`의 `from=settings`이면 다시 보기 모드, 아니면 첫 실행 모드.
- `introSlides.ts`: `{ title, summary, body, Icon }[]` 세 장. 문구는 spec FR-004 그대로(제목, 따옴표 안 한 줄 요약, 설명 문단). 아이콘: 1장 `ShieldCheck`, 2장 `FolderLock`, 3장 `LayoutList`(lucide).
- 화면 구성 (`PageShell` 안):
  - 위 오른쪽 "건너뛰기" 버튼(모든 장).
  - 가운데 스크롤 가능한 영역: 아이콘(장식, `aria-hidden`), `<h1>` 제목, 강조된 요약 한 줄, 설명 문단. 글자가 커져도 잘리지 않게 고정 높이를 두지 않는다.
  - 아래 고정 영역(늘 보임): 점 표시 3개(`aria-hidden`), 마지막 장이 아니면 "다음", 마지막 장이면 "시작하기"(primary).
  - 화면 밖으로 안 보이는 `aria-live="polite"` 영역에 `${title}, ${index+1} / 3` 텍스트. 장이 바뀌면 이 텍스트가 바뀐다(FR-009). 보이는 `n / 3` 텍스트도 점 옆에 둔다(`data-testid="intro-progress"`).
  - 장이 바뀌면 제목 `<h1 tabIndex={-1}>`으로 포커스를 옮긴다.
- 옆으로 넘기기(FR-008): 내용 영역의 `onPointerDown`/`onPointerUp` x 차이가 60px 넘으면 왼쪽=다음, 오른쪽=이전(첫 장에서 오른쪽, 마지막 장에서 왼쪽은 무시). 세로 스크롤을 막지 않게 `touch-action: pan-y`.
- 전환 효과: 내용에 짧은 fade(`transition-opacity duration-200`)와 `motion-reduce:transition-none`(FR-010).
- 끝내기:
  - 첫 실행 모드: "시작하기"·"건너뛰기" → `finishIntro()` 후 `navigate("/home", { replace: true })`(FR-002, FR-012).
  - 다시 보기 모드: "시작하기"·"건너뛰기" → `navigate("/settings/guide", { replace: true })`. 상태를 바꾸지 않는다(FR-018).
- Android 뒤로 가기(US1-6, US2-2): §6의 덮어쓰기 훅을 쓴다. 첫 장이 아니면 앞 장으로. 첫 장이면 첫 실행 모드는 `App.exitApp()`(상태 저장 안 함), 다시 보기 모드는 `/settings/guide`로.
- 테스트 `IntroPage.test.tsx`: 첫 장 제목과 "1 / 3" 보임; "다음" 두 번 → "다양한 정보 관리"와 "3 / 3", "다음" 없음, "시작하기" 있음; 첫 실행 "시작하기" → `/home` 렌더와 저장 값 `"guide"`; "건너뛰기" → 같은 결과; 다시 보기 모드 "건너뛰기" → `/settings/guide` 렌더, 저장 값 그대로(`null`); live 영역 텍스트가 "파일 관리, 2 / 3"으로 바뀜; 포인터로 왼쪽 밀기(down x=300 → up x=100) → 2장 제목 보임.

### 4. 다시 보기 (`src/pages/Settings/GuidePage.tsx`, 경로 `/settings/guide`, FR-011)

- `Settings/index.tsx`: "앱 정보" 바로 위에 `<SettingsRowLink label="사용자 가이드" href="/settings/guide" />`.
- `GuidePage`: `AppInfo`와 같은 틀(`PageShell withBottomTabs`, `PageHeader title="사용자 가이드"`, 뒤로 `navigate("/settings")`, `useFileAuthGuard`, `BottomTabs`). 카드 안에 행 하나: 왼쪽 "앱 소개", 오른쪽 `aria-label="앱 소개 보기"`인 "보기" 버튼(AppInfo의 "보기" 버튼과 같은 클래스) → `navigate("/onboarding?from=settings")`.
- `App.tsx`에 lazy 경로 `/settings/guide`.
- 테스트: 설정 목록에서 "사용자 가이드"가 "앱 정보" 바로 앞 링크인지; GuidePage "앱 소개 보기" → `/onboarding?from=settings`로 이동.

### 5. 시작 안내

#### 5-1. 강조 대상 표시

강조할 요소에 `data-guide` 속성을 단다(테스트 id와 따로):

| 단계 id | 화면 | 요소 |
| --- | --- | --- |
| `create-vault` | `Home.tsx` | "파일 생성" 버튼 (`data-guide="create-vault"`, Button이 props를 넘긴다) |
| `vault-name` | `NameStep.tsx` | 바깥 `<section>` |
| `vault-pin` | `PinStep.tsx` | 바깥 `<section>` |
| `add-account` | `Accounts/index.tsx` | 빈 목록의 "계정 추가" 버튼 |
| `template-list` | `TemplatePicker.tsx` | 템플릿 버튼 목록 `<div className="mt-5 grid ...">` |
| `account-fields` | `AccountEdit/index.tsx` | 내용 `<article>` |
| `account-save` | `AccountEdit/index.tsx` | `SaveButton`을 감싸는 `<span data-guide="account-save">` |

#### 5-2. 단계 판정 (`src/onboarding/guideSteps.ts`, 순수 함수)

```ts
export type GuideStepId =
  | "create-vault" | "vault-name" | "vault-pin" | "add-account"
  | "template-list" | "account-fields" | "account-save" | "done";

export function resolveGuideStep(input: {
  pathname: string;
  present: (id: string) => boolean;
  accountCount: number;
  editStep: "fields" | "save";
}): GuideStepId | null
```

규칙(위에서 처음 맞는 것):
1. `/home`: `present("create-vault")`면 `"create-vault"`.
2. `/create-vault`: `vault-pin` 있으면 `"vault-pin"`, 아니면 `vault-name` 있으면 `"vault-name"`.
3. `/accounts`: `accountCount > 0`이면 `"done"`; `template-list` 있으면 `"template-list"`; `add-account` 있으면 `"add-account"`.
4. `/accounts/new`: `template-list`는 볼 일 없음. `editStep === "save"`이고 `account-save` 있으면 `"account-save"`, 아니면 `account-fields` 있으면 `"account-fields"`.
5. `/accounts/<id>`(new·edit 아님)이고 `accountCount > 0`이면 `"done"`.
6. 나머지 `null`(잠금 해제 화면, 설정 등에는 띄우지 않는다, FR-014b).

`GUIDE_STEP_TEXT: Record<GuideStepId, string>`:
- `create-vault`: "먼저 정보를 담을 파일을 만들어요. '파일 생성'을 눌러 보세요."
- `vault-name`: "파일 이름을 정하고 '다음'을 눌러요. 이름은 나중에 설정에서 바꿀 수 있어요."
- `vault-pin`: "PIN은 파일을 암호화하는 열쇠예요. 잊으면 되찾을 수 없으니 꼭 기억해 두세요. PIN 없이 만들 수도 있어요."
- `add-account`: "이제 첫 정보를 넣어 볼까요? '계정 추가'를 눌러요."
- `template-list`: "어떤 정보를 넣을지 골라요. 로그인, 카드, Wi-Fi처럼 종류별 양식이 있어요."
- `account-fields`: "제목과 내용을 입력해요. 다 쓰면 '다음'을 눌러요."
- `account-save`: "다 입력했으면 위의 '저장'을 눌러요."
- `done`: "준비가 끝났어요! 이제 KIYO에 정보를 하나씩 모아 보세요."

계정 저장은 지금 계정 상세 화면(`/accounts/<id>`)으로 간다. 그래서 "준비 끝" 안내는 저장 뒤 도착한 화면(상세)에 뜬다(규칙 5). 저장 흐름은 바꾸지 않는다.

`guideSteps.test.ts`: 위 규칙마다 한 경우 이상, `/auth`·`/settings`에서 `null`, `/accounts/new`에서 editStep에 따른 두 결과, `/accounts/abc` + 0개 → `null`.

#### 5-3. 덮개 (`src/components/GuideOverlay.tsx`)

`App.tsx`에서 `<Routes>` 밖, 배너 div 앞에 `<GuideOverlay />`를 둔다(BrowserRouter 안). status가 `"guide"`이거나 `doneNoticeVisible`일 때만 무언가 그린다.

- 상태 계산: `pathname`(useLocation), `accountCount`(`useAccountStore(s => s.accounts.length)`), `editStep`, 그리고 `present = id => document.querySelector(`[data-guide="${id}"]`) !== null`. DOM이 바뀔 때 다시 계산하려고 `MutationObserver(document.body, { childList: true, subtree: true })`로 카운터를 올린다.
- `pathname`이 `/accounts/new`로 바뀌면 `setEditStep("fields")`.
- 결과가 `"done"`이면 `finishWithNotice()`(한 번만 실제로 바뀐다).
- 잠금(FR-014b): `useSessionStore.subscribe`로 `prev.cryptoKey !== null && state.cryptoKey === null`이면 `endGuide()`.
- 다른 대화상자(FR-014c): `document.querySelectorAll('[role="dialog"][aria-modal="true"]')` 중 강조 대상을 품지 않은 것이 하나라도 있으면 아무것도 그리지 않는다(TemplatePicker는 대상 `template-list`를 품으므로 계속 보인다). MutationObserver 재계산으로 닫히면 다시 보인다.
- 그리기(대상이 있는 단계):
  - 대상 요소를 `scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" })` 한 번(단계가 바뀔 때), `getBoundingClientRect()`로 위치를 잰다. `scroll`(capture)·`resize` 이벤트와 `ResizeObserver(대상)`에서 다시 잰다.
  - 흐린 덮개 + 구멍: 대상 사각형(+8px 여백, `rounded-2xl`)에 `box-shadow: 0 0 0 9999px rgba(0,0,0,0.55)`와 `outline: 3px solid var(--color-accent)`을 준 `fixed` 요소 하나. `pointer-events: none`, `z-40`(배너 `z-50`과 대화상자 `z-50` 아래, FR-014c). `data-testid="guide-highlight"`, `aria-hidden`.
  - 템플릿 단계는 TemplatePicker(`z-50`)가 위에 있으므로 강조 요소에 `z-[55]`, 흐림 그림자는 0(picker가 이미 흐리게 한다).
  - 말풍선: `fixed`, `z-[60]`, `pointer-events: auto`, `max-w-[min(22rem,calc(100vw-2rem))]`, `bg-[var(--color-bg)]`, `border-2 border-[var(--color-accent)]`, `text-[var(--color-text-h)]`, `rounded-2xl p-4 shadow-xl`. 대상 아래 공간이 말풍선 높이+16px보다 크면 아래, 아니면 위에 둔다. 좌우는 대상 가운데에 맞추고 화면 안(16px 여백)으로 자른다. 위·아래 모두 모자라면 화면 아래쪽에 붙인다. 강조된 요소를 가리지 않는다.
  - 말풍선 내용: `<section aria-label="시작 안내" data-testid="guide-bubble">` 안에 `aria-live="polite"`인 `<p>`(단계 문구), 아래 버튼 줄: 왼쪽 "안내 그만 보기"(ghost, `endGuide()`, 확인 창 없음, FR-014), `account-fields` 단계에만 오른쪽 "다음"(primary, `setEditStep("save")`). `role="dialog"`를 쓰지 않는다(다른 대화상자 판정과 axe 때문에).
  - 포커스(FR-017): 단계가 바뀌면 대상 요소가 포커스 가능하면 그것에, 아니면 대상 안의 첫 `button, input, [tabindex]`에 `focus({ preventScroll: true })`. `vault-pin` 단계는 PIN 입력이 이미 autoFocus라 그대로 둔다.
  - 효과: 강조 요소 위치 변화에 `transition-all duration-200 motion-reduce:transition-none`.
- 준비 끝(`doneNoticeVisible`): 대상 없이 화면 가운데 아래쪽 말풍선(같은 스타일, `data-testid="guide-bubble"`), 문구 `GUIDE_STEP_TEXT.done`, 버튼 "확인" 하나 → `dismissDoneNotice()`. 흐린 덮개 없음.
- 대상이 아직 없으면(렌더 중) 아무것도 그리지 않는다.

`GuideOverlay.test.tsx`(MemoryRouter + 상태 심기): status `"guide"`, `/home`에 `data-guide="create-vault"` 버튼을 그린 테스트 페이지 → 말풍선 문구 보임, `guide-highlight` 있음; "안내 그만 보기" → 말풍선 사라짐, 저장 값 `"done"`; `role="dialog" aria-modal="true"` 요소를 더하면 말풍선 사라지고, 빼면 다시 보임; status `"done"`이면 아무것도 없음; 계정 1개 + `/accounts/abc` → "준비가 끝났어요" 보임, 저장 값 `"done"`, "확인" → 사라짐; `/accounts/new`에서 "다음" → `account-save` 문구로 바뀜; 강조 대상 버튼을 클릭하면 그 버튼의 onClick이 불림(덮개가 막지 않음).

#### 5-4. 안내를 끝내는 다른 지점

- `Home.tsx` `handleOpenFile` 성공(이동 직전)과 `handleSelectFile` 시작에서 `useOnboardingStore.getState().endGuide()`(US3-9, 기존 파일 불러오기).
- 뒤로 가기(FR-014a)는 단계를 화면에서 판정하므로 따로 할 일이 없다.

### 6. Android 뒤로 가기 덮어쓰기 (`src/navigation/backButtonOverride.ts`)

```ts
export function setBackButtonOverride(handler: (() => boolean) | null): void
export function runBackButtonOverride(): boolean   // 처리했으면 true
```

- `useAndroidBackButton.tsx`의 `handler` 맨 앞에서 `if (runBackButtonOverride()) return;`.
- `IntroPage`는 `useEffect`로 등록하고 언마운트 때 `null`로 되돌린다. 등록 함수는 최신 장 번호를 ref로 읽는다.
- 테스트: 등록 전 `false`, 등록한 함수가 `true`를 돌려주면 `true`, `null`로 되돌리면 `false`.

### 7. 테스트 준비 (기존 E2E가 소개·안내를 건너뛰게)

- 웹: 새 `e2e/fixtures/onboarding.fixture.ts`
  ```ts
  import { test as base } from '@playwright/test';
  export const test = base.extend({
    page: async ({ page }, use) => {
      await page.addInitScript(() => {
        if (!localStorage.getItem('kiyo_onboarding')) localStorage.setItem('kiyo_onboarding', 'done');
      });
      await use(page);
    },
  });
  ```
  `e2e/specs/` 아래 모든 spec(21-onboarding 제외)에서 `test`만 이 fixture에서 가져오고 `expect`·타입은 `@playwright/test`에서 그대로 가져온다. 테스트가 `localStorage.clear()` 뒤 다시 이동해도 init script가 다시 심는다.
- Android: `E2EEnv.launchAppAndBind`에서 앱을 띄운 뒤(지금의 sleep 뒤) `helper.evaluateJavascript("localStorage.getItem('kiyo_onboarding')")`가 `"done"`이 아니면 `helper.runJavascript("localStorage.setItem('kiyo_onboarding','done'); location.replace('/'); 'ok'")` 후 3초 기다린다. 이후 테스트들이 직접 `MainActivity`를 다시 띄워도 값은 남는다.

### 8. 웹 E2E (`e2e/specs/functional/21-onboarding.spec.ts`, `@playwright/test`의 `test` 그대로)

`beforeEach`: `/`로 가서 `clearIndexedDB`, `localStorage.clear()`, `page.goto('/')`. 모든 단언은 화면에 보이는 상태를 확인한다.

1. **소개를 다 보고 시작**: `getByRole('heading', { name: 'KIYO를 소개합니다' })` 보임, `getByTestId('intro-progress')` "1 / 3"; "다음" → "파일 관리" 제목, "2 / 3"; "다음" → "다양한 정보 관리", "다음" 버튼 없음; "시작하기" → URL `/home`, `getByTestId('guide-bubble')`에 "먼저 정보를 담을 파일을 만들어요"; `page.reload()` → URL `/home`, "KIYO를 소개합니다" 없음, 말풍선 다시 보임.
2. **건너뛰기**: "건너뛰기" → URL `/home`, `create-vault-link` 보임.
3. **안내를 따라 첫 계정까지**(SC-005): 건너뛰기 → `create-vault-link` 클릭 → 말풍선 "이름은 나중에" → `create-vault-next` → 말풍선 "잊으면 되찾을 수 없" → PIN 입력 `TEST_PIN`, `create-vault-submit` → URL `/accounts`, 말풍선 "'계정 추가'를 눌러요" → `getByRole('button', { name: '계정 추가' })` → 말풍선 "어떤 정보를 넣을지" → "직접 입력" 템플릿 클릭 → URL `/accounts/new`, 말풍선 "제목과 내용을 입력" → 제목 `#account-title`에 "첫 계정" → 말풍선의 "다음" → 말풍선 "'저장'을 눌러요" → "저장" → 계정 상세에 "첫 계정" 보임, 말풍선 "준비가 끝났어요" → "확인" → 말풍선 없음; `localStorage.getItem('kiyo_onboarding')` = `"done"`; 하단 탭으로 목록 → 말풍선 없음.
4. **안내 그만 보기**: 건너뛰기 → 말풍선의 "안내 그만 보기" → 말풍선과 `guide-highlight` 없음, `create-vault-link` 클릭하면 `/create-vault`로 감, 말풍선 없음.
5. **다른 대화상자 위에 덮개 없음**: 건너뛰기 → "파일 선택" → 파일 열기 대화상자 보임, `guide-bubble` 없음 → 대화상자 닫기 → 말풍선 다시 보임.
6. **기존 사용자**: `localStorage.clear()` 뒤 `seedSingleAccount`(`e2e/utils/test-data-seed-indexeddb.ts`)로 평문 볼트를 심은 뒤 `localStorage.removeItem('kiyo_onboarding')`(seed 도중 들어갈 수 있는 값을 지운다) 하고 `/`로 → "KIYO를 소개합니다" 없음, 계정 목록 보임, 저장 값 `"done"`.
7. **설정에서 다시 보기**: 볼트를 만든 뒤(기존 도우미) 설정 → "사용자 가이드" → "앱 소개 보기" → "KIYO를 소개합니다" 보임 → "건너뛰기" → URL `/settings/guide`, `guide-bubble` 없음.

### 9. Android E2E (`onboarding/OnboardingIntroE2ETest.kt`)

깨끗한 앱 데이터가 필요한 첫 실행 전체 흐름(SC-005 Android)은 계측 테스트 안에서 앱 데이터를 지울 수 없어 자동화하지 않는다(웹 E2E 3번과 수동 확인으로 본다). 대신 기기에서만 확인되는 부분을 테스트한다:

- `ensureBaseEnvironment`(평문 볼트) → 설정 "사용자 가이드" → `clickByAriaLabel("앱 소개 보기")` → "KIYO를 소개합니다" 보임 → "다음" → "파일 관리" 보임 → `device.pressBack()` → "KIYO를 소개합니다" 다시 보임(앞 장으로, 덮어쓰기 동작) → `device.pressBack()` → "사용자 가이드" 화면의 "앱 소개" 보임, 앱은 계속 떠 있음.
- `scripts/ci/android-e2e.sh`에 `run "onboarding" ... -TestClass io.github.chansoo1280.kiyo.onboarding.OnboardingIntroE2ETest` 줄 추가(오류 기록 줄과 같은 꼴).

### 10. 문서

- `docs/specs/ux.md`: 5장 범위 밖에서 "온보딩/튜토리얼" 삭제, 앱 흐름에 `/onboarding`(첫 실행, 볼트 없을 때)과 시작 안내 한 단락.
- `docs/specs/ui.md` FR-14: 설정 섹션 목록에 "사용자 가이드"(앱 정보 위).
- `docs/specs/data-structure.md`: localStorage 키 표에 `kiyo_onboarding`(`"guide"`/`"done"`, 사용자 데이터 없음).

## 결정 기록

- 소개를 본 기록과 안내 상태를 키 하나에 합쳤다. 안내의 "지금 단계"는 저장하지 않고 화면에서 판정한다(FR-015가 다시 열면 첫 단계부터이므로 필요 없다).
- 준비 끝 안내는 저장 뒤 도착하는 계정 상세 화면에 뜬다(스펙 US3-7은 "계정 목록"이라고 썼지만 저장은 상세로 간다. 저장 흐름은 바꾸지 않는다).
- SC-004 axe 검사는 프로젝트에 axe 의존성이 없어 이번에 넣지 않는다. 덮개는 `aria-hidden`, 말풍선은 이름 붙은 `section`과 live 영역으로 만든다.
- SC-005 Android 전체 흐름은 자동화하지 않는다(9장).
