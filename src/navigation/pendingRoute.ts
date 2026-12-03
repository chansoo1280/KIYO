/**
 * 잠금 해제/초기 로딩이 끝난 뒤 이동할 경로를 메모리에 잠시 보관한다.
 *
 * 외부 진입(예: 시스템 자동완성 설정의 톱니바퀴 → kiyo://settings)이
 * 잠긴 볼트 상태에서 들어오면, RootRedirect/Auth가 기본 목적지(/accounts)
 * 대신 이 경로로 보낸다. 한 번 꺼내면 비워진다.
 */
let pendingRoute: string | null = null;

export function setPendingRoute(route: string): void {
  pendingRoute = route;
}

export function consumePendingRoute(fallback: string): string {
  const route = pendingRoute ?? fallback;
  pendingRoute = null;
  return route;
}

export function peekPendingRoute(): string | null {
  return pendingRoute;
}

/** kiyo:// 딥링크 URL을 앱 내부 경로로 바꾼다. 모르는 링크는 null. */
export function routeFromDeepLink(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "kiyo:") return null;
  // kiyo://settings → host "settings"
  const target = parsed.host || parsed.pathname.replace(/^\/+/, "");
  switch (target) {
    case "settings":
      return "/settings";
    default:
      return null;
  }
}
