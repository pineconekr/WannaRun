import React from "react";
import { ClipboardList, House, Play, Trophy, UserRound, type LucideIcon } from "lucide-react";
import type { RunStatus } from "../screens/HomeTab";

export type NavigationTab = "home" | "run" | "history" | "leaderboard" | "events" | "profile";

type Props = {
  activeTab: NavigationTab;
  runStatus: RunStatus;
  onChange: (tab: NavigationTab) => void;
  /** 손가락이 닿는 순간(누르기 전) 불립니다. 그 화면의 데이터를 미리 받아 둡니다. */
  onIntent?: (tab: NavigationTab) => void;
};

const items: { id: NavigationTab; label: string; Icon: LucideIcon }[] = [
  { id: "home", label: "홈", Icon: House },
  { id: "run", label: "러닝", Icon: Play },
  { id: "history", label: "기록", Icon: ClipboardList },
  { id: "leaderboard", label: "랭킹", Icon: Trophy },
  { id: "profile", label: "프로필", Icon: UserRound },
];

export default function BottomNavigation({ activeTab, runStatus, onChange, onIntent }: Props) {
  return (
    <nav className="wr-bottom-nav" aria-label="주 메뉴">
      {items.map(item => (
        <button key={item.id} type="button"
          className={`wr-nav-item ${activeTab === item.id ? "is-active" : ""}`}
          aria-current={activeTab === item.id ? "page" : undefined}
          onPointerDown={() => { if (activeTab !== item.id) onIntent?.(item.id); }}
          onClick={() => onChange(item.id)}>
          <span className="wr-nav-pill" aria-hidden="true">
            <item.Icon className="wr-nav-icon" strokeWidth={activeTab === item.id ? 2.4 : 2} />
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
