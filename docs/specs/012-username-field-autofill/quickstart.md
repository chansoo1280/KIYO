# Quickstart: 아이디 칸 자동완성 추천 (012)

구현 뒤 확인 순서. 저장소 루트에서 실행한다.

## 1. 단위 테스트 (기기 없음)

```bash
cd android && ./gradlew :app:testDebugUnitTest --tests "io.github.chansoo1280.kiyo.autofill.*"
```

새 테스트(크롬 모양 가짜 칸: className 없음, inputType 0, htmlInfo `name`·`type`·`id`·`label`·`computed-autofill-hints`)가 데스크톱형·모바일형에서 아이디 1개, 비밀번호 1개만 뽑는지, 숨은 칸·체크박스·버튼이 빠지는지 본다. 기존 테스트도 모두 통과해야 한다.

전체 확인은 커밋 전에:

```bash
npm run check
npx cap sync android
```

## 2. 자동완성 E2E (기기 또는 에뮬레이터, Windows PowerShell)

```powershell
cd android
.\ps1\run-autofill-e2e.ps1 -TestClass io.github.chansoo1280.kiyo.autofill.UsernameFieldAutofillE2ETest -VaultName debug-vault
```

- 아이디 칸만 눌러 추천이 떠야 통과한다. 비밀번호 칸으로 넘어가지 않는다.
- SC-001: 같은 명령을 5번 돌려 5번 모두 통과하는지 본다.
- SC-004: 인자 없이 한 번 더 돌려 기존 `AutofillE2ETest`도 통과하는지 본다.

## 3. 기능을 끈 빌드에서 실패 확인 (SC-003)

로컬에서만 `KiyoAutofillService`의 `usernameId`를 null로 바꿔 빌드하고 §2를 돌린다. 새 테스트가 실패해야 한다. 확인 뒤 변경을 되돌리고, 결과만 PR 설명에 적는다.

## 4. 네이버 앱 원인 확인 (디버그 빌드, 로그인하지 않음)

1. 디버그 빌드 KIYO를 기기에 설치하고 자동완성 서비스로 켠다.
2. 기록을 비운다: `adb logcat -c`
3. 네이버 앱 로그인 화면을 열고 아이디 칸을 누른다. 로그인은 하지 않는다.
4. 기록을 받는다:
   ```bash
   adb logcat -d -s ViewNodeTraversal KiyoAutofillService FieldDetector FieldScorer > naver-app-autofill.log
   ```
5. 읽는 법:
   - `className`에 `WebView`가 있고 그 아래 칸에 `html{...}`가 보이면 웹 화면이다.
   - `className`이 `EditText` 계열이고 `html=none`이면 앱 자체 화면이다. 이 경우 테스트 앱에 같은 모양의 앱 화면을 더한다(spec FR-006).
   - `fillRequest` 줄의 `username=none`이면 칸 판단 문제, `response=none:...`이면 그 이유를 본다. 아이디 칸을 눌렀는데 `fillRequest` 줄이 없으면 요청이 오지 않은 것이다(research R7).

기록에는 입력값이 없지만, 공유 전에 한 번 훑어본다.

## 5. 실제 화면 수동 확인 (SC-005, 릴리스 전 각 1회)

| 어디 | 준비 | 확인 |
| --- | --- | --- |
| 네이버 앱 | 계정이 네이버 앱 패키지로 맞춰져 있음 | 아이디 칸을 먼저 눌러 추천이 뜨는지 |
| 브라우저 | 삼성 인터넷·웨일: 계정에 `nid.naver.com` 도메인. 크롬: 설정에서 다른 자동완성 서비스 사용 켬 | 아이디 칸을 먼저 눌러 추천이 뜨는지 |

추천을 골라 두 칸이 채워지는지까지만 보고, 로그인 버튼은 누르지 않는다.
