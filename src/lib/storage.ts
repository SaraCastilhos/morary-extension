import {
  DEFAULT_SETTINGS,
  DEFAULT_STATE,
  MOOD_OPTIONS,
  type MoodEntry,
  type MoodLevel,
  type MorarySettings,
  type MoraryState,
  type RuntimeMessage,
} from './types';

/**
 * Camada de persistência Local-First usando `chrome.storage.local`.
 *
 * Por que `chrome.storage.local` e não `localStorage`?
 * - Service Workers do Manifest V3 NÃO têm acesso a `window.localStorage`.
 * - `chrome.storage.local` é compartilhado entre Background, Popup e Side Panel.
 * - Possui evento `onChanged`, permitindo manter todas as telas sincronizadas.
 * - Todos os dados ficam 100% no dispositivo do usuário (nenhum servidor externo).
 */

const STORAGE_KEYS = {
  settings: 'morary_settings',
  state: 'morary_state',
  moodEntries: 'morary_mood_entries',
} as const;

export function formatDateKey(timestamp: number = Date.now()): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function getSettings(): Promise<MorarySettings> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
  const stored = result[STORAGE_KEYS.settings] as Partial<MorarySettings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
}

export async function saveSettings(settings: MorarySettings): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.settings]: settings });
}

export async function getMoraryState(): Promise<MoraryState> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.state);
  const stored = result[STORAGE_KEYS.state] as Partial<MoraryState> | undefined;
  return {
    ...DEFAULT_STATE,
    ...(stored ?? {}),
    lastCriticalDateBySlot: {
      ...(stored?.lastCriticalDateBySlot ?? {}),
    },
  };
}

export async function saveMoraryState(patch: Partial<MoraryState>): Promise<MoraryState> {
  const current = await getMoraryState();
  const next: MoraryState = {
    ...current,
    ...patch,
    lastCriticalDateBySlot: {
      ...current.lastCriticalDateBySlot,
      ...(patch.lastCriticalDateBySlot ?? {}),
    },
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.state]: next });
  return next;
}

export async function getMoodEntries(): Promise<MoodEntry[]> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.moodEntries);
  const entries = result[STORAGE_KEYS.moodEntries] as MoodEntry[] | undefined;
  return Array.isArray(entries) ? entries : [];
}

export async function addMoodEntry(input: {
  level: MoodLevel;
  intensity?: number;
  note?: string;
}): Promise<MoodEntry> {
  const now = Date.now();
  const trimmedNote = input.note?.trim();
  const entry: MoodEntry = {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: now,
    dateKey: formatDateKey(now),
    level: input.level,
    intensity: input.intensity ?? 3,
    ...(trimmedNote ? { note: trimmedNote } : {}),
  };

  const entries = await getMoodEntries();
  // Mantém os registros mais recentes primeiro (limite generoso de 500 registros).
  const nextEntries = [entry, ...entries].slice(0, 500);
  await chrome.storage.local.set({ [STORAGE_KEYS.moodEntries]: nextEntries });
  return entry;
}

export async function exportAllData(): Promise<string> {
  const [settings, state, moodEntries] = await Promise.all([
    getSettings(),
    getMoraryState(),
    getMoodEntries(),
  ]);

  return JSON.stringify(
    {
      app: 'Morary — Bem-Estar Emocional',
      exportedAt: new Date().toISOString(),
      version: '0.1.0',
      settings,
      state,
      moodEntries,
    },
    null,
    2,
  );
}

export async function clearAllData(): Promise<void> {
  await chrome.storage.local.clear();
  await chrome.storage.local.set({
    [STORAGE_KEYS.settings]: DEFAULT_SETTINGS,
    [STORAGE_KEYS.state]: { ...DEFAULT_STATE, companionUpdatedAt: Date.now() },
    [STORAGE_KEYS.moodEntries]: [],
  });
}

/** Helper seguro para enviar mensagens ao Service Worker. */
export async function sendRuntimeMessage(message: RuntimeMessage): Promise<void> {
  try {
    await chrome.runtime.sendMessage(message);
  } catch {
    // Em alguns instantes de recarregamento em dev o listener pode ainda estar subindo.
  }
}

export interface WeeklyDayBar {
  dateKey: string;
  dayLabel: string;
  isToday: boolean;
  /** Média visual de 0 a 100 para preencher a barra. */
  value: number;
  count: number;
  averageLevel: number | null;
}

const SHORT_WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function buildWeeklyChart(entries: MoodEntry[]): WeeklyDayBar[] {
  const grouped = new Map<string, MoodEntry[]>();
  for (const entry of entries) {
    const list = grouped.get(entry.dateKey) ?? [];
    list.push(entry);
    grouped.set(entry.dateKey, list);
  }

  const bars: WeeklyDayBar[] = [];
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const dateKey = formatDateKey(d.getTime());
    const dayEntries = grouped.get(dateKey) ?? [];

    if (dayEntries.length === 0) {
      bars.push({
        dateKey,
        dayLabel: SHORT_WEEKDAYS[d.getDay()],
        isToday: offset === 0,
        value: 0,
        count: 0,
        averageLevel: null,
      });
      continue;
    }

    const avgLevel =
      dayEntries.reduce((sum, item) => sum + item.level, 0) / dayEntries.length;
    const barOption = MOOD_OPTIONS.find((m) => m.level === Math.round(avgLevel));
    const value = Math.round(((avgLevel - 1) / 4) * 80 + 20);

    bars.push({
      dateKey,
      dayLabel: SHORT_WEEKDAYS[d.getDay()],
      isToday: offset === 0,
      value: barOption ? value : 50,
      count: dayEntries.length,
      averageLevel: Number(avgLevel.toFixed(1)),
    });
  }

  return bars;
}

/**
 * Gera um insight leve, acolhedor e 100% local (sem IA externa nem tom clínico).
 */
export function buildGentleInsight(entries: MoodEntry[]): string {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recent = entries.filter((e) => e.timestamp >= sevenDaysAgo);

  if (recent.length === 0) {
    return 'Quando você registrar seu humor, os padrões suaves da semana aparecerão aqui — sem pressa.';
  }

  if (recent.length < 3) {
    return 'Você começou a observar como se sente. Com mais alguns registros, o Morary mostra pequenos padrões da sua rotina.';
  }

  const tenseEntries = recent.filter((e) => e.level <= 2);
  if (tenseEntries.length >= 2) {
    const lateTense = tenseEntries.filter((e) => new Date(e.timestamp).getHours() >= 17);
    if (lateTense.length / tenseEntries.length >= 0.6) {
      return 'Nos últimos dias, você sentiu mais tensão no fim da tarde ou à noite. Pausas curtas nesse período podem ajudar.';
    }
    const avgTension = tenseEntries.length / recent.length;
    if (avgTension >= 0.5) {
      return 'A semana parece ter trazido alguns momentos mais pesados. Lembre-se de ir no seu ritmo — sempre existe o "depois".';
    }
  }

  const avg = recent.reduce((sum, e) => sum + e.level, 0) / recent.length;
  if (avg >= 3.8) {
    return 'Sua semana tem mostrado bons momentos de equilíbrio. Continue honrando as pausas que te fazem bem.';
  }

  return `Você fez ${recent.length} registros nos últimos 7 dias. Observar como se sente já é um cuidado gentil consigo.`;
}

export { STORAGE_KEYS };
