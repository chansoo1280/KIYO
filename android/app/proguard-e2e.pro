# 난독화 e2e 빌드 전용(-Pe2eMinified=true). 릴리스 빌드에는 쓰지 않는다.
# 계측 테스트가 직접 읽고 쓰는 디버그 훅만 남긴다. 앱 동작에 필요한 keep 규칙은 proguard-rules.pro에 둔다.
-keep class io.github.chansoo1280.kiyo.capacitor.KiyoClipboardPlugin { *; }
-keep class io.github.chansoo1280.kiyo.capacitor.KiyoClipboardPlugin$Companion { *; }
-keep class io.github.chansoo1280.kiyo.capacitor.KiyoSupportPlugin { *; }
-keep class io.github.chansoo1280.kiyo.capacitor.KiyoSupportPlugin$Companion { *; }
-keep class io.github.chansoo1280.kiyo.security.KeystoreManager { *; }
-keep class io.github.chansoo1280.kiyo.security.DatabaseKeyManager { *; }
-keep class io.github.chansoo1280.kiyo.securekey.SecureKeyManager { *; }
-keep class io.github.chansoo1280.kiyo.passkey.service.PasskeyCreateProbe { *; }
-keep class io.github.chansoo1280.kiyo.passkey.service.PasskeyCreateProbe$* { *; }
-keep class io.github.chansoo1280.kiyo.passkey.service.PasskeyRuntime { *; }
-keep class io.github.chansoo1280.kiyo.passkey.service.VaultIndex { *; }
-keep class io.github.chansoo1280.kiyo.passkey.service.VaultStatus { *; }

# 테스트 APK는 앱과 겹치는 라이브러리(AndroidX, Kotlin, 코루틴, Guava)를 앱에서 빌려 쓴다.
# 앱 빌드에서 이 라이브러리가 지워지거나 이름이 바뀌면 계측 테스트가 시작하자마자 죽으므로 그대로 둔다.
# 앱 자체 코드와 SQLCipher, Capacitor는 릴리스와 똑같이 R8을 거친다.
-keep class androidx.** { *; }
-keep interface androidx.** { *; }
-keep class kotlin.** { *; }
-keep class kotlinx.** { *; }
-keep class com.google.common.** { *; }
-keep class org.jspecify.** { *; }
-dontwarn androidx.**

# 테스트가 Capacitor 웹뷰를 R.id로 찾는다. R8이 리소스 ID를 상수로 바꾸고 R 클래스를 지우지 않게 한다.
-keep class **.R$* { *; }
