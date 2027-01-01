# CONSTITUTION.md — KIYO 프로젝트 헌법

모든 Spec-Driven Development(SDD) 단계(spec → plan → tasks → implement)에서 최상위 의사결정 기준으로 삼는다. 헌법과 상충하는 결정은 구현 전 헌법을 먼저 수정한다.

---

## 1. 도메인 및 미션

### 해결하는 문제
KIYO는 오프라인 우선, 프라이버시 중심의 안드로이드 비밀번호 관리자이다. 사용자가 계정정보를 로컬에만 암호화 저장하고, Android AutofillService를 통해 앱/웹 로그인 필드에 자동 완성할 수 있게 한다. Android 14 이상에서는 신뢰하는 브라우저와, 공식 서명과 사이트 연결을 확인해 목록에 넣은 앱에서 패스키를 만들어 암호화된 볼트에 보관하고, 기기 인증 후 해당 사이트에 로그인할 수 있게 한다.

### 비목표 (명시적으로 하지 않는 것)
- 네트워크 권한 사용 및 클라우드 동기화 (모든 데이터는 기기 로컬에만 저장)
- PIN 저장, 볼트 키를 평문으로 디스크에 저장 (볼트 키는 메모리 상의 SecuritySession에만 보관. Keystore로 감싼 허용 목록은 §5)
- 데스크톱 / 웹 단독 실행 (출시 타겟: Android. iOS는 별도 개발·검증 대상으로 승인, 공식 지원·배포는 미승인)

---

## 2. 기술 스택 및 버전 고정

| 계층 | 기술 | 고정 버전 / 제약 |
|------|------|----------------|
| Frontend | React 19 | `^19.2.7` |
| Language | TypeScript | `~6.0.2`, strict 모드 |
| Build tool | Vite | `^8.1.1`, ESM only |
| Styling | Tailwind CSS 4 | `@tailwindcss/vite` |
| 상태 관리 | Zustand | `^5.0.14` |
| 라우팅 | React Router 7 | `^7.18.1` |
| Native Bridge | Capacitor 8 (Android) | `^8.4.1` |
| 로컬 DB | Dexie.js (IndexedDB) | `^4.4.4` |
| 암호화 | Web Crypto API | AES-GCM-256, PBKDF2-SHA256 (볼트 100k, 자동백업 600k) |
| Android Native | Kotlin (`MainActivity`만 Capacitor 템플릿 Java), AutofillService, SQLCipher, Android Keystore, DataStore | API 26+ |
| 테스트 | Vitest (단위/통합), Playwright (React E2E) | `vitest run --typecheck`, `playwright test` |

### import 경로 규칙
- `@/` → `src/` (tsconfig `paths` 및 vite alias로 고정)
- ESM only (`"type": "module"`, `verbatimModuleSyntax`, `erasableSyntaxOnly`)

---

## 3. 코딩 표준

### TypeScript
- `strict: true`는 `tsconfig.e2e.json`에 명시. 앱 프로젝트(`tsconfig.app.json`)는 개별 strict 관련 플래그(`noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`)를 사용하며 `strict` 플래그 자체는 미설정
- `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` 사용
- `verbatimModuleSyntax` + `erasableSyntaxOnly` (type-only import는 `import type` 사용)
- `@typescript-eslint` recommended 규칙 준수

### ESLint / 포맷
- `npm run lint` = `eslint .`
- ESLint disable 주석은 예외적 사유가 있을 때만 사용 (예: `// eslint-disable-next-line react-hooks/set-state-in-effect` 등, 사유 필수)
- Prettier 포맷 미사용 (Tailwind 4 클래스 순서 등은 ESLint 플러그인으로 관리)

### React
- React 19, 함수형 컴포넌트 + 훅 기준
- 클래스 컴포넌트 미사용

### 주석
- 코드 주석은 쓰지 않는다. 의도는 이름과 구조로 드러낸다. 예외는 두 가지뿐이다.
  1. 도구 지시 주석: `eslint-disable`(반드시 `-- 사유`를 같은 줄에), `@ts-expect-error`, `@vite-ignore` 등
  2. 문서 참조 한 줄: 결정 문서, 스펙·플랜의 해당 절, 또는 이슈 링크(외부는 전체 URL)
     - 예: `// 결정: docs/decisions/0001-sqlcipher-no-hook.md`, `// 참고: docs/specs/auto-backup.md 10장 #5`
- 코드만으로 드러나지 않는 이유(보안 정책, 플랫폼 우회, 성능 타협 등)는 `docs/decisions/`에 결정 문서로 쓰고 해당 줄에서 가리킨다. 이미 스펙·플랜·이슈에 기록돼 있으면 새 문서를 만들지 않고 그 위치를 가리킨다.
- 주석 처리한 코드는 남기지 않는다(이력은 git에 있다).

---

## 4. 아키텍처 제약

```
React App (WebView) ◄──Capacitor Bridge──► Android Native (AutofillService)
       │                                           │
       ▼                                           ▼
  IndexedDB (Dexie)                          SQLCipher DB (Autofill Repo)
       │                                           │
       ▼                                           ▼
  암호화 JSON (PBKDF2+AES)                    DB_KEY (AES-256, SQLCipher)
                                                    │
                                                    ▼
                                         Android Keystore
                                         ├─ kiyo_master_key[_N] (autofill DB)
                                         ├─ kiyo_index_master_key (autofill 인덱스 DB)
                                         ├─ kiyo_secure_master_key (biometric)
                                         └─ kiyo_backup_secret_key (자동백업)
```

### 레이어 분리 및 의존성 방향
- **Vault Persistence Coordinator**: Store(accountStore, templateStore 등)와 FileStorage(`src/database/`: `db.ts` 스키마, `fileTable.ts` 접근)는 서로를 직접 알지 않음. 두 계층을 모두 아는 Coordinator만이 중재함.
- 자동 저장(저장·불러오기·잠금·해제)은 Coordinator를 통해 수행
- Android Native (Kotlin)는 Capacitor 브리지를 통해 React와만 통신 (직접 UI 접근 금지)

### 암호화 제약
- **볼트 전체 객체 암호화**: `KiyoVaultData` 전체(JSON 직렬화)를 하나의 AES-GCM 블록으로 암호화 (개별 Account/Template 레코드 단위 암호화는 아님)
- 볼트 키: PIN → PBKDF2 (100,000 iterations, SHA-256) → AES-GCM-256 (`src/crypto/encryption.ts` `createCryptoKey`)
- 자동백업 키: PIN + 자동백업 비밀번호 → PBKDF2 (600,000 iterations, SHA-256) → AES-GCM-256 (`src/crypto/backupEncryption.ts`)
- 내보내기 키: 내보내기 비밀번호(12~20자) → PBKDF2 (600,000 iterations, SHA-256) → AES-GCM-256 (`src/crypto/exportEncryption.ts`)
- 파일 시스템 볼트: 메인 계정은 AES-GCM(PIN 기반) 암호화 JSON, 백업/이동 가능
- 앱 설정(테마, 폰트, 자동 잠금 등)은 `zustand persist`로 **localStorage**에 평문 저장 (`src/store/settingsStore.ts`)

---

## 4.1. iOS 개발 검증 범위

- iOS 개발 브랜치에서는 기존 Android 보안 원칙을 유지하고 새 native 저장 포트를 사용한다. iOS의 별도 기기 한정 Keychain 키로 디스크 records를 감싸며 실제 credential provider 공유/서명은 별도 검증 전 금지한다. iOS에서 PIN·패스키 비밀키 사본을 추가하지 않는다.
- iOS 구현의 구체적 범위, 보안 한계 및 시험 기준은 [021 iOS 개발 검증](docs/specs/021-ios-development/spec.md)에 따른다.

## 5. 보안 규칙 (절대 준수)

| 규칙 | 내용 |
|------|------|
| **PIN 저장 금지** | PIN은 어떤 형태(평문·암호화·해시)로도 저장하지 않는다. PIN 확인은 키를 다시 유도해 복호화로 한다 |
| **볼트 키 평문 저장 금지** | 볼트 키는 `SecuritySession` 메모리에 두고, 디스크에는 `fileName`/`salt`만 persist한다 |
| **Keystore 래핑 허용 목록** | 아래 값만 Android Keystore 키로 감싸 디스크에 둘 수 있다. 목록에 없는 키를 추가하려면 헌법을 먼저 고친다.<br>· 생체 잠금 해제용 볼트 키: `kiyo_secure_master_key` (생체 인증 필수)<br>· Autofill DB 키 / 인덱스 키: `kiyo_master_key[_N]`, `kiyo_index_master_key`<br>· 자동백업 키와 자동백업 비밀번호: `kiyo_backup_secret_key` (백그라운드 자동백업용) |
| **PBKDF2 횟수** | 경로별 고정. 볼트 키 100k(파일 호환), 자동백업 키 600k, 내보내기 키 600k. 바꾸려면 헌법 수정과 파일 형식 버전업이 필요하다 |
| **자동 잠금** | `none` / `1m` / `10m` / `30m`. 활동 감지 시 리셋, 키 상실 시 즉시 잠금 |
| **Keystore 분리** | 용도마다 별도 Keystore 키를 쓴다(§4 그림). 한 키를 여러 용도에 공유하지 않는다 |
| **Autofill 인증** | `accountStore.ts`의 `syncToAutofill()`이 Capacitor 브리지(`KiyoAutofill.syncAccountsFromReact`)를 통해 Android Keystore 기반 autofill DB에 계정을 동기화함. `syncAutofillToken()`은 미사용 |
| **네트워크 금지** | AndroidManifest에 인터넷 권한 미부여, fetch/XHR 사용 금지 |

### Android 변경 후 필수 작업
- 네이티브(Kotlin/리소스) 변경 후 반드시 `npx cap sync android` 실행

---

## 6. 테스트 관례

테스트 종류·위치·실행 방법, 변경별로 필요한 테스트, 가짜 테스트를 걸러내는 규칙은 필수 스펙 문서 `docs/specs/testing.md`(§10)를 따른다. 헌법은 아래 원칙만 정한다.
- 암호화·키·인증·저장 형식을 바꾸면 통합 테스트를 함께 추가한다.
- 버그 수정에는 그 버그를 재현하는 테스트를 함께 넣는다.
- 테스트를 지우거나, 건너뛰게 하거나, 기준을 낮춰서 CI를 통과시키지 않는다.
- `npm run check`(= typecheck + test)를 커밋 전에 실행한다.

---

## 7. 커밋 및 브랜치 관례

### 커밋 메시지 (Conventional Commits)
형식: `<type>(<scope>): <한글 제목>`

type: `feat` | `fix` | `docs` | `chore` | `refactor` | `test` | `style` | `perf` | `ci` | `revert`

예시:
- `feat(autobackup): 암호화 볼트 생성/불러오기 직후 자동백업 실행 + 파일명 미러링`
- `fix(settings): 설정 행의 긴 URI 줄바꿈 처리`
- `docs(readme): 계정정보 관리앱 설명으로 README 개요 수정`

### 작업 흐름
브랜치, PR, 병합 방식, 릴리스, 버전 규칙은 필수 스펙 문서 `docs/specs/workflow.md`(§10)를 따른다. 헌법은 아래 원칙만 정한다.
- 새 기능, 사용자에게 보이는 동작 변경, 보안·저장 형식(§5, `docs/specs/data-structure.md`)을 바꾸는 변경은 spec-kit 절차(specify → clarify → plan → tasks → analyze → implement → converge)를 따른다. 적용 기준과 단계는 `docs/specs/workflow.md`에 둔다.
- 코드가 바뀌는 변경은 `dev` 대상 PR로 들어간다. 문서만 바꾸는 변경은 PR 없이 `dev`에 바로 커밋한다. `master`에는 직접 push 하지 않는다.
- 코드가 바뀌면 커밋 전에 `npm run lint`, `npm run typecheck`, `npm run test`를 통과한다.

---

## 8. 헌법 위반 체크리스트 (spec-review 시 사용)

- [ ] TypeScript strict 모드 위반 코드가 없는가?
- [ ] ESM only인가? (CommonJS require 미사용)
- [ ] `@/` import 경로가 올바른가?
- [ ] PIN을 저장하지 않고, 볼트 키를 평문으로 디스크에 두지 않는가? Keystore로 감싼 키는 §5 허용 목록 안인가?
- [ ] PBKDF2 횟수가 경로별 값(볼트 100k, 자동백업 600k, 내보내기 600k)과 같은가?
- [ ] 볼트 전체 객체 암호화가 적용되었는가? (개별 레코드 단위 암호화는 아님)
- [ ] `syncAutofillToken()`을 사용하지 않는가? (`syncToAutofill()` 사용)
- [ ] 네트워크 권한/코드가 추가되지 않았는가?
- [ ] Android 네이티브 변경 후 `cap sync android`를 실행했는가?
- [ ] 커밋 메시지가 Conventional Commits 형식인가?
- [ ] `npm run check` (typecheck + test)가 통과하는가?
- [ ] Crypto 변경 시 통합 테스트가 있는가?
- [ ] 도구 지시와 문서 참조 외의 주석이 없는가? 이유가 필요한 곳은 결정 문서를 가리키는가?
- [ ] 바뀐 영역의 필수 스펙 문서(§10)를 같은 PR에서 고쳤는가?

---

## 9. 헌법 수정 절차

1. 헌법 위반 또는 개선 필요 사항 발견 시 이 파일을 먼저 수정
2. 관련 spec/plan/task를 헌법에 맞게 정렬
3. `npm run check`로 검증
4. `docs` 타입 커밋으로 반영

---

## 10. 필수 스펙 문서

아래 문서는 항상 현재 코드와 맞아야 한다. 해당 영역을 바꾸는 PR은 같은 PR에서 문서를 고친다.

| 문서 | 담는 내용 | 고쳐야 하는 변경 |
|------|-----------|------------------|
| `docs/specs/security.md` | 위협 모델, 키 종류와 보관 위치(Keystore alias), KDF 횟수, 잠금·인증 흐름, 캡처 차단·클립보드 | 키, 암호화, 인증, 권한 |
| `docs/specs/data-structure.md` | 볼트 파일 형식과 버전, IndexedDB 테이블, Autofill·인덱스 DB 스키마, localStorage 항목, 하위 호환 규칙 | 저장 형식, 스키마 |
| `docs/specs/ux.md` | 화면 목록과 이동 흐름, 주요 사용자 흐름, 로딩·오류·빈 상태 표시, 문구 원칙 | 화면, 흐름, 표시 |
| `docs/specs/testing.md` | 테스트 종류·위치·실행, 변경별 필요한 테스트, 가짜 테스트 검사(lint, 변이 테스트), 실패·불안정 테스트 처리 | 테스트 도구·규칙·CI 테스트 잡 |
| `docs/specs/workflow.md` | 브랜치, PR, 병합 방식, PR 전 확인(CI·Android E2E), 릴리스 순서, 버전 규칙 | 브랜치·병합·릴리스·버전·CI 규칙 |
| `docs/specs/<기능>.md` | 기능별 동작 (예: `auto-backup.md`) | 해당 기능 |

---

## 11. 문서 위치

| 위치 | 내용 |
|------|------|
| `CONSTITUTION.md` | 이 헌법(단일 원본). `.specify/memory/constitution.md`는 이 파일을 가리키기만 한다 |
| `docs/specs/` | 필수 스펙 문서(§10)와 기능 스펙 `<기능>.md` |
| `docs/specs/NNN-<기능>/` | spec-kit 작업 폴더(`spec.md`, `plan.md`, `tasks.md` 등). 루트 `specs/`는 쓰지 않는다. 확정된 내용은 해당 주제 문서에 반영한다 |
| `docs/plans/` | 구현 계획 `YYYY-MM-DD-<제목>.md` |
| `docs/decisions/` | 결정 문서 `NNNN-<제목>.md` (§3 주석 규칙) |
| `docs/reviews/` | 리뷰·점검 결과 `YYYY-MM-DD-<제목>.md` |
| `docs/brainstorms/`, `docs/debug/` | 아이디어 정리, 디버깅 기록 |
| `docs/STRATEGY.md`, `docs/GLOSSARY.md` | 전략, 용어집 |
| `scripts/dev/` | 개발 보조 스크립트 (앱에 포함되지 않음) |

- 프로젝트 문서는 `docs/` 밖(예: `.hermes/`, 루트 `specs/`)에 두지 않는다.

---

*버전: 1.4.3 | 작성: KIYO 프로젝트 | 적용 범위: 전체 레포지토리 (src/, android/, e2e/)*
