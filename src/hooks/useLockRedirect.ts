import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";

/** 잠금 화면이 필요 없는(이미 잠금/파일 선택 흐름인) 경로 */
const UNGUARDED_PATHS = ["/", "/home", "/auth", "/create-vault"];

/**
 * 볼트가 열린 채로 잠기면(자동잠금 등으로 cryptoKey만 지워지면) 지금 화면을 바로 /auth로 바꾼다.
 *
 * useFileAuthGuard는 페이지가 마운트될 때만 검사하므로, 이 처리가 없으면
 * 잠긴 뒤에도 계정 목록/상세가 화면에 남아 있다가 다른 화면으로 이동할 때에야 /auth로 간다.
 * 파일을 닫을 때(clearSession)는 activeFileName도 함께 지워지므로 여기서는 건드리지 않는다.
 */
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
