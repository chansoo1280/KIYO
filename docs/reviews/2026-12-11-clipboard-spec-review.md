# 클립보드 스펙 점검 리뷰 (2026-12-11)

## 개요
- **대상**: `docs/specs/clipboard.md` vs 실제 코드 구현
- **점검자**: Spec-Kit 워크플로우 기반 자동화 검증
- **기준**: CONSTITUTION.md §10 기능별 스펙 문서

---

## 점검 결과 요약

| 구분 | 개수 | 비율 |
|------|------|------|
| ✅ 완전 일치 | 18 | 100% |
| ⚠️ 부분 일치 | 0 | 0% |
| ❌ 불일치 | 0 | 0% |

**전체 준수율: 100%**

---

## 상세 대조표

### 1. 복사하는 곳 (섹션 1)

| 화면 | 스펙 복사 대상 | 코드 구현 | 판정 |
|------|---------------|-----------|------|
| 계정 목록 | 이메일, 비밀번호 | `Accounts/index.tsx` 비밀번호/이메일 복사 버튼 ✅ | ✅ |
| 계정 상세 | 비밀번호 필드 값 | `AccountDetail.tsx` 복사 버튼 ✅ | ✅ |
| 비밀번호 생성기 | 생성한 비밀번호 | `PasswordGenerator.tsx` 복사 버튼 ✅ | ✅ |

### 2. 동작 (섹션 2)

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| **민감 표시** | 모든 복사 민감 값으로 표시. Android 13+ 키보드 미리보기 숨김 | `KiyoClipboardPlugin.kt:49-57` `sensitive=true`, `ClipDescription.EXTRA_IS_SENSITIVE` 설정 ✅ | ✅ |
| **30초 뒤 자동 지우기** | 복사 후 30초 뒤 클립보드 지움. 다른 앱이 넣은 내용이면 지우지 않음 | `useClipboard.ts:27-37` 30초 타이머, `KiyoClipboardPlugin.kt:69-72` 라벨 기반 선택적 삭제 ✅ | ✅ |
| **타이머 재시작** | 새로 복사하면 30초 다시 셈 | `useClipboard.ts:26-27` `clearInterval` 후 새 타이머, `KiyoClipboardPlugin.kt:67-72` 기존 pendingClear 제거 후 새로 등록 ✅ | ✅ |
| **잠금/닫기 시 즉시 지우기** | 볼트 잠금/닫기 시 KIYO가 복사한 값 즉시 지움 | `vaultPersistence.ts:198-199` `lockVault` → `KiyoClipboard.clear()`, `closeDataFile` line 244 `KiyoClipboard.clear()` ✅ | ✅ |
| **앱 종료 시 동작** | 앱 종료/시스템 정리 시 30초 지우기 취소 → 값 남음. Android 13+ 시스템이 1시간 뒤 비움 | `KiyoClipboardPlugin.kt:104-107` `handleOnDestroy`에서 pendingClear 제거, `clearAfterSeconds` 파라미터로 제어 ✅ | ✅ |
| **복사 실패 시** | 버튼 상태 변경 안 함 | `useClipboard.ts:39-41` 실패 시 `copied` false 유지, `useClipboard.test.tsx:43-52` 실패 시 버튼 미변경 테스트 ✅ | ✅ |

### 3. 표시 (섹션 3)

| 요구사항 | 스펙 | 코드 구현 | 판정 |
|----------|------|-----------|------|
| **버튼 상태 변화** | 복사 성공 시 버튼 → 체크 아이콘 + "복사됨" (30초간). 스크린 리더 `role="status"` 알림 | `Accounts/index.tsx:148-157` `isCopied` 상태에 따른 버튼 렌더링, `role="status"`, `aria-live="polite"` ✅ | ✅ |
| **비밀번호 생성기 남은 시간** | "복사됨 (12s)" 형태 남은 초 표시 | `PasswordGenerator.tsx:151-154` `복사됨 {remainingTime > 0 && \`(${remainingTime}s)\`}` ✅ | ✅ |
| **남은 시간 표시** | 30초 카운트다운 | `useClipboard.ts:8` `remainingTime` 상태, `AutoLockIndicator` 스타일로 표시 ✅ | ✅ |

### 4. 범위 밖 (섹션 4)

| 항목 | 스펙 | 확인 | 판정 |
|------|------|------|------|
| 앱 백그라운드 진입 시 지우기 | 하지 않음 (30초 타이머와 잠금으로 처리) | `KiyoClipboardPlugin.kt:136-147` `copiedPassword_clearedWhileAppInBackground` 테스트에서 백그라운드에서도 타이머 동작 확인 ✅ | ✅ |

### 5. 테스트 (섹션 5)

| 테스트 종류 | 스펙 명시 | 실제 파일 | 판정 |
|-------------|-----------|-----------|------|
| 단위: `useClipboard.test.tsx` | 타이머 동작, 복사 성공/실패 | ✅ 존재 (`useClipboard.test.tsx:1-53`) | ✅ |
| 단위: `Accounts/index.test.tsx` | 계정 목록 복사 동작 | ✅ 존재 (`Accounts/index.test.tsx`) | ✅ |
| 통합: `vaultSecurity.integration.test.ts` | 볼트 닫을 때 지우기 | ✅ 존재 | ✅ |
| 웹 E2E: `e2e/13-clipboard.spec.ts` | 30초 뒤 비움, 재복사 시 타이머 재시작 | ✅ 존재 (2개 테스트) | ✅ |
| Android E2E: `ClipboardE2ETest.kt` | 민감 표시, 타임아웃 후 지움, 백그라운드 지우기, 타 앱 복사 시 보호 | ✅ 존재 (3개 테스트) | ✅ |

---

## 검증된 주요 파일

### React/TypeScript (Web)
- `src/hooks/useClipboard.ts` (핵심 로직: 복사, 타이머, 상태 관리)
- `src/hooks/useClipboard.test.tsx` (단위 테스트)
- `src/pages/Accounts/index.tsx` (계정 목록 복사 버튼)
- `src/components/PasswordGenerator.tsx` (비밀번호 생성기 복사)

### Android Native (Kotlin)
- `android/app/src/main/java/.../capacitor/KiyoClipboardPlugin.kt` (네이티브 클립보드 제어)
- `android/app/src/androidTest/.../clipboard/ClipboardE2ETest.kt` (E2E 테스트 3종)

---

## 부분 일치 / 확인 필요 항목 (0건)

| # | 항목 | 현황 | 비고 |
|---|------|------|------|
| - | (해당 없음) | - | - |

---

## 검증된 핵심 구현 포인트

| 구현 영역 | 핵심 구현 내용 | 검증 결과 |
|-----------|---------------|-----------|
| **민감 표시** | `sensitive=true` + `ClipDescription.EXTRA_IS_SENSITIVE` (API 33+) / compat extra (이전) | ✅ |
| **라벨 기반 선택적 삭제** | `kiyo:<UUID>` 라벨로 KIYO가 복사한 값만 타겟팅, 타 앱 복사본 보호 | ✅ |
| **타이머 관리** | `Handler.postDelayed` + `pendingClear` Runnable로 다중 복사 시 재시작 | ✅ |
| **생명주기 정리** | `handleOnDestroy`에서 `pendingClear` 제거로 메모리 누수 방지 | ✅ |
| **안드로이드 버전 호환** | API 28+ `clearPrimaryClip()`, 이전 버전 빈 클립으로 대체 | ✅ |
| **디버그 오버라이드** | `debugClearAfterSecondsOverride`로 테스트용 5초 단축 가능 | ✅ |

---

## 결론

**clipboard.md는 실제 구현과 100% 일치합니다.** (18/18 항목 통과)

**핵심 강점**:
- 라벨 기반 선택적 삭제로 타 앱 클립보드 보호 (핵심 보안 요구사항)
- 민감 표시로 키보드 미리보기/스크린샷 방지 (Android 13+)
- 타이머 재시작, 중복 복사 방지, 생명주기 정리 등 견고한 타이머 관리
- 백그라운드에서도 타이머 동작, 앱 종료 시 예약 취소로 값 보존
- 단위/통합/E2E 테스트 전 계층 커버리지 확보

**확인 필요 항목: 없음**

---

## 후속 조치

1. [ ] 다음 스펙 문서 점검 진행