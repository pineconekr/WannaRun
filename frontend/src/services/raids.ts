import { useSyncExternalStore } from 'react';
import { authRequest } from './auth';
import { fromIds, type Territory } from './territory';

export type Raid = { cell_id: string; captured_at: string; lat: number; lng: number };
export type RaidReport = { since: string | null; total: number; cells: Raid[] };

const EMPTY: Territory = {};
let targets: Territory = EMPTY;
const listeners = new Set<() => void>();

export function fetchRaids(token: string) {
  return authRequest<RaidReport>('/users/me/territory/raids', {}, token);
}

export function markRaidsSeen(token: string) {
  return authRequest<void>('/users/me/territory/raids/seen', { method: 'POST' }, token);
}

export function setRaidTargets(ids: string[]) {
  targets = ids.length ? fromIds(ids) : EMPTY;
  listeners.forEach(listener => listener());
}

export function useRaidTargets(): Territory {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, () => targets);
}
