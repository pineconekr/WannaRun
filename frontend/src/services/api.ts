import { authRequest } from './auth';
import type { SpeedSample } from './tracking';

export type RunRecord = {
  id: string;
  started_at: string;
  ended_at: string;
  distance_m: number;
  duration_s: number;
  path: [number, number][];
  title: string;
  note: string;
  source: 'gps' | 'demo' | 'legacy';
  speed_samples: SpeedSample[];
};
export type NewRunRecord = Omit<RunRecord, 'id' | 'title' | 'note' | 'source' | 'speed_samples'> &
  Partial<Pick<RunRecord, 'id' | 'title' | 'note' | 'source' | 'speed_samples'>>;

let runsCache: { token: string; runs: RunRecord[] } | null = null;
let runsInFlight: { token: string; request: Promise<RunRecord[]> } | null = null;
window.addEventListener('wannarun:records', () => { runsInFlight = null; });
export function cachedRunningRecords(token: string | null) {
  return token && runsCache?.token === token ? runsCache.runs : null;
}
export function getRunningRecords(token: string) {
  if (runsInFlight?.token === token) return runsInFlight.request;
  const request = authRequest<RunRecord[]>('/runs', {}, token)
    .then(runs => { runsCache = { token, runs }; return runs; })
    .finally(() => { if (runsInFlight?.request === request) runsInFlight = null; });
  runsInFlight = { token, request };
  return request;
}
export function saveRunningRecord(record: NewRunRecord, token: string) {
  return authRequest<RunRecord>('/runs', { method: 'POST', body: JSON.stringify(record) }, token);
}
export function getRunningRecord(id: string, token: string) {
  return authRequest<RunRecord>(`/runs/${encodeURIComponent(id)}`, {}, token);
}
export function deleteRunningRecord(id: string, token: string) {
  return authRequest<void>(`/runs/${encodeURIComponent(id)}`, { method: 'DELETE' }, token);
}
export function updateRunningRecord(id: string, metadata: { title: string; note: string }, token: string) {
  return authRequest<RunRecord>(`/runs/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(metadata) }, token);
}
