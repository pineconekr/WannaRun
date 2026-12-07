import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import { useAuth } from '../AuthProvider';
import { loadRivalArea } from '../../services/territorySync';

const SETTLE_MS = 400;
const PAD_RATIO = 0.2;
const RETRY_MS = [3_000, 10_000, 30_000, 60_000];

export default function RivalLoader() {
  const map = useMap();
  const { token } = useAuth();
  useEffect(() => {
    if (!token) return;
    let active = true;
    let timer = 0;
    let failures = 0;
    const load = () => {
      const bounds = map.getBounds().pad(PAD_RATIO);
      loadRivalArea(token, {
        south: bounds.getSouth(), west: bounds.getWest(), north: bounds.getNorth(), east: bounds.getEast(),
      }).then(() => { failures = 0; }, () => {
        if (!active) return;
        timer = window.setTimeout(load, RETRY_MS[Math.min(failures, RETRY_MS.length - 1)]);
        failures += 1;
      });
    };
    const schedule = () => { window.clearTimeout(timer); timer = window.setTimeout(load, SETTLE_MS); };
    map.whenReady(schedule);
    map.on('moveend', schedule);
    window.addEventListener('wannarun:records', schedule);
    window.addEventListener('online', schedule);
    return () => {
      active = false;
      window.clearTimeout(timer);
      map.off('moveend', schedule);
      window.removeEventListener('wannarun:records', schedule);
      window.removeEventListener('online', schedule);
    };
  }, [map, token]);
  return null;
}
