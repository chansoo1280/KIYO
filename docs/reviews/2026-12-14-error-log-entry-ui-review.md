# UI 리뷰 — 오류 기록이 없을 때 오류 기록 버튼 비활성화·숨김 필요

## 요약
오류 기록이 전혀 없는 상태에서도 오류 기록으로 들어가는 버튼·링크가 항상 표시되고 활성화되어 있다. **오류 기록이 없으면 버튼을 비활성화하거나 표시하지 않아야 한다.** 진입점은 설정 > 앱 정보의 "오류 기록 / 보기" 행과, 홈·잠금 화면 하단의 "오류 기록" 링크 두 곳이다. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/pages/Settings/AppInfo.tsx` | 65–75 | "오류 기록 / 보기" 행이 오류 기록 유무와 무관하게 항상 활성화로 렌더링 |
| `src/components/ErrorLogLink.tsx` | 3–14 | "오류 기록" 링크가 항상 렌더링 (기록 유무를 보지 않음) |
| `src/pages/Home.tsx` | 240 | 볼트 선택 화면 하단에 `<ErrorLogLink />` 무조건 배치 |
| `src/pages/Auth.tsx` | 345 | 잠금 해제 화면 하단에 `<ErrorLogLink />` 무조건 배치 |
| `src/errorLog/errorLog.ts` | 76–86 | `readErrorLog()`가 빈 배열을 반환하는 경우(기록 없음)를 판정할 수 있음 |
| `src/errorLog/errorLog.ts` | 102–107 | `subscribeErrorLog()`로 기록 추가/삭제 시 갱신 구독 가능 |
| `src/pages/ErrorLogPage.tsx` | 67, 105–109 | 오류 기록 화면 자체는 빈 상태("기록된 오류가 없어요")와 버튼 비활성화를 이미 처리함 |

## 현상
- 오류가 한 번도 기록되지 않은 상태에서도 설정 > 앱 정보에 "오류 기록" 행과 "보기" 버튼이 활성화되어 있고, 홈·잠금 화면 하단에도 "오류 기록" 링크가 보인다.
- 그 버튼을 누르면 "기록된 오류가 없어요." 화면이 나오고 "메일로 보내기"·"기록 지우기" 버튼은 비활성화되어 있다. 즉, 빈 상태에서도 진입점만 항상 노출되는 셈이다.
- 평소에는 볼 일이 없는 항목이 항상 보여, 사용자가 불필요하게 눌러 보고 실망하거나, 오류가 실제로 기록됐는지 헷갈릴 수 있다.
- 요구: 오류 기록이 없으면 이 버튼·링크를 비활성화하거나 표시하지 않는다. 오류가 기록되면 다시 활성화·표시한다.

## 코드 근거
```tsx
// src/pages/Settings/AppInfo.tsx:65–75 (기록 유무를 보지 않고 항상 활성화)
<div className="flex items-center justify-between">
  <span className="text-[var(--color-text-muted)]">오류 기록</span>
  <button
    type="button"
    onClick={() => navigate("/error-log")}
    aria-label="오류 기록 보기"
    className="…"
  >
    보기
  </button>
</div>
```

```tsx
// src/components/ErrorLogLink.tsx:3–14 (항상 렌더링)
export function ErrorLogLink() {
  return (
    <div className="mt-8 flex justify-center">
      <Link to="/error-log" className="…">
        오류 기록
      </Link>
    </div>
  );
}
```

```tsx
// src/pages/ErrorLogPage.tsx:66–67, 105–109 (화면 자체는 빈 상태를 이미 처리)
const report = useMemo(() => formatReport(entries, env), [entries, env]);
const isEmpty = entries.length === 0;
// …
{isEmpty ? (
  <p …>기록된 오류가 없어요.</p>
) : ( … )}
```

## 원인 가설 (미검증)
1. 진입점(`AppInfo` 행, `ErrorLogLink`)이 `readErrorLog()`의 결과나 `subscribeErrorLog()` 구독 없이 고정 렌더링되어, 기록 유무를 반영하지 못함.
2. 빈 상태 처리는 오류 기록 화면(`ErrorLogPage`) 안에만 있고, 진입점에는 없음.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 권장 후속 조치
- 진입점에서 `readErrorLog().length`를 확인해 오류 기록이 없으면 버튼·링크를 숨기거나 비활성화한다. 숨김과 비활성화 중 어느 쪽인지는 구현 시 확정한다.
- 기록이 추가·삭제될 때 진입점에 바로 반영되도록, 이미 있는 `subscribeErrorLog()`(또는 `ErrorLogPage`의 `useSyncExternalStore` 패턴)를 재사용한다.
- 대상 진입점: 설정 > 앱 정보 "오류 기록 / 보기" 행(`AppInfo.tsx`), 홈 화면 하단 링크(`Home.tsx:240`), 잠금 화면 하단 링크(`Auth.tsx:345`) — 세 곳 모두 같은 기준으로 맞춘다.
- 오류 기록 화면(`/error-log`) 자체의 빈 상태·버튼 비활성화(`ErrorLogPage.tsx`)는 그대로 둔다. 직접 URL로 진입하는 경우의 안내로 유지한다.
- 기존 E2E `19-error-log.spec.ts`가 오류 기록 링크를 눌러 진입하는 흐름을 검증하므로, 숨김/비활성화 방식에 따라 테스트 준비 단계(오류 기록 심기 등)를 함께 조정해야 한다.
