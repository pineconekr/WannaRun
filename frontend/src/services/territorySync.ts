import { authRequest } from './auth';
import { MAX_AREA_SPAN_DEG } from './rules';
import { clearLocalTerritory, enterAccountMode, enterGuestMode, replaceRivalArea, setAccountCells, type Area } from './territory';

export const SYNC_RETRY_FIRST_MS = 2_000;
export const SYNC_RETRY_MAX_MS = 60_000;

let latest = 0;
let generation = 0;
let lastToken: string | null = null;
let failures = 0;
let cancelRetry = () => {};

function scheduleRetry(retry: () => void): () => void {
  const delay = Math.min(SYNC_RETRY_MAX_MS, SYNC_RETRY_FIRST_MS * 2 ** (failures - 1));
  const timer = setTimeout(retry, delay);
  const retryWhenVisible = () => { if (document.visibilityState === 'visible') retry(); };
  window.addEventListener('online', retry);
  document.addEventListener('visibilitychange', retryWhenVisible);
  return () => {
    clearTimeout(timer);
    window.removeEventListener('online', retry);
    document.removeEventListener('visibilitychange', retryWhenVisible);
  };
}

export function syncTerritory(token: string | null): Promise<boolean> {
  cancelRetry();
  const request = ++latest;
  if (token !== lastToken) {
    lastToken = token;
    generation++;
    failures = 0;
  }
  if (!token) {
    enterGuestMode();
    return Promise.resolve(true);
  }
  enterAccountMode();
  return authRequest<{ cells: string[]; lost?: number }>('/users/me/territory', {}, token).then(result => {
    if (request !== latest) return false;
    failures = 0;
    setAccountCells(result.cells, result.lost ?? 0);
    return true;
  }, () => {
    if (request === latest) {
      failures++;
      cancelRetry = scheduleRetry(() => { void syncTerritory(token); });
    }
    return false;
  });
}

export async function loadRivalArea(token: string, area: Area): Promise<void> {
  if (area.north - area.south > MAX_AREA_SPAN_DEG || area.east - area.west > MAX_AREA_SPAN_DEG) return;
  const started = generation;
  const query = new URLSearchParams(Object.entries(area).map(([key, value]) => [key, value.toFixed(6)]));
  const result = await authRequest<{ others: string[] }>(`/territory?${query}`, {}, token);
  if (started === generation) replaceRivalArea(area, result.others);
}

export async function clearTerritory(token: string | null): Promise<void> {
  if (token) await authRequest('/users/me/territory', { method: 'DELETE' }, token);
  clearLocalTerritory();
}
