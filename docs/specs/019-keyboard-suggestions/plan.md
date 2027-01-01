# Implementation Plan: 키보드 위 자동완성 추천

**Branch**: `feat/keyboard-suggestions` → `dev` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

## Summary

추천 응답에 지금의 칸 아래 모양과 키보드 위 모양을 함께 담는다. 어느 쪽을 쓸지는 Android가 키보드를 보고 정한다. 최근 사용 순서는 Android가 알려 주는 "고른 추천" 기록을 읽어 만든다. 다 보이지 못한 계정은 KIYO의 선택 화면으로 고른다.

위험한 가정(삼성 키보드에서 뜨고, 같은 칸에서 다시 뜬다)을 먼저 확인하려고 두 단계로 나눈다.

| 단계 | 내용 | 끝나는 조건 |
|------|------|------|
| A | 키보드 위 표시, 잠금 해제, 스위치, 길게 누르기 | 에뮬레이터 E2E 통과. 갤럭시 A35 확인은 병합 뒤에 한다(FR-001, [device-checks.md](../device-checks.md)) |
| B | 최근 사용 순서, "모두 보기" | US4 E2E 통과 |

A와 B는 PR을 나눈다. A만 있을 때는 키보드가 받는 개수보다 계정이 많으면 임시로 칸 아래 목록을 썼다.

## Technical Context

- Android 11(API 30) 이상에서만 새 코드를 쓴다. 최소 버전은 API 26 그대로다.
- 라이브러리: 이미 있는 `androidx.autofill:autofill:1.3.0`. 새 의존성과 권한은 없다.
- 저장: 이미 있는 SQLCipher 인덱스 DB에 칸과 표를 더한다. 새 키는 없다.

## 단계 A

### 키보드 위 모양 (`autofill/response/InlinePresentationFactory.kt`, 새 파일)

- `autofill_service.xml`에 `android:supportsInlineSuggestions="true"`를 넣는다. API 29 이하는 이 속성을 무시한다.
- 입력: `InlineSuggestionsRequest`. 개수는 `maxSuggestionCount`, 모양은 `inlinePresentationSpecs`에서 순서대로 가져오고 모자라면 마지막 것을 다시 쓴다.
- `UiVersions.getVersions(spec.style)`에 버전 1이 없으면 null을 돌려준다. 이때는 응답 전체에 키보드 위 모양을 넣지 않는다.
- 모양은 `InlineSuggestionUi.newContentBuilder(길게 누르기 Intent)`로 만든다.

| 항목 | 아이콘 | 글자 | 낭독 |
|------|------|------|------|
| 계정 | `IconResourceMapper` 결과. 밝은 화면과 어두운 화면에서 모두 보이는 회색이다. Gboard가 입히는 연한 색은 명암비가 1.7이라 키보드가 색을 바꾸지 못하게 한다 | 아이디 | 제목, 아이디 |
| 잠금 해제 | 자물쇠 | 잠금 해제 | KIYO 잠금 해제 |
| 모두 보기(B) | KIYO | 모두 보기 | KIYO 계정 모두 보기 |

### 응답에 넣기

키보드 위에 띄울지는 한 곳(`InlineSuggestionPolicy`)에서 정한다: API 30 이상, 요청이 null이 아님, 스위치 켜짐, 버전 1 지원. 아니면 지금 코드와 똑같은 응답을 만든다.

| 파일 | 바꾸는 것 |
|------|------|
| `KiyoAutofillService` | `request.inlineSuggestionsRequest`(API 30+)를 `FillResponseBuilder`로 넘긴다 |
| `DatasetFactory` | 계정마다 `setValue(id, value, RemoteViews, InlinePresentation)`을 쓴다. 두 칸 모두에 같은 모양을 넣는다 |
| `FillResponseBuilder.createAuthResponse` | `setAuthentication(ids, sender, RemoteViews, InlinePresentation)`을 쓴다 |
| `AutofillAuthActivity`, `AuthenticatedFillResponse` | Intent의 `AutofillManager.EXTRA_INLINE_SUGGESTIONS_REQUEST`를 읽어 인증 뒤 응답에도 같은 모양을 넣는다. 빠뜨리면 인증한 뒤에만 칸 아래로 떨어진다 |

`RemoteViews`는 늘 함께 넣는다. 그래야 키보드가 지원하지 않을 때 칸 아래 목록이 뜬다.

### 스위치

`settingsStore`에 `keyboardSuggestions`(기본 `true`, 기존 사용자도 `true`)를 두고, 017의 `setSavePromptAllowed`와 같은 방식으로 기기에 적어 서비스가 읽게 한다.

| 파일 | 바꾸는 것 |
|------|------|
| `src/store/settingsStore.ts` | 값과 setter, 저장 목록 |
| `src/plugins/kiyoautofill.ts`, `.web.ts`, `KiyoAutofillPlugin.kt` | `setKeyboardSuggestionsAllowed({ allowed })`, 상태에 `keyboardSuggestionsSupported`(API 30+) |
| `autofill/response/KeyboardSuggestionSettings.kt` | SharedPreferences 값 하나. 적힌 값이 없으면 `true` |
| `AutofillSection.tsx` | "로그인할 때 저장 물어보기" 아래에 스위치. 지원하지 않으면 숨긴다 |
| `guideFaq.ts` | "추천이 안 보여요" 항목에 스위치 안내 |

### 길게 누르기

`MainActivity`를 `kiyo://settings/autofill`로 여는 `PendingIntent`(`FLAG_IMMUTABLE`)를 쓴다. 지금 딥링크는 `kiyo://settings`만 알고 설정 목록으로 간다. `routeFromDeepLink`에 `settings/autofill` → `/settings/autofill`을 더한다. 잠겨 있을 때 풀고 나서 그 화면으로 가는 것은 지금 있는 `pendingRoute`(`useAppDeepLink`, `Auth.tsx`)가 그대로 해 준다. 시스템 설정의 톱니바퀴(`AutofillSettingsActivity`)가 여는 화면은 바꾸지 않는다.

## 단계 B

### 저장

동기화는 `autofill_accounts`를 지우고 다시 넣어서 `_id`가 매번 바뀐다. 볼트의 계정 `id`는 볼트마다 1부터 시작해 겹친다. 그래서 `"<계정 id>:<createdAt>"`를 계정 키로 쓴다. `createdAt`이 없으면 키를 만들지 않고, 그 계정은 순서 기록 없이 뒤에 둔다.

인덱스 DB만 바꾼다(`kiyo_autofill_index.db` 1 → 2). 비밀번호가 든 메인 DB는 그대로다.

| 표 | 바꾸는 것 | 올릴 때 주의 |
|------|------|------|
| `autofill_index` | `account_key TEXT` | `ALTER TABLE`로 더해 매칭 행을 남긴다. 지우면 업데이트 뒤 다음 동기화까지 추천이 사라진다. 값은 다음 동기화 때 찬다 |
| `autofill_usage`(새 표) | `account_key TEXT PRIMARY KEY, used_at INTEGER NOT NULL` | |

기록을 인증이 필요 없는 인덱스 DB에 두는 이유: 고른 기록은 다음 추천 요청 때 읽는데, 그때 인증이 만료돼 있으면 메인 DB를 열 수 없다. 인덱스 DB도 암호화돼 있고, 계정 키에는 아이디나 제목이 들어 있지 않다.

- 매칭 표를 새로 쓸 때마다 같은 트랜잭션에서, 매칭 표에 없는 키의 기록을 지운다. 동기화, 빈 목록 동기화, `clearAllAccounts`가 모두 이 길을 지난다.
- 기록은 매칭 표에 있는 키일 때만 적는다. 볼트를 바꾼 뒤 늦게 읽은 이전 볼트의 기록이 남지 않는다.

### 고른 기록 읽기 (`autofill/usage/SuggestionUsageRecorder.kt`)

Android는 추천을 골라도 바로 알려 주지 않는다. `AutofillService.getFillEventHistory()`가 마지막 응답에서 고른 추천을 알려 준다.

1. 응답을 만들 때 계정 추천에 `Dataset.setId(계정 키)`를, 응답에 `setClientState`로 만든 시각을 넣는다. 인증 뒤 응답도 같다.
2. `onFillRequest`가 시작되면 새 응답을 돌려주기 전에 기록을 읽는다. 칸을 못 찾는 화면이어도 읽는다. 새 응답이 나가면 이전 기록은 사라진다.
3. `TYPE_DATASET_SELECTED`이면 그 계정의 `used_at`을 1번의 시각으로 바꾼다. 이미 더 늦은 시각이 있으면 두므로 같은 기록을 여러 번 읽어도 순서가 틀어지지 않는다.
4. 기록에 실패해도 추천은 그대로 보낸다.

한계: 고른 뒤 다음 추천 요청 전에 기기를 다시 켜면 그 기록은 없어진다.

### 순서와 "모두 보기"

- `SuggestionOrder`(순수 함수): `used_at` 내림차순, 기록이 없으면 지금 순서로 뒤에. 맞는 계정이 `max` 이하이면 모두, 넘으면 앞의 `max - 1`개와 "모두 보기".
- 칸 아래 목록 때문에 응답에는 계정 전부를 넣는다. 키보드 위 모양은 고른 계정에만 넣는다. Android는 키보드 위에 띄울 때 그 모양이 없는 추천을 건너뛴다. 이때 추천의 순서는 응답의 순서라서, 키보드 위 모양이 있는 응답에서만 최근 사용 순으로 넣는다. 그래서 키보드가 요청을 보냈는데 Android가 칸 아래로 떨어뜨리는 드문 경우에는 칸 아래 목록도 최근 사용 순이 된다.
- "모두 보기"는 값이 없는 추천에 `setAuthentication`을 붙여 만든다. 칸 아래로 떨어진 경우에도 보이므로 `RemoteViews`도 넣는다. 응답의 맨 뒤에 둔다. 값이 없는 추천은 글자를 입력하면 사라지므로, 어떤 글자에도 맞는 필터(`.*`)를 함께 넣어 남겨 둔다.
- `AutofillPickerActivity`(새 화면, `exported=false`, `FLAG_SECURE`, 최근 앱에서 제외): Intent의 화면 구조로 요청한 앱을 다시 확인하고 맞는 계정을 목록으로 보인다. 인증이 만료됐으면 먼저 인증한다. 인증과 계정 찾기는 `AutofillAuthActivity`와 `AuthenticatedFillResponse`에서 꺼내 함께 쓴다.
- 고르면 `used_at`을 바로 적고 `EXTRA_AUTHENTICATION_RESULT`에 그 계정의 `Dataset`을 담아 `RESULT_OK`로 끝낸다. `EXTRA_AUTHENTICATION_RESULT_EPHEMERAL_DATASET`(API 31+)을 `true`로 해야 "모두 보기" 자리가 고른 계정으로 바뀌지 않는다. API 30에서는 그 화면에서만 바뀔 수 있다.
- 닫으면 `RESULT_CANCELED`를 돌려준다. 빈 `RESULT_OK`는 자동완성 세션을 없앤다([0004](../../decisions/0004-android-platform-workarounds.md) 7장).
- 인증 화면과 다른 `PendingIntent` 요청 번호를 쓰고, 시스템이 값을 붙이므로 `FLAG_MUTABLE`이다.

## Constitution Check

| 항목 | 결과 |
| --- | --- |
| §3 주석 | 문서 참조와 도구 지시만 |
| §4 레이어 | 네이티브는 볼트를 모른다. 순서 기록은 자동완성 파생 데이터에만 있다 |
| §5 보안 | 새 키·권한 없음. 로그에는 위치와 개수만. 인증 전에는 "잠금 해제"만 |
| §6 테스트 | 단위, Android 단위, Android E2E |
| §8 | 볼트·백업 형식은 그대로 |

## 검증

- Android 단위: `InlineSuggestionPolicyTest`(API·요청 없음·스위치·버전), `SuggestionOrderTest`(기록 없음, 같은 시각, `max` 1·2·정확히 같음·넘음), `SuggestionUsageRecorderTest`(같은 기록 두 번, 늦은 시각 유지, 실패해도 응답), 인덱스 DB 올리기(매칭 행이 남는지), 동기화 뒤 기록 유지와 지우기, 볼트가 바뀌어 `id`가 같은 계정에 기록이 붙지 않는지, 인증 전 응답에 제목·아이디·개수가 없는지.
- 앱 단위: `pendingRoute.test.ts`에 `kiyo://settings/autofill`, 잠긴 상태에서 푼 뒤 `/settings/autofill`로 가는지, 설정 기본값과 스위치 표시 조건.
- Android E2E: `KeyboardSuggestionE2ETest`를 새로 만들고 a 잡에 등록한다.
  - 에뮬레이터 키보드에 기대지 않도록 `autofill-test-host`에 테스트용 키보드를 넣는다. 추천을 받는 개수(2개, 3개)와 지원 여부가 다른 키보드 셋이다. `ime enable`, `ime set`으로 고르고 끝나면 되돌린다.
  - 확인: 키보드 위에 뜸, 뒤로 가기 뒤 같은 칸, 채우기, 잠금 해제와 취소, 계정 3개에서 순서와 "모두 보기", 지원하지 않는 키보드에서 칸 아래, 길게 누르기.
  - 키보드 위 추천은 다른 프로세스가 그린다. UiAutomator가 글자를 못 찾으면 테스트용 키보드가 받은 항목의 위치를 알려 주게 하고 그 위치를 누른다. A의 첫 작업으로 확인한다.
  - 기존 자동완성 E2E는 `E2EEnv`에서 스위치를 끄고 돌린다. 칸 아래 목록이 그대로인지와 스위치 꺼짐(SC-003)을 함께 확인한다.
- 실제 기기(갤럭시 A35): 삼성 키보드로 SC-001을 확인하고 결과를 [device-checks.md](../device-checks.md)에 적는다.

## 문서

구현 PR에서 spec FR-016의 문서를 고친다. `data-structure.md`에는 설정 값과 DB 칸·표를, `security.md` 1장과 6장에는 마지막 사용 시각의 위치와 지우는 때를 적는다.

## 남은 확인

- Android 동작은 Android 14 코드를 읽어 확인했다. API 30과 삼성 기기에서 다를 수 있다.
