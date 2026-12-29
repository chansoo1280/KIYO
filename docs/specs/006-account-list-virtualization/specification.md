# Feature Specification: 계정 리스트 가상화 (Virtualized Account List)

**Feature Branch**: `feature/account-list-virtualization`

**Created**: 2026-12-12

**Status**: Draft

## Goal

계정 수가 수백 개 이상일 때에도 `Accounts` 페이지가 60fps로 부드럽게 스크롤되고, 초기 마운트·필터링·정렬 시 메인 스레드 점유 시간(Long Task)을 50ms 이하로 유지한다.

## Context / Assumptions

### 현재 구현 현황

| 항목 | 현황 |
|------|------|
| **페이지** | `src/pages/Accounts/index.tsx` — `AccountList` 컴포넌트 |
| **데이터 소스** | `useAccountStore` Zustand 스토어 (`accounts` 배열, 이미 복호화된 `Account[]`) |
| **렌더링 방식** | `filteredAccounts.map()` → `<article>` 전체 마운트 (가상화 없음) |
| **필터/정렬** | `useMemo`로 클라이언트 사이드 계산 (검색어, 태그, 즐겨찾기, 제목순) |
| **계정 수** | 실사용자 기준 50~500개, 파워 유저 1000개 이상 가능 |
| **행 높이** | 고정 아님 (내용에 따라 가변, 약 80~120px) |

### 전제 조건

- React 19 + TypeScript + Vite + Tailwind CSS 4 환경
- 가상화 라이브러리: `@tanstack/react-virtual` v3 권장 (이미 `package.json`에 없으면 추가)
- 기존 UI/상호작용(클릭 네비게이션, 복사 버튼, 태그 필터, 검색, 정렬, 무한 추가 버튼) **완전 보존**
- 계정 데이터는 이미 메모리에 복호화돼 있음 → 추가 복호화 비용 없음

## Functional Requirements

### FR-001: 가상화된 리스트 렌더링

**Given** 계정 리스트 페이지에 진입했고 가상화 플래그가 꺼져 있지 않을 때(기본값 켜짐), **When** 필터링된 계정 수가 `VIRTUALIZATION_THRESHOLD`(현재 100개)를 초과하면, **Then** 뷰포트 내 보이는 행 + 오버스캔(상하 5개)만 DOM에 마운트된다.

### FR-002: 스크롤 성능

**Given** 500개 계정 리스트에서, **When** 사용자가 빠르게 스크롤하면, **Then** 프레임 드랍 없이 60fps 유지 (INP Presentation Delay < 100ms).

### FR-003: 초기 마운트 지연 최소화

**Given** 500개 계정 리스트에서, **When** 페이지 첫 렌더링 시, **Then** 메인 스레드 블로킹 시간(TBT) < 50ms (Long Task 없음).

### FR-004: 필터/정렬 반응성

**Given** 검색어 입력·태그 선택·정렬 변경 시, **When** 필터링된 결과가 100개 이상이면, **Then** 가상화 리스트가 즉시 다시 계산돼 화면에 반영된다 (디바운스 불필요, `useMemo` 유지).

### FR-005: 키보드 내비게이션 접근성

**Given** 가상화 리스트에서, **When** `Tab`/`Shift+Tab`/`Enter`/`Space`/`ArrowUp`/`ArrowDown` 키 입력 시, **Then** 포커스 이동·선택·네비게이션이 네이티브 `<article role="button">`과 동일하게 동작한다.

### FR-006: "계정 추가" 버튼 위치 보존

**Given** 필터링된 계정이 1개 이상일 때, **When** 리스트 끝에 도달하면, **Then** "계정 추가" 인라인 버튼이 마지막 행 뒤에 자연스럽게 나타난다 (IntersectionObserver 로직 보존). 인라인 버튼이 하단 탭에 조금이라도 가려지면 안 보이는 것으로 보고 FAB를 띄운다([ui.md](../ui.md) FR-6, FR-17, 이슈 #156).

### FR-007: 스크롤 복원

**Given** 계정 상세 페이지에서 뒤로 가기(`navigate(-1)`) 시, **When** 리스트가 다시 마운트되면, **Then** 이전 스크롤 위치가 복원된다.

> 상세는 목록을 유지하는 시트라 스크롤이 그대로 남는다. 저장한 뒤 목록이 다시 마운트될 때는 그 계정 위치로 스크롤한다(`VirtualizedAccountListHandle.reveal`, [ux.md](../ux.md) 4장). 설정 등 다른 화면에서 돌아올 때의 복원은 미구현이다.

## Non-Functional Requirements

| 영역 | 요구사항 |
|------|----------|
| **성능** | 1000개 계정에서 스크롤 60fps, 마운트 TBT < 50ms |
| **메모리** | 가상화로 DOM 노드 수 O(뷰포트 행 수) 유지 (전체 계정 수에 비례하지 않음) |
| **접근성** | ARIA 역할/속성(`role="list"`, `role="listitem"`, `aria-setsize`, `aria-posinset`) 준수, 스크린 리더 호환 |
| **호환성** | Chrome WebView (Android 10+), 데스크톱 Chrome/Firefox/Safari |
| **번들 크기** | `@tanstack/react-virtual` 추가 시 gzip +10KB 이하 |

## Out of Scope

- **무한 스크롤/페이지네이션** — 전체 계정은 이미 메모리에 있음, 서버 페칭 아님
- **행 높이 고정화** — 가변 높이 지원 필수 (`estimateSize` 사용)
- **드래그 앤 드롭 정렬** — 현재 UX에 없음, 추후 별도 스펙
- **리스트 내 검색 하이라이트** — 현재 검색은 필터링만 함, 하이라이트는 별도 기능
- **가상화 라이브러리 교체** — `@tanstack/react-virtual` 확정, 다른 라이브러리 비교 불필요

## Acceptance Criteria

| ID | 시나리오 | 검증 방법 |
|----|----------|-----------|
| AC-001 | 500개 계정 리스트 첫 렌더 | Performance 패널: Scripting < 50ms, Long Task 0개 |
| AC-002 | 500개 계정 빠른 스크롤 | Performance 패널: FPS 55~60, Presentation Delay < 100ms |
| AC-003 | 검색어 입력 시 필터링 | 입력 즉시(100ms 내) 결과 반영, 깜빡임 없음 |
| AC-004 | 태그 다중 선택 필터 | 선택/해제 시 즉시 반영, 태그 칩 UI 동일 |
| AC-005 | 정렬 토글 (asc/desc/none) | 토글 즉시 반영, 즐겨찾기 우선순위 유지 |
| AC-006 | 키보드 네비게이션 | Tab → Enter로 상세 진입, ESC로 포커스 해제 |
| AC-007 | 스크롤 복원 | 상세→뒤로가기 시 스크롤 Y 위치 ±10px 내 복원 |
| AC-008 | "계정 추가" 버튼 | 리스트 끝에서 IntersectionObserver로 표시/숨김 동작. 하단 탭 영역을 뺀 화면에 인라인 버튼이 다 보일 때만 FAB 숨김 |
| AC-009 | 빈 상태/검색 없음 상태 | 기존 UI 그대로 표시 (AppLogo, 빈 상태 메시지, 추가 버튼) |
| AC-010 | 자동완성 동기화 표시 | 동기화 중/실패/성공 배너 기존 위치에 그대로 표시 |

## A/B Testing Criteria

| ID | 실험 항목 | 변수 | 측정 지표 | 성공 기준 |
|----|-----------|------|-----------|-----------|
| AB-001 | 가상화 ON vs OFF | `useVirtualizedList` 플래그 | **INP (p75)**, **TBT**, **FPS (스크롤 중)**, 초기 렌더 시간 | 가상화 ON에서 INP ≤ 200ms, TBT ≤ 50ms, FPS ≥ 55 |
| AB-002 | 오버스캔 크기 | 3 vs 5 vs 10 | 스크롤 버벅임 빈도, 메모리 사용량, 초기 렌더 행 수 | 오버스캔 5에서 버벅임 0회, 메모리 < 5MB 증가 |
| AB-003 | `estimateSize` 전략 | 고정 100px vs 샘플 평균 vs `measureElement` 실시간 | 스크롤바 점프 발생 횟수, 레이아웃 시프트(CLS) | `measureElement`에서 점프 0회, CLS < 0.1 |
| AB-004 | 행 키 타입 | `number` vs `string` | 리렌더 횟수, React DevTools 프로파일링 | 문자열 키에서 불필요 리렌더 0회 |

> **실험 방법**: 기능 플래그(`localStorage['virtualized_list']` 또는 URL 파라미터 `?virtual=1`)로 런타임 전환, `npm run test:e2e:virtualization` 측정 스위트로 수집(앱 안의 지표 수집 코드는 두지 않는다), 최소 50 세션/변수 수집 후 통계적 유의성(p < 0.05) 검증.

## Open Questions

1. **행 높이 추정치(`estimateSize`)**: 현재 행 높이가 가변적(80~120px). 기본값 100px로 두면 스크롤바 점프 발생 가능성 있음.
   - 선택지: A) 100px 고정 추정 + 동적 측정, B) 첫 렌더 시 샘플 10개 측정해 평균 사용, C) `measureElement` 콜백으로 실시간 측정
   - **결정**: C) `measureElement`로 실제 높이를 잰다. 추정치는 행 76px + 간격 12px

2. **오버스캔 크기**: 상하 몇 개를 미리 렌더할지.
   - 선택지: A) 3개, B) 5개(기본), C) 10개
   - **결정**: B) 5개 (모바일 터치 스크롤 감안)

3. **스크롤 컨테이너**: `window` vs 내부 스크롤 컨테이너(`div[overflow-y:auto]`).
   - 현재 `PageShell`이 `maxWidth="xl"`로 중앙 정렬, `window` 스크롤 사용 중
   - **결정 완료**: **A) `window` 유지** — 레이아웃 변경 없음, `@tanstack/react-virtual` `scrollElement: window` 네이티브 지원, 기존 `IntersectionObserver` 로직 보존

4. **행 키(key) 전략**: 현재 `account.id` (number) 사용. 가상화 라이브러리는 string key 권장.
   - **결정**: `String(account.id)` 변환으로 해결 (별도 논의 불필요)

## 참고 문서

- `src/pages/Accounts/index.tsx` — 현재 AccountList 구현 (446줄)
- `src/store/accountStore.ts` — 계정 스토어 (필터링 로직 포함)
- `docs/specs/ui.md` — UI 컴포넌트 패턴, PageShell/PageHeader 구조
- `docs/specs/ux.md` — 상호작용 패턴, 토스트/피드백 규칙
- `@tanstack/react-virtual` 문서: https://tanstack.com/virtual/v3

## 구현 메모

- 가상화 기준: `src/pages/Accounts/components/VirtualizedAccountList.tsx`의 `VIRTUALIZATION_THRESHOLD`. 값을 바꾸면 FR-001도 함께 고친다.
- 플래그: 기본값은 켜짐(2026-12-13, 사용자 결정). 끄려면 `?virtual=0` 또는 `localStorage['virtualized_list'] = 'false'`. 문제가 생기면 끌 수 있게 플래그는 남겨 둔다.
- 스크롤: `useWindowVirtualizer` + `scrollMargin`(목록 위 헤더·태그 높이), `useFlushSync: false`. 행 카드는 기존 목록과 같은 `AccountRow`(memo)를 쓴다. 둘이 없으면 CPU 6배 감속에서 스크롤이 기존 목록보다 3배 느렸다.
- 측정(2026-12-13, 데스크톱 Chromium CPU 6배 감속, 1회): 볼트 열기 101개 2.05s→0.44s, 500개 3.1s→0.45s, 1000개 3.1s→0.47s, 5000개 기존 목록 4분 넘게 걸려 중단→0.86s. 스크롤 30프레임은 500개 이상에서 가상화가 같거나 빠름(약 2.0s)
- 키보드: 행에서 `ArrowUp`/`ArrowDown`/`Home`/`End`로 포커스를 옮기고, 화면 밖 행은 `scrollToIndex` 뒤 포커스한다. 복사 버튼에서 누른 `Enter`는 상세로 가지 않는다.

## 구현 이력

- 2026-12-12: 스펙 초안 작성 (Specify 단계)
- 2026-12-13: 플래그 기본값을 켜짐으로 변경
- 2026-12-12: 구현. 리뷰 후 window 스크롤로 되돌리고, 행 높이 측정·키보드 포커스 이동·추가 버튼 위치를 고침