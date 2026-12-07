
export const HAPTIC = {
  gpsLock: 15,
  newCell: 12,
  pause: 30,
  resume: [15, 60, 15],
  kmSplit: [20, 80, 20],
  rankPassed: [30, 60, 30, 60, 60],
} as const;

let last = 0;

export function buzz(pattern: number | readonly number[], minGapMs = 1500) {
  if (typeof navigator === 'undefined' || !('vibrate' in navigator) || document.hidden) return;
  const now = performance.now();
  if (now - last < minGapMs) return;
  last = now;
  navigator.vibrate(typeof pattern === 'number' ? pattern : [...pattern]);
}
