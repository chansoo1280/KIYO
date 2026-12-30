# Google Play 기본 스토어 등록정보

## 기본 정보

| 항목 | 값 |
| --- | --- |
| 앱 이름 | KIYO - 비밀번호 관리자 |
| 기본 언어 | 한국어 (ko-KR) |
| 앱/게임 | 앱 |
| 유료/무료 | 무료 |
| 카테고리 | 도구 (Tools) |
| 태그 | 비밀번호 관리자, 보안, 개인정보 보호 |
| 패키지 이름 | `io.github.chansoo1280.kiyo` |
| 웹사이트 | https://chansoo1280.github.io/KIYO/ |
| 개인정보처리방침 | https://chansoo1280.github.io/KIYO/privacy/ |
| 소스 코드 | https://github.com/chansoo1280/KIYO (MIT 라이선스) |
| 지원 이메일 | **Play Console에 실제 문의를 받을 이메일 주소 입력** |
| 지원 기기 | Android 8.0(API 26) 이상 휴대전화 |

## 간단한 설명

비밀번호를 기기 안에만 암호화해 저장하는 오프라인 비밀번호 관리자

## 자세한 설명

비밀번호와 로그인 계정을 내 기기 안에만 안전하게 보관하세요.

KIYO는 인터넷 권한이 없는 오프라인 비밀번호 관리자입니다. 서버도, 클라우드 동기화도, 회원 가입도 없습니다. 입력한 계정정보는 내가 정한 PIN으로 만든 키(PBKDF2)로 AES-GCM 암호화되어 기기에만 저장됩니다.

- PIN으로 잠그는 암호화 데이터 파일, 여러 파일을 나눠 관리
- Android 자동완성으로 앱과 웹사이트 로그인 화면에 아이디·비밀번호 채우기
- Android 14 이상에서 Chrome, 삼성 인터넷 등 주요 브라우저와 지원하는 앱의 패스키 저장과 로그인
- 지문·얼굴 생체인증으로 잠금 해제 (선택)
- 정해 둔 시간이 지나면 자동 잠금
- 복사한 비밀번호는 30초 뒤 또는 잠글 때 클립보드에서 자동 삭제
- 별도 비밀번호로 암호화한 파일로 내보내기와 가져오기
- 직접 고른 폴더에 암호화된 자동 백업
- 템플릿으로 로그인 외의 정보도 원하는 항목으로 저장
- 태그, 즐겨찾기, 검색으로 빠르게 찾기
- 강력한 비밀번호 생성기
- 스크린샷과 최근 앱 미리보기 차단

광고, 분석 도구, 오류 보고 도구를 쓰지 않으며 어떤 데이터도 수집하지 않습니다. KIYO는 소스 코드가 공개된 오픈소스(MIT 라이선스) 앱입니다.

## 검토자용 앱 액세스 안내

Play Console의 앱 액세스 항목은 "모든 기능을 특별한 액세스 권한 없이 사용할 수 있음"을 선택합니다. 로그인 세부정보 안내가 필요한 경우 아래 영어 문구를 사용합니다.

**Name**

No login required

**Username / password**

Leave blank.

**Other access information**

This app has no accounts, no login and no server. On first launch, tap “파일 생성” (Create file), enter any file name, then set any PIN of 4–20 characters. All features are available after that. Biometric unlock is optional and can be turned on in Settings > 잠금·인증 (Lock & authentication). To test autofill, open Android Settings > Passwords & accounts (or Autofill service), choose KIYO, save an account in KIYO, then focus a login field in another app or browser.

## 앱 콘텐츠

| 항목 | 답변 |
| --- | --- |
| 개인정보처리방침 | https://chansoo1280.github.io/KIYO/privacy/ |
| 광고 | 광고 없음 |
| 앱 액세스 | 특별한 액세스 권한 없이 모든 기능 사용 가능 (로그인 없음) |
| 콘텐츠 등급 | 설문에서 폭력·성적 콘텐츠·도박·사용자 간 소통·위치 공유 모두 "아니요" |
| 타겟층 | 18세 이상 (아동 대상 아님) |
| 뉴스 앱 | 아니요 |
| 교육 앱 | 아니요 |
| 정부 앱 | 아니요 |
| 금융 기능 | 해당 없음 |
| 건강 앱 | 아니요 |

### 데이터 보안

| 질문 | 답변 |
| --- | --- |
| 앱에서 필수 사용자 데이터 유형을 수집하거나 공유하나요? | 아니요 |
| 수집하는 데이터 | 없음 |
| 공유하는 데이터 | 없음 |

근거: 앱에 인터넷 권한(`android.permission.INTERNET`)이 없어 기기 밖으로 데이터를 보낼 수 없습니다. 계정정보는 기기에 암호화되어 저장되고, 백업 파일은 사용자가 직접 고른 폴더에만 저장됩니다. Google 정책상 기기에서만 처리되고 기기 밖으로 전송되지 않는 데이터는 "수집"에 해당하지 않습니다.

### 자동완성 서비스 사용 고지

KIYO는 `AutofillService`를 제공합니다. 다른 앱의 로그인 화면 구조를 기기 안에서 읽어 입력란을 찾고, 사용자가 고른 계정만 채웁니다. 이 정보는 저장하거나 전송하지 않습니다. 개인정보처리방침 3항에 같은 내용이 있습니다.

### 패스키 제공자 사용 고지

KIYO는 Android 14 이상에서 `CredentialProviderService`를 제공합니다. 허용한 브라우저 또는 앱이 보낸 사이트 주소와 요청 값으로 패스키를 만들거나 서명하고, 공개 키와 서명만 요청한 브라우저 또는 앱에 돌려줍니다. 앱 서명·사이트 관계는 기기에 내장된 공개 신뢰 목록으로 검증합니다. 비밀 키는 암호화된 볼트와 암호화된 백업에만 있습니다. 개인정보처리방침 3항에 같은 내용이 있습니다.

## 내부 테스트 출시 노트

**출시명:** `0.2.0 (내부 테스트 1차)` (빌드의 `versionName`은 `package.json`의 `version`을 따르므로 실제 값에 맞춥니다)

**출시 노트:**

```
<ko-KR>
초기 내부 테스트 버전입니다. 암호화 저장, 자동완성, 생체인증 잠금 해제, 내보내기·가져오기, 자동 백업 기능을 확인할 수 있습니다.
</ko-KR>
```

## 이미지 파일

- 기능 그래픽: `images/feature-graphic.png` — 1024×500, 24비트 PNG
- 앱 아이콘: `images/app-icon.png` — 512×512, 24비트 PNG
- 휴대전화 스크린샷: `images/phone-*.png` — 각각 1080×1920, 9:16, 4장

앱 아이콘과 기능 그래픽은 스토어 등록용 이미지입니다. 휴대전화 스크린샷은 실제 앱 화면을 웹 프리뷰에서 캡처한 것이며, 별도의 화면을 만들어 넣지 않았습니다. 화면 속 계정은 예시 데이터입니다.
