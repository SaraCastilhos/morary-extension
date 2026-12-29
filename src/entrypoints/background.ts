import { INVITE_MESSAGES, pickRandom } from '@/data/reflections';
import {
  formatDateKey,
  getMoraryState,
  getSettings,
  getSoundState,
  saveMoraryState,
  saveSoundState,
} from '@/lib/storage';
import type {
  CompanionState,
  OffscreenMessage,
  PauseChimeId,
  RuntimeMessage,
  SoundPresetId,
  SoundTimerMinutes,
} from '@/lib/types';

/**
 * Background Service Worker do Morary (Manifest V3).
 *
 * - O Service Worker hiberna após ~30s sem atividade.
 * - Usamos `chrome.alarms` para pausas programadas, horários críticos e timer de som.
 * - Para tocar sons relaxantes mesmo com o painel fechado, criamos um
 *   `offscreen document` (`offscreen.html`) sob demanda e fechamos quando parar.
 */

const ALARM_INTERVAL = 'morary-interval-pause';
const ALARM_CRITICAL_CHECK = 'morary-critical-check';
const ALARM_STATE_RESET = 'morary-state-reset';
const ALARM_SOUND_TIMER = 'morary-sound-timer';
const NOTIFICATION_ID = 'morary-gentle-invite';
const OFFSCREEN_PATH = 'offscreen.html';

let creatingOffscreen: Promise<void> | null = null;
let pendingChime: { chime: Exclude<PauseChimeId, 'none'>; volume: number } | null = null;

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function isInDndWindow(now: Date, startStr: string, endStr: string): boolean {
  const current = now.getHours() * 60 + now.getMinutes();
  const start = parseMinutes(startStr);
  const end = parseMinutes(endStr);

  if (start === end) return false;
  if (start < end) {
    return current >= start && current < end;
  }
  return current >= start || current < end;
}

const ACTION_ICONS: Record<CompanionState, Record<number, string>> = {
  neutral: {
    16: 'icon/16.png',
    32: 'icon/32.png',
    48: 'icon/48.png',
    128: 'icon/128.png',
  },
  invite: {
    16: 'icon/invite/16.png',
    32: 'icon/invite/32.png',
    48: 'icon/invite/48.png',
    128: 'icon/invite/128.png',
  },
  relaxed: {
    16: 'icon/relaxed/16.png',
    32: 'icon/relaxed/32.png',
    48: 'icon/relaxed/48.png',
    128: 'icon/relaxed/128.png',
  },
  silent: {
    16: 'icon/silent/16.png',
    32: 'icon/silent/32.png',
    48: 'icon/silent/48.png',
    128: 'icon/silent/128.png',
  },
};

async function updateActionBadge(state: CompanionState): Promise<void> {
  const titles: Record<CompanionState, string> = {
    neutral: 'Morary — Por aqui, no seu ritmo',
    invite: 'Morary — Que tal uma pausa rápida?',
    relaxed: 'Morary — Que bom tirar esse tempo',
    silent: 'Morary — Quietinho, sem avisos',
  };

  try {
    await chrome.action.setIcon({ path: ACTION_ICONS[state] });
  } catch {
    // Mantém o ícone atual se o contexto estiver recarregando.
  }

  await chrome.action.setTitle({ title: titles[state] });

  if (state === 'invite') {
    await chrome.action.setBadgeBackgroundColor({ color: '#4B8B65' });
    await chrome.action.setBadgeText({ text: '•' });
  } else {
    await chrome.action.setBadgeText({ text: '' });
  }
}

async function rescheduleAlarms(): Promise<void> {
  const settings = await getSettings();

  await chrome.alarms.clear(ALARM_INTERVAL);
  await chrome.alarms.clear(ALARM_CRITICAL_CHECK);

  if (settings.quietMode) {
    await saveMoraryState({
      companionState: 'silent',
      companionUpdatedAt: Date.now(),
    });
    await updateActionBadge('silent');
    return;
  }

  if (settings.intervalMinutes > 0) {
    await chrome.alarms.create(ALARM_INTERVAL, {
      delayInMinutes: settings.intervalMinutes,
      periodInMinutes: settings.intervalMinutes,
    });
  }

  if (settings.criticalHoursEnabled && settings.criticalTimes.length > 0) {
    await chrome.alarms.create(ALARM_CRITICAL_CHECK, {
      delayInMinutes: 1,
      periodInMinutes: 15,
    });
  }

  const current = await getMoraryState();
  await updateActionBadge(current.companionState);
}

async function setCompanionState(
  state: CompanionState,
  autoResetMinutes?: number,
): Promise<void> {
  await saveMoraryState({
    companionState: state,
    companionUpdatedAt: Date.now(),
  });
  await updateActionBadge(state);

  await chrome.alarms.clear(ALARM_STATE_RESET);
  if (autoResetMinutes && autoResetMinutes > 0) {
    await chrome.alarms.create(ALARM_STATE_RESET, {
      delayInMinutes: autoResetMinutes,
    });
  }
}

async function handleSnoozeInvites(minutes: number): Promise<void> {
  const safeMinutes = Math.max(1, Math.round(minutes));
  await saveMoraryState({
    snoozeUntil: Date.now() + safeMinutes * 60 * 1000,
  });
  await setCompanionState('silent', safeMinutes);
}

async function handleResumeInvites(): Promise<void> {
  await chrome.alarms.clear(ALARM_STATE_RESET);
  await saveMoraryState({ snoozeUntil: null });
  await setCompanionState('neutral');
}

async function triggerGentleInvite(reason: 'interval' | 'critical' | 'test'): Promise<void> {
  const settings = await getSettings();

  if (reason !== 'test') {
    if (settings.quietMode) return;
    if (isInDndWindow(new Date(), settings.dndStart, settings.dndEnd)) return;
    const state = await getMoraryState();
    if (
      state.companionState === 'silent' ||
      (state.snoozeUntil !== null && Date.now() < state.snoozeUntil)
    ) {
      return;
    }
  }

  await saveMoraryState({ snoozeUntil: null });
  await setCompanionState('invite', 90);

  const message = pickRandom(INVITE_MESSAGES[reason]);
  await chrome.notifications.create(NOTIFICATION_ID, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icon/invite/128.png'),
    title: 'Morary · Um momento para você',
    message,
    priority: 0,
    silent: true,
    buttons: [
      { title: 'Fazer uma pausa' },
      { title: 'Agora não (depois)' },
    ],
  });

  await playGentleChime(settings.pauseChime);
}

async function checkCriticalHours(): Promise<void> {
  const settings = await getSettings();
  if (settings.quietMode || !settings.criticalHoursEnabled) return;

  const now = new Date();
  if (isInDndWindow(now, settings.dndStart, settings.dndEnd)) return;

  const todayKey = formatDateKey(now.getTime());
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const state = await getMoraryState();

  for (const slot of settings.criticalTimes) {
    if (!slot) continue;
    const slotMinutes = parseMinutes(slot);
    const diff = nowMinutes - slotMinutes;

    if (diff >= 0 && diff <= 25 && state.lastCriticalDateBySlot[slot] !== todayKey) {
      await saveMoraryState({
        lastCriticalDateBySlot: { [slot]: todayKey },
      });
      await triggerGentleInvite('critical');
      break;
    }
  }
}

async function openPauseSurface(preferredWindowId?: number): Promise<void> {
  try {
    let targetWindowId = preferredWindowId;
    if (targetWindowId === undefined) {
      const win = await chrome.windows.getLastFocused();
      targetWindowId = win.id;
    }
    if (targetWindowId !== undefined && chrome.sidePanel?.open) {
      await chrome.sidePanel.open({ windowId: targetWindowId });
      return;
    }
  } catch {
    // Fallback para janela compacta dedicada
  }

  await chrome.windows.create({
    url: chrome.runtime.getURL('sidepanel.html'),
    type: 'popup',
    width: 420,
    height: 700,
  });
}

/* =========================================
   Gerenciamento do Offscreen Document (Sons)
   ========================================= */
async function ensureOffscreenDocument(): Promise<void> {
  const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_PATH);
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [offscreenUrl],
  });

  if (existingContexts.length > 0) return;

  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }

  creatingOffscreen = chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
    justification: 'Reproduzir sons relaxantes contínuos em segundo plano escolhidos pelo usuário.',
  });

  try {
    await creatingOffscreen;
  } finally {
    creatingOffscreen = null;
  }
}

async function sendToOffscreen(message: OffscreenMessage): Promise<void> {
  try {
    await chrome.runtime.sendMessage(message);
  } catch {
    // Offscreen pode estar fechando ou ainda iniciando (no boot ele lê o storage).
  }
}

async function playGentleChime(chime: PauseChimeId): Promise<void> {
  if (chime === 'none') return;

  const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_PATH);
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [offscreenUrl],
  });

  const payload: OffscreenMessage = {
    target: 'offscreen',
    type: 'OFFSCREEN_CHIME',
    chime,
    volume: 0.36,
  };

  if (existingContexts.length > 0) {
    pendingChime = null;
    await sendToOffscreen(payload);
    return;
  }

  // Offscreen será criado agora: guarda o toque para tocar uma única vez no OFFSCREEN_READY
  pendingChime = { chime, volume: 0.36 };
  await ensureOffscreenDocument();
}

async function handleSoundPlay(
  preset: SoundPresetId,
  volume: number,
  timerMinutes: SoundTimerMinutes,
): Promise<void> {
  await chrome.alarms.clear(ALARM_SOUND_TIMER);
  const timerEndsAt = timerMinutes > 0 ? Date.now() + timerMinutes * 60 * 1000 : null;

  await saveSoundState({
    isPlaying: true,
    preset,
    volume,
    timerMinutes,
    timerEndsAt,
  });

  if (timerMinutes > 0) {
    await chrome.alarms.create(ALARM_SOUND_TIMER, {
      delayInMinutes: timerMinutes,
    });
  }

  await ensureOffscreenDocument();
  await sendToOffscreen({
    target: 'offscreen',
    type: 'OFFSCREEN_PLAY',
    preset,
    volume,
  });
}

async function handleSoundStop(): Promise<void> {
  await chrome.alarms.clear(ALARM_SOUND_TIMER);
  await saveSoundState({ isPlaying: false, timerEndsAt: null });
  await sendToOffscreen({ target: 'offscreen', type: 'OFFSCREEN_STOP' });
}

async function handleSoundVolume(volume: number): Promise<void> {
  await saveSoundState({ volume });
  await sendToOffscreen({
    target: 'offscreen',
    type: 'OFFSCREEN_VOLUME',
    volume,
  });
}

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(() => {
    void chrome.alarms.clear(ALARM_SOUND_TIMER);
    void saveSoundState({ isPlaying: false, timerEndsAt: null });
    void rescheduleAlarms();
  });

  chrome.runtime.onStartup.addListener(() => {
    // Ao reabrir o navegador, nenhum áudio está tocando ainda.
    void chrome.alarms.clear(ALARM_SOUND_TIMER);
    void saveSoundState({ isPlaying: false, timerEndsAt: null });
    void rescheduleAlarms();
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_INTERVAL) {
      void triggerGentleInvite('interval');
    } else if (alarm.name === ALARM_CRITICAL_CHECK) {
      void checkCriticalHours();
    } else if (alarm.name === ALARM_SOUND_TIMER) {
      void handleSoundStop();
    } else if (alarm.name === ALARM_STATE_RESET) {
      void (async () => {
        const settings = await getSettings();
        await saveMoraryState({ snoozeUntil: null });
        if (!settings.quietMode) {
          await setCompanionState('neutral');
        }
      })();
    }
  });

  chrome.notifications.onButtonClicked.addListener((notificationId, buttonIndex) => {
    if (notificationId !== NOTIFICATION_ID) return;
    void chrome.notifications.clear(NOTIFICATION_ID);

    if (buttonIndex === 0) {
      void handleResumeInvites();
      void openPauseSurface();
    } else if (buttonIndex === 1) {
      void handleSnoozeInvites(120);
    }
  });

  chrome.notifications.onClicked.addListener((notificationId) => {
    if (notificationId !== NOTIFICATION_ID) return;
    void chrome.notifications.clear(NOTIFICATION_ID);
    void handleResumeInvites();
    void openPauseSurface();
  });

  chrome.commands.onCommand.addListener((command, tab) => {
    if (command !== 'trigger-pause') return;

    if (tab?.windowId !== undefined && chrome.sidePanel?.open) {
      chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {
        void openPauseSurface();
      });
    } else {
      void openPauseSurface();
    }
  });

  chrome.runtime.onMessage.addListener((message: unknown) => {
    if (!message || typeof message !== 'object') return;
    // Ignora mensagens destinadas exclusivamente ao Offscreen Document.
    if ('target' in message && (message as { target?: string }).target === 'offscreen') return;

    const msg = message as RuntimeMessage;
    if (!('type' in msg)) return;

    if (msg.type === 'RESCHEDULE_ALARMS') {
      void rescheduleAlarms();
    } else if (msg.type === 'SET_COMPANION_STATE') {
      void setCompanionState(msg.state, msg.autoResetMinutes);
    } else if (msg.type === 'SNOOZE_INVITES') {
      void handleSnoozeInvites(msg.minutes);
    } else if (msg.type === 'RESUME_INVITES') {
      void handleResumeInvites();
    } else if (msg.type === 'TEST_INVITE') {
      void triggerGentleInvite('test');
    } else if (msg.type === 'PLAY_CHIME') {
      void playGentleChime(msg.chime);
    } else if (msg.type === 'OFFSCREEN_READY') {
      void (async () => {
        const soundState = await getSoundState();
        if (soundState.isPlaying) {
          await sendToOffscreen({
            target: 'offscreen',
            type: 'OFFSCREEN_PLAY',
            preset: soundState.preset,
            volume: soundState.volume,
          });
        }
        if (pendingChime) {
          const chimeToPlay = pendingChime;
          pendingChime = null;
          await sendToOffscreen({
            target: 'offscreen',
            type: 'OFFSCREEN_CHIME',
            chime: chimeToPlay.chime,
            volume: chimeToPlay.volume,
          });
        }
      })();
    } else if (msg.type === 'SOUND_PLAY') {
      void handleSoundPlay(msg.preset, msg.volume, msg.timerMinutes);
    } else if (msg.type === 'SOUND_STOP') {
      void handleSoundStop();
    } else if (msg.type === 'SOUND_SET_VOLUME') {
      void handleSoundVolume(msg.volume);
    }
  });
});
