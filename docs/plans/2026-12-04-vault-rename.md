# Plan — 설정에서 볼트명 변경

- Date: 2026-12-04
- Base: `origin/dev` (316215a)
- 상태: 초안. 아래 "결정사항"을 하나씩 확정하며 갱신한다.

---

# Goal

설정 화면 Security 섹션에서 **PIN 행 바로 위**에 "볼트명" 행을 추가하고, 현재 열려 있는 볼트의 이름을 바꿀 수 있게 한다.

---

# 현재 구조 (코드 조사 결과)

KIYO에는 별도의 "표시 이름"이 없다. **볼트명 = `fileName`** (예: `my-accounts.json`) 하나로 모든 곳을 식별한다. 그래서 이름 변경은 라벨만 바꾸는 일이 아니라 식별자를 옮기는 일이다.

| 위치 | 이름을 어떻게 쓰는가 | 이름 변경 시 영향 |
|---|---|---|
| `db.files` (Dexie, `src/database/fileTable.ts`) | `id`(PK) = `fileName` | PK를 바꿀 수 없으므로 **새 행 put + 옛 행 delete** 를 한 트랜잭션으로 |
| 볼트 blob 안의 `KiyoVaultData.fileName` | 스냅샷마다 `activeFileName`으로 기록 (`buildSnapshotFromStores`) | 이름 변경 후 `saveStoresToFile()` 한 번이면 새 이름으로 다시 암호화됨. PIN 불필요(세션에 `cryptoKey` 있음) |
| `sessionStore.activeFileName` (localStorage `kiyo-session`에 persist) | 현재 열린 볼트 | `setSession({ fileName: 새이름 })` |
| 자동백업 키 (`src/persistence/backupSecrets.ts`) | Keystore 항목 이름 `autoBackup.key.<fileName>` + 메모리 캐시 | 옛 키 값을 읽어 새 이름으로 저장 후 옛 항목 삭제. 키 자체는 PIN+비밀번호+salt로 만든 것이라 이름과 무관 → **PIN 없이 옮길 수 있음** |
| 자동백업 파일 (SAF 폴더, `KiyoFilePlugin.writeToUri`) | 폴더 안 파일명 = `fileName` (같은 이름 있으면 덮어씀) | 다음 자동저장부터 **새 이름 파일이 새로 생김**. 옛 이름 파일은 폴더에 남음 → 결정사항 Q3 |
| 수동 백업 기본 파일명 (`DataSection`) | `<이름>-backup.json` | 자동 반영 (세션 값 사용) |
| Home 목록, Auth/Accounts 화면 표시 | `fileName` 그대로 표시 | 자동 반영 |
| 생체인증 키 (`SecureKey`) | 볼트 구분 없는 단일 키 | 영향 없음 |
| 자동완성 (`KiyoAutofill`, 네이티브 SQLCipher DB) | 볼트명 사용 안 함 | 영향 없음 |

이름 규칙은 이미 `src/constants/fileName.ts`의 `validateName` (50자, `/ \ : * ? " < > |` 및 제어문자 금지)과 `normalizeDataFileName` (`.json` 붙이기)이 있으므로 재사용한다. 생성 시에는 중복이면 `resolveFileName`이 `(1)`을 붙인다.

---

# 결정사항

하나씩 확정한다. 확정되면 "추천" → "결정"으로 바꾼다.

- **Q1. 같은 이름의 볼트가 이미 있을 때** — ✅ 결정(2026-12-03): 저장 버튼을 막고 "이미 같은 이름의 볼트가 있습니다" 표시. (생성 때처럼 `(1)`을 자동으로 붙이면 사용자가 입력한 이름과 다른 이름이 돼서 혼란스러움.) 현재 이름과 같으면 변경 없음으로 처리.
- **Q2. 이름 변경에 PIN 재확인이 필요한가** — ✅ 결정(2026-12-03): 필요 없음. 잠금 해제된 상태에서 이름 입력 후 바로 저장.
- **Q3. 자동백업 폴더에 남는 옛 이름 백업 파일** — 질문 중. 추천: 옛 백업 파일 이름도 함께 바꾸기(SAF `DocumentsContract.renameDocument`, `KiyoFilePlugin`에 `renameInUri` 추가). 폴더에 오래된 백업이 남아 복원 때 헷갈리는 일을 막음. 파일이 없거나 실패하면 건너뛰고 새 이름으로 새로 씀.
- **Q4. (필요 시) 기타** — 위 답에 따라 추가

---

# 구현 계획 (결정 전 기본안)

## 1. 저장 계층 — `fileTable.renameFileRecord(oldName, newName)`
- `db.transaction("rw", db.files, …)` 안에서: 옛 행 조회 → 없으면 `FILE_NOT_FOUND` → 새 이름 행이 있으면 `FILE_ALREADY_EXISTS`(새 에러 코드) → `{...old, id: newName, fileName: newName, updatedAt: now}` put → 옛 행 delete. `createdAt` 유지.

## 2. 조정 계층 — `renameVault(newName)` in `vaultPersistence.ts`
1. `activeFileName` 확인, `normalizeDataFileName(newName)`.
2. `fileTable.renameFileRecord(old, new)`.
3. `setupVaultSession({ fileName: new })` (cryptoKey/salt 유지).
4. `moveBackupKey(old, new)` (새 함수, `backupSecrets.ts`): 캐시/Keystore 값 복사 후 옛 항목 제거. 실패해도 이름 변경은 계속(경고 로그), 다음 PIN 잠금 해제 때 `ensureBackupKeyWithPin`이 다시 만든다.
5. `saveStoresToFile()` — blob 안 `fileName` 갱신 + 자동백업이 켜져 있으면 새 이름으로 백업 파일 생성.
- 2단계 이후 실패 시 롤백 방침: 3~5는 실패해도 데이터 손실이 없도록 순서를 잡았음(2가 성공하면 데이터는 새 이름 행에 온전히 있음).

## 3. UI
- `SecuritySection`의 PIN 행 위에 `<SettingsRow label="볼트명">` + 현재 이름(확장자 제외, 길면 말줄임) + "변경" 버튼.
- 새 `VaultRenameDialog` (`FormDialog` 기반): 현재 이름 미리 채움, `validateName` + 중복 검사 메시지, 저장 중 버튼 비활성.
- 성공 시 섹션 메시지 "볼트명이 변경되었습니다."

## 4. 테스트
- 단위: `fileTable.renameFileRecord` (성공, 중복, 없는 파일, createdAt 유지), `renameVault` (세션 갱신, blob 안 fileName 갱신, 암호화 볼트가 같은 PIN으로 다시 열림, 백업 키 이동), `moveBackupKey`, `VaultRenameDialog` 검증 메시지.
- 웹 e2e (Playwright, `e2e/14-rename-vault.spec.ts`): 이름 변경 → Home 목록에 새 이름만 있음 → 잠금 후 같은 PIN으로 열림 → 새로고침 후에도 유지 → 중복/금지문자 입력 시 막힘.
- Android e2e (`androidTest`): 자동백업 켠 상태에서 이름 변경 → 새 이름 백업 파일 생성 확인, 그 파일로 복원 가능 (`BackupRestoreE2ETest` 패턴 재사용).
- CI: typecheck, 단위 테스트, 웹 e2e, Android e2e.
