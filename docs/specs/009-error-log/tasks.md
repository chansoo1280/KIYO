# Tasks: 오류 기록과 내보내기

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Phase 1: 기록 모듈 (US1, 보안 핵심)

- [x] T001 `src/errorLog/types.ts`: `ErrorOperation`, `ErrorLogEntry`
- [x] T002 `src/errorLog/sanitize.ts`: `toKind`, `toFrames`, `toRoute` (FR-006, FR-007, FR-015)
- [x] T003 `src/errorLog/sanitize.test.ts`: 카나리 값, 이상한 코드, 스택 첫 줄 제거, 경로 틀
- [x] T004 `src/errorLog/errorLog.ts`: `recordError`, `readErrorLog`, `clearErrorLog`, `formatReport` (FR-001~005, FR-008, FR-009)
- [x] T005 `src/errorLog/errorLog.test.ts`: 묶기(SC-003), 200건·30일, 저장 실패 무시, 깨진 JSON, 무시 목록
- [x] T006 `src/errorLog/globalHandlers.ts` + `main.tsx` 등록, `AppErrorBoundary`에서 기록

## Phase 2: 기록 지점 (US1)

- [x] T007 `mapError` 호출 지점마다 `recordError` (FormDialog, AccountDetail, AccountEdit, Auth, CreateVault, Home, AutofillSection, FileSection, TemplateEdit, accountStore)
- [x] T008 `vaultPersistence.ts` 저장 실패, `autoBackup` 실패 기록
- [x] T009 카나리 통합 테스트 (SC-002)

## Phase 3: 보내기 (US2)

- [x] T010 `KiyoSupportPlugin.kt` (`getEnvironment`, `sendReport`), `MainActivity` 등록
- [x] T011 `src/plugins/kiyosupport.ts`, `kiyosupport.web.ts`
- [x] T012 `src/constants/contact.ts`: 개발자 메일 주소, `AppInfo`도 이 상수 사용
- [x] T013 `src/pages/ErrorLogPage.tsx` + 테스트 (FR-010~013)
- [x] T014 `/error-log` 경로, `useLockRedirect` 예외 + 테스트

## Phase 4: 진입점 (US2, US3)

- [x] T015 앱 정보 "오류 기록" 행, 볼트 선택(Home)·잠금 해제(Auth) 링크
- [x] T016 `ErrorScreen` generic에 "오류 기록 보기" (FR-014)

## Phase 5: 마무리

- [x] T017 `vite.config.ts` hidden 소스맵, 빌드 뒤 `.map`을 `release-sourcemaps/`로 옮기기, `.gitignore`
- [x] T018 문서: `security.md` S-18·S-10, `data-structure.md`, `ui.md` FR-14, `ux.md` 경로, `workflow.md` 소스맵 보관, `site/privacy/`
- [x] T019 웹 E2E: 볼트 선택 → 오류 기록 → 빈 상태
- [x] T020 `npm run typecheck`, `npm run lint`, `npm run test`, `npm run test:e2e`
