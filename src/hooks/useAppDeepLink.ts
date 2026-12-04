import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import { useSessionStore } from "@/store/sessionStore";
import { routeFromDeepLink, setPendingRoute } from "@/navigation/pendingRoute";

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
