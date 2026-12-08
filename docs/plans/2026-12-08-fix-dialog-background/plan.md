# 다이얼로그 배경 투명 버그 수정

## 증상

모든 다이얼로그(`src/components/dialogs/BaseDialog.tsx`)의 카드 배경과 뒤쪽 어두운 막이 투명해서, 뒤 화면 글자가 비쳐 보인다. 예: 계정 편집 화면 위의 서비스 아이콘 선택 다이얼로그.

## 원인 (확인한 사실)

1. `src/index.css`의 `@theme`에 `--color-bg: var(--bg);`가 있고, `:root` 블록 안 `/* semantic tokens for layering */` 아래에 `--bg: var(--color-bg);`가 있다. 같은 `:root` 안에서 앞의 `--bg: #fff;`를 덮어써서 두 변수가 서로를 참조하는 순환이 되고, 둘 다 무효(투명)가 된다.
2. `BaseDialog.tsx` 26행이 쓰는 `--color-overlay`는 어디에도 정의되어 있지 않다.

## 할 일 (이 세 가지만)

1. `src/index.css`의 `:root` 블록에서 `--bg: var(--color-bg);` 한 줄만 지운다. 바로 아래 `--surface`, `--card` 등 다른 줄과 위쪽 `--bg: #fff;`는 그대로 둔다.
2. `--color-overlay`를 정의한다.
   - `@theme` 블록의 `--color-error-bg: var(--error-bg);` 바로 아래에 `--color-overlay: var(--overlay);`를 추가한다.
   - `:root` 블록의 `--error-bg: rgba(239, 68, 68, 0.12);` 바로 아래에 `--overlay: rgba(0, 0, 0, 0.4);`를 추가한다.
   - `@media (prefers-color-scheme: dark)` 안 `:root:not(.light)` 블록과 `.dark` 블록의 `--error-bg` 줄 바로 아래에 각각 `--overlay: rgba(0, 0, 0, 0.6);`를 추가한다.
   - `.light` 블록의 `--social-bg` 줄 바로 아래에 `--overlay: rgba(0, 0, 0, 0.4);`를 추가한다.
3. 회귀 테스트 `src/theme-tokens.test.ts`를 새로 만든다. `node:fs`의 `readFileSync`로 `src/index.css`를 문자열로 읽어 다음을 확인한다.
   - `--bg: var(--color-bg)` 문자열이 없다.
   - `--color-overlay: var(--overlay)` 문자열이 있다.
   - `--overlay:` 정의가 4번 있다(`:root`, 다크 미디어쿼리, `.dark`, `.light`).
   - 경로는 `path.resolve(__dirname, "index.css")` 또는 `new URL("./index.css", import.meta.url)`로 만든다. 테스트가 `vite.config.ts`의 test `include` 패턴에 잡히는지 확인하고, 안 잡히면 잡히는 위치·이름으로 바꾼다.

## 하지 않을 것

- `BaseDialog.tsx`나 다른 컴포넌트는 고치지 않는다.
- 다른 색 토큰, 가운데 정렬 라벨 문제 등 다른 UI 문제는 건드리지 않는다.
- 코드 주석을 추가하지 않는다(CSS 포함).

## 확인

`npm run lint`, `npm run check`, `npm test`가 통과해야 한다. 리뷰어가 실제 화면(계정 편집 → 서비스 아이콘 선택)에서 다이얼로그 배경이 불투명한지 스크린샷으로 확인한다.
