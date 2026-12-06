// 내가 없는 동안 다른 러너에게 빼앗긴 칸. 접속하면 한 번 받아 홈에서 다시보기로 보여주고,
// "되찾으러 가기"를 누르면 러닝 지도에 그 칸을 표시합니다. 본 뒤(seen)에는 서버가 다음부터 그 이후 것만 줍니다.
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

/** 러닝 지도에 '되찾을 칸'으로 표시할 칸을 정합니다. 빈 배열이면 표시를 지웁니다. */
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
