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
    void TextToSpeech.speak({ text, lang: 'ko-KR', rate: 1, category: 'playback' }).catch(() => {});
    return;
  }
  if (typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ko-KR';
  speechSynthesis.speak(utterance);
}

export type ZombieBeacon = {
  update(zone: ZombieZone | null, gap: number | null, events: ZombieEvent[]): void;
  stop(): void;
};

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
    }] })).catch(() => {});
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
