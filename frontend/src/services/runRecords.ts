import type { RunResult } from './tracking';
import { readJson, readText, removeKey, writeJson } from './storage';
export type SavedRun = RunResult & { title: string; note: string };
export function recordKey(userId?: string) { return `wannarun.records.v1.${userId ?? 'guest'}`; }
export function readRecords(key: string): SavedRun[] {
  const text = readText(key);
  let raw: unknown = [];
  if (text !== null) {
    try { raw = JSON.parse(text); }
    catch { raw = null; }
  }
  if (!Array.isArray(raw) || !raw.every(value => value && typeof value.id === 'string' &&
    typeof value.title === 'string' && typeof value.note === 'string' &&
    Number.isFinite(value.durationSeconds) && value.durationSeconds >= 0 &&
    Number.isFinite(value.distanceMeters) && value.distanceMeters >= 0 &&
    Number.isFinite(value.points) && ['gps', 'demo'].includes(value.source) &&
    typeof value.startedAt === 'string' && Number.isFinite(Date.parse(value.startedAt)) &&
    typeof value.endedAt === 'string' && Number.isFinite(Date.parse(value.endedAt)))) {
    throw new Error('이 기기의 기존 기록을 읽지 못해 새 기록을 더하지 않았어요. 기존 기록은 지우지 않았어요.');
  }
  return raw.map(value => ({
    ...value,
    path: Array.isArray(value.path) ? value.path : [],
    speedSamples: Array.isArray(value.speedSamples) ? value.speedSamples : [],
  }));
}
const ACTIVE_RUN_KEY = 'wannarun.activeRun.v1';
const PENDING_RESULT_KEY = 'wannarun.pendingResult.v1';
function storeOrClear(key: string, value: unknown) {
  if (value === null) removeKey(key);
  else writeJson(key, value);
}
export const readActiveRun = () => readJson<unknown>(ACTIVE_RUN_KEY, null);
export const storeActiveRun = (value: unknown) => storeOrClear(ACTIVE_RUN_KEY, value);
export const readPendingResult = () => readJson<unknown>(PENDING_RESULT_KEY, null);
export const storePendingResult = (value: unknown) => storeOrClear(PENDING_RESULT_KEY, value);
export const hasUnfinishedRun = () => readActiveRun() !== null || readPendingResult() !== null;

export function saveRecord(key: string, record: SavedRun) {
  const records = readRecords(key);
  if (!writeJson(key, [record, ...records.filter(item => item.id !== record.id)])) {
    throw new Error('기기 저장 공간이 부족해 기록을 저장하지 못했어요. 결과는 화면에 그대로 있어요. 공간을 비운 뒤 다시 저장해 주세요.');
  }
  window.dispatchEvent(new Event('wannarun:records'));
}
export function removeRecords(key: string, ids: string[]) {
  const remove = new Set(ids);
  if (!writeJson(key, readRecords(key).filter(item => !remove.has(item.id)))) {
    throw new Error('이 기기에 저장된 기록을 지우지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  }
  window.dispatchEvent(new Event('wannarun:records'));
}
export function clock(seconds: number) {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole % 3600 / 60);
  const rest = String(whole % 60).padStart(2, '0');
  return whole < 3600 ? `${minutes}:${rest}` : `${Math.floor(whole / 3600)}:${String(minutes).padStart(2, '0')}:${rest}`;
}
export function pace(record: Pick<RunResult, 'distanceMeters' | 'durationSeconds'>) {
  if (record.distanceMeters <= 0 || record.durationSeconds <= 0) return '—';
  const seconds = Math.round(record.durationSeconds / (record.distanceMeters / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
