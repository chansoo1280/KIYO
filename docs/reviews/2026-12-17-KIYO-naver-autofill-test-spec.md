# KIYO 자동완성 테스트 명세 — 네이버 웹 로그인

- 관찰일: 2026-12-17 (한국 시간)
- 관찰 환경: Windows Microsoft Edge, 한국어 데스크톱 및 모바일 웹 로그인 변형
- 데스크톱 대상: `https://nid.naver.com/nidlogin.login?mode=form&url=https://www.naver.com/`
- 모바일 대상: `https://nid.naver.com/nidlogin.login?realname=Y&type=modal&svctype=262144&returl=https%3A%2F%2Fmy.naver.com`
- 주의: 모바일 화면은 다른 URL 파라미터를 사용한 modal 로그인 변형이다. 실제 Android 실기기에서 수집한 DOM이 아니며 관찰된 차이가 전부 화면 크기 때문이라고 단정할 수 없다.
- 목적: Android AutofillService의 필드 감지, 역할 분류, 도메인 매칭 및 입력 검증을 위한 실제 웹 로그인 구조 참고 자료
- 범위: 현재 열려 있는 페이지의 DOM을 읽기 전용으로 검사. 실제 로그인, 입력, 폼 제출, Android AssistStructure 수집은 수행하지 않음.

## 1. 데스크톱 핵심 속성

| 항목 | 아이디 또는 전화번호 | 비밀번호 |
|---|---|---|
| 태그 | input | input |
| type | text | password |
| id | id | pw |
| name | id | pw |
| class | input_text | input_text |
| aria-label | 아이디 또는 전화번호 | 비밀번호 |
| 연결된 label (for) | id (아이디 또는 전화번호) | pw (비밀번호) |
| placeholder | 빈 문자열 | 빈 문자열 |
| autocomplete (개별) | 속성 없음 | 속성 없음 |
| autocomplete (상위 form) | off | off |
| maxlength | 41 | 16 |
| inputmode | 속성 없음 | 속성 없음 |
| data-i18n | inputID | inputPW |
| data-input-filter | ascii | ascii |
| data-nlog-area | login.id_input | login.pw_input |
| readonly / disabled | false / false | false / false |
| 화면 표시 | 표시됨 | 표시됨 |
| KIYO 기대 역할 | USERNAME | PASSWORD |

**중요:** 아이디 또는 전화번호 입력을 허용하는 단일 text 필드이며, 별도의 전화번호 필드가 아니다. placeholder가 비어 있고 표준 username/current-password 힌트가 명시되지 않았으므로 다른 의미 단서가 필요하다. `autocomplete="off"` 상태에서 Android 브라우저가 실제로 제공하는 자동완성 노드와 요청 여부는 기기에서 확인해야 한다.

## 2. 데스크톱 DOM 계층 (핵심만 발췌한 재구성)

아래는 확인된 계층 및 속성을 보존한 구조 표현이다. 실제 원본 전체 HTML, 네이버 디자인, 로그인 로직의 복제본은 아니다. label 연결 관계는 실제 관찰값을 반영했으며 형제 노드의 세부 순서는 생략했다.

```html
<main class="inner">
  <div id="content" class="content">
    <div class="content_wrap">
      <form id="frmNIDLogin" name="frmNIDLogin" class="form"
            method="post" autocomplete="off">
        <!-- 실제 폼에는 14개 hidden input이 먼저 있음. 값은 수집 대상 아님. -->
        <ul class="form_list">
          <li class="form_id">
            <div class="form_data">
              <div class="input_wrap">
                <label for="id">아이디 또는 전화번호</label>
                <input id="id" name="id" type="text"
                       aria-label="아이디 또는 전화번호"
                       class="input_text" data-i18n="inputID"
                       maxlength="41" data-input-filter="ascii"
                       data-nlog-area="login.id_input" placeholder="">
              </div>
            </div>
          </li>
          <li class="form_pw">
            <div class="form_data">
              <div class="input_wrap">
                <label for="pw">비밀번호</label>
                <input id="pw" name="pw" type="password"
                       aria-label="비밀번호"
                       class="input_text" data-i18n="inputPW"
                       maxlength="16" data-input-filter="ascii"
                       data-nlog-area="login.pw_input" placeholder="">
              </div>
            </div>
          </li>
        </ul>
        <!-- 옵션 체크박스와 로그인/패스키 버튼이 이어짐 -->
      </form>
    </div>
  </div>
</main>
```

실제 form의 action 경로는 `/nidlogin.login`, method는 `POST`다. 로컬 테스트에서는 실제 action, 사이트 인증 코드 및 네트워크 요청을 복제하지 않는다. 셀렉터는 `#frmNIDLogin input[name="id"]`, `#frmNIDLogin input[name="pw"]`로 구분할 수 있다.

## 3. 데스크톱 자동완성에서 제외할 요소

### 3.1 폼 내부 hidden input (14개)

관찰된 이름: `dynamicKey`, `sessionKey`, `show_pk`, `wtoken`, `svctype`, `bvsd`, `locale`, `url`, `eccpw`, `template_url`, `enctp`, `next_step`, `template_type`, `smart_LEVEL`.

모두 type=hidden이고 화면에 표시되지 않는다. hidden 필드의 값 및 인증 관련 토큰은 테스트 문서와 fixture에 포함하지 않는다. 특히 이름에 `pw`가 포함된 `eccpw`라도 암호 입력 후보가 아니다.

### 3.2 선택·버튼

| 요소 | id 또는 class | 실제 type | 기대 처리 |
|---|---|---|---|
| 로그인 상태 유지 | loginStay (name=nvlong) | checkbox | 제외 |
| IP 보안 | switchIP (name=ipcheck), role=switch | checkbox | 제외 |
| 입력 삭제 | btn_delete | button | 제외 |
| 비밀번호 표시 | btn_hide | button | 제외 |
| 로그인 | loginBtn_column / loginBtn_row | button | 제외 |
| 패스키 로그인 | passkeyBtn_column / passkeyBtn_row | button | 제외 |

현재 빈 입력 화면에서는 삭제/비밀번호 표시 버튼 및 row 변형 버튼이 숨겨져 있고 column 변형 로그인/패스키 버튼이 표시되어 있었다. 광고 iframe(표시)과 CAPTCHA 관련 iframe(숨김)도 존재했다. 이 프레임의 내용이나 동작은 조사하지 않았다. 관련 없는 프레임과 메인 로그인 필드를 한 쌍으로 분류하지 않는다.

## 4. KIYO 필드 감지 및 입력 기대 동작 (제안)

- 도메인: `nid.naver.com`, HTTPS. 테스트 계정 매칭은 KIYO의 실제 웹 도메인 검증 정책에 따르며, 임의의 유사 도메인/다른 origin에는 비밀번호를 제공하지 않는다.
- 동일 로그인 그룹 내 편집 가능한 text 필드와 password 필드를 탐지한다.
- password 타입은 강한 비밀번호 분류 단서로 사용한다. 사용자명 후보는 같은 폼, 라벨/힌트, name/id 및 상대적인 필드 순서를 종합한다.
- 모바일의 표준 autocomplete 힌트(username/current-password)를 우선 분류 단서로 활용하고, 데스크톱처럼 표준 힌트가 없는 경우에도 다른 속성으로 추론할 수 있어야 한다. 단 Android OS/브라우저가 필드를 제공하지 않으면 우회하지 말고 지원 한계로 기록한다.
- HTML `id`와 Android AutofillId는 별개의 값이다. DOM 셀렉터를 네이티브 필드 키로 직접 사용한다는 전제를 두지 않는다.
- 비밀번호 표시 기능으로 입력 타입이 바뀌는 경우 역할 유지 여부를 별도 확인한다(현재 타입 전환 자체는 직접 관찰하지 않음).
- 사용자가 KIYO 제안을 선택한 경우에만 허용된 필드를 채우며 버튼 클릭이나 로그인 제출은 자동 실행하지 않는다.
- maxlength=16 비밀번호에 더 긴 저장값을 넣을 때 조용한 절단/변조 여부를 확인한다. 실제 계정으로 로그인 시도하지 않는다.

## 5. 회귀 테스트 케이스

아래의 기대값은 KIYO의 구현을 검사하기 위한 목표이며, 통과 결과를 의미하지 않는다.

| ID | 조건 / 동작 | 기대 결과 |
|---|---|---|
| NAVER-01 | 관찰 구조의 빈 폼에서 아이디에 포커스 | 노출된 호환 환경에서 KIYO 제안 및 사용자명/비밀번호 후보 식별 |
| NAVER-02 | 비밀번호에 포커스 | 동일 로그인 그룹의 자격 증명 선택 가능 |
| NAVER-03 | 테스트 계정 선택 | 아이디와 비밀번호 두 필드에만 정확히 입력 |
| NAVER-04 | input autocomplete 없음 + form autocomplete=off + 빈 placeholder | 서비스에 노출되는 필드라면 역할 감지 유지; 미노출이면 제한 기록 |
| NAVER-05 | hidden 필드 14개 포함 | hidden 필드에는 데이터셋 값 배정 금지 |
| NAVER-06 | 체크박스 및 로그인/패스키 버튼 포함 | 자격 증명 필드로 분류하지 않음 |
| NAVER-07 | 테스트 fixture에서 비밀번호 표시로 type=text 전환 | 역할 혼동/잘못된 아이디 분류 없음. 노드 재생성 시 기존 AutofillId 재사용 금지 |
| NAVER-08 | 다르게 생긴 origin 또는 유사 호스트에서 동일 폼 사용 | 네이버 계정 자동 제공 금지 |
| NAVER-09 | 저장 비밀번호가 maxlength=16을 초과 | 잘림 여부를 검증하고 원본과 다를 경우 정상 입력 완료로 판정하지 않음 |
| NAVER-10 | 전화번호 형식의 가상 사용자명 | 동일 사용자명 필드에 입력; 별도 전화번호 필드로 오분류 금지 |
| NAVER-11 | 같은 폼에 숨겨진 버튼/무관한 iframe 추가 | 메인 폼의 두 필드만 채움 |
| NAVER-12 | KIYO 제안 표시 후 취소하거나 아무 계정도 선택하지 않음 | 필드 변경 없음; 폼 제출 없음 |

테스트 데이터는 실제 로그인 정보가 아닌 예시만 사용한다. 예: USERNAME=`kiyo_test_user`, PASSWORD=`Demo_Only!123`. 로컬 테스트에서는 이 필드의 입력 결과만 검사하고 실제 로그인 서버 요청을 발생시키지 않는다.

## 6. Android에서 추가 수집할 정보

Windows Edge에서 확인한 DOM은 웹 구조의 기준일 뿐이다. Android Chrome/Edge의 모바일 레이아웃, 웹 입력 노드 노출 및 AutofillService 동작과 같다고 단정할 수 없다.

실기기에서 FillRequest에 전달된 AssistStructure의 메타데이터를 확인하고, KIYO의 FieldDetector/Scorer 테스트 입력에 맞춰 정규화된 fixture로 저장한다.

| 확인 항목 | 용도 |
|---|---|
| webDomain / webScheme 및 요청 앱 패키지 | 웹 도메인과 앱 식별, 계정 매칭 |
| AutofillId, autofillType, autofillHints | 실제 노드 식별 및 후보 유형 |
| className, inputType, visibility, focus | 편집 가능한 후보 판정 |
| HTML 정보가 제공되는 경우 tag 및 허용된 속성(type/name/id/aria-label/autocomplete 등) | 실제 DOM 단서가 서비스에서 보이는지 확인 |
| 부모/자식 관계 및 노드 순서 | 아이디·비밀번호 페어링 |
| FillRequest 발생 여부, FillResponse와 데이터셋 대상 노드 | 감지 실패와 플랫폼의 요청 미발생 구별 |

로그에는 사용자 입력값, autofillValue, text 내용 중 실제 자격 증명, 세션/토큰을 남기지 않는다. 필드 메타데이터 및 분류 결과만 기록한다. Android OS/브라우저 버전, 자동완성 활성화 상태, 데스크톱 모드 여부도 기록한다.

## 7. 완료 기준

1. 데스크톱과 모바일 각각의 모의 노드 단위 테스트에서 사용자명 1개, 비밀번호 1개만 분류한다.
2. 독립된 로컬 테스트 페이지에서 두 필드 입력과 제외 필드를 검증한다.
3. 실제 모바일 네이버 로그인 페이지에서 FillRequest/AssistStructure를 확인하여 감지 결과를 비교한다.
4. 실제 사이트의 로그인 요청 제출 없이 입력 여부를 확인한다. 실제 계정을 사용하지 않는다.

**현재 상태:** 데스크톱 및 모바일 웹 DOM 비교 완료(§8). Android 실측, 자동완성 구현/회귀 테스트 실행은 미수행. KIYO 소스코드 수정 없음.

## 8. 모바일 웹 로그인 — 추가 관찰

### 8.1 관찰 환경 및 공통 구조

- 같은 origin: `https://nid.naver.com`, 같은 action 경로: `/nidlogin.login`, method=POST
- URL 파라미터: realname=Y, type=modal, svctype=262144, returl=https://my.naver.com
- viewport 메타: `width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no`
- form id/name 및 autocomplete: `frmNIDLogin`, `off`
- 두 입력의 상위 계층, id/name/type, class, aria-label, 실제 label 연결, maxlength, 빈 placeholder, data-input-filter 및 data-nlog-area는 데스크톱과 일치.
- 두 입력은 표시되는 상태이며 readonly/disabled 모두 false. 별도 inputmode 없음.
- 현재 페이지에는 앱 로그인 실패 안내와 다른 방법으로 로그인하라는 문구가 존재한다. 실제 앱 로그인 동작은 실행하지 않았다.

### 8.2 데스크톱과 모바일의 차이

| 속성 | 데스크톱 | 모바일 관찰 변형 |
|---|---|---|
| ID input autocomplete | 미지정 | username |
| PW input autocomplete | 미지정 | current-password |
| form autocomplete | off | off |
| ID autocapitalize | 미지정 | none |
| ID spellcheck | 미지정 | false |
| i18n 속성 이름 | data-i18n | data-i18n-placeholder |
| 삭제/비밀번호 표시 버튼 tabindex | 0 | -1 |
| 폼 내부 hidden 필드 | 14개 | 17개 |
| 로그인 상태 유지 | checkbox (nvlong) | hidden (nvlong, id 없음) |
| IP 보안 | checkbox (ipcheck) | 미관찰 |
| 앱 열기/뒤로가기 | 미관찰 | type=button |
| 키보드 관련 로그인 버튼 속성 | 미확인 | data-kbd-anchor="" (row/column 모두) |

**핵심:** 모바일은 form 자체에 off가 있어도 개별 input에 username/current-password 힌트가 있다. HTML 분류 관점에서는 개별 필드의 힌트가 명시적 단서이며, form off만 보고 모든 후보를 제거하는 전략을 검토해야 한다. 실제 Android 브라우저에서 이 단서가 AssistStructure로 전달되는지는 아직 확인하지 않았다.

### 8.3 모바일 입력 구조 (재구성)

상위 main/content/content_wrap 및 form_list > li > form_data > input_wrap 계층은 §2와 동일하다. 다음은 실측 속성을 반영한 간략한 구조 표현이다. 실제 사이트 동작 및 UI를 복제하지 않는다.

```html
<form id="frmNIDLogin" name="frmNIDLogin" class="form"
      method="post" autocomplete="off">
  <!-- hidden input 17개; 값 생략 -->
  <ul class="form_list">
    <li class="form_id">
      <div class="form_data">
        <div class="input_wrap">
          <label for="id">아이디 또는 전화번호</label>
          <input id="id" name="id" type="text"
                 aria-label="아이디 또는 전화번호"
                 class="input_text" data-i18n-placeholder="inputID"
                 autocomplete="username" autocapitalize="none"
                 spellcheck="false" maxlength="41"
                 data-input-filter="ascii"
                 data-nlog-area="login.id_input" placeholder="">
        </div>
      </div>
    </li>
    <li class="form_pw">
      <div class="form_data">
        <div class="input_wrap">
          <label for="pw">비밀번호</label>
          <input id="pw" name="pw" type="password"
                 aria-label="비밀번호" class="input_text"
                 data-i18n-placeholder="inputPW"
                 autocomplete="current-password" maxlength="16"
                 data-input-filter="ascii"
                 data-nlog-area="login.pw_input" placeholder="">
        </div>
      </div>
    </li>
  </ul>
  <!-- 로그인/패스키 버튼 -->
</form>
```

### 8.4 모바일 제외 대상

폼 안의 hidden input 17개: 데스크톱의 14개 전체에 `nvlong`(id 없음), `appsession`, `appSchemeView`가 추가된다. 폼 밖에는 hidden input 11개가 관찰되었다. 같은 이름의 hidden 노드가 복수 존재할 수 있다(예: locale, appsession). 이름만으로 자격 증명 입력 후보로 선택하지 않는다. 값은 수집/저장하지 않는다.

- `btn_delete`, `btn_hide`: type=button, tabindex=-1, 현재 숨김.
- `loginBtn_column` / `passkeyBtn_column`: type=button, 현재 표시.
- `loginBtn_row` / `passkeyBtn_row`: type=button, 현재 숨김.
- `btn_app_open`: type=button, 표시 1개 및 숨김 1개; 자격 증명 대상 아님.
- `btn_back`: type=button, 표시; 자격 증명 대상 아님.
- iframe: 광고(표시), appscheme(숨김), 제목 없는 iframe(숨김); 프레임 내부는 조사하지 않음.
- 소셜 로그인 버튼과 계정 찾기/회원가입 링크도 입력 대상이 아니다.

### 8.5 추가 회귀 테스트 (모바일 변형 전용)

| ID | 조건 / 동작 | 기대 결과 |
|---|---|---|
| NAVER-M01 | form off + input username/current-password | 서비스에 노출되는 경우 개별 힌트를 활용하여 USERNAME/PASSWORD를 각각 1개 식별 |
| NAVER-M02 | 모바일 필드의 data-i18n-placeholder, 빈 placeholder | i18n 속성 이름에 과도하게 의존하지 않음 |
| NAVER-M03 | 폼 안 hidden 17개 및 폼 밖 중복 hidden 이름 | 모든 hidden 노드 제외 및 편집 가능한 입력 두 개만 채움 |
| NAVER-M04 | 앱 열기/뒤로가기/패스키 버튼, appscheme iframe 공존 | 버튼·무관 프레임 제외, 외부 앱 실행이나 로그인 요청 없이 두 필드에만 입력 |
| NAVER-M05 | modal 파라미터의 실제 로그인 URL과 데스크톱 URL 비교 | 적법하게 검증된 동일 웹 도메인에 대해 URL 경로/쿼리 변화 때문에 계정 매칭이 불필요하게 실패하지 않는지 확인 |
| NAVER-M06 | 모바일 두 필드에 차례로 포커스 및 키보드 표시 | Android에서 FillRequest 발생 여부, 두 노드의 AutofillId, 제안 표시 및 선택 후 입력 여부 확인 |
| NAVER-M07 | 모바일과 데스크톱 형태의 동일 테스트 계정 사용 | 두 구조에서 분류 결과는 동일하게 USERNAME 1개 / PASSWORD 1개, 오입력·자동 제출 없음 |

Android에서 §6의 메타데이터를 모바일과 데스크톱 모드 각각 수집해 비교한다. username/current-password가 노드 힌트 또는 HTML 속성으로 제공되는지, form off의 영향을 받는지, 브라우저별 요청 차이가 있는지 기록한다. 해당 결과가 수집되기 전까지 모바일 테스트 통과를 주장하지 않는다.
