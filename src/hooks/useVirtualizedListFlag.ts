import { useState } from "react";

const VIRTUALIZED_LIST_FLAG_KEY = "virtualized_list";

function readFlag(): boolean {
  const param = new URLSearchParams(window.location.search).get("virtual");
  if (param !== null) return param === "1";
  return localStorage.getItem(VIRTUALIZED_LIST_FLAG_KEY) === "true";
}

export function useVirtualizedListFlag(): boolean {
  const [enabled] = useState(readFlag);
  return enabled;
}
