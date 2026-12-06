import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRACE_S, HEAD_START_S, SPAWN_GAP_M, beaconFor, createZombie, shouldPulse, shouldSpeak, stepZombie, summarizeZombie,
  usualSpeed, zombieGap, zombieSpeed, zoneFor, type ZombieEvent, type ZombieInput, type ZombieState,
} from '../src/services/zombie.ts';

const input = (elapsed: number, distance: number, extra: Partial<ZombieInput> = {}): ZombieInput =>
  ({ elapsed, distance, speed: 3, paused: false, signal: true, ...extra });

/** 출발부터 seconds초 동안 1초마다 runnerMps로 달린 뒤의 좀비. */
function chase(zombieMps: number, seconds: number, runnerMps: (t: number) => number, extra: (t: number) => Partial<ZombieInput> = () => ({})) {
  const state = createZombie(zombieMps);
  const events: { t: number; event: ZombieEvent }[] = [];
  let distance = 0;
  for (let t = 0; t <= seconds; t += 1) {
    if (t > 0) distance += runnerMps(t);
    for (const event of stepZombie(state, input(t, distance, { speed: runnerMps(t), ...extra(t) }))) events.push({ t, event });
  }
  return { state, events, distance };
}

test('usual speed is the median of the five most recent usable runs, never faster than that', () => {
  const run = (day: number, meters: number, seconds: number) => ({ startedAt: `2026-11-${String(day).padStart(2, '0')}T00:00:00Z`, distanceMeters: meters, durationSeconds: seconds });
  assert.equal(usualSpeed([]), null);
  // 짧은 기록(500m 미만)과 말이 안 되는 속도는 뺍니다.
  assert.equal(usualSpeed([run(1, 300, 60), run(2, 5000, 100)]), null);
  const runs = [run(1, 5000, 500), run(2, 5000, 1000), run(3, 5000, 2000), run(4, 5000, 2500), run(5, 5000, 1250), run(6, 5000, 1600)];
  // 가장 오래된 1일(10m/s, 어차피 제외)을 뺀 최근 다섯: 5, 2.5, 2, 4, 3.125 → 중앙값 3.125
  assert.equal(usualSpeed(runs), 3.125);
  assert.equal(usualSpeed(runs.slice(1, 3)), (5 + 2.5) / 2);
  assert.ok(zombieSpeed(3, 'sprinter') <= 3);
  assert.equal(zombieSpeed(4, 'walker'), 3);
});

test('zombie waits for the head start, then spawns 100 m behind', () => {
  const state = createZombie(2);
  assert.deepEqual(stepZombie(state, input(0, 0)), []);
  assert.deepEqual(stepZombie(state, input(HEAD_START_S - 1, 150)), []);
  assert.equal(state.phase, 'waiting');
  assert.deepEqual(stepZombie(state, input(HEAD_START_S, 160)), [{ kind: 'released' }]);
  assert.equal(zombieGap(state, 160), SPAWN_GAP_M);
  stepZombie(state, input(HEAD_START_S + 2, 160 + 6));
  assert.equal(zombieGap(state, 166), SPAWN_GAP_M + 6 - 4);
});

test('a slower runner gets caught, rests 20 s, and the zombie respawns 100 m behind', () => {
  const { state, events } = chase(3, HEAD_START_S + 200, () => 2);
  const caught = events.filter(item => item.event.kind === 'caught');
  // 1m/s씩 좁혀져 출발 100초 뒤 첫 잡힘, 쉬는 20초 뒤 다시 100초.
  assert.equal(caught[0].t, HEAD_START_S + 100);
  const respawn = events.find(item => item.event.kind === 'respawned');
  assert.equal(respawn?.t, HEAD_START_S + 100 + GRACE_S);
  assert.equal(state.catches, 1);
  assert.equal(state.phase, 'chasing');
  assert.ok(zombieGap(state, (HEAD_START_S + 200) * 2) > 0);
  const summary = summarizeZombie(state, 'sprinter');
  assert.equal(summary.catches, 1);
  assert.equal(summary.bestSurvivalSeconds, 100);
});

test('the zombie freezes while paused, without signal, and after 4 s nearly stopped', () => {
  const state = createZombie(3);
  stepZombie(state, input(HEAD_START_S, 200));
  const start = state.zombieMeters;
  stepZombie(state, input(HEAD_START_S + 1, 200, { paused: true }));
  assert.equal(state.frozen, 'paused');
  stepZombie(state, input(HEAD_START_S + 2, 200, { signal: false }));
  assert.equal(state.frozen, 'signal');
  assert.equal(state.zombieMeters, start);
  // 신호 대기: 처음 4초 동안은 아직 따라오다가, 4초째부터 멈춥니다.
  for (let t = 3; t <= 6; t += 1) stepZombie(state, input(HEAD_START_S + t, 200, { speed: 0.3 }));
  assert.equal(state.frozen, null);
  const beforeFreeze = state.zombieMeters;
  stepZombie(state, input(HEAD_START_S + 7, 200, { speed: 0.3 }));
  assert.equal(state.frozen, 'stopped');
  stepZombie(state, input(HEAD_START_S + 30, 200, { speed: 0.2 }));
  assert.equal(state.zombieMeters, beforeFreeze);
  // 다시 달리면 바로 쫓아옵니다.
  stepZombie(state, input(HEAD_START_S + 31, 203, { speed: 3 }));
  assert.equal(state.frozen, null);
  assert.equal(state.zombieMeters, beforeFreeze + 3);
});

test('a frozen zombie does not start or respawn until the runner moves again', () => {
  const state = createZombie(3);
  stepZombie(state, input(HEAD_START_S, 100, { paused: true }));
  assert.equal(state.phase, 'waiting');
  stepZombie(state, input(HEAD_START_S + 1, 100));
  assert.equal(state.phase, 'chasing');
});

test('escapes count only after a close call, and the closest call is remembered', () => {
  // 좀비 3m/s. 나는 처음 2m/s로 따라잡히다가(30m 안까지) 5m/s로 벌립니다.
  const { state, events } = chase(3, HEAD_START_S + 300, t => t < HEAD_START_S + 75 ? 2 : 5);
  assert.equal(state.catches, 0);
  assert.deepEqual(events.filter(item => item.event.kind === 'escaped').length, 1);
  const summary = summarizeZombie(state, 'sprinter');
  assert.equal(summary.escapes, 1);
  assert.equal(summary.closest, 26);
});

test('voice thresholds are read once while closing, and again only after pulling away', () => {
  const state: ZombieState = createZombie(0);
  stepZombie(state, input(HEAD_START_S, 100));
  const closer = (distance: number) => stepZombie(state, input(state.lastAt! + 1, distance))
    .filter(event => event.kind === 'closer').map(event => event.kind === 'closer' ? event.meters : 0);
  // 좀비는 0m/s로 서 있으므로 거리가 곧 간격 + 0입니다(좀비는 0m 지점).
  assert.deepEqual(closer(99), [100]);
  assert.deepEqual(closer(101), []);
  assert.deepEqual(closer(98), []);
  assert.deepEqual(closer(48), [50]);
  assert.deepEqual(closer(52), []);
  assert.deepEqual(closer(49), []);
  assert.deepEqual(closer(70), []);
  assert.deepEqual(closer(49), [50]);
});

test('haptic cadence follows the gap and speech is rate limited except for big moments', () => {
  assert.equal(zoneFor(200), 'far');
  assert.equal(zoneFor(120), 'near');
  assert.equal(zoneFor(60), 'close');
  assert.equal(zoneFor(39), 'danger');
  assert.equal(beaconFor('far'), null);
  assert.deepEqual(beaconFor('near'), { pulses: 1, everyMs: 8000 });
  assert.deepEqual(beaconFor('close'), { pulses: 2, everyMs: 4000 });
  assert.deepEqual(beaconFor('danger'), { pulses: 3, everyMs: 2000 });
  assert.equal(shouldPulse('far', null, 0, null), false);
  assert.equal(shouldPulse('close', 'close', 10_000, 7_000), false);
  assert.equal(shouldPulse('close', 'close', 11_000, 7_000), true);
  // 더 가까운 구간으로 들어오면 박자를 기다리지 않습니다.
  assert.equal(shouldPulse('danger', 'close', 7_500, 7_000), true);
  assert.equal(shouldSpeak({ kind: 'closer', meters: 50 }, 10_000, 0), false);
  assert.equal(shouldSpeak({ kind: 'closer', meters: 50 }, 15_000, 0), true);
  assert.equal(shouldSpeak({ kind: 'caught' }, 1_000, 0), true);
});
