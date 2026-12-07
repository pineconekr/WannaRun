import React, { useEffect } from 'react';
import { AttributionControl, TileLayer, useMap } from 'react-leaflet';
import type { Position } from '../../services/territory';

export const DEFAULT_CENTER: Position = [35.1688, 129.1258];
export const MAX_ZOOM = 19;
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

export function MapTiles({ onSettled }: { onSettled?: () => void }) {
  return <>
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · 타일 <a href="https://www.hotosm.org/">HOT</a> · <a href="https://openstreetmap.fr/">OSM France</a>'
      url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
      subdomains="abc"
      maxZoom={MAX_ZOOM}
      eventHandlers={onSettled ? { load: onSettled, tileerror: onSettled } : undefined} />
    <AttributionControl position="bottomright" prefix={false} />
    <ZoomClass />
  </>;
}
