import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Polygon, useMap } from 'react-leaflet';
import { latLngBounds, type LeafletEvent, type Path } from 'leaflet';
import { MapTiles, DEFAULT_CENTER, MAX_ZOOM } from './map/MapTiles';
import TerritoryLayer from './map/TerritoryLayer';
import { CellCount } from './ui';
import { fetchRaids, setRaidTargets, type RaidReport } from '../services/raids';
import { isQueued, send } from '../services/outbox';
import { LOADING, loadOptional, optionalValue, type OptionalData } from '../services/bestEffort';
import { densestNeighbourhood, fromIds, useTerritory, type Territory } from '../services/territory';

const REPLAY_MS = 2600;
const CELL_MS = 700;
const NO_RIVALS: Territory = {};

let cached: { token: string; report: RaidReport } | null = null;
let dismissedFor: string | null = null;

function FitRaids({ cells }: { cells: Territory }) {
  const map = useMap();
  useEffect(() => {
    const corners = densestNeighbourhood(cells).flatMap(cell => cell.positions);
    if (corners.length) map.fitBounds(latLngBounds(corners), { padding: [28, 28], maxZoom: 16, animate: false });
  }, [map, cells]);
  return null;
}

function useReplayProgress(run: number) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setProgress(1); return; }
    setProgress(0);
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - began) / (REPLAY_MS + CELL_MS));
      setProgress(t);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [run]);
  return progress;
}

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });

export default function RaidReplay({ token, onReclaim }: { token: string; onReclaim: () => void }) {
  const [raids, setRaids] = useState<OptionalData<RaidReport>>(cached?.token === token ? { state: 'ready', value: cached.report } : LOADING);
  const [dismissed, setDismissed] = useState(dismissedFor === token || isQueued('raidsSeen', token));
  const [run, setRun] = useState(0);
  const mine = useTerritory();
  const ordered = useRef<string[]>([]);
  const report = optionalValue(raids);

  useEffect(() => {
    if (raids.state !== 'loading' || dismissed) return;
    let active = true;
    loadOptional(fetchRaids(token), next => {
      if (next.state === 'ready') cached = { token, report: next.value };
      if (active) setRaids(next);
    });
    return () => { active = false; };
  }, [token, raids.state, dismissed]);

  const raided = useMemo(() => {
    ordered.current = report?.cells.map(cell => cell.cell_id) ?? [];
    return fromIds(ordered.current);
  }, [report]);
  const after = Object.keys(mine).length;
  const progress = useReplayProgress(report ? run : -1);
  const shown = after + Math.round((report?.total ?? 0) * (1 - progress));

  if (!report || report.total === 0 || dismissed) return null;

  function close(reclaim: boolean) {
    dismissedFor = token;
    setDismissed(true);
    send('raidsSeen', token);
    if (reclaim) { setRaidTargets(ordered.current); onReclaim(); }
  }

  const first = report.cells[0]?.captured_at;
  const last = report.cells[report.cells.length - 1]?.captured_at;
  const span = first && last ? (dateLabel(first) === dateLabel(last) ? dateLabel(last) : `${dateLabel(first)}부터 ${dateLabel(last)}까지`) : '';
  const count = report.cells.length;
  const delayFor = (id: string) => `${Math.round(ordered.current.indexOf(id) / Math.max(1, count) * REPLAY_MS)}ms`;
  const handlers = (id: string) => ({ add: (event: LeafletEvent) => {
    const element = (event.target as Path).getElement() as SVGElement | undefined;
    element?.style.setProperty('animation-delay', delayFor(id));
  } });

  return <section className="wr-tile wr-raid" aria-labelledby="raid-title">
    <h2 id="raid-title">내가 없는 동안 <span className="wr-raid-count">{report.total.toLocaleString('ko-KR')}칸</span>을 빼앗겼어요</h2>
    <p className="wr-description">{span && `${span} `}다른 러너가 내 땅을 지나갔어요.</p>
    <div key={run} className="wr-territory-map wr-raid-map" role="img"
      aria-label={`빼앗긴 칸 ${report.total.toLocaleString('ko-KR')}칸이 내 땅에서 남의 땅으로 바뀌는 다시보기`}>
      <MapContainer center={DEFAULT_CENTER} zoom={15} maxZoom={MAX_ZOOM} attributionControl={false} zoomControl={false}
        dragging={false} touchZoom={false} scrollWheelZoom={false} doubleClickZoom={false} boxZoom={false} keyboard={false}
        style={{ height: '100%', width: '100%' }}>
        <FitRaids cells={raided} />
        <MapTiles />
        <TerritoryLayer cells={mine} rivals={NO_RIVALS} />
        {Object.entries(raided).map(([id, cell]) => <Polygon key={id} positions={cell.positions} className="wr-raid-hex"
          interactive={false} eventHandlers={handlers(id)} />)}
      </MapContainer>
      <span className="wr-raid-timeline" aria-hidden="true"><span /></span>
    </div>
    <p className="wr-raid-tally" aria-hidden="true">내 영토 <CellCount value={shown} /></p>
    {report.total > count && <p className="wr-muted">가장 최근 {count.toLocaleString('ko-KR')}칸만 다시 보여줘요.</p>}
    <div className="wr-actions">
      <button type="button" className="wr-primary-button" onClick={() => close(true)}>되찾으러 가기</button>
      <button type="button" className="wr-secondary-button" onClick={() => setRun(value => value + 1)}>다시 보기</button>
    </div>
    <button type="button" className="wr-link-button" onClick={() => close(false)}>확인했어요</button>
  </section>;
}
