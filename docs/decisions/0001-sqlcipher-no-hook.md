# 0001. SQLCipher hook 미사용

- 상태: 유효
- 관련 코드: `AutofillDatabaseHelper.kt`, `AutofillIndexDatabaseHelper.kt`

## 상황
Autofill DB(`kiyo_autofill.db`)와 인덱스 DB(`kiyo_autofill_index.db`)는 `net.zetetic:sqlcipher-android:4.6.1`로 연다.

## 결정
- `SQLiteDatabase.openOrCreateDatabase`는 hook 없는 4-인자 시그니처로 호출한다. `SQLiteDatabaseHook`은 쓰지 않는다.
- `cipher_memory_security` PRAGMA는 설정하지 않는다.
- 로그의 `mlock ENOMEM` 오류는 무시한다.

## 이유
- hook의 `preKey`/`postKey`가 JNI critical section에 재진입해 데드락이 난다.
- SQLCipher 4.6.1에서 `cipher_memory_security`는 빌드 시점에 고정되어 런타임 PRAGMA가 효과가 없다.
- `mlock ENOMEM`은 SQLCipher 쪽에서 "DB는 정상 동작한다"고 밝힌 비치명적 경고다.

위 세 가지는 SQLCipher 저장소의 Issue #48에서 다뤄진 내용이다. KIYO 저장소의 #48(PR "Develop")과는 무관하다. 정확한 URL은 기록되어 있지 않아 확인이 필요하다.

## 대안
- hook으로 PRAGMA를 설정: 데드락 때문에 불가.
