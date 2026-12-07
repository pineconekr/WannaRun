import { ApiError, authRequest } from './auth';
import { readJson, removeKey, writeJson } from './storage';

export type OutboxKind = 'logout' | 'raidsSeen';
type Letter = { kind: OutboxKind; token: string };

const KEY = 'wannarun.outbox.v1';
const PATHS: Record<OutboxKind, string> = {
  logout: '/auth/logout',
  raidsSeen: '/users/me/territory/raids/seen',
};

function isLetter(value: unknown): value is Letter {
  const letter = value as Partial<Letter> | null;
  return typeof letter?.token === 'string' && typeof letter.kind === 'string' && letter.kind in PATHS;
}

const stored = readJson<unknown>(KEY, []);
let letters: Letter[] = Array.isArray(stored) ? stored.filter(isLetter) : [];
let delivering: Promise<void> | null = null;

function keep(next: Letter[]) {
  letters = next;
  if (next.length) writeJson(KEY, next);
  else removeKey(KEY);
}

async function deliver(letter: Letter): Promise<boolean> {
  try {
    await authRequest(PATHS[letter.kind], { method: 'POST', headers: { Authorization: `Bearer ${letter.token}` } });
    return true;
  } catch (reason) {
    const serverAnswered = reason instanceof ApiError && reason.status < 500;
    return serverAnswered;
  }
}

function deliverAll(): Promise<void> {
  delivering ??= (async () => {
    const tried = new Set<Letter>();
    for (let letter: Letter | undefined = letters[0]; letter; letter = letters.find(item => !tried.has(item))) {
      tried.add(letter);
      if (await deliver(letter)) keep(letters.filter(item => item !== letter));
    }
  })().finally(() => { delivering = null; });
  return delivering;
}

export function send(kind: OutboxKind, token: string): void {
  if (!isQueued(kind, token)) keep([...letters, { kind, token }]);
  void deliverAll();
}

export function isQueued(kind: OutboxKind, token: string): boolean {
  return letters.some(letter => letter.kind === kind && letter.token === token);
}

export function watchOutbox(): () => void {
  const retry = () => { void deliverAll(); };
  retry();
  window.addEventListener('online', retry);
  return () => window.removeEventListener('online', retry);
}
