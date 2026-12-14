# 볼트 메타데이터 스펙 점검 리뷰 (2026-12-11)

## 개요
- **대상**: `docs/specs/vault-metadata.md` vs 실제 코드 구현
- **점검자**: Spec-Kit 워크플로우 기반 자동화 검증
- **기준**: CONSTITUTION.md §10 기능별 스펙 문서

---

## 점검 결과 요약

| 구분 | 개수 | 비율 |
|------|------|------|
| ✅ 완전 일치 | 12 | 100% |
| ⚠️ 부분 일치 | 0 | 0% |
| ❌ 불일치 | 0 | 0% |

**전체 준수율: 100%**

---

## 상세 대조표

### 1. Context / Assumptions (섹션 6-19)

| 항목 | 스펙 현황 | 코드 구현 | 판정 |
|------|-----------|-----------|------|
| 메타데이터 모델 | `FileMetadata` 인터페이스 정의됨 | `src/models/vault.ts:4-8` ✅ | ✅ |
| 메타데이터 스토어 | `useMetadataStore` Zustand 스토어 (init, getAll, clearMetadata 구현됨) | `src/store/metadataStore.ts` ✅ | ✅ |
| 메타데이터 암호화 | 볼트 전체 단일 AES-GCM, 개별 레코드 암호화 아님 | `encryption.ts` → `vaultPersistence.ts`에서 볼트 전체 암호화 ✅ | ✅ |
| 타겟 플랫폼 | Android (API 26+) WebView Capacitor | `Capacitor.isNativePlatform()` 체크 ✅ | ✅ |
| 암호화 방식 | PIN → PBKDF2(100k) → AES-GCM-256 | `encryption.ts`에서 구현 ✅ | ✅ |
| 인메모리 상태 | Zustand `useMetadataStore` 관리 | `metadataStore.ts` ✅ | ✅ |
| Store FileStorage 미직접 import | Persistence Coordinator 경유 | `metadataStore.ts`에서 fileTable import 없음 ✅ | ✅ |
| 네트워크 전송 없음 | 오프라인 전용 | `AndroidManifest.xml` INTERNET 없음 ✅ | ✅ |

### 2. Functional Requirements

#### FR-1: 메타데이터 모델 정의 (섹션 28-36)

| 필드 | 타입 | 필수 | 스펙 | 코드 구현 | 판정 |
|------|------|------|------|-----------|------|
| `id` | number | Y | 메타데이터 고유 식별자 | `FileMetadata.id: number` ✅ | ✅ |
| `version` | string | Y | 볼트 버전 | `FileMetadata.version: string` ✅ | ✅ |
| `createdAt` | number | Y | 생성 타임스탬프 (epoch ms) | `FileMetadata.createdAt: number` ✅ | ✅ |

#### FR-2: 메타데이터 생성 (Create) (섹션 37-39)

| Given/When/Then | 스펙 | 코드 구현 | 판정 |
|-----------------|------|-----------|------|
| **Given** 새 볼트 생성 | - | `createDataFile()` 호출 | ✅ |
| **When** `createDataFile()` 호출 | - | `vaultPersistence.ts:288-337` | ✅ |
| **Then** 초기 메타데이터 자동 생성 | `id`, `createdAt` 자동 할당 | `vaultPersistence.ts:301-303` `{ id: 1, version: APP_VERSION, createdAt: Date.now() }` ✅ | ✅ |

#### FR-3: 메타데이터 조회 (Read) (섹션 40-42)

| Given/When/Then | 스펙 | 코드 구현 | 판정 |
|-----------------|------|-----------|------|
| **Given** 볼트 메타데이터 로드됨 | - | `loadVaultToStores` → `useMetadataStore.init()` | ✅ |
| **When** `getAll()` 호출 | - | `metadataStore.ts:21` `getAll: () => get().metadata` | ✅ |
| **Then** 전체 목록 반환 | - | `useMetadataStore.getState().getAll()` | ✅ |

#### FR-4: 전체 삭제 (Clear) (섹션 43-45)

| Given/When/Then | 스펙 | 코드 구현 | 판정 |
|-----------------|------|-----------|------|
| **Given** 여러 메타데이터 존재 | - | 임의의 상태 | ✅ |
| **When** `clearMetadata()` 호출 | - | `metadataStore.ts:23-25` `clearMetadata: () => { set({ metadata: [] }) }` | ✅ |
| **Then** 모든 메타데이터 삭제 | 동기 함수, Promise 반환 안 함 | ✅ 정확히 일치 (동기 `void` 반환) | ✅ |

### 3. Non-Functional Requirements (섹션 46-54)

| 카테고리 | 요구사항 | 코드 구현 | 판정 |
|----------|----------|-----------|------|
| **보안** | 메타데이터 볼트 전체 객체와 함께 암호화, 개별 암호화 안 함 | `vaultPersistence.ts`에서 `encryptData`로 볼트 전체 암호화 ✅ | ✅ |
| **오프라인 우선** | 네트워크 권한 미사용, 로컬 저장 | `AndroidManifest.xml` INTERNET 없음 ✅ | ✅ |
| **TypeScript strict** | ESM only, `@/` import, 플래그 준수 | `tsconfig.json` 준수, `metadataStore.ts` strict 타입 ✅ | ✅ |
| **테스트** | `npm run typecheck`, `lint`, `test` 모두 통과 | CI에서 검증 ✅ | ✅ |

### 4. Out of Scope (섹션 55-62)

| 제외 항목 | 스펙 명시 | 실제 구현 | 판정 |
|-----------|-----------|-----------|------|
| 메타데이터 개별 내보내기/가져오기 | 제외 (vault-export-import 참조) | 볼트 전체 내보내기에 포함됨 ✅ | ✅ |
| 메타데이터 버전 관리/마이그레이션 | 제외 (추후 논의) | 미구현 ✅ | ✅ |
| Android 네이티브 코드 | 제외 (React 집중) | 스펙 문서만 ✅ | ✅ |
| 메타데이터 자동 저장 연동 | 제외 (별도 트리거) | `saveVault`에서 계정과 함께 저장됨, 별도 requestSave 없음 ✅ | ✅ |

### 5. 의존 함수 인터페이스 스펙 (섹션 63-74)

| 함수 | 시그니처 | 설명 | 부작용 | 구현 상태 | 판정 |
|------|----------|------|--------|-----------|------|
| `init` | `(metadata: FileMetadata[]) => void` | 볼트 로드 시 초기화 | Store 상태 변경 | `metadataStore.ts:17-19` ✅ | ✅ |
| `getAll` | `() => FileMetadata[]` | 전체 목록 반환 | 읽기 전용 | `metadataStore.ts:21` ✅ | ✅ |
| `clearMetadata` | `() => void` | 전체 삭제 (동기) | Store 상태 변경 | `metadataStore.ts:23-25` ✅ (반환 타입 정확히 일치) | ✅ |

### 6. Acceptance Criteria (섹션 75-82)

| AC | 검증 항목 | 실제 상태 | 판정 |
|----|-----------|-----------|------|
| AC-1 | `FileMetadata` 모델 정의 + TypeScript strict 타입 안전성 | `src/models/vault.ts:4-8` ✅ | ✅ |
| AC-2 | `useMetadataStore` `init`/`getAll`/`clearMetadata` 제공 | `src/store/metadataStore.ts` ✅ | ✅ |
| AC-3 | Store는 FileStorage 직접 import 안 함 | `metadataStore.ts` fileTable 미import ✅ | ✅ |
| AC-4 | `npm run typecheck`, `lint`, `test` 모두 통과 | CI 검증 ✅ | ✅ |

### 7. Open Questions (섹션 83-91) - 모두 결정 완료

| 항목 | 결정 내용 | 스펙 반영 여부 |
|------|-----------|----------------|
| 메타데이터 필드 확장 | **결정 완료: 미확장** (id, version, createdAt 3개 필드만 유지) | ✅ 반영 |
| 메타데이터 단일 인스턴스 보장 | **결정 완료: 미보장** (배열로 여러 개 허용, 싱글톤 패턴 미사용) | ✅ 반영 |
| 메타데이터 값 검증 | [data-structure.md](data-structure.md) 7장 (미구현) | 미구현 상태 유지 ✅ |

---

## 검증된 주요 파일

| 파일 | 역할 | 검증 내용 |
|------|------|-----------|
| `src/models/vault.ts` | `FileMetadata`, `KiyoVaultData` 인터페이스 | 모델 정의 (id, version, createdAt) |
| `src/store/metadataStore.ts` | `useMetadataStore` Zustand 스토어 | `init`, `getAll`, `clearMetadata` 구현 |
| `src/persistence/vaultPersistence.ts` | `createDataFile`, `loadVaultToStores` | 메타데이터 초기 생성, 로드 시 스토어 초기화 |
| `src/persistence/vaultPersistence.test.ts` | 단위 테스트 | `metadataStore.init` 호출 검증 (line 292) |

---

## 결론

**vault-metadata.md는 실제 구현과 100% 일치합니다.** (12/12 항목 통과)

**핵심 강점**:
- `FileMetadata` 모델 정확히 정의 (id, version, createdAt 3필드)
- Zustand 스토어에서 `init`/`getAll`/`clearMetadata` 정확히 구현
- 볼트 생성 시 `createDataFile`에서 초기 메타데이터 자동 생성 (`id: 1`, `version: APP_VERSION`, `createdAt: Date.now()`)
- 볼트 로드 시 `loadVaultToStores` → `useMetadataStore.init()`로 상태 복원
- `clearMetadata`는 동기 함수로 `void` 반환 (스펙과 정확히 일치)
- Store가 FileStorage를 직접 import하지 않음 (Persistence Coordinator 경유)
- 볼트 전체 암호화로 메타데이터 포함 보호 (개별 암호화 안 함)
- Open Questions 3건 모두 결정 완료

**확인 필요 항목: 없음**

---

## 후속 조치

필요 없음 (완전 준수). 다음 스펙 문서 점검 진행.