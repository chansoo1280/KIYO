# UI 리뷰 — 웹에서 버튼 hover 시 마우스 커서가 그대로(기본 화살표)임

## 요약
웹 화면에서 버튼에 마우스를 올리면(hover) 커서가 기본 화살표 그대로여서, 눌러도 되는 요소인지 표시가 되지 않는다. 공용 `Button` 컴포넌트와 직접 만든 `<button>` 요소 어디에도 `cursor-pointer`(포인터 커서) 지정이 없고, 전역 CSS에도 관련 규칙이 없어 발생한다. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/components/Button.tsx` | 45–46 | 공용 버튼 기본 스타일. `disabled:cursor-not-allowed`만 있고 `cursor-pointer` 없음 |
| `src/index.css` | 1 | Tailwind CSS v4(`@import "tailwindcss"`)만 불러오고 커서 전역 규칙 없음 |
| `package.json` | 78 | `tailwindcss ^4.3.2` 사용 |
| `src/pages/Accounts/components/AccountRow.tsx` | 58 | 예외적으로 카드에 `cursor-pointer`를 지정한 사례 |
| `src/components/inputs/Checkbox.tsx` | 11 | 예외적으로 레이블에 `cursor-pointer`를 지정한 사례 |

## 현상
- 웹에서 버튼(예: "다음", "저장", "계정 추가" 등 공용 `Button`)에 마우스를 올리면 커서가 포인터(손가락 표시)로 바뀌지 않고 기본 화살표 그대로다.
- 비활성 상태에서는 `disabled:cursor-not-allowed`(금지 커서)로 바뀌지만, 활성 상태에서는 어떤 버튼도 포인터로 표시되지 않는다.
- 프로젝트 전체에서 `cursor-pointer`는 체크박스 레이블, 계정 행 카드, 비밀번호 생성기 옵션 행, 라이선스 `<summary>` 네 곳뿐이라, 버튼류에는 사실상 적용돼 있지 않다. 테스트를 제외한 원본 `<button>` 요소는 42곳이며 대부분 커서 지정이 없다.
- 링크(`<a>`)는 브라우저 기본 동작으로 포인터가 표시되므로, 버튼과 링크의 hover 피드백이 서로 다르다. 터치 환경(Android WebView)에서는 커서가 없으므로 이 문제는 웹(마우스) 환경에서만 드러난다.

## 코드 근거
```tsx
// src/components/Button.tsx:45–46 (활성 상태 커서 지정 없음)
const baseStyles =
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2";
```

```css
/* src/index.css:1 — 전역 커서 규칙 없음 */
@import "tailwindcss";
```

```bash
# cursor-pointer가 지정된 곳 (버튼류는 없음)
src/components/inputs/Checkbox.tsx:11            <label className="… cursor-pointer">
src/pages/Accounts/AccountEdit/components/PasswordGenerator.tsx:110  … cursor-pointer …
src/pages/Accounts/components/AccountRow.tsx:58  className={`… cursor-pointer …`}
src/pages/Settings/OssLicensesPage.tsx:46        <summary className="… cursor-pointer …">
```

## 원인 가설 (미검증)
1. Tailwind CSS v4 프리플라이트는 버튼에 `cursor: pointer`를 적용하지 않으므로(브라우저 기본값은 기본 화살표), 프로젝트 쪽에서 별도로 지정하지 않으면 버튼 hover 시에도 화살표가 그대로임.
2. 공용 `Button`의 기본 스타일에는 비활성 커서(`disabled:cursor-not-allowed`)만 있고 활성 커서가 없어, 공용 버튼 전체에 동일하게 나타남. 직접 만든 `<button>` 42곳도 같은 이유로 커서 지정이 없음.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 권장 후속 조치
- 활성화된 버튼에 포인터 커서를 지정한다. 공용 `Button` 기본 스타일에 `cursor-pointer`를 더하고, 직접 만든 `<button>` 요소까지 한 번에 커버하려면 `src/index.css`에 `@layer base { button:not(:disabled) { cursor: pointer; } }` 같은 전역 규칙을 두는 방안을 검토한다.
- 비활성 버튼은 기존 `disabled:cursor-not-allowed`를 유지한다. 전역 규칙을 쓸 경우 `:not(:disabled)` 조건으로 비활성 버튼과 충돌하지 않도록 한다.
- 버튼이 아닌 클릭 가능 요소(`<summary>`, 체크박스 레이블, 계정 행 등)는 이미 `cursor-pointer`가 있는 곳과 없는 곳이 섞여 있으니, 이번 기회에 같은 기준으로 맞출지 함께 검토한다.
- 수정 후 웹에서 마우스를 올려 커서가 포인터로 바뀌는지, 비활성 버튼은 금지 커서인지 확인한다. Android(터치)에서는 커서가 없어 영향이 없음을 함께 확인한다.
