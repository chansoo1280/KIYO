import { useLocation, useNavigate } from "react-router-dom";
import { FileText, List, Settings } from "lucide-react";

const BottomTabs = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const active = (() => {
    const path = location.pathname;
    if (path === "/templates") return "templates";
    if (path === "/settings" || path.startsWith("/settings/")) return "settings";
    return "list";
  })();

  const templateTabClass = `flex-1 flex items-center justify-center rounded-md px-4 py-3 min-h-12 text-sm font-semibold transition ${active === "templates" ? "bg-[var(--color-accent-bg)] text-[var(--color-accent)]" : "text-[var(--color-text)] hover:bg-[var(--color-code-bg)]"}`;
  const listTabClass = `flex-1 flex items-center justify-center rounded-md px-4 py-3 min-h-12 text-sm font-semibold transition ${active === "list" ? "bg-[var(--color-accent-bg)] text-[var(--color-accent)]" : "text-[var(--color-text)] hover:bg-[var(--color-code-bg)]"}`;
  const settingsTabClass = `flex-1 flex items-center justify-center rounded-md px-4 py-3 min-h-12 text-sm font-semibold transition ${active === "settings" ? "bg-[var(--color-accent-bg)] text-[var(--color-accent)]" : "text-[var(--color-text)] hover:bg-[var(--color-code-bg)]"}`;

  return (
    <>
      <div
        aria-hidden="true"
        data-testid="bottom-tabs-fade"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[25] h-[calc(7rem+env(safe-area-inset-bottom))] bg-[linear-gradient(to_bottom,transparent,color-mix(in_srgb,var(--color-bg)_50%,transparent))]"
      />
      <nav
        className="fixed left-1/2 bottom-4 z-30 flex w-[min(92%,420px)] -translate-x-1/2 gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] p-2 shadow-sm"
        aria-label="Bottom navigation"
      >
        <button
          type="button"
          className={templateTabClass}
          aria-label="Templates"
          onClick={() => navigate("/templates")}
        >
          <FileText className="h-6 w-6" />
        </button>

        <button
          type="button"
          className={listTabClass}
          aria-label="List"
          onClick={() => navigate("/accounts")}
        >
          <List className="h-6 w-6" />
        </button>

        <button
          type="button"
          className={settingsTabClass}
          aria-label="Settings"
          onClick={() => navigate("/settings")}
        >
          <Settings className="h-6 w-6" />
        </button>
      </nav>
    </>
  );
};

export default BottomTabs;
