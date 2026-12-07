import { authRequest } from './auth';
import { clearLocalTerritory, enterAccountMode, enterGuestMode, replaceRivalArea, setAccountCells, type Area } from './territory';

export const MAX_AREA_SPAN_DEG = 0.25;

let latest = 0;
let generation = 0;
let lastToken: string | null = null;

export async function syncTerritory(token: string | null): Promise<void> {
  const request = ++latest;
  if (token !== lastToken) {
    lastToken = token;
    generation++;
  }
  if (!token) {
    enterGuestMode();
    return;
  }
  enterAccountMode();
  const result = await authRequest<{ cells: string[]; lost?: number }>('/users/me/territory', {}, token);
  if (request === latest) setAccountCells(result.cells, result.lost ?? 0);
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
