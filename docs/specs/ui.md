# Specification: UI 컴포넌트와 레이아웃 요구사항

## Goal

KIYO React 앱(WebView)의 모든 페이지와 공유 컴포넌트가 일관된 헤더 패턴과 의미론적 HTML을 사용하고, 키보드 전용 사용자도 전체 인터페이스를 조작할 수 있도록 한다.

## Context / Assumptions

### 전제 조건 (Assumptions)

1. 타겟 플랫폼은 Android (API 26+) WebView 기반 Capacitor 앱이다.
2. 모든 데이터는 기기 로컬에만 저장되며, 네트워크 호출은 전혀 발생하지 않는다.
3. React 19 + TypeScript + Tailwind CSS 4 + React Router 7을 사용한다.
4. 아이콘은 `lucide-react`를 사용한다.
5. 색상 토큰은 `var(--color-*)` CSS 변수를 사용한다.

## Functional Requirements

구현 방법과 남은 작업은 `docs/plans/2026-12-04-interface-directives.md`에 있다.

### FR-1: 페이지 헤더 일관성

- Home을 뺀 모든 페이지는 같은 모양의 헤더를 쓴다: 가운데 또는 왼쪽에 제목, 왼쪽에 뒤로 가기(필요한 경우), 오른쪽에 페이지 액션.
- 뒤로 가기 버튼은 모든 페이지에서 같은 모양과 접근성 이름 규칙을 따른다. 페이지마다 라벨을 바꿀 수 있다(예: "첫 화면으로 돌아가기").
- Home은 KIYO 로고와 eyebrow 문구가 있는 고유 헤더를 쓴다.

### FR-2: 키보드 전용 조작

- 토글(스위치)은 포커스된 상태에서 Enter 또는 Space로 켜고 끌 수 있다.
- 키보드로 포커스를 옮기면 포커스 링이 보인다. 마우스로 누를 때는 포커스 링을 보이지 않는다.

### FR-3: 의미에 맞는 요소

- 누르면 동작하는 요소는 버튼으로 노출된다(네이티브 `<button>`). 스크린 리더와 키보드에서 버튼과 똑같이 동작한다.
- 페이지 이동은 링크로, 동작은 버튼으로 노출한다. 링크를 버튼처럼 보이게 하더라도 링크의 의미는 유지한다.

### FR-4: 잘린 파일명 전체 보기

- 볼트 파일명이 화면 폭 때문에 잘려 보이면, 전체 이름을 볼 수 있는 수단(툴팁 또는 `title` 등)을 준다.

### FR-5: 삭제 버튼 일관성

- 목록 항목의 삭제 버튼은 모든 화면에서 같은 파괴적 액션 모양과 접근성 이름 규칙을 따른다.

## Non-Functional Requirements

| 카테고리 | 요구사항 | 측정/검증 방법 |
|----------|----------|---------------|
| **접근성** | 모든 인터랙티브 요소에 키보드 조작 가능 및 포커스 표시 제공 | 코드 리뷰, 스크린 리더 테스트, axe-core 접근성 검사 |
| **접근성** | 모든 인터랙티브 요소에 접근성 이름(`aria-label` 또는 텍스트 콘텐츠) 제공 | 스크린 리더 테스트 |
| **의미론** | `<button>`은 `<button>` 태그, `<a>`/`<Link>`는 링크 태그로 사용 | DOM 코드 리뷰 |
| **일관성** | 페이지 헤더 모양이 페이지마다 같다 (Home 예외) | 코드 리뷰, 스크린샷 비교 |
| **타입 안정성** | TypeScript strict 플래그 준수 (`noUnusedLocals`/`noUnusedParameters`/`noFallthroughCasesInSwitch`) | `npm run typecheck` |
| **린트/테스트** | `npm run typecheck`, `npm run lint`, `npm run test` 모두 통과 | CI 검증 |

## Out of Scope (명시적 제외)

다음 항목은 본 인터페이스 스펙의 범위에 포함하지 않는다. 실제 구현이 존재하더라도 '나중에 구현 예정'으로 명시한다.

1. **애니메이션 세부사항**: 페이드인/아웃, 슬라이드 등 모션 디테일은 별도 디자인 스펙.
2. **다크/라이트 테마 구체적 컬러 값**: 테마 구조는 `settings` 스펙 참조, 구체적 토큰 값은 디자인 시스템.
3. **Android 네이티브 UI (Kotlin/View)**: 본 스펙은 React/WebView 측 UI에 집중. 네이티브 오버레이·생체인증 다이얼로그는 `android-security` 스펙 참조.
4. **온보딩/튜토리얼 화면**: 최초 실행 시 안내 흐름은 별도 스펙.
5. **클라우드 동기화 UI**: 모든 데이터는 기기 로컬에만 저장되므로 동기화 관련 UI는 제외.

## Open Questions (미결정 사항 — 추측하지 않음)

| 항목 | 현황 |
|------|------|
| `AutofillSection` 토글을 네이티브 `<input type="checkbox">`로 교체할지, APG 스위치 키맵을 추가할지 | 미정 — 구현 단계에서 결정 |
| `Auth.tsx` 파일명 전체 값 노출을 툴팁으로 할지, `title` 속성으로 할지, Details 뷰로 할지 | 미정 — 구현 단계에서 결정 |
| `Home.tsx`의 `<Link>`를 `<Button asChild>`로 변경할지, 네이티브 링크 스타일을 유지할지 | 미정 — 구현 단계에서 결정 |

## 참고 문서

- `CONSTITUTION.md` — 프로젝트 헌법, 보안 규칙 및 코딩 표준
- `docs/specs/ux.md` — UI/UX 요구사항 (상태 안내, 로딩/실패/비활성화). 본 스펙과 상호 보완.
- `docs/specs/account-crud.md` — 계정 CRUD 요구사항
- `docs/specs/template-crud.md` — 템플릿 CRUD 요구사항
- `src/components/PageHeader.tsx` — 페이지 헤더 공유 컴포넌트 (Plan-G2)
- `src/components/BackButton.tsx` — 뒤로 가기 버튼 공유 컴포넌트
- `src/components/DeleteButton.tsx` — 삭제 버튼 공유 컴포넌트
- `src/components/Button.tsx` — 범용 버튼 컴포넌트
- `docs/reviews/2026-11-27-interface-review.md` — 인터페이스 리뷰 보고서 (본 스펙의 입력 소스)