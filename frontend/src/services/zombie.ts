
export type ZombieLevel = 'walker' | 'runner' | 'sprinter';
export const ZOMBIE_LEVELS: Record<ZombieLevel, { label: string; factor: number }> = {
  walker: { label: '걷는 좀비', factor: 0.75 },
  runner: { label: '달리는 좀비', factor: 0.9 },
  sprinter: { label: '단거리 좀비', factor: 1 },
};
export const ZOMBIE_LEVEL_ORDER: ZombieLevel[] = ['walker', 'runner', 'sprinter'];

export type ZombieSettings = { enabled: boolean; level: ZombieLevel; haptics: boolean; voice: boolean; watch: boolean };
export const DEFAULT_ZOMBIE_SETTINGS: ZombieSettings = { enabled: false, level: 'walker', haptics: true, voice: true, watch: true };
const SETTINGS_KEY = 'wannarun.zombie.v1';

export function readZombieSettings(): ZombieSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') as Partial<ZombieSettings> | null;
    if (!raw || typeof raw !== 'object') return DEFAULT_ZOMBIE_SETTINGS;
    const flag = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
    return {
      enabled: flag(raw.enabled, DEFAULT_ZOMBIE_SETTINGS.enabled),
      level: raw.level && raw.level in ZOMBIE_LEVELS ? raw.level : DEFAULT_ZOMBIE_SETTINGS.level,
      haptics: flag(raw.haptics, DEFAULT_ZOMBIE_SETTINGS.haptics),
      voice: flag(raw.voice, DEFAULT_ZOMBIE_SETTINGS.voice),
      watch: flag(raw.watch, DEFAULT_ZOMBIE_SETTINGS.watch),
    };
  } catch {
    return DEFAULT_ZOMBIE_SETTINGS;
  }
}

export function saveZombieSettings(settings: ZombieSettings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
}

export const FALLBACK_SPEED_MPS = 1000 / 420;
const USUAL_RUNS = 5;
const MIN_USUAL_METERS = 500;
const MIN_USUAL_MPS = 1;
const MAX_USUAL_MPS = 7;

export type PastPace = { startedAt: string; distanceMeters: number; durationSeconds: number };

export function usualSpeed(runs: PastPace[]): number | null {
  const speeds = runs
    .filter(run => run.distanceMeters >= MIN_USUAL_METERS && run.durationSeconds > 0 && Number.isFinite(Date.parse(run.startedAt)))
    .map(run => ({ at: Date.parse(run.startedAt), mps: run.distanceMeters / run.durationSeconds }))
    .filter(run => run.mps >= MIN_USUAL_MPS && run.mps <= MAX_USUAL_MPS)
    .sort((a, b) => b.at - a.at)
    .slice(0, USUAL_RUNS)
    .map(run => run.mps)
    .sort((a, b) => a - b);
  if (!speeds.length) return null;
  const middle = speeds.length >> 1;
  return speeds.length % 2 ? speeds[middle] : (speeds[middle - 1] + speeds[middle]) / 2;
}

export function zombieSpeed(usual: number, level: ZombieLevel) {
  return usual * ZOMBIE_LEVELS[level].factor;
}

export const HEAD_START_S = 60;
export const SPAWN_GAP_M = 100;
export const GRACE_S = 20;
export const STOPPED_MPS = 0.8;
export const STOPPED_S = 4;
export const ESCAPE_ARM_M = 30;
export const ESCAPE_CLEAR_M = 100;
const MAX_STEP_S = 5;
export const VOICE_THRESHOLDS = [100, 50, 20] as const;
const RE_ARM_M = 15;

export type ZombieZone = 'far' | 'near' | 'close' | 'danger';
export type FreezeReason = 'paused' | 'signal' | 'stopped';

export type ZombieState = {
  speed: number;
  zombieMeters: number;
  phase: 'waiting' | 'chasing' | 'grace';
  graceUntil: number;
  frozen: FreezeReason | null;
  slowSince: number | null;
  lastAt: number | null;
  catches: number;
  escapes: number;
  escapeArmed: boolean;
  closest: number | null;
  approachMin: number;
  survival: number;
  bestSurvival: number;
  chaseSeconds: number;
  voiceLevel: number;
};

export type ZombieInput = {
  elapsed: number;
  distance: number;
  speed: number;
  paused: boolean;
  signal: boolean;
  maxStep?: number;
};

export type ZombieEvent =
  | { kind: 'released' }
  | { kind: 'closer'; meters: number }
  | { kind: 'escaped' }
  | { kind: 'caught' }
  | { kind: 'respawned' };

export function createZombie(speed: number): ZombieState {
  return {
    speed, zombieMeters: 0, phase: 'waiting', graceUntil: 0, frozen: null, slowSince: null, lastAt: null,
    catches: 0, escapes: 0, escapeArmed: false, closest: null, approachMin: Infinity,
    survival: 0, bestSurvival: 0, chaseSeconds: 0, voiceLevel: 0,
  };
}

export function zombieGap(state: ZombieState, distance: number) {
  return distance - state.zombieMeters;
}

export function zoneFor(gap: number): ZombieZone {
  return gap > 150 ? 'far' : gap > 80 ? 'near' : gap > 40 ? 'close' : 'danger';
}

export function beaconFor(zone: ZombieZone): { pulses: number; everyMs: number } | null {
  return zone === 'near' ? { pulses: 1, everyMs: 8000 }
    : zone === 'close' ? { pulses: 2, everyMs: 4000 }
    : zone === 'danger' ? { pulses: 3, everyMs: 2000 } : null;
}

export function pulsePattern(pulses: number): number[] {
  const pattern: number[] = [];
  for (let i = 0; i < pulses; i += 1) pattern.push(...(i ? [110, 70] : [70]));
  return pattern;
}
export const CAUGHT_PATTERN = [600];

function freezeFor(state: ZombieState, input: ZombieInput): FreezeReason | null {
  if (input.paused) return 'paused';
  if (!input.signal) return 'signal';
  return state.slowSince !== null && input.elapsed - state.slowSince >= STOPPED_S ? 'stopped' : null;
}

function bankApproach(state: ZombieState) {
  if (Number.isFinite(state.approachMin)) state.closest = Math.min(state.closest ?? Infinity, state.approachMin);
  state.approachMin = Infinity;
}

export function stepZombie(state: ZombieState, input: ZombieInput): ZombieEvent[] {
  const events: ZombieEvent[] = [];
  const dt = state.lastAt === null ? 0 : Math.min(input.maxStep ?? MAX_STEP_S, Math.max(0, input.elapsed - state.lastAt));
  state.lastAt = input.elapsed;
  if (input.paused || !input.signal || input.speed >= STOPPED_MPS) state.slowSince = null;
  else state.slowSince ??= input.elapsed;
  state.frozen = freezeFor(state, input);

  if (state.phase === 'waiting') {
    if (input.elapsed < HEAD_START_S || state.frozen) return events;
    state.phase = 'chasing';
    state.zombieMeters = input.distance - SPAWN_GAP_M;
    events.push({ kind: 'released' });
    return events;
  }
  if (state.phase === 'grace') {
    if (input.elapsed < state.graceUntil || state.frozen) return events;
    state.phase = 'chasing';
    state.zombieMeters = input.distance - SPAWN_GAP_M;
    state.voiceLevel = 0;
    events.push({ kind: 'respawned' });
    return events;
  }
  if (state.frozen) return events;

  state.zombieMeters += state.speed * dt;
  state.survival += dt;
  state.chaseSeconds += dt;
  state.bestSurvival = Math.max(state.bestSurvival, state.survival);
  const gap = zombieGap(state, input.distance);

  if (gap <= 0) {
    state.catches += 1;
    state.phase = 'grace';
    state.graceUntil = input.elapsed + GRACE_S;
    state.survival = 0;
    state.escapeArmed = false;
    state.approachMin = Infinity;
    state.voiceLevel = 0;
    events.push({ kind: 'caught' });
    return events;
  }

  if (gap < state.approachMin) state.approachMin = gap;
  else if (gap > state.approachMin + 5) bankApproach(state);

  if (gap < ESCAPE_ARM_M) state.escapeArmed = true;
  else if (state.escapeArmed && gap > ESCAPE_CLEAR_M) {
    state.escapeArmed = false;
    state.escapes += 1;
    events.push({ kind: 'escaped' });
  }

  while (state.voiceLevel > 0 && gap > VOICE_THRESHOLDS[state.voiceLevel - 1] + RE_ARM_M) state.voiceLevel -= 1;
  const reached = VOICE_THRESHOLDS.filter(meters => gap <= meters).length;
  if (reached > state.voiceLevel) {
    state.voiceLevel = reached;
    events.push({ kind: 'closer', meters: VOICE_THRESHOLDS[reached - 1] });
  }
  return events;
}

export type ZombieSummary = {
  level: ZombieLevel;
  released: boolean;
  catches: number;
  escapes: number;
  closest: number | null;
  bestSurvivalSeconds: number;
  chaseSeconds: number;
};

export function summarizeZombie(state: ZombieState, level: ZombieLevel): ZombieSummary {
  const closest = Math.min(state.closest ?? Infinity, state.phase === 'chasing' ? state.approachMin : Infinity);
  return {
    level, released: state.phase !== 'waiting', catches: state.catches, escapes: state.escapes,
    closest: Number.isFinite(closest) ? Math.round(closest) : null,
    bestSurvivalSeconds: Math.floor(state.bestSurvival), chaseSeconds: Math.floor(state.chaseSeconds),
  };
}

export function isZombieSummary(value: unknown): value is ZombieSummary {
  const item = value as Partial<ZombieSummary> | null;
  return Boolean(item && typeof item.level === 'string' && item.level in ZOMBIE_LEVELS && typeof item.released === 'boolean' &&
    [item.catches, item.escapes, item.bestSurvivalSeconds, item.chaseSeconds].every(Number.isFinite) &&
    (item.closest === null || Number.isFinite(item.closest)));
}

export function zombieLine(event: ZombieEvent): string {
  switch (event.kind) {
    case 'released': return '좀비가 쫓아오기 시작했어요';
    case 'respawned': return '좀비가 다시 쫓아와요';
    case 'escaped': return '따돌렸어요';
    case 'caught': return `잡혔어요, ${GRACE_S}초 뒤 다시 쫓아와요`;
    case 'closer': return event.meters <= 20 ? '좀비가 바로 뒤에 있어요' : `좀비 ${event.meters}미터`;
  }
}

export const VOICE_GAP_MS = 15_000;
export function shouldSpeak(event: ZombieEvent, now: number, lastSpokeAt: number | null) {
  if (event.kind === 'caught' || event.kind === 'escaped') return true;
  return lastSpokeAt === null || now - lastSpokeAt >= VOICE_GAP_MS;
}

export function shouldPulse(zone: ZombieZone, previous: ZombieZone | null, now: number, lastPulseAt: number | null) {
  const beacon = beaconFor(zone);
  if (!beacon) return false;
  const closer = previous === null || ZONES.indexOf(zone) > ZONES.indexOf(previous);
  return closer || lastPulseAt === null || now - lastPulseAt >= beacon.everyMs;
}
const ZONES: ZombieZone[] = ['far', 'near', 'close', 'danger'];
