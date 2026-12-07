import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type PermissionStatus } from '@capacitor/local-notifications';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import {
  CAUGHT_PATTERN, beaconFor, pulsePattern, shouldPulse, shouldSpeak, zombieLine,
  type ZombieEvent, type ZombieSettings, type ZombieZone,
} from './zombie';

const native = Capacitor.isNativePlatform();
const VOICE_LANG = 'ko-KR';
const CHANNEL_ID = 'wannarun-zombie';
const NOTIFICATION_ID = 7301;
const WATCH_GAP_MS = 20_000;
const WATCH_HOLD_MS = 12_000;

export type VoiceSupport = 'checking' | 'ready' | 'missing';
export type WatchSupport = 'unsupported' | 'checking' | 'ready' | 'ask' | 'denied' | 'missing';
export type AlertSupport = { voice: VoiceSupport; watch: WatchSupport };
export type AlertChannel = 'voice' | 'watch';

function koreanVoice() {
  return speechSynthesis.getVoices().find(voice => voice.lang.replace('_', '-').toLowerCase().startsWith('ko'));
}

function webVoiceSupport(): VoiceSupport {
  if (typeof speechSynthesis === 'undefined') return 'missing';
  if (koreanVoice()) return 'ready';
  return speechSynthesis.getVoices().length ? 'missing' : 'checking';
}

function watchSupportFor(status: PermissionStatus): WatchSupport {
  return status.display === 'granted' ? 'ready' : status.display === 'denied' ? 'denied' : 'ask';
}

async function probeNative(): Promise<AlertSupport> {
  const [voice, watch] = await Promise.all([
    TextToSpeech.isLanguageSupported({ lang: VOICE_LANG })
      .then((result): VoiceSupport => result.supported ? 'ready' : 'missing', (): VoiceSupport => 'missing'),
    LocalNotifications.checkPermissions().then(watchSupportFor, (): WatchSupport => 'missing'),
  ]);
  return { voice, watch };
}

export function useAlertSupport() {
  const [support, setSupport] = useState<AlertSupport>(() => native
    ? { voice: 'checking', watch: 'checking' }
    : { voice: webVoiceSupport(), watch: 'unsupported' });

  useEffect(() => {
    let alive = true;
    const apply = (next: AlertSupport) => {
      if (alive) setSupport(current => current.voice === next.voice && current.watch === next.watch ? current : next);
    };
    const probe = () => {
      if (native) void probeNative().then(apply);
      else apply({ voice: webVoiceSupport(), watch: 'unsupported' });
    };
    const probeWhenVisible = () => { if (document.visibilityState === 'visible') probe(); };
    probe();
    document.addEventListener('visibilitychange', probeWhenVisible);
    const speech = !native && typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
    speech?.addEventListener('voiceschanged', probe);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', probeWhenVisible);
      speech?.removeEventListener('voiceschanged', probe);
    };
  }, []);

  const askWatch = useCallback(async () => {
    const watch = await LocalNotifications.requestPermissions().then(watchSupportFor, (): WatchSupport => 'missing');
    setSupport(current => ({ ...current, watch }));
  }, []);

  return { support, askWatch };
}

let channelReady: Promise<void> | null = null;
function ensureChannel() {
  channelReady ??= LocalNotifications.createChannel({
    id: CHANNEL_ID, name: '좀비 모드 경고', description: '좀비가 가까이 오거나 잡혔을 때 워치까지 진동으로 알려요.',
    importance: 4, vibration: true, visibility: 1,
  }).catch((reason: unknown) => { channelReady = null; throw reason; });
  return channelReady;
}

export type ZombieBeacon = {
  update(zone: ZombieZone | null, gap: number | null, events: ZombieEvent[]): void;
  stop(): void;
};

type BeaconOptions = {
  settings: ZombieSettings;
  support: AlertSupport;
  vibrate: (pattern: number[]) => void;
  watch: boolean;
  onLost: (channel: AlertChannel) => void;
};

export function createZombieBeacon({ settings, support, vibrate, watch, onLost }: BeaconOptions): ZombieBeacon {
  let previousZone: ZombieZone | null = null;
  let lastPulseAt: number | null = null;
  let lastSpokeAt: number | null = null;
  let lastWatchAt: number | null = null;
  let clearTimer = 0;
  let stopped = false;
  let voiceOn = settings.voice && support.voice !== 'missing';
  let watchOn = watch && native && settings.watch && (support.watch === 'ready' || support.watch === 'checking');
  if (watchOn) ensureChannel().catch(() => lose('watch'));

  function lose(channel: AlertChannel) {
    if (stopped) return;
    if (channel === 'voice') {
      if (!voiceOn) return;
      voiceOn = false;
    } else {
      if (!watchOn) return;
      watchOn = false;
      window.clearTimeout(clearTimer);
    }
    onLost(channel);
  }

  function speak(text: string) {
    if (native) {
      TextToSpeech.speak({ text, lang: VOICE_LANG, rate: 1, category: 'playback' }).catch(() => lose('voice'));
      return;
    }
    const voice = typeof speechSynthesis === 'undefined' ? undefined : koreanVoice();
    if (!voice) { lose('voice'); return; }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice.lang;
    utterance.voice = voice;
    utterance.onerror = event => { if (event.error !== 'interrupted' && event.error !== 'canceled') lose('voice'); };
    speechSynthesis.speak(utterance);
  }

  function cancelWatch() {
    LocalNotifications.cancel({ notifications: [{ id: NOTIFICATION_ID }] }).catch(() => lose('watch'));
  }

  function notifyWatch(title: string, body: string, now: number, force: boolean) {
    if (!watchOn || (!force && lastWatchAt !== null && now - lastWatchAt < WATCH_GAP_MS)) return;
    lastWatchAt = now;
    window.clearTimeout(clearTimer);
    ensureChannel().then(() => LocalNotifications.schedule({ notifications: [{
      id: NOTIFICATION_ID, title, body, channelId: CHANNEL_ID, autoCancel: true,
    }] })).catch(() => lose('watch'));
    clearTimer = window.setTimeout(cancelWatch, WATCH_HOLD_MS);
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
      if (voiceOn) {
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
      if (watchOn && lastWatchAt !== null) cancelWatch();
      if (voiceOn && lastSpokeAt !== null) {
        if (native) TextToSpeech.stop().catch(() => lose('voice'));
        else speechSynthesis.cancel();
      }
      stopped = true;
    },
  };
}
