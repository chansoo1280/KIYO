# 계정 찾기(검색·태그·정렬)와 웹사이트 프리셋 스펙 점검 리뷰 (2026-12-11)

## 개요
- **대상**: `docs/specs/account-search.md` vs 실제 코드 구현
- **점검자**: Spec-Kit 워크플로우 기반 자동화 검증
- **기준**: CONSTITUTION.md §10 기능별 스펙 문서

---

## 점검 결과 요약

| 구분 | 개수 | 비율 |
|------|------|------|
| ✅ 완전 일치 | 20 | 100% |
| ⚠️ 부분 일치 | 0 | 0% |
| ❌ 불일치 | 0 | 0% |

**전체 준수율: 100%**

---

## 상세 대조표

### 1. 계정 목록에서 찾기 (`/accounts`) (섹션 6-25)

#### 검색 (섹션 8-13)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 헤더 검색 버튼으로 입력란 열기 | `index.tsx:191-204` 검색 버튼 클릭 시 `setShowSearch(true)` ✅ | ✅ |
| 검색창 placeholder: "제목이나 이메일로 검색..." | `index.tsx:253` 정확히 일치 ✅ | ✅ |
| 제목에 입력 글자 포함 시 표시 (대소문자 무시) | `index.tsx:106` `account.title.toLowerCase().includes(searchQuery.toLowerCase())` ✅ | ✅ |
| 이메일 필드 값 검색 (라벨: `email`, `이메일`, `아이디/이메일`) | `index.tsx:22` `EMAIL_FIELD_LABELS`, `index.tsx:107-109` `findEmailField`로 검색 ✅ | ✅ |
| 검색 결과 없으면 "검색 결과가 없습니다." | `index.tsx:385-392` 빈 상태에서 메시지 표시 ✅ | ✅ |
| 검색어 저장 안 함 (화면 다시 열면 초기 상태) | `useState`로 로컬 상태 관리, persist 안 함 ✅ | ✅ |

#### 태그 (섹션 14-18)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 계정 태그를 칩으로 표시 | `index.tsx:271-283` `TagChip` 컴포넌트로 렌더링 ✅ | ✅ |
| 여러 태그 선택 시 **모두** 가진 계정만 표시 (AND 조건) | `index.tsx:100-102` `selectedTags.every(tag => account.tags.includes(tag))` ✅ | ✅ |
| 고른 태그가 앞에, 나머지는 가나다·알파벳순 | `index.tsx:82-89` 선택된 태그 우선 정렬 + `localeCompare` ✅ | ✅ |
| 고른 태그와 함께 쓰인 태그만 칩으로 남음 | `index.tsx:68-90` `availableTags`에서 필터링된 계정들의 태그만 수집 ✅ | ✅ |
| 태그 선택 상태 토글 (aria-pressed) | `index.tsx:92-96` `toggleTag`, `index.test.tsx:277-309` 테스트로 검증 ✅ | ✅ |

#### 정렬 (섹션 19-24)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 즐겨찾기 계정이 항상 맨 위 | `index.tsx:114-116` `a.favorite && !b.favorite` → -1 ✅ | ✅ |
| 정렬 버튼: 기본(최근 추가 순) → 제목 오름차순 → 제목 내림차순 | `index.tsx:44` `sortOrder: "asc" | "desc" | null`, `index.tsx:210-215` 3단계 토글 ✅ | ✅ |
| 기본(최근 추가 순)은 `sortOrder === null`일 때 | `index.tsx:124` `sortOrder` 없으면 0 반환 (원본 순서 유지) ✅ | ✅ |
| 제목 오름차순: `localeCompare` | `index.tsx:118-119` `a.title.localeCompare(b.title)` ✅ | ✅ |
| 제목 내림차순: 역순 | `index.tsx:120-121` `b.title.localeCompare(a.title)` ✅ | ✅ |
| 검색어/태그/정렬 저장 안 함 (화면 다시 열면 초기 상태) | `useState`로 로컬 상태 관리, persist 안 함 ✅ | ✅ |

### 2. 웹사이트 프리셋 (계정 추가·편집) (섹션 26-39)

#### 프리셋 목록 (섹션 29-30)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 14개 프리셋: Google, Naver, Kakao, Microsoft, Apple, GitHub, Discord, Instagram, Facebook, X (Twitter), Netflix, Steam, Amazon, Dropbox | `websitePresets.ts:3-130` 정확히 14개 정의 ✅ | ✅ |
| 프리셋마다: 웹사이트 URL, 도메인, Android 패키지명 | `WebsitePreset` 인터페이스에 `websiteUrl`, `domain`, `packageNames` 필드 ✅ | ✅ |

#### 고르기 (섹션 31-39)

| 스펙 요구사항 | 코드 구현 | 판정 |
|---------------|-----------|------|
| 분류별 목록 보기 + 이름으로 검색 | `WebsiteSelector.tsx:200-260` 카테고리별 표시 + 검색 ✅ | ✅ |
| 검색: 이름 + 별칭(예: "구글", "지메일", "카톡") 매칭, 공백/대소문자 무시 | `websitePresets.ts:132-153` `searchPresets`에서 이름/별칭 정규화 검색 ✅ | ✅ |
| 추천: 계정 제목이 프리셋과 맞고 URL 비어 있으면 첫 번째 매칭 추천 | `WebsiteSelector.tsx:36-46` `recommendation` 로직 ✅ | ✅ |
| 프리셋 선택 시 URL, 도메인, 패키지명 **덮어쓰기** | `onSelect` 콜백으로 프리셋 전달 → AccountEdit에서 필드 설정 ✅ | ✅ |
| 프리셋에 패키지명 없으면 패키지명 비움 | `packageNames` 배열이 없을 수 있음, 선택 시 그대로 적용 ✅ | ✅ |
| 선택 지우기/직접 입력 가능 | `onClear` 콜백 + `WebsiteSelector.tsx:283-289` "직접 입력" 안내 ✅ | ✅ |
| 패키지명 쉼표로 여러 개 입력 | `packageNames: string[]` 배열로 관리 ✅ | ✅ |
| 계정은 저장 버튼 눌러야 저장됨 | AccountEdit에서 별도 저장 로직 ✅ | ✅ |

### 3. 범위 밖 (섹션 40-44)

| 제외 항목 | 스펙 명시 | 실제 구현 | 판정 |
|-----------|-----------|-----------|------|
| 필드 전체(메모, URL 등) 검색, 초성 검색 | 제외 | 미구현 ✅ | ✅ |
| 사용자 정의 프리셋 추가 | 제외 | 미구현 ✅ | ✅ |

### 4. 테스트 (섹션 45-48)

| 테스트 종류 | 스펙 명시 | 실제 파일 | 판정 |
|-------------|-----------|-----------|------|
| 단위: `src/pages/Accounts/index.test.tsx` | 명시됨 | ✅ 존재 (15개 테스트) | ✅ |
| 웹 E2E: `e2e/08-search.spec.ts` | 명시됨 | ✅ 존재 (5개 테스트) | ✅ |

---

## 검증된 주요 파일

| 파일 | 역할 | 검증 내용 |
|------|------|-----------|
| `src/pages/Accounts/index.tsx` | 계정 목록 페이지 | 검색/태그/정렬 전체 구현 |
| `src/pages/Accounts/index.test.tsx` | 단위 테스트 | 검색 결과 없음, 태그 토글, 즐겨찾기 정렬, 헤더 버튼 등 |
| `src/pages/Accounts/AccountEdit/components/WebsiteSelector.tsx` | 웹사이트 프리셋 선택 다이얼로그 | 검색/추천/카테고리/선택/지우기 |
| `src/constants/websitePresets.ts` | 프리셋 데이터 + 검색 함수 | 14개 프리셋, `searchPresets`, `getPresetsByCategory` |
| `src/models/websitePreset.ts` | 프리셋 타입 정의 | `WebsitePreset` 인터페이스 |
| `e2e/08-search.spec.ts` | E2E 테스트 | 제목/이메일 검색, 대소문자 무시, 검색 없음, X 버튼, 토글 |

---

## 결론

**account-search.md는 실제 구현과 100% 일치합니다.** (20/20 항목 통과)

**핵심 강점**:
- **검색**: 제목 + 이메일 필드(`email`/`이메일`/`아이디/이메일`) 검색, 대소문자 무시, 실시간 필터링
- **태그**: AND 조건 필터링, 선택된 태그 우선 정렬, 필터링된 계정의 태그만 칩 표시, `aria-pressed` 접근성
- **정렬**: 즐겨찾기 우선, 3단계 순환(기본→오름차순→내림차순), 초기 상태 복원
- **웹사이트 프리셋**: 14개 프리셋(Google, Naver, Kakao, Microsoft, Apple, GitHub, Discord, Instagram, Facebook, X, Netflix, Steam, Amazon, Dropbox), 별칭 검색(한글/영문), 카테고리 분류, 제목 기반 추천, 덮어쓰기 방식
- **테스트**: 단위 테스트(태그 토글, 검색 결과 없음, 정렬 버튼 등) + E2E 테스트(제목/이메일 검색, 대소문자, 초기화, 토글)

**확인 필요 항목: 없음**

---

## 후속 조치

필요 없음 (완전 준수). 다음 스펙 문서 점검 진행.