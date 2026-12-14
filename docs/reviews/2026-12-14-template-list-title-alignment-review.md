# UI 리뷰 — 템플릿 리스트에서 템플릿 제목(아이콘 슬롯) 가로 크기가 일정하지 않음

## 요약
템플릿 리스트(`/templates`)의 각 템플릿 카드에서 제목이 정확히 일렬로 표시되지 않는다. 아이콘이 고정 가로 크기 슬롯 없이 내용 크기대로 배치되어, 아이콘마다 가로 폭이 달라지면 뒤에 오는 제목 시작 위치도 함께 흔들리기 때문이다. 아이콘 슬롯의 가로 크기를 일정하게 고정하는 방향으로 수정 검토가 필요하다. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/pages/Templates/index.tsx` | 74–76 | 카드 왼쪽 그룹(`flex items-center gap-4`) 안에 아이콘 `<span className="text-3xl">`만 있고 가로 크기 고정 없음 |
| `src/pages/Templates/index.tsx` | 77–89 | 아이콘 뒤에 제목(`h3`)·설명·필드 수 텍스트 블록 배치. 아이콘 폭에 따라 제목 시작 위치가 달라짐 |
| `src/pages/Accounts/components/TemplatePicker.tsx` | 81–84 | 템플릿 선택 목록도 같은 패턴(아이콘 span + 제목 블록)이라 같은 현상이 있는지 함께 확인 필요 |

## 현상
- 템플릿 카드의 제목이 카드마다 같은 가로 위치에서 시작하지 않고 들쭉날쭉하게 표시된다.
- 원인은 아이콘 영역에 고정된 가로 크기가 없다는 데 있다. 아이콘은 이모지·문자 등 종류마다 실제 렌더링 폭이 달라, 아이콘 뒤에 붙은 제목·설명·필드 수 블록 전체가 오른쪽·왼쪽으로 밀린다.
- 아이콘 자체도 고정폭 슬롯 안에서 가운데 정렬되지 않으므로, 아이콘마다 중심 위치가 달라 보인다.
- flex로 카드 행(`justify-between`, `gap-4`)을 다듬는 과정에서 이 아이콘 폭 문제가 드러난 것으로 보인다.

## 코드 근거
```tsx
// src/pages/Templates/index.tsx:74–89 (아이콘 슬롯에 가로 크기 고정 없음)
<div className="flex items-center justify-between gap-3">
  <div className="flex items-center gap-4">
    <span className="text-3xl">{template.icon}</span>
    <div>
      <h3 className="font-semibold text-[var(--color-text-h)]">
        {template.name}
      </h3>
      {template.description && (
        <p className="text-sm text-[var(--color-text-muted)]">
          {template.description}
        </p>
      )}
      <p className="text-xs text-[var(--color-text-muted)]">
        필드 {template.fields.length}개
      </p>
    </div>
  </div>
  {/* 오른쪽 수정(Pencil) 버튼 */}
</div>
```

## 원인 가설 (미검증)
1. 아이콘 `<span>`에 고정 가로 크기(`w-*` 등)가 없어 아이콘 글자마다 폭이 달라지고, 그 영향으로 제목 블록의 시작 위치가 템플릿마다 달라짐.
2. 아이콘이 슬롯 안에서 가운데 정렬(`text-center`)되어 있지 않아, 폭이 같은 아이콘이라도 중심이 어긋나 보임.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 권장 후속 조치
- 아이콘 영역에 고정 가로 크기를 부여하고(`shrink-0` 포함), 그 안에서 아이콘을 가운데 정렬한다. 예: `<span className="flex w-10 shrink-0 items-center justify-center text-3xl">` 형태를 검토한다.
- 이렇게 하면 모든 카드에서 제목·설명·필드 수의 시작 위치가 같은 세로선에 맞춰진다.
- 같은 패턴이 있는 템플릿 선택 목록(`TemplatePicker.tsx:81–84`)에도 동일하게 적용할지 함께 확인한다.
- 참고: 페이지 헤더 제목("템플릿 관리")은 [ui.md](../../specs/ui.md)의 "제목은 가운데 정렬하지 않고 길면 말줄임" 규정에 따라 의도적으로 왼쪽 정렬이므로, 이 리뷰의 대상은 카드 안의 템플릿 제목 정렬이다.
