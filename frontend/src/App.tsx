import React from 'react';
import HomeScreen from './screens/HomeScreen';
import AuthScreen from './screens/AuthScreen';
import { AuthProvider, useAuth } from './components/AuthProvider';
import StorageNotice from './components/StorageNotice';
import { FlagMark } from './components/ui';
import { DEMO_LOGIN } from './services/demoSite';
import { readText, removeKey, writeText } from './services/storage';

const GUEST_KEY = 'wannarun.guest';

function AuthShell({ children }: { children: React.ReactNode }) {
  return <div className="wr-home"><main className="wr-shell">
    <header className="wr-header"><span className="wr-logo"><FlagMark /><span>WannaRun</span>{DEMO_LOGIN && <span className="wr-demo-tag">시연</span>}</span></header>
    <StorageNotice />
    {children}
  </main></div>;
}

function AppContent() {
  const { user, loading, error, offline, retry, logout } = useAuth();
  const [guest, setGuest] = React.useState(() => readText(GUEST_KEY) === '1');
  const hadUser = React.useRef(false);

  React.useEffect(() => {
    if (user) {
      hadUser.current = true;
      removeKey(GUEST_KEY);
      setGuest(false);
    } else if (hadUser.current && !loading) {
      hadUser.current = false;
      removeKey(GUEST_KEY);
      setGuest(false);
    }
  }, [user, loading]);

  function startGuest() {
    writeText(GUEST_KEY, '1');
    setGuest(true);
  }

  if (user || guest || offline) return <HomeScreen />;
  if (loading) return <AuthShell><p className="wr-account" role="status">로그인 정보를 확인하고 있어요…</p></AuthShell>;
  if (error) return <AuthShell><div className="wr-account">
    <h1>계정을 확인하지 못했어요</h1><p role="alert">{error}</p>
    <button className="wr-primary-button" onClick={retry}>다시 시도</button>
    <button className="wr-text-button" onClick={logout}>로그아웃</button>
  </div></AuthShell>;
  return <AuthShell><AuthScreen onGuest={startGuest} /></AuthShell>;
}
export default function App() { return <AuthProvider><AppContent /></AuthProvider>; }
