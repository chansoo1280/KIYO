# Plan — 인터페이스 통일 구현 지시 (ui.md에서 옮김)

- Date: 2026-12-04
- 출처: `docs/specs/ui.md`에 있던 구현 지시와 작성 당시 상태표. 스펙에는 동작만 남기고 "어떻게"는 여기로 옮겼다.
- 앞선 계획: `docs/plans/2026-11-28-interface-unification-implementation.md`

## 남은 작업 (2026-12-04 기준)

- 계정 목록 카드: `src/pages/Accounts/index.tsx`의 `<article role="button" tabIndex={0}>`(onKeyDown 직접 처리)를 네이티브 `<button>`으로 교체. 스펙 ui.md FR-3.1을 아직 만족하지 않는다.

나머지(헤더 통일, BackButton, 토글 키보드, focus-visible, 파일명 `title`, Home 삭제 버튼)는 2026-12-04 `dev`에서 반영된 것을 확인했다.

## 옮긴 내용

### 작성 당시 상태 (2026-11-28 기준)

아래 표는 이 스펙을 쓸 때의 출발점이다. 이후 구현에서 대부분 반영되었으므로 현재 코드와 다를 수 있다. 줄 번호 대신 파일 경로만 적는다.

| 항목 | 현황 | 소스 |
|------|------|------|
| 공유 컴포넌트 | `Button`, `SettingsRow`, `BackButton`, `PageHeader`, `PageShell`, `BottomTabs`, `PresetIcon`, `DeleteButton` 존재 | `src/components/*.tsx` |
| 페이지 헤더 패턴 | 페이지별로 상이. `PageHeader` 적용: Templates, Settings, TemplateEdit, AccountEdit, AccountDetail. 미적용(인라인 헤더): Home, CreateVault, Auth, AutofillTestLogin, Accounts | 코드 정독 결과 |
| 뒤로 가기 버튼 | `BackButton` 컴포넌트 존재. CreateVault는 `BackButton` 직접 사용, Auth는 `Button`+`ArrowLeft`로 구현 | `src/components/BackButton.tsx`, `src/pages/Auth.tsx` |
| 삭제 버튼 | `DeleteButton` 컴포넌트 존재. Home은 인라인 스타일 사용 | `src/components/DeleteButton.tsx`, `src/pages/Home.tsx` |
| 커스텀 토글 | `AutofillSection`, `UISection`이 `<button role="switch">`로 구현. 키보드 Enter/Space 핸들러 없음 | `src/pages/Settings/components/AutofillSection.tsx`, `src/pages/Settings/components/UISection.tsx` |
| 포커스 링 | `Button.tsx`가 `focus:outline-none focus:ring-2` 사용. `focus-visible` 미사용 | `src/components/Button.tsx` |
| 파일명 표시 | `Auth.tsx`에서 `truncate` 클래스로 파일명 줄임. 전체 값 노출 수단 없음 | `src/pages/Auth.tsx` |
| 커스텀 버튼 역할 | `Accounts/index.tsx`에서 `<article role="button" tabIndex={0}>` 사용 | `src/pages/Accounts/index.tsx` |
| 링크를 버튼 모양으로 | `Home.tsx`에서 `<Link>`를 버튼 스타일로 스타일링 | `src/pages/Home.tsx` |


### 구현 지시 (옛 Functional Requirements)


#### FR-1: 페이지 헤더 패턴 통일

##### FR-1.1: PageHeader 공유 컴포넌트 사용

**Given** 페이지에 제목과 뒤로 가기/액션이 필요한 헤더가 있다  
**When** 해당 페이지를 렌더링한다  
**Then** 인라인 `<header>` 대신 `PageHeader` 컴포넌트를 사용한다.  
**Then** `title` prop으로 제목을 표시하고, `leftActions` 슬롯에 `BackButton`을 배치하며, `actions` 슬롯에 우측 버튼을 배치한다.

##### FR-1.2: BackButton 재사용

**Given** 페이지에 뒤로 가기 기능이 필요하다  
**When** 뒤로 가기 버튼을 렌더링한다  
**Then** `Button`+`ArrowLeft` 인라인 조합 대신 `BackButton` 컴포넌트를 사용한다.  
**Then** `ariaLabel` prop으로 라벨을 오버라이드할 수 있다.

##### FR-1.3: Home 페이지 예외 유지

**Given** Home 페이지는 KIYO 로고 + eyebrow 패턴을 가진 독자적 헤더 디자인을 가진다  
**When** Home 페이지를 렌더링한다  
**Then** `PageHeader` 적용을 면제한다(Plan-G2 예외). 인라인 헤더를 유지한다.

#### FR-2: 키보드 전용 조작 가능성

##### FR-2.1: 커스텀 토글 키보드 접근성

**Given** `AutofillSection` 또는 `UISection`의 토글 버튼에 포커스가 있다  
**When** 사용자가 Enter 또는 Space 키를 누른다  
**Then** 토글 상태가 전환되어야 한다.  
**Then** 마우스 클릭뿐만 아니라 키보드로도 조작할 수 있어야 한다.

##### FR-2.2: 포커스 표시

**Given** 인터랙티브 요소에 포커스가 있다  
**When** 키보드(Tab 등)로 포커스를 이동한다  
**Then`focus-visible` 기반 포커스 링이 표시되어야 하며, 마우스 클릭 시에는 불필요한 포커스 링이 노출되지 않아야 한다.

#### FR-3: 의미론적 HTML 요소 사용

##### FR-3.1: 커스텀 역할 요소 교체

**Given** `<article role="button" tabIndex={0}>`와 같은 커스텀 버튼 역할 요소가 있다  
**When** 해당 요소를 렌더링한다  
**Then** 네이티브 `<button>` 요소로 교체하고 `role`/`tabIndex`/`onKeyDown` 커스텀 핸들러를 제거한다.

##### FR-3.2: 링크와 버튼 의미론 분리

**Given** 페이지 이동을 위한 `<Link>` 요소가 버튼 모양으로 스타일링되어 있다  
**When** 해당 요소를 렌더링한다  
**Then** `<Link>`는 링크로서 의미론을 유지하고, 버튼 동작이 필요한 경우 `<button>` 또는 `<Button asChild>`를 사용한다.

#### FR-4: 파일명 전체 값 노출

##### FR-4.1: 줄임된 파일명 에스컬레이션

**Given** 파일명이 UI에서 `truncate`로 줄여서 표시된다  
**When** 사용자가 줄임된 파일명을 본다  
**Then** 툴팁, `title` 속성, Details 뷰 등 중 하나 이상의 방법으로 전체 값을 노출할 수단을 제공해야 한다.

#### FR-5: 삭제 버튼 컴포넌트 재사용

##### FR-5.1: DeleteButton 사용

**Given** 목록 항목에 삭제 버튼이 필요하다  
**When** 삭제 버튼을 렌더링한다  
**Then** 인라인 파괴적 스타일(`hover:!bg-[var(--color-destructive-bg)]` 등) 대신 `DeleteButton` 컴포넌트를 사용한다.


### 옛 Acceptance Criteria


이 spec이 완료됐다고 판단할 조건:

1. **AC-1**: `PageHeader` 미적용 페이지(CreateVault, Auth, AutofillTestLogin, Accounts)가 `PageHeader`로 마이그레이션된다. Home은 예외 유지.
2. **AC-2**: `BackButton` 미사용 페이지(Auth)가 `BackButton` 컴포넌트를 재사용한다.
3. **AC-3**: 커스텀 토글(`AutofillSection`, `UISection`)에 Enter/Space 키 핸들러가 추가되어 키보드 조작이 가능하다.
4. **AC-4**: `Button.tsx`가 `focus-visible`을 사용하여 마우스 클릭 시 불필요한 포커스 링이 노출되지 않는다.
5. **AC-5**: `Accounts/index.tsx`의 `<article role="button">`이 네이티브 `<button>`으로 교체된다.
6. **AC-6**: `Home.tsx`의 `<Link>` 버튼 스타일링이 의미론적으로 올바른 요소로 교체되거나 `<Button asChild>`로 변경된다.
7. **AC-7**: `Auth.tsx`의 줄임된 파일명에 전체 값 노출 수단(툴팁, `title` 속성, Details 뷰 중 하나 이상)이 추가된다.
8. **AC-8**: `Home.tsx`의 삭제 버튼이 `DeleteButton` 컴포넌트로 교체된다.
9. **AC-9**: `npm run typecheck`, `npm run lint`, `npm run test`가 모두 통과한다.
