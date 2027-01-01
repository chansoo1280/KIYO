# 0002. 생체인증에서 CryptoObject 미사용

- 상태: 유효
- 관련 코드: `BiometricAuthHelper.kt`, `SecureKeyManager.kt`

## 상황
생체 잠금 해제는 볼트 키를 `kiyo_secure_master_key`(BIOMETRIC_STRONG 인증 필요, 유효시간 1분, 생체 재등록 시 무효화)로 감싸 저장하고 꺼낸다. 헌법 §5의 허용 예외다.

## 결정
`BiometricPrompt.authenticate(CryptoObject)`를 쓰지 않는다. CryptoObject 없는 프롬프트로 먼저 인증해 키의 1분 유효창을 연 뒤, 그 안에서 `cipher.init` + `doFinal`을 한다. `SecureKeyManager.encrypt/decrypt`도 CryptoObject 없이 호출된다.

## 이유
2026-08-27 실측: Keystore2에서 `cipher.init()`이 `UserNotAuthenticatedException` 없이 성공해도 op handle이 지연·정리되어, `authenticate(CryptoObject)` 시점에 "Crypto primitive not initialized"로 크래시가 났다.

Keystore가 실제 강한 생체 인증 토큰을 확인하므로 인증 없이 키를 쓸 수는 없다. 키가 인증 필요 키라서 `doFinal`은 유효창 안에서만 성공하고, 창이 닫히면 `UserNotAuthenticatedException`이 난다.

다만 CryptoObject 방식과 완전히 같지는 않다. CryptoObject는 인증 한 번을 그 연산 하나에 묶지만, 이 방식은 인증 후 1분 동안 같은 앱 프로세스 안의 다른 연산도 키를 쓸 수 있다. 앱 프로세스가 장악된 경우만 문제가 되므로 남은 위험으로 받아들인다(docs/reviews/2026-12-04-security-audit.md M-3).

유효시간은 30분에서 1분으로 줄였다(2026-12-29). 유효창 안에서는 새로 등록한 지문으로도 옛 키를 쓸 수 있기 때문이다. 키는 인증 직후에만 쓰므로 인증 횟수는 늘지 않는다. 자동완성 키는 따로 있어 30분 그대로다([0003](0003-autofill-key-lifecycle.md)). 전에 등록한 키는 다시 등록할 때 바뀐다.

## 그 밖의 처리
- 지문·얼굴을 한 번 못 알아본 경우(`onAuthenticationFailed`)는 실패로 끝내지 않는다. 프롬프트가 그대로 떠 있어 다시 시도할 수 있고, 너무 많이 틀리면 시스템이 잠그고 `onAuthenticationError`로 끝난다.
- 저장된 IV·암호문이 현재 Keystore 키와 맞지 않으면(남은 키 데이터, 재등록 반복으로 오염) 손상으로 보고 재등록을 요구한다.
- 생체 인증에 성공한 직후에도 키를 쓸 수 없으면(`InvalidKeyException`) 생체 등록이 바뀌어 못 쓰게 된 키로 본다. 등록할 때는 늘 키를 새로 만들고, 잠금 해제 때는 다시 등록하라고 안내한다([biometric-unlock.md](../specs/biometric-unlock.md) 5장).

## 패스키 잠금 해제 (018)

패스키를 사용하기 위한 기기 인증은 네이티브에서 이번 요청에 대해 직접 받은 인증의 증명만 인정한다. React가 보낸 신호 또는 기존 Keystore 인증 유효창을 증명으로 간주하지 않는다. 기존 볼트의 생체 잠금 해제는 여전히 등록된 생체 키를 사용하되, 인증 시작 때의 볼트와 세션을 저장 Coordinator의 줄 안에서 확인하고 파일을 실제로 복호화한 뒤에만 열린 볼트와 계정 목록을 갱신한다. 다른 파일을 선택했거나 검증 중 잠긴 경우에는 이전 인증 응답을 폐기한다.

한 번의 인증을 함께 쓰는 최적화는 네이티브에서 요청별 인증과 일회용 표를 검증하고 지원 실기기에서 확인한 경우에만 사용한다. 확인되지 않은 경로에서는 기존 잠금 해제와 패스키 기기 인증을 따로 받는다. 이 변경은 새 기기 키나 비밀 키의 볼트 밖 사본을 만들지 않는다.
