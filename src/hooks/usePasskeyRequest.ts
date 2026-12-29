import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { setBackButtonOverride } from "@/navigation/backButtonOverride";
import { startPasskeyRequests, type PasskeyProgress } from "@/persistence/passkeyRequests";

export function usePasskeyRequest() {
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  const { pathname } = useLocation();
  const pathRef = useRef(pathname);
  const [notice, setNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<PasskeyProgress>(null);
  const service = useRef<ReturnType<typeof startPasskeyRequests> | null>(null);

  useEffect(() => { navigateRef.current = navigate; pathRef.current = pathname; }, [navigate, pathname]);
  useEffect(() => {
    const started = startPasskeyRequests({
      progress: setProgress,
      notice: setNotice,
      needsAuth: () => { if (pathRef.current !== "/auth") navigateRef.current("/auth", { replace: true }); },
    });
    service.current = started;
    return () => { started.stop(); service.current = null; };
  }, []);
  useEffect(() => {
    if (!progress) return;
    setBackButtonOverride(() => {
      service.current?.cancel();
      return true;
    });
    return () => setBackButtonOverride(null);
  }, [progress]);

  return {
    progress, notice, cancel: () => service.current?.cancel(),
    closeNotice: () => setNotice(null),
  };
}
