# 릴리스 빌드에서 디버그/정보 로그 제거 (도메인, 패키지명 등이 logcat에 남지 않게)
# Log.w / Log.e 는 문제 추적을 위해 남기되, 계정 값은 넣지 않는다.
# 난독화 e2e 빌드는 이 파일을 쓰지 않는다(계측 테스트가 Log.d/i 줄로 앱 동작을 확인한다).
# 제거 여부는 CI android 잡의 scripts/ci/check-release-dex-logs.sh가 릴리스 APK에서 확인한다.
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
}
