import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import { useAuth } from '../AuthProvider';
import { loadRivalArea } from '../../services/territorySync';

const SETTLE_MS = 400;
const PAD_RATIO = 0.2;

export default function RivalLoader() {
  const map = useMap();
  const { token } = useAuth();
  useEffect(() => {
    if (!token) return;
    let timer = 0;
    const load = () => {
      const bounds = map.getBounds().pad(PAD_RATIO);
      loadRivalArea(token, {
        south: bounds.getSouth(), west: bounds.getWest(), north: bounds.getNorth(), east: bounds.getEast(),
      }).catch(() => {});
    };
    const schedule = () => { window.clearTimeout(timer); timer = window.setTimeout(load, SETTLE_MS); };
    map.whenReady(schedule);
    map.on('moveend', schedule);
    window.addEventListener('wannarun:records', schedule);
    return () => {
      window.clearTimeout(timer);
      map.off('moveend', schedule);
      window.removeEventListener('wannarun:records', schedule);
    };
  }, [map, token]);
  return null;
}
