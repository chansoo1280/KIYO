# FR-9 계획: 태그 칩 입력과 칩 스타일

- 대상 스펙: `docs/specs/ui.md` FR-9. spec-kit: 생략(화면 변경, 저장 형식 변화 없음 — `Account.tags: string[]` 그대로). 공통 규칙은 [index](2026-12-06-ui-plans-index.md).

## 왜
계정 추가/수정의 태그는 쉼표로 구분하는 단일 텍스트 입력이다(`AccountEdit/index.tsx`의 `tagInput = tags.join(", ")`, `handleTagInput`이 입력할 때마다 `split(",")`). 그래서 쉼표 뒤 공백이나 끝의 쉼표가 입력 중에 사라진다. 계정 목록의 태그 필터 칩, 상세의 태그와 모양도 제각각이다.

## 할 일

1. **칩 컴포넌트** `src/components/TagChip.tsx`.
   - props: `label: string`, `onRemove?: () => void`(있으면 x 버튼 표시, `aria-label={`${label} 태그 삭제`}`), `onClick?: () => void`(있으면 버튼으로 렌더), `selected?: boolean`, `testId?: string`.
   - 모양(스펙 FR-9): 알약(`rounded-full`), 아주 연한 연보라 배경 `bg-[var(--color-accent-bg)]`, 가는 연보라 테두리 `border border-[var(--color-accent-border)]`, 앞에 작은 보라 점(`h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]`), 굵은 보라 글자 `font-bold text-[var(--color-accent)]`, `uppercase`(영문만 대문자로 **표시**한다. 저장 값은 바꾸지 않는다. 한글은 영향 없음). `selected`면 배경 `bg-[var(--color-accent)]`, 글자 `text-white`.
2. **태그 입력** `src/components/inputs/TagInput.tsx`.
   - props: `tags: string[]`, `onChange: (tags: string[]) => void`, `suggestions: string[]`, `label?: string`(기본 "태그"), `id?: string`.
   - 위: 현재 태그들을 `TagChip`(삭제 가능)으로 나열. 아래: 텍스트 `<input>`(placeholder "태그 입력 후 엔터", 기존 `Input`의 스타일을 따른다).
   - **엔터 또는 쉼표**를 누르면 현재 글자를 `trim()`해서 비어 있지 않고 이미 없는 태그면(정확히 같은 문자열 비교) 추가하고 입력칸을 비운다. 엔터는 폼 제출이 되지 않도록 `preventDefault`. 쉼표 키도 입력칸에 쉼표가 들어가지 않게 막는다. 붙여넣기로 쉼표가 든 문자열이 오면 쉼표로 나눠 각각 추가한다.
   - 입력칸이 비어 있을 때 Backspace를 누르면 마지막 태그를 삭제한다.
   - 입력칸이 포커스를 잃으면(blur) 남은 글자도 같은 규칙으로 태그로 확정한다(저장 버튼을 바로 눌러도 입력 중이던 태그가 사라지지 않게).
   - **추천**: `suggestions` 중 이미 붙은 태그를 뺀 것을, 입력칸 글자로 시작하는(대소문자 무시) 것만 칩 모양 버튼으로 최대 8개 입력칸 아래에 보여 준다. 글자가 비어 있으면 앞에서 8개. 누르면 추가. 추천 버튼의 `aria-label`은 `태그 추가: ${tag}`.
3. `src/pages/Accounts/AccountEdit/index.tsx`: `tagInput`(useMemo)과 `handleTagInput`을 지우고 `tags`/`setTags`를 `AccountTitleSection`에 그대로 내려 준다. 추천용 `suggestions`는 `useAccountStore`의 모든 계정 태그를 중복 없이 모은 배열(`useMemo`)이다. 저장 시 `tags`는 이미 `string[]`이므로 저장 로직(`tags,`)은 변하지 않는다.
4. `AccountTitleSection.tsx`: `tagInput`, `onTagInputChange` props를 `tags`, `onTagsChange`, `tagSuggestions`로 바꾸고, `<Input label="태그" id="account-tag" …>`(`data-field-value="true"` 포함)를 `<TagInput>`으로 교체한다. 새 입력칸에도 `id="account-tag"`와 `data-field-value="true"`를 달아 기존 선택자가 있으면 유지한다.
5. `src/pages/Accounts/index.tsx`의 태그 필터 버튼들과 `AccountDetail.tsx`의 태그 표시(`account.tags.map`)를 `TagChip`으로 교체한다. 필터 버튼은 `onClick`, `selected`를 쓰고 `aria-label={`태그 필터: ${tag}`}`와 `aria-pressed`를 **그대로 유지**한다.
6. `docs/specs/ui.md` FR-9 끝의 "(미구현: …)" 줄을 지운다.

## 수락 기준 (FR-9)
- 태그는 점이 있는 알약 칩으로, 목록 필터·상세·입력에서 같은 모양이다.
- 엔터/쉼표로 태그가 확정되고, 입력칸에 쉼표 문자가 남지 않는다. 입력 중 글자가 사라지지 않는다.
- x로, 또는 빈 입력칸에서 Backspace로 태그를 지울 수 있다. 같은 태그는 두 번 들어가지 않는다.
- 다른 계정이 쓴 태그가 추천으로 보이고 누르면 추가된다.
- 저장하면 `Account.tags`가 `string[]`로 지금과 같은 형태로 저장된다.

## 테스트 갱신
- 새 `TagChip.test.tsx`, `TagInput.test.tsx`(엔터/쉼표/붙여넣기/중복/Backspace/blur 확정/추천 필터링).
- `src/pages/Accounts/AccountEdit/` 아래 기존 테스트 중 태그를 문자열로 입력하는 곳이 있으면 새 입력 방식에 맞게 고친다(`grep -rn "account-tag\|태그" src e2e`. 지금은 e2e에 태그 locator가 없다).
- `src/pages/Accounts/index.test.tsx`에 태그 필터 칩이 `aria-pressed`로 토글되는 케이스가 이미 없다면 하나 추가한다.
