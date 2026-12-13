import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { fileTable } from "@/database/fileTable";
import { useSessionStore } from "@/store/sessionStore";
import { activatePlaintextVault } from "@/persistence/vaultPersistence";
import { devLog } from "@/utils/devLog";

export interface FileAuthStatus {
  activeFileName: string | null;
  encrypted: boolean;
  cryptoKey: CryptoKey | null;
}

export function useFileAuthGuard() {
  const navigate = useNavigate();

  useEffect(() => {
    let mounted = true;

    const checkFileAndNavigate = async () => {
      try {
        const sessionActiveFileName = useSessionStore.getState().activeFileName;
        const { cryptoKey } = useSessionStore.getState();

        if (!mounted) return;

        if (!sessionActiveFileName) {
          navigate("/", { replace: true });
          return;
        }
        const { encrypted } = await fileTable.getFileInfo(sessionActiveFileName);
        if (!mounted) return;
        if (encrypted) {
          if(!cryptoKey) {
            navigate("/auth", { replace: true });
            return;
          }
        } else {
          await activatePlaintextVault(sessionActiveFileName);
        }
          
      } catch (error) {
        devLog.error("useFileAuthGuard: getFileInfo failed:", error instanceof Error ? error.message : String(error), error);
      }
    };

    checkFileAndNavigate();

    return () => {
      mounted = false;
    };
  }, [navigate]);
}