import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

export type ThemeMode = 'light' | 'dark' | 'system';

const THEME_STORAGE_KEY = 'one-basket-theme';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function getSavedThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

export function resolveDarkState(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return getSystemPrefersDark();
}

export function applyThemeMode(mode: ThemeMode): boolean {
  const isDark = resolveDarkState(mode);
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#181E38' : '#6172F3');
    }
  }

  if (Capacitor.isNativePlatform()) {
    void StatusBar.setBackgroundColor({
      color: isDark ? '#181E38' : '#6172F3',
    }).catch(() => {});
    void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  }

  return isDark;
}

export function setThemeMode(mode: ThemeMode): boolean {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  }
  return applyThemeMode(mode);
}

export function initTheme(): () => void {
  const mode = getSavedThemeMode();
  applyThemeMode(mode);

  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {};
  }

  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => {
    if (getSavedThemeMode() === 'system') {
      applyThemeMode('system');
    }
  };
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}
