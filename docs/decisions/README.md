# 결정 기록 (Decision Records)

코드만 봐서는 알 수 없는 "왜"를 남기는 곳이다. 헌법(`CONSTITUTION.md` §3)에 따라 코드에는 주석을 쓰지 않고, 이유가 필요한 줄에는 이 문서들을 가리키는 한 줄만 둔다.

```ts
// 결정: docs/decisions/0001-sqlcipher-no-hook.md
```

- 파일 이름: `NNNN-짧은-제목.md` (0001부터, 결정 하나에 파일 하나)
- 내용: 상황 / 결정 / 이유 / 대안 / 상태
- 상태: `유효` 또는 `대체됨 → NNNN`. 결정이 바뀌면 문서를 지우지 말고 새 문서를 만든 뒤 상태를 바꾼다.
- 이미 스펙·플랜·이슈에 이유가 적혀 있으면 새 문서를 만들지 않고 그 위치를 가리킨다 (`// 참고: docs/specs/auto-backup.md 10장 #5`).

| 번호 | 제목 | 상태 |
| --- | --- | --- |
| 0001 | [SQLCipher hook 미사용](0001-sqlcipher-no-hook.md) | 유효 |
| 0002 | [생체인증에서 CryptoObject 미사용](0002-biometric-no-cryptoobject.md) | 유효 |
| 0003 | [Autofill 키 수명과 보안 상태 전환](0003-autofill-key-lifecycle.md) | 유효 |
| 0004 | [Android 플랫폼 동작에 맞춘 처리](0004-android-platform-workarounds.md) | 유효 |
| 0005 | [Microsoft 아이콘 제외](0005-no-microsoft-icon.md) | 유효 |
| 0006 | [첫 화면 볼트 불러오기 타임아웃과 재시도](0006-root-preload-timeout-retry.md) | 유효 |
| 0007 | [Capacitor 플러그인에서 ActivityResultLauncher 패턴 사용](0007-activity-result-launcher-pattern.md) | 유효 |
| 0008 | [Android 앱 ID를 io.github.chansoo1280.kiyo로 정함](0008-android-application-id.md) | 유효 |
| 0009 | [하단 시트에 Base UI Drawer 사용](0009-base-ui-drawer.md) | 유효 |
