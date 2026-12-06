// 모든 지도가 쓰는 바탕 타일. 키 없이 쓸 수 있는 OSM 인도주의(HOT) 스타일을 쓰고, 채도를 낮춰(base.css) 초록 영토와 주황 경로가 앞에 보이게 합니다.
// (CARTO Voyager는 2026년 기준 API 키가 필요해 쓰지 않습니다.)
import React, { useEffect } from 'react';
import { AttributionControl, TileLayer, useMap } from 'react-leaflet';
import type { Position } from '../../services/territory';

export const DEFAULT_CENTER: Position = [35.1688, 129.1258];
export const MAX_ZOOM = 19;
// 이보다 멀리 보면 칸(변 약 76m)이 몇 픽셀뿐이라 테두리가 그물처럼 보입니다. 지도에 is-far를 붙여 테두리와 경유지 점을 걷어 냅니다.
const FAR_ZOOM = 15;

function ZoomClass() {
  const map = useMap();
  useEffect(() => {
    const update = () => map.getContainer().classList.toggle('is-far', map.getZoom() < FAR_ZOOM);
    update();
    map.on('zoomend', update);
    return () => { map.off('zoomend', update); };
  }, [map]);
  return null;
}

/** onLoad: 보이는 타일이 다 그려지면 한 번 불립니다(예: 영토 등장 모션을 타일 뒤에 시작). */
export function MapTiles({ onLoad }: { onLoad?: () => void }) {
  return <>
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · 타일 <a href="https://www.hotosm.org/">HOT</a> · <a href="https://openstreetmap.fr/">OSM France</a>'
      url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
      subdomains="abc"
      maxZoom={MAX_ZOOM}
      eventHandlers={onLoad ? { load: onLoad } : undefined} />
    <AttributionControl position="bottomright" prefix={false} />
    <ZoomClass />
  </>;
}
