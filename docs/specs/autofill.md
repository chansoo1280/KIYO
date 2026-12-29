# Specification — Autofill (자동완성)

**상태**: 구현됨 (`dev` 2026-12-04 기준). 구현되지 않은 항목은 해당 위치에 "미구현"으로 표시한다.
**경로**: `docs/specs/autofill.md`
**관련 헌법**: `CONSTITUTION.md` §5 보안 규칙, §8 헌법 위반 체크리스트
**연계 스펙**: `docs/specs/security.md` (키, 생체인증, Keystore)
**적용 범위**: `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/`, `android/app/src/main/java/io/github/chansoo1280/kiyo/capacitor/`, `src/plugins/kiyoautofill.ts`, `src/plugins/kiyoautofill.web.ts`

---

## Goal

KIYO 앱의 Android AutofillService 기반 자동완성 기능 요구사항을 단일 진실 공급원으로 명시한다.
React WebView 측의 볼트 데이터와 Android 네이티브 측의 AutofillService/SQLCipher DB 간 계정 동기화, 필드 탐지·매칭, FillResponse 구성, 인증 흐름을 포함한다.

무엇을(What)만 정의하며, 어떻게(How)는 Plan 단계(docs/plans/)에서 다룬다.

---

## Context / Assumptions

### 현재 상태 (Current State)

| 항목 | 현황 | 소스 |
|------|------|------|
| AutofillService | Android `AutofillService` 구현, `onFillRequest`(추천)와 `onSaveRequest`(저장 요청, AFR-11) 처리 | `KiyoAutofillService.kt` |
| 필드 탐지 | WebView/View 노드 탐지, autofillHints·htmlAutocomplete 기반 스코어링, OTP 음성 신호, 신규가입 보너스 | `FieldDetector.kt`, `FieldScorer.kt`, `FieldScoringRules.kt`, `HtmlAttributeExtractor.kt`, `ViewNodeExtractor.kt` |
| 도메인 매칭 | 와일드카드 서브도메인, 패키지명 정확 일치, 대소문자/포트/www 정규화, `findBestMatch` 통합 점수. 웹 도메인은 알려진 브라우저가 요청할 때만 사용 | `DomainMatcher.kt`, `AutofillCaller.kt` |
| 인증 | `UserNotAuthenticatedException` → BiometricPrompt/PIN 폴백 → 재요청, auth 캐시 (debug 300초 / release 30분) | `KiyoAutofillService.kt` (인증 처리 인라인), `FillResponseBuilder.kt` |
| 계정 동기화 | React 측 볼트 계정 → Android SQLCipher DB 동기화, 보안 다운그레이드 시 리셋 | `AutofillSyncManager.kt`, `AutofillRepository.kt` |
| Capacitor 브리지 | `KiyoAutofillPlugin` (TS 정의), 웹 폴백 | `kiyoautofill.ts`, `kiyoautofill.web.ts`, `KiyoAutofillPlugin.kt` |
| 키 보호 | `kiyo_master_key[_N]` (Autofill DB_KEY 래핑), `kiyo_index_master_key` (인덱스 키 래핑, 인증 불필요), `DatabaseKeyManager` (DataStore alias 포인터 + 암호화 블롭) | `KeystoreManager.kt`, `DatabaseKeyManager.kt` |
| 네트워크 | AndroidManifest에 인터넷 권한 미부여, fetch/XHR 금지 | `AndroidManifest.xml` |

### 전제 조건 (Assumptions)

1. 타겟 플랫폼은 Android (API 26+)이며, Capacitor 브리지를 통해 React WebView와 통신한다.
2. Android AutofillService는 시스템 수준의 자동완성 프레임워크로, 사용자가 시스템 설정에서 KIYO 서비스를 활성화해야 동작한다.
3. React 측 `cryptoKey`(PIN→PBKDF2→AES-GCM)와 Android 측 Keystore 키(`kiyo_master_key_N`)는 별도다. 브리지를 넘는 것은 두 가지뿐이다. 계정 동기화는 복호화된 계정 데이터(비밀번호 포함)를 SQLCipher DB로 보내고, 생체인증 등록(`KiyoSecureKey.storeKey`)은 볼트 키를 한 번 넘겨 `kiyo_secure_master_key`로 래핑한다. `DB_KEY`는 네이티브 밖으로 나가지 않는다. 자세한 규칙은 `docs/specs/security.md`와 CONSTITUTION.md §5를 따른다.
4. Autofill SQLCipher DB의 DB_KEY는 Keystore 키 `kiyo_master_key_N`(구버전 기기는 `kiyo_master_key`)으로 AES-GCM 래핑되어 보호된다. Keystore 없이 DB_KEY 평문에 접근할 수 없다. 키 이름과 세대 규칙은 [security.md](security.md) 3.1.
5. 네트워크 전송은 전혀 발생하지 않음 (오프라인 전용).
6. `syncAutofillToken()`은 deprecated/no-op이며, 순수 Keystore 기반 인증만 사용한다.
7. Autofill용 계정 데이터는 React 볼트와 Android SQLCipher DB 간에 동기화되며, 동기화는 React → Android 단방향이다. 계정이 바뀌거나 볼트를 열 때 자동으로 하고, 설정의 "동기화"로 직접 할 수도 있다(AFR-14).

---

## Functional Requirements (기능 요구사항)

각 요구사항은 테스트 가능한 Given/When/Then 형식으로 작성한다.

### AFR-1: AutofillService 활성화 상태 조회

**Given** 사용자가 Android 시스템 설정에서 Autofill 서비스를 구성한다  
**When** React 측이 `isAutofillEnabled()`를 호출한다  
**Then** `AutofillStatus`에 `enabled`, `hasService`, `isOurService`, `isEnabled`, `hasEnabledServices`, `servicePackageName`, `serviceClassName`이 정확히 반영되어야 한다. 값이 없는 문자열 필드는 빼지 않고 `null`로 보낸다 (단위 `KiyoAutofillStatusContractTest`)

### AFR-2: Autofill 설정 화면 열기

**Given** 사용자가 앱 내에서 Autofill 활성화를 요청한다  
**When** Autofill 설정 화면 열기가 요청된다  
**Then** Android 시스템 Autofill 설정 화면이 열려야 하며, 사용자가 KIYO 서비스를 선택할 수 있어야 한다

### AFR-3: 필드 탐지 (Field Detection)

**Given** WebView 또는 네이티브 앱의 로그인/회원가입 폼이 표시된다  
**When** `FieldDetector`가 입력 필드 후보를 스캔한다  
**Then** 다음 신호를 기반으로 사용자명/비밀번호 필드를 탐지해야 한다:
- `autofillHints` (username, password 등)
- `htmlAutocomplete` (username, current-password, new-password, email 등)
- `htmlInputType` (email, password, text 등)
- 크롬·WebView가 넘기는 `label`과 판단값(`computed-autofill-hints`, `ua-autofill-hints`의 USERNAME·EMAIL_ADDRESS)
- 한국어 힌트·라벨 키워드("아이디", "이메일")
- 클래스명/ID 기반 폴백 (낮은 가중치)
- `htmlInputType`이 checkbox·radio·hidden·submit·button·reset·file·image인 칸은 후보에서 뺀다

**Given** 아이디 칸에 표준 표시(힌트, autocomplete, 이름, 라벨)가 하나도 없다 (네이버 앱 로그인 화면)  
**When** 비밀번호 칸은 찾았지만 사용자명 점수를 넘는 칸이 없다  
**Then** 비밀번호 칸과 같은 부모 아래, 비밀번호 칸 바로 앞의 보이는 일반 입력 칸을 사용자명 칸으로 쓴다(이유 `before-password`). 비밀번호 칸이 없는 화면(채팅, 검색)은 바뀌지 않는다. 저장(`onSaveRequest`) 경로에는 이 규칙을 쓰지 않는다

네이버 앱 아이디 칸은 이 규칙으로 찾아 추천은 뜨지만, 앱이 아이디 값을 받지 않아 비밀번호만 채워진다. 네이버 웹 로그인에서는 두 칸 모두 채워진다. 앱 쪽 동작이라 KIYO에서 고칠 수 없다([012 research R9](012-username-field-autofill/research.md)).

**Given** 아이디 칸과 비밀번호 칸을 모두 찾았다  
**When** 계정 추천 목록을 만든다  
**Then** 아이디 칸을 먼저 눌러도 아이디 칸 아래 추천이 떠야 한다 (E2E `UsernameFieldAutofillE2ETest`, 단위 `NaverLikeFormDetectionTest`·`FieldScorerTest`·`FillResponseBuilderAuthTest`)

**Given** 로그인이 아닌 화면의 입력칸(채팅, 검색)을 누른다 (제미나이 앱 채팅창)  
**When** 아이디·비밀번호 칸을 찾는다  
**Then** 다음 규칙으로 후보에서 뺀다(스펙 [013](013-non-login-field-suggestion/spec.md)):
- 칸 이름 키워드는 앱 패키지 이름을 빼고 칸 자신의 리소스 이름에서만 찾는다
- 리소스 이름, 안내 문구, `aria-label`, HTML `name`·`id`의 아이디 키워드는 낱말 단위로 찾는다. 밑줄·하이픈·점·대소문자 바뀜이 경계이고, "id"는 낱말 전체일 때만 인정한다(`android`, `guide`는 아님)
- 버튼, 진행 표시줄, 체크박스, 스위치, 스피너 같은 위젯은 입력칸이 아니다
- 여러 줄 글 입력칸은 `autofillHints`나 `autocomplete`로 아이디·이메일을 명시하지 않으면 아이디 후보가 아니다
- 비밀번호 칸이 없는 화면에서는 칸 자신에 아이디 표시(힌트, autocomplete, 이메일 입력 종류, 이름·안내 문구·라벨의 아이디 낱말, 크롬 판단값, 구글 로그인 규칙)가 있어야 아이디 칸으로 본다. 글 입력 종류나 웹 `type=text`만으로는 아니다
- 비밀번호 칸이 있는 화면의 판단과 `before-password` 규칙은 그대로다
(E2E `UsernameFieldAutofillE2ETest.chatScreenShowsNoSuggestion`, 단위 `GeminiChatScreenDetectionTest`·`FieldScoringRulesTest`)

**Given** `htmlAutocomplete=one-time-code` (OTP 필드)  
**When** 사용자명 점수 계산이 수행된다  
**Then** OTP 음성 신호(`SCORE_OTP_NEGATIVE`)가 적용되어 사용자명 후보에서 제외되어야 한다

### AFR-4: 도메인/패키지 매칭

**Given** 자동완성을 요청한 화면이 있다  
**When** 매칭할 계정을 찾는다  
**Then** 다음 규칙에 따라 계정을 매칭해야 한다:
- KIYO 자기 화면과 `isOurService`는 실행 중인 빌드의 앱 ID로 판단한다. 앱 ID에 접미사를 붙인 테스트용 빌드도 자기 서비스를 알아본다
- 요청한 앱은 시스템이 알려 준 실행 중 액티비티의 패키지 이름 하나로 정한다. 화면 노드가 보고한 패키지(`idPackage`)는 쓰지 않는다
- 패키지 이름은 정확히 같을 때만 맞는다(`com.example.app` ≠ `com.example.app.beta`)
- 웹 도메인은 요청한 앱이 알려진 브라우저(Chrome, 삼성 인터넷, 웨일, Firefox, Edge, Brave, Opera, Vivaldi, DuckDuckGo)일 때만 쓴다. 다른 앱이 보고한 웹 도메인은 무시한다(앱이 마음대로 넣을 수 있는 값이라 피싱에 쓰일 수 있음, [보안 점검 H-1](../reviews/2026-12-04-security-audit.md))
- 알려진 제한: 삼성 인터넷은 목록에 있지만 다른 앱의 자동완성이 동작하지 않는다(25.0.0.41부터 [사용자 보고](https://eu.community.samsung.com/t5/mobile-apps-services/autofill-with-third-party-password-managers-no-longer-working-in/td-p/9772564)). 설정 > 사용자 가이드의 "자주 묻는 질문"에서 다른 브라우저를 쓰도록 안내한다
- 와일드카드 서브도메인 (`*.example.com` → `api.example.com` 등)
- 도메인 정규화 (소문자 변환, `www.` 제거, 포트 제거)
- 자동 저장(AFR-11)도 같은 규칙으로 패키지와 도메인을 기록한다

### AFR-5: FillResponse 구성

**Given** 매칭된 계정이 하나 이상 존재한다  
**When** AutofillService가 `FillResponse`를 구성한다  
**Then** `FillResponseBuilder`/`DatasetFactory`를 통해 데이터셋이 생성되며, 인증이 필요한 경우 `createAuthResponse()`로 생체인증/ PIN 프롬프트 데이터셋을 반환해야 한다

### AFR-6: 생체인증 / PIN 인증 흐름

**Given** DB_KEY 접근에 인증이 필요한 상태(`UserNotAuthenticatedException`)  
**When** FillResponse에 auth 데이터셋이 포함되어 사용자가 인증 프롬프트를 본다  
**Then** 생체인증 성공 시 즉시 재요청, 실패/취소 시 PIN/패턴 폴백, 인증 후 stale auth 상태가 남지 않아야 한다

**Given** 성공적인 인증 후 auth 캐시가 유효한 상태  
**When** 동일한 세션 내 재요청이 발생한다  
**Then** 추가 프롬프트 없이 캐시된 인증으로 처리되어야 한다 (캐시 유효시간: debug 300초 / release 30분)

**Given** 추천 목록에서 잠금 해제를 눌러 인증했다  
**When** `AutofillAuthActivity`가 같은 화면의 추천을 다시 만든다  
**Then** 인증 전과 같은 `FieldDetector.findLoginFields` 결과(`before-password` 규칙 포함)로 두 칸을 채우고, 결과와 관계없이 연 DB를 닫는다 (단위 `AuthenticatedFillResponseTest`)

**Given** 추천 목록에서 잠금 해제를 눌러 인증 창이 떴다  
**When** 사용자가 인증을 취소한다  
**Then** 같은 칸에 잠금 해제 항목이 남아 있어 다시 눌러 인증하고 채울 수 있어야 한다 (E2E `AutofillE2ETest.authResync`, 이유는 [0004](../decisions/0004-android-platform-workarounds.md) 7장)

### AFR-7: 계정 동기화 (React → Android SQLCipher)

**Given** React 측 볼트 계정 데이터가 변경된다  
**When** 계정 동기화가 요청된다  
**Then** `AutofillSyncManager`가 보안 다운그레이드 확인 → 리포지토리 초기화 → 보안 업그레이드 플래그 확인 → 보안 키 획득(필요 시 재래핑) → `AutofillRepository`를 통한 SQLCipher DB 동기화 순서로 수행해야 한다

**Given** 동기화 중 `UserNotAuthenticatedException`이 발생한다  
**When** 인증이 필요하다  
**Then** pending sync를 저장하고 인증 액티비티를 실행하며, 인증 결과에 따라 재시도 또는 `authRequired=true` 응답을 반환해야 한다. 인증 필요 응답에도 `syncedCount`, `errorCount`를 0으로 넣는다

**Given** 계정 DB에는 썼지만 매칭용 인덱스 DB를 쓰지 못했다  
**When** 동기화 결과를 돌려준다  
**Then** 추천에 쓸 수 없으므로 전체 실패(`success=false`)로 답한다. 인덱스까지 쓴 뒤에만 성공이다 (단위 `AutofillRepositoryTest`)

**Given** 볼트 계정을 자동완성 계정으로 바꾼다  
**When** `autofillEligibility.ts`와 Android `AccountMapper`가 계정 필드를 읽는다  
**Then** 사용자명은 `email`·`text` 필드 중 값이 있는 첫 번째 필드, 비밀번호는 `password` 필드(여러 개면 마지막)에서만 가져오고, 둘 중 하나라도 없으면 그 계정은 보내지 않는다. 숨김 텍스트(`secret`) 필드는 쓰지 않는다. `autofillEnabled`가 `false`인 계정은 동기화 대상에서 제외한다(React 측 `selectAutofillSyncAccounts` 필터와 Android `AccountMapper` 방어 모두 적용). 두 쪽의 판단은 `autofill-eligibility.json` 하나로 함께 테스트한다. 동기화 시점은 AFR-14를 따른다.

### AFR-8: 보안 다운그레이드 / 업그레이드 처리

**Given** Keystore 키가 무효화(KPInvalidated)되거나 보안 다운그레이드가 감지된다  
**When** `resetAutofillData()`가 호출된다  
**Then** 마스터 키 + DB_KEY 블롭 + SQLCipher DB 파일이 삭제되고, 새로운 alias로 fresh wrapping이 즉시 커밋되어야 한다. 구 wrapping 복구는 시도하지 않는다.

### AFR-9: 네트워크 완전 차단

**Given** Autofill 관련 어떤 코드 경로에서 네트워크 요청을 시도한다  
**Then** 요청은 차단되어야 하며, AndroidManifest에 `android.permission.INTERNET`이 선언되어 있지 않아야 한다. OkHttp/Retrofit 등 네트워크 라이브러리 의존성이 추가되어서는 안 된다.

### AFR-10: 민감 정보 로깅 금지

**Given** Autofill 처리 중 에러가 발생한다  
**When** `Log.e`, `Log.d` 등의 로그 출력이 사용된다  
**Then** 키 자료, PIN, 계정 비밀번호, ciphertext 등 민감 정보는 로그에 출력되지 않아야 한다 (에러 메시지/코드만 출력)

**Given** 디버그 빌드다  
**When** 자동완성 요청을 처리한다  
**Then** 칸 구조 기록에는 정해진 웹 속성(name, type, id, label, 판단값, visibility)만, 요청 요약에는 칸 id·점수·이유·호출자·응답 종류만 남기고 입력값은 남기지 않는다

### AFR-11: 계정 저장 (onSaveRequest)

다른 앱이나 웹에서 로그인할 때 "저장할까요?"를 묻는다. 저장을 누르면 KIYO를 열고, 잠금이 풀리면 계정을 볼트에 저장한 뒤 목록 위에 상세 시트를 연다. 요구사항은 [017-autofill-save-request](017-autofill-save-request/spec.md)에 있다.

**Given** 마지막으로 연 볼트의 "자동완성 사용"과 "로그인할 때 저장 물어보기"가 켜져 있고 Android 9 이상이다  
**When** 비밀번호 칸이 있는 화면의 추천 요청에 응답한다  
**Then** 추천이 있든 없든 응답에 `SaveInfo`를 넣는다. 하나라도 만족하지 않으면 넣지 않는다

**Given** 사용자가 저장 창에서 "저장"을 누른다  
**When** Android 시스템이 `onSaveRequest`를 호출한다  
**Then** 아이디와 비밀번호를 앱 메모리에만 최대 5분 두고 KIYO를 연다. 자동완성 DB에는 직접 쓰지 않는다

**Given** 비밀번호를 읽을 수 없다  
**When** `onSaveRequest`가 실행된다  
**Then** 저장하지 않고, 저장하지 못했다고 알린다

**Given** 저장 대상 앱이 KIYO 자체(`io.github.chansoo1280.kiyo`)이다  
**When** 추천 요청이나 `onSaveRequest`가 실행된다  
**Then** 저장을 묻거나 저장하지 않는다

### AFR-12: 크롬 자동완성 설정 안내

설정 > 비밀번호 자동완성에서 크롬의 "다른 서비스를 사용하여 자동 완성" 설정 화면을 바로 열고, 이 설정이 꺼져 있으면 알려 준다. 요구사항은 [014-chrome-autofill-settings](014-chrome-autofill-settings/spec.md)에 있다.

### AFR-13: 동기화되지 않는 계정과 사유 보기

설정 > 비밀번호 자동완성에서 동기화에서 빠지는 계정의 목록을 열고, 계정마다 사유를 보여 준다. 요구사항은 [015-unsynced-accounts](015-unsynced-accounts/spec.md)에 있다.

### AFR-14: 자동 동기화

계정을 바꾸거나 볼트를 열면 자동완성을 열린 볼트의 계정으로 자동으로 맞춘다. "자동완성 사용"은 볼트마다 따로 두고 기본은 꺼짐이다. 꺼진 볼트를 열면 자동완성 목록을 비운다. 기기 인증이 필요하면 인증 창을 띄우고, 취소하면 반영 대기로 표시한다. 볼트를 잠가도 목록은 그대로 둔다. 요구사항은 [016-autofill-auto-sync](016-autofill-auto-sync/spec.md)에 있다.

### AFR-15: 키보드 위 추천

Android 11 이상에서 키보드가 지원하면 추천을 칸 아래 목록 대신 키보드 위에 띄운다. 아이콘과 아이디만 보이고, 인증이 필요하면 "잠금 해제"만 보인다. 길게 누르면 자동완성 설정이 열린다(Android 14에서는 로그인하는 앱에 따라 열리지 않을 수 있다. [0004](../decisions/0004-android-platform-workarounds.md) 8장). 최근에 쓴 계정부터 보이고, 맞는 계정이 키보드가 받는 개수보다 많으면 마지막 자리에 "모두 보기"가 뜬다. 누르면 맞는 계정을 모두 보여 주는 화면(`AutofillPickerActivity`)에서 고른다. 칸 아래 목록의 순서는 그대로다. 요구사항은 [019-keyboard-suggestions](019-keyboard-suggestions/spec.md)에 있다.

---

## Non-Functional Requirements (비기능적 요구사항)

| 카테고리 | 요구사항 | 측정/검증 방법 |
|----------|----------|---------------|
| **보안** | `kiyo_master_key`(Autofill DB_KEY), `kiyo_index_master_key`(인덱스 키), `kiyo_secure_master_key`(생체인증) 별도 별칭 보호. 새 별칭은 헌법 개정 필요 | 코드 리뷰, 별칭 상수 확인 |
| **보안** | DB_KEY는 Keystore로 래핑, 평문 미노출 | `DatabaseKeyManager` 단위 테스트 |
| **보안** | 브리지로 키 자료를 넘기는 경로는 `docs/specs/security.md`에 적힌 경우(생체인증 등록)로 한정, `DB_KEY`는 네이티브 밖으로 전달 금지 | 코드 리뷰, 브리지 인터페이스 검토 |
| **보안** | `syncAutofillToken()` deprecated/no-op, 순수 Keystore 기반 인증만 사용 | 코드 검토, 테스트 |
| **보안** | AndroidManifest에 인터넷 권한 없음 | 정적 분석, 빌드 검증 |
| **보안** | 민감 정보 로그 미출력 | 코드 리뷰, 로그 호출 모킹 테스트 |
| **성능** | 필드 탐지 스코어링은 WebView 노드 수에 선형 비례, 차단 최소화 | 측정 |
| **성능** | auth 캐시 유효시간: debug 300초 / release 30분 | `KeystoreManager` 구현 검토 |
| **호환성** | API 26+ AutofillService API 사용 | 기기/에뮬레이터 테스트 |
| **오프라인** | 네트워크 없이 모든 자동완성 기능 동작 | 네트워크 차단 상태에서 E2E 테스트 |
| **테스트** | crypto/보안 관련 변경 시 통합 테스트 추가 | `npm run check` + androidTest |

---

## Out of Scope (명시적 제외)

다음 항목은 본 Autofill 스펙의 범위에 포함하지 않는다:

1. **React/WebView 측 `cryptoKey` 관리**: `docs/specs/security.md` (PIN→PBKDF2→AES-GCM, 키 메모리만) 참조.
2. **Android Keystore 키 관리 세부사항**: `docs/specs/security.md` (KeystoreManager, DatabaseKeyManager, SecureKeyManager) 참조.
3. **생체인증 UI/UX 세부사항**: BiometricPrompt 다이얼로그 디자인, 콜백 타이밍 등은 별도 UI 스펙.
4. **클라우드 동기화 / 백업 서버**: 모든 데이터는 기기 로컬에만 저장.
5. **iOS / 데스크톱 / 웹 단독 실행**: 타겟은 Android만. iOS Password AutoFill은 본 스펙에서 다루지 않음.
6. **필드 스코어링 상수 값 튜닝 세부사항**: `docs/plans/2026-08-24-autofill-field-detection.md` 등 별도 계획 문서 참조.

---

## Acceptance Criteria (수락 기준)

본 스펙이 완료됐다고 판단하는 조건. 각 항목은 테스트로 검증 가능해야 한다.

- [ ] **AC-1**: `isAutofillEnabled()`가 정확한 `AutofillStatus` 반환 (JVM 단위 테스트)
- [ ] **AC-2**: `requestAutofillEnable()`이 시스템 설정 화면 호출 (코드 리뷰 + E2E)
- [ ] **AC-3**: OTP 필드(`one-time-code`)가 사용자명 후보에서 제외됨 (JVM 단위 테스트)
- [ ] **AC-4**: 와일드카드 서브도메인, 패키지명 정확 일치, 도메인 정규화, 브라우저가 아닌 앱의 웹 도메인 무시 (JVM 단위 테스트 `DomainMatcherTest`, `AutofillCallerTest`)
- [ ] **AC-5**: 인증 필요 시 `createAuthResponse()`로 생체인증/PIN 프롬프트 데이터셋 반환 (JVM 단위 테스트)
- [ ] **AC-6**: 인증 취소/실패 시 stale auth 상태 미잔류, PIN 폴백 동작 (JVM 단위 테스트 + E2E)
- [ ] **AC-7**: auth 캐시 유효시간 만료 후 재인증 요구 (debug 300초 / release 30분, E2E)
- [ ] **AC-8**: React → Android 계정 동기화 정상 수행, 보안 다운그레이드 시 리셋 + fresh re-wrap (JVM + E2E)
- [ ] **AC-9**: KPInvalidated 시 구 wrapping 복구 없이 새 alias로 fresh 커밋 (JVM 단위 테스트)
- [ ] **AC-10**: AndroidManifest에 `android.permission.INTERNET` 선언 없음 (정적 분석)
- [ ] **AC-11**: Keystore/생체인증 에러 로그에 키 자료/PIN/ciphertext 미노출 (코드 리뷰 + 테스트)
- [ ] **AC-12**: `npm run check` (typecheck + test) 통과, Android 변경 시 `npx cap sync android` 실행
- [ ] **AC-13**: 헌법 §8 위반 체크리스트 전 항목 통과 (Autofill 측 적용)
- [ ] **AC-14**: 로그인이 아닌 입력칸(채팅)에는 추천이 뜨지 않음 (JVM 단위 테스트 `GeminiChatScreenDetectionTest`, E2E `chatScreenShowsNoSuggestion` 5번 반복)

---

## Open Questions (미결정 사항 — 추측하지 않음)

| 항목 | 현황 |
|------|------|
| **React → Android 동기화 트리거 시점**: **결정 변경(2026-12-22): 자동 동기화** ([016](016-autofill-auto-sync/spec.md)). 수동 "동기화" 버튼도 그대로 둔다 |
| **웹/앱 통합 매칭 우선순위**: **결정 완료: 현재 구현대로** (도메인 정확 매치 100점, 패키지명 정확 매치 80점 등 점수 기반 통합 매칭 — `DomainMatcher.findBestMatch`) |
| **다중 볼트 계정 동시 동기화**: **결정 완료: 현재 활성 볼트만 동기화** (여러 볼트의 병합/분리 미지원, 현재 활성 볼트 계정만 Android SQLCipher DB에 동기화) |

---

## 연계: 보안 스펙과의 경계

| 경계 지점 | React 측 보안 스펙 | Android 네이티브 보안 스펙 | 본 Autofill 스펙 |
|-----------|------------------|------------------------|----------------|
| PIN → 키 유도 | PBKDF2 100k → AES-GCM (`cryptoKey`) | 미사용 (Keystore 키 직접 사용) | 미사용 (Keystore 키 직접 사용) |
| 키 저장 | 메모리만, 디스크에는 평문 저장 금지 (생체인증용은 Keystore 래핑 예외) | Android Keystore (하드웨어/TEE) | `kiyo_master_key_N`으로 DB_KEY 래핑 ([security.md](security.md) 3.1) |
| 볼트 암호화 | 볼트 전체 단일 AES-GCM | SQLCipher DB AES-256 (DB_KEY) | SQLCipher DB 저장 |
| 생체인증 | `KiyoSecureKey` 플러그인으로 볼트 키 등록/해제 | `kiyo_secure_master_key` 보호 | DB_KEY 접근 시 인증 프롬프트 트리거 |
| 네트워크 | fetch/XHR 금지 | AndroidManifest 인터넷 권한 미부여 | 인터넷 권한 미부여, 네트워크 라이브러리 금지 |

각 계층은 자체 키 관리 범위를 가진다. Capacitor 브리지로 키 자료를 넘기는 경우는 `docs/specs/security.md`의 "키 자료가 브리지를 넘는 경우"에 적힌 것으로 한정한다.
