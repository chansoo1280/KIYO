# Specification: 데이터 마이그레이션 요구사항

## Goal

앱 버전 업그레이드 시 볼트 데이터, 설정, IndexedDB 스키마, 파일 형식 등 모든 저장 계층의 구조 변경에 대해 **데이터 손실 0, 사용자 개입 최소화, 롤백 가능**을 보장하는 마이그레이션 프레임워크를 정의한다.

## Context / Assumptions

### 현재 상태 (Current State)

| 저장 계층 | 현재 마이그레이션 지원 | 비고 |
|----------|---------------------|------|
| **볼트 파일 (KiyoVaultData)** | v1~v3 형식 동시 읽기 지원 (`isKiyoFile`, `isEncryptedKiyoVaultData`) | 버전업 시 새 버전 추가, 구버전 읽기 유지 |
| **IndexedDB (Dexie)** | `db.version(15)` — v13→v14→v15 누적 마이그레이션 (`accounts`/`templates` 테이블 드롭) | `src/database/db.ts` 업그레이드 훅 사용 |
| **localStorage (Zustand persist)** | `kiyo-session`만 `migrate` 함수 존재 (`migrateLastAutofillCount`) | `kiyo-settings`는 **버전/마이그레이션 없음** |
| **Android 네이티브 DB** | Room/SQLCipher 미사용 — 키 상실 시 DB 재생성 | `kiyo_master_key_N` 세대 관리로 키 래핑 마이그레이션만 지원 |
| **자동백업/내보내기 파일** | v2/v3 형식 KDF 반복 횟수 검증 (100k~10M) | 손상 파일 거부, 구버전 파일 읽기 지원 |

### 전제 조건 (Assumptions)

1. 타겟 플랫폼은 Android (API 26+) WebView 기반 Capacitor 앱이다.
2. 모든 데이터는 기기 로컬에만 저장되며 네트워크 동기화는 없다.
3. PIN, 볼트 키, 생체인증 키 등 비밀 값은 마이그레이션 대상이 아니다(메모리만, 또는 Keystore 보호).
4. 마이그레이션은 앱 시작 시 자동 실행되거나, 사용자 인증 후 명시적 동의를 거쳐 실행된다.
5. 헌법(CONSTITUTION.md) §5 보안 규칙(키 디스크 저장 금지, PIN 저장 금지 등)을 절대 위반하지 않는다.

## Functional Requirements

### FR-1: 마이그레이션 버전 관리

**Given** 앱에 내장된 마이그레이션 버전 카탈로그가 존재한다  
**When** 앱이 시작되거나 볼트가 열린다  
**Then** 현재 데이터 버전과 타겟 버전을 비교해 필요한 마이그레이션 단계 목록을 결정한다.

- 각 저장 계층별로 독립적인 버전 스키마를 가진다:
  - `vaultSchemaVersion`: 볼트 데이터 구조 버전 (현재 1)
  - `indexedDBSchemaVersion`: Dexie 스키마 버전 (현재 15)
  - `settingsSchemaVersion`: 설정 스키마 버전 (현재 1 — `version` 키 없으면 1로 간주)
  - `fileFormatVersion`: 볼트 파일 형식 버전 (현재 3 — v3 내보내기)
- 마이그레이션은 **단방향, 순차적, 멱등적**으로 실행된다 (v1→v2→v3, v2→v3 등).

### FR-2: 볼트 데이터 마이그레이션 (KiyoVaultData 구조 변경)

**Given** 열린 볼트의 `vaultSchemaVersion`이 현재 앱 버전보다 낮다  
**When** `migrateVaultData(oldData, fromVersion, toVersion)`이 호출된다  
**Then** 단계별 변환 함수로 새 구조로 변환된다.

- 변환 규칙 예시:
  - 필드 추가: 기본값으로 채움 (`autofillEnabled: false`, `packageNames: []`)
  - 필드 제거: 드롭 (데이터 손실 감수 — Out of Scope로 명시된 경우만)
  - 필드 타입 변경: 변환 함수 적용 (`string` → `string[]`, `number` → `string` 등)
  - 필드 리네임: 매핑 테이블로 처리
- 변환 중 예외 발생 시 **원본 데이터 보존**, 마이그레이션 중단, 사용자 알림.

### FR-3: IndexedDB 스키마 마이그레이션 (Dexie 업그레이드)

**Given** `db.version(N)`이 현재 앱의 타겟 버전보다 낮다  
**When** IndexedDB가 열린다  
**Then** Dexie `upgrade` 훅으로 순차 마이그레이션 실행.

- 기존 v13→v14→v15 패턴 준수:
  - 데이터 손실이 있는 작업(테이블 드롭)은 **사용자 데이터가 별도 백업(snapshot)에 보존된 경우만** 허용
  - `files` 테이블(PK=fileName)은 **절대 드롭하지 않음** — 볼트 원본 데이터 보관소
  - 새 테이블/인덱스 추가는 안전한 `table.add()`/`table.put()` 사용
- 마이그레이션 실패 시:
  - 트랜잭션 롤백 (Dexie 자동)
  - 앱은 이전 스키마로 계속 동작 가능해야 함 (읽기 전용 모드 등)

### FR-4: 설정 마이그레이션 (localStorage zustand persist)

**Given** `settingsSchemaVersion`이 현재보다 낮거나 `version` 키가 없음(버전 1로 간주)  
**When** `useSettingsStore`가 초기화된다 (`persist` 미들웨어 `onRehydrateStorage`)  
**Then** 저장된 설정 객체에 대해 버전별 변환 함수 실행 후 새 버전 저장.

- 필수 변환 케이스:
  - 키 리네임: `oldKey` → `newKey` (값 보존)
  - 값 타입 변경: 파싱/변환 (`"30m"` → `1800000` ms 등)
  - 새 필드 추가: 기본값 주입
  - 허용값 변경: 유효하지 않은 값 → 기본값으로 폴백
- `kiyo-session`의 기존 `migrate` 패턴(`migrateLastAutofillCount`) 참고 구현.

### FR-5: 볼트 파일 형식 마이그레이션 (읽기 호환성)

**Given** 구버전 볼트 파일(v1 평문, v1 암호화, v2 자동백업)을 연다  
**When** `decryptVaultData` / `openImportedDataFile`이 호출된다  
**Then** 형식 판별 후 해당 복호화 로직으로 현재 메모리 구조(`KiyoVaultData` v1)로 로드.

- **쓰기 시점 마이그레이션**: 볼트 저장(`saveVault`) 시 항상 **현재 최신 파일 형식(v3 내보내기 포맷 또는 v1 암호화)**으로 쓴다.
- 구버전 파일 읽기 로직은 **영구 유지** (삭제 금지) — 사용자가 수년 전 백업 파일을 열 수 있어야 함.
- `e2e/fixtures/vault-files/` 샘플과 `e2e/16-vault-file-versions.spec.ts`로 회귀 검증.

### FR-6: 마이그레이션 실행 제어 및 사용자 동의

**Given** 마이그레이션이 필요한 상태다  
**When** 앱 시작 또는 볼트 열기 시점  
**Then** 다음 정책으로 실행:

| 마이그레이션 유형 | 실행 시점 | 사용자 동의 | 실패 시 동작 |
|----------------|----------|----------|------------|
| 볼트 데이터 구조 변경 | 볼트 잠금 해제 후, 스토어 초기화 전 | 불필요 (자동, 데이터 보존 원칙) | 원본 유지, 에러 표시, 볼트 열기 중단 |
| IndexedDB 스키마 업그레이드 | 앱 시작, DB 오픈 시 | 불필요 (자동, Dexie 트랜잭션) | 롤백, 읽기 전용 모드 진입, 알림 |
| 설정 마이그레이션 | 앱 시작, 스토어 하이드레이션 시 | 불필요 (자동, 값 보존) | 기본값 폴백, 경고 로그만 |
| 파일 형식 업그레이드 (쓰기) | 볼트 저장/백업 시 | 불필요 (자동, 최신 형식으로 저장) | 저장 실패 알림, 기존 파일 유지 |

- **데이터 손실 위험이 있는 마이그레이션**(필드 제거, 테이블 드롭 등)은 별도 확인 다이얼로그 표시 후 실행.

### FR-7: 마이그레이션 롤백 및 복구

**Given** 마이그레이션 중 예외 발생 또는 검증 실패  
**When** `rollbackMigration(layer, fromVersion, toVersion)` 또는 사용자가 "복구" 선택  
**Then** 원본 데이터로 복원.

- 롤백 전략:
  - **볼트 데이터**: 원본 `KiyoVaultData` 객체 메모리 보관 → 실패 시 원본으로 스토어 재초기화
  - **IndexedDB**: Dexie 트랜잭션 자동 롤백 + `files` 테이블 원본 보존 → DB 재오픈
  - **설정**: 하이드레이션 전 원본 localStorage 값 보관 → 실패 시 복원
  - **파일**: 원본 파일 덮어쓰기 금지 — 새 파일명으로 저장 후 원본 교체(atomic rename)
- 복구 불능 시: 사용자에게 "데이터 내보내기 후 재설치" 가이드 제공.

### FR-8: 마이그레이션 로깅 및 진단

**Given** 마이그레이션이 실행된다  
**When** 각 단계 완료/실패  
**Then** 구조화된 로그 기록 (콘솔/파일 — 릴리스 빌드에서 PIN/키/비밀번호 마스킹).

| 로그 필드 | 예시 |
|----------|------|
| `layer` | `"vault"`, `"indexedDB"`, `"settings"`, `"fileFormat"` |
| `fromVersion` | `1` |
| `toVersion` | `2` |
| `step` | `"addField:autofillEnabled"`, `"dropTable:accounts"` |
| `status` | `"started"`, `"completed"`, `"failed"`, `"rolledBack"` |
| `durationMs` | `42` |
| `error` | (실패 시) 에러 메시지 — 비밀 값 마스킹 |

## Non-Functional Requirements

| 카테고리 | 요구사항 | 측정/검증 방법 |
|----------|----------|---------------|
| **보안** | 마이그레이션 중 PIN, 볼트 키, 생체 키 등 비밀 값이 디스크/로그에 평문 노출되지 않음 | 코드 리뷰, `security.md` S-7 준수 |
| **보안** | 마이그레이션 코드 경로에서도 `cryptoKey` 메모리 보관 원칙 준수 | `sessionStore.partialize` 검증 |
| **데이터 무결성** | 모든 마이그레이션은 원자적(전부 성공 또는 전부 롤백) | 단위 테스트: 예외 주입 → 롤백 검증 |
| **하위 호환성** | 구버전 볼트 파일(v1~v3) 무기한 읽기 가능 | `e2e/16-vault-file-versions.spec.ts` 회귀 테스트 |
| **성능** | 볼트 데이터 마이그레이션 1만 개 계정 기준 1초 이내 완료 (동기 처리) | 벤치마크 테스트 |
| **오프라인 우선** | 네트워크 의존성 없음, 로컬만으로 완결 | 정적 분석, 빌드 검증 |
| **TypeScript** | 헌법 §3 개별 strict 플래그 준수 (`noUnusedLocals` 등) | `npm run typecheck` |
| **테스트** | `npm run typecheck`, `npm run lint`, `npm run test` 모두 통과 | CI 검증 |

## Out of Scope (명시적 제외)

다음 항목은 본 마이그레이션 스펙 범위에 포함하지 않는다. 실제 구현이 존재하더라도 '나중에 구현 예정'으로 명시한다.

1. **클라우드 동기화/백업 서버 마이그레이션**: 모든 데이터 기기 로컬 저장.
2. **Android 네이티브(Kotlin) DB 스키마 마이그레이션**: Room 미사용, 키 상실 시 DB 재생성 정책 따름 (`security.md` 3.1, 6장).
3. **생체인증 키/Autofill 키 마이그레이션**: Keystore 세대 관리(`kiyo_master_key_N`)로 처리 — 별도 `android-security` 스펙.
4. **UI 컴포넌트**: 마이그레이션 진행/실패 다이얼로그 UI는 별도 `ui.md` 스펙.
5. **필드 제거에 따른 데이터 손실 허용**: 제거가 필요한 필드는 별도 계획 수립 후 사용자 동의 하에 진행 (본 스펙에서는 "데이터 손실 0" 원칙 유지).
6. **자동백업 폴더 구조 마이그레이션**: `auto-backup.md` 4.2 규칙 따름.

## Acceptance Criteria

이 spec이 완료됐다고 판단할 조건:

1. **AC-1**: 각 저장 계층(볼트 데이터, IndexedDB, 설정, 파일 형식)별 독립적 버전 관리 및 마이그레이션 파이프라인이 정의됨.
2. **AC-2**: 볼트 데이터 구조 변경 시 단계별 변환 함수(`migrateVaultData`)가 구현되고, 예외 시 원본 보존 검증됨 (단위 테스트).
3. **AC-3**: Dexie 스키마 업그레이드(`db.version(N)`)가 트랜잭션 롤백과 `files` 테이블 보존으로 안전하게 동작함 (통합 테스트).
4. **AC-4**: `useSettingsStore` persist에 `version`과 `migrate` 함수가 추가되어 설정 마이그레이션이 자동 실행됨 (단위 테스트).
5. **AC-5**: 구버전 볼트 파일(v1 평문, v1 암호화, v2 자동백업, v3 내보내기) 모두 현재 앱에서 열림 (E2E 회귀 테스트).
6. **AC-6**: 마이그레이션 실패 시 롤백/복구 경로가 각 계층별로 정의되고 테스트됨.
7. **AC-7**: 마이그레이션 실행 로그가 구조화되어 기록되며, 비밀 값 마스킹 검증됨.
8. **AC-8**: `npm run typecheck`, `npm run lint`, `npm run test` 모두 통과.
9. **AC-9**: 헌법 §8 위반 체크리스트 전 항목 통과.

## Open Questions (미결정 사항 — 추측하지 않음)

| 항목 | 현황 |
|------|------|
| **마이그레이션 버전 카탈로그 저장 위치** | **결정 완료: 앱 번들에 내장 (정적 JSON/TS)** — 빌드 타임에 버전 정의, 배포 간편, 런타임 변경 불가. 마이그레이션 정의는 앱 코드와 1:1 버전 관리. |
| **볼트 데이터 마이그레이션 트리거** | **결정 완료: 볼트 잠금 해제 직후** (`unlockVault` 성공 후, `loadVaultToStores` 전) — 사용자가 PIN 입력 후 바로 최신 구조로 로드, 실패 시 볼트 열기 차단. `vaultPersistence.ts` 파이프라인에 자연스럽게 통합. |
| **설정 스키마 초기 버전** | **결정 완료: `settingsSchemaVersion: 1`부터 시작** — `version` 키가 없는 기존 설정은 버전 1과 동등으로 간주. 마이그레이션 로직에서 `version` 없음 = `1`로 처리, `fromVersion < 1` 체크만 수행. `kiyo-session`의 `migrateLastAutofillCount` 패턴 준용. |
| **대용량 볼트(1만+ 계정) 마이그레이션 성능** | **결정 완료: 동기 처리 유지** — `migrateVaultData` 동기 함수로 전체 순회. 1만 계정 기준 ~1초 이내 예상. `vaultPersistence.ts` 파이프라인 동기식과 일관성 유지, 청크/Worker 도입 복잡도 대비 이득 작음. 추후 벤치마크 측정 후 필요시 최적화. |
| **마이그레이션 이력 사용자 조회 기능** | **결정 완료: 표시 안 함** — 내부 로그만 남기고 사용자 노출 없음. 프라이버시/보안상 안전. 일반 사용자에겐 "앱 업데이트 후 첫 실행 시 자동 마이그레이션 완료" 토스트 정도만 표시. 개발/디버깅용은 콘솔 로그(릴리스 빌드 마스킹) 또는 `adb logcat`으로 확인. |
| **파일 형식 v4 도입 기준** | **결정 완료: KDF/암호화 알고리즘 변경 OR 볼트 데이터 구조(KiyoVaultData) 필수 필드 추가·타입 변경 시** — 둘 중 하나 해당 시 v4로 올림. 선택적 필드 추가는 버전업 안 함 (기존 `data-structure.md` 정책 준수). 사용자 노출 없는 내부 기술 필드. |

## 참고 문서

- `CONSTITUTION.md` — 프로젝트 헌법, §5 보안 규칙, §8 위반 체크리스트
- `docs/specs/data-structure.md` — 데이터 구조 스펙 (볼트/파일/IndexedDB/설정 형식)
- `docs/specs/security.md` — 보안 스펙 (키 관리, PIN, 자동 잠금, 내보내기/가져오기)
- `docs/specs/vault-persistence.md` — Vault 저장 구조 아키텍처 (Coordinator 패턴)
- `docs/specs/vault-session.md` — 볼트 생명주기/세션 (잠금/해제/닫기)
- `docs/specs/vault-export-import.md` — 볼트 내보내기/가져오기 (파일 형식 v1~v3)
- `docs/specs/settings.md` — 앱 설정 스펙 (localStorage persist, 마이그레이션 미구현)
- `docs/specs/vault-metadata.md` — 볼트 메타데이터 (마이그레이션 Out of Scope 명시)
- `src/database/db.ts` — Dexie 스키마 버전 15, 업그레이드 훅
- `src/store/settingsStore.ts` — `useSettingsStore`, persist 설정 (마이그레이션 미구현)
- `src/store/sessionStore.ts` — `SecuritySession`, `partialize` (마이그레이션 패턴 참조)
- `src/crypto/encryption.ts` — `decryptVaultData`, `encryptData`, 형식 판별 함수
- `src/persistence/vaultEnvelope.ts` — `createEncryptedVault`, `persistVaultRecord` 파이프라인
- `e2e/fixtures/vault-files/` — 볼트 파일 버전별 샘플
- `e2e/16-vault-file-versions.spec.ts` — 파일 버전 호환성 E2E 테스트
