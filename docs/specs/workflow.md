# 개발 작업 흐름

브랜치, PR, 병합, 릴리스, 버전 규칙을 정한다. 헌법 §7·§10에 따라 이 흐름을 바꾸는 PR은 같은 PR에서 이 문서를 고친다.

## 브랜치

| 브랜치 | 역할 | 보호 |
|--------|------|------|
| `master` | 릴리스된 코드. 기본 브랜치 | 승인 리뷰 1개 필수, 선형 기록(merge commit 불가). 관리자 우회 가능 |
| `dev` | 개발 통합 브랜치. 모든 작업 PR의 대상 | 보호 없음. 직접 push 하지 않는다 |
| 작업 브랜치 | 기능·수정 하나 | `feat/*`, `fix/*`, `docs/*`, `chore/*` 또는 Claude 세션의 `claude/*` |

- 작업 브랜치는 항상 최신 `dev`에서 만든다.
- 작업 브랜치의 PR이 병합된 뒤 같은 브랜치에서 다시 일하면, 최신 `dev`에서 브랜치를 새로 만든다.

## PR

- 모든 변경은 `dev`를 대상으로 한 PR로 들어간다. `dev`와 `master`에 직접 push 하지 않는다.
- PR 제목은 Conventional Commits 형식(`<type>(<scope>): <한글 제목>`)을 따른다.
- **문서만 있는 PR은 따로 올리지 않는다.** 스펙·계획 문서는 관련 기능 PR에 함께 넣는다. 예외는 사용자가 따로 정한 경우(예: 헌법 개정 묶음)뿐이다.
- 바뀐 영역의 필수 스펙 문서(헌법 §10)는 같은 PR에서 고친다.

### PR 전 확인

| 확인 | 실행 위치 | 필수 |
|------|-----------|------|
| `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` | 로컬 + CI `test` 잡(PR 자동) | 필수 |
| 웹 E2E (`npm run test:e2e`, Playwright) | CI(PR 자동) | 필수 |
| Android 단위 테스트 + release 빌드 | CI `android` 잡(PR 자동) | 필수 |
| Android 에뮬레이터 E2E | `android-e2e` 워크플로. `dev`에 병합(push)될 때와 `master` 대상 PR(릴리스)에서 자동 실행(문서만 바뀐 경우 제외). 같은 브랜치·PR에 새 실행이 생기면 이전 실행은 취소된다. `dev` 대상 PR 자체와 `master` push에서는 돌지 않는다 | 릴리스 PR에서 필수 (15~20분). `dev` 병합 후 결과를 확인하고, 깨졌으면 바로 고친다. 병합 전에 보려면 PR 브랜치에서 수동 실행(`workflow_dispatch`) |

- Android 코드를 바꿨으면 `npx cap sync android`를 실행한다.

## 병합

| PR | 방식 | 이유 |
|----|------|------|
| 작업 브랜치 → `dev` | merge commit | 작업 단위 커밋 기록을 남긴다 |
| `dev` → `master` (릴리스) | squash | `master`가 선형 기록만 허용한다 |
| `master` → `dev` (릴리스 후 연결) | merge commit (squash 금지) | 두 브랜치의 기록을 다시 잇는다 |

## 릴리스

1. 최신 `dev`에서 릴리스 브랜치를 만들고 `package.json`의 `version`을 릴리스 버전으로 올린다(예: `0.1.0`).
2. `master` 대상 PR을 올리고, PR에서 자동으로 도는 CI와 `android-e2e`가 통과했는지 확인한다.
3. squash로 병합한다. 혼자 관리하는 동안에는 병합 화면의 관리자 우회로 리뷰 요구를 넘긴다.
4. `master`에 `v<버전>` 태그를 단다(예: `v0.1.0`).
5. **바로 `master`를 `dev`에 다시 잇는다.** squash 커밋은 `dev`에 없으므로, 잇지 않으면 다음 릴리스 PR이 모든 파일에서 충돌한다.
   - `dev`에서 브랜치를 만들고 `git merge -s ours origin/master`로 기록만 연결한다(내용은 `dev` 유지).
   - 같은 브랜치에서 버전을 다음 개발 버전으로 올린다(아래 "버전").
   - `dev` 대상 PR을 merge commit으로 병합한다.

## 버전

- `package.json`의 `version`이 유일한 기준이다. Android `versionName`은 빌드 때 이 값을 읽는다.
- SemVer를 따른다. 정식 출시 전에는 `0.y.z`를 쓴다.
- `dev`에서는 다음 릴리스 버전 뒤에 `-dev.N`을 붙인다(예: `0.2.0-dev.1`).
- Android `versionCode`는 스토어에 올릴 때마다 1씩 올리며, 빌드 환경변수 `KIYO_VERSION_CODE`로 넣는다(기본값 1).
- 자세한 배경은 `docs/plans/2026-08-24-versioning-strategy.md`를 참고하되, 이 문서와 다르면 이 문서를 따른다.
