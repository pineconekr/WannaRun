import React, { createContext, useContext, useEffect, useState } from 'react';
import { ApiError, NetworkError, UNAUTHORIZED_EVENT, authRequest, type User } from '../services/auth';
import { syncTerritory } from '../services/territorySync';
import { readJson, readText, removeKey, writeJson, writeText } from '../services/storage';
import { send, watchOutbox } from '../services/outbox';

type Auth = {
  user: User | null; token: string | null; loading: boolean; error: string;
  offline: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  retry: () => void;
};
const Context = createContext<Auth | null>(null);
const tokenKey = 'wannarun.auth.token';
const userKey = 'wannarun.auth.user';
function readUser(): User | null {
  const value = readJson<Partial<User> | null>(userKey, null);
  return value && typeof value.id === 'string' && typeof value.username === 'string' ? { id: value.id, username: value.username } : null;
}
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => readText(tokenKey));
  const [user, setUser] = useState<User | null>(() => token ? readUser() : null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);
  function clear() { removeKey(tokenKey); removeKey(userKey); setToken(null); setUser(null); setOffline(false); }
  useEffect(watchOutbox, []);
  useEffect(() => {
    const onUnauthorized = () => { clear(); setError(''); };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);
  useEffect(() => {
    if (!offline) return;
    const onOnline = () => setAttempt(value => value + 1);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [offline]);
  useEffect(() => {
    let active = true;
    if (!token) { setLoading(false); return; }
    setLoading(true); setError('');
    authRequest<User>('/users/me', {}, token)
      .then(value => { if (active) { setUser(value); writeJson(userKey, value); setOffline(false); } })
      .catch(reason => {
        if (!active) return;
        if (reason instanceof ApiError && reason.status === 401) clear();
        else if (reason instanceof NetworkError) setOffline(true);
        else { setOffline(false); setError(reason instanceof Error ? reason.message : '다시 시도해 주세요.'); }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, attempt]);
  useEffect(() => { void syncTerritory(token); }, [token]);
  async function login(username: string, password: string) {
    const result = await authRequest<{ access_token: string }>('/auth/login', {
      method: 'POST', body: JSON.stringify({ username, password }),
    });
    writeText(tokenKey, result.access_token); setToken(result.access_token); setError(''); setOffline(false);
  }
  function logout() {
    if (token) send('logout', token);
    clear(); setError('');
  }
  return <Context.Provider value={{ user, token, loading, error, offline, login, logout,
    retry: () => setAttempt(value => value + 1) }}>{children}</Context.Provider>;
}
export function useAuth() {
  const context = useContext(Context);
  if (!context) throw new Error('AuthProvider가 필요합니다.');
  return context;
}
