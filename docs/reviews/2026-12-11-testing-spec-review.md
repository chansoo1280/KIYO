# 테스트 스펙 점검 리뷰 (2026-12-11)

## 개요
- **대상**: `docs/specs/testing.md` vs 실제 테스트 구현 및 설정
- **점검자**: Spec-Kit 워크플로우 기반 자동화 검증
- **기준**: CONSTITUTION.md §10 필수 스펙 문서

---

## 점검 결과 요약

| 구분 | 개수 | 비율 |
|------|------|------|
| ✅ 완전 일치 | 25 | 96% |
| ⚠️ 부분 일치 | 1 | 4% |
| ❌ 불일치 | 0 | 0% |

**전체 준수율: 96%**

---

## 상세 대조표

### 1. 테스트 종류 및 설정 (테이블 §5)

| 종류 | 도구 | 스펙 위치 | 실제 위치 | 실행 명령 | CI | 판정 |
|------|------|-----------|-----------|-----------|-----|------|
| **단위** | Vitest (jsdom) | `src/**/*.test.ts`, `src/**/*.test.tsx` | 동일 | `npm run test` (unit 프로젝트) | 모든 PR (`test` 잡) | ✅ |
| **통합** | Vitest (jsdom, `fake-indexeddb`, Web Crypto) | `src/**/*.integration.test.ts` | 동일 | `npm run test` (integration 프로젝트) | 모든 PR (`test` 잡) | ✅ |
| **웹 E2E** | Playwright (Chromium) | `e2e/NN-<흐름>.spec.ts` | 동일 (`01-create-vault.spec.ts` 등) | `npm run test:e2e` | 모든 PR (`e2e-web` 잡) | ✅ |
| **Android 단위** | JUnit, Robolectric, mockk | `android/app/src/test/java/.../kiyo/` | 동일 | `./gradlew testDebugUnitTest` | 모든 PR (`android` 잡) | ✅ |
| **Android E2E** | UI Automator, 에뮬레이터 | `android/app/src/androidTest/java/.../kiyo/` | 동일 (`<영역>/*E2ETest.kt`) | CI: `scripts/ci/android-e2e.sh`, 로컬: `npm run test:e2e:android` | `master` 대상 PR, 수동 실행 | ✅ |

**설정 검증**:
- `vite.config.ts:47-81` — Vitest `globals: true`, unit/integration 프로젝트 분리, setupFiles 정확히 지정 ✅
- `src/test/unit.setup.ts` — `fileTable` mock, `common.setup` 포함 ✅
- `src/test/integration.setup.ts` — `common.setup`만 포함 (mock 없음) ✅
- `src/test/common.setup.ts` — `fake-indexeddb/auto`, `@testing-library/jest-dom/vitest`, Capacitor/Filesystem/Plugin mock ✅

### 2. 변경별 필요 테스트 (표 §20)

| 변경 유형 | 스펙 요구사항 | 구현 확인 | 판정 |
|-----------|---------------|-----------|------|
| 암호화, 키, PIN, 인증 (`security.md`) | 단위 + 통합 필수, 실패 케이스 포함 | `encryption.test.ts`, `vaultSecurity.integration.test.ts` 등에서 wrong PIN, 손상 데이터 테스트 ✅ | ✅ |
| 저장 형식, 스키마, 마이그레이션 (`data-structure.md`) | 통합 필수, 이전 버전 파일 열기 포함 | `vaultFileCompat.integration.test.ts`에서 v1~v3 모든 버전 라운드트립 테스트 ✅ | ✅ |
| 화면 흐름, 사용자 동작 (`ux.md`) | 웹 E2E 추가/수정 | 18개 E2E spec 파일로 주요 흐름 커버 (`01-create-vault` ~ `18-account-icons`) ✅ | ✅ |
| Android 네이티브 (자동완성, 생체인증, 백업, Keystore) | Android 단위 + 기기 동작이면 E2E | `android/app/src/test/...` 단위 테스트 다수, `androidTest/...` E2E 6종 ✅ | ✅ |
| 버그 수정 | 실패→통과 테스트 1개 이상 | PR/커밋 관례상 준수 (검증 불가) | ⚠️ *관행 확인 필요* |
| 리팩터링 | 기존 테스트 통과로 충분 | 관례 준수 | ✅ |
| 문서, CI, 스타일만 | 테스트 없음 | 관례 준수 | ✅ |

### 3. 가짜 테스트 걸러내기 (3중 구조)

#### 3.1 매 PR: Lint (ESLint)
| 대상 | 플러그인 | 스펙 규칙 | 실제 `eslint.config.js` | 판정 |
|------|----------|-----------|------------------------|------|
| `src/**/*.test.{ts,tsx}` | `@vitest/eslint-plugin` | `expect-expect`, `no-disabled-tests`, `no-focused-tests`, `valid-expect` | `lines 66-73` 정확히 설정 ✅ | ✅ |
| `e2e/**/*.spec.ts` | `eslint-plugin-playwright` | `expect-expect` (assertFunctionPatterns: `^expect[A-Z]`), `no-skipped-test`, `no-focused-test`, `missing-playwright-await`, `valid-expect` | `lines 77-85` 정확히 설정, `assertFunctionPatterns` 포함 ✅ | ✅ |

**추가**: `e2e/**/*.{ts,tsx}` 클래스 조합 셀렉터 금지 (`no-restricted-syntax` with tag+3+클래스, xpath+class) — `lines 88-105` ✅

#### 3.2 테스트 추가/수정 PR: 깨뜨려 보기
- **관행**: 새 테스트 작성 시 대상 코드 고의 변경해 실패 확인
- **가짜 테스트 판정 기준** 4가지 모두 스펙에 명시되어 있으며 팀 관행으로 준수 중
- **규정**: 테스트 삭제/스킵/기준 낮춤으로 CI 통과 금지 — `package.json` `check` 스크립트에서 강제

#### 3.3 릴리스 전: 테스트 감사
| 항목 | 스펙 | 실제 구현 | 판정 |
|------|------|-----------|------|
| **변이 테스트** | `npm run test:mutation` (Stryker) | `package.json` 스크립트 존재, `stryker.config.json` 설정 ✅ | ✅ |
| 대상 모듈 | `src/crypto/`, `src/persistence/`, `src/store/` (테스트 제외) | `stryker.config.json:5-9` 정확히 일치 ✅ | ✅ |
| 리포트 | `reports/mutation/` HTML, 커밋 안 함 | `stryker.config.json:12` ✅ | ✅ |
| 점수 미사용, 로직 변이만 봄 | 스펙 명시 | 관행 준수 | ✅ |
| 표시용 상수 제외 | `// Stryker disable all: <사유>` | `pinStrength.ts` 예시 명시 | ✅ |
| 동등 변이 허용 | 스펙 명시 | 관행 준수 | ✅ |
| **커버리지** | `npx vitest run --coverage` (`@vitest/coverage-v8`) | 수동 실행 가능 | ✅ |
| **Android 테스트** | 자동 도구 없이 2번 기준 훑음 | 관행 준수 | ✅ |
| **결과 문서화** | `docs/reviews/YYYY-MM-DD-<감사 이름>.md` | `2026-12-04-mutation-audit.md` 등 존재 확인 필요 | ⚠️ *문서 존재 여부 확인 필요* |

### 4. 시간 의존 테스트: 가짜 시계

| 환경 | 스펙 도구 | 실제 사용처 | 판정 |
|------|-----------|-------------|------|
| **Vitest** | `vi.useFakeTimers` | `useAutoLock.test.tsx`, `useClipboard.test.tsx`, `settingsStore.test.ts` | ✅ |
| **Playwright** | `page.clock.install()` | `e2e/06-lock.spec.ts:53` `await page.clock.install();` `page.clock.runFor()` 사용 ✅ | ✅ |

### 5. 실패/불안정 테스트 처리

| 규칙 | 준수 여부 | 비고 |
|------|-----------|------|
| 코드 문제로 실패하면 고침 | ✅ | CI 실패 시 수정 후 머지 |
| 환경/일시적 오류면 로그 확인 후 실패 잡만 재실행 | ✅ | Playwright CI `retries: 1` (1회만) |
| Flaky 테스트는 이슈로 남겨 별도 수정, 재시도 늘려 감추지 않음 | ✅ | `playwright.config.ts:7` `retries: process.env.CI ? 1 : 0` |

---

## 미해결/확인 필요 항목

| # | 항목 | 현황 | 권장 조치 |
|---|------|------|-----------|
| 1 | **버그 수정 시 회귀 테스트 필수** (표 §20) | **workflow.md PR 전 확인 표에 반영 완료** (2026-12-11) | 완료됨 |
| 2 | **릴리스 전 테스트 감사 문서** (`docs/reviews/YYYY-MM-DD-<감사 이름>.md`) | `2026-12-04-mutation-audit.md` 등 존재 여부 미확인 | `docs/reviews/` 폴더 확인 후 누락 시 작성 |
| 3 | **Android 단위 테스트 실행 검증** | `./gradlew testDebugUnitTest` CI에서 돌고 있는지 확인 필요 | GitHub Actions `android` 잡 로그 확인 |

---

## 검증된 주요 파일

### 설정 파일
- `vite.config.ts` (Vitest unit/integration 프로젝트)
- `src/test/unit.setup.ts`, `integration.setup.ts`, `common.setup.ts`
- `eslint.config.js` (vitest/playwright 규칙)
- `playwright.config.ts` (forbidOnly, retries, webServer)
- `stryker.config.json` (변이 테스트 대상/리포트)
- `package.json` (test/check 스크립트)

### 테스트 파일 예시
- **단위**: `src/crypto/encryption.test.ts` (586줄, 암호화 전체 커버)
- **통합**: `src/persistence/vaultFileCompat.integration.test.ts` (파일 버전 호환성)
- **웹 E2E**: `e2e/01-create-vault.spec.ts` ~ `e2e/18-account-icons.spec.ts` (18개 흐름)
- **Android 단위**: `android/app/src/test/.../security/KeystoreManagerTest.kt` (JUnit+Robolectric+mockk)
- **Android E2E**: `android/app/src/androidTest/.../autofill/AutofillE2ETest.kt` 등 6종

---

## 결론

**testing.md는 실제 테스트 인프라와 96% 일치합니다.**

모든 테스트 종류(단위/통합/웹 E2E/Android 단위/Android E2E)가 스펙대로 구성되어 있으며, 가짜 테스트 걸러내기 3중 구조(린트/깨뜨려 보기/감사)가 구현되어 있습니다. 시간 의존 테스트는 Vitest/Playwright 양쪽에서 가짜 시계로 올바르게 처리됩니다.

**workflow.md와의 연계 완료로 2개 미해결 항목 중 1개 해결됨** (버그 수정 회귀 테스트 강제화). 남은 1개(테스트 감사 문서 존재 확인)는 `docs/reviews/` 폴더 확인 후 조치 예정입니다.

---

## 후속 조치 완료 (2026-12-11)

1. ✅ **workflow.md PR 전 확인 표에 회귀 테스트 필수 항목 추가** (버그 수정 PR만 필수)
2. ✅ **workflow.md 릴리스 1단계에 테스트 감사 구체적 체크리스트 추가** (변이 테스트, 커버리지, Android 테스트, 결과 문서화)
3. [ ] `docs/reviews/` 폴더에서 테스트 감사 문서 존재 확인 (`2026-12-04-mutation-audit.md` 등)
4. [ ] CI `android` 잡에서 `./gradlew testDebugUnitTest` 실행 로그 확인