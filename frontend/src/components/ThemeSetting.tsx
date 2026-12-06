import React from 'react';
import { setThemePreference, useThemePreference, type ThemePreference } from '../services/theme';

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: '기기 설정' },
  { value: 'light', label: '밝게' },
  { value: 'dark', label: '어둡게' },
];

/** 설정의 화면 테마 선택. 랭킹 기준 고르기와 같은 알약 버튼 묶음입니다. */
export function ThemeSetting() {
  const preference = useThemePreference();
  return <section aria-labelledby="theme-setting-title">
    <h2 id="theme-setting-title" className="wr-section-title">화면 테마</h2>
    <div className="wr-filters" role="group" aria-labelledby="theme-setting-title">
      {OPTIONS.map(option => <button type="button" key={option.value} aria-pressed={preference === option.value}
        onClick={() => setThemePreference(option.value)}>{option.label}</button>)}
    </div>
    <p className="wr-muted">기기 설정을 고르면 휴대폰의 밝게·어둡게 설정을 따라가요.</p>
  </section>;
}
