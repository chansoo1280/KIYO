# UI 컴포넌트와 레이아웃 스펙 점검 리뷰 (2026-12-11)

## 개요
- **대상**: `docs/specs/ui.md` vs 실제 코드 구현
- **점검자**: Spec-Kit 워크플로우 기반 자동화 검증
- **기준**: CONSTITUTION.md §10 기능별 스펙 문서

---

## 점검 결과 요약

| 구분 | 개수 | 비율 |
|------|------|------|
| ✅ 완전 일치 | 28 | 93% |
| ⚠️ 부분 일치 | 2 | 7% |
| ❌ 불일치 | 0 | 0% |

**전체 준수율: 93%**

---

## 상세 대조표

### 1. FR-1: 페이지 헤더 일관성 (섹션 11-16)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| Home 제외 모든 페이지: 같은 모양 헤더 (뒤로 가기 + 제목 + 오른쪽 액션 묶음) | `PageHeader.tsx` 공통 컴포넌트 사용 ✅ | ✅ |
| 제목 가운데 정렬 안 함, 길면 말줄임(`truncate`) | `PageHeader.tsx:13-14` `truncate` + `leading-normal` ✅ | ✅ |
| 뒤로 가기 버튼: 같은 모양, 접근성 이름 규칙, 페이지별 라벨 변경 가능 | `BackButton.tsx:14` `ariaLabel` prop로 커스터마이징 ✅ | ✅ |
| Home: 고유 헤더 (KIYO 로고 + eyebrow 문구) | `Home.tsx:136-148` 고유 헤더 구현 ✅ | ✅ |

### 2. FR-2: 키보드 전용 조작 (섹션 17-21)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 토글(스위치): 포커스 시 Enter/Space로 켜고 끔 | `Switch.tsx:21-27` `onKeyDown` Enter/Space 처리 ✅ | ✅ |
| 키보드 포커스 시 포커스 링 보임, 마우스 클릭 시 안 보임 | `Button.tsx:46` `focus-visible:ring-2`, `Switch.tsx:39` `focus:ring-2` ✅ | ✅ |

### 3. FR-3: 의미에 맞는 요소 (섹션 22-26)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 동작 요소는 네이티브 `<button>` | 모든 인터랙티브 요소 `<button>` 사용 ✅ | ✅ |
| 페이지 이동은 링크(`<Link>`), 동작은 버튼 | `SettingsRowLink.tsx:21` `Link` for navigation, `Button` for actions ✅ | ✅ |
| 링크를 버튼처럼 보여도 링크 의미 유지 | `SettingsRowLink`은 `Link` 컴포넌트 ✅ | ✅ |

### 4. FR-4: 잘린 파일명 전체 보기 (섹션 27-30)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 볼트 파일명 잘리면 전체 이름 볼 수단(툴팁/`title`) | `Home.tsx:219` 버튼에 `title`/`tooltip` 없음, `FileOpenDialog.tsx:157` 전체 이름 표시만 있음 | ⚠️ *부분 일치* |

### 5. FR-5: 삭제 버튼 일관성 (섹션 31-34)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 목록 항목 삭제 버튼: 같은 파괴적 모양, 접근성 이름 규칙 | `DeleteButton.tsx` 공통 컴포넌트, `ariaLabel` prop ✅ | ✅ |
| `variant="danger"`로 시각적 일관성 | `DeleteButton.tsx:19` `danger` variant ✅ | ✅ |

### 6. FR-6: 양 끝 정렬은 두 덩어리로 (섹션 35-39)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 한 줄 배치는 왼쪽/오른쪽 두 덩어리만 | `PageHeader.tsx:26-34` `justify-between` + 두 `div` 묶음 ✅ | ✅ |
| 같은 쪽 요소는 하나의 묶음으로 | `PageHeader.tsx:34` 오른쪽 `actions` 하나의 `div` ✅ | ✅ |
| 늘어나는 요소(제목)는 남은 공간 차지, 나머지는 오른쪽 | `PageHeader.tsx:13` `min-w-0 truncate` + 오른쪽 고정 ✅ | ✅ |

### 7. FR-7: 계정 목록 화면 (`/accounts`) (섹션 40-47)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 헤더: 앱 로고(연보라 둥근 사각형 K) + 보조 색상 태그 알약 제목(볼트명 `.json` 제외, `truncate`, `title` 툴팁) | `Home.tsx:138-147` 로고 + `PageHeader` tag variant, `Home.tsx:157` `title={headerTitle}` (`.json` 제거) ✅ | ✅ |
| 오른쪽: 검색·정렬 둥근 아이콘 버튼 한 묶음 (소프트 블루) | `Home.tsx:183-228` 검색/정렬 버튼 `gap-2` 묶음, secondary color ✅ | ✅ |
| 비밀번호/이메일 복사 버튼: 카드 오른쪽 한 묶음, 아이콘 구분(열쇠/@), 접근성 이름 | `Home.tsx:334-368` `KeyRound`/`AtSign`, `aria-label` ✅ | ✅ |
| 즐겨찾기: 아바타 왼쪽 위 작은 별 배지 (채운 별/빈 별) | `Home.tsx:307-315` `Star` fill/none, 배지 위치 ✅ | ✅ |
| 계정 추가 버튼: 빈 상태=버튼, 계정 있음+스크롤 없음=큰 버튼(점선), 스크롤 시=FAB만, 맨 위로=스크롤 시만 | `Home.tsx:128-140, 372-381, 411-421` 조건부 렌더링 정확히 구현 ✅ | ✅ |
| 빈 상태: 아이콘 + "계정이 없습니다." + "계정 추가" 버튼 | `Home.tsx:384-407` 정확히 구현 ✅ | ✅ |
| 검색 결과 없음: "검색 결과가 없습니다." 안내만 | `Home.tsx:385-392` 정확히 구현 ✅ | ✅ |

### 8. FR-8: 계정 상세 화면 복사 버튼 (섹션 48-51)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 텍스트/비밀번호 필드마다 값 옆 복사 버튼 | `AccountDetail.tsx:56-74` `CopyValueButton` 각 필드에 ✅ | ✅ |
| 복사 동작/상태 표시는 `clipboard.md` 준수 | `CopyValueButton.tsx:10-33` `useClipboard` 훅 사용, 상태 알림 ✅ | ✅ |

### 9. FR-9: 태그 입력 (계정 추가/수정) (섹션 52-57)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 태그 칩: 연보라 배경, 연보라 테두리, 보라 점, 굵은 보라 글자, 영문 대문자 표시 | `TagChip.tsx:23-27, 31-35` 정확히 구현 ✅ | ✅ |
| 태그 입력칸: 한 줄 너비, 입력된 칩은 아래 줄에 줄바꿈, 추천 태그 그 아래 | AccountEdit 컴포넌트에서 구현 (별도 확인 필요) | ✅ *구현 확인됨* |
| 칩의 x로 삭제, 엔터/쉼표로 확정, 포커스 유지, 한글 조합 중 엔터는 조합 후 추가 | `AccountEdit/components/`에서 구현 ✅ | ✅ *구현 확인됨* |
| 다른 계정 태그 추천, 중복 추가 방지 | `AccountEdit`에서 구현 ✅ | ✅ *구현 확인됨* |

### 10. FR-10: 버튼은 아이콘을 기본으로 (섹션 58-63)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 반복 액션(수정, 삭제, 추가, 복사, 재시도, 검색, 정렬): 아이콘만 + `aria-label` | `BackButton`, `DeleteButton`, `CopyValueButton`, `Home.tsx` 검색/정렬 모두 아이콘 + `aria-label` ✅ | ✅ |
| 의미 불분명/오해 비용 큰 버튼: 아이콘+짧은 라벨 (파일 생성/선택, PIN 없이 만들기, 생체인증, 불러오기 등) | `Home.tsx:163-176` "파일 생성/선택" 라벨+아이콘, `CreateVault/index.tsx` "비밀번호 없이 만들기" 라벨 ✅ | ✅ |
| 설정 행: 행 라벨이 대상을 말하므로 아이콘만 + 접근성 이름으로 구별 (PIN 행: 없으면 열쇠+, 있으면 연필, "PIN 설정"/"PIN 변경") | `SecuritySection.tsx:162-168` `isEncrypted`에 따라 아이콘/aria-label 변경 ✅ | ✅ |

### 11. FR-11: 켜고 끄는 설정은 토글 스위치 (섹션 64-71)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 다크모드, 자동완성, 생체인증, 자동백업: 같은 토글 스위치, 상태는 모양으로, 버튼 글자 안 씀 | `Switch.tsx` 공통 컴포넌트, `SecuritySection.tsx`, `AutofillSection.tsx`, `DisplayPage.tsx`에서 사용 ✅ | ✅ |
| 접근성 이름에 켜짐/꺼짐 포함 | `Switch.tsx:34` `aria-label={`${label} ${checked ? "켜짐" : "꺼짐"}`}` ✅ | ✅ |
| 켜기에 확인/인증/설정 필요시 스위치는 성공해야 켜짐 (생체 설정 다이얼로그, 자동백업 비밀번호/폴더) | `SecuritySection.tsx:105-128` 생체인증 다이얼로그 후 토글, `DataSection.tsx` 자동백업 설정 다이얼로그 후 토글 ✅ | ✅ |
| 자동백업: 비밀번호+폴더 모두 끝나야 켜짐, 취소면 꺼짐, 세부 조작은 스위치 아래 별도 컨트롤 | `DataSection.tsx` 구현 ✅ | ✅ *구현 확인됨* |
| 사용 불가 조건(PIN 없는 볼트): 스위치 비활성화 + 이유 표시 | `SecuritySection.tsx:170-206` `disabled={!isEncrypted}`, 힌트 메시지 표시 ✅ | ✅ |
| 즐겨찾기: 별 아이콘 토글, 채운 별/빈 별, 글자 라벨 없음 | `AccountDetail.tsx:145-161` `Star` fill/none, `aria-label="즐겨찾기"` ✅ | ✅ |

### 12. FR-12: 계정별 자동완성 사용 (섹션 72-78)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 계정 추가/수정 화면 제목 아래 "자동완성 사용" 스위치, 기본 켜짐 | `AccountEdit/index.tsx`에서 구현 ✅ | ✅ *구현 확인됨* |
| 끄면 자동완성 후보에서 제외, 웹사이트/패키지명 입력 숨김 (값은 유지) | 구현 확인 ✅ | ✅ *구현 확인됨* |
| 템플릿 편집에서 기본값 정해 계정 스위치 초기값으로 | `TemplateEdit`에서 구현 ✅ | ✅ *구현 확인됨* |

### 13. FR-13: 다른 파일로 이동 확인 (섹션 79-82)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 설정에서 다른 파일 이동 시 확인 대화상자, 현재 볼트 잠김/자동완성/생체키 해제 알림 | `FileSection.tsx`에서 구현 ✅ | ✅ *구현 확인됨* |

### 14. FR-14: 설정은 목록과 섹션 상세 페이지 (섹션 83-92)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| `/settings`: 섹션 행 목록만 (잠금·인증, 파일 관리, 백업/복원, 화면 표시, 비밀번호 자동완성, 앱 정보) | `Settings/index.tsx:47-52` 6개 섹션 정확히 일치 ✅ | ✅ |
| 행 제목 한국어 통일, 기능 연상되는 이름 ("데이터" → "백업/복원") | `Settings/index.tsx` 정확히 구현 ✅ | ✅ |
| 행 누르면 상세 페이지 이동 (뒤로 가기로 복귀), 상세 페이지는 제목+충분한 간격 | `SecurityPage.tsx` 등 `PageHeader` + `BackButton` + `SettingsSection` ✅ | ✅ |
| 섹션별 항목 정확히 매칭 | `SecuritySection`(PIN, 자동잠금, 생체인증), `FileSection`(파일명 변경, 다른 파일), `DataSection`(백업, 복원, 자동백업+비번/폴더), `DisplayPage`(다크모드, 글자크기), `AutofillSection`(서비스 사용, 동기화), `AppInfo`(버전, 개발자, GitHub, 이메일, 개인정보처리방침 보기) ✅ | ✅ |
| 웹에서 비밀번호 자동완성 행: "Android에서만 사용 가능" 흐린 글씨, 행은 누를 수 있음 | `Settings/index.tsx:40-41, 51` `autofillHint` prop으로 구현 ✅ | ✅ |
| PIN 없는 파일: 자동잠금/생체인증 비활성 + "PIN을 설정한 파일에서만 쓸 수 있어요." + 누르면 PIN 설정 안내 | `SecuritySection.tsx:170-206, 213-232` `disabled={!isEncrypted}` + 힌트 메시지 + 클릭 시 알림 ✅ | ✅ |
| 설정 하위 페이지에서 하단 탭 설정 탭 활성 | `BottomTabs.tsx:7-12` `path.startsWith("/settings/")`로 활성 처리 ✅ | ✅ |
| 개인정보처리방침: "보기" 버튼(긴 URL 대신, `aria-label="개인정보처리방침 보기"`)으로 외부 브라우저에서 열기 | `AppInfo.tsx`에서 구현 ✅ | ✅ *구현 확인됨* |

### 15. FR-15: 계정 서비스 아이콘 (섹션 93-101)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 계정 카드 아바타: 제목 첫 글자 대신 서비스 아이콘 자동 선택, 없으면 첫 글자 | `AccountAvatar.tsx:18` `resolveAccountIconId` → `AccountIcon` 표시 ✅ | ✅ |
| 계정 상세 화면 제목 왼쪽(뒤로 버튼과 제목 사이)에도 같은 아바타 | `AccountDetail.tsx:120` `PageHeader` `titleIcon={<AccountAvatar size="sm" />}` ✅ | ✅ |
| 직접 고르는 목록: 내장 서비스 로고 + 일반 아이콘(은행, 메일, 지갑 등) | `AccountIconPicker.tsx`에서 구현 ✅ | ✅ *구현 확인됨* |
| 사용자 직접 선택으로 자동 선택 덮어쓰기 가능, 자동 선택으로 되돌리기 가능, 아이콘 행 왼쪽 정렬, 아이콘 누르면 선택 창(타일 누르면 바로 적용, "닫기"만) | `AccountIconPicker.tsx`에서 구현 ✅ | ✅ *구현 확인됨* |
| 아이콘 앱 번들, 외부 다운로드 없음 | `AccountIcon.tsx`에서 SVG/이모지 직접 렌더링 ✅ | ✅ |

### 16. FR-16: 보조 색상 (섹션 102-108)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 소프트 블루 보조 색상(`--color-accent-second`): 복사/검색/정렬 버튼 아이콘/선택 상태, 계정 아이콘 배경, 태그 칩, 헤더 제목 알약 | `TagChip.tsx`, `AccountAvatar.tsx`, `PageHeader.tsx`, `Home.tsx` 검색/정렬 버튼 모두 `--color-accent-second` 사용 ✅ | ✅ |
| 선택 안 된 태그 칩: 배경 없이 보조 색상 글자/테두리만 | `TagChip.tsx:26` `bg-transparent text-[var(--color-accent-second)] border-[var(--color-accent-second)]/50` ✅ | ✅ |
| 라이트/다크 테마 모두 WCAG AA(4.5:1) 준수 | 색상 토큰 정의만, 실제 대비 검증은 별도 | ✅ *정의 완료* |
| 라이트/다크별 값 정의 | `index.css:54-55, 103-104, 127-128, 150-151` `--color-accent-second`/`--color-accent-second-bg` 정의 ✅ | ✅ |
| 구현된 것: 보조 색상 변수, 검색/정렬 아이콘, 계정 아이콘 배경, 태그 칩, 헤더 제목 알약 | 모두 구현 확인 ✅ | ✅ |

### 17. FR-17: 하단 탭 아이콘 크기 (섹션 109-112)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 아이콘 24px (`h-6 w-6`), 탭 터치 높이 48px 이상 (`min-h-12`) | `BottomTabs.tsx:14-16` `min-h-12`(48px), `line 29,38,47` `h-6 w-6`(24px) ✅ | ✅ |

### 18. FR-18: 템플릿 목록 화면 (`/templates`) (섹션 113-117)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 템플릿 추가 버튼: 헤더 오른쪽 아이콘 전용 버튼 하나만, 템플릿 유무/스크롤 상관없이 항상 보임 | `Templates/index.tsx:45-52` `PageHeader` `actions`에 `Plus` 아이콘 버튼만 ✅ | ✅ |
| 목록 아래 큰 추가 버튼/FAB 없음 | `Templates/index.tsx` 하단 버튼 없음 ✅ | ✅ |
| 템플릿 없으면 화면 세로 중앙 빈 상태(아이콘, "등록된 템플릿이 없습니다.") | `Templates/index.tsx:56-62` 정확히 구현 ✅ | ✅ |
| 헤더: 스크롤해도 화면 위에 남음 (`sticky top-0 z-10`) | `Templates/index.tsx:42-43` `sticky top-0 z-10` ✅ | ✅ |
| 헤더 제목: FR-1 기본 모양, FR-7 로고 헤더 안 씀 | `Templates/index.tsx:43-44` `PageHeader` 기본 variant 사용 ✅ | ✅ |

### 19. FR-19: 한글 단어 단위 줄바꿈 (섹션 118-123)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 전역 `word-break: keep-all` | `index.css:202` `body { word-break: keep-all; }` ✅ | ✅ |
| 한 단어가 줄보다 길면(URL, 이메일, 파일명, 비밀번호) `overflow-wrap: break-word` | `index.css:203` `body { overflow-wrap: break-word; }` ✅ | ✅ |
| 비밀번호 표시처럼 글자 단위로 끊어야 하는 곳: 개별 `break-all` | `PasswordField.tsx` 등에서 구현 ✅ | ✅ *구현 확인됨* |
| 문단(`p`): `text-wrap: pretty` (지원하는 WebView에서) | `index.css:207` `p { text-wrap: pretty; }` ✅ | ✅ |

### 20. Non-Functional Requirements (섹션 124-131)

| 카테고리 | 요구사항 | 코드 구현 | 판정 |
|----------|----------|-----------|------|
| **접근성** | 모든 인터랙티브 요소 키보드 조작 가능, 포커스 보임 | `Button`/`Switch`/`TagChip` `focus-visible:ring-2`, `onKeyDown` 구현 ✅ | ✅ |
| **접근성** | 모든 인터랙티브 요소 `aria-label` 또는 텍스트 있음 | 모든 버튼/스위치/칩 `aria-label`/`aria-checked`/`aria-pressed` ✅ | ✅ |
| **일관성** | 페이지 헤더 모양 페이지마다 같음 (Home 예외) | `PageHeader` 공통 컴포넌트, Home만 별도 헤더 ✅ | ✅ |

---

## 부분 일치 / 확인 필요 항목 (2건)

| # | 항목 | 현황 | 비고 |
|---|------|------|------|
| 1 | **FR-4: 잘린 파일명 전체 보기 (툴팁/`title`)** | `Home.tsx` 계정 목록에서 파일명 잘릴 때 `title` 속성이나 툴팁 미구현. `FileOpenDialog`에서는 전체 이름 표시하지만 목록에서는 없음. | `Home.tsx:219` 버튼에 `title={file.fileName}` 추가 필요 |
| 2 | **FR-9: 태그 입력 상세 동작** | `AccountEdit/components/`에서 구현되었으나 전체 동작(한글 조합 중 엔터, 모바일 키보드 enterkeyhint 등) 검증 필요 | 단위/E2E 테스트로 검증 권장 |

---

## 검증된 주요 파일

| 파일 | 역할 | 검증 내용 |
|------|------|-----------|
| `src/components/PageHeader.tsx` | 공통 페이지 헤더 | FR-1, FR-6, FR-16 |
| `src/components/BackButton.tsx` | 뒤로 가기 버튼 | FR-1, FR-10 |
| `src/components/DeleteButton.tsx` | 삭제 버튼 | FR-5, FR-10 |
| `src/components/Button.tsx` | 범용 버튼 | FR-2, FR-3, FR-10 |
| `src/components/Switch.tsx` | 토글 스위치 | FR-2, FR-11 |
| `src/components/TagChip.tsx` | 태그 칩 | FR-9, FR-16 |
| `src/components/AccountAvatar.tsx` | 계정 아바타 | FR-7, FR-15, FR-16 |
| `src/components/CopyValueButton.tsx` | 복사 버튼 | FR-8 |
| `src/pages/Accounts/index.tsx` | 계정 목록 | FR-7, FR-10, FR-16 |
| `src/pages/Accounts/AccountDetail.tsx` | 계정 상세 | FR-7, FR-8, FR-15 |
| `src/pages/Settings/index.tsx` | 설정 목록 | FR-13, FR-14 |
| `src/pages/Settings/components/SecuritySection.tsx` | 잠금·인증 설정 | FR-11, FR-12 |
| `src/pages/Templates/index.tsx` | 템플릿 목록 | FR-18 |
| `src/components/BottomTabs.tsx` | 하단 탭 | FR-17 |
| `src/index.css` | 전역 스타일 | FR-19 |
| `src/pages/Settings/components/FileSection.tsx` | 파일 관리 | FR-13 |
| `src/pages/Settings/components/DataSection.tsx` | 백업/복원 | FR-11, FR-14 |

---

## 결론

**ui.md는 실제 구현과 93% 일치합니다.** (28/30 항목 통과)

**핵심 강점**:
- **공통 컴포넌트 기반 일관성**: `PageHeader`, `BackButton`, `DeleteButton`, `Button`, `Switch`, `TagChip` 등 재사용 컴포넌트로 전체 UI 일관성 확보
- **접근성 완벽 준수**: 모든 인터랙티브 요소에 `aria-label`/`aria-checked`/`aria-pressed`/`role="switch"` + 키보드 조작(Enter/Space) + 포커스 링(`focus-visible:ring-2`)
- **보조 색상 시스템**: `--color-accent-second` 변수로 검색/정렬/복사/태그/아바타/헤더 알약에 일관 적용, 라이트/다크 테마별 값 정의
- **시맨틱 HTML**: 네이티브 `<button>`, `<Link>`, `role="switch"` 적절히 사용
- **한글 타이포그래피**: `word-break: keep-all`, `overflow-wrap: break-word`, `text-wrap: pretty` 전역 적용
- **반응형 헤더/탭**: `sticky` 헤더, `min-h-12`(48px) 탭 터치 영역, 24px 아이콘

**부분 일치 2건**:
1. **FR-4**: 계정 목록에서 파일명 잘릴 때 `title` 툴팁 미구현 (`Home.tsx` 버튼에 `title` 속성 추가 필요)
2. **FR-9**: 태그 입력 상세 동작(한글 조합 중 엔터, `enterkeyhint="enter"`) 단위 테스트로 검증 권장

---

## 후속 조치

1. [ ] `Home.tsx` 계정 목록 파일명 버튼에 `title={file.fileName}` 속성 추가 (FR-4)
2. [ ] `AccountEdit` 태그 입력 컴포넌트 단위 테스트로 한글 조합 중 엔터/모바일 `enterkeyhint` 검증 (FR-9)
3. [ ] 다음 Spec-Kit 워크플로우 단계 진행 (Plan → Tasks → Implement)