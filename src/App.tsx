import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "@/pages/Home";
import AccountList from "@/pages/Accounts";
import Auth from "@/pages/Auth";
import RootRedirect from "@/pages/RootRedirect";
import { SplashScreen } from "@/components/SplashScreen";

// 첫 화면(홈/잠금 해제/계정 목록) 외의 화면은 필요할 때 불러와 시작 번들을 줄인다.
const AccountDetail = lazy(() => import("@/pages/Accounts/AccountDetail"));
const AccountEdit = lazy(() => import("@/pages/Accounts/AccountEdit"));
const Settings = lazy(() => import("@/pages/Settings"));
const TemplateList = lazy(() => import("@/pages/Templates"));
const TemplateEdit = lazy(() => import("@/pages/Templates/TemplateEdit"));
const CreateVaultPage = lazy(() => import("@/pages/CreateVault"));
import { AutoLockIndicator } from "@/components/AutoLockIndicator";
import { SyncErrorBanner } from "@/components/SyncErrorBanner";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { useAutoLock } from "./hooks/useAutoLock";
import AndroidBackButtonHandler from "./hooks/useAndroidBackButton";
import { AppDeepLinkHandler } from "./hooks/useAppDeepLink";
import { LockRedirectHandler } from "./hooks/useLockRedirect";

// 자동완성 수동 테스트용 로그인 페이지. 개발 빌드에서만 포함한다.
const AutofillTestLogin = import.meta.env.DEV
  ? lazy(() => import("@/pages/AutofillTestLogin"))
  : null;

function App() {
  const { remainingSeconds } = useAutoLock();

  return (
    <BrowserRouter>
      <AndroidBackButtonHandler />
      <AppDeepLinkHandler />
      <LockRedirectHandler />
      <AppErrorBoundary>
      <Suspense fallback={<SplashScreen />}>
      <Routes>
        {/* `/` → RootRedirect (cryptoKey 분기 + preload + /accounts 또는 /auth) */}
        <Route path="/" element={<RootRedirect />} />

        {/* 실제 Home은 /home으로 이동 */}
        <Route path="/home" element={<Home />} />

        {/* 기존 라우트 그대로 */}
        <Route path="/create-vault" element={<CreateVaultPage />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/accounts" element={<AccountList />} />
        <Route path="/accounts/new" element={<AccountEdit />} />
        <Route path="/accounts/:id" element={<AccountDetail />} />
        <Route path="/accounts/:id/edit" element={<AccountEdit />} />
        <Route path="/settings" element={<Settings />} />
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
      </Suspense>
      </AppErrorBoundary>
      <AutoLockIndicator remainingSeconds={remainingSeconds} />
      <SyncErrorBanner />
    </BrowserRouter>
  );
}

export default App;