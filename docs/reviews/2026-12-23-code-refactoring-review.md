# KIYO 개발 브랜치 코드 리팩터링 검토

- 일자: 2026-12-23 (실질적인 코드 이상만 남기도록 재검토)
- 기준: `dev` [b7e08911799afa43dd4a676e5838a75d17743b8c](https://github.com/chansoo1280/KIYO/tree/b7e08911799afa43dd4a676e5838a75d17743b8c) (PR #172, 0.6.0)
- 범위: 동작에 영향이 있는 코드 계약 불일치, 실제 다른 구현 경로, 유의미한 중복 및 불필요하게 남은 경로만 남긴다. 파일 길이, 스타일, 일률적인 계층 추가나 분할, 성능 추측은 지적하지 않는다.
- 검토 1차는 **정적 소스와 스펙 대조**, 후속 단계는 별도 브랜치의 실패 재현 테스트다. 각 항목에 실제 실행 결과와 보강 검증 범위를 구분했다. 제품 코드는 수정하지 않았으며 테스트 브랜치는 dev에 병합하지 않았다. 보안 관련 상세 재현 코드는 공개 저장소에 올리지 않았다.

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

**후속 실패 재현(2026-12-23):** dev `72866425ac4d3007d9b991a7f973dc3b34505b1a` (최초 제품 기준 이후 리뷰 문서/자료만 추가, 제품 코드 동일)에서 별도 워크트리로 진행했다.

- 새 테스트 **18건: 정상 기대 assertion FAIL 14건 / 정상 대조군 PASS 4건**. 기존 웹/TS 1,019건 전부 통과, 인접 Android JVM 45/45 통과. 인접 웹 89/89도 별도 실행했으며 1,019건에 포함된다.
- 전체 로컬 앱 검사(typecheck 통과, Vitest 115파일·1,025건 중 1,021 PASS와 의도한 신규 assertion 4 FAIL), 신규 TS 대상 ESLint 통과. Android JVM 57건(47 PASS, 10 신규 assertion FAIL) 실행. 설치·컴파일 오류나 단순 테스트 환경 실패를 재현으로 집계하지 않았다.
- 모든 신규 테스트는 합성 데이터와 모의 I/O를 사용했다. 실제 사용자 볼트 및 기기 변경 없음. 실기기/E2E를 새로 실행한 결과는 아니다.
- 공개 가능한 13건(9 FAIL/4 PASS)은 [Draft PR #173](https://github.com/chansoo1280/KIYO/pull/173), 고정 커밋 `c4ce7d088f2b5381d804d87d828efc4a60b9a621`의 [재현 테스트 보고서·실행 명령](https://github.com/chansoo1280/KIYO/blob/c4ce7d088f2b5381d804d87d828efc4a60b9a621/docs/reviews/2026-12-23-code-review-repro-tests.md)에 보관했다. 보안·데이터 정합성 관련 R-01~03의 나머지 5건은 사용자 로컬에서만 보관한다. 실패가 개선 후 통과해야 하는 테스트이며, 현재 상태의 PR은 병합 대상이 아니다.

## 2. 남긴 지적 (6개)

| ID | 우선 | 내용 | 판단 근거 |
|---|---|---|---|
| R-01 | 높음 | PIN 변경 실패 시 파일/세션/백업 키 확정 경계가 다름 | 쓰기 실패 통합 테스트 1 FAIL (파일/세션) |
| R-02 | 높음 | Android 저장소의 실행 경계 중첩, 인덱스 완료와 성공 결과의 차이 | 실제 저장소 JVM 테스트 2 FAIL |
| R-03 | 높음 | 자동완성의 인증 전/후 탐지 규칙 및 자원 해제 차이 | 실제 응답·자원 해제 JVM 테스트 2 FAIL |
| R-04 | 높음 | 실제 파일 작업이 안 돼도 성공으로 해석되는 분기 | 설정 UI·Native I/O 테스트 5 FAIL, 대조 4 PASS |
| R-05 | 중간 | Native Autofill 응답에 스펙·TS 타입이 명시한 필드 누락 | Native 반환 계약 테스트 3 FAIL |
| R-06 | 낮음 | 동일 책임에 구현/형식이 중복되며 사용 경로가 없는 잔재 | legacy 계약 1 FAIL; 잔여 구조는 정적 확인 |

### R-01. PIN 변경의 확정 경계와 저장 실패 복구

- `src/persistence/vaultPersistence.ts:574-592`: 새 키로 세션을 먼저 갱신하고 백업 키를 회전한 뒤 `saveStoresToFile`을 호출한다.
- 같은 파일 91-105의 DB 쓰기 실패 처리는 실패 상태 기록 후 throw이며 세션/백업 키의 이전 상태 복구를 하지 않는다. `src/store/sessionStore.ts:82-91`에서 이 갱신은 즉시 적용된다.
- 따라서 새 상태 설정과 기존 파일 저장이 하나의 성공/실패 경계를 갖지 않는다. 쓰기 실패 시 각각의 일관성 및 이후 다시 저장/재잠금 과정이 정상인지 **실패 주입 통합 테스트로 확인해야 한다**. 실제 데이터 유실이 재현되었다는 의미는 아니다.
- 과거 [changePin 계획](../plans/2026-08-29-changePin-atomicity.md)은 기존 다중 테이블 트랜잭션을 전제로 강화하지 않기로 했지만, 현재는 파일 한 레코드에 세션·Native 키 작업이 따로 있다. 기존 행 원자성은 단일 파일 저장을 보호할 뿐 세션/백업까지 동일하게 확정한다는 근거는 아니다.
- [files-only-vault PR1](../plans/2026-09-02-files-only-vault-pr1.md)의 Q2에서 저장 큐 삭제 자체는 사용자 결정이다. 이 리뷰에서 큐를 일률적으로 복원하라고 하지 않는다. 다만 해당 문서의 mutation burst 자연 직렬화 가정은 현재 `persistencePort.ts:9-10`, `vaultPersistence.ts:79-105,619-627`의 각 호출 별 비동기 요청 순서와 별개이므로, PIN 변경/계정 저장 등 실제 경합이 문제가 되는지 테스트의 일부로 검증한다.
- 조치: 재현 테스트가 실패하는 경우에만 저장·세션 갱신·오류 복구의 순서를 명시적으로 보완. 기존 저장 포맷, 사용자 PIN 정책, Store↔FileStorage 분리, 자동 잠금 시간 정책 유지.
- 검증 방향(아래 실행 결과 및 후속 범위): `saveFailure.integration.test.ts`의 DB 쓰기 실패가 이전 파일을 보존하는 기존 검사와 `vaultSecurity.integration.test.ts:380-420`의 PIN/백업 키 변경 검사를 결합한 오류 주입, 기존/새 PIN의 정상 동작 및 저장상태 확인. 기존 "PIN 변경 시 생체키 미갱신"은 `security.md` §8와 `biometric-unlock.md` §6에 알려진 문제로 이미 명시돼 있어 새 지적으로 반복하지 않는다.

**[실패 재현 테스트]** — Vitest 통합, 합성 볼트/실제 Web Crypto와 fake-indexeddb.

- 방법: 실제 `changePin` 저장 경로에서 저장소 쓰기 실패를 모의 주입하고, 실패 후 저장 상태와 세션이 일관된지 확인했다. 이전 저장 레코드가 보존되는 기존 조건도 확인했다.
- 기대 → 실제: 쓰기 실패 시 이전의 정상 상태를 유지해야 함 → 이전 저장 레코드는 그대로였으나 세션과 일치하지 않는 상태가 관찰되었다. **정상 기대 assertion 1건 FAIL**.
- 이 결과로 파일/세션의 실패 확정 경계 불일치는 재현됐다. 외부 백업 키 경계·동시 저장·실제 데이터 유실은 별도 검증 대상이다. 세부 테스트와 실행 원문은 보안상 별도 로컬 재현 기록으로만 보관한다.

### R-02. 네이티브 자동완성 저장소의 실행 경계·완료 의미

- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/repository/AutofillRepository.kt:33,180-211,214-246`: 단일 스레드 executor에 작업을 넣고 기다리는 함수가 다른 동일 executor 작업을 호출한다. 이런 중첩은 실행 시 서로 기다리는 구조가 된다. `KiyoAutofillPlugin.kt:368-388`의 디버그 전용 호출 등 사용 범위를 구분했다. 현행 사용자 화면 멈춤을 재현한 것은 아니다.
- 같은 repository 301-352와 486-506: 본 DB 동기화와 인덱스 재구축의 완료 시점이 다르고 재구축 오류를 기록만 한다. `capacitor/AutofillSyncManager.kt:62-70`는 본 작업 결과로 성공 여부를 반환한다. 별도의 실행 최적화 자체는 문제 삼지 않되 실제 추천에 쓰이는 인덱스의 완료/실패를 보장하는 계약과 회귀 테스트가 필요하다.
- 조치: 복합 작업 안에서는 이미 확보한 실행 경계 내부의 private DB 연산을 호출하고 필요한 작업에만 공개 executor 경계를 둔다. 현행 데이터/인덱스 정합성을 검증해 완료 의미를 정확히 맞춘다. 기존 두 DB의 보안 경계(결정 0003)를 합치지 않는다.
- 검증 방향(아래 실행 결과 및 후속 범위): 실제 repository 테스트로 복합 작업 완료·종료 시간, 전체 교체와 clear 전후 정합성 및 재구축 실패 후 회복을 확인. `AutofillSyncManagerTest.kt`의 mock repository 성공만으로 대체하지 않는다.

**[실패 재현 테스트]** — Android Gradle JVM 단위·통합(Robolectric/MockK), 합성 저장소 및 모의 DB I/O.

- 복합 작업: 실제 저장소의 단일 작업 정상 수행을 선행 확인하고 복합 작업의 제한 시간 내 완료를 단언했다. 기대 → 실제: 정상 반환 → 제한 시간 동안 결과 없음. 테스트 자체의 강제 종료/빌드 실패가 아니라 완료 결과 assertion이 **FAIL**.
- 동기화: 실제 repository 경로에서 인덱스 쓰기 실패를 모의 주입하고 작업 결과에 반영되는지 확인했다. 기대 → 실제: 완료 결과에 실패가 반영됨 → 오류가 있었지만 성공 결과가 반환됨. **assertion FAIL**.
- 합계 **2건 FAIL**. 현재 일반 사용자 화면 멈춤으로 확대 해석하지 않는다. 실제 SQLCipher 장치 I/O나 브라우저 추천은 수행하지 않았다. 상세한 재현 코드/실행 절차는 별도 로컬 기록으로만 보관한다.

### R-03. 자동완성의 인증 전/후 중복 구현 차이

- `android/.../autofill/service/KiyoAutofillService.kt:122-129`: password 후보를 먼저 얻고 `findUsernameCandidate(root, passwordCandidate)` 규칙을 쓴다. 이 규칙에는 같은 부모의 비밀번호 칸 앞 입력칸 선택이 들어 있다(`FieldDetector.kt:72-84`, `docs/specs/autofill.md` AFR-3).
- `android/.../autofill/auth/AutofillAuthActivity.kt:116-128`: 인증 이후에는 username 후보를 `findBestFieldCandidate(..., calculateUsernameScore)`로 독립 선택한다. 인증 전/후 같은 필드 구조에 같은 탐지 규칙을 사용하지 않는다는 사실을 직접 확인했다.
- 같은 Activity 98-182의 repository 생성 후 성공/실패/조기 반환은 서비스와 달리 close가 없다(서비스의 224-235 finally와 비교). repository는 executor와 DB helper를 소유한다.
- 조치: 기존 FieldDetector/FillResponseBuilder를 재사용하는 한 개의 공유 탐지/응답 내부 경계로 차이를 해소하고 자원 close를 적절한 수명에 맞춘다. 이전 플랫폼 우회 및 실제 브라우저/네이티브 폼 탐지 결과는 유지한다.
- 검증 방향(아래 실행 결과 및 후속 범위): 기존 `NaverLikeFormDetectionTest`, `FieldScorerTest`, `FillResponseBuilderAuthTest`, `UsernameFieldAutofillE2ETest`에 같은 구조의 인증 전/후 후보·결과·자원 종료 비교를 추가. 실제 값 채우기까지 확인하고, 탐지 방식 차이의 사용자 영향은 기기에서 재현한다.

**[실패 재현 테스트]** — Android Gradle JVM(Robolectric/MockK), 합성 로그인 폼과 실제 후보 탐지·인증 Activity의 응답 객체.

- 인증 전/후 같은 폼: 정상 탐지에서 두 입력 필드를 찾는 것을 확인한 뒤, 인증 후 실제 Activity가 만드는 자동완성 응답을 검사했다. 기대 → 실제: 두 필드 모두 일관되게 연결됨 → 한 필드가 누락됨. **assertion FAIL**.
- 자원 수명: repository가 생성된 실제 Activity 경로에 대해 종료 시 자원 해제를 검증했다. 기대 → 실제: 해당 자원 close 보장 → 확인 대상 경로에서 close 호출 없음. **assertion FAIL**.
- 합계 **2건 FAIL**. 실제 기기 생체인증/Chrome 값 채우기는 이번 테스트 범위가 아니다. 상세 폼 구조와 테스트 코드는 별도 로컬 기록으로만 보관한다.

### R-04. 파일 처리 및 백업 완료 응답 불일치

- `android/.../capacitor/KiyoFilePlugin.kt:193-203,229-240,436-446`: `openOutputStream` / `openInputStream`이 null인 경우에도 안전 호출 이후 성공 응답을 만든다. 반면 같은 파일 362-365의 `writeDocument`는 쓰기 스트림이 없으면 예외로 처리한다. 정상적으로 완료되지 않은 I/O가 성공으로 반환되는 구조다.
- `src/pages/Settings/components/DataSection.tsx:95-103,245-249`: 명시적인 덮어쓰기 확인을 취소하면 `handleBackup`이 정상 반환하고, 호출자는 "백업 파일을 저장했습니다"로 표시한다. 취소와 성공 구분이 없어 발생한다.
- 같은 파일 177-195의 "첫 백업이 완료되었습니다" 표시도 `saveStoresToFile` 반환만 확인한다. `vaultPersistence.ts:107-165`는 내부 볼트 저장 이후 외부 백업 실패를 독립 실패로 처리하고 예외를 삼키므로, 이 호출만으로 외부 백업 성공이 입증되지 않는다. 이는 내부 저장과 백업 실패를 독립 처리하는 스펙을 없애야 한다는 뜻이 아니다.
- 조치: I/O의 성공·취소·실패를 명시적으로 반환하고 완료 안내가 해당 결과를 확인하도록 한다. I/O 작은 공통 함수와 백업 성공 결과/내부 저장 완료 결과를 분리하는 정도의 리팩터링이면 충분하다.
- 검증 방향(아래 실행 결과 및 후속 범위): null stream provider, 명시적 취소, 외부 공간 부족/권한 실패, 내부 DB 저장 성공 및 외부 자동백업 미완료를 구별해 단언. 기존 `BackupWriteErrorsTest.kt`, `autoBackup.integration.test.ts`, `externalFile.test.ts`, 파일 복원 E2E 유지.

**[실패 재현 테스트]** — Vitest UI 통합 + Android Gradle JVM(Robolectric/MockK).

| 테스트 경로 | 방법 및 기대 → 실제 | 결과 |
|---|---|---|
| [DataSection.integration.test.ts](https://github.com/chansoo1280/KIYO/blob/c4ce7d088f2b5381d804d87d828efc4a60b9a621/src/pages/Settings/components/DataSection.integration.test.ts) | 실제 설정 UI에서 파일 덮어쓰기 취소를 모의 처리. 완료 안내 없음 → 파일 저장 API 호출 0건인데 완료 안내 표시 | FAIL |
| 같은 파일 | 합성 볼트의 내부 저장은 성공시키고 외부 provider 쓰기에서 `NO_SPACE` 발생. 첫 백업 완료 안내 없음 → 완료 안내 표시 | FAIL |
| [KiyoFileIoContractTest.kt](https://github.com/chansoo1280/KIYO/blob/c4ce7d088f2b5381d804d87d828efc4a60b9a621/android/app/src/test/java/io/github/chansoo1280/kiyo/capacitor/KiyoFileIoContractTest.kt) | 실제 Native 플러그인의 저장·열기·URI 읽기 각각에 null stream을 반환하는 provider mock 적용. 실패 응답 → 세 경로 모두 성공 응답 | **3 FAIL** |

- 정상 대조군: 수동 백업 완료, 외부 쓰기 성공 후 첫 자동백업 완료 표시, 정상 출력 스트림 실제 바이트 기록, 정상 URI 읽기 데이터 반환 **4/4 PASS**. 이 항목은 **5 FAIL + 4 PASS**. 제품의 내부 저장/외부 백업 실패 분리 정책은 그대로 유지해야 한다.
- 실행 명령과 공통 기준선은 [재현 테스트 보고서·실행 명령](https://github.com/chansoo1280/KIYO/blob/c4ce7d088f2b5381d804d87d828efc4a60b9a621/docs/reviews/2026-12-23-code-review-repro-tests.md) 참조.

### R-05. Native 자동완성 반환 계약과 타입 불일치

- `docs/specs/autofill.md:55` (AFR-1)에는 `enabled`, `hasService`, `isOurService`, `isEnabled`, `hasEnabledServices`, `servicePackageName`, `serviceClassName` 필드를 반환해야 한다고 명시한다.
- `src/plugins/kiyoautofill.ts:3-20`도 `isEnabled`, `hasEnabledServices` 등을 요구하고 웹 fallback(16-26,45-53)은 그 형태를 반환한다.
- 실제 Native `android/.../capacitor/KiyoAutofillPlugin.kt:127-147,150-171,232-249`의 공용 `buildAutofillStatus` JSObject에는 `isEnabled`, `hasEnabledServices`가 없다. 또한 `SyncAccountsResult`는 기본 count들을 필수 필드로 선언하지만 인증 필요 응답의 일부 분기에는 없다(510-545,600-641). 현재 화면의 주요 소비자가 `enabled`, `isOurService`를 쓰므로 화면 실패는 단정하지 않는다.
- 조치: Native 실제 반환/TS 타입/웹 fallback을 하나의 명시된 결과 계약으로 맞춘다. 타입 캐스팅이나 임의 기본값으로 덮지 않는다.
- 검증 방향(아래 실행 결과 및 후속 범위): 직접 브리지 호출에서 정상, 인증 필요, 취소, 실패를 각각 반환해 필수 필드와 소비자의 분기 결과 확인. 기존 mock과 실제 객체의 형태가 맞는지 검사한다.

**[실패 재현 테스트]** — Android Gradle JVM(Robolectric/MockK), [KiyoAutofillStatusContractTest.kt](https://github.com/chansoo1280/KIYO/blob/c4ce7d088f2b5381d804d87d828efc4a60b9a621/android/app/src/test/java/io/github/chansoo1280/kiyo/capacitor/KiyoAutofillStatusContractTest.kt).

- 실제 Native 플러그인의 상태 조회, 서비스 정보 조회에서 반환된 JSObject를 캡처. 기대 → 실제: AFR-1 필수 필드 `isEnabled`, `hasEnabledServices` 포함 → 누락. **2 assertion FAIL**.
- 인증 필요 상태를 모의 구성하여 실제 동기화 응답을 캡처. 기대 → 실제: TS 필수 `syncedCount`, `errorCount` 포함 → 누락. **1 assertion FAIL**.
- 합계 **3 FAIL**; 실제 반환 계약의 오류이며 일반 화면 오동작까지 확인한 것은 아니다. 실행: `android/`에서 `.\gradlew.bat :app:testDebugUnitTest --offline --tests '*KiyoAutofillStatusContractTest'` ([재현 테스트 보고서·실행 명령](https://github.com/chansoo1280/KIYO/blob/c4ce7d088f2b5381d804d87d828efc4a60b9a621/docs/reviews/2026-12-23-code-review-repro-tests.md)).

### R-06. 서로 다른 구현 규칙을 가진 잔재 및 동일 타입 중복

- `src/store/accountStore.ts:156-202`의 `getAutofillAccounts`: 전체 추적 코드에서 제품 호출 없이 테스트/mock에서만 참조. 이메일을 우선하는 구식 username 추출 로직은 AFR-7의 첫 번째 유효 text/email 정책 및 현재 `AccountMapper.kt:62-96`와 다르다. 이 메서드에 새 기능을 연결하면 현재 정책과 다른 동작을 만들 수 있다.
- `android/.../capacitor/AutofillPlatformBridge.kt:6-79`는 다른 상태/설정 구현과 빈 전송 함수가 있으며, 실제 제품 연결 참조를 찾지 못했다. TS `kiyoautofill.ts:85-89`에도 사용되지 않는 별도 동명 인터페이스가 있다.
- `src/models/vault.ts:19-25`와 `src/crypto/encryption.ts:10-16`에 같은 v1 암호화 파일 타입을 각각 정의한다. 전자의 참조는 `RootRedirect.test.tsx:7`에서 확인된다. 데이터 모델이 달라질 때 서로 다른 타입이 유지될 수 있다는 불필요한 구조다.
- 조치: 브리지 문자열/리플렉션/계측용 호출까지 다시 검색하고, 현재 실제 경로의 테스트가 동작을 유지한다는 조건에서 미사용 경로를 삭제하거나 동일 선언을 참조하도록 좁게 정리한다. 디버그 전용 가드는 제거하지 않는다.
- 추가 참조 정리 후보인 키 export helper처럼 변경 가치가 낮고 실제 오동작 근거가 없는 잔재는 이번 지적에서 제외한다.

**[실패 재현 테스트]** — Vitest 단위, [accountStoreLegacyContract.test.ts](https://github.com/chansoo1280/KIYO/blob/c4ce7d088f2b5381d804d87d828efc4a60b9a621/src/store/accountStoreLegacyContract.test.ts).

- 방법: 합성 계정에 서로 다른 text/email 값을 두고 남아 있는 legacy `getAutofillAccounts`를 호출했다. AFR-7 첫 유효 text/email 정책을 단언했다.
- 기대 → 실제: 앞의 유효한 text 값 선택 → 뒤의 email 값 선택. **1 assertion FAIL**. 이 메서드는 현재 제품 호출이 없는 잔재이므로 현행 자동완성 화면 오류를 재현한 것은 아니다.
- 실행: `npx vitest run src/store/accountStoreLegacyContract.test.ts` ([재현 테스트 보고서·실행 명령](https://github.com/chansoo1280/KIYO/blob/c4ce7d088f2b5381d804d87d828efc4a60b9a621/docs/reviews/2026-12-23-code-review-repro-tests.md)). 중복 타입과 미사용 브리지는 정적 참조 조사로 확인한 사항이라 별도 실패 테스트를 만들지 않았다. 정리 시 실제 사용 경로의 AFR-7 계약이 보존되는지를 기준으로 삼으며 특정 내부 구현 형태를 강제하지 않는다.

## 3. 별도 문서 불일치 (제품 코드 오류 건수 제외)

`docs/specs/autofill.md:29,128,210,240`는 debug 인증 캐시 30초로 쓰지만 `android/.../security/KeystoreManager.kt:139-143`의 debug 기본값은 300초이며 계측 테스트에서는 override를 둘 수 있다. release 30분은 일치한다. 기존 12/11 리뷰에서도 30초로 통과 판정한 부분이 있어 릴리스 테스트 자료 해석 전에 현행 의도를 확인해 문서 오기를 고친다. 제품 timeout을 임의로 변경하는 것은 현 범위가 아니다. **[테스트 제외]** 문서와 실제 상수를 대조한 정적 불일치로, 제품의 정상 기대 동작이 확정되지 않았으므로 실패하는 런타임 테스트는 추가하지 않았다.

## 4. 제외한 일반 제안 및 작업 순서

- 고칠 증거 없이 `vaultPersistence`/설정 hook을 기계적으로 분할하거나 전역 상태를 옮기는 제안, 전체 암호화 공통 pipeline, 새 DI/큐 도입, UI 취향 기반 정리는 제외했다. 인증 요청의 Ref/상태 형태 또한 그것만으로 문제로 판정하지 않는다.
- 기본 폴더 구조, Coordinator import 금지 규칙, 볼트 단위 암호화, DB·인덱스 보안 분리 및 기존 형식·호환성은 유지한다.
- 먼저 **R-01~04**를 각각 작은 별도 범위로 위 재현 테스트에 근거해 수정하고, 이후 R-05~06 계약/잔재를 정리한다. 아직 재현하지 않은 보강 시나리오도 항목별로 검증한다. 기능/보안 정책 변경이 필요하면 사용자 확인 및 해당 스펙 변경을 별도로 처리한다. 테스트는 기존 1,019/93건의 기준선을 유지하고 관련 Android 단위·실제 R8/기기 E2E를 더한다.
- 각 변경 후 작성자와 별도 검수자가 헌법 및 해당 기능의 현행 스펙을 독립 대조한다. 기존 통과만으로의 완료 주장이나 테스트 삭제/skip/단언 완화는 금지한다.
