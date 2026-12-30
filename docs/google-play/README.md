# Google Play 자료

Play Console에 입력할 앱 정보와 스토어 이미지 모음입니다.

## 구성

- `store-listing.md`: 기본 스토어 등록정보, 앱 액세스 안내, 앱 콘텐츠(데이터 보안 등) 답변, 내부 테스트 출시 노트
- `images/feature-graphic.png`: Play 스토어 기능 그래픽 (1024×500)
- `images/app-icon.png`: `assets/play-store-icon-512.png`를 그대로 옮긴 스토어 아이콘 (512×512)
- `images/phone-01-account-list.png`: 계정 목록 화면
- `images/phone-02-account-detail.png`: 계정 상세 시트 (저장된 패스키 포함)
- `images/phone-03-pin-unlock.png`: PIN 잠금 해제 화면 (지문 로그인 버튼 포함)
- `images/phone-04-vault-list.png`: 볼트 목록 화면

Android 앱은 `FLAG_SECURE`로 화면 캡처를 막기 때문에 기기에서는 스크린샷을 찍을 수 없습니다. 그래서 휴대전화 스크린샷은 같은 React 화면을 웹 프리뷰(`npm run dev`)에서 405×720 뷰포트로 캡처해 9:16 비율(1080×1920)로 만들었습니다. 글꼴은 Android 기본 글꼴(Roboto, Noto Sans KR)로 맞추고, 웹에 없는 패스키·생체인증 상태는 켜진 것으로 흉내 냈습니다. 화면에 보이는 계정은 예시 데이터이며 실제 계정이 아닙니다.

## 제출 전 확인

- Play Console 연락처 이메일을 실제로 모니터링하는 주소로 입력합니다.
- 패키지 이름이 `io.github.chansoo1280.kiyo`로 바뀐 빌드(AAB)를 올리는지 확인합니다. Play Console에서 한 번 정한 패키지 이름은 바꿀 수 없습니다.
- 그래픽과 스크린샷이 현재 출시 빌드의 실제 기능·화면과 일치하는지 확인합니다. 화면이 바뀌었다면 스크린샷을 다시 찍습니다.
- 개인정보처리방침 페이지(https://chansoo1280.github.io/KIYO/privacy/)가 열리는지 확인합니다.
- 스토어 아이콘과 스크린샷을 Play Console의 각 기기 유형 섹션에 업로드합니다.
