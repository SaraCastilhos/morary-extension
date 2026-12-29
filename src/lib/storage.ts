import { clearAllAudioBlobs, deleteAudioBlob } from './audioDb';
import {
  DEFAULT_SETTINGS,
  DEFAULT_SOUND_STATE,
  DEFAULT_STATE,
  MOOD_OPTIONS,
  type JournalEntry,
  type MoodEntry,
  type MoodLevel,
  type MorarySettings,
  type MoraryState,
  type RuntimeMessage,
  type SoundState,
} from './types';

/**
 * Camada de persistência Local-First usando `chrome.storage.local`.
 *
 * - Service Workers do Manifest V3 NÃO têm acesso a `window.localStorage`.
 * - `chrome.storage.local` é compartilhado entre Background, Popup e Side Panel.
 * - O evento `onChanged` mantém todas as telas sincronizadas em tempo real.
 * - Todos os dados ficam 100% no computador do usuário.
 */

const STORAGE_KEYS = {
  settings: 'morary_settings',
  state: 'morary_state',
  moodEntries: 'morary_mood_entries',
  soundState: 'morary_sound_state',
  journalEntries: 'morary_journal_entries',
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

export async function getSoundState(): Promise<SoundState> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.soundState);
  const stored = result[STORAGE_KEYS.soundState] as Partial<SoundState> | undefined;
  return { ...DEFAULT_SOUND_STATE, ...(stored ?? {}) };
}

export async function saveSoundState(patch: Partial<SoundState>): Promise<SoundState> {
  const current = await getSoundState();
  const next: SoundState = { ...current, ...patch };
  await chrome.storage.local.set({ [STORAGE_KEYS.soundState]: next });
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
  const nextEntries = [entry, ...entries].slice(0, 500);
  await chrome.storage.local.set({ [STORAGE_KEYS.moodEntries]: nextEntries });
  return entry;
}

export async function getJournalEntries(): Promise<JournalEntry[]> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.journalEntries);
  const entries = result[STORAGE_KEYS.journalEntries] as JournalEntry[] | undefined;
  return Array.isArray(entries) ? entries : [];
}

export async function addJournalEntry(input: {
  prompt?: string;
  text?: string;
  audioId?: string;
  audioDurationSec?: number;
}): Promise<JournalEntry> {
  const trimmedText = input.text?.trim();
  const entry: JournalEntry = {
    id: `j-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    ...(input.prompt ? { prompt: input.prompt } : {}),
    ...(trimmedText ? { text: trimmedText } : {}),
    ...(input.audioId ? { audioId: input.audioId } : {}),
    ...(input.audioDurationSec !== undefined
      ? { audioDurationSec: input.audioDurationSec }
      : {}),
  };

  const entries = await getJournalEntries();
  const nextEntries = [entry, ...entries].slice(0, 300);
  await chrome.storage.local.set({ [STORAGE_KEYS.journalEntries]: nextEntries });
  return entry;
}

export async function updateJournalEntryText(
  entryId: string,
  text: string,
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;
  const entries = await getJournalEntries();
  const updatedAt = Date.now();
  const next = entries.map((item) =>
    item.id === entryId ? { ...item, text: trimmed, updatedAt } : item,
  );
  await chrome.storage.local.set({ [STORAGE_KEYS.journalEntries]: next });
}

export async function updateMoodEntryNote(
  entryId: string,
  note: string,
): Promise<void> {
  const trimmed = note.trim();
  const entries = await getMoodEntries();
  const updatedAt = Date.now();
  const next = entries.map((item) => {
    if (item.id !== entryId) return item;
    if (trimmed) {
      return { ...item, note: trimmed, updatedAt };
    }
    const { note: _removed, ...rest } = item;
    return { ...rest, updatedAt };
  });
  await chrome.storage.local.set({ [STORAGE_KEYS.moodEntries]: next });
}

export async function moveMoodEntryToTrash(entryId: string): Promise<void> {
  const entries = await getMoodEntries();
  const deletedAt = Date.now();
  const next = entries.map((item) =>
    item.id === entryId ? { ...item, deletedAt } : item,
  );
  await chrome.storage.local.set({ [STORAGE_KEYS.moodEntries]: next });
}

export async function restoreMoodEntry(entryId: string): Promise<void> {
  const entries = await getMoodEntries();
  const next = entries.map((item) => {
    if (item.id !== entryId) return item;
    const { deletedAt: _removed, ...rest } = item;
    return rest;
  });
  await chrome.storage.local.set({ [STORAGE_KEYS.moodEntries]: next });
}

export async function permanentlyDeleteMoodEntry(entryId: string): Promise<void> {
  const entries = await getMoodEntries();
  const next = entries.filter((item) => item.id !== entryId);
  await chrome.storage.local.set({ [STORAGE_KEYS.moodEntries]: next });
}

export async function purgeExpiredMoodTrashEntries(): Promise<MoodEntry[]> {
  const entries = await getMoodEntries();
  const now = Date.now();
  const surviving = entries.filter(
    (entry) => entry.deletedAt === undefined || now - entry.deletedAt < TRASH_RETENTION_MS,
  );

  if (surviving.length === entries.length) return entries;

  await chrome.storage.local.set({ [STORAGE_KEYS.moodEntries]: surviving });
  return surviving;
}

export const TRASH_RETENTION_DAYS = 7;
const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export async function moveJournalEntryToTrash(entryId: string): Promise<void> {
  const entries = await getJournalEntries();
  const deletedAt = Date.now();
  const next = entries.map((item) =>
    item.id === entryId ? { ...item, deletedAt } : item,
  );
  await chrome.storage.local.set({ [STORAGE_KEYS.journalEntries]: next });
}

export async function restoreJournalEntry(entryId: string): Promise<void> {
  const entries = await getJournalEntries();
  const next = entries.map((item) => {
    if (item.id !== entryId) return item;
    const { deletedAt: _removed, ...rest } = item;
    return rest;
  });
  await chrome.storage.local.set({ [STORAGE_KEYS.journalEntries]: next });
}

export async function permanentlyDeleteJournalEntry(entry: JournalEntry): Promise<void> {
  if (entry.audioId) {
    try {
      await deleteAudioBlob(entry.audioId);
    } catch {
      // Se o áudio já tiver sido removido, seguimos apagando o metadado.
    }
  }
  const entries = await getJournalEntries();
  const next = entries.filter((item) => item.id !== entry.id);
  await chrome.storage.local.set({ [STORAGE_KEYS.journalEntries]: next });
}

export async function purgeExpiredTrashEntries(): Promise<JournalEntry[]> {
  const entries = await getJournalEntries();
  const now = Date.now();
  const expired: JournalEntry[] = [];
  const surviving: JournalEntry[] = [];

  for (const entry of entries) {
    if (entry.deletedAt !== undefined && now - entry.deletedAt >= TRASH_RETENTION_MS) {
      expired.push(entry);
    } else {
      surviving.push(entry);
    }
  }

  if (expired.length === 0) return entries;

  for (const entry of expired) {
    if (entry.audioId) {
      try {
        await deleteAudioBlob(entry.audioId);
      } catch {
        // Se o áudio já tiver sido removido, seguimos limpando o metadado.
      }
    }
  }

  await chrome.storage.local.set({ [STORAGE_KEYS.journalEntries]: surviving });
  return surviving;
}

export async function exportAllData(): Promise<string> {
  const [settings, state, moodEntries, journalEntries] = await Promise.all([
    getSettings(),
    getMoraryState(),
    getMoodEntries(),
    getJournalEntries(),
  ]);

  return JSON.stringify(
    {
      app: 'Morary — Bem-Estar Emocional',
      exportedAt: new Date().toISOString(),
      version: chrome.runtime.getManifest().version,
      note: 'Áudios gravados ficam guardados separadamente no IndexedDB deste navegador por privacidade e tamanho.',
      settings,
      state,
      moodEntries: moodEntries.filter((entry) => !entry.deletedAt),
      journalEntries: journalEntries.filter((entry) => !entry.deletedAt),
    },
    null,
    2,
  );
}

export async function clearAllData(): Promise<void> {
  await clearAllAudioBlobs().catch(() => {});
  await chrome.storage.local.clear();
  await chrome.storage.local.set({
    [STORAGE_KEYS.settings]: DEFAULT_SETTINGS,
    [STORAGE_KEYS.state]: { ...DEFAULT_STATE, companionUpdatedAt: Date.now() },
    [STORAGE_KEYS.soundState]: DEFAULT_SOUND_STATE,
    [STORAGE_KEYS.moodEntries]: [],
    [STORAGE_KEYS.journalEntries]: [],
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
 * Gera uma observação gentil e humana 100% local (sem IA externa nem tom clínico).
 */
export function buildGentleInsight(entries: MoodEntry[]): string {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recent = entries.filter((e) => e.timestamp >= sevenDaysAgo);

  if (recent.length === 0) {
    return 'Aos poucos, conforme você for anotando como se sente, sua semana vai aparecendo aqui.';
  }

  if (recent.length < 3) {
    return 'Bom começo. Com mais alguns registros, dá para notar melhor os dias mais leves e os mais corridos.';
  }

  const tenseEntries = recent.filter((e) => e.level <= 2);
  if (tenseEntries.length >= 2) {
    const lateTense = tenseEntries.filter((e) => new Date(e.timestamp).getHours() >= 17);
    if (lateTense.length / tenseEntries.length >= 0.6) {
      return 'Parece que o fim da tarde e a noite têm pesado mais. Uma pausa curta nessa hora pode ajudar.';
    }
    if (tenseEntries.length / recent.length >= 0.5) {
      return 'A semana trouxe uns momentos mais pesados. Vá no seu tempo — não precisa dar conta de tudo agora.';
    }
  }

  const avg = recent.reduce((sum, e) => sum + e.level, 0) / recent.length;
  if (avg >= 3.8) {
    return 'Sua semana tem tido bons respiros. Vale continuar reservando esses pequenos momentos para você.';
  }

  return `Foram ${recent.length} registros nos últimos 7 dias. Parar um pouco para se perceber já conta muito.`;
}

export { STORAGE_KEYS };
