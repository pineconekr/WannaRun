import React from "react";
import { House, Map as MapIcon, Play, Trophy, UserRound, type LucideIcon } from "lucide-react";
import type { RunStatus } from "../screens/HomeTab";

export type NavigationTab = "home" | "board" | "run" | "history" | "leaderboard" | "events" | "profile";

type Props = {
  activeTab: NavigationTab;
  runStatus: RunStatus;
  onChange: (tab: NavigationTab) => void;
  onIntent?: (tab: NavigationTab) => void;
};

const items: { id: NavigationTab; label: string; Icon: LucideIcon; primary?: boolean }[] = [
  { id: "home", label: "홈", Icon: House },
  { id: "board", label: "상황판", Icon: MapIcon },
  { id: "run", label: "달리기", Icon: Play, primary: true },
  { id: "leaderboard", label: "랭킹", Icon: Trophy },
  { id: "profile", label: "나", Icon: UserRound },
];

function menuFor(tab: NavigationTab): NavigationTab {
  return tab === "history" ? "profile" : tab === "events" ? "home" : tab;
}

export default function BottomNavigation({ activeTab, runStatus, onChange, onIntent }: Props) {
  const current = menuFor(activeTab);
  return (
    <nav className="wr-bottom-nav" aria-label="주 메뉴">
      {items.map(item => (
        <button key={item.id} type="button"
          className={`wr-nav-item ${item.primary ? "is-primary" : ""} ${current === item.id ? "is-active" : ""}`}
          aria-current={current === item.id ? "page" : undefined}
          onPointerDown={() => { if (activeTab !== item.id) onIntent?.(item.id); }}
          onClick={() => onChange(item.id)}>
          <span className="wr-nav-pill" aria-hidden="true">
            <item.Icon className="wr-nav-icon" strokeWidth={current === item.id || item.primary ? 2.4 : 2} />
          </span>
          <span>{item.label}</span>
          {item.id === "run" && runStatus !== "ready" && <span className={`wr-nav-dot ${runStatus === "active" ? "is-live" : ""}`}>
            <span className="wr-sr">{runStatus === "active" ? " · 달리는 중" : " · 저장하지 않은 결과"}</span>
          </span>}
        </button>
      ))}
    </nav>
  );
}
