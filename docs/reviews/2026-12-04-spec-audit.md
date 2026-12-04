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

## 4. 스펙 안에 섞인 계획성 내용

`docs/specs`는 현재 동작을 적는 곳인데 아래는 계획이나 작성 과정 기록이다.

| 위치 | 내용 | 권장 |
|---|---|---|
| autofill.md:3 "상태: Draft", 224 "구현-스펙 차이점 (구현 전 확인 필요)" | 다 해결된 작업 추적표 | 표 삭제, 상태 줄 삭제 |
| interface.md:9 "작성 당시 상태", 141-143 "미정, 구현 단계에서 결정" | 결정 안 된 구현 선택지 | 지금 코드대로 정리하거나 docs/plans로 이동 |
| account-crud.md:131, vault-metadata.md:59 "추후 논의" | 향후 작업 | 삭제 또는 이슈로 |
| 위 M2·M3 "결정 완료: 도입" 4건 | 구현 안 된 결정 | 구현하거나 docs/plans·이슈로 옮기고 스펙에서 뺌 |
| account-crud/settings/vault-*/interface의 "범위 밖" 절 "실제 구현이 존재하더라도 '나중에 구현 예정'으로 명시한다" (예: account-crud.md:124) | 옛 템플릿 문구 | 문구 삭제 |
| 옛 형식 스펙 9개의 "Open Questions" 절 | 대부분 "결정 완료"로 채운 회의 기록 | 결정은 본문에 녹이고 절 삭제 |
| auto-backup.md:4 "이 PR에서 구현했다", 250 "변경 이력" 10장 | PR 기준 작업 기록 | 4번 줄은 현재형으로, 10장은 git 기록이나 docs/decisions로 옮기는 것 고려(유지해도 해는 없음) |

## 5. 스펙이 더 있으면 좋은 기능

| 기능 | 이유 |
|---|---|
| 생체인증 잠금 해제 | 등록·해제·무효화·PIN 변경 시 깨짐(security.md:88 알려진 문제)이 security.md·결정 0002에 흩어져 있음 |
| 볼트 목록·생성·이름 변경·삭제(다중 볼트) | 이름 변경은 docs/plans/2026-12-04-vault-rename.md(상태 "구현 대기")에만 있고 이미 구현됨. vault-session.md는 생성/잠금 중심 |
| 클립보드 | 30초 삭제, 민감 표시, 잠글 때 삭제, 닫을 때는 안 지움(M1)이 security/ux/결정 0004에 흩어져 있음 |
| 비밀번호 생성기 | 규칙(길이, 문자 종류)이 스펙에 없음 |
| 계정 검색·정렬·웹사이트 프리셋 | 프리셋→패키지 이름 매핑은 자동완성 매칭에 직접 영향 |
| TOTP 필드 | 필드 타입은 있지만 코드 생성 기능은 없음. "비밀키 저장만"인지 스펙으로 못 박을 필요 |

## 6. 문서 밖에서 본 코드 문제 (참고)

- `Accounts/index.tsx:203-206` 저장 실패 줄의 "다시 시도"가 저장이 아니라 `syncToAutofill`을 부름. 그리고 저장 상태 줄은 자동백업이 켜져 있을 때만 보임
- `KeystoreManager.kt:26,76` `kiyo_index_key` 별칭과 `getOrCreateIndexKey()`는 아무도 안 씀(실제 인덱스 키는 `kiyo_index_master_key`). 헌법 §5 허용 목록 밖 별칭이라 지우는 게 깔끔
- 잠가도 계정·템플릿 store는 메모리에 남음(vault-session.md:122 결정). security.md 5장에는 이 사실이 없음
