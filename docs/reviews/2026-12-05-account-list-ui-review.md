# UI 리뷰 — 계정 리스트 검색 버튼 우측 정렬 문제

## 요약
계정 리스트 페이지(`/accounts`) 상단 `PageHeader`의 검색 버튼(`Search`)이 오른쪽으로 정렬되지 않음. 계정 카드 내 이메일/비밀번호 복사 버튼의 우측 정렬 문제와 스타일 동일로 인한 구별 어려움도 동일하게 발견됨. 글자로 된 버튼을 아이콘으로 변경하라는 요구와, 즐겨찾기(Star) 표시 위치 조절 필요성도 확인됨. 계정 추가/수정 화면의 자동완성 사용여부 체크박스와 템플릿 기본값 설정 요구도 확인됨. 계정 추가/수정 화면의 태그 입력 편의성 개선 요구도 확인됨. 계정 상세 화면의 이메일 복사 버튼 추가 요구도 확인됨. 설정 페이지의 마진/간격(여백) 조정 필요 요구도 확인됨. 계정 리스트 화면에서 계정이 없거나 적을 때의 화면 구성 개선 필요 요구도 확인됨. FAB(추가 버튼)과 맨 위로 이동 버튼의 노출 조건 검토 요구도 확인됨. 계정 서비스별 고유 아이콘 표시 요구도 확인됨. 세컨드 색상(소프트 블루 #5D9BD5) 적용 요구도 확인됨. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-05 (토)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/components/PageHeader.tsx` | 11 | 헤더 레이아웃: `flex items-center justify-between gap-3` |
| `src/pages/Accounts/index.tsx` | 148–191 | `PageHeader`의 `actions`에 검색/정렬 버튼 포함 |
| `src/pages/Accounts/index.tsx` | 276–338 | 계정 카드(article) 내 이메일/비밀번호 복사 버튼 두 개 |
| `src/pages/Accounts/index.tsx` | 278–281 | 계정 카드 내 계정 아이콘(아바타) - 제목 첫 글자만 표시 |
| `src/pages/Accounts/index.tsx` | 342–366 | 계정 리스트 빈 결과 화면 (계정 없음/검색 결과 없음) |
| `src/pages/Accounts/index.tsx` | 368–385 | FAB(계정 추가) 및 맨 위로 이동 버튼 (fixed 고정 노출) |
| `src/pages/Accounts/AccountEdit/index.tsx` | 251–284 | 계정 추가/수정 폼 (AccountTitleSection, WebsiteSelector, AccountFieldsSection) |
| `src/pages/Accounts/AccountEdit/components/AccountTitleSection.tsx` | 37–44 | 계정 제목 Input |
| `src/pages/Accounts/AccountEdit/components/AccountTitleSection.tsx` | 109–117 | 태그 Input (쉼표 구분 텍스트 입력) |
| `src/pages/Accounts/AccountDetail.tsx` | 92–163 | 계정 상세 화면 (이메일 복사 버튼 없음) |
| `src/pages/Settings/index.tsx` | 28–53 | 설정 페이지 (maxWidth="lg", space-y=4) |
| `src/models/account.ts` | 15–29 | Account 인터페이스 (자동완성 사용여부 필드 없음) |
| `src/models/template.ts` | 3–12 | Template 인터페이스 (자동완성 사용여부 기본값 필드 없음) |
| `src/pages/Templates/TemplateEdit/index.tsx` | — | 템플릿 수정 페이지 |
| `src/index.css` | 24 | CSS 커스텀 프로퍼티 (추적 칩 등) - 세컨드 색상 변수 없음 |

## 현상
- `PageHeader`의 `actions` 슬롯에 렌더링되는 검색 버튼(와 정렬 버튼)이 헤더의 오른쪽 끝에 붙지 않음.
- 의도: `justify-between`에 의해 `title`(왼쪽/중앙)과 `actions`(오른쪽)가 분리되어 actions가 오른쪽 끝에 위치해야 함.
- 실제: 검색 버튼이 오른쪽 끝에서 이탈되거나, 예상 위치와 다르게 배치됨.

### ② 계정 카드 내 복사 버튼 우측 정렬 문제
- 각 계정 카드(article) 하단에 있는 비밀번호 복사 버튼과 이메일 복사 버튼 두 개가 오른쪽 끝으로 정렬되지 않음.
- 카드 내 `flex items-center justify-between gap-3` 레이아웃에서 버튼들이 오른쪽 끝에서 이탈되거나 예상 위치와 다르게 배치됨.

### ③ 이메일/비밀번호 복사 버튼 스타일 동일로 구별 어려움
- 비밀번호 복사 버튼과 이메일 복사 버튼이 완전히 동일한 스타일(`!rounded-full !bg-[var(--color-accent-bg)] !px-3 !py-2 !text-[11px] !uppercase !tracking-chip !text-[var(--color-accent)] hover:!bg-[var(--color-accent-bg)]/80`)를 공유함.
- 버튼 간 시각적 차이가 없어 사용자가 어떤 버튼이 비밀번호 복사, 어떤 버튼이 이메일 복사인지 한눈에 구별하기 어려움.

### ④ 글자로 된 버튼을 아이콘으로 변경 필요
- 화면 전반에 걸쳐 글자(`label`)만으로 구성된 버튼이 다수 존재함. 시각적 인지 부담이 크고, 모바일/터치 환경에서 아이콘 버튼이 더 적합함.
- 주요 텍스트 버튼 예시:
  - `src/pages/Accounts/index.tsx:208` — `label="다시 시도"` (자동백업 실패)
  - `src/pages/Accounts/index.tsx:361` — `label="계정 추가"` (빈 계정 목록)
  - `src/pages/Templates/index.tsx:41` — `label="+ 템플릿 생성"`
  - `src/pages/Templates/index.tsx:49` — `label="첫 템플릿 만들기"`
  - `src/pages/Home.tsx:166` — `label="파일 생성"`
  - `src/pages/Home.tsx:175` — `label="파일 선택"`
  - `src/pages/CreateVault/steps/PinStep.tsx:86` — `label="비밀번호 없이 만들기"`
  - `src/pages/Settings/components/DataSection.tsx:278` — `label="불러오기"`
  - `src/pages/Settings/components/DataSection.tsx:325` — `label="다시 설정"`
  - `src/pages/Settings/components/DataSection.tsx:385` — `label="폴더 선택"`
  - `src/pages/Settings/components/PinConfirmDialog.tsx:81` — `label="생체인증으로 확인"`
  - `src/pages/Templates/TemplateEdit/index.tsx:236` — `label="+ 필드 추가"`

### ⑤ 계정 카드 내 즐겨찾기(Star) 표시가 튀는 문제
- 계정 카드(article) 내 제목(`${account.title}`)과 같은 줄에 즐겨찾기 Star 아이콘이 배치됨(`flex items-center gap-1`).
- Star가 제목 텍스트 바로 옆에 붙어 있어 시각적으로 튀며, 카드 전체 균형이 깨지는 인상을 줌.
- 위치 조절이 필요함.

### ⑥ 계정 추가/수정 화면의 자동완성 사용여부 체크박스 및 템플릿 기본값 설정 필요
- 계정 추가/수정 화면(`/accounts/new`, `/accounts/:id/edit`)에서 "자동완성 사용" 체크박스를 계정 제목(Input) 바로 아래에 배치해야 함.
- 체크박스가 체크되어 있을 경우에만 계정 필드(AccountFieldsSection, 웹사이트 URL/패키지명 등) 폼을 표시하고, 체크 해제 시에는 폼을 숨김(비활성화)해야 함.
- 템플릿 생성/수정 화면에서도 "자동완성 사용" 기본값을 설정할 수 있어야 하며, 템플릿에서 계정을 생성할 때 해당 기본값이 계정의 체크박스 초기 상태로 적용되어야 함.
- 현재 `Account` 인터페이스(`src/models/account.ts`)에 자동완성 사용여부 필드가 없으며, `Template` 인터페이스(`src/models/template.ts`)에도 해당 기본값 필드가 없음.

### ⑦ 계정 추가/수정 화면의 태그 입력 편의성 개선 필요
- 현재 태그 입력은 단일 텍스트 Input(`AccountTitleSection.tsx:109–117`)에 쉼표로 구분하여 입력하는 형태임(`AccountEdit/index.tsx:93, 109, 132–138`).
- 태그를 추가/삭제/편집하는 UX가 불편함. 태그 칩(chip) 형태의 선택/제거 UI, 기존 태그 자동완성/추천, 쉼표·엔터 구분 자동 파싱 등 편의성 개선이 필요함.
- 계정 리스트의 태그 필터(`Accounts/index.tsx:52–74`, `237–256`)과 일관된 태그 관리 방식 적용 고려.

### ⑧ 계정 상세 화면에서 이메일 복사 버튼 추가 필요
- 계정 상세 화면(`AccountDetail.tsx`)에서 비밀번호 필드는 `PasswordField`로 렌더링되지만, 이메일 등 기타 필드는 단순 텍스트로만 표시되어 복사 버튼이 없음.
- 이메일 필드에도 비밀번호와 유사한 복사 버튼을 추가하여 사용자 편의성 개선이 필요함.
- `renderFieldValue` 함수(`AccountDetail.tsx:32–55`)에서 이메일 타입 필드를 별도로 처리하여 복사 버튼을 노출하도록 변경 필요.

### ⑨ 설정 페이지 마진/간격(여백) 조정 필요
- 설정 페이지(`Settings/index.tsx`)가 `maxWidth="lg"`와 `space-y-4`를 사용하여 섹션 간 간격이 좁게 느껴짐.
- 전체적인 여백(마진/패딩)이 답답하게 느껴진다는 사용자 피드백. 섹션 간 간격, 콘텐츠 최대 너비, 내부 패딩 등을 조정하여 시인성과 쾌적함 개선이 필요함.

### ⑩ 계정 리스트 화면에서 계정이 없거나 적을 때의 화면 구성 개선 필요
- 계정 리스트(`Accounts/index.tsx`)에서 계정이 없거나 검색 결과가 없을 때 중앙 정렬의 빈 카드(`rounded-2xl border ... p-12 text-center`)만 표시되어 중간 부분이 빈 공간으로 보여 답답한 느낌.
- 계정이 없을 때의 안내 메시지와 "계정 추가" 버튼이 중앙에만 치우쳐 있어 전체 레이아웃의 균형이 깨짐.
- 계정이 적을 때도 카드 간 간격이 넓어 빈 공간이 두드러짐.

### ⑪ FAB(추가 버튼)과 맨 위로 이동 버튼의 노출 조건 검토 필요
- 계정 리스트(`Accounts/index.tsx:368–385`) 하단 우측에 FAB(계정 추가 버튼)과 "맨 위로 이동" 버튼이 `fixed right-5 bottom-28`으로 항상 고정 노출됨.
- 계정이 없는 빈 화면에서 빈 카드의 "계정 추가" 버튼과 FAB이 중복으로 노출될 수 있음.
- 맨 위로 이동 버튼은 스크롤 시점에 관계없이 항상 표시되므로, 스크롤 다운 시에만 조건부 노출하는 것이 더 적절할 수 있음.
- 검색 중이거나 계정이 적을 때도 FAB이 상시 노출되어 화면 가려짐이 발생할 수 있음.

### ⑫ 계정 서비스별 고유 아이콘 표시 필요
- 계정 리스트(`Accounts/index.tsx:278–281`)의 각 계정 카드에서 계정 아이콘(아바타) 영역이 `account.title.charAt(0).toUpperCase()`(제목 첫 글자)만 표시하는 텍스트 기반 아바타임.
- 서비스별 고유 아이콘(예: 구글, 네이버, 카카오, 깃허브 등 로고)이 없어, 계정 목록에서 서비스를 한눈에 식별하기 어려움.
- 서비스별 아이콘 매핑 또는 커스텀 아이콘 설정 기능 추가가 필요함.

### ⑬ 세컨드 색상(소프트 블루 #5D9BD5) 적용 필요
- 현재 앱 전체에 단일 액센트 색상(`--color-accent`)만 사용되고 있어, 시각적 계층과 강조점이 부족함.
- 세컨드 색상(소프트 블루 #5D9BD5)을 보조 강조 색상으로 도입하여, 2차 액션, 호버 상태, 아이콘, 배지 등에서 주 색상과 차별화된 시각적 표현이 필요함.
- `src/index.css`의 CSS 커스텀 프로퍼티에 세컨드 색상 변수(`--color-accent-second` 등)를 정의하고, 컴포넌트에서 활용하도록 확장 필요.

## 코드 근거
```tsx
// src/components/PageHeader.tsx:11
<header className="flex items-center justify-between gap-3">
  {leftActions}
  <h1 className="text-3xl font-semibold text-[var(--color-text-h)]">{title}</h1>
  {actions}
</header>
```

```tsx
// src/pages/Accounts/index.tsx:152–188
<Button ... className="!h-11 !w-11 !rounded-2xl !p-0 !text-lg" label={<Search ... />} />  // 검색
<Button ... className="!h-11 !w-11 !rounded-2xl !p-0 !text-lg" label={<ArrowUpDown ... />} /> // 정렬
```

```tsx
// src/pages/Accounts/index.tsx:276 (article 컨테이너)
className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border ..."

// src/pages/Accounts/index.tsx:278–281 (계정 카드 아바타 - 제목 첫 글자만 표시)
<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-accent-bg)] text-[var(--color-accent)] font-semibold">
  {account.title.charAt(0).toUpperCase()}
</div>

// src/pages/Accounts/index.tsx:304–321 (비밀번호 복사 버튼)
<Button ... variant="secondary" ... className="!rounded-full !bg-[var(--color-accent-bg)] !px-3 !py-2 !text-[11px] !uppercase !tracking-chip !text-[var(--color-accent)] hover:!bg-[var(--color-accent-bg)]/80" aria-label="비밀번호 복사" />

// src/pages/Accounts/index.tsx:322–337 (이메일 복사 버튼)
<Button ... variant="secondary" ... className="!rounded-full !bg-[var(--color-accent-bg)] !px-3 !py-2 !text-[11px] !uppercase !tracking-chip !text-[var(--color-accent)] hover:!bg-[var(--color-accent-bg)]/80" aria-label="이메일 복사" />
```

```tsx
// src/pages/Accounts/index.tsx:342–366 (계정 리스트 빈 결과 화면)
) : (
  <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-12 text-center">
    {searchQuery.trim() ? (
      <>
        <p className="text-[var(--color-text-muted)] mb-4">
          검색 결과가 없습니다.
        </p>
        <p className="text-xs text-[var(--color-text-muted)]">
          다른 키워드로 검색해보세요.
        </p>
      </>
    ) : (
      <>
        <p className="text-[var(--color-text-muted)] mb-4">
          계정이 없습니다.
        </p>
        <Button
          type="button"
          variant="primary"
          onClick={() => setShowTemplatePicker(true)}
          label="계정 추가"
        />
      </>
    )}
  </div>
)
```

```tsx
// src/pages/Accounts/index.tsx:368–385 (FAB 및 맨 위로 이동 버튼)
<div className="fixed right-5 bottom-28 z-20 flex flex-col gap-3">
  <Button
    type="button"
    variant="primary"
    onClick={() => setShowTemplatePicker(true)}
    className="!h-14 !w-14 !rounded-full !bg-[var(--color-accent)] !text-white !shadow-md hover:!bg-[var(--color-accent)]/80"
    label={<Plus className="h-6 w-6" />}
    aria-label="Add account"
  />
  <Button
    type="button"
    variant="ghost"
    onClick={scrollToTop}
    className="!h-14 !w-14 !rounded-full !bg-[var(--color-bg)] !text-xl !shadow-md hover:!bg-[var(--color-code-bg)]"
    label={<ArrowUp className="h-6 w-6" />}
    aria-label="Scroll to top"
  />
</div>
```

```tsx
// src/pages/Accounts/AccountEdit/index.tsx:251–284 (계정 추가/수정 폼)
<article className="mt-6 rounded-3xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-sm">
  <AccountTitleSection ... />   // ← 제목 Input 바로 아래에 "자동완성 사용" 체크박스 배치 필요
  <WebsiteSelector ... />
  <AccountFieldsSection ... />   // ← 체크 시에만 표시, 해제 시 숨김/비활성화
</article>

// src/pages/Accounts/AccountEdit/components/AccountTitleSection.tsx:109–117 (태그 Input)
<Input
  label="태그"
  id="account-tag"
  value={tagInput}
  onChange={(e) => onTagInputChange(e.target.value)}
  placeholder="예: work, finance"
  className="mt-2"
  data-field-value="true"
/>

// src/pages/Accounts/AccountEdit/index.tsx:93, 109, 132–138 (태그 상태 관리)
const [tags, setTags] = useState<string[]>(effectiveAccount.tags);
const tagInput = useMemo(() => tags.join(", "), [tags]);
const handleTagInput = useCallback((value: string) => {
  const parsed = value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  setTags(parsed);
}, []);
```

```tsx
// src/pages/Accounts/AccountDetail.tsx:32–55 (renderFieldValue)
const renderFieldValue = (field: AccountField) => {
  if (field.type === "password") {
    return (
      <PasswordField
        mode="view"
        value={field.value}
      />
    );
  }

  if (field.type === "textarea") {
    return (
      <p className="whitespace-pre-wrap text-sm font-semibold text-[var(--color-text-h)]">
        {field.value}
      </p>
    );
  }

  return (
    <span className="text-sm font-semibold text-[var(--color-text-h)]">
      {field.value}
    </span>
  );
};

// src/pages/Accounts/AccountDetail.tsx:141–147 (필드 렌더링)
<div className="mt-6 space-y-3">
  {sortedFields.map((field) => (
    <FieldCard key={field.id} label={field.label}>
      {renderFieldValue(field)}
    </FieldCard>
  ))}
</div>
```

```tsx
// src/pages/Settings/index.tsx:28–53 (설정 페이지 레이아웃)
<PageShell maxWidth="lg" withBottomTabs>
  <PageHeader title="Settings" />
  <section className="space-y-4">
    <SecuritySection />
    <UISection />
    <DataSection />
    <AutofillSection />
    <div className="flex flex-col gap-3">
      <SettingsRow label="파일변경">
        <Button variant="primary" onClick={handleFileChange} label="이동" />
      </SettingsRow>
      <SettingsRow label="앱 정보">
        <Button variant="ghost" onClick={() => setShowAppInfoDialog(true)} label="보기" />
      </SettingsRow>
    </div>
    ...
  </section>
  <BottomTabs />
</PageShell>
```

```tsx
// src/models/account.ts:15–29 (Account 인터페이스)
export interface Account {
  id: number;
  templateId: string;
  title: string;
  description?: string;
  tags: string[];
  favorite: boolean;
  fields: AccountField[];
  createdAt: number;
  updatedAt: number;
  websiteUrl?: string;
  domain?: string;
  packageName?: string;
  packageNames?: string[];
  // 자동완성 사용여부 필드 없음 (추가 필요: useAutofill?: boolean)
}

// src/models/template.ts:3–12 (Template 인터페이스)
export interface Template {
  id: string;
  name: string;
  description?: string;
  icon: string;
  sortOrder: number;
  fields: TemplateField[];
  createdAt: number;
  updatedAt: number;
  // 자동완성 사용여부 기본값 필드 없음 (추가 필요: autofillEnabled?: boolean)
}

// src/index.css:24 (CSS 커스텀 프로퍼티)
--tracking-chip: 0.08em;     /* 미니 라벨 (AccountList tag, AccountDetail tag, PasswordFieldView 복사) */
// 세컨드 색상 변수(--color-accent-second 등) 없음 - 추가 필요
```

## 원인 가설 (미검증)
1. `justify-between`이 적용된 flex 컨테이너 내 `actions`가 오른쪽 끝에 배치되지 않는 렌더링 문제.
2. 버튼에 적용된 `!h-11 !w-11` 등 `!important` 계열 테일윈드 클래스가 컨테이너 정렬과 충돌할 가능성.
3. `actions` 프래그먼트 내 두 버튼이 한 묶음으로 오른쪽 끝에 오도록 의도됐으나, 개별 버튼의 정렬이 어긋남.
4. (②) 계정 카드(article) 내 `justify-between`가 적용된 복사 버튼 영역이 오른쪽 끝으로 정렬되지 않는 동일 계열의 레이아웃 문제.
5. (③) 두 버튼이 동일한 `variant="secondary"`와 동일한 `className`을 공유하여 시각적 차별화 요소가 없음.
6. (⑤) 즐겨찾기 Star가 계정 제목과 같은 `flex items-center gap-1` 컨테이너 내에 위치해 제목 텍스트와 너무 가까워 시각적으로 튀는 문제.
7. (⑥) `Account` 모델과 `Template` 모델에 자동완성 사용여부 필드가 없어, 체크박스 상태를 영속화하거나 템플릿 기본값으로 계승할 수 없음.
8. (⑦) 태그 입력이 단일 텍스트 Input에 쉼표 구분 텍스트 형태로만 구현되어 있어, 태그 추가/삭제/편집 UX가 불편함. 칩(chip) UI, 자동완성, 엔터/쉼표 자동 파싱 등 부재.
9. (⑧) 계정 상세 화면(`AccountDetail.tsx`)에서 이메일 필드에 복사 버튼이 없어, 비밀번호 필드(`PasswordField`)와 불균형한 UX를 제공함. `renderFieldValue`가 이메일 타입을 별도로 처리하지 않음.
10. (⑨) 설정 페이지가 `maxWidth="lg"`와 `space-y-4`로 섹션 간 간격이 좁게 설정되어 있어 전체적인 여백이 답답하게 느껴질 수 있음.
11. (⑩) 계정 리스트의 빈 결과 화면이 `p-12 text-center` 중앙 정렬 카드만 표시되어 중간 빈 공간이 두드러지고 레이아웃 균형이 깨짐.
12. (⑪) FAB(계정 추가)과 맨 위로 이동 버튼이 `fixed right-5 bottom-28`으로 상시 고정 노출되어, 빈 화면에서 중복 노출 및 스크롤 시 불필요한 가려짐 발생 가능성.
13. (⑫) 계정 카드 아바타가 `account.title.charAt(0).toUpperCase()`(제목 첫 글자)만 표시하는 텍스트 기반이어서, 서비스별 고유 아이콘(로고) 부재로 서비스 식별이 어려움.
14. (⑬) 세컨드 색상(소프트 블루 #5D9BD5)이 정의되지 않아, 단일 액센트 색상만 사용되어 시각적 계층과 강조점이 부족함.

## 수정 여부
수정하지 않음 (사무처: "수정하지 말고 UI 리뷰 문서로 남겨" 요청).

## 권장 후속 조치
- 브라우저 DevTools로 `PageHeader` 헤더 및 `actions` 버튼의 computed layout(`flex-direction`, `justify-content`, `margin-left: auto` 등) 확인.
- 필요시 `actions`에 `ml-auto` 또는 wrapper에 `flex justify-end` 추가 고려.
- 검색/정렬 버튼 각각의 오른쪽 끝 정렬 여부 개별 확인.
- (②) 계정 카드(article) 내 복사 버튼 컨테이너의 `justify-between` 동작 확인. 필요시 wrapper div에 `ml-auto` 또는 `flex justify-end` 추가.
- (③) 비밀번호 복사 버튼과 이메일 복사 버튼을 시각적으로 차별화: 아이콘(예: `Lock`/`AtSign` 등), 텍스트 라벨, badge, 또는 버튼 배경/텍스트 색상 분리 고려. `aria-label`은 이미 별개로 설정돼 있으므로 시각적 표현만 보완하면 됨.
- (④) 글자로 된 버튼(`label` 텍스트)을 최대한 아이콘(`lucide-react` 아이콘 등)로 교체. `Button` 컴포넌트의 `label` prop에 텍스트 대신 아이콘 컴포넌트를 전달하도록 변경. 접근성을 위해 `aria-label`은 유지.
- (⑤) 즐겨찾기 Star의 위치를 조절: 제목 텍스트와 분리하여 카드 우측 끝 또는 별도 컨테이너로 이동하고, `gap` 조정으로 시각적 부담 완화 고려.
- (⑥) `Account` 인터페이스에 `useAutofill?: boolean` 필드 추가, `Template` 인터페이스에 `autofillEnabled?: boolean` 필드 추가. `AccountEdit`의 `AccountTitleSection` 제목 Input 바로 아래에 체크박스 배치, 체크 상태에 따라 `AccountFieldsSection`/`WebsiteSelector` 표시·숨김 토글. 템플릿 생성/수정 화면에서도 기본값 설정 UI 추가, 템플릿에서 계정 생성 시 기본값을 계정의 초기 상태로 적용.
- (⑦) 태그 입력을 칩(chip) 형태의 선택/제거 UI로 개선. 기존 태그 자동완성/추천, 쉼표·엔터 구분 자동 파싱 추가. 계정 리스트 태그 필터(`Accounts/index.tsx:52–74`, `237–256`)와 일관된 태그 관리 방식 적용 고려.
- (⑧) `AccountDetail.tsx`의 `renderFieldValue`에서 이메일 타입 필드를 별도로 처리하여 복사 버튼(아이콘 버튼, `aria-label="이메일 복사"` 등)을 추가. 비밀번호 복사 버튼과 시각적 스타일 통일. `useClipboard` 훅 활용하여 클립보드 복사 및 토스트 알림 연동 고려.
- (⑨) 설정 페이지의 `maxWidth`와 섹션 간 간격(`space-y-4` → 더 넓은 간격), 내부 패딩 등을 조정하여 여백 개선. `maxWidth="xl"` 상향 또는 섹션별 `py`/`px` 패딩 추가 고려.
- (⑩) 계정 리스트 빈 결과 화면의 레이아웃 개선: 중앙 정렬 카드 대신 상단에 안내 메시지 + "계정 추가" 버튼을 배치하고, 하단 공간은 여유 두거나 계정 추가 유도 문구/가이드 추가. 카드 간 간격 조정으로 계정이 적을 때의 빈 공간 완화.
- (⑪) FAB(계정 추가)과 맨 위로 이동 버튼의 노출 조건 검토: 계정 유무, 스크롤 위치에 따라 조건부 노출. 빈 화면에서는 FAB을 숨기거나 빈 카드의 "계정 추가" 버튼과 중복되지 않도록 조정. 맨 위로 이동 버튼은 스크롤 다운 시에만 표시되도록 IntersectionObserver 또는 scroll 이벤트로 조건부 렌더링 고려.
- (⑫) 계정 서비스별 고유 아이콘 표시: 계정 모델에 `icon` 또는 `serviceType` 필드 추가, 또는 웹사이트 URL/도메인 기반으로 아이콘 자동 매핑. 계정 카드 아바타 영역에 텍스트 대신 서비스 아이콘(로고) 또는 커스텀 아이콘 표시. 계정 추가/수정 화면에서 아이콘 선택/설정 UI 제공 고려.
- (⑬) 세컨드 색상(소프트 블루 #5D9BD5) 적용: `src/index.css` CSS 커스텀 프로퍼티에 `--color-accent-second` 등 변수 정의(#5D9BD5). 2차 액션 버튼, 호버 상태, 아이콘, 배지 등에서 주 색상(`--color-accent`)과 차별화된 시각적 표현으로 활용.
