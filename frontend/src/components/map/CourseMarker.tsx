import React, { useMemo } from 'react';
import { Marker } from 'react-leaflet';
import { divIcon, latLng } from 'leaflet';
import type { Position } from '../../services/territory';
import { LOOP_METERS } from '../../services/rules';

const SHAPES = {
  start: '<path d="M14 4.5 24.5 23H3.5Z" />',
  finish: '<circle cx="14" cy="14" r="10" /><circle cx="14" cy="14" r="5.5" />',
  loop: '<circle cx="14" cy="14" r="11.5" /><path d="M14 7.5 20 18H8Z" />',
};

export function CourseMarker({ position, kind, label }: { position: Position; kind: keyof typeof SHAPES; label: string }) {
  const icon = useMemo(() => divIcon({
    className: 'wr-course-pin',
    html: `<svg viewBox="0 0 28 28" aria-hidden="true">${SHAPES[kind]}</svg>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  }), [kind]);
  return <Marker position={position} icon={icon} keyboard={false} interactive={false} title={label} />;
}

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
