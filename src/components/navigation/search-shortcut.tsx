import { useEffect, useRef, useState } from 'react';

/** One keyboard convention; each section supplies its own search action. */
export function useSearchShortcut(openSearch: () => void) {
  const action = useRef(openSearch);
  action.current = openSearch;
  const [label, setLabel] = useState('Ctrl K');
  useEffect(() => {
    setLabel(/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K');
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey) return;
      const target = event.target;
      const typing = target instanceof HTMLElement && (target.isContentEditable || !!target.closest('input, textarea, select'));
      const shortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      if (!shortcut && (event.key !== '/' || typing || event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      action.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return label;
}

export function SearchShortcut({ label }: { label: string }) {
  return <kbd className="app-search-shortcut" aria-hidden="true">{label}</kbd>;
}