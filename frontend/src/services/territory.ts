import { useSyncExternalStore } from 'react';
import { cellToBoundary, cellToLatLng, cellToParent, greatCircleDistance, gridDisk, gridPathCells, isValidCell, latLngToCell } from 'h3-js';

export type Position = [number, number];
export type TerritoryCell = { positions: Position[] };
export type Territory = Record<string, TerritoryCell>;
export type Claim = { cells: Territory; added: string[]; stolen: string[]; total: number; saved: boolean; preview?: boolean };
export type Area = { south: number; west: number; north: number; east: number };

export const H3_RESOLUTION = 10;
const MAX_GAP_METERS = 1000;
const GUEST_STORAGE_KEY = 'wannarun-guest-territory-h3-v2';

const boundaries = new Map<string, TerritoryCell>();

function cellAt(id: string): TerritoryCell {
  let cell = boundaries.get(id);
  if (!cell) {
    cell = { positions: cellToBoundary(id) as Position[] };
    boundaries.set(id, cell);
  }
  return cell;
}

export function fromIds(ids: Iterable<string>): Territory {
  const territory: Territory = {};
  for (const id of ids) territory[id] = cellAt(id);
  return territory;
}

const NEIGHBOURHOOD_RES = 8;

export function densestNeighbourhood(cells: Territory) {
  const keys = Object.keys(cells);
  const counts = new Map<string, number>();
  for (const key of keys) {
    const parent = cellToParent(key, NEIGHBOURHOOD_RES);
    counts.set(parent, (counts.get(parent) ?? 0) + 1);
  }
  let best = '';
  let bestCount = 0;
  for (const [parent, count] of counts) if (count > bestCount) { best = parent; bestCount = count; }
  if (!best) return [];
  const area = new Set(gridDisk(best, 1));
  return keys.filter(key => area.has(cellToParent(key, NEIGHBOURHOOD_RES))).map(key => cells[key]);
}

export function cellsAlong(segments: Position[][]): Territory {
  const ids = new Set<string>();
  for (const route of segments) {
    let previous: string | null = null;
    let previousPoint: Position | null = null;
    for (const point of route) {
      const current = latLngToCell(point[0], point[1], H3_RESOLUTION);
      if (previous === null || previous === current) {
        ids.add(current);
      } else {
        ids.add(previous);
        let between = [current];
        if (greatCircleDistance(previousPoint!, point, 'm') <= MAX_GAP_METERS) {
          try { between = gridPathCells(previous, current); } catch {}
        }
        for (const id of between) ids.add(id);
      }
      previous = current;
      previousPoint = point;
    }
  }
  return fromIds(ids);
}

const empty: Territory = {};
const listeners = new Set<() => void>();
let mode: 'guest' | 'account' = 'guest';
let guestLoaded = false;
let current: Territory = empty;
let rivals: Territory = empty;
let lost = 0;
const MAX_RIVAL_CELLS = 20000;

function emit() { listeners.forEach(listener => listener()); }

function loadGuest() {
  guestLoaded = true;
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    const stored: unknown = raw === null ? [] : JSON.parse(raw);
    current = Array.isArray(stored)
      ? fromIds(stored.filter((id): id is string => typeof id === 'string' && isValidCell(id)))
      : empty;
  } catch {
    current = empty;
  }
}

function saveGuest(territory: Territory): boolean {
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(Object.keys(territory)));
    return true;
  } catch {
    return false;
  }
}

function snapshot(): Territory {
  if (mode === 'guest' && !guestLoaded) loadGuest();
  return current;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

export function useTerritory(): Territory {
  return useSyncExternalStore(subscribe, snapshot, () => empty);
}

export function useRivalTerritory(): Territory {
  return useSyncExternalStore(subscribe, () => rivals, () => empty);
}

export function useLostCount(): number {
  return useSyncExternalStore(subscribe, () => lost, () => 0);
}

function inside(id: string, area: Area): boolean {
  const [lat, lng] = cellToLatLng(id);
  return lat >= area.south && lat <= area.north && lng >= area.west && lng <= area.east;
}

export function replaceRivalArea(area: Area, ids: string[]) {
  if (mode !== 'account') return;
  const kept = Object.keys(rivals).length + ids.length > MAX_RIVAL_CELLS ? [] : Object.keys(rivals).filter(id => !inside(id, area));
  rivals = fromIds([...kept, ...ids.filter(id => !(id in current))]);
  emit();
}

function resetRivals() {
  rivals = empty;
  lost = 0;
}

export function enterGuestMode() {
  mode = 'guest';
  guestLoaded = false;
  current = empty;
  resetRivals();
  emit();
}

export function enterAccountMode() {
  if (mode === 'account') return;
  mode = 'account';
  current = empty;
  resetRivals();
  emit();
}

export function setAccountCells(ids: string[], lostCount = 0) {
  mode = 'account';
  current = fromIds(ids);
  lost = lostCount;
  if (Object.keys(rivals).some(id => id in current)) {
    rivals = fromIds(Object.keys(rivals).filter(id => !(id in current)));
  }
  emit();
}

export function claimTerritory(segments: Position[][], preview = false): Claim {
  const before = snapshot();
  const visited = cellsAlong(segments);
  const added = Object.keys(visited).filter(id => !(id in before));
  if (preview) return { cells: visited, added, stolen: [], total: Object.keys(before).length, saved: true, preview: true };
  const stolen = added.filter(id => id in rivals);
  const next = { ...before, ...visited };
  const saved = mode === 'account' ? true : saveGuest(next);
  current = next;
  if (stolen.length) rivals = fromIds(Object.keys(rivals).filter(id => !(id in visited)));
  emit();
  return { cells: visited, added, stolen, total: Object.keys(next).length, saved };
}

export function clearLocalTerritory() {
  if (mode === 'guest') {
    try { window.localStorage.removeItem(GUEST_STORAGE_KEY); } catch {}
  }
  current = empty;
  lost = 0;
  emit();
}
