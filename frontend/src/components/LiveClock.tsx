import React, { useEffect, useState } from 'react';
import { clock } from '../services/runRecords';
import type { RunningSession } from '../services/tracking';

export function LiveClock({ run, now }: { run: RunningSession; now: () => number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (run.phase !== 'running') return;
    const redraw = () => tick(value => value + 1);
    const timer = window.setInterval(redraw, 1000);
    document.addEventListener('visibilitychange', redraw);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', redraw); };
  }, [run, run.phase]);
  return <>{run.waiting ? '—:—' : clock(run.elapsed(now()))}</>;
}
