# 코드 폴더 구조 점검 (2026-12-05)

- 대상: `dev` 최신(`e6bb23f`, PR 89 병합 직후)의 `src/`, `android/`, 루트 파일
- 기준: `CONSTITUTION.md`(§4 Vault Persistence Coordinator, §11 문서 위치), `docs/specs/vault-persistence.md` FR-1, `docs/specs/testing.md`, React/Vite/Capacitor·Android 일반 관례
- 방법: 파일 목록, import 그래프(어디서도 import되지 않는 모듈), 스펙이 가리키는 경로가 실제로 있는지, 테스트 위치를 확인했다. 스펙·헌법이 가리키는 `src/...` 경로는 모두 실제로 있다.

## 요약

전체 구조(`components` / `pages` / `store` / `persistence` / `database` / `crypto` / `plugins` / `models`, Android `autofill` / `capacitor` / `security`)는 이 규모의 앱으로 적절하다. 테스트 위치는 `testing.md`와 맞는다. 다만 아래가 어긋난다.

| ID | 심각도 | 내용 | 처리 |
|----|--------|------|------|
| F-1 | 중간 | 헌법·스펙의 "FileStorage" 계층과 실제 파일이 다르고, `src/database/`에 IndexedDB가 아닌 모듈이 섞여 있다 | 고침 (사용자 결정) |
| F-2 | 중간 | Coordinator 규칙(FR-1)을 자동으로 막는 장치가 없었고, 실제 위반 1건이 있었다 | 이 PR에서 고침 |
| F-3 | 낮음 | 어디서도 쓰지 않는 코드·파일 | 이 PR에서 고침 |
| F-4 | 낮음 | 이름 규칙 혼재 (플러그인 파일 오타, 페이지·테스트 파일 이름) | 고침 (테스트 이름은 사용자 결정) |
| F-5 | 낮음 | Android 패키지 경계 (`securekey` / `security` / `capacitor`) | 고침 (사용자 결정) |
| F-6 | 낮음 | `docs/` 밖 문서 (`.afk/`) | 이 PR에서 고침 |
| F-7 | 정보 | 소스 파일 텍스트를 읽어 검사하는 테스트 (`App.simple.test.tsx`) | 삭제 (사용자 결정) |
| F-8 | 정보 | 화면이 `fileTable`을 직접 읽음 | 조치 없음 |

## F-1. "FileStorage" 계층 이름과 `src/database/` 역할 혼재 (중간)

- 헌법 §4는 "FileStorage(`database/fileStorage`)"라고 쓰고, `vault-persistence.md` FR-1은 FileStorage를 "Dexie IndexedDB 기반의 볼트 파일 영구 저장소"로 정의한다.
- 실제로 IndexedDB를 다루는 파일은 `src/database/db.ts`(스키마)와 `src/database/fileTable.ts`(접근)다. `data-structure.md` §3도 "접근은 `fileTable.ts`를 통한다"고 쓴다.
- `src/database/fileStorage.ts`는 저장소가 아니라 볼트 암호화 봉투(`createEncryptedVault`, `decryptVaultData`)와 형식 판정(`isKiyoFile`)이다.
- `src/database/fileExport.ts`는 IndexedDB가 아니라 네이티브 파일 입출력(`KiyoFile` 플러그인, SAF 백업 폴더 선택·쓰기·읽기)이다.
- 결과: 헌법이 가리키는 파일과 스펙이 정의하는 계층이 다르고, 새로 읽는 사람이 `database/`를 "IndexedDB 계층"으로 이해하면 틀린다.

권장: 헌법 §4 문구를 `database/db.ts`, `database/fileTable.ts`로 고치고, 비-IndexedDB 두 파일을 옮긴다.
- `database/fileStorage.ts`(+ `.error.ts`, 테스트) → `persistence/vaultEnvelope.ts` (Coordinator만 쓰는 암호화 봉투. `isKiyoFile`은 화면도 쓰므로 함께 export)
- `database/fileExport.ts`(+ `.error.ts`) → `src/files/externalFile.ts` (네이티브 파일 입출력)
- 영향: import 약 12곳, 동작 변경 없음. 지금 열린 PR이 없어 충돌 위험이 낮다.

결정(2026-12-05): 권장안대로 고쳤다.
- 헌법 §4: FileStorage = `src/database/`(`db.ts`, `fileTable.ts`). 헌법 버전 1.4.1.
- `database/fileStorage.ts` → `persistence/vaultEnvelope.ts`. `FileStorageError`는 `fileTable.ts`도 쓰므로 `database/fileStorage.error.ts`에 그대로 둔다(이제 이름이 FileStorage 계층과 맞다).
- `database/fileExport.ts`, `fileExport.error.ts` → `files/externalFile.ts`, `files/externalFile.error.ts`. 오류 클래스 이름 `FileExportError`는 그대로.
- `database/fileStorage.test.ts`는 대상별로 나눴다: `files/externalFile.test.ts`(파일명 정규화, SAF 함수), `persistence/vaultEnvelope.test.ts`(`isKiyoFile`), `crypto/encryption.test.ts`(`isEncryptedKiyoVaultData` 형식 판정). 테스트 수는 그대로.
- `database/fileStorage.jsonCompat.integration.test.ts` → `persistence/vaultFileCompat.integration.test.ts` (Store와 Coordinator를 함께 돌리는 통합 테스트라 `database/`에 맞지 않음).
- `vault-persistence.md`의 "fileStorage" 함수 표는 실제로 `vaultPersistence.ts`(Coordinator) 함수라 제목을 고쳤다. `vault-export-import.md`, `auto-backup.md`, `account-crud.md`, `template-crud.md`, `GLOSSARY.md`, `.hermes.md` 경로도 고쳤다.
- 함께 발견: `src/test/unit.setup.ts`가 없는 모듈(`@/database/accountTable`, `templateTable`)을 mock하고 있어 지웠다.

## F-2. Coordinator 규칙을 막는 장치 없음 (중간, 고침)

- FR-1은 "Store는 FileStorage를 import하지 않는다"를 요구하지만 lint·테스트로 막지 않았다.
- 규칙을 켜 보니 `src/store/sessionStore.ts`가 개발용 디버그 훅(`__KIYO_DEBUG__.getFiles`)에서 `@/database/fileTable`을 import하고 있었다. 개발 모드 전용이지만 규칙 위반이다.
- 고친 것:
  - `eslint.config.js`에 `no-restricted-imports` 추가: `src/store/**` → `@/database/*` 금지, `src/database/**` → `@/store/*`·`@/persistence/*` 금지 (테스트 파일 제외).
  - `sessionStore.ts`의 `getFiles` 디버그 훅 삭제(어떤 테스트도 쓰지 않음. 파일 목록은 브라우저 개발자 도구의 IndexedDB 보기로 확인 가능).
  - `vault-persistence.md` FR-1에 lint로 막는다는 줄 추가.

## F-3. 쓰지 않는 코드·파일 (낮음, 고침)

삭제했다. 모두 앱 코드에서 import·참조가 없음을 확인했다.
- `src/components/dialogs/FileCreateDialog.tsx`: 테스트만 쓰고 있었다(볼트 생성은 `pages/CreateVault`로 바뀜). `FileDialogs.test.tsx`의 해당 `describe`도 삭제.
- `src/database/db.error.ts`: `DBError`를 아무도 쓰지 않음.
- `src/assets/hero.png`, `react.svg`, `vite.svg`: Vite 템플릿 잔재.
- `src/assets/스크린샷 2026-12-02 174754.png`, `src/assets/제목 없음.png`: 실수로 커밋된 스크린샷.
- `android/app/src/test/java/com/getcapacitor/myapp/ExampleUnitTest.java`: Capacitor 템플릿의 `2 + 2` 테스트, 패키지도 `com.kiyo.app`이 아님.
- `src/database/db.ts`와 `fileTable.ts`에 똑같이 두 번 정의된 `FileRecord`를 `db.ts` 하나로 합침(`fileTable.ts`는 다시 export).

## F-4. 이름 규칙 혼재 (낮음)

고친 것:
- `src/plugins/kiyautofill.ts`, `kiyautofill.web.ts` → `kiyoautofill.*` (다른 플러그인 `kiyoclipboard`, `kiyofile`, `kiyosecurekey`, `kiyobackupsecret`와 맞춤). `autofill.md`, `GLOSSARY.md`, `.hermes.md` 경로도 고침. 과거 계획 문서(`docs/plans/`)는 기록이라 그대로 둔다.

남은 것 (결정 필요):
- 페이지: `pages/Auth.tsx`, `Home.tsx`, `RootRedirect.tsx`는 파일 하나, `Accounts/`, `CreateVault/`, `Settings/`, `Templates/`는 폴더 + `index.tsx`. 하위 컴포넌트가 있는 화면만 폴더로 두는 방식이면 문제없다.
- 테스트 파일 이름: `Accounts/index.tsx`의 테스트는 `Accounts/AccountList.test.tsx`, `AccountEdit/index.tsx`의 테스트는 `AccountEdit/AccountEdit.test.tsx`, `TemplateEdit/index.tsx`의 테스트는 `TemplateEdit/index.test.tsx`로 세 가지 방식이 섞여 있다. `testing.md`는 "대상 파일 옆"만 정한다.
- 권장: 페이지 폴더 방식은 그대로 두고, 테스트 이름은 `index.tsx` 대상이면 `index.test.tsx`로 통일(파일 이름 변경 2건, 동작 영향 없음).
- 결정(2026-12-05): 통일했다. `Accounts/AccountList.test.tsx` → `Accounts/index.test.tsx`, `AccountEdit/AccountEdit.test.tsx` → `AccountEdit/index.test.tsx`. `clipboard.md`, `account-search.md` 경로도 고침.

## F-5. Android 패키지 경계 (낮음)

- Capacitor 플러그인 5개 중 4개(`KiyoAutofillPlugin`, `KiyoFilePlugin`, `KiyoClipboardPlugin`, `KiyoBackupSecretPlugin`)는 `capacitor/`에, `SecureKeyPlugin`만 `securekey/`에 있고 이름에 `Kiyo` 접두사도 없다.
- Keystore 관련 코드가 `security/`(Autofill DB 키)와 `securekey/`(생체 잠금 해제 키)로 나뉘어 있다. 용도별 분리(헌법 §5 Keystore 분리)로 볼 수 있어 그 자체는 문제가 아니다.
- 권장: 출시 전에는 옮기지 않는다. 플러그인 이름은 JS 쪽 `registerPlugin` 이름과 묶여 있어 바꾸면 브리지·Android E2E까지 닿는다. 출시 후 정리할 때 `SecureKeyPlugin`만 `capacitor/`로 옮기는 정도가 적당하다.
- 결정(2026-12-05): 지금 옮기고 이름도 바꿨다.
  - `securekey/SecureKeyPlugin.kt` → `capacitor/KiyoSecureKeyPlugin.kt`, 브리지 이름 `SecureKey` → `KiyoSecureKey` (`@CapacitorPlugin`, `MainActivity` 등록, `src/plugins/kiyosecurekey.ts`의 `registerPlugin`과 export 이름, 웹 폴백 `KiyoSecureKeyWeb`).
  - `SecureKeyManager`, `BiometricAuthHelper`는 `securekey/`에 그대로 둔다(Keystore 키 관리, 브리지 아님).
  - Keystore 별칭 `kiyo_secure_master_key`와 SharedPreferences 키는 바꾸지 않아 이미 등록된 생체 잠금 해제는 그대로 쓸 수 있다.
  - 브리지 이름이 바뀌므로 릴리스 전 기기 확인(workflow.md)에서 생체 잠금 해제 등록·해제를 꼭 확인한다. Android E2E(`BiometricUnlockE2ETest`)는 `master` 대상 PR에서 돈다.
- `android/run-*.ps1` 세 개는 `scripts/`가 아니라 `android/`에 있지만 `package.json` 스크립트와 `testing.md`가 이 위치를 쓰므로 그대로 둔다.

## F-6. `docs/` 밖 문서 (낮음, 고침)

- 헌법 §11은 프로젝트 문서를 `docs/` 밖에 두지 않게 한다. `.afk/2026-11-27.md`(자동 작업 기록)를 `docs/debug/2026-11-27-afk-run.md`로 옮겼다.
- `.hermes.md`, `.agents/`, `.claude/`, `.specify/`는 도구 설정이라 해당하지 않는다.

## F-7. 소스 텍스트를 읽는 테스트 (정보)

- `src/App.simple.test.tsx`는 `App.tsx` 파일 내용을 문자열로 읽어 `useEffect`가 없는지, 특정 라우트 문자열이 있는지 본다. 동작이 아니라 글자를 검사하므로 `testing.md`의 "가짜 테스트" 경계에 있다. 라우트 동작은 `RootRedirect.test.tsx`와 웹 E2E가 이미 확인한다.
- 권장: 삭제. 남기려면 `App`을 렌더해 `/`와 `/home` 라우트가 실제로 동작하는지 보는 테스트로 바꾼다.
- 결정(2026-12-05): 삭제했다.

## F-8. 화면이 `fileTable`을 직접 읽음 (정보)

- `Home`, `Auth`, `RootRedirect`, `Settings` 하위 컴포넌트, `useFileAuthGuard`가 `fileTable.getFileInfo` / `getAllFiles` / `getAllFileNames`를 직접 부른다. 모두 읽기 전용 메타데이터 조회이고 FR-1은 Store↔저장 계층만 막으므로 위반은 아니다. 쓰기(저장·삭제·이름 변경)는 모두 `persistence/vaultPersistence.ts`를 거친다.
- 조치 없음. F-1 이동 때 함께 손대지 않는다.

## 처리 결과

- F-2, F-3, F-4(오타), F-6: 이 점검과 같은 PR에서 고침.
- F-1: 문서 수정 + 두 파일 이동 (사용자 결정, 같은 PR).
- F-7: 삭제 (사용자 결정, 같은 PR).
- F-4(나머지): `index.test.tsx`로 통일 (사용자 결정, 같은 PR).
- F-5: 패키지 이동 + 이름 변경 (사용자 결정, 같은 PR).
- 확인: `npm run lint`, `npm run typecheck`, `npx vitest run` 통과.
