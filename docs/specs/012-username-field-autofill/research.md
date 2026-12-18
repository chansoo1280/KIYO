# Research: 아이디 칸 자동완성 추천 (012)

**Date**: 2026-12-17 | **Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

## R1. 크롬·WebView가 자동완성 서비스에 넘기는 웹 입력칸 정보

**확인한 것**: Chromium 소스 `components/android_autofill/browser/java/src/org/chromium/components/autofill/FormData.java`의 `fillViewStructure` (main 브랜치, 2026-12-17 읽음). 크롬과 Android WebView는 같은 코드로 폼을 `ViewStructure`에 담는다.

| HTML 쪽 | 자동완성 서비스가 받는 곳 |
| --- | --- |
| `autocomplete` 속성 | `ViewNode.autofillHints` (공백으로 나눔). `htmlInfo`에는 없다 |
| `placeholder` | `ViewNode.hint` |
| `name`, `type`, `id` | `htmlInfo` 속성 `name`, `type`, `id` |
| 크롬이 추론한 라벨(`<label for>`, `aria-label` 등에서) | `htmlInfo` 속성 `label` |
| 크롬 자체 판단 | `htmlInfo` 속성 `ua-autofill-hints`, `computed-autofill-hints`, `crowdsourcing-autofill-hints` |
| 폼 | 부모 노드 `htmlInfo("form")`, 속성은 `name`만 |
| 클래스 이름, `inputType` | **넣지 않는다**. `className`은 null, `inputType`은 0 |
| 숨은 칸(`type=hidden`) | 폼 항목이 아니라서 넘어오지 않는다(추정, Chromium 폼 추출 규칙) |
| 체크박스 | 넘어오지만 자동완성 종류(`autofillType`)가 없다 |

**결론**: KIYO는 `htmlInfo`에서 `autocomplete`와 `aria-label`을 찾는데(`HtmlAttributeExtractor`, `ViewNodePredicate`), 크롬·WebView에서는 이 둘이 `htmlInfo`에 오지 않는다. 그래서 `+180`(htmlAutocomplete)과 라벨 `+30`(aria-label) 점수는 웹 화면에서 한 번도 붙지 않는다. `autocomplete`는 `autofillHints`로 와서 `+200`이 붙으므로 모바일형은 괜찮다. 화면 라벨("아이디 또는 전화번호")은 `label`로 오는데 읽지 않는다.

**아이디 칸 점수 예상(현재 코드, 소스 읽기로 계산, 기기 확인 전)**:

| 화면 | 붙는 점수 | 합 |
| --- | --- | --- |
| 데스크톱형(WebView·크롬) | `type=text` +50, name/id에 "id" +30 | 80 |
| 모바일형(WebView·크롬) | autofillHints username +200, `type=text` +50, name/id +30 | 280 |
| 앱 자체 화면, 힌트 없이 한국어 안내 문구만 있는 EditText(가정) | TEXT 입력 +10, EditText +5 | **15 (기준 20 미만, 안 뽑힘)** |

**뜻**: 사용자가 Edge에서 본 구조를 WebView에 그대로 띄우면 지금 코드로도 아이디 칸이 뽑힐 가능성이 높다. 네이버 앱은 R9에서 앱 자체 화면으로 확인됐고, 실제 아이디 칸은 위 마지막 줄보다도 표시가 적어 0점이었다.

**Alternatives considered**: 기기 없이 결론 내기(근거 부족이라 안 함), 네이버 로그인 화면 직접 열어 보기(이 환경에서 접근 막힘, 사용자 문서로 대신함).

## R2. 아이디 칸 판단 규칙 보완

**Decision**:
1. `htmlInfo`의 `label`을 라벨 신호로 읽는다. `aria-label`과 같은 점수(+30), 같은 키워드.
2. 라벨·`hint`(placeholder 포함)·`aria-label` 키워드에 한국어 "아이디", "이메일"을 넣는다. 지금은 `aria-label`에만 한국어가 있고 `hint`·리소스 ID는 영어 키워드만 본다.
3. 크롬 판단 `computed-autofill-hints`·`ua-autofill-hints`가 `USERNAME` 또는 `EMAIL_ADDRESS`이면 아이디 신호(+100, `SCORE_AUTOFILL_HINTS_USER_EMAIL`과 같은 무게)로 쓴다.
4. `htmlInfo` `type`이 `checkbox`, `radio`, `hidden`, `submit`, `button`, `reset`, `file`, `image`인 칸은 아이디·비밀번호 후보에서 뺀다(FR-011). 지금은 체크박스 id가 `loginStay`면 "login" 키워드로 30점을 받아 후보가 될 수 있다.
5. 아이디 칸이 없고 비밀번호 칸은 뽑혔으면, 같은 부모 아래에서 비밀번호 칸 바로 앞의 보이는 글 입력칸(EditText 계열, 비밀번호 입력 종류 아님, autofillId 있음)을 아이디 칸으로 본다(spec FR-013). 네이버 앱(R9)을 고치는 규칙은 이것뿐이다.

**Rationale**: 5는 R9 기록에서 아이디 칸에 남은 단서가 위치뿐이라서 넣는다. 비밀번호 칸이 있어야만 쓰므로 채팅칸처럼 비밀번호 칸 없는 화면에는 영향이 없다. 1·3은 R1에서 확인한 실제 전달 경로를 쓰는 것이라 추측이 적다. 2는 한국어 안내 문구만 있는 앱 화면과 placeholder가 한국어인 웹 사이트에 도움이 된다(네이버 앱은 안내 문구도 없어 해당 없음). 4는 진짜 아이디 칸을 못 찾았을 때 엉뚱한 칸이 대신 뽑히는 것을 막는다.

**Alternatives considered**:
- 라벨에 "전화번호", "휴대폰"을 넣기: 회원가입 폼 전화번호 칸이 아이디로 뽑힐 수 있어 넣지 않는다. "아이디 또는 전화번호"는 "아이디"로 이미 잡힌다. 전화번호 모양 값은 칸 판단이 아니라 채우는 값 문제라 FR-012는 값 그대로 채우는 것으로 충족한다.
- 기준 점수(`MIN_CANDIDATE_SCORE`) 낮추기: 무관한 칸이 후보가 되는 일이 늘어 FR-005와 부딪힌다.
- 규칙 5 대신 "EditText면 무조건 기본 점수": 비밀번호 칸 없는 화면의 입력칸까지 후보가 되어 R10 문제를 키운다.
- 규칙 5를 다른 묶음까지 넓히기: 아이디 칸이 다른 묶음에 있는 화면은 아직 못 봤다. 넓히면 엉뚱한 칸을 고를 위험이 커서 같은 부모로 한정한다.
- `aria-label` 읽기 지우기: 크롬 밖(다른 WebView 구현, 앱이 직접 넣는 경우)에서 쓸 수 있어 남긴다.

## R3. 테스트 앱의 웹 로그인 화면

**Decision**: `android/autofill-test-host`에 웹 화면용 액티비티 `WebLoginActivity`를 더한다. 화면 종류(`desktop`, `mobile`)를 인텐트 값으로 받아, 앱 `assets/`의 HTML을 `WebView.loadDataWithBaseURL("https://login.kiyo-test.invalid/", html, "text/html", "utf-8", null)`로 띄운다.

**Rationale**:
- 네이버 앱 안 웹 화면(WebView)과 같은 자동완성 경로(R1)를 탄다. 브라우저가 아닌 앱이라 계정도 네이버 앱처럼 패키지(`com.kiyo.autofilltest`)로 찾는다(FR-006).
- `loadDataWithBaseURL`은 네트워크를 쓰지 않는다. `.invalid`는 예약 도메인이라 실수로라도 나가지 않는다. 테스트 앱에 인터넷 권한을 넣지 않는다.
- 새 의존성이 없다.

**Alternatives considered**:
- `androidx.webkit`의 `WebViewAssetLoader`: 같은 효과지만 의존성이 하나 는다.
- `file:///android_asset/...`: 출처가 `file`이라 웹 도메인이 비고, 크롬 자동완성이 `file` 출처를 다르게 다룰 수 있어 피한다.
- 크롬으로 로컬 HTML 열기: 크롬 설정("다른 서비스를 사용해 자동 완성")과 크롬 버전에 기대게 되어 E2E가 흔들린다. 브라우저 확인은 수동(SC-005)으로 한다.

**앱 자체 화면 추가(R9 뒤)**: 테스트 앱에 네이버 앱 기록과 같은 모양의 앱 화면 `ComposeLoginActivity`를 더한다. Jetpack Compose로 아이디 칸(표시 없음)과 비밀번호 칸(비밀번호 종류)을 한 묶음에 이 순서로 둔다. Compose 의존성은 테스트 앱에만 넣고 KIYO 앱에는 넣지 않는다. 화면을 만든 뒤 진단 기록으로 아이디 칸이 `EditText`, 입력 종류 0, 힌트 없음으로 넘어오는지 먼저 확인한다. 다르게 넘어오면 재현 화면이 아니므로 `onProvideAutofillVirtualStructure`로 칸을 직접 넘기는 가짜 화면으로 바꾼다.

- 다른 안: 처음부터 직접 넘기는 가짜 화면. 의존성은 없지만 값 넣기·그리기를 직접 짜야 하고, 실제 Compose 동작과 어긋날 수 있다.

**확인 결과(T004)**: 아직 안 함. 클라우드 작업 환경에 안드로이드 SDK가 없어 빌드·실행을 못 했다. 사용자 기기에서 확인 뒤 적는다.

## R4. 테스트 화면 내용

**Decision**: 사용자 관찰 문서 §2(데스크톱형)와 §8.3(모바일형)의 칸 종류·속성 이름·순서를 따르고, 값과 모양은 새로 만든다. 자세한 칸 목록은 [data-model.md](data-model.md).

- 폼 `action`은 `#`, `onsubmit`은 제출을 막는다. 버튼은 아무 일도 하지 않는다.
- 숨은 칸 값은 `test-*` 같은 가짜 값. 네이버 값·키·토큰은 넣지 않는다.
- iframe은 `srcdoc`으로 빈 내용만. 외부 주소를 넣지 않는다.
- 화면 아래에 상태 줄(`#state`)을 둔다. 숨은 칸·체크박스 값이 처음과 같은지, 폼이 제출됐는지를 문자로 보여 준다. UI Automator가 이 글자를 읽어 FR-011을 확인한다(앱과 테스트 사이 다른 연결이 필요 없음).
- 네이버 디자인·로고·문구는 쓰지 않는다. 라벨은 "아이디 또는 전화번호", "비밀번호"처럼 흔한 문구만 쓴다.

## R5. E2E 테스트

**Decision**: 새 테스트 클래스 `UsernameFieldAutofillE2ETest`(테스트 2개: `desktopLikeIdFieldFirst`, `mobileLikeIdFieldFirst`). 페이지 객체 `WebLoginPage`를 새로 두고, 아이디 칸만 눌러 그 칸 아래에 추천이 뜨는지 기다린다. 안 뜨면 비밀번호 칸으로 넘어가지 않고 실패한다(FR-007).

- 추천을 고른 뒤: 아이디·비밀번호 칸 값 확인(FR-002), 상태 줄로 숨은 칸·체크박스 그대로·제출 안 됨 확인(FR-011).
- 계정 준비, 인증 처리, 볼트 이름 인자는 기존 `AutofillE2ETest`와 같은 도구(`e2e/testutil/`)를 쓴다.
- 기존 `AutofillLoginPage.clickUsernameField`의 비밀번호 칸 대체 동작은 이번에 바꾸지 않는다. 기존 테스트의 의미가 바뀌기 때문이다(FR-005, SC-004). 대신 대체 동작을 탈 때 경고 기록을 남기는 것은 tasks에서 검토한다.
- 반복 실행(SC-001): `run-autofill-e2e.ps1`에 반복 횟수 인자를 더하거나, 같은 명령을 5번 돌린 결과를 기록한다. tasks에서 정한다.
- SC-003(기능을 끄면 실패): 아이디 후보를 일부러 null로 만든 로컬 빌드로 한 번 돌려 실패를 확인하고, 결과만 PR에 적는다. 그 변경은 커밋하지 않는다.

**구현 결과**: 테스트는 6개(`appScreenIdFieldFirst`, `desktopLikeIdFieldFirst`, `mobileLikeIdFieldFirst`, `passwordFieldFirstWeb`, `phoneShapedUsername`, `dismissSuggestionWithoutPicking`). 고치기 전 커밋(50aaa1a)과 고친 뒤 커밋에서 돌린 결과(T017, T023)는 아직 없다. 웹 두 화면은 고치기 전에도 점수가 넘을 것으로 보여 회귀 방지 테스트가 될 가능성이 크다.

**Alternatives considered**: 기존 `AutofillE2ETest`에 테스트를 더하기(네이티브 화면용 페이지 객체와 섞여 복잡해짐), 비밀번호 대체 동작 삭제(기존 테스트가 흔들릴 수 있음, 따로 다룰 일).

## R6. 진단 기록

**Decision**: 디버그 빌드의 `ViewNodeTraversal.dumpViewNodeTree`에 `htmlInfo` 태그와 속성 `name`, `type`, `id`, `label`, `ua-autofill-hints`, `computed-autofill-hints`, `visibility`를 더한다. `onFillRequest`마다 한 줄 요약도 남긴다: 포커스된 칸의 autofillId, 아이디·비밀번호로 뽑힌 칸의 autofillId·점수·이유, 응답 종류(계정 목록 / 잠금 해제 / 없음과 그 이유).

- 값은 남기지 않는다. 지금처럼 `hasText`만. 계정 아이디·비밀번호·키 자료는 남기지 않는다(AFR-10).
- `BuildConfig.DEBUG`일 때만. 릴리스 빌드는 그대로.
- 네이버 앱에서 확인하는 법은 [quickstart.md](quickstart.md) §4.

**Rationale**: 원인 후보(R1의 세 줄, 그리고 아래 R7)를 기기 한 번으로 가린다.

## R7. 빈 응답 뒤 다시 묻지 않는 문제

**Decision**: 이번 계획에서는 응답 흐름(`KiyoAutofillService`가 null을 돌려주는 경우)을 바꾸지 않는다. R6 기록에 응답 종류를 남겨, 아이디 칸을 눌렀을 때 요청이 아예 안 오는지, 왔는데 아이디 칸을 못 뽑았는지, 뽑았는데 계정이 없었는지를 가린다. 기록이 "요청이 안 옴"을 보여 주면 그때 [결정 0004](../../decisions/0004-android-platform-workarounds.md)와 함께 따로 다룬다.

**Rationale**: 근거 없이 흐름을 바꾸면 기존 인증·재동기화 테스트에 영향이 크다.

## R8. 브라우저 수동 확인(SC-005)

- 크롬: 자동완성 앱이 크롬 안 웹 화면에 추천을 띄우려면 크롬 설정에서 다른 자동완성 서비스를 쓰도록 켜야 한다(크롬 131쯤부터, 메뉴 이름은 기기마다 다를 수 있음. 기억에 기댄 내용이라 확인할 때 다시 본다).
- 삼성 인터넷·웨일은 KIYO 브라우저 목록(AFR-4)에 있어 웹 도메인으로 계정을 찾는다. 이때 계정에 `nid.naver.com` 도메인이 있어야 한다.
- 네이버 앱은 패키지로 찾는다(지금처럼).
- 확인은 아이디 칸을 눌러 추천이 뜨는지까지. 로그인 버튼은 누르지 않는다.

## R9. 에뮬레이터 기록 결과 (2026-12-17, 사용자 제공)

기록 사본: `/mnt/project-files/kiyo/012-username-field-autofill/device-logs/` (저장소에는 넣지 않음).

**네이버 앱** (`com.nhn.android.search`, 로그인 화면 `loginFragmentContainer`):

| 칸 | className | 힌트 | 안내 문구 | 입력 종류 | 리소스 ID | 점수 |
| --- | --- | --- | --- | --- | --- | --- |
| 아이디 (가상 칸 i21) | `android.widget.EditText` | 없음 | 없음 | 0 | 없음 | 0, 후보 아님 |
| 비밀번호 (가상 칸 i32) | `android.widget.EditText` | `password` | 없음 | 129 | 없음 | 200 |

- 두 칸은 같은 부모(가상 루트 `i-1`, `ViewGroup`) 아래 아이디, 비밀번호 순서다. 가상 칸 구조로 보아 Jetpack Compose 화면으로 보인다(추정).
- 요청 두 번 모두 `usernameId=false, passwordId=true`, 계정 1개가 패키지로 맞았다. 응답에 아이디 칸이 없으니 아이디 칸에는 추천이 뜨지 않는다. 사용자 관찰과 같다.
- 웹 화면이 아니라 R1의 웹 경로와는 관계없다. R2 규칙 1~3(라벨, 크롬 판단, 한국어 안내 문구)으로는 네이버 앱이 고쳐지지 않는다. 고치는 건 규칙 5다.
- 응답 흐름(R7)은 원인이 아니다. 요청은 매번 왔다.

**고친 뒤 (2026-12-17, PR #152 머지 빌드, 사용자 제공)**:

- 아이디 칸을 `before-password` 규칙으로 찾고, 계정 하나의 데이터셋에 아이디·비밀번호 값이 둘 다 들어갔다. 아이디 칸에 추천이 뜬다.
- 추천을 고르면 비밀번호만 채워지고 아이디는 비어 있다. 자동완성 자세한 기록(`cmd autofill set log_level verbose`)을 보면 안드로이드가 두 칸 값을 모두 네이버 앱 화면(`AndroidComposeView`)에 넘겼고, 앱이 비밀번호 칸만 바꿨다. 아이디 칸은 값 변화도 오류도 없었다.
- 네이버 앱 아이디 칸이 자동완성 값을 받지 않는 것이라 KIYO에서 고칠 수 없다. 사용자 결정: 규칙은 그대로 둔다(아이디 칸에서 골라도 비밀번호는 채워진다).
- 같은 날 사용자가 네이버 웹 로그인에서는 아이디·비밀번호가 모두 채워지는 것을 확인했다. 아이디 값이 안 들어가는 것은 네이버 앱 화면에만 있는 일이다.
- 테스트 앱 `ComposeLoginActivity`의 아이디 칸은 값을 받는 입력칸이라 이 동작은 재현하지 않는다. E2E의 아이디 값 확인은 KIYO가 값을 보냈는지를 보는 것이다.

**제미나이 앱**: R10.

## R10. 로그인이 아닌 칸에 추천이 뜨는 문제 (012 밖, 013 후보)

에뮬레이터 기록(2026-12-17): 제미나이 채팅 화면은 구글 앱 패키지(`com.google.android.googlequicksearchbox`)로 요청이 온다. 채팅 입력칸(EditText, 안내 문구 "더 많은 기능을 보려면 @을 입력하세요.")이 45점으로 아이디 칸에 뽑혔다. 비밀번호 칸은 없다. 버튼 5개와 ProgressBar도 30점으로 후보였다. 구글 프리셋 계정 1개가 패키지로 맞아 추천이 떴다.

- 30점의 출처: 아이디 키워드 "id"를 글자 일부로 찾고, 비교 대상이 `idPackage:idEntry`라서 패키지 이름 `com.google.android...`의 "android"에 걸린다. 리소스 ID가 있는 모든 칸이 해당된다.
- 버튼·ProgressBar가 후보가 되는 것: 클래스 제외 목록에 없고 autofillId만 있으면 입력칸으로 본다.
- 계정이 맞는 것: Google 사이트 프리셋이 계정에 구글 앱 패키지를 넣는다(`src/constants/websitePresets.ts`).
- 012와 방향이 반대(아닌 칸을 뽑음)이고, 고치면 구글처럼 아이디만 먼저 받는 화면에 영향이 있어 별도 명세로 다룬다. 012의 규칙 5는 비밀번호 칸이 있어야만 쓰므로 이 문제를 키우지 않는다.
