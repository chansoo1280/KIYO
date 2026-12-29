# 클립보드 스펙

- 기준: `dev` 2026-12-04
- 성격: 계정 값을 클립보드로 복사할 때의 동작을 정리한 문서다. 플랫폼 우회 배경은 [0004](../decisions/0004-android-platform-workarounds.md) 5절.

## 1. 복사하는 곳

| 화면 | 복사 대상 |
| --- | --- |
| 계정 목록 | 이메일, 비밀번호 |
| 계정 상세 | 비밀번호 필드 값 |
| 비밀번호 생성기 | 생성한 비밀번호 |

## 2. 동작

- 모든 복사는 민감한 값으로 표시한다. Android 13 이상에서는 복사할 때 뜨는 시스템 미리보기에 내용이 보이지 않는다.
- 복사하고 **30초** 뒤 클립보드를 지운다. 그 사이 다른 앱이나 사용자가 클립보드에 다른 것을 넣었으면 지우지 않는다(Android). 웹에서는 다른 내용인지 알 수 없어 30초 뒤 비운다.
- 삼성 키보드는 자체 클립보드 기록에 복사한 값을 평문으로 남기고, 30초 뒤에도 지우지 않는다(갤럭시 A35, Android 16, 2026-12-29 확인). 앱에서 이 기록을 지우거나 막는 방법은 찾지 못했다. 그래서 기본 키보드가 삼성 키보드일 때 비밀번호나 숨김 값을 복사하면 직접 지우라고 알린다(3장).
- 새로 복사하면 30초를 다시 센다.
- 볼트를 잠그거나 닫으면 KIYO가 복사한 값을 바로 지운다.
- 30초가 지나기 전에 앱이 종료되면(최근 앱에서 밀어 닫기, 시스템이 앱을 정리) 30초 지우기가 취소되어 값이 클립보드에 남는다. Android 13 이상에서는 시스템이 약 1시간 뒤 클립보드를 비운다. 이 동작은 그대로 두기로 했다(docs/reviews/2026-12-04-security-audit.md M-4).
- 복사에 실패하면 버튼이 바뀌지 않는다.

## 3. 표시

- 누른 버튼이 지워질 때까지 체크 아이콘과 "복사됨"으로 바뀌고, 스크린 리더에는 `role="status"`로 알린다([ux.md](ux.md) 4장).
- 비밀번호 생성기는 남은 초를 함께 보여 준다("복사됨 (12s)").

- 삼성 키보드에서 비밀번호, 숨김 값, 생성한 비밀번호를 복사하면 화면 위쪽에 "삼성 키보드의 클립보드 기록에는 비밀번호가 남아요. 쓴 뒤에 키보드에서 지워 주세요."를 10초 동안 보여 준다(`ClipboardHistoryNotice`). 닫기 버튼으로 바로 닫을 수 있다. 이메일 같은 다른 값에는 띄우지 않는다. 기본 키보드는 네이티브 플러그인이 `DEFAULT_INPUT_METHOD`로 확인한다.

## 4. 범위 밖

- 앱이 백그라운드로 갈 때 지우기(지우지 않는다. 30초 타이머와 잠금으로 처리)

## 5. 테스트

- 단위: `src/hooks/useClipboard.test.tsx`, `src/components/ClipboardHistoryNotice.test.tsx`, Android `KiyoClipboardPluginTest`(삼성 키보드 판정), `src/pages/Accounts/index.test.tsx`
- 통합: `src/persistence/vaultSecurity.integration.test.ts`(닫을 때 지움)
- 웹 E2E: `e2e/13-clipboard.spec.ts`
- Android E2E: `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/clipboard/`
