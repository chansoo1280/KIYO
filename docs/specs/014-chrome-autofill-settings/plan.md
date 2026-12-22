# Implementation Plan: 크롬 자동완성 설정 열기와 상태 안내

**Branch**: `claude/project-thread-4oohvk` (014·015·016·003 US4를 한 PR로 `dev`에 올린다) | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

## Summary

네이티브가 크롬의 상태를 읽어 다섯 값 중 하나로 돌려주고, 자동완성 설정 화면이 그 값에 맞는 문구와 버튼을 보인다.

- 상태: `notInstalled` / `unsupported` / `on` / `off` / `unknown`
- 읽는 곳: `content://com.android.chrome.AutofillThirdPartyModeContentProvider/autofill_third_party_mode`의 `autofill_third_party_state`(0 꺼짐, 1 켜짐). 결과가 `null`이면 `unsupported`, 예외나 빈 결과는 `unknown`
- 여는 법: `ACTION_APPLICATION_PREFERENCES` + 카테고리 `DEFAULT`·`APP_BROWSER`·`PREFERENCE`, 패키지 `com.android.chrome`
- 매니페스트: `<queries>`에 크롬 패키지만 넣는다. 권한은 추가하지 않는다

근거: [자동완성 서비스 만들기](https://developer.android.com/identity/autofill/autofill-services), Chromium 매니페스트.

## Constitution Check

| 항목 | 결과 |
| --- | --- |
| §3 주석 | 코드 주석 없음 |
| §4 레이어 | 네이티브 접근은 플러그인에만, 화면은 `pages/Settings`에 |
| §5 보안 | 권한·네트워크 추가 없음, 읽은 값 저장 안 함 |
| §6 테스트 | 단위 테스트를 함께 쓰고 기존 기준을 낮추지 않음. Kotlin 테스트는 CI `android` 잡에서 확인 |
| §10 문서 | 같은 PR에서 관련 스펙을 고침 |

위반 없음.

## 바꿀 곳

```
android/app/src/main/AndroidManifest.xml                      <queries>
android/.../capacitor/ChromeAutofillSettings.kt (새)           상태 읽기, 인텐트
android/.../capacitor/KiyoAutofillPlugin.kt                    getChromeAutofillStatus, openChromeAutofillSettings
src/plugins/kiyoautofill.ts, kiyoautofill.web.ts               타입과 웹 대체
src/hooks/useAppResume.ts (새)                                 앱으로 돌아올 때 알림
src/pages/Settings/components/ChromeAutofillRow.tsx (새)       항목
src/pages/Settings/components/AutofillSection.tsx              항목 배치, 돌아올 때 상태 다시 읽기
```

## 검증

- `ChromeAutofillSettingsTest`(상태 다섯 값, 인텐트), `ChromeAutofillRow.test.tsx`(문구, 버튼, 실패 안내), `AutofillSection.test.tsx`(숨는 경우, 돌아올 때 갱신)
- 실제 기기의 크롬 확인(SC-004)은 릴리스 전에 사용자가 한다.
