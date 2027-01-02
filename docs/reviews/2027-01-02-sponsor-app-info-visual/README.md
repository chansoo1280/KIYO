# KIYO 후원 메뉴 이동: 실제 CI 전후 비교

기준: c9cec922197c117da65da9d74accf3c4b26c1fc2
CI 후보: 3c8f847c701efa6a1f493e0fe05263f24325b0fe
PR #229 head: fab713142f71af9c5b50f8a4965997934b7d51e8
[원본 CI artifact](https://github.com/chansoo1280/KIYO/actions/runs/53231363565/artifacts/18439315663)

전체 158개 상태 중 150개 동일, 8개 변경, 누락·신규 0개. 설정 도움말에서 후원 행이 사라지고 앱 정보 하단에 후원 행과 모금 문구가 추가되었습니다. 변경 전후 이미지는 비교기의 원본과 바이트 단위로 일치합니다. 사용자 승인 대기 중이며 기준은 변경하지 않았습니다.

| 상태 | 이전 크기 | 변경 크기 | SHA-256 이전 | SHA-256 변경 |
|---|---|---|---|---|
| compact/all-pages.spec.ts/about.png | (320, 568) | (320, 568) | 9bffc84d502541f2ae5e208bea540d484d2a2d42e5712216629b1b3ac82f64ec | 633b8d132684b031dedd241c245d0b9ce5585896d9464d30341e9500e84525e6 |
| compact/all-pages.spec.ts/settings-android-fixture.png | (320, 769) | (320, 716) | 0877e09f8efbf8dd92f39558241d18052e5a3434608010a50e0e9d24415f7c91 | bd512ae56f81196dd9430961f6723b0efcb784ee97bf4f00792c54586d985b3f |
| compact/all-pages.spec.ts/settings-dark-large.png | (320, 745) | (320, 692) | 9a5752953da5b57bc4db3cee96b12f48230e5f537a597eaa33a0fa2c5a612a54 | 3fccd0c42b08ee652a1e3f5cc44ba06a14d2964b90231e77931428783dadefed |
| compact/all-pages.spec.ts/settings.png | (320, 719) | (320, 666) | 190370e3b99c5f7ab26cb2285784b485c57d5222933d7e4c555403cfdceb612f | 817cc7af48a08476123f01d80c88e3ee7356d66d6e09f000b2e665ef2c113efc |
| phone/all-pages.spec.ts/about.png | (384, 796) | (384, 796) | da9840f371ab38d135bd22f9e657d4f02bd0faaebd4f1c044d78fa4e39e60525 | 08448d6ee72df4884fba4cc0656831f885ee3a89557c84908973dc18be0bc1a2 |
| phone/all-pages.spec.ts/settings-android-fixture.png | (384, 796) | (384, 796) | feee48ce52f862da6c73bf66ba374c8c41f980ebe1c15cc70ec448b89301bfe0 | 6721f09ab08d14ab9be5fb8300da5a484b93bf9ab89b4e2e2908067258a264b0 |
| phone/all-pages.spec.ts/settings-dark-large.png | (384, 796) | (384, 796) | 1bf714d0e59394b44abe315db66b14b2c778942c32a2033ce3f8e195e440e266 | c06da23912a29ad1f629cc6a6ec2c454fe8ec5b16f91d401935d86fd301ad1f0 |
| phone/all-pages.spec.ts/settings.png | (384, 796) | (384, 796) | 1ce628983fb83de44d2e08072bfbff35185b3c73e7d66b384f105ad8af5bd764 | a9386b1ec8db0dab6b9ebbcd5c870ba7343e1c190c94cf759d4fadc4b41c6471 |

### compact/all-pages.spec.ts/about.png
![변경 전](compact-about-before.png)
![변경 후](compact-about-after.png)
![차이](compact-about-diff.png)

### compact/all-pages.spec.ts/settings-android-fixture.png
![변경 전](compact-settings-android-fixture-before.png)
![변경 후](compact-settings-android-fixture-after.png)
![차이](compact-settings-android-fixture-diff.png)

### compact/all-pages.spec.ts/settings-dark-large.png
![변경 전](compact-settings-dark-large-before.png)
![변경 후](compact-settings-dark-large-after.png)
![차이](compact-settings-dark-large-diff.png)

### compact/all-pages.spec.ts/settings.png
![변경 전](compact-settings-before.png)
![변경 후](compact-settings-after.png)
![차이](compact-settings-diff.png)

### phone/all-pages.spec.ts/about.png
![변경 전](phone-about-before.png)
![변경 후](phone-about-after.png)
![차이](phone-about-diff.png)

### phone/all-pages.spec.ts/settings-android-fixture.png
![변경 전](phone-settings-android-fixture-before.png)
![변경 후](phone-settings-android-fixture-after.png)
![차이](phone-settings-android-fixture-diff.png)

### phone/all-pages.spec.ts/settings-dark-large.png
![변경 전](phone-settings-dark-large-before.png)
![변경 후](phone-settings-dark-large-after.png)
![차이](phone-settings-dark-large-diff.png)

### phone/all-pages.spec.ts/settings.png
![변경 전](phone-settings-before.png)
![변경 후](phone-settings-after.png)
![차이](phone-settings-diff.png)
검토: 설정 목록의 6개 변화는 도움말 마지막 행 제거(작은 화면 높이 53px 감소), 앱 정보 2개 변화는 마지막 항목과 구분선 추가입니다. 인접 기존 행의 반올림/구분선 변화 외 다른 구역의 내용·배치는 동일합니다. 320px 화면에서는 보조 문구가 두 줄로 가독성 있게 표시됩니다.
