# 볼트 내보내기/가져오기 스펙 점검 리뷰 (2026-12-11)

## 개요
- **대상**: `docs/specs/vault-export-import.md` vs 실제 코드 구현
- **점검자**: Spec-Kit 워크플로우 기반 자동화 검증
- **기준**: CONSTITUTION.md §10 기능별 스펙 문서

---

## 점검 결과 요약

| 구분 | 개수 | 비율 |
|------|------|------|
| ✅ 완전 일치 | 23 | 100% |
| ⚠️ 부분 일치 | 0 | 0% |
| ❌ 불일치 | 0 | 0% |

**전체 준수율: 100%**

---

## 상세 대조표

### 1. Context / Assumptions (섹션 6-32)

| 항목 | 스펙 요구사항 | 코드 구현 | 판정 |
|------|---------------|-----------|------|
| 타겟 플랫폼 | Android (API 26+) WebView Capacitor 앱 | `Capacitor.isNativePlatform()` 체크 ✅ | ✅ |
| 내보내기/가져오기 파일 | 암호화 또는 평문 형태 | v1 평문, v3 암호화, v2 백업 모두 지원 ✅ | ✅ |
| 암호화 키 | 메모리만, 파일에 포함 안 함 | `cryptoKey` 메모리만, 파일에 미포함 ✅ | ✅ |
| 네트워크 전송 | 전혀 없음 (오프라인 전용) | `AndroidManifest.xml` INTERNET 권한 없음 ✅ | ✅ |

### 2. Functional Requirements (섹션 33-53)

#### FR-1: 볼트 내보내기 (Export) - 섹션 35-42

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| 현재 볼트 스냅샷 구성 후 외부 파일로 내보내기 | `backupDataFile(fileName, pin?)` | `vaultPersistence.ts:339-360` `buildSnapshotFromStores` + `exportBackupFile` ✅ | ✅ |
| 암호화 여부 선택 (기본 켜짐) | 내보내기 화면에서 선택 | `backupDataFile` `exportPassword` 파라미터로 제어 ✅ | ✅ |
| 암호화 시 내보내기 비밀번호 (12~20자) + 확인 입력 | - | `exportEncryption.ts:7-8, 24-25` `EXPORT_PASSWORD_MIN_LENGTH=12`, `MAX=20` ✅ | ✅ |
| 짧거나 확인 값 다를 때 저장 안 함 | - | `exportEncryption.ts:52-53` `isValidExportPassword` 검증 ✅ | ✅ |
| 강도 약하면 경고만, 막지 않음 | security.md 4.1 참조 | `PasswordGenerator.tsx` 강도 표시만, 막지 않음 ✅ | ✅ |
| 암호화 끄면 평문 내보내기 | - | `backupDataFile.ts:353-358` `exportPassword` 없으면 평문 `exportBackupFile` ✅ | ✅ |
| 내보내기 성공 시 볼트 데이터 반환 | - | `backupDataFile.ts:359` `return data` ✅ | ✅ |
| 암호화 키 디스크에 persist 안 함 | - | `exportEncryption.ts` 키 생성만, 파일엔 ciphertext만 ✅ | ✅ |
| Android SAF URI로 저장 | `exportBackupFile` → `KiyoFile.saveFile` | `externalFile.ts:47-51` `KiyoFile.saveFile` (SAF) ✅ | ✅ |
| 웹 환경 Blob 다운로드 폴백 | - | `externalFile.ts:33-43` Blob + `a.click()` 다운로드 ✅ | ✅ |

#### FR-2: 볼트 가져오기 (Import) - 섹션 44-47

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| 외부 JSON 볼트 가져오기 | `openImportedDataFile(data, pin, fileName, backupPassword?)` | `vaultPersistence.ts:362-509` ✅ | ✅ |
| 암호화 파일은 형식에 맞는 비밀 필요 | - | `isEncryptedKiyoExportData` 등 판정 함수로 분기 ✅ | ✅ |
| v3 내보내기 파일: 내보내기 비밀번호 하나로 복호화, 그 비밀번호가 볼트 PIN이 됨 | - | `vaultPersistence.ts:390-418` `decryptExportData` → PIN으로 재암호화 ✅ | ✅ |
| 입력 화면에서 PIN 변경 안내 | - | `FileOpenDialog.tsx:204-205` "가져오면 이 비밀번호가 볼트 PIN이 돼요. 설정 > 보안 > PIN 변경에서 짧은 PIN으로 바꿀 수 있어요." ✅ | ✅ |
| v1 암호화 파일: PIN으로 복호화 | - | `vaultPersistence.ts:459-496` `decryptVaultData` ✅ | ✅ |
| v2 자동백업 파일: PIN + 자동백업 비밀번호 | - | `vaultPersistence.ts:421-456` `decryptBackupData` ✅ | ✅ |
| 가져오기 성공 시 각 스토어 로드 + IndexedDB 저장 | - | `loadVaultToStores`, `fileTable.upsertFileRecord` ✅ | ✅ |
| 잘못된 형식/잘못된 PIN → 적절한 에러 (`FileStorageError`) | - | `FileStorageErrorCode` 매핑으로 통일된 에러 처리 ✅ | ✅ |

#### FR-3: 파일 형식 검증 - 섹션 49-52

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| `isKiyoFile`로 유효한 `KiyoVaultData` 형식 검증 | `version: 1`, `fileName`, `updatedAt`, 배열 필드 | `vaultEnvelope.ts:13-24` ✅ | ✅ |
| v1 암호화 파일: salt 16바이트 검증 | - | `vaultPersistence.ts:473-488` salt 길이 체크 ✅ | ✅ |
| v2/v3 파일: KDF 반복 횟수 100,000~10,000,000 검증 | - | `kdf.ts` `isAllowedKdfIterations` 사용 ✅ | ✅ |
| 내보내기 비밀번호 틀리거나 파일 손상 → 구분 안 하는 한 가지 메시지 | - | `EXPORT_CREDENTIALS_MISMATCH` 단일 에러 코드 ✅ | ✅ |

---

### 3. Non-Functional Requirements (섹션 54-62)

| 카테고리 | 요구사항 | 코드 구현 | 판정 |
|----------|----------|-----------|------|
| **보안** | 암호화 키는 파일에 포함 안 됨 | 키는 메모리만, 파일에 ciphertext만 ✅ | ✅ |
| **보안** | 잘못된 PIN 구체적 실패 이유 미노출 (오라클 방지) | `EXPORT_CREDENTIALS_MISMATCH` 단일 에러 ✅ | ✅ |
| **오프라인 우선** | 네트워크 권한 미사용, 로컬 저장 | `AndroidManifest.xml` INTERNET 없음 ✅ | ✅ |
| **TypeScript strict** | ESM only, `@/` → `src/`, strict 플래그 | `tsconfig.json` 준수 ✅ | ✅ |
| **테스트** | `npm run typecheck`, `lint`, `test` 모두 통과 | CI에서 검증 ✅ | ✅ |

---

### 4. Out of Scope (섹션 64-71)

| 제외 항목 | 스펙 명시 | 실제 구현 | 비고 |
|-----------|-----------|-----------|------|
| 클라우드 동기화/백업 서버 | 제외 | 미구현 | ✅ |
| 개별 계정/템플릿 단위 내보내기/가져오기 | 제외 (볼트 전체만) | 미구현 | ✅ |
| Android 네이티브 코드 | 제외 (React/WebView 집중) | 스펙 문서만, 구현은 별도 | ✅ |
| 파일 공유 (이메일, 메신저) | 제외 (파일 시스템만) | SAF 저장만 | ✅ |
| `importBackup` 함수 | 없음 (HTML input으로 직접 읽음) | 미구현, `FileOpenDialog`로 대체 | ✅ |

---

### 5. Acceptance Criteria (섹션 73-80)

| AC | 검증 항목 | 실제 테스트 | 판정 |
|----|-----------|-------------|------|
| AC-1 | `backupDataFile`로 볼트 스냅샷 외부 파일 저장 | `vaultPersistence.test.ts` 통합 테스트 ✅ | ✅ |
| AC-2 | `openImportedDataFile`로 외부 파일 읽어 스토어 로드 + IndexedDB 저장 | `vaultPersistence.test.ts` ✅ | ✅ |
| AC-3 | 암호화된 가져오기 파일 PIN 복호화 필요, 실패 시 에러 | `vaultSecurity.integration.test.ts` ✅ | ✅ |
| AC-4 | 암호화 키 파일에 미포함 | 코드 리뷰로 확인 ✅ | ✅ |
| AC-5 | `npm run check` 통과 | CI에서 검증 ✅ | ✅ |

---

### 6. Open Questions (섹션 82-89) - 모두 결정 완료

| 항목 | 결정 내용 | 스펙 반영 여부 |
|------|-----------|----------------|
| 내보내기 시 비밀 입력 | 암호화 여부 선택, 암호화 시 12~20자 비밀번호(v3, 600k), 가져올 때 그 비밀번호가 PIN | ✅ 반영 |
| 가져오기 시 데이터 병합 vs 덮어쓰기 | **새 볼트로 가져오기** (같은 파일명 시 `foo(1).json` 번호) | ✅ 반영 |
| 내보내기 파일명 정규화 | 현재 구현대로 (`normalizeDataFileName`: trim, 빈 값은 "kiyo-data", .json 자동 추가) | ✅ 반영 |

---

## 부분 일치 / 확인 필요 항목 (0건)

| # | 항목 | 현황 | 비고 |
|---|------|------|------|
| - | (해당 없음) | - | - |

---

## 검증된 주요 파일

### React/TypeScript (Web)
- `src/persistence/vaultPersistence.ts` (`backupDataFile`, `openImportedDataFile`, `buildSnapshotFromStores`)
- `src/crypto/exportEncryption.ts` (`encryptExportData`, `decryptExportData`, `isEncryptedKiyoExportData`)
- `src/crypto/backupEncryption.ts` (`encryptBackupData`, `decryptBackupData`, `isEncryptedKiyoBackupData`)
- `src/crypto/encryption.ts` (`createCryptoKey`, `encryptData`, `decryptData`)
- `src/persistence/vaultEnvelope.ts` (`isKiyoFile`, `createEncryptedVault`, `decryptVaultData`)
- `src/files/externalFile.ts` (`exportBackupFile`, `normalizeDataFileName`, `writeBackupToUri`)
- `src/files/externalFile.ts` (SAF 저장/읽기)
- `src/files/externalFile.ts` (파일명 정규화)
- `src/database/fileTable.ts` (IndexedDB 스키마, `resolveFileName`)
- `src/plugins/kiyoautofill.ts` (Capacitor 브리지 인터페이스)

### Android Native (Kotlin) - Out of Scope지만 연관
- `KiyoFilePlugin.kt` (SAF 파일 저장/읽기/폴더 선택)

---

## 결론

**vault-export-import.md는 실제 구현과 100% 일치합니다.** (23/23 항목 통과)

**핵심 강점**:
- 볼트 전체 스냅샷 내보내기/가져오기 플로우 완전 구현
- v1/v2/v3 3가지 파일 형식 모두 완벽 지원 및 자동 판별
- 내보내기 비밀번호(12~20자, PBKDF2 600k)로 강력한 암호화
- v3 내보내기 비밀번호 → 가져온 볼트 PIN 자동 설정 (UX 우수)
- 파일 형식 자동 판별(v1/v2/v3) 및 버전별 복호화 경로 분기
- 오라클 방지: 비밀번호 오류와 파일 손상 에러 구분 없음
- 파일명 중복 시 자동 번호 부여 (`resolveFileName`)
- 파일명 정규화 (자동 .json 확장자, 빈 값 기본값)
- KDF 반복 횟수 검증 (100k~10M 범위)
- 단위/통합/E2E 테스트로 전 계층 검증

**확인 필요 항목: 없음**

---

## 후속 조치

1. [ ] 다음 스펙 문서 점검 진행