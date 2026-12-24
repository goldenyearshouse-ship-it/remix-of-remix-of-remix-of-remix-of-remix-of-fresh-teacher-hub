import { afterEach, describe, expect, it, vi } from 'vitest';
import { applySectionTheme, readSectionTheme, syncSectionTheme, themeBootstrap, type ThemeSection } from '@/lib/theme';
const sections = [['library', '/'], ['television', '/freshflix'], ['radio', '/radio'], ['games', '/games']] as const;
afterEach(() => { localStorage.clear(); window.history.replaceState({}, '', '/'); vi.restoreAllMocks(); });
describe('App-wide theme', () => {
  it.each(['light', 'dark'] as const)('carries an explicit %s choice through every section', theme => {
    window.history.replaceState({}, '', '/radio');
    applySectionTheme('radio', theme);
    for (const [section, path] of sections) {
      window.history.replaceState({}, '', path);
      expect(readSectionTheme(section)).toBe(theme);
      syncSectionTheme(section);
      expect(document.documentElement.dataset['theme']).toBe(theme);
      expect(document.documentElement.classList.contains('dark')).toBe(theme === 'dark' && section !== 'games');
      expect(document.documentElement.classList.contains('radio-light')).toBe(theme === 'light' && section === 'radio');
    }
  });
  it.each(sections)('lets %s change the shared preference', (section, path) => {
    window.history.replaceState({}, '', path);
    applySectionTheme(section, 'dark');
    expect(localStorage.getItem('ft-theme')).toBe('dark');
    for (const [other] of sections) expect(readSectionTheme(other)).toBe('dark');
  });
  it('ignores conflicting old section preferences', () => {
    localStorage.setItem('ft-theme', 'light');
    localStorage.setItem('freshflix-theme', 'dark');
    localStorage.setItem('ugatunes-theme', 'dark');
    localStorage.setItem('fresh-games-theme', 'dark');
    for (const [section] of sections) expect(readSectionTheme(section)).toBe('light');
  });
  it('ignores retained outgoing section effects after navigation', () => {
    localStorage.setItem('ft-theme', 'light');
    window.history.replaceState({}, '', '/');
    syncSectionTheme('library');
    syncSectionTheme('radio', 'dark');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
  it.each(sections)('applies the shared preference before first paint in %s', (_section, path) => {
    localStorage.setItem('ft-theme', 'dark');
    window.history.replaceState({}, '', path);
    new Function(themeBootstrap)();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(path !== '/games');
  });
  it('uses the device setting for new visitors in every section', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    for (const [section] of sections) expect(readSectionTheme(section as ThemeSection)).toBe('dark');
    new Function(themeBootstrap)();
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });
});
