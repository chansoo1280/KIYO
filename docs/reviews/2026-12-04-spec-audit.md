# 스펙 문서 점검

- 일시: 2026-12-04
- 기준: `dev` bb8c43c (PR 84 병합 직후)
- 범위: `CONSTITUTION.md`, `.specify/memory/constitution.md`, `docs/specs/*.md` 15개. spec-kit `docs/specs/NNN-*/` 폴더는 아직 없음.

## 1. 필수 스펙 존재 여부 (헌법 §10)

security.md, data-structure.md, ux.md, testing.md, workflow.md 다섯 개 모두 있음. `.specify/memory/constitution.md`는 루트 헌법을 가리키는 포인터로 유지되고 있고, spec-kit 폴더 위치(`docs/specs/NNN-<기능>/`)도 헌법 §11, 포인터, workflow.md가 같게 말함.

## 2. 코드와 다른 곳 (심각도순)

### 높음
| # | 위치 | 스펙 내용 | 실제 코드 |
|---|---|---|---|
| H1 | security.md:77 (S-11) | 내보내기는 PIN 재입력 없이 한다 | 암호화 내보내기는 PIN을 입력해야 함. `DataSection.tsx:102` "핀번호를 입력하세요", `backupDataFile(fileName, pin?)`은 입력한 PIN으로 새로 암호화(`vaultPersistence.ts:326`). vault-export-import.md:38, 86도 "PIN 선택"이라고 해 security.md와 서로 다름 |
| H2 | vault-export-import.md:87 | 같은 이름 가져오기는 확인 후 덮어쓰기 | 덮어쓰지 않고 `foo(1).json`으로 새 이름을 붙임(`fileTable.ts:110` `resolveFileName`). auto-backup.md 7장 4번은 코드와 맞음 |
| H3 | auto-backup.md:222 | 계정 목록 "동기화됨"은 자동완성 동기화 상태 | `accountStore.syncStatus`는 볼트 저장 상태(`accountStore.ts:55-65`). ux.md:52는 "저장 상태"라고 해 두 스펙이 서로 다름 |

### 중간
| # | 위치 | 내용 |
|---|---|---|
| M1 | security.md:54 | `closeDataFile`이 "lockVault에 더해" 처리한다고 했지만 클립보드는 지우지 않음(`vaultPersistence.ts:223-234`, lockVault 호출 없음) |
| M2 | account-crud.md:182, template-crud.md:166, vault-metadata.md:89, settings.md:115 | "값 검증 스키마 도입: 결정 완료"라고 적었지만 검증 스키마는 없음(zod 등 없음). 결정만 있고 구현 안 된 계획 |
| M3 | settings.md:114 | "설정 마이그레이션 기본 지원"이라고 했지만 `settingsStore.ts` persist에 `version`/`migrate` 없음 |
| M4 | autofill.md:40, 215 | DB_KEY를 `kiyo_master_key`로 감싼다고 함. 지금은 `kiyo_master_key_N`(구버전만 `kiyo_master_key`), security.md:38과 다름 |
| M5 | vault-export-import.md:93, vault-session.md:128 | security.md의 "FR-7", "FR-4"를 가리키지만 security.md는 S-1~S-13 번호를 씀(옛 .hermes 번호) |

### 낮음
- testing.md:11 웹 E2E가 "`test` 잡"에서 돈다고 했지만 실제는 별도 `e2e-web` 잡(`ci.yml:38`). workflow.md:10과도 다름
- testing.md:70 감사 결과 파일명 `YYYY-MM-DD-test-audit.md` 규칙과 실제 `docs/reviews/2026-12-04-mutation-audit.md`가 다름
- workflow.md:117 "0.1.0을 잇는 PR을 한 번 병합하면" 안내는 PR #81 병합(2026-12-04)으로 끝난 일
- autofill.md:6 연계 스펙에 security.md가 두 번(React/Android) 나옴. template-crud.md:13 "헌법(speckit-constitution)"은 옛 이름
- ux.md 2장 경로표에 개발용 `/autofill-test` 없음(개발 빌드 전용이면 그렇게 적으면 됨)

## 3. 스펙끼리, 헌법과 어긋난 곳

- **헌법 §7(CONSTITUTION.md:143)**: spec-kit 대상이 "새 기능과 사용자에게 보이는 동작 변경"뿐. workflow.md:23은 "보안·저장 형식 변경"도 필수로 넣음. 헌법에 이 항목을 더해야 맞음(중간)
- 헌법 §2 테스트 행에 Vitest/Playwright만 있고 Android 테스트(JUnit, UI Automator), Stryker가 없음. testing.md가 기준이라 문제는 작음(낮음)
- H1(내보내기 PIN), H3(동기화됨 의미)는 스펙끼리도 어긋남

## 4. 스펙 안에 섞인 구현 방법(How)

스펙은 무엇을 하는지(동작)만 적고, 어떻게 구현할지(접근 방식, 단계, 기술 설계)는 `docs/plans`에 둔다. "Open Questions", "추후 논의"는 그대로 둔다.

| 위치 | 내용 | 권장 |
|---|---|---|
| ui.md:9-23 "작성 당시 상태", FR-1.1·1.2·3.1·3.2·5.1 (39-110) | "인라인 `<header>` 대신 `PageHeader`를 쓴다", "`<article role=\"button\">`을 `<button>`으로 교체하고 핸들러를 제거한다" 등 리팩터링 작업 지시. 기준 시점 표는 작업 출발점 | 동작 요구(키보드 조작, 포커스 표시, 전체 파일명 노출)만 스펙에 남기고, 컴포넌트 교체 지시와 출발점 표는 docs/plans로. FR-3.1은 아직 미구현(`Accounts/index.tsx:263-265`가 여전히 `role="button"`) |
| autofill.md:224-235 "구현-스펙 차이점 (구현 전 확인 필요)" | `AutofillSyncManager` 추출, 추상화 도입 여부 같은 구현 작업 추적표(모두 해결됨) | 표 삭제. autofill.md:3 "상태: Draft"도 삭제 |
| vault-persistence.md:70 | "Store–FileStorage 순환 의존 제거를 위해", "어떻게는 Plan/Tasks 단계에서" | 리팩터링 목적 문구 삭제, 계약만 유지 |
| template-crud.md:13 | "(Store–FileStorage 순환 의존 제거 ...)" | 같은 이유로 삭제 |

auto-backup.md는 함수 이름과 처리 순서까지 적었지만 지금 코드의 동작 설명이라 계획은 아니다. 다만 4번 줄 "이 PR에서 구현했다"는 현재형으로 고치는 게 좋다.

## 5. 스펙이 더 있으면 좋은 기능

| 기능 | 이유 |
|---|---|
| 생체인증 잠금 해제 | 등록·해제·무효화·PIN 변경 시 깨짐(security.md:88 알려진 문제)이 security.md·결정 0002에 흩어져 있음 |
| 볼트 목록·생성·이름 변경·삭제(다중 볼트) | 이름 변경은 docs/plans/2026-12-04-vault-rename.md(상태 "구현 대기")에만 있고 이미 구현됨. vault-session.md는 생성/잠금 중심 |
| 클립보드 | 30초 삭제, 민감 표시, 잠글 때 삭제, 닫을 때는 안 지움(M1)이 security/ux/결정 0004에 흩어져 있음 |
| 비밀번호 생성기 | 규칙(길이, 문자 종류)이 스펙에 없음 |
| 계정 검색·정렬·웹사이트 프리셋 | 프리셋→패키지 이름 매핑은 자동완성 매칭에 직접 영향 |

## 6. 문서 밖에서 본 코드 문제 (참고)

- `Accounts/index.tsx:203-206` 저장 실패 줄의 "다시 시도"가 저장이 아니라 `syncToAutofill`을 부름. 그리고 저장 상태 줄은 자동백업이 켜져 있을 때만 보임
- `KeystoreManager.kt:26,76` `kiyo_index_key` 별칭과 `getOrCreateIndexKey()`는 아무도 안 씀(실제 인덱스 키는 `kiyo_index_master_key`). 헌법 §5 허용 목록 밖 별칭이라 지우는 게 깔끔
- 잠가도 계정·템플릿 store는 메모리에 남음(vault-session.md:122 결정). security.md 5장에는 이 사실이 없음

## 7. 처리 결과 (같은 PR)

| 지적 | 처리 |
|---|---|
| H1 내보내기 PIN | 문서를 코드에 맞춤(security.md S-11, vault-export-import.md) |
| H2 같은 이름 가져오기 | 문서를 코드에 맞춤(번호 붙여 새 볼트) |
| H3 "동기화됨" | 코드 수정: 문구를 "자동 백업"으로, "자동 백업됨"은 백업 성공 때만, "다시 시도"는 저장을 다시 함. ux.md, auto-backup.md 갱신. ux.md 원칙 2 삭제(4장 상태 표시와 중복) |
| M1 닫을 때 클립보드 | 코드 수정: `closeDataFile`도 클립보드를 지움 |
| M2 검증 스키마 | data-structure.md 7장 "입력 검증(미구현)"으로 모으고 security.md S-14 추가 |
| M3 설정 마이그레이션 | data-structure.md 4장에 미구현으로 표시 |
| M4 Autofill 키 이름 | security.md 3.1 키 세대 규칙 추가, autofill.md 수정 |
| M5 옛 FR 번호 | S-11, S-4로 수정 |
| 헌법 §7 | 보안·저장 형식 변경을 spec-kit 대상에 추가(1.3.1) |
| interface.md | 구현 지시를 docs/plans/2026-12-04-interface-directives.md로 옮기고 ui.md로 이름 변경, ux.md와 겹치는 범위 밖 항목 정리 |
| 낮음 항목, autofill.md 추적표 등 | 문서 정리 |
| 헌법 §2 테스트 도구 | 그대로(testing.md가 기준) |
| 스펙이 더 필요한 기능(5장) | biometric-unlock.md, vault-management.md, clipboard.md, password-generator.md, account-search.md 추가. TOTP는 보류 |
