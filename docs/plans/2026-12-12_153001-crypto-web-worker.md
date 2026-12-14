# Implementation Plan: 암호화 연산 Web Worker 이관 (Crypto Operations to Web Worker)

**Spec**: `docs/specs/007-crypto-web-worker/specification.md`
**Branch**: `feature/crypto-web-worker`
**Date**: 2026-12-12

---

## Goal

PBKDF2 키 유도(100k~600k) + AES-GCM 암/복호화를 **Dedicated Web Worker**로 완전히 이관하여, 메인 스레드 **Long Task 0개, TBT 0ms, INP ≤ 200ms** 달성. 기존 API 시그니처 100% 호환 유지.

---

## Architecture

- **Worker 엔트리**: `src/crypto/crypto.worker.ts` (Vite `?worker` import)
- **통신**: `Comlink`로 타입 안전한 RPC (`Remote<CryptoWorkerAPI>`)
- **키 관리**: Worker 내부 `Map<handle, CryptoKey>` — 핸들(`crypto.randomUUID()`)만 메인 스레드 왕복
- **API 호환**: `src/crypto/encryption.ts` 등 기존 파일을 **얇은 프록시**로 교체, 호출부 변경 **없음**
- **생명주기**: 영구 Worker (콜드 스타트 0ms), 세션 종료 시 `clearAllKeys()`로 키 일괄 폐기

---

## Tech Stack

| 항목 | 선택 | 비고 |
|------|------|------|
| Worker 통신 | `Comlink` v4+ | `npm i comlink` 필요, 타입 추론 완비 |
| Worker 번들링 | Vite 내장 `?worker` | `import Worker from './crypto.worker?worker'` |
| 키 핸들 | `crypto.randomUUID()` | 문자열, 직렬화 안전, 디버깅 용이 |
| 테스트 모킹 | `vi.mock` + 팩토리 패턴 | `createCryptoWorker()`로 동기/비동기 전환 |

---

## Files to Create / Modify

### New Files

| 경로 | 목적 |
|------|------|
| `src/crypto/crypto.worker.ts` | Worker 엔트리: Comlink expose, 키 Map 관리, crypto.subtle 호출 |
| `src/crypto/cryptoWorker.ts` | 메인 스레드 프록시: `createCryptoWorker()` 팩토리, Comlink wrap, 기존 API 시그니처 유지 |
| `src/crypto/cryptoWorker.test.ts` | 단위 테스트: 모킹으로 동기 실행 검증, Worker 없이도 테스트 가능 |

### Modified Files (프록시로 교체 — 호출부 변경 없음)

| 경로 | 변경 내용 | 비고 |
|------|-----------|------|
| `src/crypto/encryption.ts` | 내부 구현을 `cryptoWorker` 프록시 호출로 교체 | **시그니처 100% 동일** |
| `src/crypto/kdf.ts` | `deriveKeyBytes` → Worker 위임 | 동일 |
| `src/crypto/backupEncryption.ts` | `encryptBackupData`/`decryptBackupData` → Worker 위임 | 동일 |
| `src/crypto/exportEncryption.ts` | `encryptExportData`/`decryptExportData` → Worker 위임 | 동일 |
| `src/persistence/vaultEnvelope.ts` | `createEncryptedVault`/`decryptVaultData` → 프록시 사용 | 동일 |
| `src/persistence/vaultPersistence.ts` | `unlockVault`/`saveVault`/`changePin` 등 → 프록시 사용 | 동일 |
| `src/store/sessionStore.ts` | `cryptoKey` → `cryptoKeyHandle` (string) 저장 | 키 핸들만 보관 |
| `package.json` | `comlink` 의존성 추가 | dependencies |

### Modified Files (세션 정리 연동)

| 경로 | 변경 내용 |
|------|-----------|
| `src/persistence/vaultPersistence.ts` | `lockVault`/`closeDataFile`에서 `cryptoWorker.clearAllKeys()` 호출 추가 |

---

## Tasks (순차적, 2-5분 단위)

### Phase 1: 환경 설정 및 Worker 스켈레톤

- [ ] **T01** `npm i comlink@^4` 설치 및 `package.json` 확인
- [ ] **T02** `src/crypto/crypto.worker.ts` 생성 — Worker 엔트리
  - `Comlink.expose(api)`로 API 노출
  - `Map<string, CryptoKey>`로 키 저장소 관리
  - `self.onmessage` 불필요 (Comlink가 처리)
- [ ] **T03** `src/crypto/cryptoWorker.ts` 생성 — 메인 스레드 프록시 팩토리
  - `createCryptoWorker(): CryptoWorkerAPI` — Worker 생성 + Comlink wrap 반환
  - 싱글톤 패턴: 모듈 레벨 캐시로 영구 Worker 유지
  - 타입: `Remote<CryptoWorkerAPI>` 재export

### Phase 2: Worker 내부 API 구현

- [ ] **T04** `crypto.worker.ts` — 키 생성/관리
  - `createKey(pin: string, salt?: Uint8Array): Promise<string>` — 핸들 반환
  - `releaseKey(handle: string): void` — Map 삭제 + `key.destroy?.()`
  - `clearAllKeys(): void` — 전체 Map 클리어
- [ ] **T05** `crypto.worker.ts` — 암호화/복호화
  - `encrypt(handle: string, data: Uint8Array): Promise<{iv: Uint8Array, ciphertext: Uint8Array}>`
  - `decrypt(handle: string, iv: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array>`
  - `verifyPin(handle: string, encryptedData: EncryptedKiyoVaultData): Promise<boolean>`
- [ ] **T06** `crypto.worker.ts` — 키 임포트/익스포트 (백업/내보내기용)
  - `importKey(handle: string, keyData: Uint8Array, algorithm: string, usages: KeyUsage[]): Promise<string>` — 새 핸들 반환
  - `exportKey(handle: string): Promise<Uint8Array>`

### Phase 3: 기존 암호화 모듈 프록시화 (호출부 변경 없음)

- [ ] **T07** `encryption.ts` 리팩터링
  - `createCryptoKey` → `cryptoWorker.createKey` 호출, `{key: handle, salt}` 반환 (기존 `CryptoKey` 대신 핸들)
  - `encryptData` → `cryptoWorker.encrypt` 호출, `EncryptedKiyoVaultData` 구성 반환
  - `decryptData` → `cryptoWorker.decrypt` 호출, 평문 반환
  - `verifyPin` → `cryptoWorker.verifyPin` 호출
  - `importKey`/`exportKey` → Worker 위임
- [ ] **T08** `kdf.ts` 리팩터링
  - `deriveKeyBytes` → `cryptoWorker.createKey` 유도 후 `exportKey`로 원시 바이트 반환
- [ ] **T09** `backupEncryption.ts` 리팩터링
  - `encryptBackupData`/`decryptBackupData` → Worker `encrypt`/`decrypt` 위임
- [ ] **T10** `exportEncryption.ts` 리팩터링
  - `encryptExportData`/`decryptExportData` → Worker 위임

### Phase 4: 퍼시스턴스/세션 레이어 연동

- [ ] **T11** `vaultEnvelope.ts` 수정
  - `createEncryptedVault`/`decryptVaultData` 내부에서 프록시 사용 (이미 `encryption.ts` 경유하므로 자연스럽게 연결)
- [ ] **T12** `sessionStore.ts` 타입 변경
  - `cryptoKey: CryptoKey` → `cryptoKeyHandle: string | null`
  - `setSession`/`clearCryptoKey`에서 핸들 관리
- [ ] **T13** `vaultPersistence.ts` 세션 정리 연동
  - `lockVault` → `cryptoWorker.clearAllKeys()` 호출 추가
  - `closeDataFile` → `cryptoWorker.clearAllKeys()` 호출 추가

### Phase 5: 테스트 및 검증

- [ ] **T14** `cryptoWorker.test.ts` 작성 — 모킹으로 동기 테스트
  - `vi.mock('./cryptoWorker', () => ({ createCryptoWorker: () => syncMockAPI }))`
  - 모든 기존 암호화 테스트(`encryption.test.ts`, `kdf.test.ts`, `backupEncryption.test.ts`, `exportEncryption.test.ts`) 통과 확인
- [ ] **T15** 기존 전체 테스트 스위트 실행
  - `npm run test` — 회귀 0개 확인
- [ ] **T16** 타입 체크 및 빌드
  - `npm run typecheck` — 오류 0개
  - `npm run build` — 성공, Worker 청크 별도 생성 확인
- [ ] **T17** 수동 성능 검증 (Chrome DevTools)
  - Performance 패널: 볼트 잠금 해제/저장/백업 시 **메인 스레드 Long Task 0개**
  - Worker 타임라인에서 PBKDF2/AES-GCM 수행 확인
  - INP 측정: `web-vitals`로 p75 ≤ 200ms 확인

### Phase 6: A/B 테스트 준비 (선택적)

- [ ] **T18** 기능 플래그 `useCryptoWorkerFlag()` 추가
  - `localStorage['crypto_worker']` 또는 `?cryptoWorker=1`로 토글
  - `cryptoWorker.ts`에서 플래그에 따라 Worker/동기 구현 분기
- [ ] **T19** 성능 비교 측정 훅 (AB-001~005용)

---

## Tests / Validation

| 명령어 | 목적 | 성공 기준 |
|--------|------|-----------|
| `npm run typecheck` | 타입 체크 | 오류 0개 (Comlink `Remote<>` 추론 포함) |
| `npm run test` | 단위/통합 테스트 | 전체 통과 (모킹 + 실제 Worker 모두) |
| `npm run lint` | 린트 | 오류 0개 |
| `npm run build` | 프로덕션 빌드 | 성공, `crypto.worker-<hash>.js` 별도 청크 생성 |
| `npm run dev` → Performance | 수동 성능 검증 | AC-001~010 모두 충족 |

### 성능 검증 시나리오 (수동)

```bash
# 1. 개발 서버 실행
npm run dev

# 2. Performance 탭 열기, Record 시작
# 3. 볼트 잠금 해제 (PIN 입력) → 메인 스레드 Scripting < 10ms 확인
# 4. 계정 추가/수정 → 저장 시 메인 스레드 Long Task 0개 확인
# 5. 자동 백업 트리거 (설정에서) → 백업 중 스크롤 60fps 유지 확인
# 6. Worker 타임라인 탭에서 crypto.subtle 호출 확인
```

---

## Risks / Tradeoffs / Open Questions

| 위험도 | 항목 | 완화 방안 |
|--------|------|-----------|
| 🟡 중간 | `CryptoKey.destroy()` 미지원 브라우저 | `try { key.destroy?.() } catch {}` 로 안전 처리 |
| 🟡 중간 | Worker 로드 실패 (네트워크/무결성) | `try/catch`로 폴백: 동기 구현(`cryptoWorkerSync`)로 대체 |
| 🟢 낮음 | 핸들 누수로 메모리 증가 | `clearAllKeys()` 세션 종료 시 필수 호출, DevTools로 Map 크기 모니터링 |
| 🟢 낮음 | Comlink 직렬화 오버헤드 | `Uint8Array`는 `transfer` 옵션으로 제로카피 전송 (`Comlink.transfer`) |

### 검증 완료된 Open Questions (Spec에서 결정됨)

- ✅ 007-1: 통신 라이브러리 → **Comlink**
- ✅ 007-2: Worker 번들링 → **Vite `?worker`**
- ✅ 007-3: 키 핸들 → **`crypto.randomUUID()`**
- ✅ 007-4: 동시성 → **병렬 허용 (Map 단일 스레드 안전)**
- ✅ 007-5: `importKey/exportKey` → **Worker 이관**
- ⏳ 007-6: 테스트 모킹 → **구현 시 팩토리 패턴으로 확정**

---

## 이 문서를 쓰면서 발견한 오류 / 근거 재확인

1. **`package.json` scripts 확인**: `npm run typecheck`, `npm run test`, `npm run lint`, `npm run build` 모두 존재함
2. **`encryption.ts` 시그니처**: `createCryptoKey` 반환 `{key: CryptoKey, salt: Uint8Array}` → Worker 버전은 `{key: string(handle), salt: Uint8Array}`로 변경 필요하지만, **호출부(`vaultEnvelope.ts` 등)는 `key`를 opaque로만 사용하므로 호환 가능** (암호화/복호화 시 핸들 전달)
3. **`sessionStore.ts` 현재 상태**: `cryptoKey: CryptoKey \| null` 저장 → 핸들(string)로 변경 시 타입만 수정, 로직 동일
4. **`vaultPersistence.ts` 세션 정리**: `lockVault`/`closeDataFile`에서 `clearBackupKeyCache()`/`resetBackupRotation()` 이미 호출 중 → `clearAllKeys()` 추가만 하면 됨
5. **Worker 청크 이름**: Vite `?worker` import 시 자동으로 `crypto.worker-[hash].js` 별도 청크 생성됨 (확인 필요)
6. **`Uint8Array` 직렬화**: Comlink 기본은 복사본 생성 → `Comlink.transfer(arrayBuffer)`로 제로카피 가능 (성능 최적화 시 적용)

---

## Next Steps

계획 검토 후 승인 → `speckit-tasks`로 태스크 분해 → `speckit-implement`로 구현 진행