# 난독화 e2e 빌드의 테스트 APK. 테스트 코드는 줄이거나 이름을 바꾸지 않고,
# 앱 쪽 클래스 참조만 앱의 R8 매핑을 따르게 한다(그래서 -dontobfuscate는 쓰지 않는다).
-dontshrink
-dontoptimize
-keep class ** { *; }
-keepattributes *
-ignorewarnings
