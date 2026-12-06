// 러닝 시작 전 좀비 모드 설정. 규칙은 앱의 코스 기호(▷ 출발 · ○ 통과 · ◎ 도착)로 세 줄,
// 좀비 단계는 이름보다 실제로 쫓아오는 페이스를 크게 보여 고르게 합니다. 기기에 남겨 다음 러닝에도 그대로 씁니다.
import React from 'react';
import { Vibrate, VibrateOff, Volume2, VolumeX, Watch, type LucideIcon } from 'lucide-react';
import { CourseMark } from './ui';
import { pace } from '../services/runRecords';
import { GRACE_S, HEAD_START_S, SPAWN_GAP_M, ZOMBIE_LEVELS, ZOMBIE_LEVEL_ORDER, zombieSpeed, type ZombieSettings as Settings } from '../services/zombie';

type Props = {
  settings: Settings;
  onChange: (next: Settings) => void;
  /** 평소 속도(m/s)와 그것이 내 기록에서 나왔는지. */
  usual: { speed: number; fromRecords: boolean };
  /** 워치 알림은 Android 앱에서만 고를 수 있어요. */
  watchAvailable: boolean;
};

type AlertKey = 'haptics' | 'voice' | 'watch';

export default function ZombieSettings({ settings, onChange, usual, watchAvailable }: Props) {
  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  const paceFor = (speed: number) => pace({ distanceMeters: speed, durationSeconds: 1 });
  const alerts: { key: AlertKey; label: string; on: LucideIcon; off: LucideIcon }[] = [
    { key: 'haptics', label: '진동', on: Vibrate, off: VibrateOff },
    { key: 'voice', label: '음성', on: Volume2, off: VolumeX },
    ...(watchAvailable ? [{ key: 'watch' as const, label: '워치', on: Watch, off: Watch }] : []),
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
      <li><CourseMark kind="control" /><strong>멈추면 좀비도 멈춰요</strong>신호를 기다리거나 일시정지하면 좀비도 서요. 길부터 살피세요.</li>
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
      <p className="wr-zombie-pace">{usual.fromRecords
        ? `최근 러닝의 평소 페이스 ${paceFor(usual.speed)}/km 기준이에요. 평소보다 빨리 쫓아오지 않아요.`
        : `기록이 적어 평소 페이스를 ${paceFor(usual.speed)}/km로 잡았어요.`} 데모 재생에서는 조금 더 빨라요.</p>

      <div className="wr-zombie-alerts" role="group" aria-label="알림">
        {alerts.map(({ key, label, on, off }) => {
          const enabled = settings[key];
          const Icon = enabled ? on : off;
          return <button key={key} type="button" aria-pressed={enabled} onClick={() => set({ [key]: !enabled })}>
            <Icon aria-hidden="true" />{label}
          </button>;
        })}
      </div>
    </>}
  </details>;
}
