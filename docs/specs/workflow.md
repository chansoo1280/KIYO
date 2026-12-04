# 개발 작업 흐름

브랜치, PR, 병합, 릴리스, 버전 규칙을 정한다. 헌법 §7·§10에 따라 이 흐름을 바꾸는 PR은 같은 PR에서 이 문서를 고친다.

## 브랜치

| 브랜치 | 역할 | 보호 |
|--------|------|------|
| `master` | 릴리스된 코드. 기본 브랜치 | 승인 리뷰 1개 필수. 관리자 우회 가능. 선형 기록 요구는 쓰지 않는다(릴리스를 merge commit으로 넣기 위해) |
| `dev` | 개발 통합 브랜치. 모든 작업 PR의 대상 | 보호 없음. 직접 push 하지 않는다 |
| 작업 브랜치 | 기능·수정 하나 | `feat/*`, `fix/*`, `docs/*`, `chore/*` 또는 Claude 세션의 `claude/*` |

- 작업 브랜치는 항상 최신 `dev`에서 만든다.
- 작업 브랜치의 PR이 병합된 뒤 같은 브랜치에서 다시 일하면, 최신 `dev`에서 브랜치를 새로 만든다.

## PR

- 모든 변경은 `dev`를 대상으로 한 PR로 들어간다. `master`에는 `dev`에서 올린 릴리스 PR만 들어간다. `dev`와 `master`에 직접 push 하지 않는다.
- PR 제목은 Conventional Commits 형식(`<type>(<scope>): <한글 제목>`)을 따른다.
- **문서만 있는 PR은 따로 올리지 않는다.** 스펙·계획 문서는 관련 기능 PR에 함께 넣는다. 예외는 사용자가 따로 정한 경우(예: 헌법 개정 묶음)뿐이다.
- 바뀐 영역의 필수 스펙 문서(헌법 §10)는 같은 PR에서 고친다.

### PR 전 확인

| 확인 | 실행 위치 | 필수 |
|------|-----------|------|
| `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` | 로컬 + CI `test` 잡(PR 자동) | 필수 |
| 웹 E2E (`npm run test:e2e`, Playwright) | CI(PR 자동) | 필수 |
| Android 단위 테스트 + release 빌드 | CI `android` 잡(PR 자동) | 필수 |
| Android 에뮬레이터 E2E | `android-e2e` 워크플로. `master` 대상 PR(릴리스)에서만 자동 실행(문서만 바뀐 경우 제외). 새 커밋을 올리면 이전 실행은 취소되고 다시 돈다. `dev` 대상 PR과 push에서는 돌지 않는다 | 릴리스 PR에서 필수 (15~20분). `dev` 대상 PR은 필요할 때 PR 브랜치에서 수동 실행(`workflow_dispatch`) |

- Android 코드를 바꿨으면 `npx cap sync android`를 실행한다.

## 병합

| PR | 방식 | 이유 |
|----|------|------|
| 작업 브랜치 → `dev` | merge commit | 작업 단위 커밋 기록을 남긴다 |
| `dev` → `master` (릴리스) | merge commit (squash 금지) | `master`가 `dev`의 기록을 그대로 이어받아, 릴리스 후 `master`를 `dev`에 다시 이을 필요가 없다 |

## 릴리스

1. **실사용 검토**: 최신 `dev`로 `.agents/skills/browser-automation-usability-review` 스킬을 실행해 주요 사용자 흐름을 실제로 써 보며 검토한다.
   - 결과는 `docs/reviews/YYYY-MM-DD-browser-automation-usability-review.md`로 남긴다.
   - 지적마다 코드로 확인하고 결함 / 의도된 동작 / 웹 전용으로 나눈다(스킬의 "코드로 확인", "문제 분류" 단계).
   - 중요도 "높음" 결함은 릴리스 전에 `dev` 대상 PR로 고친다. 이번에 고치지 않기로 한 결함은 릴리스 PR 설명에 이유와 함께 적는다.
   - 이 검토는 웹 화면만 본다. Android 전용 기능은 3단계의 `android-e2e`로 확인한다.
2. `dev` 대상 PR로 `package.json`의 `version`을 릴리스 버전으로 바꾼다(예: `0.2.0-dev.3` → `0.2.0`). 1단계 검토 문서도 이 PR에 넣는다.
3. `dev` → `master` PR을 올리고, PR에서 자동으로 도는 CI와 `android-e2e`가 통과했는지 확인한다.
4. merge commit으로 병합한다. 혼자 관리하는 동안에는 병합 화면의 관리자 우회로 리뷰 요구를 넘긴다.
5. `master`에 `v<버전>` 태그를 단다(예: `v0.2.0`).
6. `dev` 대상 PR로 버전을 다음 개발 버전으로 올린다(예: `0.3.0-dev.1`, 아래 "버전").

> 0.1.0은 squash로 릴리스되어 `master`에만 있는 커밋이 생겼다. 이를 잇는 PR(`master` 기록을 `dev`에 merge commit으로 연결)을 한 번만 병합하면, 이후에는 위 순서만 따른다.

## 버전

- `package.json`의 `version`이 유일한 기준이다. Android `versionName`은 빌드 때 이 값을 읽는다.
- SemVer를 따른다. 정식 출시 전에는 `0.y.z`를 쓴다.
- `dev`에서는 다음 릴리스 버전 뒤에 `-dev.N`을 붙인다(예: `0.2.0-dev.1`). 릴리스 직후 `dev`는 다음 마이너의 `-dev.1`로 올린다.
- Android `versionCode`는 `versionName`과 따로 관리하는 정수다. Play 스토어는 이 값으로 새 빌드를 판단하므로 업로드할 때마다 직전 값보다 1 크게 하고, 한 번 쓴 값은 다시 쓰지 않는다. `-dev.N` 같은 개발 빌드도 스토어 트랙에 올리면 똑같이 올린다.
- `versionCode`는 빌드 환경변수 `KIYO_VERSION_CODE`로 넣는다. 스토어에 올리지 않는 빌드는 기본값 1을 쓴다.
- 스토어에 올린 빌드는 `v<versionName>` 태그 메시지에 `versionCode`를 적어 다음 값을 알 수 있게 한다.
- 자세한 배경은 `docs/plans/2026-08-24-versioning-strategy.md`를 참고하되, 이 문서와 다르면 이 문서를 따른다.
