# KIYO 개발 브랜치 코드 리팩터링 검토

- 일자: 2026-12-23 (실질적인 코드 이상만 남기도록 재검토)
- 기준: `dev` [b7e08911799afa43dd4a676e5838a75d17743b8c](https://github.com/chansoo1280/KIYO/tree/b7e08911799afa43dd4a676e5838a75d17743b8c) (PR #172, 0.6.0)
- 범위: 동작에 영향이 있는 코드 계약 불일치, 실제 다른 구현 경로, 유의미한 중복 및 불필요하게 남은 경로만 남긴다. 파일 길이, 스타일, 일률적인 계층 추가나 분할, 성능 추측은 지적하지 않는다.
- 아래는 **정적 소스와 스펙을 대조한 결과**다. 코드상 불일치가 명백한 것과 실제 동작 실패를 추가로 확인해야 하는 것을 구분한다. 이 리뷰에서 제품 코드 수정이나 새로운 테스트 실행은 하지 않았다. 보안 관련 상세 재현은 비공개 합성 테스트에서 진행한다.

## 1. 검토 범위 및 기존 검증

원격 HEAD와 동일한 깨끗한 추적 파일 기준으로 Git 추적 파일 **883개** 전체를 분류했다. 추적되지 않은 개인 작업 파일은 읽거나 변경하지 않았다.

| 분류 | 파일 수 | 확인 방식 |
|---|---:|---|
| React 소스·스타일 / 인접 테스트·설정 | 183 / 118 | 전 파일 내용 스캔(선언·참조·상태/오류 패턴·테스트 이름). 저장·암호화·자동완성·설정 등 연결 경로 심층 확인 |
| Android main / 리소스 / 단위·계측 테스트 및 도구 | 47 / 31 / 54 | 전 파일 내용 스캔. AutofillService, 인증 Activity, DB·키/브리지, SAF 및 관련 테스트 심층 확인 |
| Android 테스트 앱 / 웹 E2E·fixture·도구 | 13 / 48 | 전 파일 내용 스캔. 인증·볼트·파일 및 자동완성 시나리오 대조 |
| 빌드·설정·CI·스크립트·사이트 | 50 | 전 파일 내용 스캔. CI 및 테스트 규칙 대조 |
| 문서 | 212 | 전 파일 내용 스캔. 현행 스펙/기능 계획·태스크 75, 결정 9, 나머지 문서 8, 과거 리뷰 46, 계획 60, 역사적 노트 14. 관련 현행 조항과 과거 완료·변경 결정을 심층 비교 |
| 제외 | 127 | 도구 템플릿/생성·외부 코드 및 라이선스 원문 53, 바이너리 59, 정적 SVG 15. 로직 리뷰 대상이 아닌 파일이며 무시하지 않고 목록에 포함 |

합계: **756개 텍스트 파일의 실제 내용 정적 스캔**, 127개 비대상. 전체 파일별 줄 단위 수동 보안감사, 모든 명세 조항의 실제 기기 실행을 뜻하지 않는다. 교차 참조 및 근거를 확인한 후보만 아래에 남겼다. 이미 반영된 2026-12-05 구조 리뷰 등은 다시 수행 대상으로 잡지 않았다.

**기존 기준선:** 정확한 대상 SHA의 [CI #307](https://github.com/chansoo1280/KIYO/actions/runs/51262577712) 실행 결과 및 job 로그 확인.

- `test`: typecheck/lint/build 성공, Vitest 112파일·1,019건 통과.
- `e2e-web`: Playwright Chromium 93건 통과.
- `android`: Android 단위 테스트 및 release build, release 로그 제거 검사 성공.
- 위 결과는 기존 원격 실행이며 검토자가 새로 실행한 결과가 아니다. 아래의 경계 조건이나 release 30분 인증 실측, 실제 문서 제공자를 모두 포괄하는 증거로 삼지 않는다.

## 2. 남긴 지적 (6개)

| ID | 우선 | 내용 | 판단 근거 |
|---|---|---|---|
| R-01 | 높음 | PIN 변경 실패 시 파일/세션/백업 키 확정 경계가 다름 | 실제 갱신 순서 및 복구 경로 부족 확인, 오류 재현 필요 |
| R-02 | 높음 | Android 저장소의 실행 경계 중첩, 인덱스 완료와 성공 결과의 차이 | 같은 단일 executor 중첩 사용 및 결과 반환 시점 확인 |
| R-03 | 높음 | 자동완성의 인증 전/후 탐지 규칙 및 자원 해제 차이 | 두 진입점의 실제 코드 차이 확인 |
| R-04 | 높음 | 실제 파일 작업이 안 돼도 성공으로 해석되는 분기 | nullable stream/취소/백업 오류 결과 처리 확인 |
| R-05 | 중간 | Native Autofill 응답에 스펙·TS 타입이 명시한 필드 누락 | AFR-1과 JSObject 반환 필드 직접 대조 |
| R-06 | 낮음 | 동일 책임에 구현/형식이 중복되며 사용 경로가 없는 잔재 | 참조 조사 및 상이한 규칙/중복 선언 확인 |

### R-01. PIN 변경의 확정 경계와 저장 실패 복구

- `src/persistence/vaultPersistence.ts:574-592`: 새 키로 세션을 먼저 갱신하고 백업 키를 회전한 뒤 `saveStoresToFile`을 호출한다.
- 같은 파일 91-105의 DB 쓰기 실패 처리는 실패 상태 기록 후 throw이며 세션/백업 키의 이전 상태 복구를 하지 않는다. `src/store/sessionStore.ts:82-91`에서 이 갱신은 즉시 적용된다.
- 따라서 새 상태 설정과 기존 파일 저장이 하나의 성공/실패 경계를 갖지 않는다. 쓰기 실패 시 각각의 일관성 및 이후 다시 저장/재잠금 과정이 정상인지 **실패 주입 통합 테스트로 확인해야 한다**. 실제 데이터 유실이 재현되었다는 의미는 아니다.
- 과거 [changePin 계획](../plans/2026-08-29-changePin-atomicity.md)은 기존 다중 테이블 트랜잭션을 전제로 강화하지 않기로 했지만, 현재는 파일 한 레코드에 세션·Native 키 작업이 따로 있다. 기존 행 원자성은 단일 파일 저장을 보호할 뿐 세션/백업까지 동일하게 확정한다는 근거는 아니다.
- [files-only-vault PR1](../plans/2026-09-02-files-only-vault-pr1.md)의 Q2에서 저장 큐 삭제 자체는 사용자 결정이다. 이 리뷰에서 큐를 일률적으로 복원하라고 하지 않는다. 다만 해당 문서의 mutation burst 자연 직렬화 가정은 현재 `persistencePort.ts:9-10`, `vaultPersistence.ts:79-105,619-627`의 각 호출 별 비동기 요청 순서와 별개이므로, PIN 변경/계정 저장 등 실제 경합이 문제가 되는지 테스트의 일부로 검증한다.
- 조치: 재현 테스트가 실패하는 경우에만 저장·세션 갱신·오류 복구의 순서를 명시적으로 보완. 기존 저장 포맷, 사용자 PIN 정책, Store↔FileStorage 분리, 자동 잠금 시간 정책 유지.
- 검증: `saveFailure.integration.test.ts`의 DB 쓰기 실패가 이전 파일을 보존하는 기존 검사와 `vaultSecurity.integration.test.ts:380-420`의 PIN/백업 키 변경 검사를 결합한 오류 주입, 기존/새 PIN의 정상 동작 및 저장상태 확인. 기존 "PIN 변경 시 생체키 미갱신"은 `security.md` §8와 `biometric-unlock.md` §6에 알려진 문제로 이미 명시돼 있어 새 지적으로 반복하지 않는다.

### R-02. 네이티브 자동완성 저장소의 실행 경계·완료 의미

- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/repository/AutofillRepository.kt:33,180-211,214-246`: 단일 스레드 executor에 작업을 넣고 기다리는 함수가 다른 동일 executor 작업을 호출한다. 이런 중첩은 실행 시 서로 기다리는 구조가 된다. `KiyoAutofillPlugin.kt:368-388`의 디버그 전용 호출 등 사용 범위를 구분했다. 현행 사용자 화면 멈춤을 재현한 것은 아니다.
- 같은 repository 301-352와 486-506: 본 DB 동기화와 인덱스 재구축의 완료 시점이 다르고 재구축 오류를 기록만 한다. `capacitor/AutofillSyncManager.kt:62-70`는 본 작업 결과로 성공 여부를 반환한다. 별도의 실행 최적화 자체는 문제 삼지 않되 실제 추천에 쓰이는 인덱스의 완료/실패를 보장하는 계약과 회귀 테스트가 필요하다.
- 조치: 복합 작업 안에서는 이미 확보한 실행 경계 내부의 private DB 연산을 호출하고 필요한 작업에만 공개 executor 경계를 둔다. 현행 데이터/인덱스 정합성을 검증해 완료 의미를 정확히 맞춘다. 기존 두 DB의 보안 경계(결정 0003)를 합치지 않는다.
- 검증: 실제 repository 테스트로 복합 작업 완료·종료 시간, 전체 교체와 clear 전후 정합성 및 재구축 실패 후 회복을 확인. `AutofillSyncManagerTest.kt`의 mock repository 성공만으로 대체하지 않는다.

### R-03. 자동완성의 인증 전/후 중복 구현 차이

- `android/.../autofill/service/KiyoAutofillService.kt:122-129`: password 후보를 먼저 얻고 `findUsernameCandidate(root, passwordCandidate)` 규칙을 쓴다. 이 규칙에는 같은 부모의 비밀번호 칸 앞 입력칸 선택이 들어 있다(`FieldDetector.kt:72-84`, `docs/specs/autofill.md` AFR-3).
- `android/.../autofill/auth/AutofillAuthActivity.kt:116-128`: 인증 이후에는 username 후보를 `findBestFieldCandidate(..., calculateUsernameScore)`로 독립 선택한다. 인증 전/후 같은 필드 구조에 같은 탐지 규칙을 사용하지 않는다는 사실을 직접 확인했다.
- 같은 Activity 98-182의 repository 생성 후 성공/실패/조기 반환은 서비스와 달리 close가 없다(서비스의 224-235 finally와 비교). repository는 executor와 DB helper를 소유한다.
- 조치: 기존 FieldDetector/FillResponseBuilder를 재사용하는 한 개의 공유 탐지/응답 내부 경계로 차이를 해소하고 자원 close를 적절한 수명에 맞춘다. 이전 플랫폼 우회 및 실제 브라우저/네이티브 폼 탐지 결과는 유지한다.
- 검증: 기존 `NaverLikeFormDetectionTest`, `FieldScorerTest`, `FillResponseBuilderAuthTest`, `UsernameFieldAutofillE2ETest`에 같은 구조의 인증 전/후 후보·결과·자원 종료 비교를 추가. 실제 값 채우기까지 확인하고, 탐지 방식 차이의 사용자 영향은 기기에서 재현한다.

### R-04. 파일 처리 및 백업 완료 응답 불일치

- `android/.../capacitor/KiyoFilePlugin.kt:193-203,229-240,436-446`: `openOutputStream` / `openInputStream`이 null인 경우에도 안전 호출 이후 성공 응답을 만든다. 반면 같은 파일 362-365의 `writeDocument`는 쓰기 스트림이 없으면 예외로 처리한다. 정상적으로 완료되지 않은 I/O가 성공으로 반환되는 구조다.
- `src/pages/Settings/components/DataSection.tsx:95-103,245-249`: 명시적인 덮어쓰기 확인을 취소하면 `handleBackup`이 정상 반환하고, 호출자는 "백업 파일을 저장했습니다"로 표시한다. 취소와 성공 구분이 없어 발생한다.
- 같은 파일 177-195의 "첫 백업이 완료되었습니다" 표시도 `saveStoresToFile` 반환만 확인한다. `vaultPersistence.ts:107-165`는 내부 볼트 저장 이후 외부 백업 실패를 독립 실패로 처리하고 예외를 삼키므로, 이 호출만으로 외부 백업 성공이 입증되지 않는다. 이는 내부 저장과 백업 실패를 독립 처리하는 스펙을 없애야 한다는 뜻이 아니다.
- 조치: I/O의 성공·취소·실패를 명시적으로 반환하고 완료 안내가 해당 결과를 확인하도록 한다. I/O 작은 공통 함수와 백업 성공 결과/내부 저장 완료 결과를 분리하는 정도의 리팩터링이면 충분하다.
- 검증: null stream provider, 명시적 취소, 외부 공간 부족/권한 실패, 내부 DB 저장 성공 및 외부 자동백업 미완료를 구별해 단언. 기존 `BackupWriteErrorsTest.kt`, `autoBackup.integration.test.ts`, `externalFile.test.ts`, 파일 복원 E2E 유지.

### R-05. Native 자동완성 반환 계약과 타입 불일치

- `docs/specs/autofill.md:55` (AFR-1)에는 `enabled`, `hasService`, `isOurService`, `isEnabled`, `hasEnabledServices`, `servicePackageName`, `serviceClassName` 필드를 반환해야 한다고 명시한다.
- `src/plugins/kiyoautofill.ts:3-20`도 `isEnabled`, `hasEnabledServices` 등을 요구하고 웹 fallback(16-26,45-53)은 그 형태를 반환한다.
- 실제 Native `android/.../capacitor/KiyoAutofillPlugin.kt:127-147,150-171,232-249`의 공용 `buildAutofillStatus` JSObject에는 `isEnabled`, `hasEnabledServices`가 없다. 또한 `SyncAccountsResult`는 기본 count들을 필수 필드로 선언하지만 인증 필요 응답의 일부 분기에는 없다(510-545,600-641). 현재 화면의 주요 소비자가 `enabled`, `isOurService`를 쓰므로 화면 실패는 단정하지 않는다.
- 조치: Native 실제 반환/TS 타입/웹 fallback을 하나의 명시된 결과 계약으로 맞춘다. 타입 캐스팅이나 임의 기본값으로 덮지 않는다.
- 검증: 직접 브리지 호출에서 정상, 인증 필요, 취소, 실패를 각각 반환해 필수 필드와 소비자의 분기 결과 확인. 기존 mock과 실제 객체의 형태가 맞는지 검사한다.

### R-06. 서로 다른 구현 규칙을 가진 잔재 및 동일 타입 중복

- `src/store/accountStore.ts:156-202`의 `getAutofillAccounts`: 전체 추적 코드에서 제품 호출 없이 테스트/mock에서만 참조. 이메일을 우선하는 구식 username 추출 로직은 AFR-7의 첫 번째 유효 text/email 정책 및 현재 `AccountMapper.kt:62-96`와 다르다. 이 메서드에 새 기능을 연결하면 현재 정책과 다른 동작을 만들 수 있다.
- `android/.../capacitor/AutofillPlatformBridge.kt:6-79`는 다른 상태/설정 구현과 빈 전송 함수가 있으며, 실제 제품 연결 참조를 찾지 못했다. TS `kiyoautofill.ts:85-89`에도 사용되지 않는 별도 동명 인터페이스가 있다.
- `src/models/vault.ts:19-25`와 `src/crypto/encryption.ts:10-16`에 같은 v1 암호화 파일 타입을 각각 정의한다. 전자의 참조는 `RootRedirect.test.tsx:7`에서 확인된다. 데이터 모델이 달라질 때 서로 다른 타입이 유지될 수 있다는 불필요한 구조다.
- 조치: 브리지 문자열/리플렉션/계측용 호출까지 다시 검색하고, 현재 실제 경로의 테스트가 동작을 유지한다는 조건에서 미사용 경로를 삭제하거나 동일 선언을 참조하도록 좁게 정리한다. 디버그 전용 가드는 제거하지 않는다.
- 추가 참조 정리 후보인 키 export helper처럼 변경 가치가 낮고 실제 오동작 근거가 없는 잔재는 이번 지적에서 제외한다.

## 3. 별도 문서 불일치 (제품 코드 오류 건수 제외)

`docs/specs/autofill.md:29,128,210,240`는 debug 인증 캐시 30초로 쓰지만 `android/.../security/KeystoreManager.kt:139-143`의 debug 기본값은 300초이며 계측 테스트에서는 override를 둘 수 있다. release 30분은 일치한다. 기존 12/11 리뷰에서도 30초로 통과 판정한 부분이 있어 릴리스 테스트 자료 해석 전에 현행 의도를 확인해 문서 오기를 고친다. 제품 timeout을 임의로 변경하는 것은 현 범위가 아니다.

## 4. 제외한 일반 제안 및 작업 순서

- 고칠 증거 없이 `vaultPersistence`/설정 hook을 기계적으로 분할하거나 전역 상태를 옮기는 제안, 전체 암호화 공통 pipeline, 새 DI/큐 도입, UI 취향 기반 정리는 제외했다. 인증 요청의 Ref/상태 형태 또한 그것만으로 문제로 판정하지 않는다.
- 기본 폴더 구조, Coordinator import 금지 규칙, 볼트 단위 암호화, DB·인덱스 보안 분리 및 기존 형식·호환성은 유지한다.
- 먼저 **R-01~04**를 각각 작은 별도 범위로 재현 및 수정, 이후 R-05~06 계약/잔재를 정리한다. 기능/보안 정책 변경이 필요하면 사용자 확인 및 해당 스펙 변경을 별도로 처리한다. 테스트는 기존 1,019/93건의 기준선을 유지하고 관련 Android 단위·실제 R8/기기 E2E를 더한다.
- 각 변경 후 작성자와 별도 검수자가 헌법 및 해당 기능의 현행 스펙을 독립 대조한다. 기존 통과만으로의 완료 주장이나 테스트 삭제/skip/단언 완화는 금지한다.
