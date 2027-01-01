# 2027-01-01 iOS PIN 오류 화면의 정확한 변경 승인

## 승인 범위

- 사용자가 2027-01-01 PIN 오류 시 입력칸 초기화의 유지에 명시적으로 동의했다. 기존 오입력 안내, 비밀번호 실패 제한, 인증 검증은 유지한다.
- 검사와 승인 기준: KIYO PR #221의 [GitHub Actions run 53063984603 비교 artifact](https://github.com/chansoo1280/KIYO/actions/runs/53063984603/artifacts/18370808888), base `33a3995303a4b39541a893d38762984fe10d6ba0`, 당시 병합 후보 `f83c1ea374b7e9095414b694244bcd416d78f000`. 기존 comparator는 각 266픽셀 차이를 검출했다. 사용자에게 확인된 오입력 •••• 값이 비워지고 4~20자 PIN placeholder로 변경되는 화면만 이 승인에 속한다. 실제 오류 안내 및 나머지 화면은 동일하다.
- 다음 SHA256의 이미지 두 쌍만 승인된다. SHA256은 artifact의 expected와 Playwright comparator actual 전체 PNG 파일 바이트 기준이다. 후보 독립 캡처와 comparator actual의 해시도 두 크기 모두 동일했다.

| 상태 | Before SHA256 | After SHA256 |
| --- | --- | --- |
| phone/all-pages.spec.ts/auth-wrong-pin.png | 0ba91c73fd963a8c8eda8ffbb2d42c48865c35f51bd68ee808a4c302051d6109 | 2a6f68e1595fe7448bd6c3dcd1c10c459fe0ef1bb8a5b0adb6170fa4995b3a9e |
| compact/all-pages.spec.ts/auth-wrong-pin.png | 1eca5aa5152448d3ea2979af0fdf58b9e9967e84590371ce33be652dccd390cd | 37aa433637675ea7c22bbb003726032b243fee3b5a63b0ba8c6824583c90c3bd |

라이선스 2개는 승인되지 않았다. iOS 네이티브 의존성 분류와 라이선스 준수는 별도 iOS 작업에서 해결한다. 다른 화면의 해시 또는 새 기준 커밋에는 이 승인이 적용되지 않는다.

## 무결성 검사와 표시

- 모든 상태의 Playwright threshold 0.01(YIQ), 변경 픽셀 허용 수 0, 마스크 없음 기준은 유지한다. 승인된 두 상태에 대해서도 strict matcher를 실행한다. 발생한 비교 실패의 현재 expected/actual/diff, 실제 기준 expected, 후보 캡처 각각을 확인하며, 동일 커밋·상태명의 승인된 정확한 before/after hash와 비교한다. 계정이나 PIN 값을 외부에 보내지 않으며 합성 볼트만 사용한다.
- 원래 comparator에서 생성한 actual PNG를 별도 후보 캡처로 보존한다. 승인 감사 JSON은 중복 생성할 수 없으며 runner에서 다시 실제 파일을 검증한다. 승인이 필요하지만 사용되지 않았거나 비교가 예상과 달리 일치한 경우, 증거 파일 누락/경로 이탈/해시 불일치도 모두 실패한다.
- 갤러리에서 승인 항목을 별도 분류하고 Before/After/Diff 및 승인 해시와 근거 artifact를 표시한다. PR summary 및 댓글은 미승인 changed와 approved를 분리한다. 이 승인만 적용된 성공 상태는 equal-with-approved-changes이며, 미승인 변화가 있거나 다른 기능 검사에서 실패하면 여전히 CI 실패다. 원본 baseline 파일은 재작성하지 않는다.
- CI가 새로 캡처한 이미지가 바이트 단위로 달라지면 승인하지 않는다. Linux/Chromium/폰트 환경이 달라져 아주 작은 비결정적 픽셀 변화가 생겨도 자동으로 허용되지 않는다. 새 증거를 확인하고 별도 승인하지 않은 한 hash를 변경하지 않는다.

## 검증

- Node tests 16/16 PASS: 상태/기준 범위, 정확한 쌍, 반대 방향·1바이트 차이·미승인 경로·잘못된 폴더·누락·가짜 감사 기록·가짜 manifest 및 추가 승인 기록·승인 실패의 성공 표시 차단, 갤러리 및 PR 댓글 분리 표시.
- 원래 원격 CI artifact의 복제본에서 실제 승인 2쌍을 SHA256 재검증하고, 라이선스 2개가 계속 미승인 상태로 남는 것을 확인했다. 승인 compact actual PNG 파일에 1바이트를 추가했을 때 승인 1·미승인 3으로 변하고 승인 검사가 실패했다. 이미지 원본은 보존했다.
- 실제 Chromium probe: 기존 strict matcher의 hard assertion이 의도적으로 변형한 화면에서 실패하고 해당 test outputDir에 expected/actual/diff를 생성했으며, 원래 이미지 해시를 확인한 후 다음 assertion을 수행할 수 있는지 검증했다(1/1 PASS).
- Windows local 재검증은 승인 당시 Linux CI의 exact PNG 재현을 보장하지 않는다. 새 iOS PR GitHub Actions에서 두 승인된 쌍의 현재 캡처가 실제 일치하는지 확인해야 한다. 이 문서와 코드는 그 전까지 원격 통합 성공을 주장하지 않는다.
- 실제 원격 artifact 복제 갤러리를 Chromium으로 열어 4개 변경 화면/12개 전후·diff 이미지, 정확 승인 해시 2개가 표시되는 것을 확인했다.
- 일반 기준 `53757616`(승인 적용 없음)의 동일 제품 코드 A/A 전체 runner는 기준 16/16, 후보 15/16, 158/158장(누락/추가 0), 승인 0으로 종료했다. Windows 기존 새 파일 PIN 입력칸 외곽 x366/y310의 1픽셀 비교 실패(raw 15개, 채널 최대 9)는 이전 성능 검사에서 확인한 동일 위치 렌더링 차이다. 이 별도 화면은 승인하지 않았고 게이트가 정상 실패했다. 증거: e2e-results/visual/53757616-53757616-875f3693/. 원격 Linux에서 승인된 엄격 PNG 쌍의 실제 재현을 확인해야 한다.
