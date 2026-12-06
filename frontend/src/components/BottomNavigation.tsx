import React from "react";
import { House, Map as MapIcon, Play, Trophy, UserRound, type LucideIcon } from "lucide-react";
import type { RunStatus } from "../screens/HomeTab";

export type NavigationTab = "home" | "board" | "run" | "history" | "leaderboard" | "events" | "profile";

type Props = {
  activeTab: NavigationTab;
  runStatus: RunStatus;
  onChange: (tab: NavigationTab) => void;
  /** 손가락이 닿는 순간(누르기 전) 불립니다. 그 화면의 데이터를 미리 받아 둡니다. */
  onIntent?: (tab: NavigationTab) => void;
};

// 가운데 '달리기'는 앱의 주 행동이라 크게 올려 둡니다. '나'는 기록과 프로필을 함께 담습니다.
const items: { id: NavigationTab; label: string; Icon: LucideIcon; primary?: boolean }[] = [
  { id: "home", label: "홈", Icon: House },
  { id: "board", label: "상황판", Icon: MapIcon },
  { id: "run", label: "달리기", Icon: Play, primary: true },
  { id: "leaderboard", label: "랭킹", Icon: Trophy },
  { id: "profile", label: "나", Icon: UserRound },
];

/** 메뉴에 없는 하위 화면은 그 화면을 담은 메뉴를 현재 위치로 표시합니다. */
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
