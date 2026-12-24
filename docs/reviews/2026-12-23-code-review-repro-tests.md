# KIYO 코드 리뷰 재현 테스트

- 기준: dev `72866425ac4d3007d9b991a7f973dc3b34505b1a`, [코드 리뷰](2026-12-23-code-refactoring-review.md)
- 목적: 보고된 이상 현상을 정상 기대 행동의 assertion으로 확인한다. 현재 코드가 실패할 것을 기대해 pass하는 테스트가 아니다. 구현 수정 없이 테스트만 추가한 **의도적으로 RED인 작업 브랜치**이며 dev에 병합하지 않는다.
- 합성 볼트, fake-indexeddb, Web Crypto, 외부 파일 제공자 mock, Robolectric/MockK를 이용했다. 기존 사용자 볼트·기기·릴리스·제품 코드 변경 없음. 실제 Android 에뮬레이터/SQLCipher 장치 테스트는 아님.

## 공개 가능한 재현

| 리뷰 | 정상 기대 | 실제 관찰 | 판정 |
|---|---|---|---|
| R-04 | 내보내기 덮어쓰기 취소 후 완료 안내 없음 | Native 파일 저장 API 호출 0건인데 완료 안내가 표시됨 | assertion FAIL |
| R-04 | 외부 백업 공간 부족 시 첫 백업 완료 안내 없음 | 외부 `NO_SPACE`, 내부 저장 성공인데 첫 백업 완료 안내가 표시됨 | assertion FAIL |
| R-04 | 문서 provider가 null stream을 반환하면 저장/열기가 실패 | Native 직접 저장/열기/URI 읽기 모두 success 반환 | assertion FAIL 3 |
| R-05 | AFR-1/TS 타입에 선언한 상태 정보 필드 반환 | Native 응답에서 필수 필드 누락 | assertion FAIL 2 |
| R-05 | 인증 필요 결과가 현재 TS 필수 sync 필드를 포함 | 인증 필요 반환에서 count 필드 없음 | assertion FAIL |
| R-06 | 남아 있는 legacy 자동완성 조회도 AFR-7 첫 유효 username 선택 | 첫 text 대신 뒤의 email 반환 | assertion FAIL |

정상 대조군 4개: 수동 백업 완료 표시, 실제 외부 쓰기 성공 후 첫 자동백업 완료 표시, Native 출력 스트림 실제 바이트 쓰기 성공, Native 읽기 실제 내용 반환. 모두 PASS.

R-06 legacy 조회 메서드의 사용처 부재와 중복 타입/빈 브리지 구조는 정적 사실이다. 삭제하는 경우 해당 legacy 테스트는 실제 제품 경로의 계약 테스트에 통합할 수 있으며, 새로운 코드 구조나 특정 타입 이름을 강제하는 테스트는 추가하지 않았다. debug 인증 TTL의 문서 오기는 코드 런타임 오류 테스트 범위가 아니다.

보안·키/계정 데이터 정합성 관련 세부 재현은 저장소가 공개되어 있으므로 별도 로컬 테스트 커밋에 보관하며 이 공개 브랜치에 싣지 않는다.

## 실행

기존 인접 테스트(신규 테스트 추가 전):
```sh
npx vitest run src/persistence/saveFailure.integration.test.ts src/persistence/vaultSecurity.integration.test.ts src/persistence/autoBackup.integration.test.ts src/store/accountStore.test.ts src/components/dialogs/FileDialogs.test.tsx src/pages/Settings/detailPages.test.tsx src/pages/Settings/components/FileSection.test.tsx
```
7파일, **89/89 PASS**.

```powershell
# android/에서 실행, 의존성 설치 및 cap sync 완료 후
.\gradlew.bat :app:testDebugUnitTest --offline --tests '*NaverLikeFormDetectionTest' --tests '*KiyoAutofillPluginTest' --tests '*AutofillSyncManagerTest' --tests '*BackupWriteErrorsTest' --tests '*AccountMapperTest'
```
5 클래스, **45/45 PASS**. `npm run build`와 `npx cap sync android` 성공. 신규 TS 파일 대상 typecheck/ESLint 성공.

공개 신규 테스트:
```sh
npx vitest run src/pages/Settings/components/DataSection.integration.test.ts src/store/accountStoreLegacyContract.test.ts
```
```powershell
# android/
.\gradlew.bat :app:testDebugUnitTest --offline --tests '*KiyoFileIoContractTest' --tests '*KiyoAutofillStatusContractTest'
```

공개 케이스 **9 assertion FAIL / 4 PASS**, 모두 재현·대조군 결과. Gradle/Vitest의 비정상 종료는 위의 예상한 assertion 실패가 원인이며 컴파일/설치 실패가 아니다. 기능 수정 후 정상 기대 assertion이 통과해야 한다. 내부 저장 성공과 외부 백업 실패를 분리하는 기존 요구사항과 키·파일 포맷은 그대로 유지하고, 결과 타입 개선/legacy 메서드 제거와 같은 구조 정리에 따른 인터페이스 변화는 검증 목적을 유지하도록 테스트를 조정한다.

추가 전체 검사: 로컬 pre-commit에서 \x60npm run check\x60 실행 결과 typecheck 통과, Vitest 115파일 / 1,025건 중 1,021 통과(기존 1,019건 + 신규 정상 대조 2건), 의도한 신규 assertion 4건만 실패. 재현을 보존하는 테스트 브랜치에 한해서만 해당 로컬 커밋의 pre-commit 훅을 생략하며, 원격 보호/CI/병합 규칙을 바꾸지 않는다.
