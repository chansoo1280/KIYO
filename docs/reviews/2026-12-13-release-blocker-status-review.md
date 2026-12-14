# KIYO 출시 차단(P0) 항목 현황 리뷰

**작성일**: 2026-12-13
**기준**: `dev` 브랜치 `5d597e5a` (계정 목록 가상화 병합 직후)
**대상**: [`2026-12-11-release-readiness-gap-review.md`](./2026-12-11-release-readiness-gap-review.md)의 P0 5개 항목
**방법**: 코드·설정·커밋 기록만 읽음. 실기기나 Release APK로 실행해 보지는 않음.

## 결론

P0 5개 모두 아직 **Verified 아님**. 그중 디버그 코드(5)와 개인정보처리방침 앱 연결(4)은 거의 정리돼 있고 남은 일이 작음. 12월 11일 리뷰 이후 이 5개를 손댄 커밋은 없음 (`git log --since=2026-12-11` 기준, `proguard-rules.pro`, `build.gradle`, `site/`, `LICENSE` 변경 없음).

| # | 항목 | 12/11 리뷰 상태 | 지금 상태 | 남은 일 크기 |
|---|---|---|---|---|
| 1 | 저장공간 부족 처리 | Specified 필요 | 부분 구현, 미검증 | 중 |
| 2 | Release 빌드 난독화 검증 | Verified 필요 | 설정은 됨, 실기기 검증 기록 없음 | 중 (실기기 작업) |
| 3 | 오픈소스 라이선스 고지 | Specified → Implemented 필요 | 프로젝트 `LICENSE`만 있음 | 중 |
| 4 | 개인정보처리방침 | Verified 필요 | 앱 링크 있음, 본문은 12/3 그대로 | 소~중 |
| 5 | 디버그 코드 제거 | Tested 필요 | 대부분 Release에서 안 보임, 1곳 정리 필요 | 소 |

---

## 1. 저장공간 부족 처리 — 부분 구현

**있는 것**
- `src/utils/mapError.ts:78` — `QuotaExceededError`를 "저장 공간이 부족합니다."로 바꿔 보여 줌.
- `src/store/accountStore.ts:53` 이하 — 저장 실패 시 `syncStatus: "failed"`와 `retrySave()`가 있어 다시 저장할 수 있음.
- `src/database/fileTable.ts:73` `upsertFileRecord` — 볼트 전체를 레코드 하나로 `db.files.put()` 함. IndexedDB 쓰기는 원자적이라 실패해도 이전 레코드는 남음.

**빈 곳**
- `FileStorageError.storageQuotaExceeded()` (`src/database/fileStorage.error.ts:233`)와 `STORAGE_QUOTA_EXCEEDED` 코드는 정의만 있고 던지는 곳이 없음.
- 자동 백업 쓰기(`android/.../capacitor/KiyoFilePlugin.kt` `writeToUri`)는 공간 부족도 일반 `WRITE_FAILED`로 돌려줌. 회전(`prev1`/`prev2` 복사) 도중 실패하면 어느 세대가 남는지 정의 없음.
- 계정 추가는 메모리 상태를 먼저 바꾸고 저장함(`accountStore.ts:60`). 저장 실패 후 사용자가 재시도하지 않고 앱을 닫으면 그 변경은 사라지는데, 화면에서 이것이 분명히 안내되는지 확인 필요.
- 테스트는 오류 메시지를 흉내 낸 것뿐임 (`AccountEdit/index.test.tsx:92`, `CreateVaultPage.test.tsx:128`). 실제 `QuotaExceededError`를 내는 테스트 없음.
- 12/11 리뷰가 권장한 `security.md` 요구사항 추가가 안 됨 (`docs/specs/`에 저장공간 부족 항목 없음).

**할 일**: `security.md`에 요구사항 한 줄 추가, `QuotaExceededError`를 `storageQuotaExceeded()`로 감싸 던지기, 백업 쓰기에서 공간 부족을 따로 구분, Dexie 쓰기 실패를 흉내 내는 단위 테스트 1개.

## 2. Release 빌드 난독화 검증 — 설정 완료, 검증 기록 없음

**있는 것**
- `android/app/build.gradle:62-65` — `release`에 `minifyEnabled true`, `shrinkResources true`, `proguard-android-optimize.txt` 적용.
- `android/app/proguard-rules.pro` — SQLCipher(`net.zetetic.database.**`) keep, `Log.v/d/i` 제거.

**빈 곳**
- 자체 Capacitor 플러그인(`KiyoAutofillPlugin`, `KiyoSecureKeyPlugin`, `KiyoBackupSecretPlugin`, `KiyoFilePlugin`, `KiyoClipboardPlugin`)에 대한 keep 규칙이 없음. Capacitor 라이브러리 자체 규칙과 매니페스트 등록에 기대는 구조인데, 이게 충분한지는 Release APK로 확인해야 알 수 있음.
- 서명된 Release APK를 실기기에서 돌린 기록(로그, 스크린샷, 리뷰 문서)이 저장소에 없음.

**할 일**: 서명된 Release APK 설치 → PIN 설정/해제, 계정 추가·수정·삭제, 자동완성, 백업 폴더 선택·자동 백업, 생체 인증을 한 번씩 실행. 네이티브 호출 실패가 보이면 그 플러그인만 keep 추가.

## 3. 오픈소스 라이선스 고지 — 일부만

**있는 것**
- 루트 `LICENSE` (MIT, `d455ef85`, 2026-12-03 추가). 12/11 리뷰 8.1의 "LICENSE ❌ 없음"은 잘못된 기록.

**빈 곳**
- `THIRD_PARTY_NOTICES.md` 없음.
- 앱 안에 라이선스 고지 화면이나 링크 없음 (`src/`에 license 관련 코드 0건).
- 고지 대상: npm 런타임 의존성 13개 + Android 라이브러리(AndroidX appcompat·autofill·biometric·datastore 등, Capacitor, SQLCipher).

**할 일**: 의존성 라이선스 목록을 뽑아 `THIRD_PARTY_NOTICES.md` 생성, 설정 > 앱 정보(`src/pages/Settings/AppInfo.tsx`)에 고지 링크 또는 화면 추가. Android 쪽은 `oss-licenses-plugin` 도입 또는 수동 목록 중 택1.

## 4. 개인정보처리방침 — 앱 연결 완료, 본문 수정 미반영

**있는 것**
- `site/privacy/index.html` (한·영, 시행일 2026-12-03).
- 앱 연결: `src/pages/Settings/AppInfo.tsx:53-58`에 `https://chansoo1280.github.io/KIYO/privacy/` 링크.

**빈 곳**
- [`2026-12-11-privacy-policy-review.md`](./2026-12-11-privacy-policy-review.md)의 핵심 수정 5가지(수집 vs 기기 내 처리 구분, 삭제 방법 구분, 생체 인증·자동완성 설명 등)가 본문에 반영되지 않음. `site/privacy/`는 12/3 이후 변경 없음.
- 게시된 페이지가 지금 열리는지는 이 리뷰에서 확인하지 못함.

**할 일**: privacy-policy-review의 수정안을 한·영 양쪽에 반영하고 시행일 갱신. Play Console 앱 콘텐츠 > 개인정보처리방침 URL과 앱 링크가 같은 주소인지 확인.

## 5. 디버그 코드 제거 — 거의 됨

**있는 것**
- 네이티브: `Log.v/d/i`는 R8이 제거(`proguard-rules.pro`). `Log.w/e` 102곳은 의도적으로 남김.
- 웹: `capacitor.config.ts`에 `loggingBehavior` 설정이 없어 Capacitor 기본값(디버그 빌드에서만 콘솔을 logcat으로 전달)이 적용됨. WebView 원격 디버깅도 기본값이라 Release에서 꺼짐.

**빈 곳**
- `src/`의 `console.log/warn/error` 62곳 중 개발 모드(`import.meta.env.DEV`)로 감싼 건 3곳.
- `src/database/fileTable.ts:198` — 볼트 파일명을 찍는 `console.log`가 개발 모드 조건 없이 남아 있음.
- `src/persistence/vaultPersistence.ts`의 `[saveVault]`, `[autoBackup]` 경고도 조건 없음 (계정 값은 없음).
- Release 빌드에서 콘솔이 실제로 logcat에 안 나오는지 확인한 기록 없음.

**할 일**: `fileTable.ts:198`을 `DEV` 조건으로 감싸거나 삭제. Release APK로 2번 검증할 때 `adb logcat`에 `Capacitor/Console` 줄이 없는지 같이 확인. 필요하면 `vite.config.ts` 빌드에서 `console.log/debug` 제거 옵션 추가.

---

## 권장 순서

1. 5번 한 줄 정리 + 4번 본문 수정 (코드 작업 작음)
2. 1번 요구사항·오류 코드·테스트
3. 3번 고지 파일과 앱 링크
4. 서명된 Release APK로 2번 검증 (1·5번 동작도 함께 확인)
5. 새 빌드를 비공개 테스트 트랙에 올린 뒤 프로덕션 액세스 신청
