# Implementation Plan: 오류 기록과 내보내기

**Branch**: `feat/error-log` (최신 `dev`에서) | **Date**: 2026-12-13 | **Spec**: [spec.md](spec.md)

## Summary

앱이 사용자에게 보여 주는 오류와 처리되지 않은 오류를 기기 안(localStorage)에 허용 목록 값만으로 기록하고, 오류 기록 화면에서 개발자 메일(`chansoo1280@gmail.com`)로 보낼 수 있게 한다. 기록 항목은 타입과 검증 함수로 허용 목록(FR-006)만 담게 강제하고, 오류 메시지 문장은 받지 않는다. 메일 앱 호출과 기기 정보는 새 네이티브 플러그인 `KiyoSupport`가 맡는다.

## Technical Context

- React 19 + TypeScript + Vite, Capacitor 8, Android minSdk 26.
- 새 npm 의존성 없음. 새 Android 의존성 없음.
- 저장소: `localStorage` 키 `kiyo_error_log`(JSON 배열). IndexedDB가 아닌 곳에 두는 이유: 볼트 DB가 열리지 않거나 IndexedDB 자체가 실패할 때도 기록돼야 한다(FR-003). 200건 × 약 400바이트 ≈ 80KB.
- Android 백업은 꺼져 있으므로 기록은 기기 밖으로 복사되지 않는다.

## Constitution Check

| 항목 | 결과 |
| --- | --- |
| §5 네트워크 금지 | 통과. 메일은 Intent로 메일 앱을 열기만 한다. 인터넷 권한, fetch/XHR 없음 |
| §5 PIN·키 저장 금지 | 통과. 기록에는 코드·위치·환경 값만 들어간다(FR-006~009) |
| §4 레이어 분리 | 통과. `src/errorLog/`는 store·database·persistence를 import하지 않는 독립 모듈. 다른 계층이 이 모듈을 부른다 |
| §3 주석 | 코드 주석 없이, 필요하면 spec 항목 한 줄 포인터만 |
| §6 테스트 | 보안 요구(FR-008)는 카나리 값 단위 테스트로 검증(SC-002) |
| §10 필수 스펙 | 같은 PR에서 `security.md`, `data-structure.md`, `ui.md`, `ux.md`를 고친다(아래 "문서 변경") |

## Project Structure

```
docs/specs/009-error-log/      spec.md, plan.md, tasks.md
src/errorLog/
  types.ts                     ErrorLogEntry, ErrorOperation(문자열 리터럴 유니온)
  sanitize.ts                  오류 → { kind, frames } 변환 (허용 목록만)
  errorLog.ts                  recordError, readErrorLog, clearErrorLog, formatReport
  globalHandlers.ts            window error / unhandledrejection 등록
  *.test.ts
src/plugins/kiyosupport.ts, kiyosupport.web.ts
src/pages/ErrorLogPage.tsx (+ test)
android/.../capacitor/KiyoSupportPlugin.kt
```

## Design

### 1. 기록 항목 (`types.ts`)

```ts
type ErrorOperation =
  | "render" | "global" | "unhandled-rejection"
  | "vault-save" | "vault-unlock" | "vault-create" | "vault-close" | "vault-rename" | "vault-delete"
  | "account-save" | "template-save"
  | "import" | "export" | "auto-backup" | "auto-backup-folder"
  | "autofill-sync" | "autofill-toggle" | "biometric" | "pin-change" | "native-plugin";

interface ErrorLogEntry {
  kind: string;          // 오류 코드 또는 표준 오류 이름
  operation: ErrorOperation;
  route: string;         // 경로 틀, 예 "/accounts/:id"
  frames: string[];      // 최대 5개, "file.js:line:col" 형태만
  appVersion: string;
  firstAt: number; lastAt: number; count: number;
}
```

`operation`이 리터럴 유니온이라 호출하는 쪽에서 자유 문자열을 넣을 수 없다(FR-009).

### 2. 오류 정리 (`sanitize.ts`) — 보안 핵심

`toKind(err: unknown): string`
- `FileStorageError`·`ExternalFileError` → `err.code`.
- `{ code: string }` 또는 `{ errorCode: string }`(네이티브 플러그인) → 그 값.
- 그 밖의 `Error`/`DOMException` → `err.name`.
- 결과가 `/^[A-Za-z][A-Za-z0-9_]{0,63}$/`에 맞지 않으면 `"UNKNOWN"`. (코드처럼 보이지 않는 값은 버린다.)

`toFrames(err: unknown): string[]`
- `err.stack`의 **첫 줄(메시지)은 버린다.**
- 나머지 줄마다 `/([\w.-]+\.(?:js|mjs|tsx?)):(\d+):(\d+)/`로 파일 이름(경로 없이)과 줄·칸만 뽑는다. 맞지 않는 줄은 버린다. 함수 이름도 남기지 않는다.
- 앞에서 5개까지.

`toRoute(pathname: string): string`
- 숫자나 긴 영숫자 조각은 `:id`로 바꾼다. 쿼리와 해시는 버린다.

`err.message`, `err.cause`, 오류 객체의 다른 필드는 어디에서도 읽지 않는다(FR-007).

### 3. 저장 (`errorLog.ts`)

- `recordError(err: unknown, operation: ErrorOperation): void` — 동기, 절대 throw하지 않는다(내부 전체 try/catch). 무시 목록이면 바로 반환한다.
- 무시 목록(FR-002): `PIN_MISMATCH`, `INVALID_PIN`, 사용자 취소 코드(생체 `USER_CANCELED`, 파일 선택 취소 등). 실제 코드 값은 구현 때 `fileStorage.error.ts`, `kiyofile.ts`, `kiyosecurekey.ts`에서 확인해 상수로 둔다.
- 같은 항목 = `kind + operation + frames[0]`. 있으면 `lastAt`, `count`만 갱신(SC-003).
- 30일 지난 항목을 지우고, 200건을 넘으면 `lastAt`이 오래된 것부터 지운다(FR-005).
- `localStorage.setItem`이 실패하면(공간 부족 등) 조용히 버린다. 볼트 저장에 영향 없음.
- 읽을 때 JSON이 깨졌거나 항목 형태가 다르면 그 항목은 버린다(S-14).
- `formatReport(entries, env): string` — 메일 본문. 맨 위에 앱 버전·Android 버전·기기 모델·WebView 버전, 그 아래 항목마다 한 줄씩 시각(ISO), 횟수, kind, operation, route, frames. 화면(FR-011)과 메일이 이 한 함수의 출력을 쓴다.

### 4. 기록 지점

| 지점 | 방법 |
| --- | --- |
| 렌더 오류 | `AppErrorBoundary.componentDidCatch`에서 `recordError(error, "render")` |
| 전역 오류·처리되지 않은 거부 | `main.tsx`에서 `installGlobalErrorHandlers()` (window `error`, `unhandledrejection`) |
| Android의 처리되지 않은 거부 | Android WebView는 `unhandledrejection`을 보내지 않는다. `MainActivity.onCreate`가 Capacitor 초기화 뒤에 `KiyoSupportPlugin.installConsoleHook()`을 불러 `BridgeWebChromeClient`를 상속한 클라이언트로 바꿔 `onConsoleMessage`의 "Uncaught (in promise)" 오류에서 이름과 `파일:줄:0`만 뽑아(`UncaughtRejection.kt`) `uncaughtRejection` 이벤트로 보내고, JS가 `recordError`로 다시 검사해 기록한다 |
| 화면에 보이는 실패 | `mapError` 호출 14곳(FormDialog, AccountDetail, AccountEdit, Auth, CreateVault, Home, AutofillSection, FileSection, TemplateEdit, accountStore) 바로 옆에 `recordError(err, "<operation>")`. `mapError`는 순수 함수로 둔다 |
| 볼트 저장 | `vaultPersistence.ts` 저장 실패 catch (`"vault-save"`) |
| 자동 백업 | `autoBackup.ts`에서 상태를 실패로 바꾸는 곳 (`"auto-backup"`, 폴더 확인 실패는 `"auto-backup-folder"`) |

### 5. 네이티브 플러그인 `KiyoSupport`

- `getEnvironment(): { androidVersion, model, webViewVersion }` — `Build.VERSION.RELEASE`, `Build.MANUFACTURER + " " + Build.MODEL`, `WebView.getCurrentWebViewPackage()?.versionName`.
- `sendReport({ to, subject, body })` — `Intent(ACTION_SENDTO, Uri.parse("mailto:"))`에 `EXTRA_EMAIL`, `EXTRA_SUBJECT`, `EXTRA_TEXT`를 넣어 연다. `ActivityNotFoundException`이면 `ACTION_SEND`(`text/plain`) + `Intent.createChooser`로 공유 시트. 그것도 없으면 `errorCode: "NO_APP"`으로 reject.
- 로그 출력 없음. 받은 본문을 `Log`에 찍지 않는다.
- `MainActivity.java`에 `registerPlugin` 추가. R8 keep 규칙은 다른 자체 플러그인과 같은 처리(출시 차단 리뷰 2번 결과를 따른다).
- 웹(`kiyosupport.web.ts`): `getEnvironment`는 `navigator.userAgent`에서 대략 값, `sendReport`는 `mailto:` 링크로 연다(개발·E2E용).

### 6. 화면

- 경로 `/error-log`, `ErrorLogPage`(lazy). `useLockRedirect`의 `UNGUARDED_PATHS`에 추가해 잠금 전에도 열린다(FR-010).
- 내용: 안내 한 줄("이 기록에는 계정이나 파일 내용이 들어 있지 않아요."), `formatReport` 결과를 고정폭 글자로 그대로 표시, "메일로 보내기"(기록 없으면 비활성), "기록 지우기"(확인 대화상자). 기록이 없으면 "기록된 오류가 없어요."
- 진입: 설정 > 앱 정보의 "오류 기록" 행, `Home`(볼트 선택)과 `Auth`(잠금 해제) 아래쪽 작은 텍스트 링크 "오류 기록", `ErrorScreen` generic 변형의 "오류 기록 보기" 버튼(FR-014).
- 메일 제목: `KIYO 오류 기록 ${APP_VERSION}`. 받는 사람은 `AppInfo`의 메일 주소와 같은 상수를 쓰도록 `src/constants/`로 뽑는다.

### 7. 스택 위치를 읽을 수 있게 (Release)

Release 번들은 압축돼 줄·칸만으로는 원래 코드를 알 수 없다. `vite.config.ts`에서 `build.sourcemap: "hidden"`으로 소스맵을 만들되, `cap sync` 전에 `dist/**/*.map`을 `release-sourcemaps/<버전>/`로 옮겨 APK에 들어가지 않게 한다(`.gitignore`에 추가). 릴리스 절차(`workflow.md` 서명된 릴리스 빌드)에 "소스맵 보관" 한 줄을 넣는다. APK에 `.map`이 없는지 확인하는 단계도 같이 둔다.

## 문서 변경 (같은 PR)

- `security.md`: 새 행 S-18 "오류 기록은 허용 목록 값만 담고 기기 안에만 둔다. 메시지 문장과 사용자 데이터는 남기지 않는다. 보내기는 사용자가 메일 앱에서 직접 한다". S-10 행에 메일 Intent는 네트워크 사용이 아님을 덧붙인다.
- `data-structure.md`: localStorage 키 `kiyo_error_log`와 항목 형태.
- `ui.md` FR-14: 앱 정보 항목에 "오류 기록", 볼트 선택·잠금 해제 화면 링크.
- `ux.md` 2장 경로 표에 `/error-log`(잠금 전에도 열림).
- `workflow.md`: 릴리스 때 소스맵 보관.
- `site/privacy/`: "오류 기록은 기기 안에만 있고, 사용자가 직접 메일로 보낼 때만 나간다"(한·영). 출시 차단 4번 본문 수정과 같이 해도 된다.

## Testing

- `sanitize.test.ts`: 메시지·파일 이름·URL·카나리 값(`KIYO_CANARY_…`)을 담은 `Error`, `FileStorageError`, `DOMException`, 플러그인 오류 객체, 이상한 `code`(공백·한글·긴 값)를 넣어 결과에 카나리가 없고 kind가 코드나 `UNKNOWN`인지 확인. 스택 첫 줄 제거, 프레임 형식, 경로 틀 변환.
- `errorLog.test.ts`: 같은 오류 1,000번 → 1건·count 1000(SC-003), 201건째에 가장 오래된 것 삭제, 30일 지난 것 삭제, `setItem`이 throw해도 `recordError`가 throw하지 않음, 깨진 JSON 무시, 무시 목록 미기록.
- 통합(카나리, SC-002): 계정 제목·사용자명·비밀번호·URL과 볼트 파일 이름에 카나리를 넣고 저장 실패(Dexie `put` 모킹으로 `QuotaExceededError`), 손상 파일 열기, 가져오기 실패, 자동완성 동기화 실패를 일으킨 뒤 `localStorage` 전체 문자열과 `formatReport` 출력에 카나리·파일 이름·PIN이 없는지 확인.
- `ErrorLogPage.test.tsx`: 빈 상태, 보이는 내용 = `formatReport` 출력, 보내기 호출 인자, 지우기 확인.
- `useLockRedirect.test.tsx`: `/error-log`에서 잠겨도 이동하지 않음.
- 웹 E2E: 볼트 선택 화면 → 오류 기록 링크 → 빈 상태.
- 실기기(Release): 일부러 오류를 낸 뒤 재시작해 기록 확인, 메일 앱이 받는 사람·제목·본문이 채워진 채 열리는지, APK 안에 `.map` 없음, 인터넷 권한 없음(SC-004).

## Complexity Tracking

없음. 새 의존성과 새 Keystore 키를 쓰지 않는다.
