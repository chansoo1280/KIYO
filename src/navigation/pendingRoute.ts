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

export function routeFromDeepLink(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "kiyo:") return null;
  const target = `${parsed.host}${parsed.pathname}`.replace(/^\/+|\/+$/g, "");
  switch (target) {
    case "settings":
      return "/settings";
    case "settings/autofill":
      return "/settings/autofill";
    default:
      return null;
  }
}
