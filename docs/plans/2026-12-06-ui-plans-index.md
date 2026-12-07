# UI 미구현 항목 구현 계획 모음 (2026-12-06)

`docs/specs/ui.md`의 FR-9~FR-15, FR-18 중 아직 구현하지 않은 항목의 구현 계획이다. 이 문서들은 앞선 대화 내용을 모르는 사람(또는 AI)이 그대로 따라 할 수 있게 쓴다. 근거는 2026-12-05 UI 리뷰(`docs/reviews/2026-12-05-account-list-ui-review.md`)를 코드와 대조한 결과와, 그 뒤 사용자와 정한 결정이다.

| 계획 | FR | spec-kit | 난이도 |
| --- | --- | --- | --- |
| [FR-13 다른 파일로 이동 확인](2026-12-06-ui-fr13-move-file-confirm.md) | FR-13 | 생략 | 낮음 |
| [FR-11 토글 스위치 통일](2026-12-06-ui-fr11-toggle-switch.md) | FR-11 | 생략 | 중간 |
| [FR-9 태그 칩 입력](2026-12-06-ui-fr09-tag-chips.md) | FR-9 | 생략 | 중간 |
| [FR-10 버튼 아이콘화](2026-12-06-ui-fr10-icon-buttons.md) | FR-10 | 생략 | 중간(넓음) |
| [FR-14 설정 목록·상세 분리](2026-12-06-ui-fr14-settings-split.md) | FR-14 | 생략 | 중간 |
| [FR-18 템플릿 목록 화면](2026-12-06-ui-fr18-template-list.md) | FR-18 | 생략 | 낮음 |
| [FR-12 계정별 자동완성 사용](2026-12-06-ui-fr12-account-autofill.md) | FR-12 | **필수** → [003-account-autofill](../specs/003-account-autofill/tasks.md) | 높음 |
| [FR-15 계정 서비스 아이콘](2026-12-06-ui-fr15-service-icons.md) | FR-15 | **필수** → [004-service-icons](../specs/004-service-icons/tasks.md) | 높음 |

## 권장 순서

1. FR-13 → FR-11 → FR-9 (서로 독립. 작은 것부터)
2. FR-18 → FR-10 (FR-10은 FR-11, FR-14, FR-18이 만지는 버튼도 다루므로 그 뒤에 한다. 먼저 하면 충돌한다)
3. FR-14 (FR-13, FR-11, FR-10 뒤. 설정 화면을 가장 많이 옮긴다)
4. FR-12, FR-15 (저장 형식이 바뀐다. 나머지가 병합된 뒤 진행. 스펙·계획·작업 목록은 `docs/specs/003-account-autofill/`, `docs/specs/004-service-icons/`에 있고 `tasks.md`를 따라 구현한다. FR-12 → FR-15 순서 권장)

한 계획 = 한 브랜치 = 한 PR로 한다. 여러 계획을 한 PR에 섞지 않는다.

## 모든 계획에 공통인 규칙

- **브랜치**: 항상 최신 `dev`에서 만든다(`git fetch origin dev && git checkout -b feat/<이름> origin/dev`). PR 대상은 `dev`다. `master`에는 PR을 만들지 않는다. 흐름 전체는 `docs/specs/workflow.md`.
- **스펙 갱신**: 구현한 FR 항목 끝의 "(미구현: …)" 문구를 `docs/specs/ui.md`에서 지운다. 화면 흐름이 바뀌면 `docs/specs/ux.md`도 같은 PR에서 고친다.
- **코드 주석**: 쓰지 않는다. 허용되는 것은 eslint-disable 사유, 도구 지시어, `docs/decisions`·스펙 장·이슈로 가는 한 줄 포인터뿐이다(`CONSTITUTION.md`).
- **화면 문구**는 한국어. 아이콘만 있는 버튼은 반드시 `aria-label`을 가진다.
- **아이콘**은 `lucide-react`만 쓴다(이미 설치됨). 새 패키지를 추가하지 않는다.
- **스타일**: Tailwind 클래스와 `src/index.css`의 CSS 변수(`--color-accent`, `--color-accent-bg`, `--color-accent-border`, `--color-accent-second`, `--color-accent-second-bg`)를 쓴다. 색 값을 직접 쓰지 않는다. `#root`가 `text-align: center`라서, 왼쪽 정렬이 필요한 곳에는 `text-left`를 직접 준다.
- **테스트를 지우거나 건너뛰지 않는다.** 화면이 바뀌어 깨진 테스트는 새 동작에 맞게 고친다. 단, 고칠 때 테스트가 확인하던 내용(예: 접근성 이름)은 유지한다.
- **PR 전 확인 명령**(모두 통과해야 한다):
  ```
  npx tsc -b
  npx eslint .
  npx vitest run
  ```
  웹 e2e는 `npx playwright test --trace off`. 이 저장소의 CI(`test`, `e2e-web`, `android`)가 모두 통과해야 병합된다. e2e 파일은 `e2e/`에 있고 페이지 객체는 `e2e/pages/`, 도우미는 `e2e/utils/`다. 버튼이나 화면 문구를 바꾸면 여기서 그 이름을 찾는 locator도 같이 고친다(`grep -rn "<이전 문구>" e2e src`).
- **PR 설명**에는 변경 요약, 검증한 명령, 미구현으로 남긴 것을 적는다(이 저장소에는 PR 템플릿이 없다).
