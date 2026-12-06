import React, { useEffect, useId, useMemo, useState } from 'react';
import { cachedRunningRecords, deleteRunningRecord, getRunningRecords, saveRunningRecord, updateRunningRecord, type RunRecord } from '../services/api';
import { useAuth } from '../components/AuthProvider';
import { RunStats } from '../components/RunStats';
import { SpeedChart } from '../components/SpeedChart';
import TerritoryMap from '../components/map/TerritoryMap';
import { InlineConfirm, ListSkeleton, RetryError } from '../components/ui';
import { pace, readRecords, recordKey, removeRecords, saveRecord, type SavedRun } from '../services/runRecords';
import { ApiError } from '../services/auth';
import { cellsAlong, type Position } from '../services/territory';
import type { SpeedSample } from '../services/tracking';
import { formatKm, formatRunDate } from '../services/format';
import { syncTerritory } from '../services/territorySync';

type Source = 'gps' | 'demo' | 'legacy';
type Item = {
  key: string; id: string; source: Source; title: string; startedAt: string; endedAt: string;
  distanceMeters: number; durationSeconds: number; path: Position[]; samples: SpeedSample[]; note: string;
  deviceOnly: boolean; unlisted: boolean;
};
const sourceLabels: Record<Source, string> = { gps: 'GPS', demo: '데모', legacy: '기존 기록' };

function fromServer(run: RunRecord): Item {
  return {
    key: `s-${run.id}`, id: run.id, source: run.source ?? 'legacy', title: run.title || '오늘의 러닝', startedAt: run.started_at, endedAt: run.ended_at,
    distanceMeters: run.distance_m, durationSeconds: run.duration_s, path: run.path ?? [], samples: run.speed_samples ?? [], note: run.note,
    deviceOnly: false, unlisted: false,
  };
}
function fromDevice(record: SavedRun): Item {
  return {
    key: `d-${record.id}`, id: record.id, source: record.source, title: record.title, startedAt: record.startedAt, endedAt: record.endedAt,
    distanceMeters: record.distanceMeters, durationSeconds: record.durationSeconds, path: record.path, samples: record.speedSamples ?? [], note: record.note,
    deviceOnly: true, unlisted: Boolean(record.serverId),
  };
}

type Meta = { title: string; note: string };
type Actions = { onSave: (meta: Meta) => Promise<void>; onDelete: () => Promise<void> };

/** 저장한 러닝의 이름·메모 고치기. 경로와 거리는 바꾸지 않습니다. */
function RecordEdit({ item, onSave, onDelete }: { item: Item } & Actions) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [note, setNote] = useState(item.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (confirmDelete) return <>
    <InlineConfirm tone="danger" cancelLabel="취소" confirmLabel={busy ? '삭제 중…' : '기록 삭제'}
      message={`‘${item.title}’ 기록을 삭제할까요? 되돌릴 수 없어요. ${item.deviceOnly ? '이 기기의 영토는 그대로 남아요.'
        : item.source === 'gps' ? '이 러닝으로 얻은 칸은 내 영토에서 빠지고, 다른 러너에게서 빼앗았던 칸은 그 러너에게 돌아가요.'
        : '이 기록은 영토와 관계없어서 영토는 그대로예요.'}`}
      onCancel={() => { setConfirmDelete(false); setError(''); }}
      onConfirm={async () => {
        if (busy) return;
        setBusy(true); setError('');
        try { await onDelete(); }
        catch (reason) { setError(reason instanceof Error ? reason.message : '삭제하지 못했어요. 다시 시도해 주세요.'); setBusy(false); }
      }} />
    {error && <p className="wr-error" role="alert">{error}</p>}
  </>;
  if (!editing) return <div className="wr-actions">
    <button type="button" className="wr-link-button" onClick={() => { setTitle(item.title); setNote(item.note); setEditing(true); }}>이름·메모 고치기</button>
    <button type="button" className="wr-link-button wr-link-danger" onClick={() => setConfirmDelete(true)}>기록 삭제</button>
  </div>;
  return <form className="wr-form wr-record-edit" onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try { await onSave({ title: title.trim() || item.title, note: note.trim() }); setEditing(false); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '고치지 못했어요. 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }}>
    <fieldset disabled={busy}>
      <label htmlFor={`${id}-title`}>러닝 이름</label>
      <input id={`${id}-title`} value={title} maxLength={120} onChange={event => setTitle(event.target.value)} />
      <label htmlFor={`${id}-note`}>메모 (선택)</label>
      <textarea id={`${id}-note`} value={note} maxLength={2000} rows={3} onChange={event => setNote(event.target.value)} />
      {error && <p className="wr-error" role="alert">{error}</p>}
      <div className="wr-actions">
        <button type="button" className="wr-secondary-button" onClick={() => { setEditing(false); setError(''); }}>취소</button>
        <button type="submit" className="wr-primary-button">{busy ? '저장 중…' : '고친 내용 저장'}</button>
      </div>
    </fieldset>
  </form>;
}

function RecordBody({ item, ...actions }: { item: Item } & Actions) {
  const cells = useMemo(() => item.path.length ? cellsAlong([item.path]) : null, [item.path]);
  const cellCount = cells ? Object.keys(cells).length : 0;
  return <div className="wr-record-body">
    {cells && cellCount > 0 && <>
      <TerritoryMap className="wr-record-map" cells={cells} route={item.path} label={`${item.title} 경로와 지나간 칸 ${cellCount}칸을 표시한 지도`} />
      <p className="wr-muted">이 러닝이 지나간 칸 {cellCount.toLocaleString('ko-KR')}칸</p>
    </>}
    <RunStats record={item} />
    <SpeedChart samples={item.samples} />
    {item.note && <p className="wr-record-note">{item.note}</p>}
    <RecordEdit item={item} {...actions} />
    <p className="wr-muted">종료 {formatRunDate(item.endedAt)}</p>
    {item.unlisted && <p className="wr-muted">계정에 저장했던 기록이지만 지금 계정 목록에 없어 이 기기 기록으로 보여줘요.</p>}
    {item.source === 'legacy' && <p className="wr-muted">GPS 기록인지 확인할 수 없는 이전 기록이라 랭킹과 통계에서 빠져요.</p>}
    {item.source === 'demo' && <p className="wr-muted">데모 기록이라 랭킹과 통계에서 빠져요.</p>}
  </div>;
}

function RecordCard({ item, ...actions }: { item: Item } & Actions) {
  const [open, setOpen] = useState(false);
  return <details className="wr-record-card" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>
      <span className="wr-record-head">
        {(item.source !== 'gps' || item.deviceOnly) && <span className="wr-record-badges">
          {item.source !== 'gps' && <span className="wr-map-badge">{sourceLabels[item.source]}</span>}
          {item.deviceOnly && <span className="wr-map-badge">이 기기에만</span>}
        </span>}
        <strong>{item.title}</strong>
        <span className="wr-muted">{formatRunDate(item.startedAt)} · {pace(item)}/km</span>
      </span>
      <span className="wr-record-distance">{formatKm(item.distanceMeters, 2)}<small>km</small></span>
    </summary>
    {open && <RecordBody item={item} {...actions} />}
  </details>;
}

export default function HistoryScreen({ onStart }: { onStart?: () => void }) {
  const { user, token } = useAuth();
  const [serverRuns, setServerRuns] = useState<RunRecord[] | null>(() => cachedRunningRecords(token));
  const [serverError, setServerError] = useState('');
  const [serverAttempt, setServerAttempt] = useState(0);
  const [records, setRecords] = useState<SavedRun[]>([]);
  const [guestRecords, setGuestRecords] = useState<SavedRun[]>([]);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | Source>('all');
  const [attempt, setAttempt] = useState(0);
  const [moving, setMoving] = useState<{ from: 'guest' | 'device'; done: number; total: number } | null>(null);
  const [moveError, setMoveError] = useState<{ from: 'guest' | 'device'; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    let request = 0;
    function refresh() {
      const current = ++request;
      // 새로 받는 동안에도 지난 목록을 그대로 둡니다. 계정이 바뀌었으면 그 계정의 것만 보여줍니다.
      setServerRuns(cachedRunningRecords(token));
      setServerError('');
      if (!token) return;
      getRunningRecords(token)
        .then(value => { if (active && request === current) setServerRuns(value); })
        .catch(reason => { if (active && request === current) setServerError(reason instanceof Error ? reason.message : '계정 기록을 불러오지 못했어요.'); });
    }
    refresh();
    window.addEventListener('wannarun:records', refresh);
    return () => { active = false; window.removeEventListener('wannarun:records', refresh); };
  }, [token, serverAttempt]);

  useEffect(() => {
    function refresh() {
      try { setRecords(readRecords(recordKey(user?.id))); setError(''); }
      catch { setRecords([]); setError('이 기기에 저장된 기록을 읽지 못했어요. 기록은 지우지 않았어요.'); }
      try { setGuestRecords(user ? readRecords(recordKey()) : []); }
      catch { setGuestRecords([]); }
    }
    refresh();
    window.addEventListener('wannarun:records', refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener('wannarun:records', refresh); window.removeEventListener('storage', refresh); };
  }, [user, attempt]);

  // Match only durable IDs, never approximate dates or distances. Server metadata wins.
  const serverIds = new Set(serverRuns?.map(run => run.id));
  const items = [
    ...(serverRuns ?? []).map(fromServer),
    ...records.filter(record => !serverIds.has(record.serverId ?? record.id)).map(fromDevice),
  ].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const sources = (['gps', 'demo', 'legacy'] as const).filter(source => items.some(item => item.source === source));
  const activeFilter = filter !== 'all' && sources.includes(filter) ? filter : 'all';
  const shown = items.filter(item => activeFilter === 'all' || item.source === activeFilter);
  const gpsMeters = items.reduce((sum, item) => sum + (item.source === 'gps' ? item.distanceMeters : 0), 0);
  const loading = Boolean(token) && serverRuns === null && !serverError;
  // 로그인한 채로 이 기기에만 저장한 기록(오프라인 등). 계정에 올리면 랭킹에 들어갑니다.
  const devicePending = serverRuns ? records.filter(record => !record.serverId && !serverIds.has(record.id)) : [];

  async function rename(item: Item, meta: Meta) {
    if (item.deviceOnly) {
      const record = records.find(value => value.id === item.id);
      if (record) saveRecord(recordKey(user?.id), { ...record, ...meta });
      return;
    }
    if (!token) throw new Error('로그인하면 고칠 수 있어요.');
    await updateRunningRecord(item.id, meta, token);
    window.dispatchEvent(new Event('wannarun:records'));
  }

  async function remove(item: Item) {
    if (item.deviceOnly) { removeRecords(recordKey(user?.id), [item.id]); return; }
    if (!token) throw new Error('로그인하면 삭제할 수 있어요.');
    await deleteRunningRecord(item.id, token);
    // 지운 러닝이 차지했던 칸은 서버가 이전 주인에게 돌려주므로 내 영토를 다시 받아 옵니다.
    syncTerritory(token).catch(() => { /* 다음에 앱을 열 때 다시 불러옵니다. */ });
    // 같은 러닝의 기기 사본이 '이 기기 기록'으로 되살아나지 않게 함께 지웁니다.
    const copies = records.filter(record => (record.serverId ?? record.id) === item.id).map(record => record.id);
    if (copies.length) removeRecords(recordKey(user?.id), copies);
    else window.dispatchEvent(new Event('wannarun:records'));
  }

  async function moveRecords(from: 'guest' | 'device') {
    if (!token || moving) return;
    const pending = from === 'guest' ? guestRecords : devicePending;
    const movedIds: string[] = [];
    setMoveError(null);
    setMoving({ from, done: 0, total: pending.length });
    for (const record of pending) {
      try {
        if (!serverIds.has(record.serverId ?? record.id)) {
          await saveRunningRecord({
            id: record.id, source: record.source, title: record.title, note: record.note, speed_samples: record.speedSamples ?? [],
            started_at: record.startedAt, ended_at: record.endedAt, distance_m: record.distanceMeters,
            duration_s: record.durationSeconds, path: record.path,
          }, token);
        }
        movedIds.push(record.id);
        setMoving({ from, done: movedIds.length, total: pending.length });
      } catch (reason) {
        const why = reason instanceof ApiError && reason.status === 409 ? '다른 계정에 이미 올라간 기록이에요.'
          : reason instanceof Error ? reason.message : '';
        setMoveError({ from, message: `${pending.length - movedIds.length}개를 옮기지 못했어요. ${why}`.trim() });
        break;
      }
    }
    setMoving(null);
    if (movedIds.length) removeRecords(from === 'guest' ? recordKey() : recordKey(user?.id), movedIds);
  }

  return <section className="wr-history wr-page" aria-labelledby="history-title">
    <h1 id="history-title">{gpsMeters > 0
      ? <>지금까지 <span className="wr-week-distance">{formatKm(gpsMeters)}</span>km 달렸어요</>
      : '내 러닝 기록'}</h1>

    {user && guestRecords.length > 0 && <div className="wr-notice wr-migrate" role="status">
      <p>로그인 전에 저장한 기록 {guestRecords.length.toLocaleString('ko-KR')}개</p>
      {moveError?.from === 'guest' && <p className="wr-error" role="alert">{moveError.message}</p>}
      <button type="button" className="wr-primary-button" disabled={Boolean(moving)} onClick={() => void moveRecords('guest')}>
        {moving?.from === 'guest' ? `옮기는 중… ${moving.done}/${moving.total}` : moveError?.from === 'guest' ? '다시 옮기기' : '계정으로 옮기기'}
      </button>
    </div>}

    {user && devicePending.length > 0 && <div className="wr-notice wr-migrate" role="status">
      <p>이 기기에만 저장한 기록 {devicePending.length.toLocaleString('ko-KR')}개 · 계정에 올리면 랭킹에 들어가요</p>
      {moveError?.from === 'device' && <p className="wr-error" role="alert">{moveError.message}</p>}
      <button type="button" className="wr-primary-button" disabled={Boolean(moving)} onClick={() => void moveRecords('device')}>
        {moving?.from === 'device' ? `올리는 중… ${moving.done}/${moving.total}` : moveError?.from === 'device' ? '다시 올리기' : '계정에 올리기'}
      </button>
    </div>}

    {sources.length >= 2 && <div className="wr-filters" role="group" aria-label="기록 종류 필터">
      {(['all', ...sources] as const).map(value =>
        <button type="button" key={value} aria-pressed={activeFilter === value} onClick={() => setFilter(value)}>{value === 'all' ? '전체' : sourceLabels[value]}</button>)}
    </div>}

    {serverError && <RetryError message={serverError} onRetry={() => setServerAttempt(value => value + 1)} />}
    {error && <RetryError message={error} onRetry={() => setAttempt(value => value + 1)} />}
    {loading && <ListSkeleton label="기록을 불러오고 있어요" rows={4} />}
    {!loading && !serverError && !error && items.length === 0 && <div className="wr-empty" role="status">
      <p className="wr-description">아직 기록이 없어요. 첫 러닝을 마치면 경로·페이스·차지한 칸이 여기에 남아요.</p>
      {onStart && <button type="button" className="wr-primary-button" onClick={onStart}>러닝 시작</button>}
    </div>}
    {shown.map(item => <RecordCard key={item.key} item={item} onSave={meta => rename(item, meta)} onDelete={() => remove(item)} />)}
  </section>;
}
