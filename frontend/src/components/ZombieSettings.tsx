import React from 'react';
import { Vibrate, VibrateOff, Volume2, VolumeX, Watch, type LucideIcon } from 'lucide-react';
import { CourseMark } from './ui';
import { pace } from '../services/runRecords';
import { GRACE_S, HEAD_START_S, SPAWN_GAP_M, ZOMBIE_LEVELS, ZOMBIE_LEVEL_ORDER, zombieSpeed, type ZombieSettings as Settings } from '../services/zombie';
import type { AlertSupport } from '../services/zombieBeacon';

type Props = {
  settings: Settings;
  onChange: (next: Settings) => void;
  usual: { speed: number; fromRecords: boolean; serverMissed: boolean; loading: boolean };
  support: AlertSupport;
  onAskWatch: () => void;
};

type AlertKey = 'haptics' | 'voice' | 'watch';

export default function ZombieSettings({ settings, onChange, usual, support, onAskWatch }: Props) {
  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  const paceFor = (speed: number) => usual.loading ? '–' : pace({ distanceMeters: speed, durationSeconds: 1 });
  const voiceBlocked = support.voice === 'missing';
  const watchBlocked = support.watch !== 'ready' && support.watch !== 'checking';
  const alerts: { key: AlertKey; label: string; on: LucideIcon; off: LucideIcon; blocked: boolean }[] = [
    { key: 'haptics', label: '진동', on: Vibrate, off: VibrateOff, blocked: false },
    { key: 'voice', label: '음성', on: Volume2, off: VolumeX, blocked: voiceBlocked },
    ...(support.watch === 'unsupported' ? [] : [{ key: 'watch' as const, label: '워치', on: Watch, off: Watch, blocked: watchBlocked }]),
  ];

  return <details className="wr-demo wr-zombie-settings">
    <summary>
      <span>좀비 모드</span>
      <span className={settings.enabled ? 'wr-zombie-state is-on' : 'wr-zombie-state'}>
        {settings.enabled ? `${ZOMBIE_LEVELS[settings.level].label} · ${paceFor(zombieSpeed(usual.speed, settings.level))}/km` : '꺼짐'}
      </span>
    </summary>
    <button type="button" role="switch" aria-checked={settings.enabled} className="wr-zombie-switch" onClick={() => set({ enabled: !settings.enabled })}>
      좀비에게 쫓기며 달리기
    </button>

    <ol className="wr-rules wr-zombie-rules" aria-label="좀비 모드 규칙">
      <li><CourseMark kind="start" /><strong>{HEAD_START_S / 60}분 뒤 {SPAWN_GAP_M}m 뒤에서 출발</strong>내가 달린 길을 그대로 따라와요.</li>
      <li><CourseMark kind="control" /><strong>멈추면 좀비도 멈춰요</strong>신호 앞에서는 길부터 살피세요.</li>
      <li><CourseMark kind="finish" /><strong>잡혀도 잃는 건 없어요</strong>영토와 순위는 그대로, {GRACE_S}초 뒤 다시 쫓아와요.</li>
    </ol>

    {settings.enabled && <>
      <div className="wr-zombie-levels" role="radiogroup" aria-label="좀비 속도">
        {ZOMBIE_LEVEL_ORDER.map(level => <button key={level} type="button" role="radio" aria-checked={settings.level === level}
          onClick={() => set({ level })}>
          <span>{ZOMBIE_LEVELS[level].label}</span>
          <strong>{paceFor(zombieSpeed(usual.speed, level))}<small>/km</small></strong>
        </button>)}
      </div>
      <p className="wr-zombie-pace">{usual.loading ? '최근 기록에서 평소 페이스를 찾고 있어요…'
        : usual.fromRecords ? `최근 러닝의 평소 페이스 ${paceFor(usual.speed)}/km 기준이에요.`
        : `기록이 적어 평소 페이스를 ${paceFor(usual.speed)}/km로 잡았어요.`}
        {usual.serverMissed && ' 계정 기록을 불러오지 못해 이 기기 기록만 봤어요.'}</p>

      <div className="wr-zombie-alerts" role="group" aria-label="알림">
        {alerts.map(({ key, label, on, off, blocked }) => {
          const enabled = settings[key] && !blocked;
          const Icon = enabled ? on : off;
          return <button key={key} type="button" aria-pressed={enabled} disabled={blocked} onClick={() => set({ [key]: !enabled })}>
            <Icon aria-hidden="true" />{label}
          </button>;
        })}
      </div>
      {voiceBlocked && <p className="wr-zombie-blocked">이 기기에서는 음성을 쓸 수 없어요. 진동과 화면으로 알려요.</p>}
      {support.watch === 'ask' && <p className="wr-zombie-blocked">
        알림을 허용하면 워치로 알려줘요. <button type="button" className="wr-link-button" onClick={onAskWatch}>알림 허용하기</button>
      </p>}
      {support.watch === 'denied' && <p className="wr-zombie-blocked">알림이 꺼져 있어 워치로 알릴 수 없어요. 휴대폰 설정에서 알림을 허용해 주세요.</p>}
      {support.watch === 'missing' && <p className="wr-zombie-blocked">이 기기에서는 워치 알림을 보낼 수 없어요.</p>}
    </>}
  </details>;
}
