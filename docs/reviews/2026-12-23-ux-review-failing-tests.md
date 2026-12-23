# KIYO 사용성 리뷰: 실패 재현 회귀 테스트

- 검증일: 2026-12-23
- 검증 기준: 최신 원격 `dev` [72866425ac4d3007d9b991a7f973dc3b34505b1a](https://github.com/chansoo1280/KIYO/tree/72866425ac4d3007d9b991a7f973dc3b34505b1a) / 0.6.0
- 대상: [사용성 UI/UX 리뷰](2026-12-23-usability-ui-ux-review.md)의 UX-01~07만 검증. 7개 지적 중 좁은 화면/접근성은 서로 독립적인 실패로 각각 나누어 총 9개 E2E.
- 신규 테스트: [23-ux-review-regression.spec.ts](../../e2e/specs/functional/23-ux-review-regression.spec.ts)
- 테스트 파일 SHA-256(실제 실행본): `67375b93670edffce79c10a80ece2fd812827d9e5c52a5c76d384730a219da29`
- 목적: 수정 전 정상 기대 동작의 단언에서 실패하는 것을 확인하고, 수정 후 같은 테스트의 통과로 확인할 수 있게 한다. 테스트를 실패하게 하기 위한 기대 결과 조작, 실제 코드 변경, 제품 결함 감추기, `test.fail`·skip·mock 결과 단언은 하지 않았다. 현재 의도적으로 RED인 테스트 전용 브랜치이며 dev 병합/배포하지 않는다.

## 1. 실제 실행 결과 (RED)

1차 실행(16:34:09 KST) 9/9 실제 실패 확인 후 파일 끝의 빈 줄만 제거한 최종 파일을 그대로 재실행했다. 최종 실행 16:37:07 KST 시작, Playwright JSON 통계 9 unexpected, 0 expected, 0 skipped, 0 flaky, 65.99초, 프로세스 exit 1. 두 실행 모두 같은 기대값/실제값 불일치 결과다. 아래는 실제 리포터에서 얻은 값이다. 시작/설정/locator/네트워크 오류로 실패한 경우는 0건이다. `expect`의 재시도 시간이 만료된 일부 항목도 대상 요소가 정상 존재하며 기대값과 실제값이 명확하게 다르다는 로그를 확인했다.

| ID | 단언 행 | 기대(정상 동작) | 실제 실패 증거 |
| --- | --- | --- | --- |
| UX-01 | 69 | 프리셋 선택 후 직접 적은 URL의 웹사이트 도메인 `new-synthetic.example` 저장 | 상세의 자동완성 웹사이트는 `naver.com` |
| UX-02 | 81–82 | 키보드 ABCDE 전부 입력되고 이름 입력 포커스 유지 | 값 `A`, focus inactive |
| UX-03 | 116 | 저장 후 값 보존 또는 이름 검증과 함께 편집 값 보존 | `saved-without-value`: 정상 상세 진입했지만 합성 이메일 값 누락 |
| UX-04a | 147 | 320px 화면에서 전체 계정 제목이 잘리지 않는 표시 영역 하나 이상 존재 | clientWidth 59px, scrollWidth 275px, fits=false |
| UX-04b | 168 | 320px 입력에서 일반적 필드명 `아이디/이메일`을 표시할 가용 폭 확보 | 글자 측정 폭 73.26px. 입력 clientWidth에서 좌우 패딩을 뺀 값 -12px(실질적으로 표시 여유 없음); 단언에 1px 오차를 허용해도 -11 < 73.26 |
| UX-05 | 186 | 이메일 → 텍스트 → 이메일에서 값 `review@example.test` 유지 | converted="", reverted="" |
| UX-06 | 196–201 | PIN 선택 전에 평문 저장 의미 설명 표시. PIN 없이 만들기는 정상 가능 | Step 2에 PIN 길이/강도와 '비밀번호 없이 만들기'만 표시, 평문 안내 없음. soft assertion 이후 평문 생성·계정 목록 이동은 정상 통과 |
| UX-07a | 211, 217, 219 | 열린 모달에 초기 포커스, Tab 이동은 모달 내부, Escape로 닫기 | 초기 포커스 밖(false), Tab 10회 중 3회 밖, Escape 뒤 dialog 1개 유지 |
| UX-07b | 245 | 로그인 템플릿의 9개 이름·종류·값 control 모두 연결 레이블 또는 ARIA 이름 제공 | 실제 9개 모두 연결 이름 빈 문자열. password/텍스트/textarea/select 포함 |

UX-03은 특정 오류 문구나 구현을 강제하지 않고 입력을 잃지 않는 결과를 허용한다. UX-04a는 현재 `h1`만 특정하지 않고 계정 제목 전체를 자연스럽게 읽을 수 있는 다른 화면 요소도 허용한다. UX-06은 평문 파일 기능을 차단하거나 PIN 설정을 강제하는 테스트가 아니다. 저장하지 않고 뒤로가기/명시적 삭제 등 제품이 정한 정상 동작은 실패 대상으로 삼지 않았다.

## 2. 기존 검증 기준선 (GREEN)

동일한 72866425 제품 소스, 같은 검토용 Chromium·웹앱에서 별도 실행:

| 검증 | 결과 |
| --- | --- |
| `node_modules/.bin/eslint e2e/specs/functional/23-ux-review-regression.spec.ts` | PASS (exit 0) |
| `node_modules/.bin/tsc -p tsconfig/tsconfig.e2e.json --noEmit` | PASS (exit 0) |
| `npm run check` | PASS: 타입 검사 및 Vitest 112파일/1019건, 36.25초, exit 0 |
| `01-create-vault.spec.ts` | 8/8 PASS |
| `03-account-crud.spec.ts` | 5/5 PASS |
| `04-template-crud.spec.ts` | 4/4 PASS |
| `17-account-autofill.spec.ts` | 2/2 PASS |
| 위 인접 E2E 합계 | **19/19 PASS**, 약 1.1분, exit 0 |

전체 웹 E2E/Android 계측을 새로 통과했다고 주장하지 않는다. 정상 흐름을 동일 조건에서 별도 실행한 결과와 새로 추가한 실패 단언을 구분한다.

## 3. 실행 방법

기존 프로젝트 설정을 바꾸지 않는다. 일반 개발 환경에서 본 브랜치를 체크아웃한 뒤, Playwright Chromium이 설치된 상태에서:

```sh
npm ci
npx playwright test --project=chromium e2e/specs/functional/23-ux-review-regression.spec.ts --workers=1 --retries=0 --reporter=list
```

회귀 수정 전에 결과가 RED여야 한다. 수정 뒤 같은 명령과 기존 인접 테스트가 GREEN이어야 한다. 기존 인접 E2E 실행(이번에 비교했다):

```sh
npx playwright test --project=chromium --workers=1 --retries=0 --reporter=list \
  e2e/specs/functional/01-create-vault.spec.ts \
  e2e/specs/functional/03-account-crud.spec.ts \
  e2e/specs/functional/04-template-crud.spec.ts \
  e2e/specs/functional/17-account-autofill.spec.ts
```

**이번 실제 실행 환경 차이:** Cloud 검토 전용 환경에 Playwright 공식 브라우저 다운로드/시스템 Chromium 실행 파일이 준비되지 않아 프로젝트 의존성과 무관한 별도 설치 `@sparticuz/chromium@158.0.1`의 headless Chromium을 사용했다. Node 24.24.0, npm 11.21.3, Vite 8.4.4, Playwright 1.62.1. `playwright.config.ts`를 그대로 확장하는 임시 설정에서 retries=0, workers=1, launchOptions 실행 경로/브라우저 args, JSON/list reporter, Vite 테스트 서버 주소만 바꿨다. 임시 설정은 커밋하지 않았다.

실행한 명령:
```sh
node_modules/.bin/playwright test -c .playwright.ux-local.config.ts --project=chromium e2e/specs/functional/23-ux-review-regression.spec.ts
node_modules/.bin/playwright test -c .playwright.ux-baseline.config.ts --project=chromium e2e/specs/functional/01-create-vault.spec.ts e2e/specs/functional/03-account-crud.spec.ts e2e/specs/functional/04-template-crud.spec.ts e2e/specs/functional/17-account-autofill.spec.ts
```

임시 설정을 재현하려면 루트에 다음 설정을 만들고, 실제 설치한 Chromium 바이너리와 bundled args를 지정한다(`4797`과 `4798`은 독립 서버 포트):

```ts
import { defineConfig } from '@playwright/test';
import current from './playwright.config';
import bundled from '/tmp/kiyo-ux-repro-browser/node_modules/@sparticuz/chromium/build/index.js';

export default defineConfig({
  ...current,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: '/tmp/kiyo-ux-repro-result.json' }]],
  use: {
    ...current.use,
    baseURL: 'http://127.0.0.1:4797',
    launchOptions: { executablePath: '/tmp/chromium', args: bundled.args },
  },
  webServer: {
    command: 'VITE_E2E=true node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4797 --strictPort',
    url: 'http://127.0.0.1:4797',
    reuseExistingServer: false,
    timeout: 120000,
  },
});
```

Baseline은 같은 설정에서 서버 포트 4798과 별도 JSON 출력 파일을 사용했다. Playwright 각 테스트의 새 브라우저 컨텍스트에서 onboarding fixture를 사용하고 사용자 UI로 합성 볼트/계정을 만들었다. 개발용 기본 계정 주입을 막는 기존 `VITE_E2E=true` 설정을 유지했다.

**한계 및 다음 조치:** Android 실제 IME/TalkBack/AutofillService/생체인증/백업은 이번에 재검증하지 않았다. 본 브랜치를 수정 작업에 필요한 red 기준으로 이용하고, 별도 구현 후 독립 검수와 정상 기존 테스트까지 확인한다. 실제 사용자 기기와 PIN·지문·계정에 접근하지 않았고, 제품 소스나 설정, 패키지 파일, 기존 테스트는 변경하지 않았다.
