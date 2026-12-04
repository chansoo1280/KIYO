# Implementation Plan: 내보내기 파일 보호 강화

**Branch**: `claude/export-password-v2` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Summary

암호화 내보내기를 "볼트 PIN 100k(v1)"에서 "내보내기 비밀번호(12~20자) + PBKDF2-SHA256 600k(v3)"로 바꾼다. 가져오기는 v3 파일이면 내보내기 비밀번호 하나만 받고, 그 비밀번호를 가져온 볼트의 PIN으로 쓴다. 가져온 뒤 PIN 변경 안내를 보여 준다. v1·v2 가져오기는 그대로 둔다. 파일에 적힌 KDF 반복 횟수는 허용 범위 안일 때만 쓴다(v2에도 적용, 보안 점검 L-5).

## Technical Context

- 언어/런타임: TypeScript(strict), React 19, Vite, Capacitor 8 WebView. Web Crypto(`crypto.subtle`)만 사용.
- 저장: IndexedDB(Dexie) `kiyo-db.files`의 볼트 파일 문자열은 바뀌지 않는다(가져온 볼트는 v1 암호화로 저장).
- 테스트: Vitest(단위·통합), Playwright web e2e(`e2e/07`, `e2e/16`).
- 성능 목표: 중급 기기에서 600k 유도 3초 안(SC-003). 자동백업이 이미 같은 값을 쓰므로 실측 기준이 있다.
- Android 네이티브 변경 없음.

## Constitution Check

| 항목 | 결과 |
| --- | --- |
| §5 PIN 저장 금지, 볼트 키 평문 저장 금지 | 통과. 내보내기 비밀번호(가져온 볼트의 PIN)는 저장하지 않는다 |
| §5 PBKDF2 횟수 "경로별 고정" | **헌법 수정 필요**. 새 경로 "내보내기 키 600k"를 §4 암호화 제약, §5 표, §8 체크리스트에 더한다. 형식 버전업(v3) 동반이라 §5의 조건을 충족한다. 사용자 결정(2026-12-04, 보안 점검 H-2 "새 형식 + 내보내기 암호 강화")에 근거. 헌법 §9 절차대로 이 PR에서 헌법을 먼저 고치고 버전을 올린다 |
| §5 Keystore 허용 목록 | 해당 없음(Keystore 미사용) |
| §4 볼트 전체 객체 암호화 | 통과. `KiyoVaultData` 전체를 한 블록으로 |
| §4 Vault Persistence Coordinator | 통과. 내보내기·가져오기는 `vaultPersistence.ts`에서만 store와 파일 저장을 함께 다룬다 |
| §5 네트워크 금지 | 통과 |
| §6 crypto 변경 시 통합 테스트 | 계획에 포함 |
| §3 주석 금지 | 통과 |
| §10 필수 스펙 문서 갱신 | `security.md`, `data-structure.md`, `vault-export-import.md`를 같은 PR에서 갱신 |

## 설계

### 파일 형식 v3 (data-model.md 참고)
`{ version: 3, encrypted: true, protection: "export-password", kdf: { name: "PBKDF2", hash: "SHA-256", iterations }, salt, iv, ciphertext }`

### 코드 변경
1. `src/crypto/kdf.ts`(신규): `deriveKeyBytes(secret, salt, iterations)`(PBKDF2-SHA256 → 256비트), `isAllowedKdfIterations(n)`(100,000~10,000,000 정수). `backupEncryption.ts`의 유도 함수가 이것을 쓰도록 옮긴다.
2. `src/crypto/exportEncryption.ts`(신규): `EXPORT_KDF_ITERATIONS = 600_000`, `EXPORT_PASSWORD_MIN_LENGTH = 12`, `EXPORT_PASSWORD_MAX_LENGTH = MAX_PIN_LENGTH`(20), `isEncryptedKiyoExportData`, `encryptExportData(data, password)`, `decryptExportData(file, password)`. 판별 함수는 반복 횟수 범위도 확인한다.
3. `backupEncryption.ts`: `isEncryptedKiyoBackupData`가 반복 횟수 범위를 확인한다(L-5).
4. `vaultPersistence.ts`
   - `backupDataFile(fileName, exportPassword?)`: 비밀번호가 있으면 v3로 암호화. 길이 규칙은 여기서도 확인(UI 우회 방지).
   - `openImportedDataFile(data, fileName, credentials)`: 인자를 객체로 바꾼다. `{ pin?, backupPassword? }`. v3면 `pin` 칸에 받은 내보내기 비밀번호로 복호화하고 같은 값으로 v1 볼트를 새로 만든다(v2 복원 경로와 같은 순서: 세션 설정 → store 로드 → IndexedDB 저장 → 자동백업 키 초기화 → 저장).
5. 오류 코드: `FileStorageErrorCode.EXPORT_PASSWORD_REQUIRED`, `EXPORT_CREDENTIALS_MISMATCH`. 화면 메시지는 "비밀번호가 맞지 않거나 파일이 손상됐어요" 하나(S-5).
6. UI
   - 새 `ExportFileDialog`(설정 > 데이터 "백업 파일 저장"): 파일 이름, 암호화 체크(기본 켜짐), 비밀번호·확인(`type=password`), `PasswordStrengthMeter`. 길이 미달·불일치면 버튼 비활성 + 안내. 볼트 생성용 `FileCreateDialog`는 그대로 둔다.
   - `FileOpenDialog`: 파일 종류에 `"export"` 추가. 이 종류면 PIN 칸 대신 "내보내기 비밀번호" 칸 하나(12~20자)를 보여 준다.
   - 가져오기 성공 후(v3일 때만) "설정 > PIN 변경에서 짧은 PIN으로 바꿀 수 있어요" 안내(토스트 또는 알림 한 줄).
   - `Home.tsx`, `DataSection.tsx`: 새 인자 형태로 호출하고 새 오류 코드를 메시지로 바꾼다.

### 바꾸지 않는 것
- 일상 잠금 해제(볼트 100k), v1 볼트 저장 형식, 자동백업(v2) 생성, 평문 내보내기.

## 테스트

| 종류 | 내용 |
| --- | --- |
| 단위 `kdf.test.ts` | 범위 경계(99,999 / 100,000 / 10,000,000 / 10,000,001, 소수·음수) |
| 단위 `exportEncryption.test.ts` | 왕복, 틀린 비밀번호 실패, 매번 다른 salt·IV, 파일 필드(KDF 메타 600k), 판별 함수가 v1·v2·범위 밖 반복 횟수를 거부 |
| 통합 `vaultPersistence` | v3 내보내기 → 가져오기 → 잠금 → 내보내기 비밀번호로 해제 → PIN 변경으로 4자 PIN 설정 후 해제, 틀린 비밀번호는 볼트 미추가, 짧은 비밀번호 내보내기 거부, v1·v2 가져오기 회귀 |
| 컴포넌트 `FileDialogs.test.tsx` | 내보내기: 11자 비활성 / 12자·일치 활성 / 불일치 안내. 가져오기: v3 파일 선택 시 비밀번호 칸 하나, 11자 비활성 |
| e2e `07-import-export` | 암호화 백업 흐름을 비밀번호로 바꾸고, 가져오기에서 같은 비밀번호로 열고 안내 확인 |
| e2e `16-vault-file-versions` | `e2e/fixtures/vault-files/`에 v3 샘플 추가, 열리는지 확인 |
| 기기 확인 | 내보내기·가져오기 대기 시간(SC-003) |

## Project Structure

```text
docs/specs/001-export-password/  spec.md, plan.md, data-model.md, tasks.md
src/crypto/kdf.ts, kdf.test.ts                       (신규)
src/crypto/exportEncryption.ts, exportEncryption.test.ts  (신규)
src/crypto/backupEncryption.ts                       (유도 함수 이동, 범위 검사)
src/persistence/vaultPersistence.ts (+ 테스트)
src/database/fileStorage.error.ts
src/components/dialogs/ExportFileDialog.tsx          (신규)
src/components/dialogs/FileOpenDialog.tsx, FileDialogs.test.tsx
src/pages/Home.tsx, src/pages/Settings/components/DataSection.tsx
e2e/07-import-export.spec.ts, e2e/16-vault-file-versions.spec.ts, e2e/fixtures/vault-files/
CONSTITUTION.md, docs/specs/security.md, data-structure.md, vault-export-import.md
docs/reviews/2026-12-04-security-audit.md (처리 결과)
```

## Complexity Tracking

| 항목 | 이유 |
| --- | --- |
| 헌법 수정(PBKDF2 경로 추가) | §5가 경로별 고정을 요구하므로 새 경로는 헌법에 적어야 한다 |
| `openImportedDataFile` 인자 형태 변경 | 형식마다 필요한 입력이 달라져 위치 인자로는 읽기 어렵다. 호출부 2곳 |
