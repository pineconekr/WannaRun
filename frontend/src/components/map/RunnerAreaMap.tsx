import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, useMap } from 'react-leaflet';
import { DomUtil, Layer, latLngBounds, type Map as LeafletMap } from 'leaflet';
import { useAuth } from '../AuthProvider';
import { authRequest } from '../../services/auth';
import { DEFAULT_CENTER, MAX_ZOOM, MapTiles } from './MapTiles';

type Area = { lat: number; lng: number; runs: number; region: string };

const GLOW_RADIUS_M = 1600;
const EARTH_PX_PER_M_AT_ZOOM0 = 1 / 156543.03392;
const TOP_REGIONS = 3;

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.trim().replace('#', '');
  const full = value.length === 3 ? value.split('').map(part => part + part).join('') : value;
  return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16)) as [number, number, number];
}

class AreaGlow extends Layer {
  private canvas = document.createElement('canvas');
  private host: LeafletMap | null = null;

  constructor(private areas: Area[], private colorVar: string) { super(); }

  onAdd(map: LeafletMap) {
    this.host = map;
    this.canvas.className = 'wr-area-glow leaflet-zoom-hide';
    map.getPanes().overlayPane.appendChild(this.canvas);
    map.on('moveend zoomend resize', this.draw, this);
    this.draw();
    return this;
  }

  onRemove(map: LeafletMap) {
    map.off('moveend zoomend resize', this.draw, this);
    this.canvas.remove();
    this.host = null;
    return this;
  }

  private draw() {
    const map = this.host;
    if (!map) return;
    const size = map.getSize();
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = size.x * ratio;
    this.canvas.height = size.y * ratio;
    this.canvas.style.width = `${size.x}px`;
    this.canvas.style.height = `${size.y}px`;
    DomUtil.setPosition(this.canvas, map.containerPointToLayerPoint([0, 0]));
    const context = this.canvas.getContext('2d');
    if (!context) return;
    context.scale(ratio, ratio);
    const [r, g, b] = hexToRgb(getComputedStyle(map.getContainer()).getPropertyValue(this.colorVar));
    const busiest = Math.max(...this.areas.map(area => area.runs));
    const zoomScale = 2 ** map.getZoom();
    for (const area of this.areas) {
      const point = map.latLngToContainerPoint([area.lat, area.lng]);
      const radius = GLOW_RADIUS_M * EARTH_PX_PER_M_AT_ZOOM0 * zoomScale / Math.cos(area.lat * Math.PI / 180);
      const strength = 0.2 + 0.45 * Math.sqrt(area.runs / busiest);
      const gradient = context.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius);
      gradient.addColorStop(0, `rgb(${r} ${g} ${b} / ${strength})`);
      gradient.addColorStop(0.55, `rgb(${r} ${g} ${b} / ${strength * 0.55})`);
      gradient.addColorStop(1, `rgb(${r} ${g} ${b} / 0)`);
      context.fillStyle = gradient;
      context.fillRect(point.x - radius, point.y - radius, radius * 2, radius * 2);
    }
  }
}

function Glow({ areas, mine }: { areas: Area[]; mine: boolean }) {
  const map = useMap();
  useEffect(() => {
    const layer = new AreaGlow(areas, mine ? '--wr-claim' : '--wr-rival').addTo(map);
    const fit = () => {
      map.invalidateSize();
      map.fitBounds(latLngBounds(areas.map(area => [area.lat, area.lng])).pad(0.15), { maxZoom: 13, animate: false });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(map.getContainer());
    return () => { observer.disconnect(); layer.remove(); };
  }, [map, areas, mine]);
  return null;
}

function topRegions(areas: Area[]) {
  const byRegion = new Map<string, number>();
  for (const area of areas) byRegion.set(area.region, Math.max(byRegion.get(area.region) ?? 0, area.runs));
  return [...byRegion].sort((a, b) => b[1] - a[1]).slice(0, TOP_REGIONS);
}

export default function RunnerAreaMap({ userId, username }: { userId: string; username: string }) {
  const { token, user } = useAuth();
  const [areas, setAreas] = useState<Area[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const mine = user?.id === userId;
  const regions = useMemo(() => areas ? topRegions(areas) : [], [areas]);

  useEffect(() => {
    let active = true;
    setAreas(null);
    setError('');
    authRequest<{ areas: Area[] }>(`/users/${encodeURIComponent(userId)}/areas`, {}, token ?? undefined)
      .then(value => { if (active) setAreas(value.areas); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : '활동 지역을 불러오지 못했어요.'); });
    return () => { active = false; };
  }, [userId, token, attempt]);

  if (error) return <div className="wr-error" role="alert">{error}<button type="button" className="wr-secondary-button" onClick={() => setAttempt(value => value + 1)}>다시 불러오기</button></div>;
  if (areas === null) return <p className="wr-notice" role="status">{username}님의 활동 지역을 불러오고 있어요…</p>;
  if (areas.length === 0) return <p className="wr-description">{username}님은 아직 달린 지역이 없어요.</p>;
  const who = mine ? '내가' : `${username}님이`;
  return <>
    <div className={`wr-territory-map wr-area-map ${mine ? 'is-mine' : ''}`} role="img"
      aria-label={`${who} 달린 지역 지도. 자주 달린 곳: ${regions.map(([name]) => name).join(', ')}.`}>
      <MapContainer center={DEFAULT_CENTER} zoom={12} maxZoom={MAX_ZOOM} attributionControl={false} zoomControl={false}
        keyboard={false} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <MapTiles />
        <Glow areas={areas} mine={mine} />
      </MapContainer>
    </div>
    <div className="wr-area-legend" aria-hidden="true">
      <span>가끔</span><span className={`wr-area-ramp ${mine ? 'is-mine' : ''}`} /><span>자주</span>
    </div>
    <h3 className="wr-area-title">{who} 자주 달린 곳</h3>
    <ol className="wr-area-regions">
      {regions.map(([name, runs]) => <li key={name}><strong>{name}</strong><span>같은 곳을 최대 {runs.toLocaleString('ko-KR')}번</span></li>)}
    </ol>
  </>;
}
