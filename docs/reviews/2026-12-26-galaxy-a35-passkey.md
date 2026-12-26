# 갤럭시 A35 패스키 실기기 리뷰

2026-12-26 · [018 요구사항](../specs/018-passkey/spec.md) · [검증 항목](../specs/018-passkey/tasks.md)

## 결론

Google Play 서비스를 허용한 뒤 PC Edge QR 로그인에 성공했다. 진단 빌드에서 QR 신규 등록도 Chrome 1회, Edge 2회 성공했다. Edge에서 휴대폰의 생성 버튼을 누르지 않고 기다리면 약 30초 후 PC 연결 오류가 재현됐다. 모바일 Chrome에서 직접 등록하고 두 백업 경로로 복원한 뒤 로그인하는 시험도 통과했다. 릴리스 판정은 보류한다.

## 시험 조건

- SM-A356N, Android 16, Chrome 159.0.8154.112, webauthn.io 데모
- 로컬 dev 423dec11, 0.6.0 디버그 APK. 기존 앱과 분리한 패키지 `io.github.chansoo1280.kiyo.passkeytest`를 기본 사용자에 설치했다. 당시 origin/dev보다 16커밋 뒤였다.
- 기본 자동완성은 기존 KIYO였다. 사용자가 추가 서비스를 설정한 직후 활성 패스키 서비스 목록에는 테스트 앱만 나타났다. 삼성 패스와 동시 사용은 확인하지 못했다.
- 빈 암호화 볼트에 생성한 데모 계정만 사용했다. 인증 요청 값, 키, PIN은 기록하지 않는다.

## 초기 빌드 관찰 결과

| 시나리오 | 판정 | 근거 |
| --- | --- | --- |
| 열린 볼트에서 등록 | 1회 통과 | Android 선택 창에서 KIYO Passkey Test로 생성하고 기기 인증 후 사이트에서 등록 성공을 표시했다. |
| 열린 볼트에서 로그인 | 1회 통과 | 저장된 계정을 고르고 기기 인증 후 사이트가 프로필로 이동해 “You’re logged in!”을 표시했다. |
| 같은 아이디 재등록 | 사이트 거절, 기존 키 유지 | “The authenticator was previously registered”가 표시됐다. 이어 같은 계정으로 프로필에 다시 진입했다. 새 키 두 개를 보관하는 동작은 이 경로에서 검증할 수 없다. |
| 로그인 기기 인증 취소 | 로그인 차단, 안내 개선 필요 | 기기 인증창에서 뒤로 가기를 누른 뒤 프로필로 이동하지 않았다. 사이트는 “An unknown error occurred while talking to the credential manager.”를 표시했다. |
| 강제 종료 후 잠긴 볼트 | 선택창 복귀 통과, 첫 로그인 실패 | 테스트 패키지 강제 종료 뒤 Chrome에서 인증을 요청했다. 계정 대신 잠금 해제가 표시됐고 PIN을 입력하자 기존 계정 선택창이 복구됐다. 기기 인증 대기 후 사이트가 “Authentication failed: no options for user”를 표시했다. 요청 만료 여부는 확인되지 않았다. |
| 강제 종료 재시도 | 통과 | 한 번은 대기 중 시험자가 취소했다. 다음 시도에서 강제 종료 → PIN 해제 → 계정 선택 → 즉시 지문 인증 후 프로필로 이동했다. |
| 암호화 내보내기와 자동백업 | 저장 통과 | 각각 저장 완료 안내와 별도 경로의 4,854바이트 및 4,884바이트 파일을 확인했다. |
| 재설치 후 자동백업 복원 | 통과 | 테스트 앱만 제거하고 같은 APK를 설치했다. PIN과 자동백업 비밀번호로 열어 계정을 확인하고 Android 추가 서비스를 다시 켰다. 아래 QR 실패 직후 휴대폰 Chrome에서 새 인증을 요청해 기존 키로 로그인했다. |
| PC Chrome → 갤럭시 카메라 QR | 실패 | 같은 아이디로 요청했다. 스캔 후 Google Play 서비스의 HybridAuthenticateActivity에서 ‘패스키 없음’이 표시됐다. KIYO 계정 선택은 확인되지 않았다. |
| 재설치 후 암호화 내보내기 복원 | 통과 | 다시 테스트 앱만 재설치하고 다운로드 폴더의 파일을 내보내기 비밀번호로 열었다. 추가 서비스를 다시 켜고 Edge QR 시험 직후 휴대폰 Chrome에서 기존 키로 새 로그인에 성공했다. |
| PC Edge → 갤럭시 카메라 QR | 실패 | 등록 아이디를 입력란에서 대조했다. 테스트 제공자가 켜진 상태에서 ‘다른 기기와 연결 중’ 후 Google Play 서비스에서 ‘패스키 없음’이 재현됐다. |
| PC Edge → 다른 장치로 신규 등록 | 실패 | 미사용 아이디로 Register를 요청해 카메라로 스캔했다. Google Play 서비스가 ‘문제가 발생했습니다. 다른 기기에서 프로세스를 다시 시작하여 다시 시도하세요.’를 표시했다. PC 로컬 저장은 시험하지 않았다. |

## QR 화면 구분

신규 등록 오류를 닫자 ‘패스키 없음’이 다시 보였다. Android 창 식별자를 대조한 결과 이 창은 앞서 Edge 로그인에서 관찰한 창과 같았고 신규 등록 오류 창과 달랐다. 같은 태스크에 이전 인증 화면이 두 개 남아 있었다. 따라서 신규 등록의 실패 문구는 ‘문제가 발생했습니다’만 기록한다. 다음 시험에서는 기존 인증 화면을 모두 닫고 시작한다.

## QR 실패 분석

[데모 저장 코드](https://github.com/duo-labs/webauthn.io/blob/master/_app/homepage/services/credential.py)는 등록 정보를 서버에 24시간 보관한다. [인증 옵션](https://github.com/duo-labs/webauthn.io/blob/master/_app/homepage/views/authentication_options.py)은 아이디로 기존 등록을 조회한다. 브라우저 세션에만 등록이 남는 구조로 보이지 않는다.

[디버그 신뢰 목록](../../android/app/src/debug/res/raw/passkey_trusted_callers.json)은 Chrome과 합성 시험 호출자만 포함한다. Google Play 서비스가 호출자라면 [출처 검증](../../android/app/src/main/java/io/github/chansoo1280/kiyo/passkey/caller/TrustedCallers.kt)에서 거절될 수 있다. [Android 호출자 검증 지침](https://developer.android.com/identity/sign-in/privileged-apps)에 따라 검증을 유지한다. [디버그 진단](../../android/app/src/debug/java/io/github/chansoo1280/kiyo/passkey/service/PasskeyCreateProbe.kt)은 계측 시험이 켜야만 집계하므로 이번 수동 시험에는 거절 기록이 없다.

시험 패키지명이 [합성 호출자](../../android/e2e/passkey-test-caller/build.gradle)와 겹친다. 다음 빌드는 별도 접미사를 쓰고 합성 호출자와 구분한다. 이번에는 해당 호출자 앱을 설치하지 않았다. Google Play 서비스 화면이 열렸다는 사실만으로 KIYO에 전달된 호출자를 판별할 수 없다. 다음 재현에서는 제공자 호출 여부와 호출자 검증, 후보 필터링 결과를 민감한 값 없이 구분한다.

## Google Play 서비스 허용 후 재시험

[Google 공개 목록](https://www.gstatic.com/gpm-passkeys-privileged-apps/apps.json)의 com.google.android.gms 서명 중 두 개가 갤럭시 설치본의 서명 교체 이력과 일치했다. apksigner로 APK와 이력을 검증하고 두 이전 서명 및 현재 서명을 로컬 시험 APK에만 추가했다. 기존 시험 앱 위에 업데이트한 뒤 볼트와 서비스 활성 상태를 확인했다. 제품 설정은 그대로다. [KeePassDX 유사 사례](https://github.com/Kunzisoft/KeePassDX/discussions/2232)는 비교 자료로만 사용했다.

- Edge 신규 등록을 같은 조건으로 재시도하자 Android가 KIYO를 생성 후보로 표시했고, KIYO 계정 상세에서 새 패스키를 확인했다.
- 사용자 캡처에서 Windows 보안이 “패스키를 저장하는 동안 문제가 발생했습니다”라고 표시했다. 휴대폰 오류는 사용자가 회상한 내용이며 정확한 문구는 확인하지 못했다.
- 직후 휴대폰 Chrome에서 신규 아이디로 Authenticate를 요청하자 “That username has no registered credentials”가 표시됐다. **종단 간 등록 실패**다. 사이트에서 사용할 수 없는 키가 볼트에 남았다. 기존 계정과 구분해 시험 키를 보존했다.
- 로컬 저장 이후 Android 응답 반환, 기기 간 전달, Windows 처리 중 실패 지점은 미확정이다. Windows 화면만으로 원인을 단정할 수 없다. 사이트 완료 여부를 앱이 알 수 있는지 확인하기 전 자동 삭제하지 않는다.

- 기존 키로 Edge QR 로그인 재시험은 **통과**했다. 휴대폰 Chrome에서 등록하고 암호화 내보내기로 복원한 기존 아이디를 Edge에 입력했다. 인증 요청 뒤 갤럭시의 HybridAuthenticateActivity를 거쳐 PC에서 /profile과 “You're logged in!”을 확인했다. 새 아이디의 등록 실패와 구분한다. 변경 후 PC Chrome 경로는 미검증이다.
- 패스키만 있는 신규 계정 상세에 “비밀번호가 없어요. 비밀번호 필드에 값을 넣어 주세요.”가 표시됐다. 패스키 전용 계정에 비밀번호 입력을 요구하는 듯한 안내가 적합한지 검토한다.

## QR 신규 등록 양쪽 진단

로컬 KIYO-QR-Diagnostic.apk를 기존 테스트 앱 위에 설치했다. SHA-256은 ABE4855BE1127DF9F495580DA7D52E9F0677FD219E3286BE28706DC6DE8B2423이다. 별도 빌드 경로에서 단계 로그만 추가했다. 등록 응답 형식과 신뢰 범위는 직전 QR 빌드와 같다. 아래 시각은 기기별 현지 시각이고, 경과는 Windows 이벤트 2110(장치 상태)부터 2330(하이브리드 콜백 성공) 또는 2331(실패)까지 같은 PC 시계로 계산했다.

| PC 시험 | Windows 2110 | KIYO 반환 완료 | Windows 콜백 | 경과 | 결과 |
| --- | --- | --- | --- | --- | --- |
| Edge 최초 오류, 진단 전 | 15:06:19.280 | 미측정 | 15:06:49.279 | 29.999초 | 0x800704CD, 서버 미등록 |
| Chrome 즉시 생성 | 15:15:14.006 | 15:15:18.120 | 15:15:18.193 | 4.187초 | 사이트 성공 |
| Edge 즉시 생성 1 | 15:16:22.403 | 15:16:26.090 | 15:16:26.125 | 3.722초 | 사이트 성공 |
| Edge 즉시 생성 2 | 15:17:54.248 | 15:17:58.004 | 15:17:58.052 | 3.804초 | 사이트 성공 |
| Edge 생성 선택 대기 | 15:19:21.274 | 미진입 | 15:19:51.289 | 30.015초 | 0x800704CD, 오류 확인 후 휴대폰 취소 |

세 성공 건에서 KiyoQrDiag는 ENTRY_GMS → CREATE_SELECTED → AUTH_OK → CREATE_BRIDGE → CREATE_RESULT_PACKED → RESULT_OK → DELIVER_COMPLETED 순서를 기록했다. Windows MakeCredential 완료(1001)와 사이트 성공 문구를 모두 확인했다. 서버 요청 본문과 네트워크 트래픽은 수집하지 않았다. 새 키 각각의 로그인은 미시험이다.

지연 시험에서 15:19:21.501에 ENTRY_GMS만 기록됐다. Windows 오류 후에도 Android 선택창이 남아 있었고 CREATE_SELECTED는 없었다. 앱이 등록 응답을 만들기 전 오류가 재현됐다. [Microsoft 오류 코드 1229](https://learn.microsoft.com/en-us/windows/win32/debug/system-error-codes--1000-1299-)는 연결이 더 이상 유효하지 않다는 뜻이다. 이 코드 자체가 시간 초과를 뜻하지는 않는다. 최초 오류와 지연 시험의 시간 일치는 연결 대기 제한 가설을 지지한다. 연결을 종료한 구성 요소와 최초 실패 시 앱 반환 시점은 확정할 수 없다. 최초 15:08:41의 0x800704C7은 앞선 연결 오류 뒤의 취소다.

재현할 때는 새 아이디로 Register → 다른 장치 → 갤럭시 카메라 스캔 후 KIYO 생성 선택창에서 35초 대기한다. 실패 직후 생성은 진행하지 않는다. PC와 휴대폰의 남은 창을 각각 닫는다. 다음 조사는 Android가 요청 취소를 KIYO에 전달하는지와 저장 직전 만료를 감지할 수 있는지에 집중한다. 전역 30초 차단이나 키 자동 삭제는 근거가 부족하다.

## 리뷰 메모

취소와 장애를 사용자가 구별하기 어렵다. KIYO의 취소 응답, Android Credential Manager 및 Chrome을 거쳐 사이트가 받은 예외의 종류를 각각 확인해야 원인을 특정할 수 있다.

별도 패키지에서 볼트를 만들 때 기존 KIYO 자동완성이 볼트 이름과 PIN 입력 화면에 저장 제안을 표시했다. 제안은 닫았다. 패키지 분리에 따른 현상일 수 있어 제품 빌드에서도 발생하는지 별도 확인이 필요하다.

제품 빌드의 T501~T503은 미완료다. 데모 사이트 1곳의 결과로 실계정 2곳, 반복 횟수, 1,000계정 성능이나 릴리스 활성화 조건을 충족했다고 볼 수 없다.
