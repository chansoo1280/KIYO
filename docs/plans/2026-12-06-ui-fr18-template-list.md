# FR-18 계획: 템플릿 목록 화면의 빈 상태와 추가 버튼

- 대상 스펙: `docs/specs/ui.md` FR-18(계정 목록의 FR-7과 같은 규칙을 템플릿 목록에 적용). spec-kit: 생략. 공통 규칙은 [index](2026-12-06-ui-plans-index.md).
- FR-10(버튼 아이콘화)보다 **먼저** 한다. 이 화면의 추가·수정 버튼은 FR-10 계획의 표에 있지만, 이 계획에서 추가 버튼을 이미 아이콘으로 만들므로 FR-10에서는 그 항목을 건너뛴다.
- 참고 구현: `src/pages/Accounts/index.tsx`(2026-12-06 병합된 PR 94). 그 파일의 `addButtonRef`, `IntersectionObserver` 효과, `scrolled` 상태, 빈 상태 마크업을 그대로 본뜬다.

## 왜
`src/pages/Templates/index.tsx`는 템플릿이 없으면 중앙 정렬 빈 카드(`p-12 text-center`)와 "첫 템플릿 만들기" 글자 버튼이 있고, 템플릿이 적으면 카드 아래가 통째로 비며, 추가 버튼은 헤더 오른쪽의 글자 버튼 "+ 템플릿 생성" 하나뿐이다.

## 스펙 (FR-18)
- 템플릿 추가 버튼은 한 번에 하나만 보인다.
  - 템플릿이 없으면: 화면 세로 중앙의 빈 상태(아이콘, "등록된 템플릿이 없습니다.", "템플릿 추가" 버튼).
  - 템플릿이 있고 화면이 스크롤되지 않으면: 목록 맨 아래의 큰 "+ 템플릿 추가" 버튼(점선 테두리 카드).
  - 스크롤이 생겨 큰 버튼이 화면 밖에 있으면: 헤더의 추가 버튼(아이콘 전용)만 보인다. 이를 위해 **헤더는 스크롤해도 화면 위에 고정**한다.
- 제목은 FR-1의 기본 모양(왼쪽, 로고 없음)이다.

## 할 일
1. `Templates/index.tsx`
   - 빈 상태: `rounded-2xl … p-12 text-center` 카드를 `flex min-h-[55svh] flex-col items-center justify-center gap-3 text-center`로 바꾼다. 안에 아이콘(`FileText` 같은 `lucide-react` 아이콘, `h-10 w-10`, `text-[var(--color-accent)]`), 문구 "등록된 템플릿이 없습니다.", 기본 `Button`(라벨 "템플릿 추가", 클릭은 지금처럼 `handleNewTemplate`).
   - 목록 아래에 큰 버튼을 추가한다: `Accounts/index.tsx`의 `data-testid="add-account-inline"` 버튼과 같은 클래스(`border-2 border-dashed … bg-[var(--color-accent-bg)] …`), 라벨 "템플릿 추가"(`Plus` 아이콘 포함), `data-testid="add-template-inline"`, `ref`는 `addButtonRef`.
   - `IntersectionObserver`로 이 버튼이 화면에 보이는지 추적한다(`Accounts/index.tsx`의 효과와 같은 코드, `typeof IntersectionObserver === "undefined"`이면 "보임"으로 취급). 템플릿이 있고 큰 버튼이 **보이지 않을 때만** 헤더에 아이콘 추가 버튼을 보인다(`Plus`, `aria-label="템플릿 추가"`). 그 밖에는 헤더에 추가 버튼이 없다.
   - 헤더 고정: `PageHeader`를 `sticky top-0 z-10 bg-[var(--color-bg)]` 래퍼 `div`로 감싼다(`PageHeader` 컴포넌트 자체는 바꾸지 않는다).
2. `docs/specs/ui.md` FR-18 끝의 "(미구현: …)" 줄을 지운다.

## 수락 기준 (FR-18)
- 템플릿이 없으면 세로 중앙 빈 상태와 버튼 하나만 있고, 헤더에는 추가 버튼이 없다.
- 템플릿이 있고 스크롤이 없으면 목록 아래 큰 버튼만 있고 헤더에는 추가 버튼이 없다.
- 스크롤이 생겨 큰 버튼이 보이지 않으면 헤더에 아이콘 추가 버튼이 있고, 스크롤해도 헤더는 위에 남는다.
- 추가 버튼은 어느 경우든 `/templates/new`로 간다.

## 테스트 갱신
- 단위: `Templates` 페이지 테스트가 없으면 `index.test.tsx`를 만든다(`useTemplateStore`를 mock). 빈 상태 문구와 버튼, 템플릿이 있을 때 `add-template-inline` 존재.
- e2e 안에서 이 화면의 추가 버튼을 찾는 곳을 고친다: `grep -rn "템플릿 생성\|첫 템플릿" e2e src`. 알려진 곳은 `e2e/04-template-crud.spec.ts`와 템플릿 페이지 객체(`e2e/pages/`). 새 locator는 `getByRole('button', { name: /템플릿 추가/ }).first()`로 하고, 헤더 아이콘 버튼과 큰 버튼이 같은 이름이라도 `.first()`가 맞게 동작하는지 확인한다.
