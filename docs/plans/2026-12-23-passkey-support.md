# 패스키 지원 기획

- 날짜: 2026-12-23
- 상태: 조사 완료, 구현 여부 미정. 구현하기로 하면 이 문서를 바탕으로 `docs/specs/NNN-passkey/`에서 spec-kit 절차를 시작한다(헌법 §7).
- 요청: 사용자(2026-12-23) "키요에 패스키 기능 지원할수 있는지 조사해줘", "기획문서에 넣어놔"
- 기준 코드: `dev` d6688bd

## 1. 결론

**지원할 수 있다.** Android 14 이상에서 KIYO가 패스키를 만들고, 보관하고, 로그인에 쓰게 할 수 있다. 인터넷 권한 없이도 되며, 같은 방식의 오프라인 앱인 KeePassDX가 이미 인터넷 권한 없이 제공한다.

지금 자동완성에 항목 하나를 더하는 수준은 아니다. 별도 시스템 서비스, WebAuthn 응답 생성, 볼트 형식과 헌법 변경이 필요하다.

**제안**: 웹 브라우저 로그인만 지원하는 1차 범위로 시작한다. 본 구현 전에 시제품으로 5장의 위험 두 가지를 먼저 확인한다.

## 2. 사용자에게 보이는 동작

1. 설정에서 KIYO를 패스키 저장 앱으로 켠다.
2. 사이트에서 "패스키 만들기"를 누르면 Android 창에 KIYO가 나온다. KIYO를 고르고 잠금을 풀면 패스키가 계정에 저장된다.
3. 다음 로그인 때 KIYO의 패스키를 고르고 지문, 얼굴, 화면 잠금으로 확인하면 로그인된다.
4. 계정 상세에서 어느 사이트의 패스키가 있는지 보고 지울 수 있다. KIYO에서 지워도 사이트의 등록은 남으므로, 사이트에서도 지우라고 안내한다.

## 3. 지원 범위와 제약

| 환경 | 가능 여부 | 근거 |
| --- | --- | --- |
| Android 14 이상 | 가능. 사용자가 시스템 설정에서 KIYO를 켜야 한다 | [Android][provider], [Google][env] |
| Android 13 이하 | 불가. 다른 앱을 패스키 저장소로 고르는 기능이 없다. KIYO의 다른 기능은 그대로 쓴다(minSdk 26 유지) | [Google][env] |
| Chrome | Android 14 이상에서 가능 | [Chrome][chrome] |
| Firefox | 가능. 다른 저장 앱이 안 뜨던 문제 하나가 139에서 고쳐졌다 | [Mozilla][ff] |
| 삼성 인터넷, 네이버 웨일 | **미확인**. Google의 신뢰 브라우저 목록에는 있지만, 다른 앱의 패스키를 실제로 불러오는지는 기기로 확인해야 한다. 삼성 인터넷은 다른 앱의 자동완성을 지원하지 않으므로 기대하지 않는 편이 안전하다 | KeePassDX에 포함된 [Google 목록][kpdx] |
| 일부 제조사 기기 | 메뉴가 없거나 동작이 다를 수 있다. OnePlus, Motorola에서 문제가 보고됐다 | [Google][env], [Bitwarden 이슈][bw] |
| 일반 앱 안의 패스키 | 가능하지만 앱 확인 문제가 있다(4.1) | [Android][provider] |

국내 서비스로는 네이버와 카카오계정이 패스키를 지원한다([기사][krnews], 2차 자료). KIYO에 저장한 패스키로 되는지는 실제 기기로 확인해야 한다.

## 4. 결정할 것

### 4.1 일반 앱을 어떻게 믿을 것인가 (가장 중요)

Android는 앱이 그 사이트의 패스키를 쓸 자격이 있는지 직접 확인하지 않고 저장 앱에 맡긴다. 공식 문서는 사이트의 `/.well-known/assetlinks.json`을 확인하라고 **필수로** 요구한다([Android][provider]). KIYO는 인터넷 권한이 없어 이 파일을 받을 수 없다.

브라우저는 다르다. 브라우저의 패키지 이름과 서명 지문이 신뢰 목록과 맞으면 시스템이 사이트 주소를 알려 주고, 이 경우 저장 앱은 위 확인을 하지 않아도 된다. 목록은 앱에 넣어 둘 수 있어 네트워크가 필요 없다.

| 방법 | 장점 | 단점 |
| --- | --- | --- |
| **A. 브라우저만 지원 (제안)** | 공식 요건을 오프라인으로 지킨다 | 앱 안의 패스키 버튼에서는 KIYO를 쓸 수 없다. 새 브라우저는 앱 업데이트로 추가한다 |
| B. 앱은 사용자가 확인하고 서명을 기억 | 앱에서도 쓸 수 있다. KeePassDX가 앱 서명을 저장해 비교하는 비슷한 방식이다 | 공식 요건을 채우지 못한다. 가짜 앱을 사용자가 승인할 수 있다 |
| C. 인터넷 권한 추가 | 공식 방식 그대로 | 헌법 §1·§5와 전략의 핵심 원칙을 깬다. 제외 |

A에서는 신뢰 목록에 없는 호출을 모두 거부한다. 지금 `AutofillCaller.TRUSTED_BROWSERS`는 패키지 이름만 비교하므로 그대로 쓸 수 없고, 서명 지문까지 든 목록이 따로 필요하다.

### 4.2 로그인용 비밀 키를 어디에 둘 것인가

볼트는 웹뷰의 IndexedDB에 있고 볼트 키는 메모리에만 있다. KIYO가 잠겨 있으면 네이티브 코드가 볼트를 읽을 수 없다.

- **제안**: 볼트를 원본으로 두고, 자동완성 비밀번호처럼 네이티브 암호화 DB에 사본을 둔다. PIN 없이 기기 인증만으로 로그인할 수 있다.
- 사본은 기존 DB와 키에 섞지 않고 새 DB와 새 Keystore 키로 보호한다(헌법 §5 "Keystore 분리"). 허용 목록에 없는 키이므로 **헌법을 먼저 고쳐야 한다**.
- 대안은 사본 없이 매번 KIYO 잠금을 푸는 것이다. 더 단순하고 비밀 키가 볼트 밖에 없지만, 로그인할 때마다 앱 화면과 PIN이 나올 수 있다.
- 서명할 때마다 기기 인증을 새로 받는다. 자동완성의 30분 유효 시간에 기대어 확인 없이 서명하면, 사이트에 "사용자 확인함"이라고 거짓으로 알리게 된다.
- 화면 잠금이 없는 기기에서는 패스키를 쓰지 못하게 한다.

### 4.3 PIN 없는 볼트와 평문 내보내기

패스키를 볼트에 두면 볼트를 내보낸 파일과 백업에도 비밀 키가 들어간다.

- **제안**: PIN 없는 볼트에는 패스키를 저장하지 않는다. 공식 문서도 비밀 키는 암호화해야 한다고 적는다([Android][provider]).
- 평문 내보내기에서는 패스키를 빼고, 빠진다는 것을 미리 알린다.
- 패스키가 든 볼트의 PIN을 없애는 경우도 막거나 경고해야 한다.

## 5. 먼저 확인할 위험

### 5.1 만드는 순간 볼트에 저장하기

사이트에 응답한 뒤 KIYO가 저장에 실패하면, 사이트에는 등록됐는데 비밀 키는 없는 패스키가 된다. 다른 로그인 수단이 없는 사용자는 계정에 못 들어간다. 그래서 **볼트 저장이 끝난 다음에만 사이트에 응답한다.**

문제는 저장 코드가 웹뷰(React)에 있다는 것이다.

- 로그인 저장 요청([017](../specs/017-autofill-save-request/plan.md))은 `MainActivity`를 열고 끝나지만, 패스키는 원래 화면으로 결과를 돌려줘야 한다. `MainActivity`는 `singleTask`라 그대로 될지 확인해야 한다.
- 별도 화면에 웹뷰를 하나 더 띄우면 두 웹뷰가 계정 목록을 따로 들고 있게 된다. 먼저 열려 있던 쪽이 나중에 옛 목록으로 저장하면 방금 만든 패스키가 사라진다. 저장은 계정 목록 전체를 쓰기 때문이다(`vaultPersistence.ts`).

예비안은 네이티브 암호화 DB에 먼저 확실히 저장하고 다음에 볼트를 열 때 합치는 것이다. 빠르지만 합치기 전에 앱을 지우거나 Keystore 키가 무효화되면 패스키를 잃는다.

### 5.2 실제 기기와 브라우저

삼성 갤럭시의 Chrome, 삼성 인터넷, 웨일에서 KIYO가 목록에 뜨고 만들기와 로그인이 되는지 확인한다. 주 사용 환경에서 안 되면 만들 가치가 크게 줄어든다.

## 6. 만들 것

| 영역 | 내용 |
| --- | --- |
| 시스템 서비스 | `CredentialProviderService`를 상속한 서비스(API 34 이상에서만 켬), 매니페스트 선언, 능력 선언 XML |
| 라이브러리 | `androidx.credentials`. 안정판은 1.6.0(2026-04-08)이다([릴리스][rel]). Google Play 서비스용 추가 라이브러리는 필요 없을 것으로 본다. 추가 뒤 병합된 매니페스트에 새 권한이 없는지 확인한다 |
| 만들기·로그인 화면 | 네이티브 액티비티 2개, 매번 기기 인증 |
| WebAuthn 처리 | ES256 키 생성과 서명, 인증기 데이터, CBOR. 서명 횟수는 동기화 가능한 패스키의 관례대로 항상 0([참고][counter]) |
| 신뢰 브라우저 목록 | 패키지 이름과 서명 지문, 릴리스마다 갱신하는 절차 |
| 볼트 | `Account`에 선택 필드 `passkeys`(사이트 ID, 자격 증명 ID, 사용자 ID, 사용자 이름, 비밀 키, 만든 때) |
| 동기화 | 볼트에서 네이티브 DB로 단방향. 기존 자동완성 동기화와 같은 규칙 |
| 화면 | 계정 상세의 패스키 표시와 삭제, 설정의 켜기 안내, 사용자 가이드 |

규모 참고: KeePassDX의 패스키 전용 코드(`credentialprovider/passkey`)가 라이선스 머리말을 포함해 약 3,400줄이다. 화면과 저장 코드는 그 밖에 있다. KeePassDX는 GPLv3이므로 동작만 참고하고 코드는 가져오지 않는다.

### 볼트 호환성

- 선택 필드 추가는 볼트 파일 버전을 올리지 않는다([data-structure.md](../specs/data-structure.md) 2장).
- 예전 KIYO로 열어 계정을 고쳐도 모르는 필드는 남는 구조다(`AccountEdit`, `accountStore`가 기존 객체를 펼쳐 복사). 샘플 파일과 테스트로 확인한다.
- 오래된 백업으로 되돌리면 그 뒤에 만든 패스키는 없다. 복원 화면에서 알린다.

### 백업 표시(BE, BS)

패스키는 사이트에 "백업할 수 있음(BE)"과 "지금 백업됨(BS)"을 알린다. BE는 만든 뒤 바꿀 수 없다([참고][bebs]). 볼트를 내보낼 수 있으므로 BE는 1로 한다. BS는 자동백업을 켰는지와 맞출지, Google 예제처럼 항상 1로 할지 스펙에서 정한다. 이 값을 보고 비밀번호를 없애자고 권하는 사이트가 있을 수 있어, 백업이 없는데 1로 알리는 것은 피하는 편이 낫다.

## 7. 고쳐야 할 문서

- `CONSTITUTION.md` §1(미션에 패스키 추가), §4(키 그림), §5(Keystore 허용 목록에 패스키 키 추가)
- `docs/specs/security.md`: 보호 대상, 키 표, 호출자 확인, 매번 인증
- `docs/specs/data-structure.md`: `Account.passkeys`, 새 DB
- `docs/specs/ux.md`, `ui.md`, `autofill.md`, `vault-export-import.md`, 개인정보처리방침

## 8. 진행 순서 제안

1. **시제품**(병합하지 않음): 브라우저에서 만들기와 로그인만 되는 최소 코드로 5.1과 5.2를 확인한다.
2. **계속할지 결정**: 갤럭시와 Chrome에서 안정적으로 되고, 저장 방식이 정해지면 진행한다.
3. 헌법 수정과 `docs/specs/NNN-passkey/` 스펙, 계획.
4. WebAuthn 처리와 볼트 필드, 테스트.
5. 서비스, 만들기·로그인 화면, 동기화.
6. 계정 상세, 설정, 가이드 화면.
7. 보안 검토와 실제 기기 확인 뒤 릴리스.

테스트: 서명과 CBOR은 공개 테스트 값으로 단위 테스트한다. 신뢰 목록에 없는 브라우저와 서명이 다른 앱을 거부하는지, 저장 실패 때 응답하지 않는지 반드시 확인한다. E2E에는 Android 14 이상 에뮬레이터가 필요하다.

## 9. 1차 범위에서 뺄 것

- 일반 앱의 패스키(4.1의 B). 브라우저 지원이 안정된 뒤 다시 정한다.
- 다른 비밀번호 앱과 패스키 옮기기. 국제 표준과 Android API가 있지만 Android 라이브러리가 아직 알파(`providerevents` 1.0.0-alpha06)다([Android][transfer]). 그 전까지 KIYO의 패스키는 KIYO 볼트 파일로만 옮길 수 있다고 알린다.
- Credential Manager로 비밀번호 채우기. 지금 자동완성으로 충분하다.
- 패스키로 KIYO 잠금 해제.

## 10. 확인하지 못한 것

- 삼성 인터넷, 웨일, 네이버, 카카오에서의 실제 동작
- 자동완성 앱으로 이미 KIYO를 고른 사용자가 패스키를 따로 켜야 하는지. 공식 문서는 같은 앱의 두 서비스를 설정에서 합쳐 보여 준다고만 적는다
- `MainActivity`(`singleTask`)로 결과를 돌려줄 수 있는지

## 출처

2026-12-23에 확인했다. KeePassDX는 2026-12-13 커밋의 코드를 직접 봤다.

[provider]: https://developer.android.com/identity/sign-in/credential-provider
[env]: https://developers.google.com/identity/passkeys/supported-environments
[chrome]: https://developer.chrome.com/blog/passkeys-on-credential-manager
[ff]: https://bugzilla.mozilla.org/show_bug.cgi?id=1907531
[bw]: https://github.com/bitwarden/mobile/issues/3253
[kpdx]: https://github.com/Kunzisoft/KeePassDX
[krnews]: https://www.e-focus.co.kr/news/articleView.html?idxno=3001535
[rel]: https://developer.android.com/jetpack/androidx/releases/credentials
[counter]: https://imperialviolet.org/2023/08/05/signature-counters.html
[bebs]: https://mojoauth.com/blog/webauthn-be-bs-flags-synced-vs-device-bound-passkey
[transfer]: https://developer.android.com/identity/sign-in/credential-transfer

- [Android: 자격 증명 제공자 만들기][provider], [Android: 자격 증명 옮기기][transfer], [androidx.credentials 릴리스][rel]
- [Google: 패스키 지원 환경][env], [Chrome: Credential Manager 연동][chrome]
- [Firefox 버그 1907531][ff], [Bitwarden 이슈 3253][bw], [KeePassDX][kpdx]
- [서명 횟수 설명][counter], [BE·BS 설명][bebs], [국내 패스키 지원 기사][krnews]


## 11. 2026-12-23 시제품 검증 결과

**판정: Pixel 9 에뮬레이터의 Chrome에서 별도 자격 증명 제공자로 패스키 만들기·로그인 및 저장 실패 차단 성공. 갤럭시 실기기와 KIYO 볼트 통합은 아직 검증하지 않았다.**

### 환경과 구현 범위

- Android Studio Pixel 9 에뮬레이터(Android API 37, `sdk_gphone16k_x86_64`), Chrome 158.0.8127.107. 실제 갤럭시가 연결되어 있지 않아 에뮬레이터로 대체했다.
- 별도 프로젝트 `C:/Github/KIYO-passkey-prototype`, 로컬 Git 브랜치 `prototype`, 시제품 커밋 `12ce00193547c5d4dec852be13840964326cc11e`. KIYO 계획의 기준 dev: `b3ae803514aeb81b9a1fcddc2bf712bd96f274ac`. 시제품 코드 및 APK를 KIYO dev에는 병합하지 않았다.
- 테스트 앱은 `io.github.chansoo1280.kiyo.passkeyprototype`(KIYO Passkey Prototype)이며, 기존 KIYO와 다른 패키지·독립 저장소를 쓴다. 빌드: AndroidX Credentials 1.6.0, minSdk 34, target/compileSdk 36, `gradlew.bat assembleDebug` 성공. APK: 시제품 폴더의 `app/build/outputs/apk/debug/app-debug.apk` (SHA-256: `B278B1DF2E7B6832C4D5F9C8383FD9F4C50982E45BFBBCABDC9A21A6A80C2EE6`). 병합·패키징된 매니페스트의 INTERNET 권한 없음 확인.
- [Android의 제공자 공식 가이드][provider] 및 [AndroidX 릴리스][rel], [Chrome Credential Manager 가이드][chrome], [WebAuthn Level 3](https://www.w3.org/TR/webauthn-3/)에 맞춰 제공자 서비스의 후보 조회 및 선택 후 응답 흐름을 구현했다. Chrome 패키지와 공식 신뢰 목록의 서명을 확인하며, 고정 로컬 테스트 원점 및 RP ID만 허용했다. 브라우저가 이 원점을 끝에 슬래시를 붙여 전달하므로 동일 원점의 두 표현만 허용하고 다른 원점·RP·서명은 허용하지 않았다. 실제 사이트나 개인 계정은 사용하지 않았다.
- ES256 키는 AndroidKeyStore의 기기 귀속·내보낼 수 없는 형식으로 보관하고 실제 시스템 사용자 인증을 매번 요구했다. 테스트 메타데이터만 앱 전용 저장소에 두었다. 등록은 attestation none 및 BE/BS=0(백업 불가/미백업)으로 구현했다. 등록의 none attestation 자체가 하드웨어나 제공자 신원을 보증하지는 않으며, 이후 RP가 공개 키와 로그인 서명을 검증하여 보존된 개인 키의 소유를 확인했다. 이 저장 방식과 플래그는 6장의 KIYO 볼트 이동·백업 가능 패스키 목표와 다르다.

### 실제 검증과 증거

| 항목 | 검증 방법 | 결과 |
| --- | --- | --- |
| 제공자 설정 | Android 공식 CredentialManager 설정 API로 화면 열기, 기존 KIYO 기본 자동완성은 유지하고 시제품을 추가 제공자로만 켜기 | 성공. Chrome의 요청을 시제품 서비스에서 수신 |
| 등록 | Chrome 로컬 합성 계정 → 시스템 패스키 생성 선택 화면 → 시제품의 실제 시스템 PIN 인증 → 앱 저장 완료 후 응답 → 로컬 RP 검증 | 성공. RP 등록 1건, 로그인 0건. RP에서 challenge·origin·RP ID 해시·UP/UV·공개 키 형식 검증 |
| 재시작 후 로그인 | 시제품 프로세스 종료 후 재기동(새 PID), 저장 건수 1 확인 → Chrome의 시스템 선택기에서 시제품 합성 계정 추천 → 새로운 시스템 PIN 인증 및 ES256 서명 → RP에서 등록된 공개 키로 서명 검증 | 성공. RP 등록 1건, 검증 로그인 1건. challenge·origin·RP ID 해시·UP/UV 및 사용자 핸들 검증 |
| 저장 실패 | 시제품 내부의 일회용 저장 실패 주입 후 Chrome에서 재등록 요청 및 실제 사용자 인증; 생성한 테스트 키 롤백, 성공 응답을 반환하지 않음 | 성공. Chrome 오류 표시, RP 등록 1건·검증 로그인 1건 그대로, 시제품 저장 건수도 1 유지 |
| RP 검증기 단위 테스트 | `node --test rp/verify.test.mjs` 사용. 정상 등록/로그인 및 재전송, 잘못된 origin/RP ID·UV 없음·서명 변조·백업 플래그·잘못된 challenge·등록 원점 거절 검증 | 8/8 통과. 독립 검토자가 재실행하여 8/8 확인 |
| 독립 검토 | 실제 선택 화면·등록 성공·로그인 성공·저장 실패 캡처, 제공자 코드, RP 검증기, 빌드 APK/매니페스트 점검 | 시제품의 별도 제공자 흐름 및 서명 검증 증거 확인. 기기 원복은 실행 기록 기준 |

시제품 프로젝트에 재현 방법(`README.md`), 합성 RP 및 검증기 코드, 실제 등록/로그인/실패 화면 캡처를 함께 남겼다. 화면의 숫자가 잘리는 부분은 로컬 RP 응답의 검증된 숫자로 재확인했다. (등록 후 1/0, 로그인 후 1/1, 저장 실패 후 1/1.)

### 테스트 환경 원복

시제품 추가 제공자를 끈 뒤 별도 앱과 테스트 자격 증명을 제거했다. 임시 화면 잠금을 제거하여 테스트 전과 같은 잠금 없음(CredentialType NONE, 화면 잠금 비활성)·등록 지문 0개 상태를 확인했다. 기존 KIYO 기본 자동완성 서비스 및 Google 서비스 설정은 동일하고, 기존 KIYO 앱 패키지는 유지되었다. 테스트 연결(ADB reverse) 제거·목록 비어 있음, 로컬 RP 서버 종료·리스닝 포트 없음 확인. 실제 KIYO 볼트와 계정·DB·키에는 접근하거나 변경하지 않았다.

### 남은 판단

- **5.1 저장 구조:** 별도 네이티브 저장소에서는 저장 후 응답 및 저장 실패 차단이 동작했다. 하지만 KIYO의 실제 React WebView 볼트 저장과 `MainActivity(singleTask)` 결과 반환, SQLCipher/볼트 연결, 저장 완료 후 응답 전 강제종료 또는 RP 등록 실패, 양쪽 저장 원자성, 동기화·복원·이동/백업은 미검증이다. 즉, 본제품 저장 방식을 확정한 것은 아니다.
- **5.2 브라우저:** Pixel 에뮬레이터의 Chrome 1개 버전에서 실제 흐름 검증 완료. 갤럭시 실기기 Chrome, Samsung Internet, Whale 및 네이버·카카오 등 실제 환경과 일반 앱/DAL은 미검증이다. 기존 KIYO 앱과 새로운 서비스를 같은 패키지에서 켜는 UX 역시 별도 검증이 필요하다.
- 다양한 서명/원점에서 실제 Android 거절 흐름, 인증 취소·반복 로그인·지문 인증, 동시 요청과 프로세스/기기 재부팅은 추가 E2E가 필요하다. 본 테스트는 실제 PIN 인증을 통한 등록 1건, 프로세스 재시작 후 로그인 1건 및 저장 실패 1건의 좁은 검증이다.
- 결론: Android의 제3자 제공자로서 브라우저 등록·로그인 경로의 가능성은 확인했다. 다음은 갤럭시 실제 브라우저 검증과 KIYO 볼트 저장의 안전한 구조 검증이며, 그 결과를 보고 8장의 본제품 구현 여부를 판단한다.
