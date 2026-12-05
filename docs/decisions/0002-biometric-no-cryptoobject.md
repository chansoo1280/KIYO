# 0002. 생체인증에서 CryptoObject 미사용

- 상태: 유효
- 관련 코드: `BiometricAuthHelper.kt`, `SecureKeyManager.kt`

## 상황
생체 잠금 해제는 볼트 키를 `kiyo_secure_master_key`(BIOMETRIC_STRONG 인증 필요, 유효시간 30분, 생체 재등록 시 무효화)로 감싸 저장하고 꺼낸다. 헌법 §5의 허용 예외다.

## 결정
`BiometricPrompt.authenticate(CryptoObject)`를 쓰지 않는다. CryptoObject 없는 프롬프트로 먼저 인증해 키의 30분 유효창을 연 뒤, 그 안에서 `cipher.init` + `doFinal`을 한다. `SecureKeyManager.encrypt/decrypt`도 CryptoObject 없이 호출된다.

## 이유
2026-08-27 실측: Keystore2에서 `cipher.init()`이 `UserNotAuthenticatedException` 없이 성공해도 op handle이 지연·정리되어, `authenticate(CryptoObject)` 시점에 "Crypto primitive not initialized"로 크래시가 났다.

Keystore가 실제 강한 생체 인증 토큰을 확인하므로 인증 없이 키를 쓸 수는 없다. 키가 인증 필요 키라서 `doFinal`은 유효창 안에서만 성공하고, 창이 닫히면 `UserNotAuthenticatedException`이 난다.

다만 CryptoObject 방식과 완전히 같지는 않다. CryptoObject는 인증 한 번을 그 연산 하나에 묶지만, 이 방식은 인증 후 30분 동안 같은 앱 프로세스 안의 다른 연산도 키를 쓸 수 있다. 앱 프로세스가 장악된 경우만 문제가 되므로 남은 위험으로 받아들인다(docs/reviews/2026-12-04-security-audit.md M-3).

## 그 밖의 처리
- 지문·얼굴을 한 번 못 알아본 경우(`onAuthenticationFailed`)는 실패로 끝내지 않는다. 프롬프트가 그대로 떠 있어 다시 시도할 수 있고, 너무 많이 틀리면 시스템이 잠그고 `onAuthenticationError`로 끝난다.
- 저장된 IV·암호문이 현재 Keystore 키와 맞지 않으면(남은 키 데이터, 재등록 반복으로 오염) 손상으로 보고 재등록을 요구한다.
- 키 사용 가능 여부 확인 중 `UserNotAuthenticatedException`은 "키는 유효, 인증만 필요"로 본다. `KeyPermanentlyInvalidatedException`(생체 변경)이면 키를 지우고 새로 만든다.
