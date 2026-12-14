import { Link } from "react-router-dom";
import { useHasErrorLog } from "@/hooks/useHasErrorLog";

export function ErrorLogLink() {
  const hasErrorLog = useHasErrorLog();
  if (!hasErrorLog) return null;
  return (
    <div className="mt-8 flex justify-center">
      <Link
        to="/error-log"
        className="text-xs text-[var(--color-text-muted)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
      >
        오류 기록
      </Link>
    </div>
  );
}

export default ErrorLogLink;
