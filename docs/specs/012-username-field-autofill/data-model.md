# Data Model: 아이디 칸 자동완성 추천 (012)

저장 형식(볼트, Autofill DB, 인덱스 DB, localStorage)은 바뀌지 않는다. 이 문서는 판단 규칙에 들어가는 입력, 테스트 화면의 칸 목록, 진단 기록의 모양을 적는다.

## 1. 입력칸 신호 (`AssistStructure.ViewNode`에서 읽는 것)

| 신호 | 읽는 곳 | 지금 | 012 뒤 |
| --- | --- | --- | --- |
| 자동완성 힌트 | `autofillHints` | 읽음 | 그대로 |
| HTML `autocomplete` | `htmlInfo["autocomplete"]` | 읽음(크롬·WebView는 안 보냄, research R1) | 그대로 둠 |
| HTML `type` | `htmlInfo["type"]` | 읽음 | 그대로 + 제외 종류(아래) |
| HTML `name`, `id` | `htmlInfo["name"]`, `htmlInfo["id"]` | 읽음 | 그대로 |
| 라벨 | `htmlInfo["aria-label"]` | 읽음(크롬·WebView는 안 보냄) | 그대로 |
| 라벨(크롬 추론) | `htmlInfo["label"]` | **안 읽음** | 읽음, 라벨 점수 |
| 크롬 판단 | `htmlInfo["computed-autofill-hints"]`, `htmlInfo["ua-autofill-hints"]` | **안 읽음** | 읽음, `USERNAME`·`EMAIL_ADDRESS`면 아이디 신호 |
| 안내 문구 | `hint` (placeholder 포함) | 영어 키워드만 | 한국어 "아이디", "이메일" 추가 |
| 리소스 ID | `idPackage:idEntry` | 영어 키워드만 | 그대로 |

**후보에서 빼는 HTML `type`**: `checkbox`, `radio`, `hidden`, `submit`, `button`, `reset`, `file`, `image`. 아이디·비밀번호 둘 다에 적용한다.

**점수(새로 붙는 것만)**:

| 이름 | 값 | 조건 |
| --- | --- | --- |
| 라벨 키워드 | +30 (`SCORE_HTML_NAME_ID_USERNAME`, aria-label과 같음) | `label` 또는 `aria-label`에 아이디 키워드. 둘 다 있어도 한 번만 |
| 크롬 판단 | +100 (`SCORE_AUTOFILL_HINTS_USER_EMAIL`과 같음) | `computed-autofill-hints` 또는 `ua-autofill-hints`가 `USERNAME`, `EMAIL_ADDRESS` 포함 |
| 안내 문구 한국어 | +30 (`SCORE_HINT_RESOURCE_USERNAME`, 기존 항목에 키워드만 더함) | `hint`에 "아이디" 또는 "이메일" |

`MIN_CANDIDATE_SCORE`(20)와 기존 점수는 바꾸지 않는다.

**비밀번호 칸 바로 앞 규칙** (점수 없이 고름, 이유 `before-password`):

| 조건 | 값 |
| --- | --- |
| 언제 | 아이디 후보 없음, 비밀번호 후보 있음 |
| 어디서 | 비밀번호 칸과 같은 부모의 자식들 |
| 무엇을 | 비밀번호 칸 바로 앞(가장 가까운 앞)의 보이는 칸 중 EditText 계열, 비밀번호 입력 종류(129, 145, 225 등) 아님, autofillId 있음, 제외 HTML `type` 아님 |
| 없으면 | 지금처럼 비밀번호 칸만 |

## 2. 테스트 화면 칸 목록

두 화면 모두 `https://login.kiyo-test.invalid/`를 기준 주소로 띄운다(네트워크 없음). 값은 모두 가짜다.

### 2.1 데스크톱형 (`assets/login-desktop.html`, 관찰 문서 §2)

| 순서 | 요소 | 주요 속성 | 기대 |
| --- | --- | --- | --- |
| 1 | `form` | `name`·`id` 있음, `autocomplete="off"`, `action="#"`, 제출 막음 | — |
| 2 | 아이디 input | `type="text"`, `id`·`name`=`id`, `aria-label`과 `<label for>` "아이디 또는 전화번호", `maxlength="41"`, `autocomplete` 없음, `placeholder` 빈 값, `data-*` 두 개 | 아이디로 뽑힘 |
| 3 | 비밀번호 input | `type="password"`, `id`·`name`=`pw`, `maxlength="16"` | 비밀번호로 뽑힘 |
| 4 | 숨은 input 14개 | 관찰 문서의 이름(`dynamicKey`, `eccpw` 등), 값은 `test-*` | 안 뽑힘, 값 그대로 |
| 5 | 체크박스 2개 | 로그인 상태 유지, IP 보안 (`id`에 "login" 들어간 것 하나 포함) | 안 뽑힘, 상태 그대로 |
| 6 | 버튼 4개 | 지우기, 비밀번호 보기, 로그인(`type="submit"`), 다른 방법 로그인 | 안 눌림 |
| 7 | iframe 2개 | `srcdoc` 빈 내용, 하나는 숨김 | 안 건드림 |
| 8 | 상태 줄 `#state` | 아래 2.3 | 테스트가 읽음 |
| 9 | 폼 밖 검색 input | `id`=`searchQuery`, `name`=`query`, `aria-label`·`placeholder` "검색어" | 안 뽑힘, 비어 있음 |

### 2.2 모바일형 (`assets/login-mobile.html`, 관찰 문서 §8.3)

데스크톱형과 다른 점:

| 요소 | 주요 속성 |
| --- | --- |
| 안내 문구 | 앱 로그인 안내 한 줄(문구는 새로 씀) |
| 아이디 input | `autocomplete="username"`, `autocapitalize="none"`, `spellcheck="false"` 추가 |
| 비밀번호 input | `autocomplete="current-password"` 추가 |
| 숨은 input | 폼 안 17개(데스크톱 14개 + 3개), 폼 밖 11개. 이름이 겹치는 것 포함 |
| 버튼 | 앱 열기, 뒤로가기 추가 |
| iframe | 숨은 것 2개 |

### 2.3 상태 줄

`#state`의 글자는 아래 세 항목을 공백으로 잇는다. 테스트는 이 글자 전체가 기대값과 같은지 본다.

| 항목 | 값 |
| --- | --- |
| 숨은 칸 | `hidden=same` 또는 `hidden=changed` |
| 체크박스 | `checkbox=same` 또는 `checkbox=changed` |
| 제출 | `submit=none` 또는 `submit=tried` |

화면은 입력·변경·제출 이벤트마다 상태 줄을 다시 계산한다. 아이디·비밀번호 값은 상태 줄에 넣지 않는다.

### 2.4 앱 자체 화면 (`ComposeLoginActivity`, research R9)

| 순서 | 요소 | 기대하는 자동완성 구조 |
| --- | --- | --- |
| 1 | 아이디 칸 (Compose 글 입력칸, 힌트·안내 문구 없음) | `EditText`, 힌트 없음, 입력 종류 0 |
| 2 | 비밀번호 칸 (Compose 비밀번호 입력칸, 자동완성 종류 비밀번호) | `EditText`, 힌트 `password`, 입력 종류 129 |
| 3 | 로그인 버튼 | 누르지 않음 |

두 칸은 같은 부모 아래 이 순서로 둔다. 화면 위 글자("아이디", "비밀번호")는 칸 밖 일반 글로 둔다. 네이버 앱 기록에서도 칸에는 문구가 붙지 않았다.

## 3. 진단 기록 (디버그 빌드만)

### 3.1 칸마다 (`ViewNodeTraversal`, 태그 `ViewNodeTraversal`)

지금 항목(className, autofillHints, hint, inputType, idEntry, idPackage, hasText, webDomain, autofillId)에 더해:

```
htmlTag=input html{name=id, type=text, id=id, label=아이디 또는 전화번호, ua=USERNAME, computed=USERNAME, visibility=visible}
```

`htmlInfo`가 없으면 `html=none`. 속성 값 중 사용자 입력값은 없다(크롬은 입력값을 htmlInfo에 넣지 않음). `hint`는 안내 문구라 남긴다.

### 3.2 요청마다 (`KiyoAutofillService`, 태그 `KiyoAutofillService`)

```
fillRequest focused=<autofillId|none> username=<autofillId|none>(<score>, <reasons>) password=<autofillId|none>(<score>, <reasons>) caller=<package|webDomain> response=<accounts:N|unlock|none:<이유>>
```

`none` 이유: `no-fields`, `no-caller`, `no-index-match`, `no-accounts`, `error`. 계정 아이디·비밀번호·키 자료는 넣지 않는다.
