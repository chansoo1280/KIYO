import { useLocation, useNavigate } from "react-router-dom";
import { FileText, List, Settings } from "lucide-react";

const tabs = [
  { label: "템플릿", path: "/templates", Icon: FileText },
  { label: "계정", path: "/accounts", Icon: List },
  { label: "설정", path: "/settings", Icon: Settings },
];

export default function BottomTabs() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active = pathname.startsWith("/templates") ? "/templates" : pathname.startsWith("/settings") ? "/settings" : "/accounts";
  return (
    <>
      <div aria-hidden="true" data-testid="bottom-tabs-fade" className="keyboard-open:hidden pointer-events-none fixed inset-x-0 bottom-0 z-[25] h-[calc(84px+env(safe-area-inset-bottom))] bg-[linear-gradient(to_bottom,transparent,color-mix(in_srgb,var(--color-bg)_50%,transparent))]" />
      <nav className="keyboard-open:hidden fixed inset-x-0 bottom-[calc(28px+env(safe-area-inset-bottom))] z-30 mx-auto grid h-[56px] max-w-3xl grid-cols-3 gap-2 border-t border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-1" aria-label="하단 탐색">
        {tabs.map(({ label, path, Icon }) => (
          <button key={path} type="button" aria-label={label} aria-current={path === active ? "page" : undefined}
            className={`flex min-h-[48px] items-center justify-center rounded-lg transition focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] ${path === active ? "bg-[var(--color-accent-bg)] text-[var(--color-accent)]" : "text-[var(--color-text)] hover:bg-[var(--color-code-bg)]"}`}
            onClick={() => navigate(path)}>
            <Icon className="h-6 w-6" aria-hidden="true" />
          </button>
        ))}
      </nav>
    </>
  );
}
