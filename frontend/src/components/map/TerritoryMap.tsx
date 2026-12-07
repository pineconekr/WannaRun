import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Polyline, useMap } from 'react-leaflet';
import { latLngBounds, type LeafletEvent, type Path } from 'leaflet';
import TerritoryLayer from './TerritoryLayer';
import { RouteEnds } from './CourseMarker';
import RivalLoader from './RivalLoader';
import { DEFAULT_CENTER, MAX_ZOOM, MapTiles } from './MapTiles';
import { densestNeighbourhood, useRivalTerritory, type Position, type Territory } from '../../services/territory';

function FitToContent({ points }: { points: Position[] }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize();
      if (points.length) map.fitBounds(latLngBounds(points), { padding: [28, 28], maxZoom: 17, animate: false });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, points]);
  return null;
}

type Props = {
  cells: Territory;
  fresh?: string[];
  route?: Position[];
  label: string;
  className?: string;
  onReady?: () => void;
  showRivals?: boolean;
};

const NO_RIVALS: Territory = {};

const READY_FALLBACK_MS = 1200;

const drawHandlers = {
  add: (event: LeafletEvent) => { (event.target as Path).getElement()?.setAttribute('pathLength', '1'); },
};

export default function TerritoryMap({ cells, fresh, route, label, className = '', onReady, showRivals = false }: Props) {
  const rivals = useRivalTerritory();
  const [ready, setReady] = useState(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const markReady = useRef(() => setReady(true)).current;

  useEffect(() => {
    const timer = window.setTimeout(markReady, READY_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [markReady]);

  useEffect(() => { if (ready) onReadyRef.current?.(); }, [ready]);

  const points = useMemo(() => {
    const focus = fresh?.length ? fresh.map(key => cells[key]).filter(Boolean)
      : route && route.length > 1 ? []
      : densestNeighbourhood(cells);
    const corners = focus.flatMap(cell => cell.positions);
    return corners.length ? corners : route ?? [];
  }, [cells, fresh, route]);

  return <div className={`wr-territory-map ${className}`} role="group" aria-label={label} data-ready={ready || undefined}>
    <MapContainer center={DEFAULT_CENTER} zoom={15} maxZoom={MAX_ZOOM} attributionControl={false} zoomControl={false}
      dragging={false} touchZoom={false} scrollWheelZoom={false} doubleClickZoom={false} boxZoom={false} keyboard={false}
      style={{ height: '100%', width: '100%' }}>
      <FitToContent points={points} />
      <MapTiles onLoad={markReady} />
      {route && route.length > 1 && <Polyline positions={route} className="wr-route is-draw" interactive={false} eventHandlers={drawHandlers} />}
      {route && route.length > 1 && <RouteEnds route={route} />}
      {showRivals && <RivalLoader />}
      <TerritoryLayer cells={cells} fresh={fresh} stagger rivals={showRivals ? rivals : NO_RIVALS} />
    </MapContainer>
  </div>;
}
