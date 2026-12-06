// 화면 테마. 고른 값(system·light·dark)은 이 기기에만 저장하고, 실제로 보일 테마를 <html data-theme>에 적습니다.
// 첫 화면이 번쩍이지 않도록 index.html의 인라인 스크립트가 같은 키로 먼저 한 번 적용합니다.
import { useSyncExternalStore } from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'wannarun.theme';
// 주소창·상태 표시줄 색: 각 테마의 바탕(--wr-canvas)과 같게.
const THEME_COLOR = { light: '#f4f6f1', dark: '#111814' } as const;
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch { return 'system'; }
}

let preference = readPreference();

function apply() {
  const theme = preference === 'system' ? (darkQuery.matches ? 'dark' : 'light') : preference;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}

apply();
darkQuery.addEventListener('change', () => { if (preference === 'system') apply(); });

export function setThemePreference(next: ThemePreference) {
  preference = next;
  try {
    if (next === 'system') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, next);
  } catch { /* 저장 못 해도 이번 화면에는 적용합니다. */ }
  apply();
  listeners.forEach(listener => listener());
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, () => preference);
}
