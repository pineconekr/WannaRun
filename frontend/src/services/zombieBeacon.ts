// 좀비 모드 알림: 화면을 보지 않아도 알 수 있게 진동 박자 · 짧은 음성 · 워치로 이어지는 알림.
// 무엇을 언제 알릴지는 zombie.ts가 정하고, 여기서는 기기에 내보내기만 합니다.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import {
  CAUGHT_PATTERN, beaconFor, pulsePattern, shouldPulse, shouldSpeak, zombieLine,
  type ZombieEvent, type ZombieSettings, type ZombieZone,
} from './zombie';

const native = Capacitor.isNativePlatform();
export const watchAlertsAvailable = native;

const CHANNEL_ID = 'wannarun-zombie';
const NOTIFICATION_ID = 7301;
const WATCH_GAP_MS = 20_000;
// 오래된 경고가 워치·알림창에 남지 않게 거둡니다.
const WATCH_HOLD_MS = 12_000;

let channelReady: Promise<void> | null = null;
function ensureChannel() {
  channelReady ??= LocalNotifications.createChannel({
    id: CHANNEL_ID, name: '좀비 모드 경고', description: '좀비가 가까이 오거나 잡혔을 때 워치까지 진동으로 알려요.',
    importance: 4, vibration: true, visibility: 1,
  }).catch(() => { channelReady = null; });
  return channelReady;
}

function speak(text: string) {
  if (native) {
    void TextToSpeech.speak({ text, lang: 'ko-KR', rate: 1, category: 'playback' }).catch(() => { /* 음성 엔진이 없으면 진동만 남습니다. */ });
    return;
  }
  if (typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ko-KR';
  speechSynthesis.speak(utterance);
}

export type ZombieBeacon = {
  /** 박자 진동은 매 걸음 부르고, 사건(가까워짐·잡힘 등)은 생길 때 넘깁니다. */
  update(zone: ZombieZone | null, gap: number | null, events: ZombieEvent[]): void;
  stop(): void;
};

/**
 * vibrate: 진동을 낼 함수(데모·모의 위치에서는 MapScreen이 울리지 않게 걸러 줍니다).
 * watch: 실제 GPS 러닝일 때만 켭니다.
 */
export function createZombieBeacon(settings: ZombieSettings, vibrate: (pattern: number[]) => void, watch: boolean): ZombieBeacon {
  let previousZone: ZombieZone | null = null;
  let lastPulseAt: number | null = null;
  let lastSpokeAt: number | null = null;
  let lastWatchAt: number | null = null;
  let clearTimer = 0;
  const watchOn = watch && native && settings.watch;
  if (watchOn) void ensureChannel();

  function notifyWatch(title: string, body: string, now: number, force: boolean) {
    if (!watchOn || (!force && lastWatchAt !== null && now - lastWatchAt < WATCH_GAP_MS)) return;
    lastWatchAt = now;
    window.clearTimeout(clearTimer);
    void ensureChannel().then(() => LocalNotifications.schedule({ notifications: [{
      id: NOTIFICATION_ID, title, body, channelId: CHANNEL_ID, autoCancel: true,
    }] })).catch(() => { /* 알림 권한이 없으면 휴대폰 진동·음성만 씁니다. */ });
    clearTimer = window.setTimeout(() => { void LocalNotifications.cancel({ notifications: [{ id: NOTIFICATION_ID }] }).catch(() => {}); }, WATCH_HOLD_MS);
  }

  return {
    update(zone, gap, events) {
      const now = Date.now();
      const caught = events.some(event => event.kind === 'caught');
      if (settings.haptics) {
        if (caught) { vibrate(CAUGHT_PATTERN); lastPulseAt = now; }
        else if (zone && shouldPulse(zone, previousZone, now, lastPulseAt)) {
          vibrate(pulsePattern(beaconFor(zone)!.pulses));
          lastPulseAt = now;
        }
      }
      if (settings.voice) {
        // 한 번에 여러 일이 겹치면 가장 뒤의(가장 새로운) 것 하나만 읽습니다.
        const event = events.at(-1);
        if (event && shouldSpeak(event, now, lastSpokeAt)) { speak(zombieLine(event)); lastSpokeAt = now; }
      }
      if (caught) notifyWatch('좀비에게 잡혔어요', '20초 뒤 다시 쫓아와요. 영토와 순위는 그대로예요.', now, true);
      else if (zone === 'danger' && previousZone !== 'danger' && gap !== null) {
        notifyWatch(`좀비까지 ${Math.max(0, Math.round(gap))}m`, '주변을 먼저 살피고 안전하게 달려요.', now, false);
      }
      previousZone = zone;
    },
    stop() {
      window.clearTimeout(clearTimer);
      if (watchOn) void LocalNotifications.cancel({ notifications: [{ id: NOTIFICATION_ID }] }).catch(() => {});
      if (native) void TextToSpeech.stop().catch(() => {});
      else if (typeof speechSynthesis !== 'undefined' && lastSpokeAt !== null) speechSynthesis.cancel();
    },
  };
}
