import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import { useSessionStore } from "@/store/sessionStore";
import { routeFromDeepLink, setPendingRoute } from "@/navigation/pendingRoute";

/**
 * kiyo:// 딥링크 처리 (Android).
 * - 콜드 스타트: App.getLaunchUrl()
 * - 실행 중: appUrlOpen 이벤트
 *
 * 볼트가 열려 있으면 바로 이동하고, 아니면 목적지를 보관한 뒤 `/`로 보내
 * RootRedirect → (Auth) 흐름이 끝난 다음 그 경로로 가게 한다.
 */
export function useAppDeepLink(): void {
  const navigate = useNavigate();

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;

    let cancelled = false;
    let listener: PluginListenerHandle | null = null;

    const handleUrl = (url: string | undefined) => {
      if (cancelled || !url) return;
      const route = routeFromDeepLink(url);
      if (!route) return;
      if (useSessionStore.getState().cryptoKey) {
        navigate(route);
        return;
      }
      setPendingRoute(route);
      navigate("/", { replace: true });
    };

    App.getLaunchUrl()
      .then((result) => handleUrl(result?.url))
      .catch(() => {});

    App.addListener("appUrlOpen", (event) => handleUrl(event.url)).then((l) => {
      if (cancelled) {
        l.remove();
      } else {
        listener = l;
      }
    });

    return () => {
      cancelled = true;
      listener?.remove();
      listener = null;
    };
  }, [navigate]);
}

export function AppDeepLinkHandler(): null {
  useAppDeepLink();
  return null;
}
