import { LOOP_METERS } from "./rules";
import { readJson, writeJson } from "./storage";

export type DemoRoutePosition = [number, number];

export const CUSTOM_DEMO_ROUTE_KEY = "wannarun-custom-demo-route-v1";
export const CUSTOM_DEMO_ROUTE_EVENT = "wannarun:custom-demo-route-updated";

export function readCustomDemoRoute(): DemoRoutePosition[] {
  const route = readJson<unknown>(CUSTOM_DEMO_ROUTE_KEY, []);
  if (!Array.isArray(route)) return [];
  return route.every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite))
    ? route as DemoRoutePosition[]
    : [];
}

function distanceMeters(a: DemoRoutePosition, b: DemoRoutePosition) {
  const latScale = 111_320;
  const lonScale = Math.cos(a[0] * Math.PI / 180) * latScale;
  return Math.hypot((a[0] - b[0]) * latScale, (a[1] - b[1]) * lonScale);
}

export function makeRoundTripRoute(route: DemoRoutePosition[]): DemoRoutePosition[] {
  if (route.length < 2 || distanceMeters(route[0], route[route.length - 1]) <= LOOP_METERS) return route;
  return [...route, ...route.slice(0, -1).reverse()];
}

export function saveCustomDemoRoute(route: DemoRoutePosition[]): boolean {
  const saved = writeJson(CUSTOM_DEMO_ROUTE_KEY, route);
  if (saved) announceCustomDemoRouteChange();
  return saved;
}

export function announceCustomDemoRouteChange() {
  window.dispatchEvent(new Event(CUSTOM_DEMO_ROUTE_EVENT));
}

type LoadedCourse = { name: string; route: DemoRoutePosition[] };
let loadedCourse: LoadedCourse | null = null;

export function loadCourseAsDemo(route: DemoRoutePosition[], name: string) {
  loadedCourse = { name, route };
  saveCustomDemoRoute(route);
}

export function takeLoadedCourse(): LoadedCourse | null {
  const course = loadedCourse;
  loadedCourse = null;
  return course;
}
