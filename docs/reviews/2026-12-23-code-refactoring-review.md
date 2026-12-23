# KIYO 개발 브랜치 코드 리팩터링 검토

- 검토일: 2026-12-23
- 대상: `dev` [b7e08911799afa43dd4a676e5838a75d17743b8c](https://github.com/chansoo1280/KIYO/tree/b7e08911799afa43dd4a676e5838a75d17743b8c) (PR #172, 0.6.0)
- 목적: 사용자 동작과 파일 호환성을 유지하면서 수정 범위, 상태 전이 혼선, 중복, 회귀 가능성을 줄이는 리팩터링 후보를 찾는다.
- 범위: 전체 Git 트리 및 파일 규모·참조 조사, 중요 경로의 소스/테스트/스펙 교차 검토(React/Zustand, 볼트 저장과 암호화, 백업, Android 브리지, AutofillService·SQLCipher·Keystore, 테스트/CI). 화면 디자인 변경이나 취약점 침투 테스트, 의존성 업그레이드는 별도 범위다.
- 근거: 이 문서의 파일:행은 위 고정 커밋 기준. 아래 위험은 정적 검토 결과이며, 아직 새 재현 테스트를 실행한 결함으로 표시하지 않는다. 제품 소스·설정·기기·릴리스는 변경하지 않았다.

## 1. 결론

현재 프로젝트 전체를 재설계할 필요는 없다. `store/persistence/database/crypto/files/plugins`의 분리와 Android `autofill` 내부 패키지 구분이 적절하다. 2026-12-05 폴더 구조 리뷰에서 완료한 파일 이동/계층 lint 경계를 다시 뒤집을 이유가 없다. 많은 코드가 모인 파일의 줄 수 자체보다는 **한 도메인 상태를 여러 진입점이 각자 바꾸는 구조**가 가장 큰 개선 대상이다.

우선순위는 유지보수 효과와 회귀 영향, 특히 로컬 암호화 파일 및 자동완성 일관성에 대한 위험을 함께 평가했다. P1은 먼저, P2는 필요 시 순차적, P3은 선택적 정리다. 제품 결함으로 확정하려면 먼저 테스트로 재현하고, 동작 변경이 필요한 경우 순수 리팩터링 PR과 분리한다.

| ID | 순위 | 검토 항목 | 기대 효과 | 회귀 위험 |
|---|---|---|---|---|
| R-01 | P1 | 볼트 저장의 요청·스냅샷·완료 상태 경계 | 저장 순서와 실패 복구의 단일 책임 | 높음 |
| R-02 | P1 | 볼트 수명주기와 PIN/생체인증 세션 공통 경계 | 인증·열기·복원·변경의 일관된 전이 | 높음 |
| R-03 | P1 | Android AutofillRepository의 실행·인덱스 관리 경계 | 동기화 성공 판정과 자원 수명 일치 | 높음 |
| R-04 | P1 | 자동완성 동기화 정책과 계정 Store 분리 | 저장 성공/자동완성 반영/백업 상태 혼용 방지 | 중~높음 |
| R-05 | P2 | AutofillService·AutofillAuthActivity의 탐지/응답 경로 통합 | 두 경로에서 동일한 탐지 규칙 유지 | 높음 |
| R-06 | P2 | 로그인 저장 요청/인증 재개 상태 전이 명시 | 비동기 취소·만료·화면 재개 테스트 용이 | 중~높음 |
| R-07 | P2 | 자동백업 업무와 네이티브 SAF I/O 분리·정리 | 설정 UI의 부작용 감소, 오류 결과 일관성 | 중~높음 |
| R-08 | P3 | 중복 브리지 계약·미사용 코드 정리 | 관리할 코드 및 플랫폼 간 불일치 감소 | 낮~중간 |
| R-09 | P3 | 암호화 봉투와 작은 공통 프리미티브의 경계 선명화 | 형식별 명시성 유지, 중복의 제한적 축소 | 높음 |

## 2. 현재 구조와 검증 기준선

고정 커밋의 Git 트리에서 `src/` TS/TSX 비테스트 파일 188개(선언/테스트 설정 등 포함), 인접 TS 테스트 112개, Android main의 KT/Java 46개, Android 단위 테스트 소스 21개, Android 계측 테스트 및 도구 소스 32개, 웹 기능 E2E 명세 22개를 확인했다. 파일 수는 테스트 사례 수가 아니다. 대표 길이는 `vaultPersistence.ts` 627행, `KiyoAutofillPlugin.kt` 642행, `AutofillRepository.kt` 507행, `KiyoFilePlugin.kt` 453행이다(줄 수는 진단 단서이며 분할 기준이 아니다).

**기존 검증을 위한 기준선**: 정확한 대상 SHA의 [CI #307](https://github.com/chansoo1280/KIYO/actions/runs/51262577712) push 워크플로 결과와 로그를 확인했다.

- `test`: typecheck, lint, Vitest **112파일 / 1,019건 통과**, 웹 build 성공.
- `e2e-web`: Playwright Chromium **93건 통과**.
- `android`: Android 단위 테스트 및 release build, release 로그 제거 검사 성공(Gradle build successful).
- 위는 GitHub 기존 실행 결과다. 이번 문서 작성 중에는 테스트를 새로 실행하지 않았다. 실제 Chrome/Android 기기 흐름과 모든 경계 조건이 모두 재검증되었다는 의미도 아니다. release 30분 인증 경계, R8 계측 E2E, 실제 SAF 문서 제공자 등은 리팩터링 시 별도 검증해야 한다.

## 3. 상세 검토

### R-01. 볼트 저장 요청과 완료 상태의 책임을 하나로 (P1)

**근거**
- `src/store/accountStore.ts:58-127`: 계정 추가/수정/삭제/초기화와 저장 상태 전이가 반복된다. 메모리 먼저 변경 → 요청 저장 → 성공/실패 표시 → 자동완성 요청의 순서를 각 함수가 구현한다.
- `src/store/templateStore.ts:28-67`: 템플릿 변경도 같은 전체 볼트 저장 경로를 요청한다.
- `src/persistence/persistencePort.ts:1-11`, `vaultPersistence.ts:619-627`: 전역 핸들러 등록으로 저장 계층 의존성을 끊는 설계는 좋으나, 호출마다 핸들러가 현재 세션에서 즉시 스냅샷을 만들며 저장한다. 등록되지 않은 경우의 no-op 동작도 테스트가 계약으로 고정해 두고 있다.
- `vaultPersistence.ts:68-117,263-268`, `src/database/fileTable.ts:75-99`: 스냅샷의 원자적 레코드 단위 저장과 **여러 저장 요청 사이의 순서 관리**는 별개다. 암호화/IndexedDB 저장/완료 상태/백업이 비동기로 이어지지만 저장 요청의 직렬화·세션 식별·완료 revision 계약이 보이지 않는다.

**판단/권장**
- 기존 Coordinator 포트와 계층 구분을 유지한다. 먼저 계정 CRUD 성공/실패→저장→자동완성 연결 템플릿을 한 내부 함수로 모으고, Store의 필요한 상태만 명시적으로 갱신한다.
- 저장 작업을 현재 열린 볼트의 세션 식별자, 불변 스냅샷 및 요청 순서 단위로 표현한다. 동일 볼트의 확정 쓰기 순서와 최신 변경에 대한 완료 판정을 중앙에 두는 구조를 검토한다. IndexedDB commit 성공과 자동백업 결과를 별개로 취급한다.
- 순차화/잠금 시 처리 정책에 따라 기존 동작이 달라질 수 있으므로, 먼저 동시 요청·늦은 완료·저장 실패에 대한 특성 테스트를 만들고 정책 차이가 있다면 별도의 결함 수정으로 진행한다. 잠금 정책을 임의로 늦추거나 저장 실패 데이터를 새 위치에 평문 임시저장하는 방식은 금지한다.
- 전역 등록 포트는 폐기할 필요 없다. 앱 부트스트랩에서 명시적으로 연결하는 방법이 테스트와 초기화 의존성을 단순화하는지 먼저 확인하고, 기존 no-op 계약을 무심코 바꾸지 않는다.

**검증**: `saveFailure.integration.test.ts`(공간 부족/재시도/잠금), `vaultFileCompat.integration.test.ts`(실제 Dexie+Web Crypto), `accountStore.test.ts`, `persistencePort.test.ts` 유지. 새 테스트는 지연 가능한 저장 경계로 여러 CRUD 순서, 마지막 확정 데이터, 실패 후 메모리 보존, 재시도, 다른 파일 전환, 잠금 시 처리, 자동백업 실패와 내부 DB 성공을 확인한다.

### R-02. 볼트 수명주기·인증의 단일 전이 경계 (P1)

**근거**
- `src/persistence/vaultPersistence.ts:210-320,322-374,399-559,574-617`: 잠금/닫기/열기/생성/복원/PIN 변경/이름 변경을 모두 조정한다. 복원 중 v2/v3 경로의 재암호화→세션 설정→Store 로딩→DB 저장→백업 키 초기화 및 저장 구간(460-467,498-505)이 거의 같다. 생성의 두 분기에서 초기 데이터도 반복 구성한다.
- `src/pages/Auth.tsx:117-160,162-220`: PIN은 Coordinator의 `unlockVault`를 호출하지만 생체인증은 UI에서 직접 cryptoKey 가져오기, 파일 읽기, 복호화 및 Store 채우기까지 한다.
- `src/store/sessionStore.ts:82-109`: 동일한 `setSession` 호출이 새 파일 선택과 키 보존 갱신에 쓰이며, 생략한 키/salt를 기존 값에서 가져오는 계약이다. ID/키의 수명주기와 함께 읽어야 한다.
- `src/pages/Home.tsx:46-60`, `src/pages/RootRedirect.tsx:65-149`, `src/hooks/useFileAuthGuard.ts:20-44`, `src/hooks/useLockRedirect.ts:16-23`: 파일 선택·초기 로딩·라우팅·잠금 판정을 여러 UI 진입점에서 각각 수행한다.

**판단/권장**
- 큰 파일을 무조건 잘게 자르기보다 기존 `vaultPersistence.ts`를 공개 파사드로 두고, 내부에서 수명주기(선택/활성/잠금/닫기), 복원 형식 판별·해독, 현재 볼트 저장을 역할별로 나눈다. 공통 세션 활성화와 가져온 암호화 볼트 확정 과정을 작은 함수로 먼저 통합한다.
- UI는 인증 방법 선택, 메시지, 라우팅을 맡는다. PIN/생체 방식별 인증 수단과 키 정책은 유지하되, 파일 확인/복호화 성공/세션 및 Store 활성화/동기화 요청의 공통 전이는 Coordinator가 책임지도록 한다. 파일을 선택하는 의도와 현재 볼트 이름만 바꾸어 키를 유지하는 의도는 다른 내부 함수로 표현한다.
- 잠금·변경·복원 동안 실패 또는 취소가 발생할 때 기존 볼트와 세션 일치 여부를 검증한 뒤 순서 변경을 결정한다. 키 노출 여부에 관한 의심은 정적 검토만으로 단정하지 않는다. 이전 형식 지원 및 기존 PIN/생체 정책은 그대로 남긴다. 라우터 전체 교체는 필요 없다.

**검증**: `vaultSecurity.integration.test.ts`, `vaultFileCompat.integration.test.ts`, `renameVault.integration.test.ts`, `Auth.test.tsx`, `RootRedirect.test.tsx`, `useFileAuthGuard.test.tsx`, `useAutoLock.test.tsx`, 웹 E2E 01/02/06/07/10/11/14/16/20, Android `BiometricUnlockE2ETest`에 더해 생성/복원/PIN 변경 실패 전후 DB and session의 일치, 취소 및 다른 파일 전환, 키·평문 비영속성을 확인한다.

### R-03. 네이티브 자동완성 저장소의 실행 경계와 성공 의미 (P1)

**근거**
- `android/app/src/main/java/io/github/chansoo1280/kiyo/autofill/repository/AutofillRepository.kt:28-69,106-246`: 같은 클래스가 인덱스 전용 또는 본 DB 포함 모드이며 여러 CRUD/조회에 각자 `newSingleThreadExecutor().submit(...).get()` 패턴을 사용한다. 복합 작업은 내부에서 같은 실행 경계를 다시 호출해 중첩 대기 가능성이 생기는 구조다. 일부 호출은 현재 제품 화면이 아닌 디버그용 경로이며 제품 정지 재현으로 보지는 않는다.
- 같은 파일 248-352,391-405,456-506: 레거시 sync와 실제 `syncAndRebuildIndex`가 각각 전체 replace를 구현하고, 실제 경로는 DB transaction 후 인덱스 재구축을 별도 실행 시점에 둔다. close/clear/rebuild의 실행 경계 및 완료 의미를 비교할 필요가 있다.
- `capacitor/AutofillSyncManager.kt:40-71`는 키 상태/저장소 무효화와 결과 집계를 맡고, `KiyoAutofillPlugin.kt:414-436,510-545`는 clear와 sync 결과를 각각 브리지에 반환한다.
- `autofill/service/KiyoAutofillService.kt:148-203,224-235`, `autofill/auth/AutofillAuthActivity.kt:90-182`: 서비스 요청과 인증 후 조회에서 각각 저장소를 생성한다. 수명주기·조회 시점·인덱스와 본 DB의 일관성을 실제 저장소로 확인할 테스트가 중요하다.

**판단/권장**
- SQLCipher 자격증명 DB와 보안용 인덱스 DB를 분리한 정책은 유지한다. 두 DB를 하나로 합치지 않는다. repository의 공개 작업이 실행 경계를 한 번만 통과하도록 private query/transaction 단위를 나누고, close와 재구축도 명시적 소유자가 관리한다.
- 전체 교체/인덱스 갱신/clear의 완료 의미를 정의하고, 이미 존재하는 백그라운드 인덱스 최적화는 성능 이점과 일관성을 함께 검증한다. 두 DB 갱신 정책을 바꿔야 하면 단순 분할 PR이 아닌 별도 검증된 변경으로 다룬다.
- 실제 제품/디버그 호출 경로 모두 조사한 뒤 레거시 replace 및 미호출 메서드는 정리 후보로 분리한다. 새 공용 DB 프레임워크, Hilt 등의 DI 추가는 필요 없다.

**검증**: `AutofillSyncManagerTest.kt`의 보안 키 재래핑/리셋 검증과 별개로 실제 SQLCipher 양쪽 DB(합성 데이터) 대상 테스트를 추가한다. 본 DB/index 결과 일치, 전체 교체·clear 완료, 재구축 실패와 회복, 연속 요청/자원 해제/키 무효화, 동일 요청에 정확한 응답 및 인증 필요 여부를 검사한다. Android `AutofillE2ETest`, `UsernameFieldAutofillE2ETest`, `SaveRequestE2ETest`에서 이전·다른 볼트와 현재 볼트 계정 선택 경계 및 인증 전후 동작을 확인한다. 보안 관련 구체적인 재현·검증은 내부 테스트에서 다룬다.

### R-04. 계정 Store에서 Autofill 전송 책임을 분리 (P1)

**근거**
- `src/store/accountStore.ts:20-43,58-127,131-154`: 계정 CRUD뿐 아니라 저장 상태(`syncStatus`), 네이티브 플랫폼 검사, JSON 전송, 자동완성 전송 오류까지 섞여 있다.
- `src/persistence/autofillSync.ts:33-84,86-187`는 이미 큐·요청 coalescing·promptAuth·대기/실패·파일 출처·clear 정책을 맡는다. 그 안에서 다시 Store의 전송 메서드를 호출한다.
- `src/store/sessionStore.ts:25-43,111-145`와 `src/store/autoBackupStatusStore.ts`는 각각 다른 반영·오류/백업 상태를 저장한다. `src/pages/Accounts/index.tsx:31,184,233`는 계정 Store의 `syncStatus`를 백업 UI에 함께 사용한다.

**판단/권장**
- Store에는 계정/CRUD와 저장 요청만 남기고, Native JSON 변환·전송과 오류 해석을 `autofillSync.ts`의 작은 비 UI 함수(또는 그 전용 adapter)로 옮긴다. 기존 `AutofillSyncPort`로 Store→조정자 관계를 유지한다.
- 저장 커밋, 자동백업, 자동완성 반영은 서로 다른 성공/실패 상태다. 상태 이름이나 쓰는 위치를 정리하되 새로운 거대 Store로 합치지 말고, UI selector에서 각 상태를 분명히 읽게 한다.
- 기존 AFR-14 요구(잠금 시 기존 목록 유지, 닫기/다른 볼트, 인증 취소 후 반영 대기, 미저장 변경 전송 금지)를 그대로 유지한다. 중복된 `getAutofillAccounts` 정리는 R-08 참고. 네이티브 `AccountMapper` 방어 필터는 삭제하지 않는다.

**검증**: `autofillSync.test.ts` 17개 동작 시나리오, `autofillVaultLifecycle.integration.test.ts`, `errorLog.integration.test.ts`, `accountStore.test.ts`, `Accounts/index.test.tsx`를 기준으로 유지. 실제 저장 성공과 자동완성 취소/부분 실패/완료가 다른 상태로 표현되며 같은 볼트의 마지막 유효 스냅샷만 반영되는지 확인한다.

### R-05. 인증 전/후 자동완성 탐지 및 응답 파이프라인 공통화 (P2)

**근거**
- `android/.../autofill/service/KiyoAutofillService.kt:101-145`: 신뢰 호출자 계산 후 password 후보를 찾고 `FieldDetector.findUsernameCandidate(root, passwordCandidate)`로 사용자명 후보를 고른다.
- `android/.../autofill/auth/AutofillAuthActivity.kt:116-145`: 인증 성공 후에는 username을 `findBestFieldCandidate(..., calculateUsernameScore)`로 별도 고르고, password 후보를 따로 찾는다. 즉 코드상 두 경로의 탐지 방식이 다르다.
- 같은 Activity 185-205의 Dataset/SaveInfo 구성은 기존 `autofill/response/FillResponseBuilder.kt:79-123`와 겹친다. `KiyoAutofillService.kt:162-181,205-219`의 인증 응답 처리도 유사하다.

**판단/권장**
- 기존 FieldDetector/Scorer, AutofillCaller, FillResponseBuilder, DatasetFactory를 유지한다. 제안은 공유되는 탐지 결과 데이터(호출자/username/password 후보/SaveInfo 조건)와 응답 생성 코드를 추출하는 것이다. 두 진입점이 탐지와 조회 결과를 동일 규칙으로 사용하도록 만든다.
- 탐지 방식 차이가 실제 대상에서 나타나는지 먼저 비교한다. 현재 서로 다른 알고리즘 중 하나를 지우는 것은 동작 변경일 수 있으므로 의도/테스트 확인 없이 강제 통일하지 않는다.
- 알려진 Android 플랫폼 우회(`docs/decisions/0004-android-platform-workarounds.md`)와 호출자·비로그인 억제·숨김 텍스트 제외 정책을 건드리지 않는다. 인증 후 계정 데이터가 달라질 수 있다는 점도 유지한다.

**검증**: 기존 `FieldScorerTest`, `NaverLikeFormDetectionTest`, `GeminiChatScreenDetectionTest`, `AutofillCallerTest`, `FillResponseBuilderAuthTest`, Android E2E의 Compose/Web/Chat 화면. 같은 합성 구조에 인증 전/후 후보 결과 차이를 직접 단언하고, 저장 가능 조건 및 실제 채워진 필드까지 비교한다.

### R-06. 로그인 저장 요청과 인증 재개 상태를 명시적으로 (P2)

**근거**
- `src/hooks/useAutofillSaveRequest.ts:52-116,133-218,220-258`: 하나의 hook이 Native 요청 조회/소비, waiting/choice 상태와 동기 Ref, 만료 timer, 파일/잠금 변화 구독, 편집 중 화면 이동 제한, account 생성/교체, 메시지를 모두 관리한다. `src/models/autofillSaveRequest.ts`의 순수 매칭/계정 생성 함수 분리는 좋다.
- `android/.../capacitor/KiyoAutofillPlugin.kt:44-76,510-545,600-641`도 pending 호출과 JSON을 각각 보관하고 인증 액티비티 결과를 받아 retry/cancel한다. `AutofillSyncManager.kt:73-97`에 재시도 정책이 있다.
- `android/.../autofill/save/PendingSaveHolder.kt`에는 메모리 전용 1회 소비 상태가 이미 있다. JS와 Native의 보관·폐기 규칙을 서로 맞춰 확인할 필요가 있다.

**판단/권장**
- 새 상태관리 라이브러리 대신 기존 hook 내부 전이를 `waiting → taken → choice/saving → consumed/cancelled`처럼 명시적인 union/reducer와 소규모 부수효과로 표현한다. 파일/요청 식별자 및 만료 시점의 소유가 명확해지고, UI는 선택과 안내만 담당하도록 한다.
- 네이티브 인증 중 보류 작업도 한 개의 명시적인 pending 레코드와 완료/취소 경로로 관리한다. 이 작업은 React 로그인 저장과 Native 자동완성 동기화 인증을 같은 상태로 합치라는 뜻이 아니다. 서로 다른 보안 경계는 유지한다.
- 요청 내용은 잠금 해제 전 비밀 값 미꺼냄, 메모리 전용/TTL 및 1회 소비 정책, 사용자 선택 계정만 갱신하는 기존 규칙을 그대로 지킨다(017 spec). 로그/웹 폴백/localStorage에 비밀 값이 새로 남지 않게 한다.

**검증**: `AutofillSaveHandler.test.tsx`의 잠금, 만료, 파일 변경, 중복 선택, 편집 중, 저장 실패, localStorage 미기록 전체; `PendingSaveHolderTest.kt`, `SaveRequestReaderTest.kt` 및 Android `SaveRequestE2ETest`. 화면 종료·자동잠금·중복 이벤트·늦은 결과·선택 취소를 별도 합성 timer 테스트로 추가한다.

### R-07. 자동백업·SAF 파일 I/O의 업무 분리 (P2)

**근거**
- `src/persistence/vaultPersistence.ts:107-193`에 백업 작성, 상태 갱신, 키 생성 직후 재저장이 있고, `src/persistence/autoBackup.ts:11-67`은 폴더/권한/비밀번호/세대 상태를 관리한다. `backupSecrets.ts:19-25,62-105,107-145`에는 비밀 저장소 접근/키별 이동·삭제·회전이 있다.
- `src/pages/Settings/components/DataSection.tsx:37-76,82-255`는 단순 표시를 넘어 권한 반납/키 변경/초기 백업/복원/비밀번호 reveal 등의 부작용과 여러 dialog 전이를 직접 구현한다. 155-195의 최초 백업 시도와 213-224 상태/재저장 조합이 여러 곳에 존재.
- `android/.../capacitor/KiyoFilePlugin.kt:33-175,177-246,248-321,323-366,368-453`에 ActivityResult 기반 선택, 파일 읽기/쓰기, SAF 폴더 관리 및 세대 순환이 모여 있다. 각 결과의 취소·실패·성공 조합과 오류 매핑도 다르다. 예를 들어 직접 문서 읽기/쓰기는 nullable stream 처리 후 성공 응답을 만드는 구간(193-203,229-240,436-446)과 실패를 명시하는 `writeDocument`(362-365)가 다르다.

**판단/권장**
- Native SAF I/O를 `KiyoFilePlugin`의 ActivityResult/API 파사드와 내부 문서 작업(일반 stream/세대 회전/권한)으로 분리한다. 같은 입력/출력 결과 타입을 쓰되 provider 동작 차이와 취소 의미는 숨기지 않는다.
- React에서는 기존 `autoBackup.ts`에 자동백업 켜기/끄기/비밀번호 갱신/첫 백업 등 오케스트레이션을 모으고, `vaultPersistence`는 내부 파일 저장 후 그 결과에 따라 백업 파일 작업만 호출하도록 한다. `DataSection`은 dialog, 명시적 사용자 동의, 진행·오류 안내만 책임진다.
- 실패·취소가 성공으로 보이는지, 세대 복사가 실패한 경우가 정확히 표현되는지는 행동 검증 후 별도 수정한다. 암호화 파일만 자동백업, 첫 회 세대 순환, 내부 DB 저장과 백업 실패의 독립성, 명시적 평문 export, 기존 외부 파일/권한/키 정책을 유지한다.

**검증**: `autoBackup.integration.test.ts`, `backupSecrets.test.ts`, `externalFile.test.ts`, `BackupWriteErrorsTest.kt`, Android `AutoBackupPinHintE2ETest`, `BackupRestoreE2ETest`, 웹 E2E 07/15/16/20. 새 검증은 문서 제공자의 null stream/권한 회수/폴더 및 공간 부족/세대 회전·실패/복원, 취소 후 현재 파일 유지, 백업 비밀번호 변경·가져오기 호환성을 포함한다.

### R-08. 브리지 계약 및 미사용 잔재를 작게 정리 (P3)

**근거**
- `src/store/accountStore.ts:156-202`의 `getAutofillAccounts`는 현재 제품 경로에서 호출자를 찾지 못했다(단위 테스트와 mock만 참조). 사용자명 선택 로직이 현재 네이티브 `AccountMapper.kt:62-96`의 정책과 다르므로 재사용할 때 오해할 수 있다.
- `src/plugins/kiyoautofill.ts:3-20,85-89`, `kiyoautofill.web.ts:15-26,45-54`, `android/.../capacitor/KiyoAutofillPlugin.kt:127-147,150-171,232-249`: TS 상태 타입/웹 fallback과 native JSObject 응답 필드가 일치하지 않는 부분이 있다. 현재 제품이 실제 사용하는 필드의 의미와 필요한 선택 필드를 합의한 뒤 계약을 맞춘다.
- `android/.../capacitor/AutofillPlatformBridge.kt:6-79`는 별도 상태/설정 구현과 빈 deliver 메서드를 가진다. 저장소 텍스트 참조 조사상 인터페이스/구현의 외부 사용처가 확인되지 않았다. `AutofillSyncManager.kt:14-36`의 authNavigator, AuthOutcome도 실제 처리에 쓰이는지 검토 후보.
- `KiyoAutofillPlugin.kt`에는 실사용 API와 debug-only 조회/갱신/테스트 API가 섞여 있다. `rejectOutsideDebug`를 우회하거나 제거하면 안 된다.

**권장**: 전체 repo에서 TS import·Kotlin/Java 참조와 Android E2E/평가 스크립트·브리지 문자열 호출(리플렉션 포함)을 한 번 더 검색하고 삭제 여부 결정. 미사용으로 확인된 것만 제거한다. `AutofillStatus` / `SyncAccountsResult`는 실제 정상·인증 필요·오류 결과를 정확히 표현하도록 contract tests를 두고 맞춘다. 브리지 공개 명칭/Keystore alias를 일괄 변경하지 않는다. 테스트만 참조하던 메서드를 없앨 경우 커버하는 실제 동작을 먼저 현재 공개 경로의 테스트로 대체한다.

**관련 스펙 점검**: `docs/specs/autofill.md:128`의 인증 캐시 debug 30초 표기는 `security/KeystoreManager.kt:139-143` 기본 300초(테스트 override 허용)와 다르다. release 30분은 일치한다. 리팩터링과 별개로 문서 오기인지 명확히 해 동일한 테스트 설명을 사용한다. 이 문서는 기존 스펙을 바꾸지 않았다.

### R-09. 암호화 코드에 대한 제한적 정리 (P3, 기본적으로 유지)

`src/crypto/encryption.ts:34-112`, `backupEncryption.ts:56-102`, `exportEncryption.ts:46-91`의 AES-GCM 직렬화/IV/암복호화 부분에 공통점이 있다. 이미 `src/crypto/kdf.ts:3-37`와 `crypto.utils.ts`가 KDF 검증·공통 도구를 제공한다. v1 볼트, v2 자동백업, v3 내보내기는 자격증명 조합, key extractability, KDF, envelope 모양과 호환 의미가 달라 **일반적인 범용 암호화 pipeline 하나로 합치지 않는다.**

새로운 수정 필요가 생겼을 때 작은 순수 helper만 추출한다. 형식 분기/정책의 복잡성이 문제라면 `vaultEnvelope.ts`(13-58)의 유효성 판정과 import 파싱 경계를 명확히 하는 정도부터 진행한다. 검증 범위 확대/새 형식 거부 같은 정책 변경을 리팩터링에 섞지 않는다. 새 코드에는 실제 기존 v1/v2/v3 fixture 양방향/유효 암호 및 손상/잘못된 자격증명 테스트, 이전 앱부터의 복원 검증, 기존 Keystore 등록/변경 테스트가 필요하다.

## 4. 지금 건드리지 않을 것

- 2026-12-05 구조 리뷰에서 이미 정리한 기본 폴더 구성과 Coordinator import 금지 규칙(헌법 §4, vault-persistence FR-1, eslint).
- 기존 계정 목록 가상화와 공용 PageShell/SettingsRow/FieldEditor 등의 단순 UI 구조. 계정 편집과 템플릿 편집은 각자 도메인 규칙이 있어 줄 수가 길다는 이유만으로 범용 CRUD FormBuilder를 만들지 않는다.
- 전체 볼트 JSON 단위 암호화/개별 계정 암호화로의 전환, IndexedDB·SQLCipher 교체, 비밀번호와 PIN 정책 변경, 생체인증과 자동완성 인증 정책 통합, Keystore 별칭 변경, 파일 형식/버전 변경.
- Android 네이티브 우회와 로그 보안 정책은 기존 결정 문서를 존중한다. 별도 도입 필요가 입증되지 않으면 새 라이브러리/DI/이벤트 버스/범용 큐 프레임워크를 추가하지 않는다.
- 새 테스트가 안정적으로 동작하기 전에는 실제 테스트를 mock으로 바꾸거나 검증 수준을 낮추지 않는다.

## 5. 추천 작업 순서 (별도 PR)

1. **기준선/특성 테스트**: 동일 SHA에서 CI 재현, 실제 저장·세션·백업 및 native 인덱스 계약을 시험하는 테스트 먼저 보강. 현재 실패가 재현되면 버그와 리팩터링 범위를 별도 명시한다.
2. **React 저장·세션 기반 (R-01/R-02)**: 내부 helper/파사드 분리부터 시작하고 저장 직렬화나 전이 수정의 필요성은 테스트로 결정. `store/sessionStore.ts` / `vaultPersistence.ts` 동시 수정으로 인한 충돌을 피하기 위해 같은 에이전트가 순서대로 진행.
3. **Native AutofillRepository (R-03)**: R-01/R-02와 다른 네이티브 파일 범위이므로 독립적으로 진행 가능. 저장소와 인덱스의 성공/실패 계약을 먼저 고정한 후 다듬는다. Kotlin 소스 수정은 cap sync 및 Android E2E 요구사항 확인.
4. **자동완성 정책 (R-04/R-06)**: 기반 PR이 합쳐지고 기존 브리지 계약 확정 후 전송 위치/요청 상태만 다듬는다. R-05는 Native 서비스/응답을 맡는 별도 PR로 검증 가능하되 네이티브 repository 계약이 먼저 고정되어야 한다.
5. **백업 및 SAF (R-07)**: 저장 커밋 경계 확정 후 백업 제어와 SAF adapter 분리. 실패 처리 의도 변경은 분리한다.
6. **간결화 (R-08/R-09)**: 실제 참조 제거와 계약 정리만 작은 PR로 진행. 암호화 helper는 유지 비용 감소가 명확할 때만 진행한다.

각 PR의 공통 통과 조건:
- `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:e2e` 및 Android 단위/관련 기능 E2E. 필요 시 프로젝트 workflow에 따른 release와 같은 R8/실기기 회귀 검증.
- 원본 v1/v2/v3 fixture와 새 저장본의 동일 호환 계약, 잘못된 자격증명 거부, 볼트 변경/잠금 뒤 데이터 보존, 비밀 데이터 평문 저장/로그 미노출, release 인증 30분과 debug 설정 분리.
- 기존 테스트 제거·skip·검증 완화 금지. 실패를 재현하는 테스트의 실제 단언을 먼저 확인. 회귀 검증 단계에서 코드 작성자와 별도의 리뷰어가 헌법 및 관련 스펙(특히 FR-1/2/3/6, AFR-3/4/5/7/10/11/14, auto-backup)을 다시 대조한다.
- 사용자 동작/정책이 달라지는 수정은 spec-kit 규칙과 별도 PR을 따른다. `CONSTITUTION.md` 및 필수 스펙의 내용은 구현 변경에 맞춰 함께 검토한다.

**최우선 범위**는 R-01~04다. 새 기능을 위한 복잡한 추상화보다, 저장·세션·동기화 성공 경계를 먼저 명확히 하고 기존 테스트를 더 신뢰할 수 있게 만드는 것이 이 규모와 출시 단계에서 효과가 크다.
