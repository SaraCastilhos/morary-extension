import { INVITE_MESSAGES, pickRandom } from '@/data/reflections';
import { formatDateKey, getMoraryState, getSettings, saveMoraryState } from '@/lib/storage';
import type { CompanionState, RuntimeMessage } from '@/lib/types';

/**
 * Background Service Worker do Morary (Manifest V3).
 *
 * Conceito essencial de MV3:
 * - O Service Worker NÃO fica ligado o tempo todo: o navegador hiberna ele
 *   após ~30 segundos sem atividade para economizar memória e bateria.
 * - Por isso, NUNCA usamos `setInterval` ou `setTimeout` para pausas longas.
 * - Em vez disso, usamos `chrome.alarms`, que acorda o worker na hora certa.
 */

const ALARM_INTERVAL = 'morary-interval-pause';
const ALARM_CRITICAL_CHECK = 'morary-critical-check';
const ALARM_STATE_RESET = 'morary-state-reset';
const NOTIFICATION_ID = 'morary-gentle-invite';

/** Converte "HH:mm" em minutos desde a meia-noite (0 a 1439). */
function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/**
 * Verifica se o horário atual está dentro da janela de Não Perturbe.
 * Trata corretamente janelas que atravessam a meia-noite (ex.: 23:00 → 08:00).
 */
function isInDndWindow(now: Date, startStr: string, endStr: string): boolean {
  const current = now.getHours() * 60 + now.getMinutes();
  const start = parseMinutes(startStr);
  const end = parseMinutes(endStr);

  if (start === end) return false;
  if (start < end) {
    return current >= start && current < end;
  }
  // Atravessa a meia-noite (ex.: 23:00 até 08:00)
  return current >= start || current < end;
}

/** Atualiza o badge discreto e o tooltip do ícone do Morary na barra do navegador. */
async function updateActionBadge(state: CompanionState): Promise<void> {
  const titles: Record<CompanionState, string> = {
    neutral: 'Morary — Companheiro de bem-estar',
    invite: 'Morary — Que tal uma pausa suave?',
    relaxed: 'Morary — Relaxado após o cuidado',
    silent: 'Morary — Modo silencioso (sem cobranças)',
  };

  await chrome.action.setTitle({ title: titles[state] });

  if (state === 'invite') {
    await chrome.action.setBadgeBackgroundColor({ color: '#4B8B65' });
    await chrome.action.setBadgeText({ text: '•' });
  } else {
    await chrome.action.setBadgeText({ text: '' });
  }
}

/** Agenda ou cancela todos os alarmes de acordo com as configurações salvas. */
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

  // 1) Pausas em intervalo programado (1h, 2h ou 3h)
  if (settings.intervalMinutes > 0) {
    await chrome.alarms.create(ALARM_INTERVAL, {
      delayInMinutes: settings.intervalMinutes,
      periodInMinutes: settings.intervalMinutes,
    });
  }

  // 2) Verificação leve dos horários críticos (a cada 15 minutos)
  if (settings.criticalHoursEnabled && settings.criticalTimes.length > 0) {
    await chrome.alarms.create(ALARM_CRITICAL_CHECK, {
      delayInMinutes: 1,
      periodInMinutes: 15,
    });
  }

  const current = await getMoraryState();
  await updateActionBadge(current.companionState);
}

/** Transita o estado do companheiro, atualiza o badge e agenda retorno suave ao neutro. */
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

/** Envia um convite gentil via notificação nativa do navegador. */
async function triggerGentleInvite(reason: 'interval' | 'critical' | 'test'): Promise<void> {
  const settings = await getSettings();

  // Respeita modo silencioso e horário de Não Perturbe (exceto quando é teste manual).
  if (reason !== 'test') {
    if (settings.quietMode) return;
    if (isInDndWindow(new Date(), settings.dndStart, settings.dndEnd)) return;
  }

  await setCompanionState('invite', 90);

  const message = pickRandom(INVITE_MESSAGES[reason]);
  await chrome.notifications.create(NOTIFICATION_ID, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icon/128.png'),
    title: 'Morary · Um momento para você',
    message,
    priority: 0,
    buttons: [
      { title: 'Fazer uma pausa' },
      { title: 'Agora não (depois)' },
    ],
  });
}

/** Checa se já entramos em algum dos horários críticos de hoje (janela de até 25 min). */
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

    // Dispara uma única vez por dia dentro de uma janela gentil de 0 a 25 minutos após o horário.
    if (diff >= 0 && diff <= 25 && state.lastCriticalDateBySlot[slot] !== todayKey) {
      await saveMoraryState({
        lastCriticalDateBySlot: { [slot]: todayKey },
      });
      await triggerGentleInvite('critical');
      break;
    }
  }
}

/**
 * Tenta abrir o Side Panel na janela ativa; se o navegador bloquear por falta
 * de user gesture (comum em cliques de notificação), abre uma janela compacta
 * dedicada ao `sidepanel.html` como fallback seguro.
 */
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
    // Fallback logo abaixo
  }

  await chrome.windows.create({
    url: chrome.runtime.getURL('sidepanel.html'),
    type: 'popup',
    width: 420,
    height: 680,
  });
}

export default defineBackground(() => {
  // Ao instalar ou atualizar a extensão
  chrome.runtime.onInstalled.addListener(() => {
    void rescheduleAlarms();
  });

  // Ao abrir o navegador novamente
  chrome.runtime.onStartup.addListener(() => {
    void rescheduleAlarms();
  });

  // Quando um alarme programado dispara
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_INTERVAL) {
      void triggerGentleInvite('interval');
    } else if (alarm.name === ALARM_CRITICAL_CHECK) {
      void checkCriticalHours();
    } else if (alarm.name === ALARM_STATE_RESET) {
      void (async () => {
        const settings = await getSettings();
        if (!settings.quietMode) {
          await setCompanionState('neutral');
        }
      })();
    }
  });

  // Cliques nos botões da notificação gentil
  chrome.notifications.onButtonClicked.addListener((notificationId, buttonIndex) => {
    if (notificationId !== NOTIFICATION_ID) return;
    void chrome.notifications.clear(NOTIFICATION_ID);

    if (buttonIndex === 0) {
      // "Fazer uma pausa"
      void setCompanionState('neutral');
      void openPauseSurface();
    } else if (buttonIndex === 1) {
      // "Agora não (depois)" — sem culpa, sem cobrança
      void setCompanionState('silent', 120);
    }
  });

  // Clique no corpo da notificação abre o espaço de pausa
  chrome.notifications.onClicked.addListener((notificationId) => {
    if (notificationId !== NOTIFICATION_ID) return;
    void chrome.notifications.clear(NOTIFICATION_ID);
    void setCompanionState('neutral');
    void openPauseSurface();
  });

  // Atalho de teclado global (Alt+Shift+M)
  // Chamamos `chrome.sidePanel.open` sincronamente com `tab.windowId` para preservar
  // o "user gesture" exigido pelo Chrome.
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

  // Mensagens enviadas pelo Popup ou Side Panel
  chrome.runtime.onMessage.addListener((message: RuntimeMessage) => {
    if (!message || typeof message !== 'object' || !('type' in message)) return;

    if (message.type === 'RESCHEDULE_ALARMS') {
      void rescheduleAlarms();
    } else if (message.type === 'SET_COMPANION_STATE') {
      void setCompanionState(message.state, message.autoResetMinutes);
    } else if (message.type === 'TEST_INVITE') {
      void triggerGentleInvite('test');
    }
  });
});
