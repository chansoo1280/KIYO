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

- 모든 복사는 민감한 값으로 표시한다. Android 13 이상에서는 키보드 미리보기 등에 내용이 보이지 않는다.
- 복사하고 **30초** 뒤 클립보드를 지운다. 그 사이 다른 앱이나 사용자가 클립보드에 다른 것을 넣었으면 지우지 않는다(Android). 웹에서는 다른 내용인지 알 수 없어 30초 뒤 비운다.
- 새로 복사하면 30초를 다시 센다.
- 볼트를 잠그거나 닫으면 KIYO가 복사한 값을 바로 지운다.
- 30초가 지나기 전에 앱이 종료되면(최근 앱에서 밀어 닫기, 시스템이 앱을 정리) 30초 지우기가 취소되어 값이 클립보드에 남는다. Android 13 이상에서는 시스템이 약 1시간 뒤 클립보드를 비운다. 이 동작은 그대로 두기로 했다(docs/reviews/2026-12-04-security-audit.md M-4).
- 복사에 실패하면 버튼이 바뀌지 않는다.

## 3. 표시

- 누른 버튼이 지워질 때까지 체크 아이콘과 "복사됨"으로 바뀌고, 스크린 리더에는 `role="status"`로 알린다([ux.md](ux.md) 4장).
- 비밀번호 생성기는 남은 초를 함께 보여 준다("복사됨 (12s)").

## 4. 범위 밖

- 앱이 백그라운드로 갈 때 지우기(지우지 않는다. 30초 타이머와 잠금으로 처리)

## 5. 테스트

- 단위: `src/hooks/useClipboard.test.tsx`, `src/pages/Accounts/index.test.tsx`
- 통합: `src/persistence/vaultSecurity.integration.test.ts`(닫을 때 지움)
- 웹 E2E: `e2e/13-clipboard.spec.ts`
- Android E2E: `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/clipboard/`
