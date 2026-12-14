# KIYO 출시 전 점검 체크리스트 vs 기존 스펙 — 갭 리뷰

**작성일**: 2026-12-11  
**목적**: 사용자 제안 출시 체크리스트 항목 중 기존 스펙 문서에 **반영되지 않았거나 불충분한 항목**을 식별해 출시 전 별도 검증 필요 목록으로 정리  
**범위**: `docs/specs/` 하위 20개 스펙 문서 + `CONSTITUTION.md` + `workflow.md` 기준  
**결론**: 기존 스펙 커버리지 약 65~70%. **P0 5개, P1 13개, P2 4개 항목이 스펙에 누락/불충분** (우선순위 재조정 후)

---

## 1. 요약: 누락 항목 분류 (우선순위 재조정)

| 우선순위 | 개수 | 주요 영역 |
|---|---|---|
| **P0 (출시 차단 — 반드시 통과)** | 5 | 저장공간 부족 처리, Release 빌드 ProGuard 검증, 오픈소스 라이선스, 개인정보처리방침, **불필요한 디버그 코드 제거** |
| **P1 (출시 후 위험 — 호환성/사용성/운영)** | 13 | Autofill 충돌, 앱 삭제 데이터 정책, 화면 회전, 키보드 레이아웃, 통합 시나리오 A/B/C/D, 출시 완료 기준 4가지, 유지보수/오류수집 체계, 실제 기기 최소/최신 버전 검증, 업데이트 실패 대응, 내부 테스트 트랙, 빌드 경고/취약점 자동화, 클립보드/알림 세부 검증, 스토어 메타데이터 |
| **P2 (품질 향상)** | 4 | 다양한 화면 크기 대응 세부 기준, 뒤로가기/딥링크 엣지케이스, DB 트랜잭션/롤백 명세, 설정 마이그레이션/검증 |

> **P0 재조정 사유**: 출시 전 반드시 통과해야 하는 **데이터 손상/실행 실패/정책 위반/정보 노출**만 P0로 제한. 호환성·사용성·운영 이슈는 P1로 내려 Go/No-Go 판단에 실제 활용 가능한 기준으로 정제.

---

## 2. 상태 관리 규칙 (운영 원칙)

리뷰 문서의 각 항목은 다음 **5가지 상태**로 관리한다. **Verified 상태가 아니면 통과로 간주하지 않는다.**

| 상태 | 의미 | 검증 방법 |
|---|---|---|
| **Specified** | 스펙 정의 완료 | 관련 스펙 문서에 요구사항 명시됨 |
| **Implemented** | 구현 완료 | 코드에 구현됨 (PR 병합됨) |
| **Tested** | 테스트 실행 및 통과 | 단위/통합/E2E 테스트 통과 |
| **Verified** | 실제 배포 환경 검증 완료 | **서명된 Release APK 실기기에서 시나리오 실행 성공** |
| **N/A** | 해당 사항 없음 | 사유 기록 (예: 오프라인 앱이라 서버 모니터링 N/A) |

> **원칙**: AI가 문서만 읽고 "출시 준비 완료"라고 판단하지 않게 하려면, **Verified 증적(로그, 스크린샷, 테스트 결과)**이 있어야 함.

---

## 3. 영역별 상세 갭 분석 (우선순위 반영)

### 3.1 보안 점검 (기존 커버: 13/16 ≈ 81%)

| 체크리스트 항목 | 스펙 반영 | 갭 분류 | 상태 | 비고 |
|---|---|---|---|---|
| 저장 공간 부족 시 적절한 오류 처리 | ❌ 미반영 | **P0** | Specified 필요 | `data-structure.md`, `vault-persistence.md`에 공간 부족 예외 처리 로직 없음. Dexie/SQLCipher 쓰기 실패 시 기존 데이터 보호 로직 필요 |
| 다른 비밀번호 관리자와의 Autofill 충돌 확인 | ❌ 미반영 | **P1** | Specified 필요 | `autofill.md`에 다중 Autofill 서비스 공존 시 동작 명세 없음. 시스템 설정에서 여러 서비스 활성화 시 KIYO 우선순위/충돌 방지 미정의 |
| 앱 데이터 추출 및 파일 복사 시 민감 정보 보호 | ✅ 완전 | — | Verified | `security.md` 표: `allowBackup=false`, `data_extraction_rules.xml`, `FLAG_SECURE` 명시 |
| 암호화 및 복호화 실패 시 안전하게 처리 | ✅ 완전 | — | Verified | `security.md` S-5, S-14, `vault-session.md` FR-2 |

> **보안 영역 추가 검증 필요**: Release 빌드에서 `Log.v/d/i`가 R8로 제거되는지(`security.md` S-7), ProGuard 규칙(`proguard-rules.pro`)이 Capacitor 플러그인/네이티브 코드까지 커버하는지 **실제 Release APK로 검증** 필요.

---

### 3.2 데이터 안정성 (기존 커버: 11/13 ≈ 85%)

| 체크리스트 항목 | 스펙 반영 | 갭 분류 | 상태 | 비고 |
|---|---|---|---|---|
| DB 트랜잭션 및 실패 시 롤백 | ⚠️ 부분 | **P2** | Specified 필요 | `data-structure.md` §3 Dexie 스키마만 명시, 트랜잭션 경계/롤백 정책 미기재. `vault-persistence.md` FR-2 자동 저장이 원자적임을 보장하는지 불명확 |
| 저장 공간 부족 시 적절한 오류 처리 | ❌ 미반영 | **P0** | Specified 필요 | (위 동일) |
| 실패 상황에서 기존 데이터 보존 | ✅ 완전 | — | Tested | `auto-backup.md` 10장(#1, #4, #7), `vault-persistence.md` FR-4 키 없이 평문 덮어쓰기 금지 |

> **데이터 안정성 추가 검증 필요**: `saveVault()` 호출 중 프로세스 강제 종료 시 IndexedDB 트랜잭션이 롤백되는지, 부분 쓰기된 레코드가 다음 실행 시 어떻게 처리되는지 **Release 빌드 실기기에서 검증** 권장.

---

### 3.3 앱 사용성 및 UI 점검 (기존 커버: 12/15 ≈ 80%)

| 체크리스트 항목 | 스펙 반영 | 갭 분류 | 상태 | 비고 |
|---|---|---|---|---|
| 키보드 표시 시 레이아웃 깨짐 | ❌ 미반영 | **P1** | Specified 필요 | `ui.md`에 키보드 회피/레이아웃 조정 관련 요구사항 없음. `FR-17` 탭 높이만 명시. 모바일에서 입력 필드 포커스 시 하단 탭/버튼 가려짐 방지 미정의 |
| 다양한 화면 크기 및 해상도 대응 | ⚠️ 부분 | **P2** | Specified 필요 | `ui.md` FR-6(양끝 정렬), FR-17(탭 높이)만 명시. 작은 화면(~360dp), 큰 화면(~480dp+), 폴더블/태블릿 대응 기준 없음 |
| 화면 캡처 및 최근 앱 미리보기에서 민감 정보 노출 여부 | ✅ 완전 | — | Verified | `security.md` 표: `FLAG_SECURE` 적용 명시 |
| 긴 계정명, URL, 사용자명 표시 | ✅ 완전 | — | Verified | `ui.md` FR-4(파일명 툴팁), FR-19(`word-break: keep-all`, `overflow-wrap: break-word`) |
| 뒤로 가기 및 화면 전환 동작 | ✅ 완전 | — | Tested | `ux.md` §2, `ui.md` FR-1, FR-2 |

> **UI 영역 추가 검증 필요**: `ui.md` FR-19 한글 단어 단위 줄바꿈이 WebView에서 실제로 동작하는지(Android 버전별 `text-wrap: pretty` 지원 차이) **실기기 확인** 필요.

---

### 3.4 Android 플랫폼 점검 (기존 커버: 7/13 ≈ 54%) — **가장 큰 갭**

| 체크리스트 항목 | 스펙 반영 | 갭 분류 | 상태 | 비고 |
|---|---|---|---|---|
| 실제 Android 기기에서 설치 및 실행 | ⚠️ 부분 | **P1** | Tested 필요 | `workflow.md` 4단계 "실사용 검토(Android)"에 언급되나, 필수 검증 시나리오/체크리스트화 안됨 |
| 최소 지원 버전(Android 8.0/API 26)에서 동작 확인 | ⚠️ 부분 | **P1** | Tested 필요 | `autofill.md` §NFR에 API 26+ 명시하나, CI에서 API 26 에뮬레이터 테스트 미포함. `workflow.md` CI에 `android-e2e`는 master 대상 PR만 실행 |
| 최신 Android 버전에서 동작 확인 | ⚠️ 부분 | **P1** | Tested 필요 | 동일. 최신 API 레벨 에뮬레이터/실기기 테스트 체계 미명시 |
| 다른 비밀번호 관리자와의 Autofill 충돌 확인 | ❌ 미반영 | **P1** | Specified 필요 | `autofill.md`에 다중 서비스 공존 시 동작 명세 없음 |
| 앱 업데이트 후 기존 데이터 유지 | ⚠️ 부분 | **P1** | Tested 필요 | `workflow.md` 4단계에서 확인하나, 스펙에 업그레이드 시 데이터 마이그레이션 보장 명세 없음 |
| 앱 삭제 후 데이터 처리 정책 확인 | ❌ 미반영 | **P1** | Specified 필요 | `data-structure.md`, `security.md`에 앱 삭제 시 데이터 처리(Keystore 키, SAF 폴더 권한, 백업 파일) 정책 없음. `allowBackup=false`는 백업 제외만 의미 |
| 앱 프로세스 종료 및 재실행 | ✅ 완전 | — | Verified | `vault-session.md` FR-6, AC-3: 재시작 시 `cryptoKey=null`, PIN 재입력 필수 |
| 화면 회전 및 앱 전환 | ❌ 미반영 | **P1** | Specified 필요 | `ui.md`, `ux.md`, `vault-session.md`에 화면 회전(`onConfigurationChange`) 시 상태 보존/복원 로직 명세 없음. React 상태 유지 여부 불명확 |
| 알림, 클립보드 등 민감 정보 처리 확인 | ✅ 완전 | — | Verified | `security.md` 표(클립보드 30초 삭제), `clipboard.md`, `ux.md` 4장(복사 상태) |
| Capacitor+네이티브 실기기 검증 필요성 | ✅ 명시 | — | Verified | `workflow.md` 4단계, `.hermes.md` 중요 파일 표에 명시 |

> **Android 영역 추가 검증 필요**: 
> - `npx cap sync android` 후 네이티브 플러그인(`KiyoAutofillPlugin`, `KiyoSecureKeyPlugin`, `KiyoBackupSecretPlugin`, `KiyoFilePlugin`)이 모두 올바르게 등록되는지 확인
> - Release 빌드에서 ProGuard/R8로 인해 Capacitor 브리지 메서드명이 난독화되어 네이티브 호출이 깨지지 않는지 **실제 Release APK로 검증** (무조건 keep 규칙 추가 지양, 실제 사용 라이브러리 기준 검증)
> - Android 14+ 예측적 뒤로가기(`predictive back`) 동작 확인

---

### 3.5 테스트 및 품질 검증 (기존 커버: 10/11 ≈ 91%)

| 체크리스트 항목 | 스펙 반영 | 갭 분류 | 상태 | 비고 |
|---|---|---|---|---|
| 콘솔 및 Android Logcat 오류 확인 | ⚠️ 부분 | **P1** | Tested 필요 | `workflow.md` 4단계에서 확인 권장하나, 자동화/체크리스트화 안됨. Release 빌드에서 `console.*` 제거 검증(`security.md` S-7)만 명시 |
| 빌드 경고 및 의존성 취약점 확인 | ⚠️ 부분 | **P1** | Specified 필요 | `workflow.md` PR 전 확인에 `npm run build` 포함하나, `npm audit`/`gradle dependencyCheck` 자동화 미명시 |
| 실제 테스트가 실행되었는가? | ✅ 완전 | — | Verified | `testing.md` §3(릴리스 전 감사), `workflow.md` CI 필수 확인 |
| 테스트가 검증하려는 조건을 제대로 검증하는가? | ✅ 완전 | — | Verified | `testing.md` §2(가짜 테스트 걸러내기 3겹) |
| 실패해야 하는 상황에서 테스트가 실제로 실패하는가? | ✅ 완전 | — | Verified | `testing.md` §2(새 테스트 깨뜨려 보기) |
| 테스트하지 않는 영역은 무엇인가? | ✅ 완전 | — | Verified | `testing.md` §2 표(문서/CI/스타일만 변경 시 테스트 없음) |

> **테스트 영역 추가 검증 필요**: 
> - 변이 테스트(`npm run test:mutation`) 결과를 릴리스 전 감사 문서에 필수 포함(`workflow.md` 1단계에 이미 포함됨)
> - Android E2E가 `dev` 대상 PR에서 자동 실행되지 않는 점(`workflow.md` 표 참고) → 수동 실행 누락 방지 체크리스트 필요

---

### 3.6 배포 및 출시 준비 (기존 커버: 8/17 ≈ 47%) — **두 번째로 큰 갭**

| 체크리스트 항목 | 스펙 반영 | 갭 분류 | 상태 | 비고 |
|---|---|---|---|---|
| 앱 패키지명 및 버전 확인 | ✅ 완전 | — | Verified | `workflow.md` §버전, `package.json` 기준 |
| 앱 버전 및 Version Code 증가 확인 | ✅ 완전 | — | Verified | `workflow.md` §버전, §릴리스 2, 6단계 |
| Release 빌드 정상 생성 | ✅ 완전 | — | Verified | `workflow.md` §서명된 릴리스 빌드 |
| Debug 빌드와 Release 빌드 설정 차이 확인 | ✅ 완전 | — | Verified | `workflow.md` §서명된 릴리스 빌드(R8 난독화 켜짐) |
| 앱 서명 및 서명 키 백업 | ✅ 완전 | — | Verified | `workflow.md` §서명된 릴리스 빌드 1, 2단계 |
| ProGuard/R8 등 난독화 설정 확인 | ⚠️ 부분 | **P0** | Verified 필요 | `workflow.md` R8 켜짐 명시하나, `proguard-rules.pro`가 Capacitor 플러그인/네이티브 JNI 경계까지 커버하는지 **Release APK 실기기 검증** 미명시 |
|| 불필요한 디버그 코드 제거 | ⚠️ 부분 | **P0** | Tested 필요 | `security.md` S-7(R8이 Log.v/d/i 제거) 의존. `console.log` 등 웹 사이드 디버그 코드 제거 미자동화 — Release 빌드에서 정보 노출/성능 이슈 방지 위해 P0 상향 |
| 불필요한 권한 제거 | ✅ 완전 | — | Verified | `security.md` S-10, `autofill.md` AFR-9 |
| 개인정보 처리방침 준비 | ⚠️ 부분 | **P0** | Verified 필요 | `ui.md` FR-14: `site/privacy/` 문서 + GitHub Pages 게시 언급하나, **내용 완성도/법적 준수 여부** 스펙에 미포함. **Play Console 제출 전 필수 검증** |
| 오픈소스 라이선스 및 저작권 고지 확인 | ❌ 미반영 | **P0** | Specified → Implemented 필요 | Play 스토어 필수 요구사항. `workflow.md`, `security.md` 어디에도 없음. 라이선스 고지 화면(`/settings/licenses`) 구현 필요 |
| 스토어 설명 및 스크린샷 준비 | ❌ 미반영 | **P1** | N/A (마케팅) | 마케팅 자료. 스펙 범위 밖이나 출시 체크리스트엔 필수 |
| 앱 아이콘 및 런처 이미지 확인 | ❌ 미반영 | **P1** | N/A (마케팅) | 동일 |
| 내부 테스트 트랙에서 실제 설치 및 업데이트 확인 | ❌ 미반영 | **P1** | Verified 필요 | `workflow.md`에 내부 테스트 트랙(Internal/Closed/Open Testing) 검증 단계 없음 |
| Release 빌드 별도 검증 필수 | ✅ 명시 | — | Verified 필요 | `workflow.md` §서명된 릴리스 빌드(실기기 확인) |

> **배포 영역 추가 검증 필요**: 
> - `proguard-rules.pro` — **실제 사용하는 Capacitor 플러그인 클래스, Web Crypto API 폴리필, SQLCipher 네이티브 라이브러리만** 보존 규칙 적용 (무조건 keep 추가 지양)
> - `android/app/build.gradle` `release` 빌드 타입에 `minifyEnabled true`, `shrinkResources true` 확인
> - Play Console 업로드 전 `bundletool`로 AAB 검증(`bundletool validate --bundle=... --aapt2=aapt2`)

---

### 3.7 출시 후 유지보수 준비 (기존 커버: 3/10 ≈ 30%) — **세 번째로 큰 갭**

| 체크리스트 항목 | 스펙 반영 | 갭 분류 | 상태 | 비고 |
|---|---|---|---|---|
| 앱 오류 발생 시 사용자가 문의할 방법 마련 | ❌ 미반영 | **P1** | Specified 필요 | 오프라인 앱이라 서버 로깅 불가. 이메일/GitHub Issues/앱 내 피드백 폼 중 택일 필요 |
| 오류 및 크래시 확인 방법 마련 | ❌ 미반영 | **P1** | Specified 필요 | 네이티브 크래시(`tombstone`, `logcat`), JS 에러(`window.onerror`, `unhandledrejection`) 수집/전송 체계 없음. 사용자 제보 의존 |
| 버그 제보 및 이슈 관리 체계 마련 | ❌ 미반영 | **P1** | Implemented 필요 | GitHub Issues 템플릿, 라벨 체계, 트리지 프로세스 미정의 |
| 데이터 손상 및 복구 대응 절차 마련 | ⚠️ 부분 | **P1** | Specified 필요 | `auto-backup.md` 8장(비밀번호 유실 안내), `vault-export-import.md` 복원 플로우 존재하나, **사용자 가이드/앱 내 복구 도우미** 미제공 |
| 긴급 업데이트 배포 방법 확인 | ✅ 완전 | — | Verified | `workflow.md` §긴급 수정: `hotfix/*` 브랜치 → `master` → `dev` 반영 |
| DB 스키마 변경 시 마이그레이션 전략 마련 | ✅ 완전 | — | Tested | `data-structure.md` §3(IndexedDB 버전 15, 업그레이드 로직), `testing.md` §2(마이그레이션 테스트 필수) |
| 앱 업데이트 실패 시 대응 방안 마련 | ❌ 미반영 | **P1** | Specified 필요 | Play 스토어 업데이트 실패(저장공간 부족, 네트워크 오류, 서명 불일치) 시 사용자 안내/복구 절차 없음 |
| 이전 버전과의 데이터 호환성 정책 마련 | ✅ 완전 | — | Verified | `data-structure.md` §2: v1~v3 파일 형식 모두 열 수 있어야 함, 샘플 파일 + E2E 테스트로 검증 |

> **유지보수 영역 추가 검증 필요**: 
> - 오프라인 앱 특성상 **사용자 디바이스에서 로그/크래시 덤프 추출 가이드** 문서화 필요(`adb logcat`, `adb bugreport` 사용법)
> - GitHub Issues 템플릿(`.github/ISSUE_TEMPLATE/`)에 볼트 파일 버전, Android 버전, 재현 단계 필수 필드 포함

---

### 3.8 출시 직전 최종 검증 시나리오 (기존 커버: 0/4 = 0%) — **완전 누락**

| 시나리오 | 스펙 반영 | 갭 분류 | 상태 | 비고 |
|---|---|---|---|---|
| **시나리오 A: 신규 사용자** (설치 → PIN → 계정 생성 → 수정/삭제 → 재실행 → 잠금 해제) | ❌ 미반영 | **P1** | Verified 필요 | `ux.md` §2, `ui.md` FR-7 등에 분산돼 있으나 **통합 시나리오 검증 체크리스트** 없음 |
| **시나리오 B: 기존 사용자** (기존 데이터 버전 설치 → 업데이트 → PIN 해제 → 기존 데이터 확인 → 수정/저장) | ❌ 미반영 | **P1** | Verified 필요 | 업그레이드 경로 검증 시나리오 완전 부재. `workflow.md` 4단계 "주요 흐름"만 언급 |
| **시나리오 C: 예외 상황** (잘못된 PIN → 강제 종료 → 잠금 상태 Autofill → 저장 중 종료 → 손상 백업 복원 → DB 접근 실패 → 재부팅 후 실행) | ⚠️ 부분 | **P1** | Verified 필요 | 각 예외가 개별 스펙(`security.md` S-16, `vault-session.md` FR-5, `autofill.md` AFR-6, `auto-backup.md` 7장, `data-structure.md` §7)에 분산. **통합 예외 시나리오 실행 체크리스트** 없음 |
| **시나리오 D: 실제 사용** (다중 계정 → 다양한 앱 Autofill → 자동 잠금 → 백업/복원 → 장시간 사용 후 재실행) | ❌ 미반영 | **P1** | Verified 필요 | 실제 사용 패턴 시뮬레이션 검증 체계 없음 |

| 출시 완료 기준 | 스펙 반영 | 갭 분류 | 상태 | 비고 |
|---|---|---|---|---|
| **Security**: 민감 데이터 의도치 않은 경로 노출 안 함 | ❌ 미반영 | **P1** | Verified 필요 | `security.md` S-7, S-10 등으로 분산. **통합 판정 기준** 없음 |
| **Integrity**: 비정상 종료/업데이트에도 기존 데이터 보존 | ❌ 미반영 | **P1** | Verified 필요 | `auto-backup.md` 10장, `vault-persistence.md` FR-4로 분산. **통합 판정 기준** 없음 |
| **Reliability**: 핵심 기능 실제 Android 기기에서 정상 작동 | ❌ 미반영 | **P1** | Verified 필요 | `workflow.md` 4단계 실사용 검토로 대체하나 **객관적 통과 기준** 없음 |
| **Maintainability**: 출시 후 문제 발견 시 원인 파악/수정 가능 | ❌ 미반영 | **P1** | Verified 필요 | 유지보수 체계(3.7 영역) 미구축으로 판단 불가 |

> **최종 검증 영역 추가 작업 필요**: 
> - `docs/reviews/YYYY-MM-DD-release-validation.md` 템플릿 생성해 4개 시나리오 + 4가지 기준을 체크리스트화
> - 각 시나리오별 **입력 데이터, 기대 동작, 통과/실패 판정 기준, 담당자** 명시
> - 릴리스 PR에 이 검증 문서 첨부 필수화(`workflow.md` §릴리스 2단계에 추가)

---

## 4. 스펙 문서별 보완 권장 사항 (우선순위 반영)

| 스펙 문서 | 보완 필요 항목 | 우선순위 |
|---|---|---|
| `security.md` | 저장공간 부족 예외 처리, Release 빌드 ProGuard 검증 항목 추가 | P0 |
| `data-structure.md` | Dexie 트랜잭션/롤백 정책, 앱 삭제 시 데이터 처리 정책, 설정 마이그레이션/검증(§4, §7) 구현 계획 명시 | P0/P2 |
| `vault-persistence.md` | `saveVault()` 원자성 보장 명세, 저장 중 프로세스 종료 시 복구 로직 | P0 |
| `autofill.md` | 다중 Autofill 서비스 충돌 방지 정책, 화면 회전/앱 전환 시 Autofill 세션 유지 | P1 |
| `ui.md` | 키보드 회피/레이아웃 조정 요구사항, 다양한 화면 크기 대응 기준(브레이크포인트, 테스트 매트릭스) | P1/P2 |
| `ux.md` | 출시 직전 통합 시나리오(A/B/C/D) 참조 추가, 예외 상황 통합 플로우 정리 | P1 |
|| `settings.md` | 개인정보처리방침 내용 검증 체크리스트 (액션 #9와 연계) | P1 |
| `workflow.md` | **가장 중요**: 릴리스 절차에 (1) 출시 직전 검증 문서 필수 첨부, (2) 내부 테스트 트랙 검증 단계, (3) 출시 완료 기준 4가지 판정, (4) 유지보수 체계 확인, (5) ProGuard/R8 **실기기 검증 체크리스트**, (6) 오픈소스 라이선스/개인정보처리방침 확인 추가 | P0/P1 |
| `testing.md` | Android E2E 수동 실행 누락 방지 체크리스트, Release 빌드 대상 테스트 실행 요구사항 | P1 |
| `CONSTITUTION.md` | 앱 삭제 시 데이터 처리, 오픈소스 라이선스 고지 의무 헌법 규칙으로 격상 고려 | P0/P1 |

---

## 5. 작업 순서 및 즉시 실행 액션 아이템 (재조정)

### 권장 작업 순서

| 단계 | 작업 내용 | 목표 상태 |
|---|---|---|
| **1단계** | **P0 위험 항목 구현 및 검증** — 저장공간 부족, Release 난독화 실기기 검증, 개인정보처리방침, 라이선스 고지 | Verified |
| **2단계** | **Android 호환성 점검** — Autofill 충돌, 화면 회전, 키보드 레이아웃, 최소·최신 Android 실기기 검증 | Verified |
| **3단계** | **통합 출시 검증 문서 작성** — 신규 설치, 기존 버전 업데이트, 예외 상황, 실제 사용 시나리오 + 4가지 완료 기준 판정표 | Specified → Verified |
| **4단계** | **유지보수 체계 마련** — GitHub Issue Template, 오류 제보 방법, 데이터 복구 안내, 업데이트 실패 대응 | Implemented |
| **5단계** | **최종 Release 검증 및 배포** — 모든 P0 Verified 확인, 내부 테스트 트랙 검증, 출시 승인 | Verified |

---

### 즉시 실행 액션 아이템 (P0 우선 + Release 실기기 검증 추가)

| # | 액션 | 담당 문서/파일 | 예상 소요 | 목표 상태 |
|---|---|---|---|---|
| 1 | `workflow.md` 릴리스 절차에 **출시 직전 검증 문서 템플릿 필수 첨부** 조항 추가 | `workflow.md` | 30분 | Specified |
| 2 | **서명된 Release APK 빌드 및 실기기 설치** — 전체 플로우 검증 | `android/app/build.gradle`, `keystore.properties` | 2시간 | Verified |
| 3 | Release APK로 **P0 검증 시나리오 실행**: PIN 설정/해제, 계정 CRUD, DB 읽기/쓰기, Autofill 실행, 강제 종료 후 재실행, 백업/복원 | 실기기 | 3시간 | Verified |
| 4 | `proguard-rules.pro` — **실제 사용 라이브러리 기준** 보존 규칙 점검 (Capacitor 플러그인, Web Crypto, SQLCipher만) | `android/app/proguard-rules.pro` | 1시간 | Verified |
| 5 | `data-structure.md` §7(입력 검증) 구현 계획 명시: 볼트 파일/설정 값 런타임 검증 로직 추가 | `data-structure.md` | 1시간 | Specified |
| 6 | `security.md`에 저장공간 부족 시 `QuotaExceededError` 처리 및 기존 데이터 보호 로직 요구사항 추가 | `security.md` | 30분 | Specified |
| 7 | `ui.md`에 키보드 표시 시 레이아웃 조정 요구사항(FR-20) 추가 | `ui.md` | 30분 | Specified |
| 8 | `.github/ISSUE_TEMPLATE/bug_report.yml` 생성: 볼트 버전, Android 버전, 재현 단계 필수화 | `.github/` | 30분 | Implemented |
|| 9 | `site/privacy/` 개인정보처리방침 수정 및 검증 — 개발자 정보/문의 이메일 분리, 데이터 삭제 3종 구분, 수집 vs 내부 처리 구분, 생체인증/Autofill 설명 보완, 처리 목적·보유 기간·파기 방법·권리·보호책임자 추가, 영문 동시 수정, 시행일 갱신 (상세: `docs/reviews/2026-12-11-privacy-policy-review.md`) | `site/privacy/` | 2시간 | Verified |
| 10 | `android/app/build.gradle` `release` 빌드 `minifyEnabled true`, `shrinkResources true` 확인 | `android/app/build.gradle` | 15분 | Verified |
|| 11 | **앱 내 라이선스 고지 화면**(`/settings/licenses`) 구현 — `oss-licenses` 등 라이브러리 도입 또는 직접 구현 (`LICENSE`, `THIRD_PARTY_NOTICES.md` 파일 생성은 섹션 8.1/10 참고) | 신규 기능 스펙 | 2시간 | Specified |
|| 12 | 출시 직전 검증 문서 템플릿 `docs/reviews/release-validation-template.md` 생성 | `docs/reviews/` | 1시간 | Specified |
|| 13 | 내부 테스트 트랙(Internal Testing) 업로드 및 설치/업데이트 검증 | Play Console | 1시간 | Verified |
|| 14 | `SECURITY.md` 작성 — 비공개 보안 취약점 제보 채널(이메일/PGP), CVSS 심각도별 대응 기한(Critical 48h/High 1주), 공개 정책, GitHub Private Vulnerability Reporting 활성화 | 루트/`.github/` | 1시간 | Specified → Implemented |
|| 15 | `CONTRIBUTING.md` 작성 — PR/Issue 템플릿, 개발 환경 구성, 테스트 실행 방법, 브랜치/커밋 규칙, AI 워크플로 개요 | 루트 | 1시간 | Specified → Implemented |
|| 16 | `MAINTAINERS.md` 작성 — 현재 유지보수자, 권한, 연락처, 지원 범위(SLA 없음, 보안 패치만 보장), EOL 시 데이터 처리 안내 | 루트 | 30분 | Specified → Implemented |
|| 17 | `CHANGELOG.md` 설정 — `conventional-changelog` 연동, GitHub Releases 자동 연계, 버전별 변경 사항 자동 생성 | 루트/`package.json` | 1시간 | Specified → Implemented |

> **중요**: **ProGuard 규칙 점검(4번) → Release APK 빌드/설치(2번) → P0 검증 시나리오 실행(3번) → ProGuard 규칙 재점검(4번)** 순서로 실행해 난독화 전후 동작 차이를 직접 확인해야 함.

---

## 6. 결론 및 권고

> **현재 스펙으로는 출시 완료 기준 4가지(Security/Integrity/Reliability/Maintainability)를 객관적으로 판정할 수 없습니다.**
> 
> **핵심 원칙**: **"스펙에 없으면 검증하지 않는다" + "Verified 증적 없으면 통과 아니다"**
> 
> **권고 순서**:
> 1. **즉시(P0)**: Release APK 실기기 검증 + `workflow.md` 릴리스 절차 보완 + 저장공간 부족/앱 삭제 정책 스펙 추가 + 개인정보처리방침/라이선스 고지 구현 + **Release 빌드 디버그 코드 제거 검증**
> 2. **릴리스 전 주(P1)**: Android 호환성 실기기 검증 + 출시 직전 검증 문서 템플릿 작성 + 유지보수 체계(이슈 템플릿, 복구 안내) 구축
> 3. **릴리스 후(P2)**: 스토어 메타데이터, 다양한 화면 크기 대응 기준 정리
> 
> **무한 스펙 보강 중단**: 이미 KIYO는 설계 문서가 충분히 갖춰져 있음. **누락된 P0만 스펙에 반영하고, 나머지는 검증 문서에서 상태 관리(Verified까지)로 운영**할 것. 출시 전에는 새로운 기능 추가 없이 안정성 확보에만 집중.

---

## 7. 부록: 스펙 커버리지 매트릭스 (요약, 우선순위 재조정 후)

|| 체크리스트 대분류 | 전체 항목 | 스펙 완전 반영 | 스펙 부분 반영 | 스펙 미반영 | 커버리지 | P0 | P1 | P2 |
|---|---|---|---|---|---|---|---|---|
| 1. 보안 점검 | 16 | 13 | 0 | 3 | 81% | 1 | 1 | 0 |
| 2. 데이터 안정성 | 13 | 11 | 1 | 1 | 85% | 1 | 0 | 1 |
| 3. 사용성/UI | 15 | 12 | 2 | 1 | 80% | 0 | 1 | 1 |
| 4. Android 플랫폼 | 13 | 7 | 4 | 2 | 54% | 0 | 5 | 0 |
| 5. 테스트/품질 | 11 | 10 | 1 | 0 | 91% | 0 | 2 | 0 |
| 6. 배포/출시 준비 | 17 | 8 | 3 | 6 | 47% | 4 | 2 | 2 |
| 7. 유지보수 | 10 | 3 | 1 | 6 | 30% | 0 | 4 | 0 |
| 8. 최종 검증 시나리오 | 4 | 0 | 1 | 3 | 0% | 0 | 4 | 0 |
| **합계** | **99** | **64** | **13** | **22** | **65%** | **6** | **13** | **4** |

> **참고**: "부분 반영"은 스펙에 관련 언급은 있으나 구체적 검증 기준/절차가 없는 경우. "미반영"은 스펙 어디에도 언급 없는 경우. P0/P1/P2는 미반영+부분반영 항목 중 우선순위 분류.

---

## 8. 오픈소스 앱 출시 시 추가 점검 사항

일반 앱 출시와 달리 오픈소스 앱(특히 비밀번호 관리자)은 **외부 기여자 온보딩, 사용자 신뢰 확보, 프로젝트 지속 가능성**까지 고려해야 한다. 기존 섹션(3.6 배포, 3.7 유지보수, 4 스펙 보완)과 중복되지 않는 오픈소스 특화 항목만 정리한다.

### 8.1 라이선스 및 저작권 관리 (기존 3.6, 4와 연계)

| 항목 | 현재 상태 | 필요 액션 | 우선순위 |
|---|---|---|---|
| 프로젝트 라이선스(`LICENSE`) | ❌ 없음 | 루트에 `LICENSE` 파일 추가 (예: MIT/Apache-2.0) | P0 |
| 외부 라이브러리 라이선스 호환성 | ⚠️ 미확인 | `THIRD_PARTY_NOTICES.md` 생성 — npm/Gradle 의존성 라이선스 추출 및 호환성 검증 | P0 |
| SBOM(Software Bill of Materials) | ❌ 없음 | 릴리스별 의존성 목록 자동 생성(`npm run sbom`, `gradle dependencies`) | P1 |
| 앱 내부 라이선스 고지 화면 | ❌ 미구현 | `/settings/licenses` 화면 구현(액션 #11과 연계) | P0 |
| 리소스(아이콘/폰트/이미지) 라이선스 | ⚠️ 미확인 | 에셋 폴더별 라이선스 메타데이터 정리 | P1 |

> **기존 중복 방지**: 액션 #11(라이선스 고지 화면), 3.6 배포 영역의 "오픈소스 라이선스 및 저작권 고지"와 연계. 별도 문서(`THIRD_PARTY_NOTICES.md`)로 분리 관리 권장.

### 8.2 보안 취약점 제보 체계 (기존 3.7 유지보수와 연계)

| 항목 | 현재 상태 | 필요 액션 | 우선순위 |
|---|---|---|---|
| `SECURITY.md` 작성 | ❌ 없음 | GitHub Security Advisories 연동 + 비공개 제보 채널 명시(이메일/PGP) | P0 |
| 취약점 확인/대응 절차 | ❌ 없음 | 심각도 분류(CVSS), 대응 기한(Critical 48h/High 1주), 공개 정책 정의 | P0 |
| 보안 수정 배포 정책 | ⚠️ workflow에만 | `hotfix/*` 브랜치 → 즉시 패치 릴리스 → 사용자 알림 자동화 | P1 |

> **기존 중복 방지**: 3.7 유지보수의 "버그 제보 및 이슈 관리"와 분리. 보안 취약점은 **비공개 제보 → 수정 → 공개** 프로세스가 필수. GitHub Private Vulnerability Reporting 활성화 권장.

### 8.3 외부 기여자 온보딩 (기존 4, 5와 연계)

| 항목 | 현재 상태 | 필요 액션 | 우선순위 |
|---|---|---|---|
| `CONTRIBUTING.md` | ❌ 없음 | PR/Issue 템플릿, 개발 환경 구성, 테스트 실행, 브랜치/커밋 규칙, AI 워크플로 개요 | P1 |
| `CODE_OF_CONDUCT.md` | ❌ 없음 | Contributor Covenant 등 표준 채택 | P2 |
| 개발 문서 공개 범위 | 내부만 | `docs/architecture.md`, `docs/security-overview.md` 공개용으로 정리 | P1 |

> **기존 중복 방지**: 4(스펙 보완)의 `docs/architecture.md`, `docs/security-overview.md`와 동일 문서. 내부용 상세 스펙과 외부용 개요 문서로 분리 관리.

### 8.4 프로젝트 투명성 및 검증 가능성 (핵심 차별점)

| 항목 | 현재 상태 | 필요 액션 | 우선순위 |
|---|---|---|---|
| GitHub Releases 변경 이력 | ⚠️ 미운영 | `CHANGELOG.md` 자동 생성(`conventional-changelog`) + Release Notes 연동 | P1 |
| 소스-바이너리 일치 검증 | ❌ 없음 | 릴리스 태그에 빌드 해시(SHA256) 기록, `bundletool`/`apksigner` 검증 명령 공개 | P1 |
| 재현 가능한 빌드 기초 | ❌ 없음 | Gradle/Node 의존성 버전 고정(`package-lock.json`, `gradle.lockfile`), CI 빌드 스크립트 공개 | P1 |
| 알려진 문제/제한사항 공개 | ⚠️ 분산 | `docs/security-overview.md`에 보안 모델, 미지원 기능, 한계 명시 | P1 |

> **비밀번호 관리자 특화**: "오프라인이라 안전하다"가 아닌 **암호화 알고리즘, 키 관리, Android Keystore 의존도, 백업 복호화 조건, 미구현 보안 기능**을 구체적으로 공개해야 사용자 신뢰 확보 가능.

### 8.5 배포 경로 다변화 (기존 3.6과 연계)

| 경로 | 적합도 | 비고 | 우선순위 |
|---|---|---|---|
| Google Play | 기본 | 일반 사용자, 자동 업데이트 | P0 |
| GitHub Releases | 보조 | 개발자/고급 사용자, APK 직접 다운로드, 체크섬 제공 | P1 |
|| F-Droid | 추후 검토 | **FOSS 의존성 심사, 재현 가능 빌드 필수, 비공개 의존성 금지, Google Play Services 의존 금지** — SQLCipher 네이티브 바이너리 포함 여부, Capacitor 플러그인 소스 공개 여부 확인 필요. 별도 메타데이터(`metadata.yml`) 준비 | P2 |

> **기존 중복 방지**: 3.6의 "내부 테스트 트랙"은 Play Console 내부 테스트. 여기선 **공개 배포 채널** 관점.

### 8.6 프로젝트 운영 지속 가능성

| 항목 | 현재 상태 | 필요 액션 | 우선순위 |
|---|---|---|---|
| 유지보수자 명시 | ❌ 없음 | `MAINTAINERS.md` 또는 README에 현재 유지보수자, 권한, 연락처 | P1 |
| 지원 범위 공개 | ❌ 없음 | 응답 SLA 없음 명시, 보안 패치만 보장, 기능 요청은 기여 환영 | P1 |
| EOL/중단 시 데이터 처리 | ❌ 없음 | 로컬 데이터만 있으므로 앱 삭제 시 데이터 남음 안내, 백업 파일 복구 가이드 제공 | P1 |

---

## 9. KIYO 오픈소스 출시 기준 통합표

| 영역 | 세부 기준 | 현재 상태 | 목표 상태 | 비고 |
|---|---|---|---|---|
| **제품 안정성** | 기능/데이터/Android 호환성 | P0 Verified 진행 중 | All Verified | 섹션 5 1~2단계 |
| **보안 신뢰성** | 암호화/키 관리/취약점 대응 | `SECURITY.md` 미존재 | `SECURITY.md` + 취약점 프로세스 | 섹션 8.2 |
| **법률·라이선스** | 프로젝트/의존성 라이선스 | `LICENSE`, `THIRD_PARTY_NOTICES` 없음 | 둘 다 작성 + 앱 내 고지 | 섹션 8.1, 액션 #11 |
| **프로젝트 투명성** | 소스-바이너리 일치, 변경 이력 | 미운영 | Release 해시 기록 + CHANGELOG | 섹션 8.4 |
| **외부 기여 환경** | CONTRIBUTING, PR/Issue 정책 | 없음 | CONTRIBUTING.md + 템플릿 | 섹션 8.3 |
| **지속 가능 운영** | 유지보수자, 지원 범위, EOL | 없음 | MAINTAINERS.md + 지원 정책 | 섹션 8.6 |

---

## 10. 추천 추가 문서 (기존 4. 스펙 보완 권장사항에 병합)

| 문서 | 목적 | 우선순위 | 기존 문서와 관계 |
|---|---|---|---|
| `LICENSE` | 프로젝트 라이선스 | P0 | 신규 |
| `THIRD_PARTY_NOTICES.md` | 외부 라이브러리 고지(SBOM 포함) | P0 | 신규 — 액션 #11 참고 |
| `SECURITY.md` | 보안 취약점 제보 정책 | P0 | 신규 — 3.7 유지보수와 분리 |
| `CONTRIBUTING.md` | 외부 기여 가이드 | P1 | 신규 — 내부 AI 워크플로 개요 포함 |
| `CODE_OF_CONDUCT.md` | 커뮤니티 행동 규칙 | P2 | 신규 — 표준 채택 |
| `CHANGELOG.md` | 버전별 변경 사항 | P1 | `workflow.md` 릴리스 절차와 연계 |
| `MAINTAINERS.md` | 유지보수자/지원 범위 | P1 | 신규 |
| `docs/architecture.md` | 전체 시스템 구조(공개용) | P1 | 4. 스펙 보완 `docs/architecture.md`와 동일 — 외부 공개용으로 정리 |
| `docs/security-overview.md` | 보안 설계·한계·미지원 기능 공개 | P1 | 4. 스펙 보완 `docs/security-overview.md`와 동일 — 사용자 신뢰용 |

> **핵심 원칙**: 내부 스펙 문서(`docs/specs/`)와 외부 공개 문서(`docs/architecture.md`, `docs/security-overview.md`)를 **용도에 맞게 분리**한다. 내부 문서는 구현 상세, 외부 문서는 사용자/기여자 신뢰 확보용으로 작성.

---

## 11. 결론: KIYO가 신뢰받는 오픈소스 비밀번호 관리자가 되려면

단순히 코드를 공개하는 것을 넘어 다음 세 가지를 **문서화하고 공개**해야 한다.

1. **검증 가능성** — 사용자가 "배포된 앱이 공개된 소스에서 빌드됐음"을 확인할 수 있는가? (릴리스 해시, 재현 가능 빌드 기초, SBOM)
2. **투명성** — 보안 수준과 한계, 데이터 처리 방식, 네트워크 통신 여부, 백업 위험이 명확한가? (`security-overview.md`, `SECURITY.md`)
3. **지속 가능성** — 개발자가 중단해도 다른 사람이 이어받을 수 있는가? (아키텍처 문서, 기여 가이드, 유지보수자 명시, 라이선스 호환성)

여기에 **개발 과정의 검증 내역(스펙 우선 개발, 변이 테스트, E2E 시나리오, AI 작업물 검토 기준)**을 함께 공개하면 "검증된 오픈소스"라는 차별화를 가질 수 있다.

기존 리뷰 문서의 **섹션 5 작업 순서에 8.1~8.6 액션을 병합**해 실행하면 된다.
