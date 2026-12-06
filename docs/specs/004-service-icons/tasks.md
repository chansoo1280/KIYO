# Tasks: 계정 서비스 아이콘

**Input**: [spec.md](spec.md), [plan.md](plan.md), [data-model.md](data-model.md). 공통 규칙(브랜치, 주석 금지, 확인 명령, 테스트를 지우지 않기)은 [docs/plans/2026-12-06-ui-plans-index.md](../../plans/2026-12-06-ui-plans-index.md) "모든 계획에 공통인 규칙"을 따른다.

**읽는 법**: 위에서 아래 순서로 한다. `[P]`는 앞 작업이 끝났다면 서로 독립이다. `[US1]` 등은 [spec.md](spec.md)의 사용자 이야기. 각 작업의 "완료 조건"을 모두 만족해야 체크한다. 줄 번호는 2026-12-06 `dev` 기준이라 달라졌을 수 있다. 이름으로 찾는다.

**시작 전**: `git fetch origin dev && git checkout -b feat/service-icons origin/dev`. [003 계정별 자동완성](../003-account-autofill/tasks.md)을 먼저 했다면 `AccountTitleSection.tsx`에 자동완성 스위치가 이미 있다. 그 스위치는 건드리지 않는다.

## Phase 1: 모델과 목록

- [ ] T001 [US1] `src/models/account.ts`: `Account`에 `iconId?: string;` 추가(`packageNames?` 다음, 003을 했다면 `autofillEnabled?` 다음). 완료 조건: `npx tsc -b` 통과.
- [ ] T002 [US1] 새 파일 `src/constants/accountIcons.ts`
  - [data-model.md](data-model.md)의 `AccountIconKind`, `AccountIconOption` 타입을 `export`.
  - `const SERVICE_ICON_IDS = ["google","naver","kakao","apple","github","discord","instagram","facebook","twitter","netflix","steam","amazon","dropbox"] as const;`
  - `ACCOUNT_ICON_OPTIONS`: 서비스는 `SERVICE_ICON_IDS.map((id) => { const p = getPresetById(id); … })`로 `{ id, name: p.name, kind: "service" }`(프리셋을 못 찾으면 빼지 말고 테스트가 실패하게 둔다: `getPresetById(id)!`는 쓰지 말고, 못 찾으면 `throw new Error`). 이어서 일반 12개를 표 순서대로 `{ id: "generic:bank", name: "은행", kind: "generic" }` 식으로.
  - `getAccountIconOption(id: string)`: `ACCOUNT_ICON_OPTIONS.find((o) => o.id === id)`.
  - 테스트 `src/constants/accountIcons.test.ts`: 개수 25, 서비스 13·일반 12, id 중복 없음, `microsoft` 없음, 모든 서비스 id가 `getPresetById`로 찾아짐, 모든 일반 id가 `generic:`으로 시작.
  - 완료 조건: 테스트 통과.

## Phase 2: 그리기

- [ ] T003 [US1] `src/components/PresetIcon.tsx`: `const ICON_COMPONENTS` 앞에 `export`를 붙인다. 다른 변경 없음.
- [ ] T004 [US1] 새 파일 `src/components/AccountIcon.tsx` ([plan.md](plan.md) 설계 2)
  - `import { Landmark, Mail, Wallet, CreditCard, Wifi, ShoppingCart, Gamepad2, Briefcase, Heart, Globe, Smartphone, FileText, type LucideIcon } from "lucide-react";`
  - `const GENERIC_ICON_COMPONENTS: Record<string, LucideIcon> = { "generic:bank": Landmark, … }`([data-model.md](data-model.md) 표).
  - `export function AccountIcon({ iconId, size = 24, className }: …)`: 옵션을 못 찾으면 `return null`. 바깥 `<span role="img" aria-label={`${option.name} 아이콘`} className={`inline-flex items-center justify-center ${className ?? ""}`}>`. 서비스면 `ICON_COMPONENTS[iconId]`를 `<Suspense fallback={<span style={{ width: size, height: size }} />}>` 안에서 `width={size} height={size} aria-hidden="true"`로, 일반이면 `<Icon size={size} aria-hidden="true" />`.
  - 테스트 `src/components/AccountIcon.test.tsx`: `"generic:bank"` → `getByRole("img", { name: "은행 아이콘" })`. `"github"` → `await findByRole("img", { name: "GitHub 아이콘" })`. 모르는 id → 아무것도 렌더 안 함(`container`가 비어 있음).
  - 완료 조건: 테스트 통과.
- [ ] T005 [US1] 새 파일 `src/utils/accountIcon.ts`: `resolveAccountIconId` ([plan.md](plan.md) 설계 3). `extractDomain`, `domainsMatch`는 `@/utils/urlUtils`, `getPresetById`는 `@/constants/websitePresets`.
  - 테스트 `src/utils/accountIcon.test.ts`: (1) `iconId: "generic:bank"` + `domain: "github.com"` → `"generic:bank"`. (2) `domain: "github.com"` → `"github"`. (3) `domain: "gist.github.com"` → `"github"`. (4) `domain` 없이 `websiteUrl: "https://www.naver.com/login"` → `"naver"`. (5) `domain: "microsoft.com"` → `null`. (6) 아무것도 없음 → `null`. (7) `iconId: "generic:unknown-future"` + `domain: "github.com"` → `"github"`. (8) `iconId: "generic:unknown-future"`만 → `null`.
  - 완료 조건: 테스트 통과.
- [ ] T006 [US1] 새 파일 `src/components/AccountAvatar.tsx` ([plan.md](plan.md) 설계 4)
  - 바깥 `div` 클래스: `relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent-bg)] text-[var(--color-accent)] font-semibold`(지금 목록 아바타와 같다). 안: 아이콘 id가 있으면 `<AccountIcon iconId={id} size={20} />`, 없으면 `account.title.charAt(0).toUpperCase()`. 그 뒤 `children`.
  - 테스트 `src/components/AccountAvatar.test.tsx`: 도메인 `github.com` → "GitHub 아이콘" 이미지가 있고 첫 글자가 없다. 도메인 없음 + 제목 "bank" → 글자 "B". `children`이 그려진다.
  - 완료 조건: 테스트 통과.

## Phase 3: 목록 카드

- [ ] T007 [US1] `src/pages/Accounts/index.tsx`: 아바타 `div`(제목 첫 글자와 즐겨찾기 `Star`가 든 것)를 `<AccountAvatar account={account}>{account.favorite && (<Star … 그대로 />)}</AccountAvatar>`로 바꾼다. `Star`의 속성(`role`, `aria-label="즐겨찾기"`, 클래스)은 바꾸지 않는다.
  - 테스트(`src/pages/Accounts/index.test.tsx`, 기존 모킹을 따른다): 도메인 `github.com` 계정 카드에 "GitHub 아이콘"이 있다. 도메인 없는 계정은 첫 글자. 즐겨찾기 배지 테스트가 그대로 통과.
  - 완료 조건: `npx vitest run src/pages/Accounts/index.test.tsx` 통과.

- [ ] T007b [US1] 상세 화면 제목 아이콘
  - `src/components/PageHeader.tsx`: `PageHeaderProps`에 `titleIcon?: ReactNode` 추가. `{leftActions}`와 `<h1>` 사이에 `{titleIcon}`. 다른 곳은 바꾸지 않는다.
  - `src/pages/Accounts/AccountDetail.tsx`: `<PageHeader title={account.title} titleIcon={<AccountAvatar account={account} />} … />`.
  - 테스트(`src/pages/Accounts/AccountDetail.test.tsx`, 기존 모킹을 따른다): 도메인 `github.com` 계정 상세에 "GitHub 아이콘"이 있다. 도메인 없는 계정은 헤더에 첫 글자가 있다. 기존 테스트가 그대로 통과.
  - 완료 조건: `npx vitest run src/pages/Accounts/AccountDetail.test.tsx src/components` 통과.

## Phase 4: 편집 화면

- [ ] T008 [US2] 새 파일 `src/pages/Accounts/AccountEdit/components/AccountIconPicker.tsx` ([plan.md](plan.md) 설계 5)
  - props: `open: boolean`, `onClose: () => void`, `selectedIconId?: string`, `onSelect: (iconId: string | undefined) => void`.
  - `FormDialog`(`@/components/dialogs/FormDialog`)를 쓴다. props 이름은 `WebsiteSelector.tsx`가 쓰는 대로 맞춘다. 제목 "아이콘 선택".
  - 격자 `grid grid-cols-4 gap-2`. 타일 순서: "자동"(`aria-label="자동"`, 안에 lucide `Sparkles`와 글자 "자동") → 서비스 13 → 작은 제목 `<p>일반</p>` → 일반 12. 각 타일 `<button type="button" aria-label={option.name} aria-pressed={selected}>` 안에 `<AccountIcon iconId={option.id} size={24} />`와 이름 글자(`text-xs`, 한 줄 `truncate`). "자동"은 `selectedIconId`가 없을 때 `aria-pressed=true`.
  - 고르면 `onSelect(option.id)`(자동이면 `onSelect(undefined)`) 후 `onClose()`.
  - 테스트 `AccountIconPicker.test.tsx`: 버튼 26개(자동 + 25), `selectedIconId="github"`이면 GitHub 타일만 `aria-pressed="true"`, "은행"을 누르면 `onSelect("generic:bank")`와 `onClose`, "자동"을 누르면 `onSelect(undefined)`.
  - 완료 조건: 테스트 통과.
- [ ] T009 [US2] `src/pages/Accounts/AccountEdit/components/AccountTitleSection.tsx`
  - props `iconId?: string`, `onIconClick: () => void` 추가.
  - 제목 `Input` **바로 위**에 행: `<AccountAvatar account={{ title, iconId, domain, websiteUrl }} />`, 글자 "아이콘", 그 아래 작은 글자(`iconId`가 있고 `getAccountIconOption(iconId)`가 찾으면 그 이름, 아니면 "자동"), 오른쪽 `<button type="button" aria-label="아이콘 변경" onClick={onIconClick}>변경</button>`. 왼쪽 정렬이 필요한 글자에는 `text-left`.
  - 003의 자동완성 스위치가 있어도 이 행은 항상 렌더한다.
- [ ] T010 [US2] `src/pages/Accounts/AccountEdit/index.tsx`
  - 상태 `iconId`(초기값 `effectiveAccount.iconId`), `iconPickerOpen`.
  - `handleSave`의 `updatedAccount`에 `iconId: iconId || undefined,`. 의존성 배열에 `iconId`.
  - `<AccountTitleSection … iconId={iconId} onIconClick={() => setIconPickerOpen(true)} />`, 그리고 `WebsiteSelector`를 렌더하는 곳 옆에 `<AccountIconPicker open={iconPickerOpen} onClose={() => setIconPickerOpen(false)} selectedIconId={iconId} onSelect={setIconId} />`.
  - 테스트(`src/pages/Accounts/AccountEdit/index.test.tsx`): (1) 도메인 `github.com` 계정 편집 → 아이콘 행에 "GitHub 아이콘"과 "자동". (2) "아이콘 변경" → "은행" → 저장 → `updateAccount`가 `iconId: "generic:bank"`를 받는다. (3) `iconId: "generic:bank"` 계정 → "아이콘 변경" → "자동" → 저장 → 받은 객체의 `iconId`가 `undefined`.
  - 완료 조건: `npx vitest run src/pages/Accounts/AccountEdit` 통과.

## Phase 5: 호환 샘플과 web e2e

- [ ] T011 [P] 호환 샘플: `e2e/fixtures/vault-files/generate.mjs`에 v1 평문 샘플 `v1-plain-account-icons.json` 생성 코드를 더한다(기존 `legacyVault` 모양 복사, 계정 3개: `iconId: "generic:bank"`, `iconId: "generic:unknown-future"` + 도메인 없음, `domain: "github.com"` + `iconId` 없음). 003의 샘플과 한 파일로 합쳐도 된다. `node e2e/fixtures/vault-files/generate.mjs`로 만든다.
  - `e2e/16-vault-file-versions.spec.ts`에 케이스: 불러오기로 열면 목록에 "은행 아이콘", 첫 글자, "GitHub 아이콘"이 각 카드에 보인다.
  - 완료 조건: `npx playwright test e2e/16-vault-file-versions.spec.ts --trace off` 통과.
- [ ] T012 [US1][US2] web e2e(새 `e2e/18-account-icons.spec.ts`, 003이 17을 썼다면. 아니면 다음 빈 번호)
  - 시나리오 1: 볼트 생성 → "로그인" 템플릿으로 계정, "자주 쓰는 사이트에서 선택"에서 GitHub 선택, 저장 → 목록 카드에 `getByRole("img", { name: "GitHub 아이콘" })`, 카드를 눌러 상세 화면 헤더에도 같은 이미지.
  - 시나리오 2: 그 계정 편집 → "아이콘 변경" → "은행" → 저장 → 목록에 "은행 아이콘", "GitHub 아이콘" 없음 → 편집 → "아이콘 변경" → "자동" → 저장 → 다시 "GitHub 아이콘".
  - 시나리오 3(네트워크 없음): 테스트 시작에 `page.on("request")`로 `http(s)://`가 `localhost`/`127.0.0.1`이 아닌 요청을 모아 시나리오 1 끝에 0건인지 확인.
  - 완료 조건: `npx playwright test e2e/<파일> --trace off` 통과.

## Phase 6: 스펙 반영과 마무리

- [ ] T013 같은 PR에서 스펙 갱신:
  - `docs/specs/data-structure.md` 1장 Account에 `iconId?`와 값 형식. 003을 아직 안 했다면 2장 "형식을 바꾸면 버전을 올리고" 뒤에 "선택 필드 추가는 버전을 올리지 않고 샘플과 테스트만 더한다"를 덧붙인다.
  - `docs/specs/account-crud.md`: 아이콘 선택과 자동 규칙.
  - `docs/specs/ui.md` FR-15 제목의 "(미구현, spec-kit 별도 진행)" 삭제, 상세 화면 제목 왼쪽에도 보인다는 문장 추가.
  - 이 폴더 `spec.md` Status를 `Implemented`로, 이 파일의 체크 표시 갱신.
- [ ] T014 확인 명령 전부 통과: `npx tsc -b`, `npx eslint .`, `npx vitest run`, `npx playwright test --trace off`. PR 제목 `feat(accounts): 계정 서비스 아이콘`, 대상 `dev`. 설명에 변경 요약, 실행한 명령, "Android 기기 미확인".

## 의존 관계

T001 → T002 → T003 → T004 → T005 → T006 → T007 → T007b → T008 → T009 → T010 → (T011, T012 병렬) → T013 → T014.
