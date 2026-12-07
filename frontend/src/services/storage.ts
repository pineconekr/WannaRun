import { useSyncExternalStore } from 'react';

let broken = false;
const listeners = new Set<() => void>();

function fail() {
  if (broken) return false;
  broken = true;
  listeners.forEach(listener => listener());
  return false;
}

export function readText(key: string): string | null {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

export function readJson<T>(key: string, fallback: T): T {
  const text = readText(key);
  if (text === null) return fallback;
  try { return JSON.parse(text) as T; }
  catch { return fallback; }
}

export function writeText(key: string, value: string): boolean {
  try { localStorage.setItem(key, value); return true; }
  catch { return fail(); }
}

export function writeJson(key: string, value: unknown): boolean {
  return writeText(key, JSON.stringify(value));
}

export function removeKey(key: string): boolean {
  try { localStorage.removeItem(key); return true; }
  catch { return fail(); }
}

export function useStorageBroken(): boolean {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, () => broken);
}
