import { lazy, Suspense, useLayoutEffect, useRef } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";
import { loadAccountDetail } from "@/pages/Accounts/accountDetailLoader";
import { useShallow } from "zustand/react/shallow";
import { isAccountSheetPath, isCurrentSheetToken, isCurrentSheetVault } from "@/pages/Accounts/accountSheetNavigation";
import type { AccountSheetRouteState } from "@/pages/Accounts/accountSheetNavigation";
import Home from "@/pages/Home";
import AccountList from "@/pages/Accounts";
import Auth from "@/pages/Auth";
import RootRedirect from "@/pages/RootRedirect";
import { SplashScreen } from "@/components/SplashScreen";

const AccountDetail = lazy(loadAccountDetail);
const AccountEdit = lazy(() => import("@/pages/Accounts/AccountEdit"));
const Settings = lazy(() => import("@/pages/Settings"));
const TemplateList = lazy(() => import("@/pages/Templates"));
const TemplateEdit = lazy(() => import("@/pages/Templates/TemplateEdit"));
const CreateVaultPage = lazy(() => import("@/pages/CreateVault"));
const SecurityPage = lazy(() => import("@/pages/Settings/SecurityPage"));
const FilePage = lazy(() => import("@/pages/Settings/FilePage"));
const DataPage = lazy(() => import("@/pages/Settings/DataPage"));
const DisplayPage = lazy(() => import("@/pages/Settings/DisplayPage"));
const AutofillPage = lazy(() => import("@/pages/Settings/AutofillPage"));
const PasskeyPage = lazy(() => import("@/pages/Settings/PasskeyPage"));
const UnsyncedAccountsPage = lazy(() => import("@/pages/Settings/UnsyncedAccountsPage"));
const AppInfo = lazy(() => import("@/pages/Settings/AppInfo"));
const OssLicensesPage = lazy(() => import("@/pages/Settings/OssLicensesPage"));
const ErrorLogPage = lazy(() => import("@/pages/ErrorLogPage"));
const IntroPage = lazy(() => import("@/pages/Onboarding/IntroPage"));
const GuidePage = lazy(() => import("@/pages/Settings/GuidePage"));
import { GuideOverlay } from "@/components/GuideOverlay";
import { AutoLockIndicator } from "@/components/AutoLockIndicator";
import { SyncErrorBanner } from "@/components/SyncErrorBanner";
import { SaveFailureBanner } from "@/components/SaveFailureBanner";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { useAutoLock } from "./hooks/useAutoLock";
import AndroidBackButtonHandler from "./hooks/useAndroidBackButton";
import { AppDeepLinkHandler } from "./hooks/useAppDeepLink";
import { useKeyboardSuggestionSetting } from "./hooks/useKeyboardSuggestionSetting";
import { useKeyboardOpen } from "./hooks/useKeyboardOpen";
import { useDeviceStatusPreload } from "./hooks/useDeviceStatusPreload";
import { LockRedirectHandler } from "./hooks/useLockRedirect";
import { AutofillSaveHandler } from "@/components/AutofillSaveHandler";
import { ClipboardHistoryNotice } from "@/components/ClipboardHistoryNotice";
import { PasskeyRequestHandler } from "@/components/PasskeyRequestHandler";

const AutofillTestLogin = import.meta.env.DEV
  ? lazy(() => import("@/pages/AutofillTestLogin"))
  : null;

export function AppRoutes() {
  const location = useLocation();
  const session = useSessionStore(useShallow(({ initialized, activeFileName, cryptoKey, salt }) => ({ initialized, activeFileName, cryptoKey, salt })));
  const state = location.state as AccountSheetRouteState | null;
  const sheetPath = isAccountSheetPath(location.pathname);
  const requestedSheet = sheetPath && isCurrentSheetToken(state?.sheetToken) && state?.accountListBackground?.pathname === "/accounts";
  const unlocked = session.initialized && session.activeFileName !== null && (session.cryptoKey !== null || session.salt === null);
  const background = requestedSheet && unlocked && isCurrentSheetVault(session.activeFileName) ? state.accountListBackground : undefined;
  const openerId = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (background) {
      openerId.current = location.pathname.split("/").at(-1) ?? null;
    } else if (openerId.current) {
      if (location.pathname === "/accounts" && unlocked) {
        (document.querySelector<HTMLElement>(`[data-account-row-id="${openerId.current}"]`) ?? document.querySelector<HTMLElement>('button[aria-label="Search"]'))?.focus({ preventScroll: true });
      }
      openerId.current = null;
    }
  }, [background, location.pathname, unlocked]);
  if (sheetPath && !background) {
    if (!session.activeFileName) return <Navigate to="/" replace />;
    if (session.salt && !session.cryptoKey) return <Navigate to="/auth" replace />;
    return <Navigate to="/accounts" replace />;
  }
  return (
      <>
      <div inert={Boolean(background)} aria-hidden={background ? true : undefined}>
      <Routes location={background ?? location}>
        <Route path="/" element={<RootRedirect />} />

        <Route path="/home" element={<Home />} />
        <Route path="/onboarding" element={<IntroPage />} />

        <Route path="/create-vault" element={<CreateVaultPage />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/accounts" element={<AccountList openAccountId={background ? Number(location.pathname.split("/").at(-1)) : undefined} />} />
        <Route path="/accounts/new" element={<AccountEdit />} />
        <Route path="/accounts/:id" element={<Navigate to="/accounts" replace />} />
        <Route path="/accounts/:id/edit" element={<AccountEdit />} />
        <Route path="/settings" element={<Settings />} />
<Route path="/settings/security" element={<SecurityPage />} />
<Route path="/settings/file" element={<FilePage />} />
<Route path="/settings/data" element={<DataPage />} />
<Route path="/settings/display" element={<DisplayPage />} />
<Route path="/settings/passkey" element={<PasskeyPage />} />
<Route path="/settings/autofill" element={<AutofillPage />} />
<Route path="/settings/autofill/unsynced" element={<UnsyncedAccountsPage />} />
<Route path="/settings/guide" element={<GuidePage />} />
<Route path="/settings/about" element={<AppInfo />} />
<Route path="/settings/about/licenses" element={<OssLicensesPage />} />
        <Route path="/error-log" element={<ErrorLogPage />} />
        {AutofillTestLogin && (
          <Route
            path="/autofill-test"
            element={
              <Suspense fallback={null}>
                <AutofillTestLogin />
              </Suspense>
            }
          />
        )}
        <Route path="/templates" element={<TemplateList />} />
        <Route path="/templates/new" element={<TemplateEdit />} />
        <Route path="/templates/:id/edit" element={<TemplateEdit />} />
      </Routes>
      </div>
      {background && (
        <Suspense fallback={null}>
          <Routes>
            <Route path="/accounts/:id" element={<AccountDetail />} />
          </Routes>
        </Suspense>
      )}
      </>
  );
}

// Keep the one-second display update local; lock timing and global session invalidation are unchanged.
function AutoLockStatus() {
  const { remainingSeconds } = useAutoLock();
  return <AutoLockIndicator remainingSeconds={remainingSeconds} />;
}

function App() {
  useKeyboardSuggestionSetting();
  useDeviceStatusPreload();
  useKeyboardOpen();
  return (
    <BrowserRouter>
      <AndroidBackButtonHandler />
      <AppDeepLinkHandler />
      <LockRedirectHandler />
      <AppErrorBoundary>
      <Suspense fallback={<SplashScreen />}>
        <AppRoutes />
      </Suspense>
      </AppErrorBoundary>
      <AutoLockStatus />
      <GuideOverlay />
      <ClipboardHistoryNotice />
      <div aria-live="polite" className="fixed inset-x-0 top-0 z-50 flex flex-col">
        <SaveFailureBanner />
        <SyncErrorBanner />
      </div>
      <AutofillSaveHandler />
      <PasskeyRequestHandler />
    </BrowserRouter>
  );
}

export default App;
