// 지도 위 코스 기호: 출발 삼각형, 도착 이중 원, 출발과 도착이 같은 곳이면 원 안의 삼각형.
// 오리엔티어링 지도에 겹쳐 찍은 코스처럼 주황 선으로 그리며, 누를 수 없는 표시라 지도 클릭을 가로채지 않습니다.
import React, { useMemo } from 'react';
import { Marker } from 'react-leaflet';
import { divIcon, latLng } from 'leaflet';
import type { Position } from '../../services/territory';

const SHAPES = {
  start: '<path d="M14 4.5 24.5 23H3.5Z" />',
  finish: '<circle cx="14" cy="14" r="10" /><circle cx="14" cy="14" r="5.5" />',
  loop: '<circle cx="14" cy="14" r="11.5" /><path d="M14 7.5 20 18H8Z" />',
};

// 이 거리 안에서 끝나면 출발점으로 돌아온 코스로 봅니다(왕복 코스 만들기와 같은 기준).
const LOOP_METERS = 25;

export function CourseMarker({ position, kind, label }: { position: Position; kind: keyof typeof SHAPES; label: string }) {
  const icon = useMemo(() => divIcon({
    className: 'wr-course-pin',
    html: `<svg viewBox="0 0 28 28" aria-hidden="true">${SHAPES[kind]}</svg>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  }), [kind]);
  return <Marker position={position} icon={icon} keyboard={false} interactive={false} title={label} />;
}

/** 경로의 출발·도착 기호. 출발점으로 돌아왔으면 기호 하나로 합칩니다. */
export function RouteEnds({ route }: { route: Position[] }) {
  if (route.length === 0) return null;
  const start = route[0];
  const end = route[route.length - 1];
  if (route.length === 1) return <CourseMarker position={start} kind="start" label="출발" />;
  if (latLng(start).distanceTo(end) <= LOOP_METERS) return <CourseMarker position={start} kind="loop" label="출발·도착" />;
  return <>
    <CourseMarker position={start} kind="start" label="출발" />
    <CourseMarker position={end} kind="finish" label="도착" />
  </>;
}
