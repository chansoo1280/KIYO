# UI 리뷰 — 잠금 해제(/auth) 화면 헤더 뒤로가기 시 경고창 없음 (진입 경로에 따라 구분)

## 요약
설정에서 "다른 파일로 이동"을 누르면 현재 파일이 잠기고 닫히며 자동완성 계정과 생체인증 설정이 해제된다는 경고창(확인 대화상자)을 거치는데, 잠금 해제 화면(`/auth`)의 **헤더 뒤로가기 버튼**을 누르면 경고창 없이 곧바로 홈으로 이동한다. 다만 **볼트(파일) 리스트에서 파일을 선택해 `/auth`로 온 경우에는 경고창을 표시하지 않아야 한다**. 즉, 헤더 뒤로가기 경고창은 진입 경로에 따라 구분한다. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/pages/Auth.tsx` | 235–242 | 헤더 뒤로가기 버튼(`aria-label="첫 화면으로 돌아가기"`)과 처리 `handleBackToHome` — `closeDataFile()`을 바로 실행하고 홈으로 이동 (경고창 없음) |
| `src/pages/Home.tsx` | 44–56 | 볼트 리스트에서 파일 선택 시 `setupVaultSession()` 후 `/auth`로 이동하는 진입 경로 |
| `src/hooks/useLockRedirect.ts` | 17–22 | 사용 중 잠기면 `/auth`로 보내는 진입 경로 |
| `src/pages/RootRedirect.tsx` | 83–86 | 앱 시작 시 활성 파일이 잠긴 암호화 파일이면 `/auth`로 보내는 진입 경로 |
| `src/pages/Settings/components/FileSection.tsx` | 37–59, 93–104 | 설정의 "다른 파일로 이동"은 확인 대화상자(FR-13)를 거친 뒤에만 닫기 실행 |
| `src/persistence/vaultPersistence.ts` | 267–283 | `closeDataFile()`의 실제 처리: 세션 해제, 클립보드·계정·템플릿 초기화, Android에서 자동완성 계정 삭제와 생체인증 키 삭제 |
| `docs/specs/ui.md` | 79–81 | FR-13 "다른 파일로 이동 확인" — 설정에서 이동할 때 확인 대화상자를 거친다고 규정 |

## 현상
- 설정 > 파일 관리 > "다른 파일로 이동"을 누르면 "다른 파일로 이동" 경고창이 뜬다. 현재 파일이 잠기고 닫히며, 자동완성 계정과 생체인증 설정이 해제되어 다시 열 때 생체인증을 새로 등록해야 한다는 내용이다. 확인해야만 이동한다.
- 반면 잠금 해제 화면(`/auth`)에서 **헤더 뒤로가기 버튼**을 누르면 경고창 없이 곧바로 홈(파일 선택 화면)으로 간다.
- 두 경로는 내부적으로 같은 `closeDataFile()`을 실행하므로 실제 결과도 같다. 세션이 해제되고, Android에서는 자동완성 계정이 모두 지워지고 생체인증 키가 삭제된다. 즉, 설정 경로에서는 확인하는 위험한 동작을 `/auth` 헤더 뒤로가기 경로에서는 확인 없이 실행하게 된다.
- 단, **볼트(파일) 리스트에서 파일을 선택해 `/auth`로 온 경우**에는 경고창을 표시하지 않는다. 잘못 골라 리스트로 돌아가는 것까지 경고할 필요는 없기 때문이다(현행 동작 유지).
- 따라서 경고창이 필요한 경우는 볼트 리스트 선택으로 들어온 경우를 제외한 진입이다. 사용 중 잠금되어 `/auth`에 온 경우처럼, 이미 열려 있던 파일을 닫는 흐름에서는 설정의 "다른 파일로 이동"과 같은 확인이 필요하다.
- 이 리뷰의 대상은 **헤더 뒤로가기 버튼**이며, Android 하드웨어 뒤로가기는 이번 범위에 포함하지 않는다.

## 코드 근거
```tsx
// src/pages/Auth.tsx:235–242 (헤더 뒤로가기 — 경고창 없이 바로 닫고 이동)
const handleBackToHome = async () => {
  await closeDataFile();
  navigate("/", { state: { selectFile: true } });
};
// …
<PageHeader title="KIYO" leftActions={<BackButton onClick={handleBackToHome} ariaLabel="첫 화면으로 돌아가기" />} />
```

```tsx
// src/pages/Home.tsx:44–56 (볼트 리스트에서 선택해 온 진입 경로)
const handleSelectFile = async (fileName: string) => {
  // …
  await setupVaultSession({ fileName });
  if (info.encrypted) {
    navigate("/auth", { replace: true });
  } else {
    // …
  }
};
```

```tsx
// src/pages/Settings/components/FileSection.tsx:93–104 (설정 경로는 확인 대화상자를 거침)
<ConfirmDialog
  open={showMoveConfirm}
  title="다른 파일로 이동"
  message="현재 파일이 잠기고 닫힙니다. 이 기기의 자동완성 계정과 생체인증 설정이 해제되어, 다시 열 때 생체인증을 새로 등록해야 합니다."
  onClose={() => setShowMoveConfirm(false)}
  onConfirm={handleMoveConfirm}
  confirmLabel="이동"
  cancelLabel="취소"
  variant="primary"
  isLoading={isMoving}
  error={moveError}
/>
```

```ts
// src/persistence/vaultPersistence.ts:267–283 (두 경로가 공유하는 닫기 처리)
export const closeDataFile = async (): Promise<void> => {
  useUnsavedChangesStore.getState().reset();
  await useSessionStore.getState().clearSession();
  clearBackupKeyCache();
  resetBackupRotation();
  try {
    await KiyoClipboard.clear();
  } catch {
  }
  useAccountStore.getState().clearAccounts();
  useTemplateStore.getState().clearTemplates();
  useMetadataStore.getState().clearMetadata();
  if (Capacitor.getPlatform() === "android") {
    try { await KiyoAutofill.clearAllAccounts(); } catch {}
    try { await KiyoSecureKey.deleteKey(); } catch {}
  }
};
```

## 원인 가설 (미검증)
1. FR-13의 확인 대화상자가 설정의 "다른 파일로 이동"(`FileSection`)에만 구현되고, `/auth` 헤더 뒤로가기(`handleBackToHome`)는 같은 `closeDataFile()`을 부르면서도 확인 단계를 거치지 않음.
2. 뒤로가기 처리에 `/auth`로 온 진입 경로(볼트 리스트 선택인지, 사용 중 잠금인지)를 구분하는 정보가 없음.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 확정 사항 (2026-12-14, 사용자 지시)
- 대상은 `/auth` 화면의 **헤더 뒤로가기 버튼**이다. Android 하드웨어 뒤로가기는 이 건의 범위가 아니다.
- **볼트 리스트에서 선택해 `/auth`로 온 경우: 헤더 뒤로가기 시 경고창을 표시하지 않는다** (현행처럼 바로 홈으로 이동).
- 볼트 리스트 선택이 아닌 진입(예: 사용 중 잠금되어 `/auth`로 온 경우): 헤더 뒤로가기 시 설정의 "다른 파일로 이동"과 같은 경고창을 거친다.

## 권장 후속 조치
- 헤더 뒤로가기에서 진입 경로를 구분한다. 볼트 리스트 선택으로 온 경우(`/auth` 진입에 출처 표시가 있는 경우)는 경고 없이 현행대로 홈으로 이동하고, 그 외 진입은 "다른 파일로 이동" 확인 대화상자를 먼저 보여 준 뒤 확인했을 때만 `closeDataFile()`을 실행한다.
- 진입 출처를 구분하려면 표시 수단이 필요하다. 현재 `Home.tsx`의 `navigate("/auth", { replace: true })`에는 출처 state가 없고, 세션 상태만으로는 리스트 선택 진입과 잠금 진입을 구분하기 어렵다(양쪽 모두 `initialized=false`일 수 있음). navigation state 등으로 출처를 전달하는 방안을 검토한다.
- 앱 시작 시 `RootRedirect`가 곧바로 `/auth`로 보내는 진입(이전에 열려 있던 활성 파일)은 볼트 리스트 선택이 아니므로 경고 대상에 포함되는지, 구현 시 분류를 확정한다.
- 확인 대화상자의 문구와 버튼 구성은 `FileSection.tsx`의 기존 대화상자와 맞춘다. 가능하면 두 경로가 같은 대화상자·처리 흐름을 공유하도록 한다.
- 닫기 실행 중에는 확인 버튼을 막아 중복 실행을 방지하고, 실패 시 오류를 보여 주는 기존 패턴(`isMoving`, `moveError`)을 따른다.
- 관련 테스트(`Auth.test.tsx`, e2e `11-close-datafile.spec.ts`/`02-unlock.spec.ts`)에 진입 경로별 뒤로가기 케이스(리스트 선택 시 경고 없음, 잠금 진입 시 경고·취소 시 화면 유지)를 추가한다.
