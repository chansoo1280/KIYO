export function hasBottomTabs(pathname: string): boolean {
  return (
    pathname === "/accounts" ||
    pathname === "/templates" ||
    pathname === "/settings"
  );
}
