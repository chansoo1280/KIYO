# 0006. 첫 화면 볼트 불러오기 타임아웃과 재시도

- 상태: 유효
- 관련 코드: `src/pages/RootRedirect.tsx`

## 상황
Dexie가 close → reopen하는 동안 진행 중이던 읽기가 reject도 resolve도 하지 않는 경우가 있다. `RootRedirect`가 그 작업을 await하면 "계정을 불러오는 중..."이 끝나지 않는다.

## 결정
볼트 불러오기(`loadVaultToStores`) 시도마다 3초 타임아웃을 두고, 타임아웃 또는 "store not ready"면 한 번 재시도한다. 그 밖의 오류나 재시도 실패는 오류 화면을 보여 준다.

## 이유
3초는 정상 초기화와 경합 흡수 여유를 합친 값이며, E2E의 10초 예산 안에 들어온다. 경합으로 store `setState`가 빠진 경우도 재시도로 흡수된다.
