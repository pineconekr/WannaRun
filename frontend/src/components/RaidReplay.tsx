// 접속했을 때 내가 없는 동안 빼앗긴 칸을 다시보기로 보여줍니다.
// 내 땅(초록)이 빼앗긴 순서대로 흔들리고 금이 간 뒤 남의 땅(보라)으로 바뀌고, 내 칸 수가 함께 줄어듭니다.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Polygon, useMap } from 'react-leaflet';
import { latLngBounds, type LeafletEvent, type Path } from 'leaflet';
import { MapTiles, DEFAULT_CENTER, MAX_ZOOM } from './map/MapTiles';
import TerritoryLayer from './map/TerritoryLayer';
import { CellCount } from './ui';
import { fetchRaids, markRaidsSeen, setRaidTargets, type RaidReport } from '../services/raids';
import { densestNeighbourhood, fromIds, useTerritory, type Territory } from '../services/territory';

// 다시보기 전체 길이. 칸마다 0.7초짜리 장면이 이 시간 안에 빼앗긴 순서대로 이어집니다.
const REPLAY_MS = 2600;
const CELL_MS = 700;
const NO_RIVALS: Territory = {};

// 한 번 받은 보고서와 '확인했어요'는 이 접속 동안 기억해 홈을 다시 열어도 또 보여주지 않습니다.
let cached: { token: string; report: RaidReport } | null = null;
let dismissedFor: string | null = null;

/** 빼앗긴 칸이 여러 동네에 흩어져 있으면 가장 많이 빼앗긴 동네에 맞춥니다(부산 전체로 줄면 칸이 안 보여요). */
function FitRaids({ cells }: { cells: Territory }) {
  const map = useMap();
  useEffect(() => {
    const corners = densestNeighbourhood(cells).flatMap(cell => cell.positions);
    if (corners.length) map.fitBounds(latLngBounds(corners), { padding: [28, 28], maxZoom: 16, animate: false });
  }, [map, cells]);
  return null;
}

/** 다시보기 진행도(0→1). 내 칸 수는 이 진행도로 계산해, 영토를 늦게 받아도 끝값이 지금 칸 수와 맞습니다. */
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
  const [report, setReport] = useState<RaidReport | null>(cached?.token === token ? cached.report : null);
  const [dismissed, setDismissed] = useState(dismissedFor === token);
  const [run, setRun] = useState(0);
  const mine = useTerritory();
  const ordered = useRef<string[]>([]);

  useEffect(() => {
    if (report || dismissed) return;
    let active = true;
    fetchRaids(token).then(next => {
      cached = { token, report: next };
      if (active) setReport(next);
    }).catch(() => { /* 다시보기는 덤이라 실패하면 조용히 넘어갑니다. */ });
    return () => { active = false; };
  }, [token, report, dismissed]);

  const raided = useMemo(() => {
    ordered.current = report?.cells.map(cell => cell.cell_id) ?? [];
    return fromIds(ordered.current);
  }, [report]);
  const after = Object.keys(mine).length;
  // 보고서가 도착해 지도가 그려질 때부터 진행도를 셉니다.
  const progress = useReplayProgress(report ? run : -1);
  const shown = after + Math.round((report?.total ?? 0) * (1 - progress));

  if (!report || report.total === 0 || dismissed) return null;

  function close(reclaim: boolean) {
    dismissedFor = token;
    setDismissed(true);
    markRaidsSeen(token).catch(() => { /* 다음 접속 때 같은 칸을 다시 보여줄 뿐입니다. */ });
    if (reclaim) { setRaidTargets(ordered.current); onReclaim(); }
  }

  const first = report.cells[0]?.captured_at;
  const last = report.cells[report.cells.length - 1]?.captured_at;
  const span = first && last ? (dateLabel(first) === dateLabel(last) ? dateLabel(last) : `${dateLabel(first)}부터 ${dateLabel(last)}까지`) : '';
  const count = report.cells.length;
  // 빼앗긴 순서대로 장면이 이어지도록, 칸마다 시작 시각을 늦춥니다.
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
