export type Theme = 'light' | 'dark';
export const THEME_KEY = 'ft-theme';

export type ThemeSection = 'library' | 'television' | 'radio' | 'games';
export function resolveSectionTheme(_section: ThemeSection, saved: string | null): Theme {
  return saved === 'dark' ? 'dark' : 'light';
}
export function readSectionTheme(section: ThemeSection): Theme {
  let saved: string | null = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch { /* Defaults work without storage. */ }
  return resolveSectionTheme(section, saved === 'light' || saved === 'dark' ? saved : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}
export function syncSectionTheme(section: ThemeSection, theme = readSectionTheme(section)) {
  // Router suspense may retain/reveal an outgoing section after the URL changed.
  // Its effects must never overwrite the incoming section's appearance.
  const path = window.location.pathname;
  const active: ThemeSection = path === '/freshflix' || path.startsWith('/freshflix/') ? 'television'
    : path === '/radio' || path.startsWith('/radio/') ? 'radio'
    : path === '/games' || path.startsWith('/games/') ? 'games' : 'library';
  if (section !== active) return;
  document.documentElement.dataset['theme'] = theme;
  // Fresh Games carries its own light/dark switch (data-theme), never the shared dark class.
  if (section === 'games') {
    document.documentElement.classList.remove('dark', 'radio-light');
    document.documentElement.style.colorScheme = theme;
    return;
  }
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.classList.toggle('radio-light', section === 'radio' && theme === 'light');
  document.documentElement.style.colorScheme = theme;
}
// Shared preference before first paint; each section retains its own color palette.
export const themeBootstrap = `(function(){var p=location.pathname;var g=p==='/games'||p.indexOf('/games/')===0;var r=p==='/radio'||p.indexOf('/radio/')===0;var t=null;try{t=localStorage.getItem('ft-theme');}catch(e){}var d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.classList.toggle('dark',d&&!g);document.documentElement.classList.toggle('radio-light',r&&!d);document.documentElement.style.colorScheme=d?'dark':'light';})();`;

export function applySectionTheme(section: ThemeSection, theme: Theme) {
  syncSectionTheme(section, theme);
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* storage unavailable */ }
}

export function applyTheme(theme: Theme) {
  applySectionTheme('library', theme);
}

export const nextTheme = (theme: Theme): Theme => (theme === 'dark' ? 'light' : 'dark');
