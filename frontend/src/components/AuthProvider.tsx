import React, { createContext, useContext, useEffect, useState } from 'react';
import { ApiError, NetworkError, UNAUTHORIZED_EVENT, authRequest, type User } from '../services/auth';
import { syncTerritory } from '../services/territorySync';

type Auth = {
  user: User | null; token: string | null; loading: boolean; error: string;
  /** 토큰은 있지만 네트워크 문제로 계정을 확인하지 못한 상태 */
  offline: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  retry: () => void;
};
const Context = createContext<Auth | null>(null);
const key = 'wannarun.auth.token';
function readToken() {
  try {
    const stored = localStorage.getItem(key);
    if (stored) return stored;
    // 예전 버전은 sessionStorage에 저장했으므로 한 번 옮겨 줍니다.
    const legacy = sessionStorage.getItem(key);
    if (legacy) { localStorage.setItem(key, legacy); sessionStorage.removeItem(key); }
    return legacy;
  } catch { return null; }
}
function storeToken(token: string | null) {
  try { if (token) localStorage.setItem(key, token); else localStorage.removeItem(key); } catch { /* Memory session still works. */ }
}
// 마지막으로 확인한 계정. 앱을 열 때 서버 확인을 기다리지 않고 바로 화면을 띄우는 데 씁니다.
const userKey = 'wannarun.auth.user';
function readUser(): User | null {
  try {
    const value = JSON.parse(localStorage.getItem(userKey) ?? 'null');
    return value && typeof value.id === 'string' && typeof value.username === 'string' ? value : null;
  } catch { return null; }
}
function storeUser(user: User | null) {
  try { if (user) localStorage.setItem(userKey, JSON.stringify(user)); else localStorage.removeItem(userKey); } catch { /* 다음 실행 때 서버 확인을 기다릴 뿐입니다. */ }
}
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(readToken);
  const [user, setUser] = useState<User | null>(() => token ? readUser() : null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);
  function clear() { storeToken(null); storeUser(null); setToken(null); setUser(null); setOffline(false); }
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
      .then(value => { if (active) { setUser(value); storeUser(value); setOffline(false); } })
      .catch(reason => {
        if (!active) return;
        if (reason instanceof ApiError && reason.status === 401) clear();
        else if (reason instanceof NetworkError) setOffline(true);
        else { setOffline(false); setError(reason instanceof Error ? reason.message : '다시 시도해 주세요.'); }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, attempt]);
  // 로그인하면 계정의 영토를, 로그아웃하면 게스트 영토를 보여줍니다. 영토를 못 불러와도 앱은 계속 동작합니다.
  useEffect(() => { syncTerritory(token).catch(() => { /* 프로필·홈에서 다시 열면 다시 불러옵니다. */ }); }, [token]);
  async function login(username: string, password: string) {
    const result = await authRequest<{ access_token: string }>('/auth/login', {
      method: 'POST', body: JSON.stringify({ username, password }),
    });
    storeToken(result.access_token); setToken(result.access_token); setError(''); setOffline(false);
  }
  async function logout() {
    // 서버 요청이 실패해도 이 기기에서는 로그아웃합니다.
    try { await authRequest('/auth/logout', { method: 'POST' }, token || undefined); }
    catch { /* 토큰은 아래에서 지웁니다. */ }
    finally { clear(); setError(''); }
  }
  return <Context.Provider value={{ user, token, loading, error, offline, login, logout,
    retry: () => setAttempt(value => value + 1) }}>{children}</Context.Provider>;
}
export function useAuth() {
  const context = useContext(Context);
  if (!context) throw new Error('AuthProvider가 필요합니다.');
  return context;
}
