# Tasks: 첫 실행 앱 소개와 시작 안내(온보딩)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

규칙: 코드 주석을 쓰지 않는다(CONSTITUTION §3, 필요하면 `// 참고: docs/specs/010-onboarding/spec.md FR-0xx` 한 줄만). 새 파일은 빈 줄로 끝내고, import는 파일 맨 위에 모은다. 테스트는 클릭만이 아니라 화면에 보이는 결과와 저장 값을 확인한다.

## Phase 1: 상태와 판정 (plan §1, §5-2, §6)

- [X] T001 `src/onboarding/onboardingStore.ts`: `OnboardingStatus`, `ONBOARDING_STORAGE_KEY`, `readOnboardingStatus`, `useOnboardingStore`(plan §1 그대로)
- [X] T002 `src/onboarding/onboardingStore.test.ts`: 없는 값·이상한 값 → `"intro"`; `finishIntro` → 저장 `"guide"`; `endGuide` → `"done"`, 알림 false; `finishWithNotice` 두 번 → 알림 true 한 번, 이미 done이면 알림 안 켬; `localStorage.setItem`이 throw해도 상태는 바뀜
- [X] T003 `src/onboarding/guideSteps.ts`: `GuideStepId`, `resolveGuideStep`, `GUIDE_STEP_TEXT`(plan §5-2 문구 그대로)
- [X] T004 `src/onboarding/guideSteps.test.ts`: plan §5-2 테스트 목록
- [X] T005 `src/onboarding/introSlides.ts`: 세 장(spec FR-004 문구 그대로, 아이콘 `ShieldCheck`·`FolderLock`·`LayoutList`)
- [X] T006 `src/navigation/backButtonOverride.ts` + 테스트, `src/hooks/useAndroidBackButton.tsx` handler 맨 앞에서 호출

## Phase 2: 소개 화면 (US1, US2, plan §2~§4)

- [X] T007 `src/pages/Onboarding/IntroPage.tsx`(plan §3), `App.tsx`에 lazy `/onboarding`
- [X] T008 `src/pages/Onboarding/IntroPage.test.tsx`: plan §3 테스트 목록
- [X] T009 `src/pages/RootRedirect.tsx`: plan §2 다섯 경우 + 활성 볼트 있을 때 `endGuide`
- [X] T010 `src/pages/RootRedirect.test.tsx`: plan §2 경우마다 이동 경로와 `kiyo_onboarding` 값
- [X] T011 `src/pages/Settings/GuidePage.tsx`, `Settings/index.tsx`에 "사용자 가이드"(앱 정보 바로 위), `App.tsx`에 lazy `/settings/guide`
- [X] T012 GuidePage·설정 목록 테스트(plan §4)

## Phase 3: 시작 안내 (US3, plan §5)

- [X] T013 `data-guide` 속성 7곳(plan §5-1 표): `Home.tsx`, `NameStep.tsx`, `PinStep.tsx`, `Accounts/index.tsx`(빈 목록 "계정 추가"), `TemplatePicker.tsx`, `AccountEdit/index.tsx`(article, SaveButton 감싸는 span)
- [X] T014 `src/components/GuideOverlay.tsx`(plan §5-3), `App.tsx`에서 `<Routes>` 밖 배너 div 앞에 배치
- [X] T015 `src/components/GuideOverlay.test.tsx`: plan §5-3 테스트 목록
- [X] T016 `Home.tsx`: `handleOpenFile` 성공·`handleSelectFile`에서 `endGuide()`(plan §5-4), `Home.test.tsx`에 파일 열기 성공 뒤 저장 값 `"done"` 테스트

## Phase 4: E2E (plan §7~§9)

- [X] T017 `e2e/fixtures/onboarding.fixture.ts`(plan §7), `e2e/specs/` 아래 기존 spec 모두 `test`를 이 fixture에서 가져오게 바꾸기
- [X] T018 `E2EEnv.launchAppAndBind`에 `kiyo_onboarding` 심기(plan §7)
- [X] T019 `e2e/specs/functional/21-onboarding.spec.ts`: plan §8의 1~7번
- [X] T020 `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/onboarding/OnboardingIntroE2ETest.kt`(plan §9, `ErrorLogReportE2ETest` 꼴), `scripts/ci/android-e2e.sh`에 실행 줄

## Phase 5: 문서와 확인

- [X] T021 `docs/specs/ux.md`, `docs/specs/ui.md` FR-14, `docs/specs/data-structure.md`(plan §10)
- [X] T022 `npm run lint`, `npm run typecheck`, `npm test`
