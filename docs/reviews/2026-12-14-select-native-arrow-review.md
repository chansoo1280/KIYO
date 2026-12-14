# UI 리뷰 — select의 네이티브 화살표가 너무 오른쪽에 붙어 아이콘으로 띄우는 것이 좋음

## 요약
앱 전체에서 `select`를 쓸 때 브라우저 기본 화살표가 오른쪽 끝에 바로 붙어 있어 보기 좋지 않다. 네이티브 화살표를 감추고, **별도 아이콘(셰브론)을 select 안에 띄워** 표시하는 편이 좋다. 공용 `Input` 컴포넌트의 `as="select"`가 렌더링하는 모든 선택 요소가 대상이다. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/components/inputs/Input.tsx` | 30–58 | 공용 입력. `as="select"`도 네이티브 화살표를 그대로 쓰는 평범한 `<select>`로 렌더링 (appearance·오른쪽 패딩·아이콘 없음) |
| `src/pages/Settings/components/SecuritySection.tsx` | 191–205 | 자동잠금 선택 (`Input as="select"`, size sm) |
| `src/pages/Settings/components/UISection.tsx` | 38–48 | 글자 크기 선택 (`Input as="select"`, size sm) |
| `src/pages/Accounts/AccountEdit/components/FieldEditor.tsx` | 110–116, 162–173 | 필드 값 선택과 타입 선택(가로 100px) |
| `src/pages/Templates/TemplateEdit/components/TemplateFieldEditor.tsx` | 91–101 | 필드 타입 선택 |

## 현상
- 모든 `select`에서 선택 화살표가 입력칸 오른쪽 끝, 테두리에 바짝 붙어 표시된다.
- 네이티브 화살표는 실행 환경(브라우저/WebView)에 따라 모양과 위치가 달라 일관성이 없다.
- 대신 select 오른쪽 안쪽에 별도 아이콘을 띄우면, 화살표 위치와 여백을 디자인에 맞게 일정하게 맞출 수 있다.

## 코드 근거
```tsx
// src/components/inputs/Input.tsx:30–58 (네이티브 화살표를 감추거나 아이콘을 겹치는 처리가 없음)
const baseStyles =
  "rounded-lg border outline-none transition focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20 focus:border-[var(--color-accent)] disabled:opacity-50 disabled:cursor-not-allowed";
// …
const inputEl = createElement(as, {
  ref: ref as React.Ref<HTMLInputElement>,
  className: cn,
  // …
});
```

```tsx
// 사용처 예 — 필드 타입 선택 (가로 100px, src/pages/Accounts/AccountEdit/components/FieldEditor.tsx:162–167)
<Input
  as="select"
  value={field.type}
  onChange={(e) => handleTypeChange(e.target.value as FieldType)}
  width="100px"
>
```

## 원인 가설 (미검증)
1. 공용 `Input`이 `select`에도 네이티브 스타일을 그대로 쓰며, 기본 화살표를 숨기는 `appearance-none` 처리와 대체 아이콘이 없음.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 권장 후속 조치
- 공용 `Input`의 `as="select"` 렌더링에서 한곳에 적용한다. 사용처 5곳이 모두 이 컴포넌트를 거치므로 개별 수정이 필요 없다.
- 방법: select 래퍼를 `relative`로 만들고, 네이티브 화살표는 `appearance-none`으로 숨긴 뒤, 오른쪽 안쪽에 셰브론 아이콘(`ChevronDown`, `lucide-react`)을 `pointer-events-none`으로 절대 위치 배치한다.
- 선택 텍스트가 아이콘과 겹치지 않도록 select에 오른쪽 패딩을 확보한다. 특히 가로 100px인 필드 타입 선택(`FieldEditor.tsx:166`)에서 텍스트가 잘리지 않는지 확인한다.
- 비활성 변형(`variant="disabled"`, 자동잠금 선택)에서는 아이콘도 비활성 톤으로 약해지도록 맞춘다.
- 아이콘은 장식이므로 스크린 리더가 읽지 않도록 숨기고, select 자체의 접근성 이름은 기존처럼 유지한다. (옵션 목록 팝업 자체는 OS 기본 동작 그대로 둔다.)
