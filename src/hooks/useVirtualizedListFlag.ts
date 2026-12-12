import { useMemo } from "react";

const VIRTUALIZED_LIST_FLAG_KEY = "virtualized_list";

export function useVirtualizedListFlag(): boolean {
  const flag = useMemo(() => {
    if (typeof window === "undefined") return false;

    // Check URL parameter first (?virtual=1)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has("virtual")) {
      return urlParams.get("virtual") === "1";
    }

    // Check localStorage
    const stored = localStorage.getItem(VIRTUALIZED_LIST_FLAG_KEY);
    if (stored !== null) {
      return stored === "true";
    }

    // Default: enabled for accounts > 100
    return false;
  }, []);

  return flag;
}

// Static method for setting the flag
useVirtualizedListFlag.setFlag = (enabled: boolean) => {
  if (typeof window !== "undefined") {
    localStorage.setItem(VIRTUALIZED_LIST_FLAG_KEY, String(enabled));
  }
};

export function useVirtualizedListFlagWithToggle(): [boolean, (enabled: boolean) => void] {
  const flag = useVirtualizedListFlag();
  return [flag, useVirtualizedListFlag.setFlag];
}