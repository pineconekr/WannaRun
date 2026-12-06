// 좀비 모드: 내가 지나온 길을 따라 가상의 좀비가 쫓아옵니다.
// 화면·소리·진동과 상관없는 계산만 둡니다(테스트가 node에서 그대로 불러옵니다).
// 안전이 먼저라 멈추거나 신호가 끊기면 좀비도 멈추고, 잡혀도 영토·순위에는 아무 영향이 없습니다.

export type ZombieLevel = 'walker' | 'runner' | 'sprinter';
/** 평소 속도에 곱하는 값. 1을 넘지 않아 평소보다 빨리 달리게 몰아붙이지 않습니다. */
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
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* 저장 공간이 없으면 이번 화면에서만 씁니다. */ }
}

/** 기록이 없을 때의 평소 페이스 7:00/km. */
export const FALLBACK_SPEED_MPS = 1000 / 420;
const USUAL_RUNS = 5;
// 이보다 짧거나 말이 안 되는 속도의 기록은 평소 페이스 계산에서 뺍니다.
const MIN_USUAL_METERS = 500;
const MIN_USUAL_MPS = 1;
const MAX_USUAL_MPS = 7;

export type PastPace = { startedAt: string; distanceMeters: number; durationSeconds: number };

/** 최근 기록 5개의 평균 속도 중앙값(m/s). 쓸 만한 기록이 없으면 null(그때는 FALLBACK_SPEED_MPS). */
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

/** 출발 뒤 이 시간이 지나면 좀비가 내 뒤 SPAWN_GAP_M에서 쫓아오기 시작합니다. */
export const HEAD_START_S = 60;
export const SPAWN_GAP_M = 100;
/** 잡힌 뒤 다시 쫓아오기까지 쉬는 시간. */
export const GRACE_S = 20;
/** 이보다 느린 상태가 이만큼 이어지면 신호 대기로 보고 좀비를 멈춥니다. */
export const STOPPED_MPS = 0.8;
export const STOPPED_S = 4;
/** 이만큼 가까워졌다가 */
export const ESCAPE_ARM_M = 30;
/** 이만큼 다시 벌리면 따돌린 것으로 셉니다. */
export const ESCAPE_CLEAR_M = 100;
/** 위치가 한참 늦게 와도 좀비가 한 번에 뛰어오르지 않게 한 번에 움직이는 시간을 자릅니다. */
const MAX_STEP_S = 5;
/** 가까워질 때 한 번씩 읽어 주는 거리. 다시 이만큼 + RE_ARM_M 멀어지면 다시 읽습니다. */
export const VOICE_THRESHOLDS = [100, 50, 20] as const;
const RE_ARM_M = 15;

export type ZombieZone = 'far' | 'near' | 'close' | 'danger';
export type FreezeReason = 'paused' | 'signal' | 'stopped';

export type ZombieState = {
  speed: number;
  /** 좀비가 내 길을 따라 온 거리(m). 출발 뒤쪽이면 음수. */
  zombieMeters: number;
  phase: 'waiting' | 'chasing' | 'grace';
  graceUntil: number;
  frozen: FreezeReason | null;
  slowSince: number | null;
  lastAt: number | null;
  catches: number;
  escapes: number;
  escapeArmed: boolean;
  /** 잡히지 않고 지나간 가장 가까운 거리. */
  closest: number | null;
  approachMin: number;
  /** 지금 이어지는 추격 시간과 가장 오래 버틴 시간(초). 멈춰 있던 시간은 넣지 않습니다. */
  survival: number;
  bestSurvival: number;
  chaseSeconds: number;
  voiceLevel: number;
};

export type ZombieInput = {
  /** 러닝 시간(초). 일시정지 동안 흐르지 않고, 데모는 재생 시계를 씁니다. */
  elapsed: number;
  distance: number;
  /** 지금 속도(m/s). */
  speed: number;
  paused: boolean;
  /** 위치를 제때 받고 있는지. */
  signal: boolean;
  /** 한 번에 흐르는 시간의 상한(초). 데모 재생 시계는 한 번에 몇 초씩 건너뛰므로 상한을 풉니다. 기본 MAX_STEP_S. */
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

/** 진동 박자: 가까울수록 짧은 간격에 더 여러 번. 멀면 조용히. */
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

/** 지금 걸린 안전 정지. 일시정지 > 신호 > 멈춤 순으로 하나만. */
function freezeFor(state: ZombieState, input: ZombieInput): FreezeReason | null {
  if (input.paused) return 'paused';
  if (!input.signal) return 'signal';
  return state.slowSince !== null && input.elapsed - state.slowSince >= STOPPED_S ? 'stopped' : null;
}

function bankApproach(state: ZombieState) {
  if (Number.isFinite(state.approachMin)) state.closest = Math.min(state.closest ?? Infinity, state.approachMin);
  state.approachMin = Infinity;
}

/** 시간을 한 걸음 보내고 그동안 일어난 일을 돌려줍니다. state는 그 자리에서 바뀝니다. */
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

  // 아슬아슬: 이번 접근에서 가장 가까웠던 거리. 다시 벌어지기 시작하면 기록으로 남깁니다.
  if (gap < state.approachMin) state.approachMin = gap;
  else if (gap > state.approachMin + 5) bankApproach(state);

  if (gap < ESCAPE_ARM_M) state.escapeArmed = true;
  else if (state.escapeArmed && gap > ESCAPE_CLEAR_M) {
    state.escapeArmed = false;
    state.escapes += 1;
    events.push({ kind: 'escaped' });
  }

  // 같은 거리를 GPS 흔들림으로 여러 번 읽지 않도록, 충분히 멀어져야 다시 읽습니다.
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
  /** 잡히지 않고 지나간 가장 가까운 거리(m). 가까이 온 적이 없으면 null. */
  closest: number | null;
  bestSurvivalSeconds: number;
  chaseSeconds: number;
};

export function summarizeZombie(state: ZombieState, level: ZombieLevel): ZombieSummary {
  // 끝날 때 쫓기던 중이었으면 그 접근도 잡히지 않은 것으로 셉니다.
  const closest = Math.min(state.closest ?? Infinity, state.phase === 'chasing' ? state.approachMin : Infinity);
  return {
    level, released: state.phase !== 'waiting', catches: state.catches, escapes: state.escapes,
    closest: Number.isFinite(closest) ? Math.round(closest) : null,
    bestSurvivalSeconds: Math.floor(state.bestSurvival), chaseSeconds: Math.floor(state.chaseSeconds),
  };
}

/** 저장해 둔 결과에서 되살릴 때 모양을 확인합니다. */
export function isZombieSummary(value: unknown): value is ZombieSummary {
  const item = value as Partial<ZombieSummary> | null;
  return Boolean(item && typeof item.level === 'string' && item.level in ZOMBIE_LEVELS && typeof item.released === 'boolean' &&
    [item.catches, item.escapes, item.bestSurvivalSeconds, item.chaseSeconds].every(Number.isFinite) &&
    (item.closest === null || Number.isFinite(item.closest)));
}

/** 음성 안내 문구. 사건마다 한 줄. */
export function zombieLine(event: ZombieEvent): string {
  switch (event.kind) {
    case 'released': return '좀비가 쫓아오기 시작했어요';
    case 'respawned': return '좀비가 다시 쫓아와요';
    case 'escaped': return '따돌렸어요';
    case 'caught': return `잡혔어요, ${GRACE_S}초 뒤 다시 쫓아와요`;
    case 'closer': return event.meters <= 20 ? '좀비가 바로 뒤에 있어요' : `좀비 ${event.meters}미터`;
  }
}

/** 잡힘·따돌림은 꼭 알리고, 나머지는 간격을 지킵니다. */
export const VOICE_GAP_MS = 15_000;
export function shouldSpeak(event: ZombieEvent, now: number, lastSpokeAt: number | null) {
  if (event.kind === 'caught' || event.kind === 'escaped') return true;
  return lastSpokeAt === null || now - lastSpokeAt >= VOICE_GAP_MS;
}

/** 지금 박자에 맞춰 진동할 차례인지. 더 가까운 구간으로 들어오면 바로 울립니다. */
export function shouldPulse(zone: ZombieZone, previous: ZombieZone | null, now: number, lastPulseAt: number | null) {
  const beacon = beaconFor(zone);
  if (!beacon) return false;
  const closer = previous === null || ZONES.indexOf(zone) > ZONES.indexOf(previous);
  return closer || lastPulseAt === null || now - lastPulseAt >= beacon.everyMs;
}
const ZONES: ZombieZone[] = ['far', 'near', 'close', 'danger'];
