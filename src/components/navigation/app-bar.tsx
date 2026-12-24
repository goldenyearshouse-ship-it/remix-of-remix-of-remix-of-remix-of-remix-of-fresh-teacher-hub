import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import { Menu, Search } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { BrandSlogan } from '@/components/shared/brand-slogan';
import { ThemeToggle } from './theme-toggle';
import { QuickSearch } from './quick-search';
import { preloadLibrarySearch } from '@/lib/library-search';
import { WoodenTopBar } from './wooden-top-bar';
import { SearchShortcut, useSearchShortcut } from './search-shortcut';

interface AppBarProps {
  triggerRef: RefObject<HTMLButtonElement | null>;
  menuExpanded: boolean;
  installOpen: boolean;
  onToggleMenu: () => void;
  onToggleInstall: () => void;
  onCloseInstall: () => void;
}

export const AppBar = memo(function AppBar({ triggerRef, menuExpanded, installOpen, onToggleMenu, onToggleInstall, onCloseInstall }: AppBarProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const shortcut = useSearchShortcut(() => { onCloseInstall(); setSearchOpen(true); });
  const warmSearch = () => { void preloadLibrarySearch().catch(() => undefined); };
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(warmSearch, { timeout: 4000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(warmSearch, 2000);
    return () => window.clearTimeout(id);
  }, []);
  return <><WoodenTopBar menu={
    <Button ref={triggerRef} variant="source" size="source" className="library-icon-control" aria-label="Toggle class menu" aria-controls="library-navigation" aria-expanded={menuExpanded} onClick={onToggleMenu} title="Class menu"><Menu /></Button>
    } brand={
    <Button asChild variant="source" size="source" className="library-brand"><Link to="/"><span>FRESH TEACHER'S LIBRARY</span><BrandSlogan className="library-brand-caption" /></Link></Button>
    } actions={<>
      <Button ref={searchTrigger} variant="source" size="source" className="library-icon-control library-search-control" aria-label="Search the library" aria-keyshortcuts="Control+K Meta+K /" aria-haspopup="dialog" aria-expanded={searchOpen} title={`Search the library (${shortcut})`} onPointerEnter={warmSearch} onFocus={warmSearch} onClick={() => { warmSearch(); onCloseInstall(); setSearchOpen(true); }}><Search /><SearchShortcut label={shortcut} /></Button>
      <ThemeToggle />
    </>} /><QuickSearch open={searchOpen} onOpenChange={setSearchOpen} triggerRef={searchTrigger} /></>;
});
