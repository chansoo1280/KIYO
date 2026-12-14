# Implementation Plan: 계정 리스트 가상화 (Virtualized Account List)

**Spec**: `docs/specs/006-account-list-virtualization/specification.md`
**Branch**: `feature/account-list-virtualization`
**Date**: 2026-12-12

---

## Goal

`@tanstack/react-virtual` v3을 사용해 `Accounts` 페이지 계정 리스트를 가상화하여, 500+ 계정 환경에서 **초기 마운트 TBT < 50ms, 스크롤 60fps, INP ≤ 200ms** 달성.

---

## Architecture

- **기존 `AccountList` 컴포넌트**를 수정: `filteredAccounts.map()` 전체 렌더링 → `useVirtualizer`로 뷰포트 내 행만 마운트
- **스크롤 컨테이너**: `window` 유지 (결정 완료: 006-3) → `scrollElement: window` 전달
- **행 높이**: 가변 높이 지원 → `measureElement` 콜백으로 실시간 측정 + `estimateSize: 100`
- **오버스캔**: 상하 5개 (결정 완료: 006-2 추천안)
- **기존 UI/상호작용 100% 보존**: 태그 필터, 검색, 정렬, 키보드 내비게이션, 추가 버튼, 스크롤 복원

---

## Tech Stack

| 항목 | 선택 | 비고 |
|------|------|------|
| 가상화 라이브러리 | `@tanstack/react-virtual` v3 | `npm i @tanstack/react-virtual` 필요 |
| 스크롤 측정 | `ResizeObserver` + `measureElement` | 라이브러리 내장 |
| 성능 측정 | `web-vitals` + `PerformanceObserver` | A/B 테스트용 (선택적) |

---

## Files to Create / Modify

### New Files

| 경로 | 목적 |
|------|------|
| `src/pages/Accounts/components/VirtualizedAccountList.tsx` | 가상화 리스트 핵심 컴포넌트 (추출) |
| `src/pages/Accounts/components/VirtualizedAccountList.test.tsx` | 단위 테스트 |
| `src/hooks/useVirtualizedList.ts` | 가상화 훅 추출 (재사용 가능하게) |

### Modified Files

| 경로 | 변경 내용 | 주요 라인 |
|------|-----------|-----------|
| `src/pages/Accounts/index.tsx` | `AccountList`에서 가상화 컴포넌트 사용하도록 리팩터링 | 28-444 (전체) |
| `package.json` | `@tanstack/react-virtual` 의존성 추가 | 34-46 (dependencies) |

---

## Tasks (순차적, 2-5분 단위)

### Phase 1: 환경 설정 및 기반 구조

- [ ] **T01** `npm i @tanstack/react-virtual@^3` 설치 및 `package.json` 확인
- [ ] **T02** `src/pages/Accounts/components/` 디렉토리 생성 (없으면)
- [ ] **T03** `src/hooks/useVirtualizedList.ts` 생성 — `useVirtualizer` 래퍼 훅
  - 입력: `items: T[]`, `estimateSize: number`, `overscan: number`, `scrollElement: Element | Window`
  - 반환: `{ virtualRows, parentRef, scrollToIndex, measureElement }`
  - `window` 스크롤 지원: `scrollElement: window` 기본값

### Phase 2: 가상화 컴포넌트 구현

- [ ] **T04** `VirtualizedAccountList.tsx` 생성
  - Props: `accounts: Account[]`, `onAccountClick`, `onCopyPassword`, `onCopyEmail`, `copiedTarget`, `isCopied`, `showBigAddButton`, `addButtonRef`, `onAddClick`
  - 행 렌더링: 기존 `<article>` 구조 그대로 사용 (클릭, 키보드, 복사 버튼 모두 보존)
  - `measureElement` 콜백으로 실시간 높이 측정
  - `estimateSize: 100`, `overscan: 5`
  - ARIA: `role="list"`, 각 행 `role="listitem"`, `aria-setsize`, `aria-posinset`
- [ ] **T05** 키보드 내비게이션 구현
  - `ArrowUp`/`ArrowDown`로 가상 행 간 포커스 이동
  - `Enter`/`Space`로 `onAccountClick` 트리거
  - 포커스된 행이 뷰포트 밖이면 `scrollToIndex`로 스크롤

### Phase 3: AccountList 통합

- [ ] **T06** `AccountList`에서 `VirtualizedAccountList` 임포트 및 사용
  - `filteredAccounts`를 `items`로 전달
  - 기존 핸들러(`handleAccountClick`, `copyField` 등) 그대로 전달
  - `addButtonRef` 전달로 IntersectionObserver 로직 보존
  - 빈 상태/검색 없음 상태 분기 유지 (기존 코드 그대로)
- [ ] **T07** 스크롤 복원 로직 추가
  - `useEffect`로 `sessionStorage['accounts-scroll-y']` 저장/복원
  - 상세 페이지 진입 전 저장, 복귀 시 `window.scrollTo(0, savedY)`

### Phase 4: 테스트 및 검증

- [ ] **T08** `VirtualizedAccountList.test.tsx` 작성
  - 렌더링: 100개 계정 → DOM 노드 수 ≈ 오버스캔 + 뷰포트 행 수
  - 스크롤 시뮬레이션: `fireEvent.scroll` → 새 행 마운트 확인
  - 키보드 네비게이션: `ArrowDown` → 포커스 이동 + 스크롤
  - 접근성: ARIA 속성 검증
- [ ] **T09** 기존 `AccountList.test.tsx` 통과 확인 (회귀 방지)
- [ ] **T10** 수동 성능 검증 (Chrome DevTools Performance 패널)
  - 500개 더미 계정 생성 스크립트 실행
  - 초기 렌더 Scripting < 50ms, Long Task 0개 확인
  - 빠른 스크롤 시 FPS 55~60, Presentation Delay < 100ms 확인

### Phase 5: A/B 테스트 준비 (선택적)

- [ ] **T11** 기능 플래그 훅 `useVirtualizedListFlag()` 추가
  - `localStorage['virtualized_list']` 또는 `?virtual=1`로 토글
  - `AccountList`에서 플래그에 따라 기존/가상화 분기
- [ ] **T12** `web-vitals` 수집 훅 추가 (AB-001~004 측정용)

---

## Tests / Validation

| 명령어 | 목적 | 성공 기준 |
|--------|------|-----------|
| `npm run typecheck` | 타입 체크 | 오류 0개 |
| `npm run test` | 단위/통합 테스트 | 전체 통과 (기존 + 신규) |
| `npm run lint` | 린트 | 오류 0개 |
| `npm run build` | 프로덕션 빌드 | 성공, 번들 크기 증가 최소 |
| `npm run dev` → Performance 패널 | 수동 성능 검증 | AC-001~010 모두 충족 |

### 성능 검증 시나리오 (수동)

```bash
# 1. 개발 서버 실행
npm run dev

# 2. 브라우저에서 Performance 탭 열기
# 3. 500개 계정 더미 데이터 주입 (DevTools Console)
#    - useAccountStore.getState().init(generateAccounts(500))
# 4. 초기 렌더 측정: Record → Reload → Scripting 시간 확인
# 5. 스크롤 측정: Record → 마우스 휠로 빠르게 스크롤 → FPS/Long Task 확인
```

---

## Risks / Tradeoffs / Open Questions

| 위험도 | 항목 | 완화 방안 |
|--------|------|-----------|
| 🟡 중간 | `measureElement`로 인한 리렌더 루프 | `requestAnimationFrame` 배치, `ResizeObserver` 디바운스 (라이브러리 기본 처리) |
| 🟡 중간 | 키보드 포커스 가상 행과 실제 DOM 동기화 | `virtualRow.index` 기반 포커스 관리, `scrollToIndex`로 보정 |
| 🟢 낮음 | 행 높이 급변 시 스크롤바 점프 | `estimateSize: 100` 근사치 + 실시간 측정으로 보정 |
| 🟢 낮음 | IntersectionObserver(`addButtonRef`) 타겟 변경 | `parentRef`를 `virtualizer.getVirtualParentElement()`로 연결 |

### 검증 완료된 Open Questions (Spec에서 결정됨)

- ✅ 006-3: 스크롤 컨테이너 → **`window` 유지**
- ✅ 006-2: 오버스캔 → **5개**
- ✅ 006-4: 행 키 → **`String(account.id)`**
- ⏳ 006-1: `estimateSize` 전략 → **구현 시 `measureElement` + `estimateSize: 100`로 확정**

---

## 이 문서를 쓰면서 발견한 오류 / 근거 재확인

1. **`package.json` scripts 확인**: `npm run typecheck`, `npm run test`, `npm run lint`, `npm run build` 모두 존재함 → 계획에 그대로 사용
2. **기존 `AccountList` 라인 수**: 446줄 → 리팩터링 시 컴포넌트 분리로 관리 가능
3. **`PageShell` 구조**: `maxWidth="xl"` + `withBottomTabs` → `window` 스크롤 유지 결정과 일치
4. **IntersectionObserver 타겟**: `addButtonRef`가 `<button ref={addButtonRef}>` → 가상화 후에도 동일하게 작동하도록 `parentRef` 전달 필요
5. **A/B 테스트 플래그**: `localStorage` 키명 `virtualized_list`로 통일 (spec AB-001과 일치)

---

## Next Steps

계획 검토 후 승인 → `speckit-tasks`로 태스크 분해 → `speckit-implement`로 구현 진행