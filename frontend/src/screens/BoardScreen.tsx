// 전국 점령 상황판. 칸 주인은 밝히지 않고 시·구(부산) 또는 시·도 단위로 묶어
// 지역별 점령 칸 수와 가장 많이 차지한 러너(로그인했을 때만)를 보여줍니다.
import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, Polygon, useMap } from 'react-leaflet';
import { latLngBounds, type LeafletEvent, type Path } from 'leaflet';
import { cellToBoundary } from 'h3-js';
import { useAuth } from '../components/AuthProvider';
import { authRequest } from '../services/auth';
import { MapTiles, MAX_ZOOM } from '../components/map/MapTiles';
import { CellCount, ListSkeleton, RetryError } from '../components/ui';
import type { Position } from '../services/territory';

type Region = { id: string; name: string; cells: number; runners: number; mine: number;
  leader: { username: string; cells: number; share: number } | null };
type Board = { updated_at: string; total_cells: number; runners: number; regions: Region[]; hexes: { h3: string; cells: number; mine: number }[] };

const KOREA: Position = [36.4, 127.9];

function FitHexes({ corners }: { corners: Position[] }) {
  const map = useMap();
  useEffect(() => {
    if (corners.length) map.fitBounds(latLngBounds(corners), { padding: [24, 24], maxZoom: 12, animate: false });
  }, [map, corners]);
  return null;
}

/** 지역 하나: 점령 칸 수, 1위 러너와 그 몫(막대), 내 칸. */
function RegionRow({ region, rank, me }: { region: Region; rank: number; me?: string }) {
  const leaderIsMe = Boolean(me && region.leader?.username === me);
  return <li className="wr-board-region">
    <span className="wr-board-rank" aria-label={`${rank}위`}>{rank}</span>
    <div className="wr-board-region-body">
      <p className="wr-board-region-head">
        <strong>{region.name}</strong>
        <span>{region.cells.toLocaleString('ko-KR')}칸 · 러너 {region.runners.toLocaleString('ko-KR')}명</span>
      </p>
      {region.leader && <>
        <div className={`wr-board-share ${leaderIsMe ? 'is-mine' : ''}`} aria-hidden="true">
          <span style={{ transform: `scaleX(${Math.max(0.02, region.leader.share)})` }} />
        </div>
        <p className="wr-muted">
          1위 {leaderIsMe ? '나' : region.leader.username} · {Math.round(region.leader.share * 100)}% 점령
        </p>
      </>}
    </div>
    {region.mine > 0 && <span className="wr-board-mine"><span className="wr-sr">내 칸 </span><CellCount value={region.mine} /></span>}
  </li>;
}

export default function BoardScreen({ onLogin, onRun }: { onLogin: () => void; onRun: () => void }) {
  const { token, user } = useAuth();
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    authRequest<Board>('/territory/board', {}, token ?? undefined)
      .then(next => { if (active) setBoard(next); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : '상황판을 불러오지 못했어요.'); });
    return () => { active = false; };
  }, [token, attempt]);

  const hexes = useMemo(() => (board?.hexes ?? []).map(hex => ({ ...hex, positions: cellToBoundary(hex.h3) as Position[] })), [board]);
  const corners = useMemo(() => hexes.flatMap(hex => hex.positions), [hexes]);
  const busiest = Math.max(1, ...hexes.map(hex => hex.cells));
  const myRegions = board?.regions.filter(region => region.mine > 0).length ?? 0;
  // 서버는 모든 지역을 주지만, 목록에는 점령된 지역만 둡니다.
  const occupied = board?.regions.filter(region => region.cells > 0) ?? [];
  const empty = (board?.regions.length ?? 0) - occupied.length;

  // 점령이 많은 구역일수록 진하게. CSS의 기본 채움보다 앞서도록 그려질 때 인라인으로 정합니다.
  const shade = (cells: number) => ({ add: (event: LeafletEvent) => {
    const element = (event.target as Path).getElement() as SVGElement | undefined;
    element?.style.setProperty('fill-opacity', String(0.12 + 0.5 * Math.sqrt(cells / busiest)));
  } });

  return <section className="wr-page wr-board-page" aria-labelledby="board-title">
    <h1 id="board-title">전국 점령 상황판</h1>
    <p className="wr-description">칸 주인은 밝히지 않고, 지역마다 가장 많이 차지한 러너만 보여줘요.</p>
    {error ? <RetryError message={error} onRetry={() => setAttempt(value => value + 1)} />
      : !board ? <ListSkeleton label="상황판을 불러오고 있어요" rows={4} />
      : <>
        <dl className="wr-board-stats">
          <div><dt>점령된 칸</dt><dd>{board.total_cells.toLocaleString('ko-KR')}</dd></div>
          <div><dt>달린 러너</dt><dd>{board.runners.toLocaleString('ko-KR')}<small>명</small></dd></div>
          <div><dt>내 지역</dt><dd>{user ? myRegions.toLocaleString('ko-KR') : '–'}<small>곳</small></dd></div>
        </dl>
        <div className="wr-map-card wr-board-map" role="img"
          aria-label={`지역별 점령 지도. 점령이 많은 곳일수록 진하고, 내 칸이 있는 구역은 초록이에요.`}>
          <MapContainer center={KOREA} zoom={6} minZoom={5} maxZoom={MAX_ZOOM} attributionControl={false} style={{ height: '100%', width: '100%' }}>
            <FitHexes corners={corners} />
            <MapTiles />
            {hexes.map(hex => <Polygon key={hex.h3} positions={hex.positions} interactive={false}
              className={hex.mine > 0 ? 'wr-hex wr-board-hex' : 'wr-hex is-rival wr-board-hex'} eventHandlers={shade(hex.cells)} />)}
          </MapContainer>
        </div>
        {occupied.length === 0 ? <div className="wr-gate">
          <h2>아직 점령된 땅이 없어요</h2>
          <p className="wr-description">처음 달리는 러너가 그 지역의 1위가 돼요.</p>
          <button type="button" className="wr-primary-button" onClick={onRun}>러닝 시작</button>
        </div> : <>
          <h2 className="wr-section-title">지역별 점령</h2>
          {!user && <p className="wr-muted">로그인하면 지역마다 1위 러너와 내 칸이 보여요. <button type="button" className="wr-link-button" onClick={onLogin}>로그인하기</button></p>}
          <ol className="wr-board-regions">
            {occupied.map((region, index) => <RegionRow key={region.id} region={region} rank={index + 1} me={user?.username} />)}
          </ol>
          <p className="wr-muted wr-board-note">{empty > 0 && `아직 아무도 차지하지 않은 지역이 ${empty.toLocaleString('ko-KR')}곳 있어요. `}지역은 칸 위치에서 가장 가까운 시·구 중심으로 묶은 대략적인 구분이에요.</p>
        </>}
      </>}
  </section>;
}
