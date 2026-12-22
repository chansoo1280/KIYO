# 0004. Android 플랫폼 동작에 맞춘 처리

- 상태: 유효

## 1. 화면 보안 (FLAG_SECURE)
`MainActivity`는 스크린샷, 화면 녹화, 최근 앱 썸네일에서 계정 정보를 가리도록 `FLAG_SECURE`를 켠다. 디버그 빌드에서 계측(E2E) 테스트가 돌 때만 실패 스크린샷을 남기려고 끈다.

## 2. Android 14+ 선제 fill 요청
Android 14+는 화면이 뜨자마자(포커스 전) fill dialog용 요청을 보낸다. 이때 null을 돌려주면 같은 세션에서 필드를 눌러도 다시 요청하지 않아 자동완성이 아예 뜨지 않는다. 그래서 포커스된 노드가 없어도 필드 탐지 결과로 응답한다.

## 3. PendingIntent 플래그
Android 12+(API 31+)는 PendingIntent에 `FLAG_IMMUTABLE`/`FLAG_MUTABLE` 지정을 요구한다. Autofill 프레임워크가 인증 Intent에 extras를 붙여야 하므로 `FLAG_MUTABLE`을 쓴다.

## 4. SaveInfo
fill 응답에 `SaveInfo`를 넣어 로그인할 때 저장 창을 띄운다([017](../specs/017-autofill-save-request/spec.md)). 예전에는 E2E가 저장 창에 막히지 않도록 꺼 두었지만, 추천으로 채운 값을 그대로 쓰면 Android가 묻지 않으므로 기존 E2E에는 뜨지 않는다.
- 화면을 바꾸지 않고 칸만 없애는 로그인도 잡으려고 `FLAG_SAVE_ON_ALL_VIEWS_INVISIBLE`을 켠다.
- 저장 뒤 KIYO는 서비스가 `startActivity`로 먼저 열고 `onSuccess()`를 부른다. `SaveCallback.onSuccess(IntentSender)`는 쓰지 않는다. Android 14 프레임워크는 이 Intent를 로그인한 앱에서 백그라운드 실행 허용 없이 열어서, 그 앱의 targetSdk가 34 이상이면 막힌다. 시스템이 서비스에 연결해 둔 동안(콜백에 답하기 전)에는 서비스가 직접 화면을 여는 것이 허용된다.
- Android 8에서는 저장을 묻지 않는다([017](../specs/017-autofill-save-request/spec.md) P-6).

## 5. 클립보드
- Android 13+: `ClipDescription.EXTRA_IS_SENSITIVE`로 붙여넣기 미리보기에서 값을 가린다. API 33 미만에서도 같은 키 문자열을 넣는다(일부 기기·키보드가 인식).
- 지정 시간 뒤 KIYO가 넣은 값이면 지운다(API 28+ `clearPrimaryClip`, 이전은 빈 값으로 덮어씀).
- Android 10+는 백그라운드 클립보드 읽기를 막아 "아직 KIYO 값인지" 확인할 수 없다. 그때는 KIYO 값일 가능성이 높으므로 지운다.
- 웹 폴백은 클립보드를 읽어 비교할 수 없는 경우가 많아, 마지막으로 넣은 값을 기억했다가 지운다.

## 6. Google 로그인 분할 화면
accounts.google.com은 아이디와 비밀번호 화면이 나뉘어 있어 각 화면의 해당 필드에 +50점을 더 준다(`FieldScorer`, `ViewNodePredicate`).
