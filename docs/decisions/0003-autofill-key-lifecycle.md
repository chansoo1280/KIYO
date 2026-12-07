# 0003. Autofill 키 수명과 보안 상태 전환

- 상태: 유효
- 관련 코드: `KeystoreManager.kt`, `DatabaseKeyManager.kt`, `AutofillSyncManager.kt`, `KiyoAutofillPlugin.kt`, `KiyoAutofillService.kt`, `AutofillRepository.kt`
- 관련 문서: `docs/plans/2026-08-28-autofill-matching-layer.md`

## 키 구성
| 키 | Keystore alias | 인증 | 보호 대상 |
| --- | --- | --- | --- |
| DB_KEY | `kiyo_master_key`(구버전) 또는 `kiyo_master_key_N` | 잠금화면이 있으면 필요 | Autofill DB(계정, 비밀번호) |
| INDEX_KEY | `kiyo_index_master_key` | 불필요 | 인덱스 DB(account_id, domain, package_names만) |

현재 alias는 DataStore의 `current_master_key_alias`가 가리킨다. 없으면 구버전 `kiyo_master_key`가 있으면 그것을, 없으면 `kiyo_master_key_1`을 쓴다. 이 조회는 커밋하지 않고, 실제로 키를 쓸 때 커밋한다.

## 결정과 이유
1. **캐시 없음.** `KeystoreManager`와 `KiyoAutofillService`는 매 요청마다 alias 포인터 → 마스터 키 → DB_KEY를 다시 읽고 repository를 만든 뒤 반드시 닫는다. 메인 앱이 재래핑·리셋해도 서비스가 낡은 키를 쓸 구조적 가능성이 없다.
2. **무효화 예외를 삼키지 않는다.** `KeyPermanentlyInvalidatedException`을 같은 alias로 재생성해 덮으면 래핑 검증이 AEADBadTag로 반드시 깨진다. 판정과 복구는 `DatabaseKeyManager`가 한다.
3. **2단계 fill.** 1단계는 비인증 INDEX_KEY로 인덱스 DB만 열어 매칭하므로 인증 프롬프트가 뜨지 않는다. 매칭된 계정이 있을 때만 DB_KEY로 메인 DB를 연다. 인덱스 DB에는 자격증명이 없다.
4. **보안 업그레이드(잠금화면이 새로 생김).** 현재 키가 인증 불필요이면 원자적으로 재래핑한다: 현재 키로 복호화 → 다음 인덱스 alias로 인증 필요 키 생성 → 재암호화 → 새 블롭과 새 포인터를 함께 커밋 → 그 뒤 옛 alias 삭제. 중간에 `UserNotAuthenticatedException`이 나면 커밋하지 않고 옛 키를 유지한 채 인증 프롬프트 경로로 넘긴다. 다음 동기화 때 완료된다.
5. **보안 다운그레이드(잠금화면 제거) / 키 무효화.** 인증 필요 키가 쓸 수 없게 되므로 마스터 키, DB_KEY, SQLCipher DB 파일을 모두 지운다. Autofill DB는 React 볼트에서 파생된 데이터라 다음 동기화에서 다시 만들 수 있다. 첫 시도는 플래그만 남기고, 사용자가 다시 누르면 리셋 후 재동기화한다. 리셋 뒤에는 옛 키로 열린 repository를 닫고 캐시를 비운다(열린 커넥션이 지워진 파일을 가리켜 readonly 오류가 나는 것을 막음).
6. **인증 유효시간.** 릴리스는 30분. 디버그 빌드는 계측 테스트(동기화 → 대기 → fill)에서 만료되지 않게 300초이며, 테스트가 더 짧게 바꿀 수 있다. 인증 필요 키는 보안 잠금화면이 있을 때만 만들 수 있다(없으면 `IllegalStateException`).
7. **인증 화면 실행.** `AutofillAuthActivity`를 직접 띄우며 `FLAG_ACTIVITY_NEW_TASK`를 쓰지 않는다. 새 태스크로 뜨면 `ActivityResultLauncher`에 결과가 전달되지 않는다.
8. **로그.** 손상 행 로그에 `packageNames`를 남기지 않는다. 어떤 앱을 쓰는지는 도메인보다 민감할 수 있다.
