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

// 마지막으로 받은 기록 목록. 화면을 다시 열 때 비우지 않고 먼저 보여준 뒤 새로 받습니다.
let runsCache: { token: string; runs: RunRecord[] } | null = null;
let runsInFlight: { token: string; request: Promise<RunRecord[]> } | null = null;
// 기록이 바뀌면 그 전에 보낸 요청의 응답은 같이 쓰지 않습니다. 화면들의 새로고침보다 먼저 등록됩니다.
window.addEventListener('wannarun:records', () => { runsInFlight = null; });
export function cachedRunningRecords(token: string | null) {
  return token && runsCache?.token === token ? runsCache.runs : null;
}
export function getRunningRecords(token: string) {
  // 같은 목록을 여러 화면이 동시에 부르면 요청 하나를 같이 씁니다.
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
