import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Button } from "@/components/freshflix/ui/button";
import { SearchShortcut, useSearchShortcut } from "@/components/navigation/search-shortcut";

/** All entry points share the dedicated search page; no parallel popup search. */
export function QuickSearch() {
  const navigate = useNavigate();
  const onSearchPage = useRouterState({ select: (state) => state.location.pathname === "/freshflix/search" });

  const openSearch = () => {
    if (onSearchPage) {
      document.querySelector<HTMLInputElement>('input[aria-label="Search Fresh TV movies, series and VJs"]')?.focus();
      return;
    }
    void navigate({ to: "/freshflix/search", search: { q: "" } });
  };

  const shortcut = useSearchShortcut(openSearch);

  return (
    <Button
      type="button"
      variant="ghost"
      aria-label="Search Fresh TV"
      title={`Search Fresh TV (${shortcut})`}
      aria-keyshortcuts="Meta+K Control+K /"
      className="library-icon-control library-search-control"
      onClick={openSearch}
    >
      <Search aria-hidden="true" />
      <SearchShortcut label={shortcut} />
    </Button>
  );
}
