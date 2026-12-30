import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { KiyoAutofill, type AutofillSaveRequest } from "@/plugins/kiyoautofill";
import {
  buildAccountFromSaveRequest,
  findSaveMatches,
  loginTemplateIdOf,
  replacePassword,
} from "@/models/autofillSaveRequest";
import { useAppResume } from "@/hooks/useAppResume";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore, type SessionState } from "@/store/sessionStore";
import { isAutofillEnabledForFile, useSettingsStore } from "@/store/settingsStore";
import { useTemplateStore } from "@/store/templateStore";
import { recordError } from "@/errorLog";
import { createAccountSheetState, isAccountSheetPath } from "@/pages/Accounts/accountSheetNavigation";

const ENTRY_PATHS = ["/", "/home", "/auth", "/create-vault", "/onboarding"];
const EDIT_PATH = /^\/(accounts|templates)\/(?:new|([^/]+)\/edit)$/;

const MESSAGES = {
  saved: "계정을 저장했습니다.",
  savedWithoutUsername: "계정을 저장했습니다. 아이디는 읽지 못했으니 '수정'을 눌러 넣어 주십시오.",
  passwordReplaced: "비밀번호를 바꿨습니다.",
  alreadySaved: "이미 저장된 계정입니다.",
  expired: "시간이 지나 로그인한 계정을 저장하지 않았습니다.",
  fileChanged: "다른 파일로 바꿔서 로그인한 계정을 저장하지 않았습니다.",
  noFile: "열린 파일이 없어 로그인한 계정을 저장하지 않았습니다.",
  locked: "KIYO가 잠겨서 로그인한 계정을 저장하지 않았습니다.",
  dismissed: "로그인한 계정을 저장하지 않았습니다.",
};

const isUnlocked = (session: SessionState): boolean =>
  session.initialized && (!session.salt || !!session.cryptoKey);

interface Waiting {
  id: string;
  fileName: string;
}

interface Notice {
  text: string;
  path: string | null;
}

export interface SaveChoice {
  request: AutofillSaveRequest;
  accountIds: number[];
}

// 참고: docs/specs/017-autofill-save-request/plan.md
export function useAutofillSaveRequest() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const pathnameRef = useRef(pathname);
  const activeFileName = useSessionStore((state) => state.activeFileName);
  const unlocked = useSessionStore(isUnlocked);
  const allowed = useSettingsStore(
    (state) => state.askToSaveLogins && isAutofillEnabledForFile(state, activeFileName),
  );
  const [waiting, setWaitingState] = useState<Waiting | null>(null);
  const [choice, setChoiceState] = useState<SaveChoice | null>(null);
  const waitingRef = useRef<Waiting | null>(null);
  const choiceRef = useRef<SaveChoice | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const takenIdRef = useRef<string | null>(null);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const setWaiting = useCallback((next: Waiting | null) => {
    waitingRef.current = next;
    setWaitingState(next);
  }, []);

  const setChoice = useCallback((next: SaveChoice | null) => {
    choiceRef.current = next;
    setChoiceState(next);
  }, []);

  const notify = useCallback((text: string, path: string | null = null) => {
    setNotice({ text, path });
  }, []);

  const showAccount = useCallback(
    (accountId: number, text: string) => {
      if (EDIT_PATH.test(pathnameRef.current)) {
        notify(text);
        return;
      }
      const path = `/accounts/${accountId}`;
      notify(text, path);
      const replace = isAccountSheetPath(pathnameRef.current);
      if (!replace && pathnameRef.current !== "/accounts") navigate("/accounts");
      navigate(path, {
        replace,
        state: createAccountSheetState(useSessionStore.getState().activeFileName),
      });
    },
    [navigate, notify],
  );

  const checkRequest = useCallback(async () => {
    if (Capacitor.getPlatform() !== "android") return;
    try {
      const { id, expired } = await KiyoAutofill.getSaveRequest();
      const fileName = useSessionStore.getState().activeFileName;
      if (expired || (id && !fileName)) {
        await KiyoAutofill.discardSaveRequest();
        setWaiting(null);
        notify(expired ? MESSAGES.expired : MESSAGES.noFile);
        return;
      }
      if (!id || !fileName || id === takenIdRef.current) return;
      setNotice(null);
      if (waitingRef.current?.id !== id) setWaiting({ id, fileName });
    } catch (error) {
      recordError(error, "autofill-save");
    }
  }, [notify, setWaiting]);

  const saveNew = useCallback(
    async (request: AutofillSaveRequest) => {
      const templateId = loginTemplateIdOf(useTemplateStore.getState().templates);
      try {
        const account = await useAccountStore
          .getState()
          .addAccount(buildAccountFromSaveRequest(request, templateId, Date.now()));
        showAccount(account.id, request.username ? MESSAGES.saved : MESSAGES.savedWithoutUsername);
      } catch (error) {
        recordError(error, "autofill-save");
      }
    },
    [showAccount],
  );

  const takeRequest = useCallback(
    async ({ id, fileName }: Waiting) => {
      try {
        const { request, remainingMs } = await KiyoAutofill.takeSaveRequest({ id });
        const session = useSessionStore.getState();
        if (!request) {
          await KiyoAutofill.discardSaveRequest();
          notify(MESSAGES.expired);
          return;
        }
        if (session.activeFileName !== fileName || !isUnlocked(session)) {
          notify(session.activeFileName === fileName ? MESSAGES.locked : MESSAGES.fileChanged);
          return;
        }
        const matches = findSaveMatches(useAccountStore.getState().accounts, request);
        if (matches.alreadySaved) {
          showAccount(matches.alreadySaved.id, MESSAGES.alreadySaved);
        } else if (matches.sameUsername.length > 0) {
          const next = { request, accountIds: matches.sameUsername.map((account) => account.id) };
          setChoice(next);
          window.setTimeout(() => {
            if (choiceRef.current !== next) return;
            setChoice(null);
            notify(MESSAGES.expired);
          }, remainingMs);
        } else {
          await saveNew(request);
        }
      } catch (error) {
        recordError(error, "autofill-save");
        notify(MESSAGES.dismissed);
      }
    },
    [notify, saveNew, setChoice, showAccount],
  );

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    KiyoAutofill.setSavePromptAllowed({ allowed }).catch((error: unknown) =>
      recordError(error, "autofill-save"),
    );
  }, [allowed]);

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 앱이 저장 요청으로 열렸는지 마운트 때 한 번 확인한다
    void checkRequest();
    const listener = KiyoAutofill.addListener("saveRequest", () => void checkRequest());
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [checkRequest]);

  useAppResume(checkRequest);

  useEffect(
    () =>
      useSessionStore.subscribe((state, previous) => {
        if (waitingRef.current && waitingRef.current.fileName !== state.activeFileName) {
          setWaiting(null);
          void KiyoAutofill.discardSaveRequest();
          notify(MESSAGES.fileChanged);
        }
        if (choiceRef.current && isUnlocked(previous) && !isUnlocked(state)) {
          setChoice(null);
          notify(MESSAGES.locked);
        }
      }),
    [notify, setChoice, setWaiting],
  );

  useEffect(() => {
    if (!waiting) return;
    if (!unlocked) {
      const { salt, cryptoKey } = useSessionStore.getState();
      if (salt && !cryptoKey && pathname !== "/" && pathname !== "/auth") {
        navigate("/auth", { replace: true });
      }
      return;
    }
    if (ENTRY_PATHS.includes(pathname) || takenIdRef.current === waiting.id) return;
    takenIdRef.current = waiting.id;
    setWaiting(null);
    setChoice(null);
    void takeRequest(waiting);
  }, [waiting, unlocked, pathname, navigate, setChoice, setWaiting, takeRequest]);

  const replaceExisting = useCallback(
    async (accountId: number) => {
      const account = useAccountStore.getState().getAccountById(accountId);
      if (!choice || !account) return;
      setChoice(null);
      try {
        await useAccountStore
          .getState()
          .updateAccount(replacePassword(account, choice.request.password));
        showAccount(accountId, MESSAGES.passwordReplaced);
      } catch (error) {
        recordError(error, "autofill-save");
      }
    },
    [choice, setChoice, showAccount],
  );

  const saveAsNew = useCallback(async () => {
    if (!choice) return;
    setChoice(null);
    await saveNew(choice.request);
  }, [choice, saveNew, setChoice]);

  const dismissChoice = useCallback(() => {
    setChoice(null);
    notify(MESSAGES.dismissed);
  }, [notify, setChoice]);

  const editingAccountId = Number(EDIT_PATH.exec(pathname)?.[2]);

  return {
    choice: choice?.accountIds.includes(editingAccountId) ? null : choice,
    notice: notice && (notice.path === null || notice.path === pathname) ? notice.text : null,
    closeNotice: () => setNotice(null),
    replaceExisting,
    saveAsNew,
    dismissChoice,
  };
}
