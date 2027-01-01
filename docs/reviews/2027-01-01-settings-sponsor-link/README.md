# 개발 후원 링크 화면 검토

- 기준: dev `d67f7d01ea051fe248b1a6f85e7472853282fac1`
- 후보 UI: `9459cb4f58674cfc4dd6b0b8db2962344319dca8`의 소스(PNG와 캡처 안정화 문서는 후속 커밋)
- 기존 Playwright 시각 검사 중 설정 관련 58개 상태를 Windows 로컬 Chromium에서 동일 설정으로 비교했다. 52개 상태의 비교는 성공, 6개 메인 설정 상태만 의도된 후원 행으로 엄격 비교 실패했다. 기존 기준선/허용 오차는 바꾸지 않았으며 사용자 승인 여부를 대신하지 않는다.
- Android 합성 화면은 실제 Android 기기에서 촬영한 화면이 아니다. 사용자 볼트나 계정 데이터는 사용하지 않고 시각 검사 전용 합성 파일을 사용했다.
- 확장된 가이드 전체 페이지는 고정 상태바가 스크롤 위치에 영향을 받으므로 원본과 후보를 동일 스크롤 위치로 캡처한다. 앱 동작·스타일 변경은 아니다.
- 웹 E2E 1/1, 설정 단위 9/9, Vitest 1260/1260, 타입검사·린트·웹 빌드·Android 앱/테스트 APK 컴파일 성공. 외부 Intent 실제 기기 테스트는 별도 Android E2E에서 실행할 예정이며 이 검토에서는 실기기 접근/설치하지 않았다.
- iOS 링크는 스토어 정책 검토 전 숨긴다. Google Play 실제 배포도 GitHub 조직 후원 수수료 및 무대가성 정책 확인 전 보류한다.

| 크기 / 상태 | 변경 전 | 변경 후 | 차이 |
|---|---|---|---|
| phone / settings | [이전](phone-settings-before.png) | [이후](phone-settings-after.png) | [diff](phone-settings-diff.png) |
| phone / settings-dark-large | [이전](phone-settings-dark-large-before.png) | [이후](phone-settings-dark-large-after.png) | [diff](phone-settings-dark-large-diff.png) |
| phone / settings-android-fixture | [이전](phone-settings-android-fixture-before.png) | [이후](phone-settings-android-fixture-after.png) | [diff](phone-settings-android-fixture-diff.png) |
| compact / settings | [이전](compact-settings-before.png) | [이후](compact-settings-after.png) | [diff](compact-settings-diff.png) |
| compact / settings-dark-large | [이전](compact-settings-dark-large-before.png) | [이후](compact-settings-dark-large-after.png) | [diff](compact-settings-dark-large-diff.png) |
| compact / settings-android-fixture | [이전](compact-settings-android-fixture-before.png) | [이후](compact-settings-android-fixture-after.png) | [diff](compact-settings-android-fixture-diff.png) |

## 로컬 비교 PNG SHA-256 (승인 아님)

- phone-settings: before `f2bea6de0b1d0b83ec314da197cee9fe653949caf3163877bf083103881a80dd`, after `2127e9ed3af85acfe907d793c402dfb9c7ecd6604471b221286cd258ad9e1b5e`
- phone-settings-dark-large: before `196b34672262e97e01ae43429b6dfe074e1d2d8f6971f770b0ae0b7c6101d0bd`, after `448a9a61a5a538046d242ade586e292273e92d1461350f3a447bb40eff9cd928`
- phone-settings-android-fixture: before `434b776578cd1d22e0f9699c6c0c4227fb6b2bf5c1ee8f73327ad9c255471574`, after `6365955b7cab32068d64526f79aacd4624eeb777eaeca4dc1b353a8c4dcd755e`
- compact-settings: before `824da2a665a8eeda9d84b3465be6ee8e03e7971c93b1af04da803cf9f6320676`, after `9398bd65f7bd45afa4a93a85ecffc4ed3f5609c105fbaaa21e1bf67446614f72`
- compact-settings-dark-large: before `fabdabb7f4834d8dc0fa2e4d495553df6c43e858d6eb9d425a134d2414cd1051`, after `adbcd9d0841313763c1d3cfd865c214e5d5d686d64756c3b0f65fb46165d99c2`
- compact-settings-android-fixture: before `864a4b343a6107ae65e3b79e80a13bfe0494ddb51241a3a316a9d35047132a2e`, after `90f3235d8e868aa2dfa910cd3f94d0ab9a20f8eefe5d0c9d8cfe68bc02dcf9ae`
