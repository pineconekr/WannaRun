import React, { useId, useMemo } from 'react';

type SpeedSample = { elapsed_s: number; mps: number };
type Props = {
  samples: SpeedSample[];
  averageMps?: number;
  label?: string;
};

export function thinSamples(samples: SpeedSample[], limit: number) {
  if (samples.length <= limit) return samples;
  const result = [samples[0]];
  const bucketSize = Math.ceil((samples.length - 2) / Math.max(1, Math.floor((limit - 2) / 2)));
  for (let start = 1; start < samples.length - 1; start += bucketSize) {
    const end = Math.min(start + bucketSize, samples.length - 1);
    let low = start;
    let high = start;
    for (let index = start + 1; index < end; index++) {
      if (samples[index].mps < samples[low].mps) low = index;
      if (samples[index].mps > samples[high].mps) high = index;
    }
    result.push(samples[Math.min(low, high)]);
    if (low !== high) result.push(samples[Math.max(low, high)]);
  }
  result.push(samples[samples.length - 1]);
  return result;
}

function elapsedLabel(seconds: number) {
  const rounded = Math.floor(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

export function SpeedChart({ samples, averageMps, label = '속도 변화' }: Props) {
  const id = useId();
  const unit = 'km/h';
  const data = useMemo(() => {
    const valid = samples.filter(sample => Number.isFinite(sample.elapsed_s) && sample.elapsed_s >= 0 && Number.isFinite(sample.mps) && sample.mps >= 0)
      .sort((a, b) => a.elapsed_s - b.elapsed_s);
    let maximum = 0;
    let sum = 0;
    for (const sample of valid) { maximum = Math.max(maximum, sample.mps); sum += sample.mps; }
    return { count: valid.length, maximum, mean: valid.length ? sum / valid.length : 0,
      lastTime: valid.length ? valid[valid.length - 1].elapsed_s : 0, points: thinSamples(valid, 600) };
  }, [samples, samples.length]);
  const multiplier = 3.6;
  const maxTime = Math.max(1, data.lastTime);
  const maxSpeed = Math.max(1, data.maximum * multiplier * 1.1);
  const x = (time: number) => time / maxTime * 100;
  const y = (mps: number) => 100 - mps * multiplier / maxSpeed * 100;
  const points = data.points.map(sample => `${x(sample.elapsed_s)},${y(sample.mps)}`).join(' ');
  const peakKmh = data.maximum * 3.6;
  const showPeak = peakKmh - (averageMps ?? data.mean) * 3.6 >= 0.5;
  const first = data.points[0];

  return <figure className="wr-speed-chart" aria-labelledby={`${id}-heading`}>
    <figcaption id={`${id}-heading`}>{label} ({unit})</figcaption>
    {data.count === 0 ? <p className="wr-muted">속도를 기록하지 않은 러닝이라 그래프가 없어요.</p> : <>
      <div className="wr-chart">
        <ol className="wr-chart-y" aria-hidden="true">
          {[1, 0.5, 0].map(ratio => <li key={ratio}>{(maxSpeed * ratio).toFixed(1)}</li>)}
        </ol>
        <div className="wr-chart-plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-labelledby={`${id}-title ${id}-description`}>
            <title id={`${id}-title`}>{label} ({unit})</title>
            <desc id={`${id}-description`}>가로축은 경과 시간(분:초), 세로축은 속도({unit})입니다. 실제 측정값 {data.count}개, 최고 속도 {(data.maximum * multiplier).toFixed(1)} {unit}.{data.count === 1 ? ' 한 번의 측정값을 점으로 표시합니다.' : ''}{data.count > 600 ? ' 구간별 실제 최솟값과 최댓값을 표시합니다.' : ''}</desc>
            {[0, 50].map(level => <line key={level} className="wr-chart-grid" x1="0" x2="100" y1={level} y2={level} />)}
            {data.count > 1 && <>
              <polygon className="wr-chart-area" points={`${x(first.elapsed_s)},100 ${points} ${x(data.points[data.points.length - 1].elapsed_s)},100`} />
              <polyline className="wr-chart-line" points={points} />
            </>}
            <path className="wr-chart-axis" d="M0 0V100H100" />
          </svg>
          {data.count === 1 && <span className="wr-chart-point" style={{ left: `${x(first.elapsed_s)}%`, top: `${y(first.mps)}%` }} />}
        </div>
        <ol className="wr-chart-x" aria-hidden="true">
          {[0, 0.5, 1].map(ratio => <li key={ratio}>{elapsedLabel(maxTime * ratio)}</li>)}
        </ol>
        <p className="wr-chart-x-title" aria-hidden="true">경과 시간 (분:초)</p>
      </div>
      {showPeak && <p className="wr-muted">최고 {(data.maximum * multiplier).toFixed(1)} {unit}</p>}
    </>}
  </figure>;
}
