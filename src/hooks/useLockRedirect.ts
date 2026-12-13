import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";

const UNGUARDED_PATHS = ["/", "/home", "/auth", "/create-vault", "/error-log"];

export function useLockRedirect(): void {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    return useSessionStore.subscribe((state, prev) => {
      const locked = prev.cryptoKey !== null && state.cryptoKey === null;
      if (!locked || !state.activeFileName) return;
      if (UNGUARDED_PATHS.includes(pathnameRef.current)) return;
      navigate("/auth", { replace: true });
    });
  }, [navigate]);
}

export function LockRedirectHandler(): null {
  useLockRedirect();
  return null;
}
