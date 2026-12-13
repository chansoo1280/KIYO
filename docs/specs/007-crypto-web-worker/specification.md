# Feature Specification: 암호화 연산 Web Worker 이관 (Crypto Operations to Web Worker)

**Feature Branch**: `feature/crypto-web-worker`

**Created**: 2026-12-12

**Status**: Draft

## Goal

PIN 입력→볼트 잠금 해제, 볼트 저장(암호화), 백업/내보내기/가져오기 시 발생하는 **PBKDF2 키 유도(100,000~600,000회) 및 AES-GCM 암/복호화** 연산을 메인 스레드에서 완전히 분리해 Web Worker에서 실행함으로써, **메인 스레드 블로킹 0ms, UI 응답성(INP) 상시 60fps 유지**를 달성한다.

## Context / Assumptions

### 현재 구현 현황

| 연산 | 위치 | 반복 횟수 | 호출 시점 |
|------|------|-----------|-----------|
| **PBKDF2 키 유도** | `src/crypto/encryption.ts::createCryptoKey()`<br>`src/crypto/kdf.ts::deriveKeyBytes()` | 100,000 (볼트)<br>600,000 (내보내기/백업) | 볼트 잠금 해제(`unlockVault`), 볼트 생성(`createDataFile`), PIN 변경(`changePin`), 내보내기/백업/가져오기 |
| **AES-GCM 암호화** | `src/crypto/encryption.ts::encryptData()`<br>`src/crypto/backupEncryption.ts::encryptBackupData()`<br>`src/crypto/exportEncryption.ts::encryptExportData()` | - | 볼트 저장(`saveVault`), 자동 백업, 수동 백업, 내보내기 |
| **AES-GCM 복호화** | `src/crypto/encryption.ts::decryptData()`<br>`src/crypto/backupEncryption.ts::decryptBackupData()`<br>`src/crypto/exportEncryption.ts::decryptExportData()` | - | 볼트 잠금 해제, 백업/내보내기 가져오기 |

### 아키텍처 제약 (헌법 §5 준수)

- **암호화 키(CryptoKey) 원본은 절대 메인 스레드에 노출되지 않음** — Worker 내부에서만 생성/보관, 메인 스레드로는 **암호문/평문만** 왕복
- **PIN/비밀번호는 메인 스레드에서 Worker로 일회성 전달** — Worker 내부에서 키 유도 후 즉시 폐기
- **IndexedDB(Dexie) 접근은 메인 스레드 전용** — Worker는 암호화 연산만 담당, 저장/조회는 메인 스레드
- **Android 네이티브 브리지(Capacitor) 호출은 메인 스레드 전용** — Worker에서 브리지 호출 불가

### 전제 조건

- React 19 + TypeScript + Vite 환경
- Web Worker 번들링: `vite-plugin-web-worker` 또는 Vite 내장 `?worker` import 방식 사용
- 통신: `Comlink` 라이브러리 권장 (타입 안전한 RPC, `postMessage` 직렬화 자동 처리)
- Worker 내 `crypto.subtle` 사용 가능 (모든 타겟 브라우저 지원: Chrome 37+, Firefox 34+, Safari 13+, WebView 10+)
- **SharedArrayBuffer/Atomics 불필요** — 단순 비동기 RPC 패턴으로 충분

## Functional Requirements

### FR-001: PBKDF2 키 유도 Worker 이관

**Given** 사용자가 PIN을 입력해 볼트 잠금 해제/생성/PIN 변경을 요청했을 때, **When** `createCryptoKey(pin, salt?)`가 호출되면, **Then** 메인 스레드는 PIN과 salt를 Worker로 전송하고, Worker는 `crypto.subtle.importKey` + `deriveKey`를 수행해 `CryptoKey`를 **Worker 내부 상태에 보관**한 뒤, 메인 스레드에는 **키 핸들(불투명 ID)**만 반환한다.

### FR-002: AES-GCM 암호화 Worker 이관

**Given** 볼트 저장/백업/내보내기 시 `encryptData(vaultData, keyHandle, salt)`가 호출되면, **When** Worker가 해당 `keyHandle`로 키를 찾아 `crypto.subtle.encrypt`를 수행하면, **Then** 암호문(`iv` + `ciphertext`)을 메인 스레드로 반환한다. **평문 볼트 데이터는 Worker로 전송되지 않음** — 메인 스레드에서 `JSON.stringify` 후 `Uint8Array`로 인코딩해 전송.

### FR-003: AES-GCM 복호화 Worker 이관

**Given** 볼트 잠금 해제/가져오기 시 `decryptData(encrypted, keyHandle)`가 호출되면, **When** Worker가 복호화 후 평문 `Uint8Array`를 반환하면, **Then** 메인 스레드에서 `JSON.parse`로 `KiyoVaultData` 복원. **복호화 키는 Worker 밖으로 나가지 않음**.

### FR-004: 키 생명주기 관리

- **키 생성**: `createCryptoKey` → Worker 내부 `Map<handle, CryptoKey>` 저장 → 핸들 반환
- **키 사용**: `encryptData`/`decryptData`/`verifyPin` → 핸들로 키 조회 → 연산 수행
- **키 폐기**: `releaseKey(handle)` 호출 시 `Map`에서 삭제, `cryptoKey.destroy()` 호출 (가능한 경우)
- **세션 종료**: `lockVault`/`closeDataFile` 시 Worker의 모든 키 일괄 폐기 (`clearAllKeys()`)

### FR-005: 기존 API 호환성 유지 (래퍼 계층)

**Given** 기존 코드(`vaultEnvelope.ts`, `vaultPersistence.ts`, `accountStore.ts` 등)가 `createCryptoKey`, `encryptData`, `decryptData`, `verifyPin`, `importKey`, `exportKey`를 호출할 때, **When** Worker 마이그레이션 후에도 **동일한 함수 시그니처·반환 타입·에러 동작**을 유지하면, **Then** 호출부 수정 **불필요** (내부 구현만 교체).

### FR-006: 에러 전파 일관성

**Given** Worker 내부에서 `crypto.subtle` 에러(DOMException: OperationError 등) 발생 시, **When** 메인 스레드로 전파되면, **Then** 기존 `FileStorageError` 매핑(`PIN_MISMATCH`, `INVALID_SALT` 등)과 **동일한 에러 코드/메시지**로 변환돼 던져진다.

### FR-007: 개발/테스트 환경 지원

- **Vitest 단위 테스트**: Worker 모킹(`vi.mock`)으로 동기 실행 가능하게 지원
- **E2E 테스트**: 실제 Worker 스폰돼 동작 검증 (`npm run test:e2e` 경로)
- **DevTools 디버깅**: Worker 콘솔 로그 메인 스레드로 포워딩 옵션 (`import.meta.env.DEV` 시)

## Non-Functional Requirements

| 영역 | 요구사항 |
|------|----------|
| **메인 스레드 블로킹** | 암호화 연산 전 과정에서 **Long Task 0개**, TBT 0ms |
| **지연 시간** | PIN 입력→잠금 해제 완료까지 **체감 지연 ≤ 300ms** (중급 폰 기준, 네트워크 없음) |
| **메모리** | Worker 힙 사용량 < 10MB (키 10개 동시 보관 시) |
| **보안** | 키 원본(`CryptoKey`) 메인 스레드 노출 0회, PIN/비밀번호 Worker 외부 잔류 0ms |
| **번들 크기** | `comlink` + Worker 엔트리 추가 시 gzip +5KB 이하 |
| **타입 안전성** | Comlink `Remote<CryptoWorkerAPI>`로 엔드투엔드 타입 추론 |

## Out of Scope

- **Web Crypto API 폴리필/대체** — 타겟 환경 모두 네이티브 지원
- **SharedWorker/Service Worker** — Dedicated Worker로 충분, 다중 탭 공유 불필요
- **스트리밍 암호화** — 볼트 크기 작음(일반 100KB 미만), 전체 버퍼 처리 유지
- **하드웨어 키/Keystore 연동** — Android Keystore(`kiyo_master_key`)는 네이티브 레이어 전용, Web Worker 범위 밖
- **백그라운드 동기화/오프라인 큐** — 네트워크 권한 없음, 해당 없음
- **암호화 알고리즘 변경** — PBKDF2+AES-GCM 유지, Argon2id 등 교체 별도 스펙

## Acceptance Criteria

| ID | 시나리오 | 검증 방법 |
|----|----------|-----------|
| AC-001 | 볼트 잠금 해제 (PIN 100k) | Performance 패널: 메인 스레드 Scripting < 10ms, Worker에서 키 유도 수행 확인 |
| AC-002 | 볼트 저장 (암호화) | 메인 스레드 Long Task 0개, 저장 완료까지 UI 응답성 유지 |
| AC-003 | 자동 백업 (600k) | 백업 중에도 스크롤/탭 전환 60fps 유지 |
| AC-004 | PIN 변경 | 구 PIN 검증 + 새 키 생성 모두 Worker, 메인 스레드 블로킹 없음 |
| AC-005 | 내보내기/가져오기 (600k) | 대용량 볼트(1000계정) 내보내기/가져오기 시 UI 멈춤 없음 |
| AC-006 | 키 폐기 검증 | `lockVault` 후 Worker `Map` 비어있음, 메모리 해제 확인 |
| AC-007 | 에러 매핑 | 틀린 PIN → `PIN_MISMATCH`, 손상된 파일 → `INVALID_FILE_FORMAT` 동일 동작 |
| AC-008 | 기존 테스트 통과 | `npm run test` (Vitest) 전체 통과, 모킹으로 Worker 없이도 테스트 가능 |
| AC-009 | 타입 체크 통과 | `npm run typecheck` 오류 0개, Comlink 타입 추론 동작 |
| AC-010 | 번들 크기 | `npm run build` 후 Worker 청크 gzip ≤ 15KB, 메인 청크 증가 ≤ 5KB |

## A/B Testing Criteria

| ID | 실험 항목 | 변수 | 측정 지표 | 성공 기준 |
|----|-----------|------|-----------|-----------|
| AB-001 | Worker ON vs OFF | `useCryptoWorker` 플래그 | **INP (p75)**, **TBT**, **Long Task 수**, 잠금 해제~완료 레이턴시 | Worker ON에서 INP ≤ 200ms, TBT = 0ms, Long Task 0개, 레이턴시 ≤ 300ms |
| AB-002 | 통신 라이브러리 | Comlink vs 직접 `postMessage` | 메인↔Worker 왕복 지연, 번들 크기, 타입 안전성(컴파일 에러) | Comlink에서 왕복 < 2ms, gzip +2KB, 타입 에러 0개 |
| AB-003 | 키 핸들 방식 | UUID vs 정수 ID vs Symbol | Map 조회 성능, 직렬화 오버헤드, 메모리 | UUID에서 조회 < 0.1ms, 직렬화 비용 무시 가능 |
| AB-004 | 동시 요청 처리 | 순차 큐 vs 병렬 처리 | 동시 암/복호화 5개 요청 시 총 처리 시간, 메인 스레드 블로킹 | 병렬에서 총 시간 ≤ 순차의 60%, 메인 스레드 0ms 블로킹 |
| AB-005 | Worker 수명주기 | 영구 Worker vs 요청당 생성/종료 | 콜드 스타트 지연, 메모리 누수, 리소스 사용량 | 영구 Worker에서 콜드 스타트 0ms, 1시간 실행 후 메모리 증가 < 2MB |

> **실험 방법**: 기능 플래그(`localStorage['crypto_worker']` 또는 `?cryptoWorker=1`)로 런타임 전환, `performance.measure()` + `PerformanceObserver`로 Worker 진입~완료 구간 측정, `web-vitals`로 INP/TBT 수집, 최소 100 세션/변수(잠금 해제/저장/백업 각 시나리오) 수집 후 통계적 유의성(p < 0.05) 검증.

## Open Questions

1. **Worker 통신 방식**: `Comlink` vs 직접 `postMessage` + `Promise` 래퍼
   - 선택지: A) Comlink (타입 안전, RPC 패턴, +2KB gzip), B) 직접 구현 (의존성 0, 보일러플레이트 필요)
   - **결정 완료**: **A) Comlink** — 타입 안전 RPC, TypeScript 추론 완비, 생태계 표준, gzip +2KB 수용 가능

2. **Worker 엔트리 번들링**: Vite `?worker` import vs 별도 `worker.ts` 엔트리 + `vite-plugin-web-worker`
   - 선택지: A) `import Worker from './crypto.worker?worker'` (Vite 내장, 단순), B) 플러그인으로 별도 청크 출력 (캐싱/공유 유리)
   - **결정 완료**: **A) Vite 내장 `?worker`** — `import Worker from './crypto.worker?worker'`, 설정 불필요, 단일 Worker에 충분

3. **키 핸들 직렬화**: `CryptoKey`는 structured clone 불가 → 핸들(string/number)로 대체
   - 선택지: A) `crypto.randomUUID()` 문자열, B) 증가하는 정수 ID, C) `Symbol` (Worker 내부만)
   - **결정**: A) `crypto.randomUUID()` — 디버깅 용이, 충돌 없음, 직렬화 안전

4. **동시성 제어**: 동시 다중 암호화 요청 시 Worker 내부 큐잉 필요?
   - 현재 UX: 볼트 잠금 해제/저장/백업은 순차적, 병렬 호출 거의 없음
   - **결정**: 비동기 병렬 처리 허용 (Worker 내 `Map`은 단일 스레드라 동시성 안전), 별도 큐 불필요

5. **기존 `crypto.subtle.importKey('raw', ...)` 용도**: `importKey`/`exportKey`는 백업/내보내기 키 로테이션에서만 쓰임
   - **결정**: 동일하게 Worker로 이관, API 시그니처 유지

6. **테스트 모킹 전략**: Vitest에서 Worker를 모킹해 동기 실행하게 할 인터페이스 설계
   - **추천**: `cryptoWorker.ts`에서 `createCryptoWorker()` 팩토리 export, 테스트 시 `vi.mock`으로 동기 구현 교체

## 참고 문서

- `src/crypto/encryption.ts` — 핵심 암호화 API (createCryptoKey, encryptData, decryptData, verifyPin, importKey, exportKey)
- `src/crypto/kdf.ts` — PBKDF2 키 유도 저수준 함수
- `src/crypto/backupEncryption.ts` — 자동 백업 암호화 (600k iterations)
- `src/crypto/exportEncryption.ts` — 내보내기 암호화 (600k iterations)
- `src/persistence/vaultEnvelope.ts` — createEncryptedVault, decryptVaultData (파이프라인 함수)
- `src/persistence/vaultPersistence.ts` — unlockVault, saveVault, changePin, createDataFile 등 고수준 플로우
- `src/store/sessionStore.ts` — SecuritySession (cryptoKey, salt 메모리 보관)
- `docs/specs/security.md` — 보안 스펙 (키 관리, PIN, 암호화 수준, 헌법 §5)
- `docs/specs/vault-session.md` — 볼트 세션/생명주기
- Comlink 문서: https://github.com/GoogleChromeLabs/comlink
- Vite Web Worker 가이드: https://vite.dev/guide/features.html#web-workers

## 구현 이력

- 2026-12-12: 스펙 초안 작성 (Specify 단계)