import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  cellsAlong, claimTerritory, clearLocalTerritory, enterAccountMode, enterGuestMode, replaceRivalArea, setAccountCells,
  type Position,
} from '../src/services/territory.ts';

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
Object.assign(globalThis, { window: Object.assign(new EventTarget(), { localStorage }) });

const GUEST_KEY = 'wannarun-guest-territory-h3-v2';
const eastward: Position[] = [[35.1688, 129.1258], [35.1688, 129.1300]];
const extended: Position[] = [[35.1688, 129.1258], [35.1688, 129.1340]];

beforeEach(() => { full = false; enterGuestMode(); clearLocalTerritory(); store.clear(); });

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
