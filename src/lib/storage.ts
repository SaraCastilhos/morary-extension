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

export interface ParsedBackup {
  moodEntries: MoodEntry[];
  journalEntries: JournalEntry[];
  settings?: Partial<MorarySettings>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Valida e higieniza um backup JSON exportado pelo Morary antes de mesclar.
 */
export function parseBackupJson(rawText: string): ParsedBackup {
  let data: unknown;
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error('Esse arquivo não parece ser um JSON válido.');
  }

  if (!isPlainObject(data)) {
    throw new Error('O conteúdo do arquivo não está no formato esperado pelo Morary.');
  }

  const rawMoods = Array.isArray(data.moodEntries) ? data.moodEntries : [];
  const rawJournals = Array.isArray(data.journalEntries) ? data.journalEntries : [];

  const moodEntries: MoodEntry[] = [];
  for (const item of rawMoods) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null;
    const timestamp = typeof item.timestamp === 'number' && Number.isFinite(item.timestamp) ? item.timestamp : null;
    const level = typeof item.level === 'number' && item.level >= 1 && item.level <= 5 ? Math.round(item.level) : null;
    const intensity =
      typeof item.intensity === 'number' && item.intensity >= 1 && item.intensity <= 5
        ? Math.round(item.intensity)
        : 3;

    if (!id || !timestamp || !level) continue;
    const dateKey =
      typeof item.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dateKey)
        ? item.dateKey
        : formatDateKey(timestamp);
    const note = typeof item.note === 'string' && item.note.trim() ? item.note.trim().slice(0, 240) : undefined;
    const updatedAt = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : undefined;

    moodEntries.push({
      id,
      timestamp,
      dateKey,
      level: level as MoodLevel,
      intensity,
      ...(note ? { note } : {}),
      ...(updatedAt ? { updatedAt } : {}),
    });
  }

  const journalEntries: JournalEntry[] = [];
  for (const item of rawJournals) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null;
    const timestamp = typeof item.timestamp === 'number' && Number.isFinite(item.timestamp) ? item.timestamp : null;
    const prompt = typeof item.prompt === 'string' && item.prompt.trim() ? item.prompt.trim() : undefined;
    const text = typeof item.text === 'string' && item.text.trim() ? item.text.trim().slice(0, 2000) : undefined;
    const audioId = typeof item.audioId === 'string' && item.audioId.trim() ? item.audioId.trim() : undefined;
    const audioDurationSec =
      typeof item.audioDurationSec === 'number' && Number.isFinite(item.audioDurationSec)
        ? item.audioDurationSec
        : undefined;
    const updatedAt = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : undefined;

    if (!id || !timestamp || (!text && !prompt && !audioId)) continue;

    journalEntries.push({
      id,
      timestamp,
      ...(prompt ? { prompt } : {}),
      ...(text ? { text } : {}),
      ...(audioId ? { audioId } : {}),
      ...(audioDurationSec !== undefined ? { audioDurationSec } : {}),
      ...(updatedAt ? { updatedAt } : {}),
    });
  }

  const settings = isPlainObject(data.settings)
    ? (data.settings as Partial<MorarySettings>)
    : undefined;

  if (moodEntries.length === 0 && journalEntries.length === 0 && !settings) {
    throw new Error('Não encontrei registros nem ajustes do Morary nesse arquivo.');
  }

  return { moodEntries, journalEntries, settings };
}

/**
 * Mescla registros do backup sem apagar o que já existe localmente (deduplica por ID).
 */
export async function importBackupData(
  parsed: ParsedBackup,
  options: { applySettings: boolean },
): Promise<{ addedMoods: number; addedJournals: number; appliedSettings: boolean }> {
  const [currentMoods, currentJournals, currentSettings] = await Promise.all([
    getMoodEntries(),
    getJournalEntries(),
    getSettings(),
  ]);

  const existingMoodIds = new Set(currentMoods.map((e) => e.id));
  const newMoods = parsed.moodEntries.filter((e) => !existingMoodIds.has(e.id));
  const mergedMoods = [...currentMoods, ...newMoods]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 500);

  const existingJournalIds = new Set(currentJournals.map((e) => e.id));
  const newJournals = parsed.journalEntries.filter((e) => !existingJournalIds.has(e.id));
  const mergedJournals = [...currentJournals, ...newJournals]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 300);

  const payload: Record<string, unknown> = {
    [STORAGE_KEYS.moodEntries]: mergedMoods,
    [STORAGE_KEYS.journalEntries]: mergedJournals,
  };

  let appliedSettings = false;
  if (options.applySettings && parsed.settings) {
    const allowedThemes = ['system', 'light', 'dark'];
    const allowedIntervals = [0, 60, 120, 180];
    const allowedPatterns = ['4-4-6', '4-4-4-4'];
    const allowedCycles = [3, 5, 8];
    const allowedChimes = ['bell', 'kalimba', 'harp', 'bird', 'none'];
    const s = parsed.settings;

    payload[STORAGE_KEYS.settings] = {
      ...DEFAULT_SETTINGS,
      ...currentSettings,
      ...(s.theme && allowedThemes.includes(s.theme) ? { theme: s.theme } : {}),
      ...(s.intervalMinutes !== undefined && allowedIntervals.includes(s.intervalMinutes)
        ? { intervalMinutes: s.intervalMinutes }
        : {}),
      ...(typeof s.criticalHoursEnabled === 'boolean'
        ? { criticalHoursEnabled: s.criticalHoursEnabled }
        : {}),
      ...(Array.isArray(s.criticalTimes)
        ? { criticalTimes: s.criticalTimes.filter((t): t is string => typeof t === 'string') }
        : {}),
      ...(typeof s.quietMode === 'boolean' ? { quietMode: s.quietMode } : {}),
      ...(typeof s.dndStart === 'string' ? { dndStart: s.dndStart } : {}),
      ...(typeof s.dndEnd === 'string' ? { dndEnd: s.dndEnd } : {}),
      ...(s.pauseChime && allowedChimes.includes(s.pauseChime)
        ? { pauseChime: s.pauseChime }
        : {}),
      ...(s.breathingPattern && allowedPatterns.includes(s.breathingPattern)
        ? { breathingPattern: s.breathingPattern }
        : {}),
      ...(s.breathingCycles !== undefined && allowedCycles.includes(s.breathingCycles)
        ? { breathingCycles: s.breathingCycles }
        : {}),
      ...(typeof s.breathingSoundEnabled === 'boolean'
        ? { breathingSoundEnabled: s.breathingSoundEnabled }
        : {}),
    };
    appliedSettings = true;
  }

  await chrome.storage.local.set(payload);
  return {
    addedMoods: newMoods.length,
    addedJournals: newJournals.length,
    appliedSettings,
  };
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
