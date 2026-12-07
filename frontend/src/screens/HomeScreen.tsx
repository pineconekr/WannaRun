import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import RunScreen from "./RunScreen";

import LeaderboardScreen, { prefetchLeaderboard } from "./LeaderboardScreen";
import { useAuth } from "../components/AuthProvider";
import { getRunningRecords } from "../services/api";

import BottomNavigation from "../components/BottomNavigation";
import type { NavigationTab } from "../components/BottomNavigation";
import { CellCount, FlagMark, ListSkeleton } from "../components/ui";
import { DEMO_LOGIN } from "../services/demoSite";
import HomeTab, { type RunStatus } from "./HomeTab";
import { useTerritory } from "../services/territory";
import { hasUnfinishedRun } from "../services/runRecords";
import RaidReplay from "../components/RaidReplay";
import StorageNotice from "../components/StorageNotice";
import { prefetch } from "../services/bestEffort";

const loadProfile = () => import("./ProfileScreen");
const loadHistory = () => import("./HistoryScreen");
const loadEvents = () => import("./BusanEventsScreen");
const loadBoard = () => import("./BoardScreen");
const ProfileScreen = lazy(loadProfile);
const HistoryScreen = lazy(loadHistory);
const BusanEventsScreen = lazy(loadEvents);
const BoardScreen = lazy(loadBoard);

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function useCountUp(target: number) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    from.current = target;
    if (target <= start || reducedMotion()) { setShown(target); return; }
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - began) / 700);
      setShown(Math.round(start + (target - start) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}

export default function HomeScreen() {
  const { token, user } = useAuth();
  const [activeTab, showTab] = useState<NavigationTab>(() => hasUnfinishedRun() ? "run" : "home");
  const [runMounted, setRunMounted] = useState(activeTab === "run");
  const [runStatus, setRunStatus] = useState<RunStatus>("ready");
  const [startRequest, setStartRequest] = useState(0);
  const [liveClaim, setLiveClaim] = useState(0);
  const territory = useTerritory();
  const stored = useCountUp(Object.keys(territory).length);
  const hudCount = stored + (runStatus === "active" ? liveClaim : 0);
  const scroller = useRef<HTMLDivElement>(null);
  const territorySection = useRef<HTMLElement>(null);
  const [scrollToTerritory, setScrollToTerritory] = useState(false);

  useEffect(() => { if (runStatus !== "active") setLiveClaim(0); }, [runStatus]);
  useEffect(() => { if (activeTab === "run") setRunMounted(true); }, [activeTab]);

  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [activeTab]);

  useEffect(() => {
    if (!scrollToTerritory || activeTab !== "home") return;
    setScrollToTerritory(false);
    territorySection.current?.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  }, [scrollToTerritory, activeTab]);

  useEffect(() => {
    history.replaceState({ ...history.state, wrTab: activeTab }, "");
    const back = (event: PopStateEvent) => showTab((event.state?.wrTab as NavigationTab | undefined) ?? "home");
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  function setActiveTab(tab: NavigationTab) {
    if (tab === activeTab) return;
    history.pushState({ wrTab: tab }, "");
    showTab(tab);
  }

  function prefetchTab(tab: NavigationTab) {
    if (tab === "profile") prefetch(loadProfile());
    if (tab === "history") prefetch(loadHistory());
    if (tab === "board") prefetch(loadBoard());
    if (!token || !user) return;
    if (tab === "history" || tab === "profile") prefetch(getRunningRecords(token));
    if (tab === "leaderboard") prefetchLeaderboard(token, user.id);
  }

  function startFromHome() {
    setActiveTab("run");
    if (runStatus === "ready") setStartRequest(value => value + 1);
  }

  return (
    <div className="wr-home" ref={scroller}>
      <div className="wr-shell wr-app">
        <header className="wr-header">
          <a
            className="wr-logo"
            href="#"
            onClick={(event) => {
              event.preventDefault();
              setActiveTab("home");
            }}
          >
            <FlagMark /><span>WannaRun</span>{DEMO_LOGIN && <span className="wr-demo-tag">시연</span>}
          </a>
          <button type="button" className="wr-hud" onClick={() => { setActiveTab("home"); setScrollToTerritory(true); }}>
            <span className="wr-sr">내 영토 보기: </span>
            <span key={hudCount} className="wr-hud-count"><CellCount value={hudCount} /></span>
          </button>
        </header>
        <StorageNotice />

        <main className="wr-main">
          {(activeTab === "profile" || activeTab === "history") && <div className="wr-page wr-me-switch">
            <div className="wr-filters" role="group" aria-label="나">
              <button type="button" aria-pressed={activeTab === "history"} onClick={() => setActiveTab("history")}>기록</button>
              <button type="button" aria-pressed={activeTab === "profile"} onClick={() => setActiveTab("profile")}>프로필</button>
            </div>
          </div>}
          <Suspense fallback={<ListSkeleton label="화면을 불러오고 있어요" rows={3} />}>
            {activeTab === "profile" ? <ProfileScreen /> : activeTab === "history" ? <HistoryScreen onStart={startFromHome} />
              : activeTab === "leaderboard" ? <LeaderboardScreen onLogin={() => setActiveTab("profile")} />
              : activeTab === "board" ? <BoardScreen onLogin={() => setActiveTab("profile")} onRun={() => setActiveTab("run")} />
              : activeTab === "events" ? <BusanEventsScreen onBack={() => setActiveTab("home")} />
              : activeTab === "home" ? <>
                {token && <RaidReplay token={token} onReclaim={() => setActiveTab("run")} />}
                <HomeTab ref={territorySection} runStatus={runStatus} onStart={startFromHome} onHistory={() => setActiveTab("history")}
                  onLeaderboard={() => setActiveTab("leaderboard")} onLogin={() => setActiveTab("profile")}
                  onEvents={() => { prefetch(loadEvents()); setActiveTab("events"); }} onPrepare={() => setActiveTab("run")} />
              </> : null}
          </Suspense>
          {runMounted && <div hidden={activeTab !== "run"}>
            <RunScreen onHistory={() => setActiveTab("history")} startRequest={startRequest} onStatusChange={setRunStatus}
              visible={activeTab === "run"} onLiveClaim={setLiveClaim} />
          </div>}
        </main>

        <BottomNavigation
          activeTab={activeTab}
          runStatus={runStatus}
          onChange={setActiveTab}
          onIntent={prefetchTab}
        />
      </div>
    </div>
  );
}
