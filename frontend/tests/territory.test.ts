import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as settle } from 'node:timers/promises';
import { gridPathCells, latLngToCell } from 'h3-js';
import { H3_RESOLUTION } from '../src/services/rules.ts';
import {
  RIVAL_AREAS_KEPT, cellsAlong, cellsBetween, claimTerritory, clearLocalTerritory, enterAccountMode, enterGuestMode, replaceRivalArea,
  setAccountCells, type Position,
} from '../src/services/territory.ts';
import { SYNC_RETRY_FIRST_MS, syncTerritory } from '../src/services/territorySync.ts';

const store = new Map<string, string>();
let full = false;
const localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (full) throw new DOMException('quota', 'QuotaExceededError');
    store.set(key, value);
  },
  removeItem: (key: string) => { store.delete(key); },
};
const window = Object.assign(new EventTarget(), { localStorage });
const document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
Object.assign(globalThis, { localStorage, window, document });

const GUEST_KEY = 'wannarun-guest-territory-h3-v2';
const eastward: Position[] = [[35.1688, 129.1258], [35.1688, 129.1300]];
const extended: Position[] = [[35.1688, 129.1258], [35.1688, 129.1340]];

let online = true;
let fetchCalls = 0;
const serverCells = Object.keys(cellsAlong([extended]));
globalThis.fetch = async () => {
  fetchCalls += 1;
  if (!online) throw new TypeError('Failed to fetch');
  return new Response(JSON.stringify({ cells: serverCells, lost: 0 }), { status: 200 });
};

beforeEach(async () => {
  full = false;
  online = true;
  fetchCalls = 0;
  await syncTerritory(null);
  clearLocalTerritory();
  store.clear();
});
afterEach(() => syncTerritory(null));

const golden: Record<string, { path: Position[]; cells: string[] }> =
  JSON.parse(readFileSync(new URL('./territory-golden.json', import.meta.url), 'utf8'));

test('cellsAlong matches the server cell-for-cell, in the same order', () => {
  for (const [name, { path, cells }] of Object.entries(golden)) {
    assert.deepEqual(Object.keys(cellsAlong([path])), cells, name);
  }
});

test('a GPS jump over 1 km keeps only the two end cells', () => {
  assert.equal(Object.keys(cellsAlong([golden.jump.path])).length, 2);
});

test('a segment h3 cannot path is filled by the same interpolation as the server', () => {
  const [start, end] = golden.pentagon.path;
  assert.throws(() => gridPathCells(latLngToCell(start[0], start[1], H3_RESOLUTION), latLngToCell(end[0], end[1], H3_RESOLUTION)));
  assert.deepEqual(cellsBetween(start, end), golden.pentagon.cells);
});

test('interpolation agrees with the h3 grid path on an ordinary segment', () => {
  assert.deepEqual(cellsBetween(eastward[0], eastward[1]), Object.keys(cellsAlong([eastward])));
});

test('cells are hexagons with [lat, lng] vertices', () => {
  const cells = Object.values(cellsAlong([eastward]));
  assert.ok(cells.length > 2);
  assert.ok(cells.every(cell => cell.positions.length === 6 && cell.positions.every(([lat, lng]) => lat > 35 && lat < 36 && lng > 129 && lng < 130)));
});

test('a later run keeps earlier territory and reports only cells it newly claims', () => {
  const first = claimTerritory([eastward]);
  assert.ok(first.added.length > 0);
  assert.equal(first.total, first.added.length);

  const second = claimTerritory([extended]);
  assert.ok(second.added.length > 0);
  assert.ok(second.added.every(key => !first.added.includes(key)));
  assert.equal(second.total, first.total + second.added.length);

  const repeat = claimTerritory([eastward]);
  assert.deepEqual(repeat.added, []);
  assert.equal(repeat.total, second.total);
  assert.deepEqual(Object.keys(repeat.cells), Object.keys(cellsAlong([eastward])));
});

test('guest territory persists as a list of H3 ids and is removed only by clearLocalTerritory', () => {
  const { total } = claimTerritory([eastward]);
  const stored = JSON.parse(store.get(GUEST_KEY)!);
  assert.ok(Array.isArray(stored) && stored.every(id => typeof id === 'string'));
  assert.equal(stored.length, total);

  clearLocalTerritory();
  assert.equal(store.has(GUEST_KEY), false);
  assert.equal(claimTerritory([]).total, 0);
});

test('guest territory is restored from storage after a reload', () => {
  const { total } = claimTerritory([eastward]);
  enterGuestMode();
  assert.equal(claimTerritory([]).total, total);
});

test('a failed write reports saved=false but keeps the claim for this session', () => {
  assert.equal(claimTerritory([eastward]).saved, true);
  full = true;
  const second = claimTerritory([extended]);
  assert.equal(second.saved, false);
  assert.ok(second.added.length > 0);
  assert.equal(claimTerritory([]).total, second.total);
});

test('account mode hides guest territory, shows the server cells and never touches guest storage', () => {
  claimTerritory([eastward]);
  const guestStored = store.get(GUEST_KEY);

  enterAccountMode();
  assert.equal(claimTerritory([]).total, 0);

  const serverCells = Object.keys(cellsAlong([eastward]));
  setAccountCells(serverCells);
  const claim = claimTerritory([extended]);
  assert.equal(claim.saved, true);
  assert.ok(claim.added.every(id => !serverCells.includes(id)));
  assert.equal(claim.total, serverCells.length + claim.added.length);
  assert.equal(store.get(GUEST_KEY), guestStored);

  enterGuestMode();
  assert.equal(claimTerritory([]).total, JSON.parse(guestStored!).length);
});

const wholeArea = { south: 35.16, west: 129.12, north: 35.18, east: 129.14 };

test('running over a rival cell reports it as stolen and takes it off the rival layer', () => {
  enterAccountMode();
  setAccountCells([]);
  const rivalCells = Object.keys(cellsAlong([eastward]));
  replaceRivalArea(wholeArea, rivalCells);
  const claim = claimTerritory([extended]);
  const overlap = Object.keys(cellsAlong([extended])).filter(id => rivalCells.includes(id));
  assert.ok(overlap.length > 0);
  assert.deepEqual(claim.stolen, overlap);
  assert.ok(claim.stolen.every(id => claim.added.includes(id)));
  assert.deepEqual(claimTerritory([extended]).stolen, []);
});

test('guests never see rivals, and a new area replaces only the cells inside it', () => {
  replaceRivalArea(wholeArea, Object.keys(cellsAlong([eastward])));
  assert.deepEqual(claimTerritory([eastward]).stolen, []);

  enterAccountMode();
  setAccountCells([]);
  const rivalCells = Object.keys(cellsAlong([eastward]));
  replaceRivalArea(wholeArea, rivalCells);
  replaceRivalArea({ south: 35.0, west: 129.0, north: 35.1, east: 129.1 }, []);
  assert.equal(claimTerritory([eastward]).stolen.length, rivalCells.length);
  setAccountCells([]);
  replaceRivalArea(wholeArea, []);
  assert.deepEqual(claimTerritory([eastward]).stolen, []);
});

test('server cells win over rival cells that turned out to be mine', () => {
  enterAccountMode();
  const mine = Object.keys(cellsAlong([eastward]));
  replaceRivalArea(wholeArea, mine);
  setAccountCells(mine, 3);
  assert.deepEqual(claimTerritory([eastward]).stolen, []);
});

function stolenAfterLoadingAreasElsewhere(count: number): number {
  enterGuestMode();
  enterAccountMode();
  setAccountCells([]);
  replaceRivalArea(wholeArea, Object.keys(cellsAlong([eastward])));
  for (let index = 1; index <= count; index++) replaceRivalArea({ south: index, west: 10, north: index + 0.1, east: 10.1 }, []);
  return claimTerritory([eastward]).stolen.length;
}

test('rival cells stay cached only while their map area is among the most recently loaded', () => {
  const rivalCount = Object.keys(cellsAlong([eastward])).length;
  assert.equal(stolenAfterLoadingAreasElsewhere(RIVAL_AREAS_KEPT - 1), rivalCount);
  assert.equal(stolenAfterLoadingAreasElsewhere(RIVAL_AREAS_KEPT), 0);
});

test('a failed territory sync resolves false and retries by itself when the connection returns', async () => {
  online = false;
  assert.equal(await syncTerritory('token-a'), false);
  assert.equal(claimTerritory([]).total, 0);
  online = true;
  window.dispatchEvent(new Event('online'));
  await settle();
  assert.equal(claimTerritory([]).total, serverCells.length);
});

test('a failed territory sync retries when the app becomes visible again', async () => {
  online = false;
  await syncTerritory('token-a');
  online = true;
  document.dispatchEvent(new Event('visibilitychange'));
  await settle();
  assert.equal(claimTerritory([]).total, serverCells.length);
});

test('territory sync retries back off while the server stays unreachable', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    online = false;
    await syncTerritory('token-a');
    mock.timers.tick(SYNC_RETRY_FIRST_MS - 1);
    await settle();
    assert.equal(fetchCalls, 1);
    mock.timers.tick(1);
    await settle();
    assert.equal(fetchCalls, 2);
    mock.timers.tick(SYNC_RETRY_FIRST_MS * 2 - 1);
    await settle();
    assert.equal(fetchCalls, 2);
    online = true;
    mock.timers.tick(1);
    await settle();
    assert.equal(fetchCalls, 3);
    assert.equal(claimTerritory([]).total, serverCells.length);
  } finally {
    mock.timers.reset();
  }
});

test('signing out cancels a pending territory retry', async () => {
  online = false;
  await syncTerritory('token-a');
  await syncTerritory(null);
  online = true;
  window.dispatchEvent(new Event('online'));
  document.dispatchEvent(new Event('visibilitychange'));
  await settle();
  assert.equal(fetchCalls, 1);
});
