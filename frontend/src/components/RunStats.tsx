import React from 'react';
import type { RunResult } from '../screens/MapScreen';
import { clock, pace } from '../services/runRecords';
import { formatKm } from '../services/format';

type Props = {
  record: Pick<RunResult, 'distanceMeters' | 'durationSeconds'>;
  weightKg?: number;
  digits?: 1 | 2;
};

export function RunStats({ record, weightKg, digits = 2 }: Props) {
  const averageSpeed = record.durationSeconds > 0 && record.distanceMeters > 0
    ? record.distanceMeters / record.durationSeconds : 0;
  const calories = weightKg && weightKg > 0 ? Math.round(weightKg * (record.distanceMeters / 1000)) : null;
  return <dl className="wr-stats">
    <div className="wr-stat-distance"><dt>이동 거리</dt><dd>{formatKm(record.distanceMeters, digits)}<small>km</small></dd></div>
    <div className="wr-stat-calories"><dt>칼로리</dt><dd>{calories === null ? '-' : calories.toLocaleString('ko-KR')}<small>kcal</small></dd></div>
    <div className="wr-stat-time"><dt>활동 시간</dt><dd>{clock(record.durationSeconds)}</dd></div>
    <div className="wr-stat-pace"><dt>평균 페이스</dt><dd>{pace(record)}<small>/km</small></dd></div>
    <div className="wr-stat-speed"><dt>평균 속도</dt><dd>{(averageSpeed * 3.6).toFixed(1)}<small>km/h</small></dd></div>
  </dl>;
}
