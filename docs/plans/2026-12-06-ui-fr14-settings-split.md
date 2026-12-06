# FR-14 계획: 설정을 목록과 섹션 상세 페이지로 나누기

- 대상 스펙: `docs/specs/ui.md` FR-14. 화면 표: `docs/specs/ux.md` 2장 `/settings` 행(이 PR에서 고친다). spec-kit: 생략(저장 형식·보안 변화 없는 화면 이동). 공통 규칙은 [index](2026-12-06-ui-plans-index.md).
- **순서 주의**: FR-13, FR-11, FR-10이 먼저 병합된 뒤에 한다. 이 변경은 설정 화면 구조를 가장 많이 옮긴다.

## 왜
설정 한 페이지에 항목이 약 14개 있고(`Settings/index.tsx`가 `SecuritySection`, `UISection`, `DataSection`, `AutofillSection`을 모두 나열), 파일 이름 변경은 보안 섹션에, 파일 이동과 앱 정보는 섹션 없이 맨 아래에 있다. 섹션 제목은 영어(Security/UI/Data/Autofill), 행은 한국어다.

## 목표 구조 (스펙)
`/settings`는 아래 6개 행의 목록만 보인다. 행을 누르면 상세 페이지로 가고, 뒤로 가기로 목록에 돌아온다.

| 목록 행 | 경로 | 상세 페이지 내용 |
| --- | --- | --- |
| 보안 | `/settings/security` | PIN, 자동잠금, 생체인증 로그인 |
| 파일 | `/settings/file` | 파일 이름 변경, 다른 파일로 이동(FR-13의 확인 대화상자 포함) |
| 데이터 | `/settings/data` | 백업, 복원, 자동 백업(스위치, 비밀번호 보기·변경, 폴더) |
| 화면 | `/settings/display` | 다크모드, 글자 크기 |
| 자동완성 | `/settings/autofill` | 자동완성 서비스 사용 설정, 동기화 |
| 앱 정보 | `/settings/about` | 앱 버전, 개발자 등 지금 `AppInfoDialog`의 내용, 개인정보처리방침 링크 |

## 할 일

1. **섹션 컴포넌트 정리**(`src/pages/Settings/components/`)
   - `SecuritySection.tsx`: "파일 이름 변경" 행(`data-testid="settings-rename-vault"`)과 관련 상태·`VaultRenameDialog`를 새 `FileSection.tsx`로 옮긴다. `SecuritySection`에는 PIN, 자동잠금, 생체인증만 남긴다.
   - `Settings/index.tsx`의 `handleFileChange`와 이동 행(FR-13 확인 대화상자 포함)도 `FileSection.tsx`로 옮긴다.
   - `UISection.tsx` → 파일명은 두고 `SettingsSection title`을 "화면"으로 바꾼다. 다른 섹션 제목도 한국어로: "보안", "파일", "데이터", "자동완성". (상세 페이지에서는 제목이 페이지 헤더가 되므로 `SettingsSection`의 `title`은 비우거나 그대로 두어도 되지만, 제목이 중복되어 보이지 않게 한다.)
   - `AppInfoDialog.tsx`의 내용을 상세 페이지로 옮긴다: 새 `src/pages/Settings/AppInfo.tsx`. 버전은 `src/constants/appVersion.ts`의 `APP_VERSION`에서 읽는다(지금 대화상자는 `0.0.0`을 하드코딩하고 있으니 이 상수로 바꾼다). **개인정보처리방침 링크**를 추가한다: `https://chansoo1280.github.io/KIYO/privacy/`(문서는 `site/privacy/`, 배포는 `.github/workflows/pages.yml`). 앱 안에서 외부 링크는 `<a href target="_blank" rel="noopener noreferrer">`로 연다. 대화상자는 더 쓰지 않으므로 `AppInfoDialog.tsx`와 그 테스트를 지운다.
2. **페이지 만들기**: 각 섹션마다 얇은 페이지 컴포넌트를 `src/pages/Settings/`에 만든다(`SecurityPage.tsx` 등). 공통 틀:
   ```
   <PageShell maxWidth="lg" withBottomTabs>
     <PageHeader title="보안" leftActions={<BackButton onClick={() => navigate("/settings")} />} />
     <섹션 />
     <BottomTabs />
   </PageShell>
   ```
   모든 상세 페이지에서 `useFileAuthGuard()`를 부른다(지금 `Settings`가 부르는 것과 같다. 잠긴 상태로 접근 못 하게).
3. **목록 페이지**: `Settings/index.tsx`를 6개 행 목록으로 바꾼다. 행은 `button`(또는 `<Link>`)이고 오른쪽에 `ChevronRight`를 둔다. 행마다 `aria-label`은 행 이름. 제목은 "설정"(`PageHeader`).
4. **라우트**: `src/App.tsx`의 `<Route path="/settings" …>` 아래에 위 5개 경로를 추가한다. `React.lazy`를 쓰는 기존 방식이 있으면 따른다.
5. **하단 탭**: `BottomTabs.tsx`는 이미 `/settings/*`에서 설정 탭을 활성으로 본다(FR-17 PR에서 적용됨). 확인만 한다.
6. **Android 뒤로 가기·딥링크**: `src/hooks/useAndroidBackButton.tsx`, `useAppDeepLink.ts`를 열어 `/settings`를 경로 목록으로 다루는 곳이 있으면 `/settings/*`도 같은 규칙(뒤로 가면 `/settings`)을 따르게 한다. 없으면 건드리지 않는다.
7. **문서**: `docs/specs/ux.md` 2장의 `/settings` 행을 `/settings`(목록)와 `/settings/security`, `/settings/file`, `/settings/data`, `/settings/display`, `/settings/autofill`, `/settings/about` 행으로 고친다. `docs/specs/settings.md`에 화면 구조 설명이 있으면 같이 고친다. `docs/specs/ui.md` FR-14의 "(미구현: …)" 두 줄(구조, 개인정보처리방침 링크)을 지운다.

## 수락 기준 (FR-14)
- `/settings`에는 6개 행만 있고, 행마다 해당 상세 페이지로 이동한다. 뒤로 가기는 목록으로 돌아온다.
- 각 상세 페이지의 항목이 위 표와 같다. 섹션 제목은 한국어다.
- 앱 정보 페이지에 개인정보처리방침 링크가 있고 공개 URL을 가리킨다.
- 상세 페이지에서도 하단 탭의 설정 탭이 활성이다.
- 잠긴 상태로 `/settings/*`에 직접 들어가면 인증 화면으로 간다.

## 테스트 갱신
- 새 단위 테스트: 목록 행 6개와 이동, 각 상세 페이지의 대표 항목, `AppInfo`의 링크 `href`.
- **e2e가 가장 많이 깨진다.** 설정 화면에서 무언가를 찾는 모든 e2e가 이제 "설정 탭 → 해당 행" 두 단계를 거쳐야 한다. `grep -rln "settings\|Settings" e2e`로 나온 파일들(`06-lock`, `07-import-export`, `10-persistence`, `11-close-datafile`, `14-rename-vault`, `15-restore-auto-backup-file`, `16-vault-file-versions` 등)을 모두 고친다. 반복을 줄이려고 `e2e/pages/HomePage.ts`의 설정 탭 이동 도우미(`settingsTab` 클릭 부분) 옆에 `openSettingsSection(name: '보안' | '파일' | '데이터' | '화면' | '자동완성' | '앱 정보')`를 하나 만들어 쓴다.
- `e2e/14-rename-vault.spec.ts:42`의 "'파일 이름 변경' 행은 Security 섹션에서 PIN 행 바로 위" 테스트는 구조가 바뀌므로 "파일 이름 변경은 파일 페이지에 있다"로 바꾼다.
- 앱 정보를 대화상자로 열던 테스트가 있으면 페이지 이동으로 바꾼다.
