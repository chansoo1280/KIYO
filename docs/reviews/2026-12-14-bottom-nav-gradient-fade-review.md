# UI 리뷰 — 하단 네비게이션 아래 콘텐츠를 배경색 그라데이션 막으로 가리기

## 요약
계정 리스트처럼 하단 네비게이션이 표시되는 화면에서, 스크롤되는 콘텐츠가 떠 있는 네비게이션 뒤나 아래로 그대로 비쳐 보인다. 네비게이션 아래쪽에 **화면 배경색과 같은 색의 그라데이션 막**을 고정으로 깔아, 콘텐츠가 아래쪽으로 내려갈수록 점점 가려지게 하고 싶다. 그라데이션은 **투명도 기준 위쪽 100%(완전 투명) → 아래쪽으로 갈수록 진해져 네비게이션 밑부분에서는 배경색 약 50%**로 확정했다(2026-12-14 사용자 확인, 1번 해석). 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/components/BottomTabs.tsx` | 19–21 | 하단 네비게이션. `fixed bottom-4 z-30` 알약형이며 불투명 배경(`bg-[var(--color-bg)]`) |
| `src/components/PageShell.tsx` | 20–23 | `withBottomTabs`인 화면은 `pb-28`로 하단 여백을 확보하지만, 스크롤 콘텐츠는 여전히 네비게이션 뒤로 지나감 |
| `src/utils/bottomTabs.ts` | 1–8 | 하단 탭 화면 판정: `/accounts`, `/templates`, `/settings` 및 하위 경로 |
| `src/pages/Accounts/index.tsx` | 147, 164, 330 | 계정 리스트가 `PageShell withBottomTabs` 사용. 우측 고정 FAB(`bottom-32 z-20`)도 있어 막의 높이·z-순서와 겹치는지 확인 필요 |

## 현상
- 하단 네비게이션은 화면 하단에서 떠 있는 알약 모양(`fixed bottom-4`)이라, 그 아래·옆 공간으로 스크롤 콘텐츠가 그대로 비쳐 보인다.
- 콘텐츠가 네비게이션 영역으로 스크롤되어도 잘리는 경계가 없어, 네비게이션 뒤에 콘텐츠가 겹쳐 보이는 인상을 준다.
- 원하는 표시 방식:
  - 네비게이션 아래쪽에 화면 배경색(`--color-bg`)과 같은 색의 막을 고정(`fixed`)으로 위치시킨다.
  - 막은 스크롤 콘텐츠보다는 위에, 하단 네비게이션보다는 아래에 둔다.
  - 그라데이션은 **위쪽 투명도 100%(완전 투명)에서 시작해 아래쪽으로 갈수록 배경색이 진해지고, 네비게이션 밑부분에서는 배경색 약 50% 불투명도**로 가린다.
  - 즉, 콘텐츠는 아래로 내려갈수록 서서히 가려져 네비게이션 밑으로 사라지는 듯이 보이고, 막의 위쪽 경계는 눈에 띄지 않는다.
- 막은 누르기를 막지 않도록 `pointer-events-none`이어야 한다.

## 코드 근거
```tsx
// src/components/BottomTabs.tsx:19–21 (떠 있는 알약형 네비게이션, 콘텐츠가 뒤로 비침)
<nav
  className="fixed left-1/2 bottom-4 z-30 flex w-[min(92%,420px)] -translate-x-1/2 gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] p-2 shadow-sm"
  aria-label="Bottom navigation"
>
```

```tsx
// src/components/PageShell.tsx:20–23 (하단 여백만 확보, 가림막 없음)
className={`min-h-svh bg-[var(--color-bg)] px-5 py-8${
  withBottomTabs ? " pb-28" : ""
}`}
```

```ts
// src/utils/bottomTabs.ts:1–8 (하단 탭이 뜨는 화면 범위)
export function hasBottomTabs(pathname: string): boolean {
  return (
    pathname === "/accounts" ||
    pathname === "/templates" ||
    pathname === "/settings" ||
    pathname.startsWith("/settings/")
  );
}
```

## 원인 가설 (미검증)
1. 하단 네비게이션이 화면 하단에 고정된 알약 형태라, 그 뒤쪽으로는 그라데이션 없이 스크롤 콘텐츠가 그대로 노출됨.
2. `PageShell`의 `pb-28`은 마지막 콘텐츠가 네비게이션에 가려지지 않도록 여백만 줄 뿐, 스크롤 중 콘텐츠가 네비게이션 뒤로 지나가는 과정은 처리하지 않음.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 확정 사항 (2026-12-14)
- 그라데이션 해석은 **1번: 투명도 기준**으로 확정했다.
  - 위쪽: 투명도 100% (완전 투명, 막 없음)
  - 아래쪽: 아래로 갈수록 배경색이 진해지고, 네비게이션 밑부분에서는 배경색 약 50% 불투명도
- 불투명도 기준(위쪽 100% → 아래쪽 50%) 해석은 채택하지 않았다. 막의 위쪽 경계가 눈에 띌 수 있기 때문이다.

## 권장 후속 조치
- 막은 `BottomTabs` 컴포넌트 안에서 네비게이션과 함께 렌더링하는 방안을 검토한다. 네비게이션이 표시되는 화면에만 막이 붙고, 화면 판정(`hasBottomTabs`)을 따로 할 필요가 없다.
- 그라데이션은 배경색 토큰(`--color-bg`)을 재사용한다. 예컨대 아래쪽에서 `color-mix(in srgb, var(--color-bg) 50%, transparent)`, 위쪽에서 `transparent`로 잇는 선형 그라데이션으로, 위쪽 경계가 보이지 않게 한다.
- 막의 높이는 네비게이션 위쪽에서 시작하는 fade 구간을 포함해 정한다(네비게이션 자체 높이만으로는 위쪽 투명 구간이 부족하다). 계정 리스트의 고정 FAB(`Accounts/index.tsx:330`, `bottom-32`)가 막의 fade 구간과 겹치는지도 함께 확인한다.
- z-순서는 스크롤 콘텐츠 < 막(`pointer-events-none`) < 하단 네비게이션(`z-30`) 순으로 둔다.
- 화면 하단 안전 영역(`env(safe-area-inset-bottom)`)이 있는 기기에서도 막이 화면 하단끝까지 닿는지 확인한다. 자동 잠금 인디케이터(`AutoLockIndicator.tsx`)가 이미 같은 배려를 하는 패턴이 있다.
- 라이트/다크 테마 모두에서 배경색과 자연스럽게 이어지는지 확인한다.
