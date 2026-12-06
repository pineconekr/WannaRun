// 러닝 화면 지도. 시계가 1초마다 바뀌어도 지도는 위치·경로·칸이 바뀔 때만 다시 그립니다.
import React, { useEffect } from 'react';
import { Circle, CircleMarker, MapContainer, Polygon, Polyline, Popup, useMap, useMapEvents } from 'react-leaflet';
import TerritoryLayer from './TerritoryLayer';
import RivalLoader from './RivalLoader';
import { DEFAULT_CENTER, MAX_ZOOM, MapTiles } from './MapTiles';
import { RouteEnds } from './CourseMarker';
import { HexIcon } from '../ui';
import { densestNeighbourhood, useRivalTerritory, type Position, type Territory } from '../../services/territory';
import { setRaidTargets, useRaidTargets } from '../../services/raids';

/** 되찾을 칸이 있고 아직 위치를 모르면, 그 칸이 가장 많이 모인 동네가 보이게 지도를 맞춥니다. */
function FitTargets({ targets, position }: { targets: Territory; position: Position | null }) {
  const map = useMap();
  useEffect(() => {
    const corners = densestNeighbourhood(targets).flatMap(cell => cell.positions);
    if (!position && corners.length) map.fitBounds(corners, { padding: [32, 32], maxZoom: 16, animate: false });
  }, [map, targets, position]);
  return null;
}

/** 위치가 가운데 영역을 벗어날 때만 따라갑니다. 화면 밖이면 바로 옮기고, GPS는 부드럽게 미끄러집니다. */
function MapViewport({ position, smooth, route, showPlan }: { position: Position | null; smooth: boolean; route: Position[]; showPlan: boolean }) {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    map.invalidateSize();
    return () => observer.disconnect();
  }, [map]);
  useEffect(() => {
    if (showPlan && !position && route.length > 1) map.fitBounds(route, { padding: [24, 24], maxZoom: 16 });
  }, [map, position, route, showPlan]);
  useEffect(() => {
    if (!position) return;
    const bounds = map.getBounds();
    if (bounds.pad(-0.25).contains(position)) return;
    const glide = smooth && bounds.contains(position) && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    map.panTo(position, glide ? { animate: true, duration: .35 } : { animate: false });
  }, [map, position, smooth]);
  return null;
}

function RoutePicker({ enabled, onPick }: { enabled: boolean; onPick: (p: Position) => void }) {
  useMapEvents({ click: event => { if (enabled) onPick([event.latlng.lat, event.latlng.lng]); } });
  return null;
}

type Props = {
  cells: Territory;
  fresh?: string[];
  showTerritory: boolean;
  onToggleTerritory: () => void;
  route: Position[];
  showPlan: boolean;
  showWaypoints: boolean;
  selecting: boolean;
  onPick: (p: Position) => void;
  onUndo: () => void;
  segments: Position[][];
  position: Position | null;
  /** 시작 전 미리보기의 위치 오차(m). 있으면 위치 주변에 원으로 보여줍니다. */
  accuracy: number | null;
  smooth: boolean;
};

function RunMap({
  cells, fresh, showTerritory, onToggleTerritory, route, showPlan, showWaypoints,
  selecting, onPick, onUndo, segments, position, accuracy, smooth,
}: Props) {
  const last = route.length - 1;
  const rivals = useRivalTerritory();
  const targets = useRaidTargets();
  const targetCount = Object.keys(targets).length;
  // className·interactive는 Leaflet 생성 옵션이라 pathOptions가 아닌 prop으로 넘겨야 실제 SVG에 붙습니다.
  return <div className="wr-map-card wr-run-map">
    <div className="wr-tracker-map">
      <MapContainer center={DEFAULT_CENTER} zoom={16} maxZoom={MAX_ZOOM} attributionControl={false} style={{ height: '100%', width: '100%' }}>
        <MapViewport position={position} smooth={smooth} route={route} showPlan={showPlan} />
        <FitTargets targets={targets} position={position} />
        <RoutePicker enabled={selecting} onPick={onPick} />
        <MapTiles />
        <RivalLoader />
        {showTerritory && <TerritoryLayer cells={cells} fresh={fresh} rivals={rivals} />}
        {Object.entries(targets).map(([id, cell]) => <Polygon key={`t:${id}`} positions={cell.positions} className="wr-hex is-target" interactive={false} />)}
        {showPlan && route.length > 1 && <Polyline positions={route} className="wr-route is-plan" interactive={false} />}
        {showWaypoints && route.map((p, i) => i > 0 && i < last && <CircleMarker key={`m:${i}`} center={p} radius={7} className="wr-waypoint"><Popup>경유지 {i}</Popup></CircleMarker>)}
        {showWaypoints && <RouteEnds route={route} />}
        {segments.map((segment, i) => segment.length > 1 && <Polyline key={i} positions={segment} className="wr-route" interactive={false} />)}
        {position && accuracy !== null && <Circle center={position} radius={accuracy} className="wr-accuracy" interactive={false} />}
        {position && <CircleMarker center={position} radius={8} className="wr-me"><Popup>현재 위치</Popup></CircleMarker>}
      </MapContainer>
    </div>
    {selecting && <button type="button" className="wr-map-toggle wr-map-undo" disabled={route.length === 0} onClick={onUndo}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
      경로 {route.length}곳 · 되돌리기
    </button>}
    {targetCount > 0 && !selecting && <button type="button" className="wr-map-toggle wr-map-targets" onClick={() => setRaidTargets([])}>
      되찾을 칸 {targetCount.toLocaleString('ko-KR')} · 표시 끄기
    </button>}
    <button type="button" className="wr-map-toggle" aria-pressed={showTerritory} onClick={onToggleTerritory}>
      <HexIcon />
      영토
    </button>
  </div>;
}

export default React.memo(RunMap);
