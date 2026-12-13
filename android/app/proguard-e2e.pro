# 난독화 e2e 빌드 전용(-Pe2eMinified=true). 릴리스 빌드에는 쓰지 않는다.
# 계측 테스트가 직접 읽고 쓰는 디버그 훅만 남긴다. 앱 동작에 필요한 keep 규칙은 proguard-rules.pro에 둔다.
-keep class io.github.chansoo1280.kiyo.capacitor.KiyoClipboardPlugin { *; }
-keep class io.github.chansoo1280.kiyo.capacitor.KiyoClipboardPlugin$Companion { *; }
-keep class io.github.chansoo1280.kiyo.capacitor.KiyoSupportPlugin { *; }
-keep class io.github.chansoo1280.kiyo.capacitor.KiyoSupportPlugin$Companion { *; }
-keep class io.github.chansoo1280.kiyo.security.KeystoreManager { *; }
-keep class io.github.chansoo1280.kiyo.security.DatabaseKeyManager { *; }
-keep class io.github.chansoo1280.kiyo.securekey.SecureKeyManager { *; }
