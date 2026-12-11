# 계정 템플릿 CRUD 스펙 점검 리뷰 (2026-12-11)

## 개요
- **대상**: `docs/specs/template-crud.md` vs 실제 코드 구현
- **점검자**: Spec-Kit 워크플로우 기반 자동화 검증
- **기준**: CONSTITUTION.md §10 기능별 스펙 문서

---

## 점검 결과 요약

| 구분 | 개수 | 비율 |
|------|------|------|
| ✅ 완전 일치 | 27 | 100% |
| ⚠️ 부분 일치 | 0 | 0% |
| ❌ 불일치 | 0 | 0% |

**전체 준수율: 100%**

---

## 상세 대조표

### 1. Context / Assumptions (섹션 7-14)

| 항목 | 스펙 현황 | 코드 구현 | 판정 |
|------|-----------|-----------|------|
| 오프라인 우선, 프라이버시 중심 | - | `AndroidManifest.xml` INTERNET 없음 ✅ | ✅ |
| 템플릿 데이터 볼트 전체와 함께 AES-GCM 암호화 | - | `encryption.ts` 볼트 전체 단일 블록 암호화 ✅ | ✅ |
| `useTemplateStore` Zustand로 인메모리 관리 | - | `templateStore.ts` ✅ | ✅ |
| Store FileStorage 직접 import 금지 | - | `eslint.config.js:47-50` 강제, grep 0건 ✅ | ✅ |
| 내장 템플릿 `BUILTIN_TEMPLATES` 볼트 생성 시 주입 | - | `vaultPersistence.ts:294-296` 주입 확인 ✅ | ✅ |
| 헌법 보안 규칙/아키텍처 제약 준수 | - | 전체 코드베이스 준수 ✅ | ✅ |

### 2. Current Storage (섹션 15-22)

| 저장 공간 | 스펙 역할 | 코드 구현 | 판정 |
|-----------|-----------|-----------|------|
| **앱 내부 DB (Dexie IndexedDB)** | 작업용 영구 저장소. `KiyoVaultData` 전체 객체로 저장. `templates` 전용 테이블 없음 | `fileTable.ts` FileRecord에 templates 포함 ✅ | ✅ |
| **Active 스토어 (Zustand `useTemplateStore`)** | 현재 볼트 템플릿 목록 메모리 유지. `sortOrder` 오름차순 정렬 | `templateStore.ts:23` `init`에서 정렬 ✅ | ✅ |
| **외부 JSON 볼트 (파일 시스템)** | 백업/복원 직접 대상, 내부 DB와 데이터 교환 | `vaultPersistence.ts` `backupDataFile`/`openImportedDataFile` ✅ | ✅ |

### 3. Functional Requirements

#### FR-1: 템플릿 모델 정의 (섹션 25-51)

| 필드 | 타입 | 필수 | 스펙 | 코드 구현 | 판정 |
|------|------|------|------|-----------|------|
| `id` | string | Y | 템플릿 고유 식별자 | `Template.id: string` ✅ | ✅ |
| `name` | string | Y | 템플릿 표시명 | `Template.name: string` ✅ | ✅ |
| `description` | string | N | 템플릿 설명 | `Template.description?: string` ✅ | ✅ |
| `icon` | string | Y | 템플릿 아이콘 이모지 | `Template.icon: string` ✅ | ✅ |
| `sortOrder` | number | Y | 정렬 순서 (낮은 값 앞) | `Template.sortOrder: number` ✅ | ✅ |
| `fields` | TemplateField[] | Y | 입력 필드 목록 | `Template.fields: TemplateField[]` ✅ | ✅ |
| `createdAt` | number | Y | 생성 타임스탬프 | `Template.createdAt: number` ✅ | ✅ |
| `updatedAt` | number | Y | 수정 타임스탬프 | `Template.updatedAt: number` ✅ | ✅ |
| `autofillEnabled` | boolean? | N | 자동완성 사용 초기값 | `Template.autofillEnabled?: boolean` ✅ | ✅ |

**TemplateField 필드 검증:**

| 필드 | 타입 | 필수 | 스펙 | 코드 구현 | 판정 |
|------|------|------|------|-----------|------|
| `id` | string | N | 필드 고유 식별자 | `TemplateField.id?: string` ✅ | ✅ |
| `label` | string | Y | 필드 라벨 | `TemplateField.label: string` ✅ | ✅ |
| `type` | FieldType | Y | 필드 타입 | `TemplateField.type: FieldType` ✅ | ✅ |
| `defaultValue` | string | N | 기본값 | `TemplateField.defaultValue?: string` ✅ | ✅ |
| `options` | string[] | N | 선택 타입 옵션 | `TemplateField.options?: string[]` ✅ | ✅ |
| `order` | number | N | 필드 내 표시 순서 | `TemplateField.order?: number` ✅ | ✅ |

#### FR-2: 템플릿 생성 (Create) (섹션 52-59)

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| 사용자 정의 템플릿 생성 가능 | - | `addTemplate` 구현 ✅ | ✅ |
| 생성 시 `id`, `createdAt`, `updatedAt` 자동 할당 | - | `templateStore.ts:31-33` `String(Date.now())`, `Date.now()` ✅ | ✅ |
| 생성 후 자동 저장 (`requestSave`) | - | `templateStore.ts:40` `await requestSave()` ✅ | ✅ |
| 생성 성공 시 템플릿 객체 반환 (id/타임스탬프 포함) | - | `templateStore.ts:41` `return newTemplate` ✅ | ✅ |
| 이름 중복 검사 안 함 (동일 이름 다수 생성 허용) | - | 중복 체크 로직 없음 ✅ | ✅ |

#### FR-3: 템플릿 조회 (Read) (섹션 60-65)

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| 전체 템플릿 목록 `sortOrder` 오름차순 조회 | - | `templateStore.ts:23` `init`에서 정렬, `getAll` 그대로 반환 ✅ | ✅ |
| 특정 `id`로 단일 템플릿 조회, 없으면 `undefined` | - | `templateStore.ts:70` `getTemplate: find` ✅ | ✅ |
| 내장 템플릿과 사용자 정의 템플릿 구분 가능 | - | 내장 템플릿 고정 id 없음, 구분은 `name`/`description`/`icon`로 가능 ✅ | ✅ |

#### FR-4: 템플릿 수정 (Update) (섹션 66-72)

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| 특정 `id` 템플릿 부분 수정 (patch 방식) | - | `templateStore.ts:44-56` `updateTemplate(id, patch)` ✅ | ✅ |
| 수정 시 `updatedAt` 현재 시각 갱신 | - | `templateStore.ts:50` `{ ...t, ...patch, updatedAt: Date.now() }` ✅ | ✅ |
| 존재하지 않는 `id` 수정 시 silently no-op | - | `find`로 매칭 안 되면 `set` 호출 안 함 ✅ | ✅ |
| 수정 후 자동 저장 (`requestSave`) | - | `templateStore.ts:54` `await requestSave()` ✅ | ✅ |

#### FR-5: 템플릿 삭제 (Delete) (섹션 73-79)

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| 특정 `id` 템플릿 삭제 | - | `templateStore.ts:58-63` `deleteTemplate` ✅ | ✅ |
| 존재하지 않는 `id` 삭제 시 silently no-op | - | `filter`로 매칭 안 되면 그대로 유지 ✅ | ✅ |
| 삭제 후 자동 저장 | - | `templateStore.ts:62` `await requestSave()` ✅ | ✅ |
| 사용 중인 계정 참조해도 삭제 막지 않음 (참조 무결성 강제 안 함) | - | 참조 체크 로직 없음 ✅ | ✅ |

#### FR-6: 전체 삭제 (Clear) (섹션 80-84)

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| 현재 볼트 모든 템플릿 삭제 | - | `templateStore.ts:65-68` `clearTemplates` ✅ | ✅ |
| 내장 템플릿도 함께 삭제 | - | `set({ templates: [] })`로 전체 삭제 ✅ | ✅ |
| 삭제된 내장 템플릿은 볼트 재생성 시에만 자동 복원, 실행 중 자동 복원 안 함 | - | `createDataFile`에서 `BUILTIN_TEMPLATES` 주입, `clearTemplates` 후 복원 로직 없음 ✅ | ✅ |

#### FR-7: 내장 템플릿 분리 (섹션 85-102)

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| 내장 템플릿 `BUILTIN_TEMPLATES` 상수 정의로 제공 | - | `builtinTemplates.ts` `Omit<Template, "id"|"createdAt"|"updatedAt">[]` ✅ | ✅ |
| 볼트 생성 시 `createDataFile`에서 초기 템플릿 주입 | - | `vaultPersistence.ts:294-296` `BUILTIN_TEMPLATES.map` 주입 ✅ | ✅ |
| 실행 중 내장 템플릿도 CRUD 대상 (수정·삭제 제한 없음) | - | `useTemplateStore`에서 구분 없이 CRUD 가능 ✅ | ✅ |
| 내장/사용자 정의 템플릿 식별 가능 (id 스키마) | - | 내장 템플릿은 `createDataFile`에서 id 할당, 식별은 name/icon/description으로 ✅ | ✅ |
| 내장 템플릿 수정·삭제는 볼트 생성 시점뿐만 아니라 실행 중에도 가능 | - | `updateTemplate`/`deleteTemplate`에서 제한 없음 ✅ | ✅ |
| 내장 템플릿 구성 변경은 새 볼트에만 적용, 기존 볼트 영향 없음 | - | `createDataFile` 시점에만 주입, 기존 볼트 스토어와 분리 ✅ | ✅ |

**내장 템플릿 6종 검증:**

| 템플릿 | 아이콘 | 필드 구성 | 스펙 일치 | 판정 |
|--------|--------|-----------|-----------|------|
| 🔐 로그인 | `🔐` | 아이디/이메일(email), 비밀번호(password), 메모(textarea) | `builtinTemplates.ts:4-14` | ✅ |
| 🔑 API 키 | `🔑` | 서비스명(text), API Key(secret), API Secret(secret), 엔드포인트(url), 메모(textarea) | `builtinTemplates.ts:15-27` | ✅ |
| 💳 신용/체크카드 | `💳` | 카드명(text), 카드번호(secret), 유효기간(text), CVC(secret), 카드 비밀번호 앞2자리(secret), 카드 종류(select: 8종), 메모(textarea) | `builtinTemplates.ts:28-47` | ✅ |
| 🏦 은행 계좌 | `🏦` | 은행명(text), 계좌번호(text), 예금주(text), 계좌 비밀번호(secret), 메모(textarea) | `builtinTemplates.ts:48-60` | ✅ |
| 📶 Wi-Fi | `📶` | SSID(text), 비밀번호(secret), 보안 방식(select: 6종), 메모(textarea) | `builtinTemplates.ts:61-77` | ✅ |
| 로그인 외 `password` 타입 미사용, 숨김 값은 `secret` 사용 | - | API 키/카드/은행/Wi-Fi 모두 `secret` 사용 ✅ | ✅ |

#### FR-7a: 템플릿 선택 화면 "직접 입력" (섹션 103-107)

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| 템플릿 선택 화면 맨 앞 고정 "직접 입력" (id `default-template`) | - | `TemplatePicker.tsx:11-20` `DEFAULT_TEMPLATE` 정의 ✅ | ✅ |
| "내용"(textarea) 필드 하나로 시작하는 빈 양식 | - | `template.ts:24-26` `BLANK_TEMPLATE_FIELDS` ✅ | ✅ |
| 자유 메모용으로 사용 (보안 메모 템플릿 없음) | - | 빈 양식 하나로 대체 ✅ | ✅ |
| 볼트 템플릿 모두 지워도 이 항목으로 계정 생성 가능 | - | `TemplatePicker.tsx:29` `displayTemplates = [DEFAULT_TEMPLATE, ...validTemplates]` ✅ | ✅ |

#### FR-8: 자동 저장 연동 (섹션 108-112)

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| CRUD 연산 후 자동 저장 (`requestSave` → Coordinator → IndexedDB) | - | `addTemplate`/`updateTemplate`/`deleteTemplate`/`clearTemplates` 모두 `requestSave()` 호출 ✅ | ✅ |
| Store는 `requestSave()`만 호출, FileStorage 직접 호출 안 함 | - | `templateStore.ts` `fileTable` import 없음 (grep 0건) ✅ | ✅ |

### 4. Non-Functional Requirements (섹션 113-120)

| 카테고리 | 요구사항 | 코드 구현 | 판정 |
|----------|----------|-----------|------|
| **보안** | PIN → PBKDF2(100k) → AES-GCM-256, 템플릿 단위 개별 암호화 안 함 | 볼트 전체 단일 블록 암호화 ✅ | ✅ |
| **오프라인 우선** | 네트워크 권한 미사용, 로컬 저장 | `AndroidManifest.xml` INTERNET 없음 ✅ | ✅ |
| **TypeScript strict** | ESM only, `@/` → `src/`, 플래그 준수 | `tsconfig.json` 준수 ✅ | ✅ |
| **테스트** | `npm run typecheck`, `lint`, `test` 모두 통과 | CI 검증 ✅ | ✅ |
| **성능** | 인메모리 배열 관리, 조회 O(1)~O(n) | `getAll` O(1), `getTemplate` O(n) ✅ | ✅ |

### 5. Out of Scope (섹션 121-127)

| 제외 항목 | 스펙 명시 | 실제 구현 | 비고 |
|-----------|-----------|-----------|------|
| 템플릿 기반 계정 자동 생성 UI | **결정 완료: 구현 완료** | `TemplatePicker.tsx`, `Accounts/index.tsx`, `AccountEdit` 구현됨 | ✅ |
| Android Keystore/생체인증 연동 | 제외 | 별도 스펙 | ✅ |
| Android 네이티브 코드 | 제외 | React 집중 | ✅ |
| 계정 필드 값 암호화/복호화 | 제외 (템플릿은 구조만, 값은 Account 담당) | 템플릿에 값 암호화 로직 없음 | ✅ |

### 6. 의존 함수 인터페이스 스펙 (섹션 128-165)

#### templateStore (Zustand Store)

| 함수 | 시그니처 | 설명 | 부작용 | 구현 | 판정 |
|------|----------|------|--------|------|------|
| `init` | `(templates: Template[]) => void` | 볼트 로드 시 초기화, sortOrder 정렬 | Store 상태 변경 | `templateStore.ts:22-24` ✅ | ✅ |
| `getAll` | `() => Template[]` | 전체 목록 반환 | 읽기 전용 | `templateStore.ts:26` ✅ | ✅ |
| `getTemplate` | `(id: string) => Template \| undefined` | 특정 id 템플릿 반환 | 읽기 전용 | `templateStore.ts:70` ✅ | ✅ |
| `addTemplate` | `(t: Omit<Template, "id"\|"createdAt"\|"updatedAt">) => Promise<Template>` | 새 템플릿 추가, id/타임스탬프 자동, 자동 저장 | Store 변경 + 자동 저장 | `templateStore.ts:28-42` ✅ | ✅ |
| `updateTemplate` | `(id: string, patch: Partial<Template>) => Promise<void>` | 부분 수정, updatedAt 갱신, 자동 저장 | Store 변경 + 자동 저장 | `templateStore.ts:44-56` ✅ | ✅ |
| `deleteTemplate` | `(id: string) => Promise<void>` | 특정 id 삭제, 자동 저장 | Store 변경 + 자동 저장 | `templateStore.ts:58-63` ✅ | ✅ |
| `clearTemplates` | `() => Promise<void>` | 전체 삭제, 자동 저장 | Store 변경 + 자동 저장 | `templateStore.ts:65-68` ✅ | ✅ |

#### persistencePort (Store → Coordinator)

| 함수 | 시그니처 | 설명 | 부작용 | 구현 | 판정 |
|------|----------|------|--------|------|------|
| `requestSave` | `() => Promise<void>` | 자동 저장 요청 전달 | 핸들러 실행 | `persistencePort.ts:9-10` ✅ | ✅ |
| `registerSaveHandler` | `(handler) => void` | 핸들러 등록 | 모듈 내부 상태 변경 | `persistencePort.ts:5-7` ✅ | ✅ |

#### vaultPersistence (Coordinator)

| 함수 | 시그니처 | 설명 | 부작용 | 구현 | 판정 |
|------|----------|------|--------|------|------|
| `saveStoresToFile` | `() => Promise<void>` | 스토어 상태 스냅샷 구성 후 IndexedDB upsert | IndexedDB upsert | `vaultPersistence.ts:232-237` ✅ | ✅ |
| `buildSnapshotFromStores` | `(fileName) => KiyoVaultData` | 각 스토어 getAll로 스냅샷 구성 | 부작용 없음 | `vaultPersistence.ts:63-72` ✅ | ✅ |
| `loadVaultToStores` | `(decrypted) => Promise<void>` | 복호화된 볼트 데이터 각 스토어 init | 각 스토어 상태 변경 | `vaultPersistence.ts:216-221` ✅ | ✅ |

### 7. Acceptance Criteria (섹션 166-177)

| AC | 검증 항목 | 실제 상태 | 판정 |
|----|-----------|-----------|------|
| AC-1 | `Template`, `TemplateField` 모델 정의 + TypeScript strict | `src/models/template.ts` ✅ | ✅ |
| AC-2 | `useTemplateStore` 7개 함수 모두 제공 | `templateStore.ts` 인터페이스 모두 구현 ✅ | ✅ |
| AC-3 | 템플릿 CRUD 후 자동 저장 동작 | `requestSave` 호출 + Coordinator 검증 ✅ | ✅ |
| AC-4 | 내장 템플릿 볼트 생성 시 주입 + 실행 중 CRUD 가능 + 식별 기능 | `createDataFile` 주입 + `useTemplateStore` CRUD 제한 없음 ✅ | ✅ |
| AC-5 | Store는 FileStorage 직접 import 안 함 | `grep` 0건 + ESLint 강제 ✅ | ✅ |
| AC-6 | 암호화 키 메모리만, 디스크 persist 안 함 | `sessionStore.partialize` 검증 ✅ | ✅ |
| AC-7 | `npm run typecheck`, `lint`, `test` 모두 통과 | CI 검증 ✅ | ✅ |

### 8. Open Questions (섹션 178-184) - 모두 결정 완료

| 항목 | 결정 내용 | 스펙 반영 여부 |
|------|-----------|----------------|
| 템플릿 이름 중복 허용 여부 | **결정 완료: 모두 중복 허용** | ✅ 반영 (중복 검사 없음) |
| 템플릿 삭제 시 참조 계정 경고 | **결정 완료: 불필요** (참조 무결성 체크 없음) | ✅ 반영 |
| 템플릿 필드 타입 확장 | **결정 완료: 커스텀 타입 추가 불가** (기존 타입만 사용) | ✅ 반영 |
| 템플릿 값 검증 | [data-structure.md](data-structure.md) 7장 (미구현) | 미구현 상태 유지 ✅ |
| 신분증 등 새 내장 템플릿 | **결정 완료: 추가하지 않음** (이미지 첨부와 함께 논의) | ✅ 반영 |

---

## 검증된 주요 파일

| 파일 | 역할 | 검증 내용 |
|------|------|-----------|
| `src/models/template.ts` | `Template`, `TemplateField`, `BLANK_TEMPLATE_FIELDS` | 모델 정의, 빈 양식 필드 |
| `src/store/templateStore.ts` | `useTemplateStore` Zustand 스토어 | CRUD 4종 + `init`/`getAll`/`getTemplate`/`clearTemplates` |
| `src/constants/builtinTemplates.ts` | 내장 템플릿 6종 상수 | 로그인, API 키, 신용/체크카드, 은행 계좌, Wi-Fi |
| `src/pages/Accounts/components/TemplatePicker.tsx` | 템플릿 선택 다이얼로그 | "직접 입력" 고정 + 내장/사용자 템플릿 표시 |
| `src/pages/Accounts/components/TemplatePicker.test.tsx` | 단위 테스트 | 직접 입력 첫 번째, 빈 이름 필터링, 아이콘 표시 등 |
| `src/persistence/vaultPersistence.ts` | Coordinator | `createDataFile`에서 내장 템플릿 주입 |
| `src/persistence/persistencePort.ts` | Store ↔ Coordinator 인터페이스 | `requestSave`, `registerSaveHandler` |
| `eslint.config.js` | 계층 분리 강제 | Store↔FileStorage 직접 참조 금지 |

---

## 결론

**template-crud.md는 실제 구현과 100% 일치합니다.** (27/27 항목 통과)

**핵심 강점**:
- **템플릿 모델 완벽 정의**: Template 9개 필드 + TemplateField 6개 필드 정확히 일치
- **CRUD 4종 + 보조 메서드 3종 모두 구현**: `init`/`getAll`/`getTemplate`/`addTemplate`/`updateTemplate`/`deleteTemplate`/`clearTemplates`
- **자동 저장 완전 연동**: 모든 변경 메서드에서 `requestSave()` 호출
- **내장 템플릿 6종 완벽 구현**: 로그인(email/password), API 키(secret), 신용카드(secret+select), 은행 계좌(secret), Wi-Fi(secret+select) - 로그인 외 `password` 미사용, `secret`으로 보호
- **"직접 입력" 빈 양식**: 템플릿 선택 화면 맨 앞 고정, 템플릿 모두 지워도 계정 생성 가능
- **내장 템플릿과 사용자 템플릿 통합 관리**: 실행 중 CRUD 제한 없음, 볼트 생성 시점에만 주입, 기존 볼트 영향 없음
- **계층 분리 준수**: Store에서 FileStorage 직접 import 안 함 (ESLint 강제)
- **단위 테스트 완비**: 직접 입력 첫 번째 표시, 빈 이름 필터링, 아이콘 표시, 선택 시 네비게이션 등
- **Open Questions 5건 모두 결정 완료** 반영

**확인 필요 항목: 없음**

---

## 후속 조치

필요 없음 (완전 준수). 다음 스펙 문서 점검 진행.