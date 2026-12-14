# UI 리뷰 — 템플릿 수정에서 타입이 '선택'이면 기본값도 선택 옵션으로 고르는 select 입력이 자연스러움

## 요약
템플릿 수정 화면에서 필드 타입이 "선택(select)"인 경우, 기본값 입력이 자유 텍스트 입력으로 되어 있다. 기본값은 아래의 선택 옵션에 있는 항목 중 하나를 고르는 **select 입력**으로 두는 편이 더 자연스럽다. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/pages/Templates/TemplateEdit/components/TemplateFieldEditor.tsx` | 104–130 | 기본값 입력. 날짜·긴 텍스트 외에는 타입과 무관하게 일반 텍스트 입력(`기본값 (선택)`) |
| `src/pages/Templates/TemplateEdit/components/TemplateFieldEditor.tsx` | 132–158 | 타입이 선택일 때 나타나는 "선택 옵션 (줄별로 입력)" 텍스트 영역 |
| `src/pages/Accounts/AccountEdit/index.tsx` | 80–88 | 계정을 만들 때 템플릿 필드의 `defaultValue`를 값으로, `options`를 선택지로 복사 |
| `src/pages/Accounts/AccountEdit/components/FieldEditor.tsx` | 108–123 | 계정 편집에서 선택 타입 필드는 `options`만으로 select를 그림 (기본값이 옵션에 없으면 값이 어긋날 수 있음) |

## 현상
- 템플릿 수정 화면에서 필드 타입을 "선택"으로 두면, 아래쪽에 선택 옵션을 줄별로 입력하는 영역은 나타나는데, 기본값은 여전히 자유 텍스트 입력으로 남아 있다.
- 그래서 선택 옵션에 없는 문자열을 기본값으로 입력할 수도 있어, 이후 계정 생성 시 기본값이 선택지 목록과 어긋날 수 있다.
- 기본값도 선택 옵션 항목 중 하나를 고르는 select 입력이면, 입력 방식이 필드 타입과 맞아 보이고 잘못된 기본값을 넣을 가능성도 줄어든다.

## 코드 근거
```tsx
// src/pages/Templates/TemplateEdit/components/TemplateFieldEditor.tsx:108–129 (타입별 기본값 입력 — select 타입 분기 없음)
{field.type === "date" ? (
  <Input type="date" /* … */ />
) : field.type === "textarea" ? (
  <Input as="textarea" /* … */ />
) : (
  <Input
    value={field.defaultValue || ""}
    onChange={(e) => onChange(index, { defaultValue: e.target.value })}
    placeholder="기본값 (선택)"
  />
)}
```

```tsx
// src/pages/Templates/TemplateEdit/components/TemplateFieldEditor.tsx:132–156 (선택 옵션은 아래에서 줄별로 입력)
{showOptions && (
  // …
  <label>선택 옵션 (줄별로 입력)</label>
  <Input
    as="textarea"
    value={optionsText}
    onChange={(e) => handleOptionsChange(e.target.value)}
    rows={3}
    placeholder={"옵션1\n옵션2\n옵션3"}
    className="resize-none"
  />
)}
```

```tsx
// src/pages/Accounts/AccountEdit/index.tsx:80–88 (기본값이 계정 필드 값으로 복사됨)
return template.fields.map((field, index) => ({
  // …
  value: field.defaultValue || "",
  // …
  options: field.options,
}));
```

## 원인 가설 (미검증)
1. 기본값 입력 분기가 날짜·긴 텍스트만 나누고 있어, 선택 타입에서는 일반 텍스트 입력이 그대로 사용됨.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 권장 후속 조치
- 필드 타입이 "선택(select)"일 때는 기본값 입력을 `Input as="select"`로 교체하고, 선택지(options)는 아래 "선택 옵션"에 입력한 항목들을 그대로 사용한다.
- 선택 옵션이 아직 없을 때의 표시를 정한다. 예: "선택 옵션을 먼저 입력하세요" 안내와 함께 비활성화하거나, 기본값 없음을 뜻하는 빈 선택지를 둔다.
- 선택 옵션을 고친 뒤 현재 기본값이 목록에 없게 되면 기본값을 비우도록 정리하는 방안을 검토한다.
- "옵션 제거"를 눌러 선택 옵션을 지운 상태(타입은 선택으로 남은 상태)에서도 기본값 입력이 깨지지 않는지 확인한다.
- 참고: 바로 아래 리뷰인 [select 네이티브 화살표 리뷰](2026-12-14-select-native-arrow-review.md)의 커스텀 화살표 방식이 적용되면 이 select 입력에도 함께 적용된다.
