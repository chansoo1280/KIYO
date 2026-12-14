# UI 리뷰 — 앱 전체에서 0과 O가 잘 구분되는 폰트 사용 필요

## 요약
앱 전체적으로 숫자 `0`과 알파벳 `O`가 잘 구분되는 폰트를 사용해야 한다. 현재 비밀번호를 화면으로 보면서 손으로 적을 때 `0`과 `O`를 구분하기 어려워 매우 불편하다는 지적이다. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/index.css` | 60–62, 78 | 전역 폰트는 `--sans`(system-ui, "Segoe UI", Roboto)와 `--mono`(ui-monospace, Consolas). 본문은 `--sans` 사용 |
| `src/components/PasswordField.tsx` | 27–32 | 비밀번호 보기 모드 값이 본문 폰트(산세리프)로 표시됨 |
| `src/components/PasswordField.tsx` | 66–74 | 비밀번호 편집 입력도 본문 폰트 사용 |
| `src/pages/Accounts/AccountEdit/components/FieldEditor.tsx` | 41–59, 125–137 | 비밀번호·비밀값·TOTP 필드 입력도 같은 본문 폰트 |
| `src/pages/Accounts/AccountEdit/components/PasswordGenerator.tsx` | 143 | 생성된 비밀번호 결과는 이미 `font-mono`로 표시됨 (적용이 일관되지 않음) |
| `src/pages/Settings/components/DataSection.tsx` | 326 | 백업 비밀번호 확인 표시도 이미 `font-mono` |
| `docs/specs/security.md` | 96 | S-10: 인터넷 권한·네트워크 라이브러리 추가 금지. 폰트를 바꾼다면 네트워크에서 받아오지 말고 앱에 넣어 해결해야 함 |

## 현상
- 비밀번호와 비밀값을 화면으로 보면서 손으로 적는 상황에서, 숫자 `0`과 알파벳 `O`가 구분되지 않아 적을 때 매우 불편하다.
- 현재 비밀번호 표시(보기·편집 모두)와 비밀값·TOTP 입력은 앱 본문 폰트(`--sans`: system-ui / Segoe UI / Roboto)를 그대로 사용한다.
- 반면 생성된 비밀번호 결과와 백업 비밀번호 확인 표시처럼 일부 화면만 `font-mono`를 써서, 구분이 잘 되는 정도가 화면마다 일정하지 않다.

## 코드 근거
```css
/* src/index.css:60–62 (전역 폰트 토큰) */
--sans: system-ui, "Segoe UI", Roboto, sans-serif;
--heading: system-ui, "Segoe UI", Roboto, sans-serif;
--mono: ui-monospace, Consolas, monospace;
```

```tsx
// src/components/PasswordField.tsx:29–32 (보기 모드 — 본문 폰트)
<span className="font-semibold text-[var(--color-text-h)] flex-1">
  {isVisible ? value : "••••••••"}
</span>
```

```tsx
// src/components/PasswordField.tsx:68–74 (편집 입력 — 본문 폰트)
<input
  type={isVisible ? "text" : "password"}
  value={value}
  onChange={(e) => onChange?.(e.target.value)}
  className="w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 pr-12 text-sm text-[var(--color-text-h)] outline-none focus:border-[var(--color-accent)]"
  data-field-value="true"
/>
```

```tsx
// src/pages/Accounts/AccountEdit/components/PasswordGenerator.tsx:143 (생성 결과만 font-mono)
className="w-full rounded-xl border border-[var(--color-bg)] bg-[var(--color-bg)] px-3 py-2 text-sm font-mono text-[var(--color-text-h)] outline-none pr-12"
```

## 원인 가설 (미검증)
1. 비밀번호·비밀값 표시와 입력에 구분이 잘 되는 고정폭 폰트나 숫자 변형이 적용되지 않고 본문 산세리프 폰트를 상속받아, `0`과 `O`가 비슷하게 보임.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 권장 후속 조치
- 비밀번호·비밀값·TOTP처럼 화면을 보고 손으로 적어야 하는 값에는 `0`과 `O`가 잘 구분되는 표시를 적용한다. 이미 `font-mono`를 쓰는 곳(비밀번호 생성 결과, 백업 비밀번호 확인)과 표시 방식을 맞춘다.
- 적용 범위를 정한다. 최소한 비밀번호·비밀값·TOTP 값 표시와 입력에 적용하고, 앱 전체 본문 폰트 자체를 교체할지는 별도 검토한다. 본문까지 고정폭으로 바꾸면 한글 가독성에 영향이 크므로, "앱 전체적으로"라는 요구는 값 표시 영역부터 우선 반영하고 전역 교체 여부는 폰트 후보와 함께 확정한다.
- 폰트를 바꾼다면 네트워크에서 받아오지 않는다(S-10). 앱 안에 넣어 쓰는 폰트 번들이 필요하고, 한글 글리프 포함 여부와 용량을 함께 확인한다.
- 폰트 기능만으로 구분할 수 있다면(예: 슬래시 0 변형 등) 그 방식을 우선 검토한다. 강제하는 방식은 환경마다 달라질 수 있어 실제 기기에서 `0`/`O`를 눈으로 구분할 수 있는지 확인한다.
