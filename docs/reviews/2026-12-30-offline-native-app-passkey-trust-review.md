# KIYO 오프라인 Android 앱 패스키 지원 및 신뢰 목록 검토

- 검토: 2026-12-30 KST / dev `bcaa43bad6aa0bebcf94ac7c44fe45d619373680` (origin/dev 동일)
- 범위: Android Credential Provider의 네이티브 호출자 신뢰 및 공개 DAL 확인. 실제 계정, 비밀 데이터, APK 설치·등록·로그인 또는 외부 이슈 작성 없음.
- 결론: **빌드 시점에 검증한 앱 인증서 목록을 포함하는 방향을 추천한다. 단, 목록만 추가하면 현재 코드에서는 작동하지 않는다.** 현재 구현은 오프라인 때문이 아니라 웹 origin만 허용하도록 의도적으로 제한되어 있다. 기존 브라우저 경로를 보존하고 네이티브 요청 분기·응답을 별도로 구현한 다음 실기기 검증해야 한다.

## 1. 현재 동작 근거

| 코드/문서 | 확인 결과 |
| --- | --- |
| `android/app/src/main/java/io/github/chansoo1280/kiyo/passkey/caller/TrustedCallers.kt` | `caller.getOrigin(allowlist)`가 null이면 반환한다. `matchOrigin`은 HTTPS 웹 origin만 받는다. 일반 앱 호출자의 native origin 부재는 이 조건에서 탈락한다. 오프라인 유무와 무관하다. |
| `passkey/service/ProviderEntries.kt` 및 `KiyoCredentialProviderService.kt` | begin-create/get 단계에서 신뢰 호출자를 확인하고 미신뢰에는 빈 응답. 볼트 조회/표시 이전에 차단한다. |
| `passkey/ui/PasskeyRelayActivities.kt` | 최종 create/get 단계에서도 검증·요청 fingerprint·패키지 일치를 확인하고 현재 clientDataHash 32바이트를 요구한다. 네이티브 앱은 자체 clientDataJSON이 필요하므로 이 단계에도 수정이 필요하다. |
| `passkey/webauthn/WebAuthn.kt` | 현재 브라우저용 응답의 clientDataJSON은 빈 JSON 객체이며 실제 서명은 브라우저 제공 clientDataHash를 사용한다. 네이티브용 정확한 clientData 구성 및 서명이 필요하다. |
| `scripts/ci/check-passkey-trusted-source.py` / `passkey_trusted_callers.json` | Google 공개 privileged caller 목록 비교를 수행한다. 일반 앱을 여기에 추가해서는 안 된다. |
| `TrustedCallersTest.kt` | null origin, 비 HTTPS origin, 잘못된 패키지/서명 등의 기존 거부 테스트가 이미 존재한다. |
| `docs/specs/018-passkey/spec.md` §12 | 12/27 합의된 후속 작업으로 앱 패키지 + 인증서 + RP ID 검증, DAL 근거, release 업데이트, Android apk-key-hash origin 지원이 명시되어 있다. 이 문서는 기존 계획의 구체화이며 아직 구현 승인·완료를 의미하지 않는다. |
| `docs/reviews/2026-12-26-galaxy-a35-passkey.md` | 실제 웹 로그인/QR 및 Samsung Internet 테스트 확인. Naver native 앱 패스키 성공 근거 아님. |
| `docs/reviews/2026-12-29-galaxy-a35-release.md` | 네이버 앱의 일반 ID/비밀번호 자동완성 확인. 패스키와 다른 기능. 12/25 Pixel9 리뷰에도 네이티브 앱 패스키 성공 기록을 발견하지 못했다. |

Android 14+ (API 34) 시스템 Credential Provider 사용 전제 유지. 앱 전용 사이트가 Credential Manager 호출을 하지 않거나 OS/GMS가 요청 전달 전에 관계를 거부하거나 서버가 native origin을 거부하면 목록으로 해결되지 않는다. KIYO 자체에 인터넷이 필요 없는 것과 인터넷 서비스의 로그인 자체에 네트워크가 필요 없는 것은 별개다.

## 2. 공개 서명 인증서 후보 조사

2026-12-30 KST 직접 HTTPS GET, TLS 검증 유지, redirect 0, JSON 파싱. 아래 도메인의 정확한 `https://<도메인>/.well-known/assetlinks.json`에서 HTTP 200 / application/json(일부 UTF-8 명시), Android 대상과 **get_login_creds 및 handle_all_urls 모두** 확인했다. 개발·내부·테스트 패키지는 제외했다. SHA-256은 실제 설치 APK에서 측정한 것이 아니라 운영사가 공식 게시한 검증 기준이며, 공개키 자체·개인키가 아니다. 앱 이름이나 패키지명만으로 신뢰하지 않는다.

| 후보 | 공식 DAL 도메인(각각 직접 조회) | 공개 Android 패키지 | 인증서 ID |
| --- | --- | --- | --- |
| NAVER | naver.com, nid.naver.com | com.nhn.android.search | N1 |
| Papago | naver.com, nid.naver.com | com.naver.labs.translator | N1 |
| 네이버 카페 | naver.com, nid.naver.com | com.nhn.android.navercafe | N1 |
| 네이버페이 | naver.com, nid.naver.com | com.naverfin.payapp | N1,N2 |
| 네이버웹툰 | naver.com, nid.naver.com | com.nhn.android.webtoon | N1,N3 |
| 카카오톡 | kakao.com, accounts.kakao.com, www.kakao.com | com.kakao.talk | K1,K2 |
| 쿠팡 | coupang.com, www.coupang.com | com.coupang.mobile | C1 |
| 쿠팡이츠 | coupang.com, www.coupang.com | com.coupang.mobile.eats | C1 |
| 11번가 | 11st.co.kr, www.11st.co.kr | com.elevenst | S1 |
| Discord | discord.com | com.discord | D1,D2 |
| Amazon Shopping | amazon.com | com.amazon.mShop.android.shopping | A1 |
| Amazon Shopping | www.amazon.com | com.amazon.mShop.android.shopping | A1,A2 |
| Dropbox | dropbox.com, www.dropbox.com | com.dropbox.android | B1,B2,B3 |
| eBay | ebay.com, www.ebay.com | com.ebay.mobile | E1,E2 |
| LinkedIn | www.linkedin.com | com.linkedin.android | L1 |

```text
N1 0B:8B:85:23:BB:4A:EF:FA:34:6E:4B:DD:4F:BF:7D:19:34:50:56:9A:A1:4A:AA:D4:AD:FD:94:A3:F7:B2:27:BB
N2 89:66:5E:8D:DB:5A:9B:27:0C:52:7F:DE:A9:0D:2A:70:71:AF:FA:66:24:C3:CD:34:1F:14:4D:15:C4:F4:96:47
N3 4F:1A:D5:0C:1F:3E:F5:D0:DA:93:B2:51:63:83:4A:AB:6B:04:19:8A:FF:42:DF:66:2A:E0:E3:D7:F1:63:6B:E1
K1 7E:E7:78:79:CC:5B:62:35:5F:BB:06:19:E9:C1:B2:72:7B:9A:98:40:6B:3F:B3:34:31:D3:E6:54:4C:CA:C7:63
K2 2B:06:CC:3D:47:78:2D:7C:49:7C:07:F1:7C:B5:F8:59:CD:6B:BC:B6:68:29:F3:E6:7B:96:B7:A4:48:20:D2:CE
C1 B2:9F:DC:6C:3B:01:6D:55:2F:EB:E5:07:B8:8A:DD:89:53:16:30:5C:8B:2D:4F:23:F6:19:75:3B:1E:DE:74:E7
S1 06:8E:7F:2C:3E:7A:F5:85:1C:0B:5B:8D:35:2C:7B:89:77:85:26:11:13:74:A1:1E:81:AA:D7:3A:C6:37:D1:CD
D1 3C:39:D2:3C:F9:36:78:49:A5:C6:99:39:56:47:FE:0E:5B:FE:A5:A1:F1:F4:0D:8C:71:7D:DC:70:F8:BF:A1:13
D2 99:03:CA:AD:D3:9C:B4:0B:6A:3E:CB:33:C4:2C:B8:85:65:1D:C4:A8:EA:AE:27:CC:66:56:9D:E8:6B:DD:FC:62
A1 2F:19:AD:EB:28:4E:B3:6F:7F:07:78:61:52:B9:A1:D1:4B:21:65:32:03:AD:0B:04:EB:BF:9C:73:AB:6D:76:25
A2 7C:AC:39:19:37:98:1B:61:34:BD:CE:1F:D9:83:4C:25:31:81:F5:AB:F9:1D:ED:60:78:21:0D:0F:91:AC:E3:60
B1 34:67:B9:09:BE:2A:57:70:43:BB:77:40:63:88:32:0D:F8:82:27:6C:93:7D:09:68:9C:4D:89:41:93:98:4C:01
B2 66:68:7E:F6:9A:75:A2:74:62:63:99:FD:F5:FF:0A:B2:8C:40:BD:11:0A:8B:00:47:2A:84:40:C1:05:2E:98:2A
B3 41:1E:D6:76:C2:1D:98:84:19:EB:5E:5F:BF:49:D8:28:19:5B:B9:B2:43:19:D0:67:88:B8:9D:B8:CD:3A:54:A4
E1 85:B4:01:54:97:15:4D:FA:89:DE:30:87:71:A9:FC:61:A6:4B:19:AF:1A:3F:B0:32:56:E8:CC:3A:79:55:67:E5
E2 9B:3F:9B:A0:2F:AD:D4:EC:0B:48:E0:12:8A:95:27:93:96:BF:58:01:DF:07:6D:09:D9:4F:E3:D8:9D:EC:D6:69
L1 3B:6A:40:3C:A9:1D:56:AB:85:45:17:72:02:03:17:66:40:81:6D:3F:92:3F:92:CC:A1:61:38:F5:CC:3D:07:27
```

**후보와 지원 확정은 다르다.** 공식 DAL 위임은 정확한 도메인-패키지-인증서 연결의 근거이며, 실제 passkey의 RP ID 또는 앱에서 native Credential Manager 사용 여부·서버의 native origin 수락 여부는 별도다. 모든 후보를 자동 활성화하지 않는다. 특히 Amazon은 root와 www의 지문 집합이 다르고, 네이버 root/nid는 관계가 있지만 www.naver.com은 404다. 도메인 접미사나 동일 브랜드를 근거로 신뢰를 확장하면 안 된다.

- github.com, paypal.com, www.paypal.com, accounts.google.com, account.samsung.com, www.samsung.com: 직접 200 JSON이나 해당 파일 내 Android get_login_creds 대상 없음. Google accounts의 web 대상은 Android 앱 신뢰 근거 아님.
- login.coupang.com / linkedin.com: 403, toss.im: 404, www.toss.im: 302, www.bunjang.co.kr: 301, www.kbanknow.com: JSON 파싱 실패. 조회 실패이지 서비스 전체가 미지원임을 뜻하지 않는다. 다른 공식 RP 도메인 근거가 필요하다.
- 네이버 공식 도움말은 Android 앱의 패스키 기능을 안내한다: https://help.naver.com/service/5640/contents/25739?lang=ko&osType=COMMONOS. 이와 DAL을 함께 보면 초기 실기기 확인 대상을 NAVER로 잡기에 충분하다. 단 실제 KIYO 연동의 성공은 미확인.

## 3. 추천 구현

1. 네이티브 전용 관리 파일(예: `passkey_trusted_native_apps.json`)을 기존 privileged caller 목록과 완전히 분리한다. 행은 정확한 packageName, 현재 APK 서명 인증서 SHA-256 집합, 승인된 RP ID, 공식 DAL URL/관계/검증일/원본 해시/목록 버전/검증 상태를 보유한다. 별도 제품 정책상 실제 native 지원이 검증된 행만 APK에 포함한다.
2. Android framework가 전달한 CallingAppInfo를 신뢰 근거로 사용하고 실제 APK 서명 DER의 SHA-256을 계산한다. 앱의 자기 주장, 아이콘, 브랜드명, 요청 JSON의 패키지/임의 origin은 근거가 아니다. 최근 인증서/현재 설치본 서명만 인정하며 과거 signingCertificateHistory에 하나만 맞는다고 현재 미승인 키를 허용하지 않는다. 최초 구현은 복수 동시 서명 등 모호한 경우 거부; 서명 변경은 공식 DAL 다시 검증하고 실제 앱 별 확인한다.
3. AndroidX `isOriginPopulated()`로 privileged origin이 없는 정상 네이티브 호출을 구분한다. origin이 제공된 요청은 기존 브라우저 검증으로만 처리하고, 실패하면 네이티브로 우회하지 않는다. native는 정확한 패키지·현재 서명·RP ID 삼중 일치 확인 후에만 후보를 보여준다. unknown/mismatch/expired/revoked는 fail closed. begin과 final create/get/unlock에서 동일한 신뢰 결과(종류, 패키지, 현재 cert, RP ID, catalog version, 요청 fingerprint) 재검증. Android 제공 caller가 없거나 위조 가능 인텐트로 직접 들어온 경우 차단한다.
4. native의 challenge/type/origin을 규격에 맞게 구성한다. origin은 실제 호출 앱 서명 인증서의 SHA-256을 base64url(no padding)로 인코딩한 Android apk-key-hash origin이며 등록과 assertion용 정확한 clientDataJSON을 반환한다. assertion은 반환한 동일 바이트의 SHA-256과 authenticatorData에 서명한다. JSON에 입력된 임의 hash는 신뢰하지 않는다. privileged 브라우저 경로의 clientDataHash 및 기존 응답은 유지한다. 유효 challenge, rpIdHash, UV/UP, allow/exclude 목록 및 기존 볼트 잠금·암호화는 완화하지 않는다.
5. 릴리스 전에 CI에서 공식 HTTPS exact-domain endpoint, 200, JSON, no redirect, 관계, 실제 공개 cert 일치와 중복·테스트 앱·만료 여부 검증. 운영자 리뷰 승인 전 변경을 자동 도입하지 않는다. 설치 이후 KIYO는 네트워크 확인을 하지 않고 APK에 포함된 정적 목록만 검사한다. 앱 업데이트는 목록 업데이트도 포함한다. 패키지 변경·키 교체·공식 위임 취소 발견 시 해당 행 삭제/갱신과 긴급 릴리스. 검증 유효기간(예: 180일)을 지정하는 보수적 방안은 별도 결정 필요: 오래된 버전은 native만 fail-closed하고 기존 볼트 및 웹 기능은 계속 허용하는 UX 권장. 기기 시계 변경으로 완전한 실시간 폐기를 보장하지 못하므로 오래된 APK의 위험 명시.
6. 지원 요청 링크는 외부 공개 GitHub 이슈로 사용자 직접 이동하는 별도 기능. 앱 동작 중 자체 네트워크 연결이나 자동 이슈 작성 없음. 이슈 신청 자체는 신뢰 승인 아님. 사용자가 임의 서명/도메인을 영구 승인하는 예외 제공 금지.

## 4. 검증/출시 단계

| 단계 | 합격 조건 |
| --- | --- |
| 기존 거부 RED 및 회귀 | synthetic null origin 네이티브는 현재 거부, 기존 HTTPS·privileged 브라우저 동작 유지. 미신뢰 origin을 네이티브로 재분기하지 않음. |
| 정적 목록 단위 테스트 | valid tuple만 허용. wrong package, cert, RP, suffix, unknown/revoked/expired, malformed/multi-current signer, stale 목록, signing rotation, debug/release 경계 거부. |
| 요청 단계 통합 | create/get/lock/unlock/final 모두 동일한 caller 및 정책; 미신뢰에는 후보/계정명/credentialId 노출 없음. challenge 변조·리플레이·서명 불일치 거부. |
| 합성 Android 테스트 | 테스트 전용 앱 caller origin absent, 등록·서명 검증까지 local synthetic RP에서 확인. 네이티브 응답 JSON의 challenge/type/origin 정확히 검증, 서명 base와 실제 bytes 일치. release에 synthetic trust 키 포함 금지. |
| 실제 NAVER 앱 | 운영자 통제 테스트 기기/본인 테스트 계정으로 정확한 실제 요청 RP와 호출자 인증서 확인, 브라우저에서 생성한 키를 앱에서 로그인 및 반대 방향, 생성/조회, 잘못된 인증서 거부, 잠금 상태 확인. 실제 테스트는 승인 후 별도 시행. |
| 오프라인 | KIYO 런타임 요청이 없는 상태에서 synthetic local RP 성공. 온라인 서비스는 인터넷 요구 가능하므로 OS/앱/서버 문제와 KIYO trust rejection 구분. 네트워크 권한 추가 없음. |
| 초기 출시 | NAVER 한 앱 우선, 검증 통과 후 카카오톡·쿠팡·11번가 등 후보를 개별 추가. 앱 요청을 처리해도 공식 위임과 실기기 근거 없으면 보류. |

추가 결정 필요: 최초 네이티브 지원 범위(네이버 우선 권장), 목록 만료 정책(기간·긴급 업데이트 UX). 현재 코드나 native trust 목록은 이 보고서 작성으로 변경하지 않았다.

## 5. 공식 참고 자료

- Android Credential provider: https://developer.android.com/identity/sign-in/credential-provider
- AndroidX CallingAppInfo: https://developer.android.com/reference/kotlin/androidx/credentials/provider/CallingAppInfo
- Android Credential Manager prerequisites: https://developer.android.com/identity/credential-manager/prerequisites
- Google DAL statement file requirements: https://developers.google.com/digital-asset-links/v1/create-statement.html
- Credential sharing setup: https://developers.google.com/identity/credential-sharing/set-up
- DAL check API: https://developers.google.com/digital-asset-links/reference/rest/v1/assetlinks/check
- WebAuthn: https://www.w3.org/TR/webauthn-3/
- 공개 DAL 출처: 위 후보 표 각 도메인의 /.well-known/assetlinks.json (정확한 호스트별 직접 검증).

## 6. 별도 사용자 요청: 지원 앱 추가 요청 링크

별도 worktree `C:\Github\KIYO-passkey-app-request`, branch `feat/passkey-app-request`, dev 동일 기준. 패스키 설정에 visible link, 공개 이슈 민감 정보 경고, `.github/ISSUE_TEMPLATE/passkey-app-request.yml` 공개 입력 양식 추가. GitHub Issues 활성화 확인: https://github.com/chansoo1280/KIYO/issues. 양식은 default branch에도 배포된 후 실제 GitHub 템플릿 링크가 사용 가능하다(현재 local only). 기존 앱 정보 외부 링크 패턴 재사용, target blank + noopener noreferrer, URL 상수만 사용. 테스트: PasskeyPage.test.tsx 6/6 PASS, 23-passkey-settings.spec.ts Chromium 3/3 PASS. 물리 Android의 실제 외부 브라우저 이동은 미검증. 이슈 자체 제출 없음. commit/push/merge 없음.

## 7. Pixel 9 실제 공식 Play Store APK 서명 대조 (2026-12-30 KST)

사용자가 실행해 둔 AVD `Pixel_9` / `emulator-5554`, API 37, qemu=1 확인. 오프라인으로 표시된 다른 ADB 연결은 사용하지 않았다. 기존 설치 앱은 APK 서명 검사만, 미설치 앱은 공식 Google Play 상세에서 무료 설치만 사용한다. 로그인/동의/유료 구매/앱 계정·볼트 데이터 조회/패스키 생성은 시행하지 않음. APK 임시 로컬 복사본은 검증 후 각각 삭제. `apksigner verify --print-certs`의 실제 **Signer #1 certificate SHA-256 digest**만 공식 DAL 기준과 비교(Play source stamp는 별개). `dumpsys package <pkg>`에서 버전과 installerPackageName=com.android.vending 확인.

| 앱 | 버전 / versionCode | 실제 확인 시각 KST | 결과 |
| --- | --- | --- | --- |
| NAVER / com.nhn.android.search | 12.24.72 / 12247201 | 11:12:16 | PASS N1 / 공식 naver.com·nid.naver.com 모두 일치 (기존 설치) |
| Papago / com.naver.labs.translator | 1.13.1 / 11301090 | 11:15:41 | PASS N1 / 공식 naver.com·nid.naver.com 모두 일치 |
| 네이버 카페 / com.nhn.android.navercafe | 26.1214.2 / 30000050 | 11:17:10 | PASS N1 / 공식 naver.com·nid.naver.com 모두 일치 |
| 네이버페이 / com.naverfin.payapp | 3.11.1 / 3110110 | 11:18:15 | PASS N1 / 공식 naver.com·nid.naver.com 모두 일치 (N2는 이 설치본의 현재 서명 아님) |
| 네이버 웹툰 / com.nhn.android.webtoon | 2.50.0 / 25000400 | 11:18:39 | PASS N1 / 공식 naver.com·nid.naver.com 모두 일치 (N3는 이 설치본의 현재 서명 아님) |
| 카카오톡 / com.kakao.talk | 26.11.1 / 29261110 | 11:20:35 | PASS K2 / 공식 kakao.com·accounts.kakao.com·www.kakao.com 모두 일치 |
| 쿠팡 / com.coupang.mobile | 9.5.6 / 2409560 | 11:21:16 | PASS C1 / 공식 coupang.com·www.coupang.com 모두 일치 |
| 쿠팡이츠 / com.coupang.mobile.eats | 1.28.0 / 1028004 | 11:21:52 | PASS C1 / 공식 coupang.com·www.coupang.com 모두 일치 |
| 11번가 / com.elevenst | 10.4.8 / 104800 | 11:22:26 | PASS S1 / 공식 11st.co.kr·www.11st.co.kr 모두 일치 |
| Discord / com.discord | 359.24 - Stable / 359024 | 11:23:26 | PASS D1 / 공식 discord.com 일치 |
| Amazon Shopping / com.amazon.mShop.android.shopping | 32.21.0.100 / 1243270506 | 11:24:07 | PASS A1 / 공식 amazon.com·www.amazon.com 모두 일치 |
| Dropbox / com.dropbox.android | 502.2.2 / 50220200 | 11:24:42 | PASS B1 / 공식 dropbox.com·www.dropbox.com 모두 일치 |
| eBay / com.ebay.mobile | 미설치 | 11:27~11:28 | 검증 불가: Google Play가 이 버전과 기기가 호환되지 않는다고 표시(Your device isn't compatible with this version). 설치 기다림 3분 후 중단. 외부 APK·우회·다른 기기 시도 없음. |
| LinkedIn / com.linkedin.android | 4.1.1288 / 219600 | 11:29:22 | PASS L1 / 공식 www.linkedin.com 일치 |

**최종: 14개 대상 중 13개 공식 Play APK 실제 서명 일치, 0개 불일치, 1개 호환성 문제로 미검증(eBay).** 13개의 실제 현재 서명은 모두 공식 DAL의 해당 패키지·도메인에서 공개된 지문과 정확히 일치했고, 모두 com.android.vending 설치 출처 확인. 기존 NAVER는 설치되어 있었고, 나머지 12개는 공식 Play Store에서 설치했다. 설치 후 앱은 그대로 두었으며 기존 앱 삭제·계정 로그인·패스키 등록은 하지 않았다. eBay의 공식 DAL 지문 후보는 유지하되 실제 검증 완료로 표시하지 않는다. KIYO에서 실제 native passkey RP ID 및 인증 기능 성공은 여전히 미확인이다.
