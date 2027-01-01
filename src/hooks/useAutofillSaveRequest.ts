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
import type { Account } from "@/models/account";
import { useSessionStore, type SessionState } from "@/store/sessionStore";
import { isAutofillEnabledForFile, useSettingsStore } from "@/store/settingsStore";
import { useTemplateStore } from "@/store/templateStore";
import { recordError } from "@/errorLog";
import { vaultEpoch } from "@/persistence/vaultWriteQueue";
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
  targetChanged: "계정이 변경되어 로그인한 계정을 저장하지 않았습니다. 다시 저장해 주십시오.",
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
  candidates: Account[];
  fileName: string;
  epoch: number;
  expiresAt: number;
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
  const choiceTimerRef = useRef<number | null>(null);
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
    if (choiceTimerRef.current !== null) window.clearTimeout(choiceTimerRef.current);
    choiceTimerRef.current = null;
    choiceRef.current = next;
    setChoiceState(next);
  }, []);

  useEffect(() => () => {
    if (choiceTimerRef.current !== null) window.clearTimeout(choiceTimerRef.current);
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
          const next = { request, accountIds: matches.sameUsername.map((account) => account.id),
            candidates: matches.sameUsername, fileName, epoch: vaultEpoch(), expiresAt: Date.now() + remainingMs };
          setChoice(next);
          choiceTimerRef.current = window.setTimeout(() => {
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
        if (choiceRef.current && choiceRef.current.fileName !== state.activeFileName) {
          setChoice(null);
          notify(MESSAGES.fileChanged);
        } else if (choiceRef.current && isUnlocked(previous) && (!isUnlocked(state) || previous.cryptoKey !== state.cryptoKey)) {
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

  const checkedChoice = useCallback((expected: SaveChoice | null) => {
    const current = choiceRef.current;
    if (!current || current !== expected) return null;
    setChoice(null);
    if (Date.now() >= current.expiresAt) {
      notify(MESSAGES.expired);
      return null;
    }
    const session = useSessionStore.getState();
    if (current.fileName !== session.activeFileName) {
      notify(MESSAGES.fileChanged);
      return null;
    }
    if (!isUnlocked(session) || current.epoch !== vaultEpoch()) {
      notify(MESSAGES.locked);
      return null;
    }
    return current;
  }, [notify, setChoice]);

  const replaceExisting = useCallback(
    async (accountId: number) => {
      const current = checkedChoice(choice);
      if (!current) return;
      const match = findSaveMatches(useAccountStore.getState().accounts, current.request);
      if (match.alreadySaved) {
        showAccount(match.alreadySaved.id, MESSAGES.alreadySaved);
        return;
      }
      const account = match.sameUsername.find((candidate) => candidate.id === accountId);
      if (!account || !current.candidates.includes(account) ||
          match.sameUsername.length !== current.candidates.length ||
          match.sameUsername.some((candidate) => !current.candidates.includes(candidate))) {
        notify(MESSAGES.targetChanged);
        return;
      }
      try {
        await useAccountStore
          .getState()
          .updateAccount(replacePassword(account, current.request.password));
        showAccount(accountId, MESSAGES.passwordReplaced);
      } catch (error) {
        recordError(error, "autofill-save");
      }
    },
    [checkedChoice, choice, notify, showAccount],
  );

  const saveAsNew = useCallback(async () => {
    const current = checkedChoice(choice);
    if (!current) return;
    const match = findSaveMatches(useAccountStore.getState().accounts, current.request);
    if (match.alreadySaved) {
      showAccount(match.alreadySaved.id, MESSAGES.alreadySaved);
      return;
    }
    await saveNew(current.request);
  }, [checkedChoice, choice, saveNew, showAccount]);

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
