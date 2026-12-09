# Implementation Plan: 계정 서비스 아이콘

**Branch**: `feat/service-icons` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md) | **Data model**: [data-model.md](data-model.md) | **Tasks**: [tasks.md](tasks.md)

배경과 결정 경위는 [docs/plans/2026-12-06-ui-fr15-service-icons.md](../../plans/2026-12-06-ui-fr15-service-icons.md). 이 문서가 설계의 기준이다.

## Summary

`Account`에 선택 필드 `iconId`를 더한다. 아이콘 목록 상수(서비스 13 + 일반 12), 보일 아이콘을 정하는 함수 하나, 아이콘을 그리는 컴포넌트 하나, 계정 아바타 컴포넌트 하나를 만든다. 목록 카드 아바타를 바꾸고, 상세 화면 제목 왼쪽에 같은 아바타를 두고, 계정 편집 화면에 아이콘 행과 선택 창을 더한다.

## Technical Context

- TypeScript(strict), React 19, Vitest + Testing Library, Playwright web e2e. Android 네이티브 변경 없음.
- SVG는 `vite-plugin-svgr`(`?react` import)로 번들된다. `src/components/PresetIcon.tsx`가 이미 13개 서비스 SVG를 `lazy`로 불러온다. 일반 아이콘은 `lucide-react`(설치됨). 새 패키지 없음.

### 지금 코드에서 확인한 사실 (2026-12-06, `dev`)

1. 목록 카드 아바타: `src/pages/Accounts/index.tsx`의 `relative flex h-10 w-10 … rounded-xl` `div`. 안에 `account.title.charAt(0).toUpperCase()`와 즐겨찾기 `Star`(`role="img"`, `aria-label="즐겨찾기"`, 절대 위치).
2. 계정은 프리셋 id를 저장하지 않는다. 프리셋을 고르면 `websiteUrl`과 `domain`이 채워질 뿐이다. 그래서 자동 선택은 도메인 비교로 한다.
3. 도메인 비교 도구: `src/utils/urlUtils.ts`의 `domainsMatch(a, b)`(소문자, `www.` 제거, 같거나 한쪽이 다른 쪽의 하위 도메인)와 `extractDomain(url)`.
4. `PresetIcon`은 `ICON_COMPONENTS`(파일 안 상수)와 `DefaultIcon`(`aria-label="default icon"`)을 가진다. 쓰는 곳: `WebsiteSelector.tsx`, `AccountTitleSection.tsx`.
5. `AccountEdit` 저장은 `{ ...effectiveAccount, … }`라서 "자동"으로 되돌릴 때 `iconId: undefined`를 명시해야 한다.

## 설계

### 1. 아이콘 목록 `src/constants/accountIcons.ts`

- [data-model.md](data-model.md)의 타입과 표. 서비스 항목은 `websitePresets`에서 표의 13개 id를 같은 순서로 골라 `{ id: p.id, name: p.name, kind: "service" }`로 만든다(이름을 두 곳에 쓰지 않는다). 일반 항목은 직접 적는다.
- `export const ACCOUNT_ICON_OPTIONS: AccountIconOption[]`, `export function getAccountIconOption(id: string): AccountIconOption | undefined`.

### 2. 그림 컴포넌트 `src/components/AccountIcon.tsx`

- `PresetIcon.tsx`의 `ICON_COMPONENTS`를 `export`해서 공유한다(`PresetIcon` 동작은 그대로).
- 일반 아이콘 매핑 `GENERIC_ICON_COMPONENTS: Record<string, LucideIcon>`를 `AccountIcon.tsx` 안에 둔다.
- props: `iconId: string`, `size?: number`(기본 24), `className?`. 렌더: `<span role="img" aria-label={`${option.name} 아이콘`} className="inline-flex …">` 안에 그림(그림 자체는 `aria-hidden`). 서비스면 `Suspense`(fallback은 같은 크기의 빈 `span`) + lazy SVG, 일반이면 lucide 컴포넌트. 목록에 없는 id면 `null`.

### 3. 보일 아이콘 정하기 `src/utils/accountIcon.ts`

```ts
export function resolveAccountIconId(
  account: Pick<Account, "iconId" | "domain" | "websiteUrl">,
): string | null
```
1. `account.iconId`가 있고 `getAccountIconOption`이 찾으면 그것.
2. 도메인 = `account.domain` 또는 `extractDomain(account.websiteUrl)`. 있으면 `ACCOUNT_ICON_OPTIONS` 중 `kind === "service"`인 항목의 프리셋(`getPresetById(id)`)의 `domain`과 `domainsMatch`가 참인 첫 항목의 id.
3. 아니면 `null`.

### 4. 아바타 컴포넌트 `src/components/AccountAvatar.tsx`

- props: `account: Pick<Account, "title" | "iconId" | "domain" | "websiteUrl">`, `size?: "sm" | "md"`(목록은 `md`=`h-10 w-10`, 아이콘 20px), `children?`(즐겨찾기 배지 자리).
- `resolveAccountIconId`가 값을 주면 `<AccountIcon>`, 아니면 첫 글자. 바깥 `div` 클래스는 지금 목록 아바타 클래스를 그대로 옮긴다.
- 상세(`AccountDetail.tsx`): `PageHeader`(`src/components/PageHeader.tsx`)에 선택 prop `titleIcon?: ReactNode`를 더하고 `leftActions`와 `<h1>` 사이에 렌더한다(다른 화면은 넘기지 않으므로 그대로). `AccountDetail`은 `titleIcon={<AccountAvatar account={account} />}`을 넘긴다.
- 목록(`Accounts/index.tsx`)은 기존 `div`를 `<AccountAvatar account={account}>{즐겨찾기 Star}</AccountAvatar>`로 바꾼다.

### 5. 편집 화면

- `AccountEdit/index.tsx`: `const [iconId, setIconId] = useState<string | undefined>(effectiveAccount.iconId)`, `const [iconPickerOpen, setIconPickerOpen] = useState(false)`. 저장 객체에 `iconId: iconId || undefined`.
- `AccountTitleSection.tsx`: 제목 `Input` 바로 위에 "아이콘" 행: 왼쪽 정렬로 `<AccountAvatar account={{ title, iconId, domain, websiteUrl }} />`를 감싼 버튼(`aria-label="아이콘 변경"`, 누르면 선택 창), 그 오른쪽에 글자 "아이콘"과 작은 글자(직접 골랐으면 그 이름, 아니면 "자동"). 별도 "변경" 버튼은 없다. 선택 창은 `BaseDialog`에 "닫기" 버튼만 둔다(확인 버튼 없음). [003](../003-account-autofill/plan.md)의 자동완성 스위치(제목 바로 아래)와 겹치지 않는다. 자동완성이 꺼져도 이 행은 보인다.
- 새 `src/pages/Accounts/AccountEdit/components/AccountIconPicker.tsx`: `FormDialog`(`WebsiteSelector.tsx`와 같은 방식) 제목 "아이콘 선택". 격자(`grid grid-cols-4 gap-2`). 첫 타일 "자동"(`aria-label="자동"`, 안에 `Sparkles` lucide 아이콘과 글자 "자동"), 이어서 서비스 13개, 구분 제목 "일반", 일반 12개. 각 타일은 `button`, `aria-label`은 옵션 이름, `aria-pressed`는 선택 여부. 고르면 `onSelect(id | undefined)` 하고 닫힌다.

## Constitution Check (`CONSTITUTION.md`)

| 항목 | 결과 |
| --- | --- |
| §4 볼트 전체 객체 암호화 | 통과. 값은 계정 레코드 안에 있고 볼트와 함께 암호화된다 |
| §5 저장 형식 변경 | 선택 필드 추가. spec-kit 절차, `data-structure.md` 갱신, 호환 샘플 추가. 버전은 올리지 않는다 |
| §1 비목표(네트워크 사용 안 함) | 통과. 모든 그림은 번들, 네트워크 요청 없음 |
| §3 주석 금지 | 통과. `PresetIcon.tsx`의 기존 결정 포인터 주석만 유지 |
| §6 테스트 | 단위, web e2e, 호환 샘플 추가 |
| §10 필수 스펙 갱신 | `data-structure.md`, `account-crud.md`, `ui.md`(FR-15 "미구현" 문구 삭제, 상세 화면 아이콘 추가) |

## 위험

- lazy SVG가 처음 그려질 때 잠깐 빈 아바타가 보인다. 목록이 길어도 아이콘 파일은 13개뿐이라 한 번씩만 불러온다.
- `data-structure.md` 2장 "형식을 바꾸면 버전을 올린다" 문장 예외는 003에서 덧붙인다. 003보다 먼저 구현하면 여기서 덧붙인다.
