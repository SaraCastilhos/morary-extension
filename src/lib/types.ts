/**
 * Tipos centrais e constantes de domínio do Morary.
 */

export type CompanionState = 'neutral' | 'invite' | 'relaxed' | 'silent';

export type MoodLevel = 1 | 2 | 3 | 4 | 5;

export type ThemeMode = 'system' | 'light' | 'dark';

export type SoundPresetId =
  | 'rain'
  | 'brown'
  | 'breeze'
  | 'harmonic'
  | 'fireplace'
  | 'ocean';

export type PauseChimeId = 'bell' | 'kalimba' | 'harp' | 'bird' | 'none';

export type BreathingCycles = 3 | 5 | 8;

export type SoundTimerMinutes = 0 | 5 | 15 | 30;

export interface SoundState {
  isPlaying: boolean;
  preset: SoundPresetId;
  /** Volume linear de 0 a 1. */
  volume: number;
  timerMinutes: SoundTimerMinutes;
  /** Timestamp em ms quando o timer deve encerrar o som (ou null se livre). */
  timerEndsAt: number | null;
}

export interface JournalEntry {
  id: string;
  timestamp: number;
  prompt?: string;
  text?: string;
  /** ID do Blob salvo no IndexedDB (áudios não vão para o chrome.storage). */
  audioId?: string;
  audioDurationSec?: number;
  /** Timestamp em ms quando foi movido para a lixeira (recuperável por 7 dias). */
  deletedAt?: number;
  /** Timestamp em ms da última edição do texto. */
  updatedAt?: number;
}

export interface MoodEntry {
  id: string;
  timestamp: number;
  /** Data local no formato YYYY-MM-DD para agrupar o gráfico semanal. */
  dateKey: string;
  level: MoodLevel;
  /** Intensidade emocional de 1 (leve) a 5 (intenso). */
  intensity: number;
  note?: string;
  /** Timestamp em ms quando foi movido para a lixeira (recuperável por 7 dias). */
  deletedAt?: number;
  /** Timestamp em ms da última edição da nota. */
  updatedAt?: number;
}

export type BreathingPattern = '4-4-6' | '4-4-4-4';

export interface MorarySettings {
  theme: ThemeMode;
  /** 0 desativa os lembretes por intervalo. */
  intervalMinutes: 0 | 60 | 120 | 180;
  criticalHoursEnabled: boolean;
  /** Horários no formato HH:mm (ex.: ['18:00', '21:00']). */
  criticalTimes: string[];
  /** Modo silencioso global: sem convites nem interrupções. */
  quietMode: boolean;
  /** Início do horário de Não Perturbe (HH:mm). */
  dndStart: string;
  /** Fim do horário de Não Perturbe (HH:mm). */
  dndEnd: string;
  /** Som curtinho e gentil ao enviar um convite de pausa. */
  pauseChime: PauseChimeId;
  breathingPattern: BreathingPattern;
  /** Quantidade de ciclos no exercício de respiração (3, 5 ou 8). */
  breathingCycles: BreathingCycles;
  /** Guia sonoro sutil na respiração para fazer de olhos fechados. */
  breathingSoundEnabled: boolean;
}

export interface MoraryState {
  companionState: CompanionState;
  companionUpdatedAt: number;
  pausesCompleted: number;
  lastPauseAt: number | null;
  /** Evita disparar o mesmo horário crítico mais de uma vez no mesmo dia. */
  lastCriticalDateBySlot: Record<string, string>;
  /** Indica se a pessoa já passou pelas boas-vindas iniciais. */
  onboardingDone: boolean;
  /** Timestamp em ms até quando os avisos estão em soneca ("Agora não"). */
  snoozeUntil: number | null;
}

export interface CompanionMeta {
  emoji: string;
  label: string;
  description: string;
  badgeText: string;
}

/**
 * Copy acolhedor e natural — sem frases robóticas ou que soem artificiais.
 */
export const COMPANION_META: Record<CompanionState, CompanionMeta> = {
  neutral: {
    emoji: '🌿',
    label: 'Por aqui',
    description: 'Quando quiser respirar um pouco, é só abrir.',
    badgeText: 'Por aqui, no seu ritmo',
  },
  invite: {
    emoji: '✨',
    label: 'Convite',
    description: 'Só um minutinho longe da correria, se der agora.',
    badgeText: 'Que tal uma pausa rápida?',
  },
  relaxed: {
    emoji: '😌',
    label: 'Mais leve',
    description: 'Fique à vontade para voltar ao seu dia sem pressa.',
    badgeText: 'Que bom tirar esse tempo',
  },
  silent: {
    emoji: '🤍',
    label: 'Quietinho',
    description: 'Sem avisos por enquanto. Sempre existe o depois.',
    badgeText: 'Tudo bem ficar quieto',
  },
};

export interface MoodOption {
  level: MoodLevel;
  emoji: string;
  label: string;
  shortLabel: string;
  barValue: number;
}

export const MOOD_OPTIONS: MoodOption[] = [
  { level: 1, emoji: '😰', label: 'Muito ansioso', shortLabel: 'Ansioso', barValue: 20 },
  { level: 2, emoji: '😟', label: 'Preocupado', shortLabel: 'Tenso', barValue: 40 },
  { level: 3, emoji: '😐', label: 'Neutro', shortLabel: 'Neutro', barValue: 60 },
  { level: 4, emoji: '🙂', label: 'Bem', shortLabel: 'Bem', barValue: 80 },
  { level: 5, emoji: '😊', label: 'Muito bem', shortLabel: 'Ótimo', barValue: 100 },
];

export const DEFAULT_SETTINGS: MorarySettings = {
  theme: 'system',
  intervalMinutes: 180,
  criticalHoursEnabled: true,
  criticalTimes: ['18:00', '21:00'],
  quietMode: false,
  dndStart: '23:00',
  dndEnd: '08:00',
  pauseChime: 'bell',
  breathingPattern: '4-4-6',
  breathingCycles: 3,
  breathingSoundEnabled: true,
};

export const DEFAULT_STATE: MoraryState = {
  companionState: 'neutral',
  companionUpdatedAt: Date.now(),
  pausesCompleted: 0,
  lastPauseAt: null,
  lastCriticalDateBySlot: {},
  onboardingDone: false,
  snoozeUntil: null,
};

export const DEFAULT_SOUND_STATE: SoundState = {
  isPlaying: false,
  preset: 'rain',
  volume: 0.45,
  timerMinutes: 15,
  timerEndsAt: null,
};

/** Mensagens tipadas trocadas entre Popup/SidePanel e o Background Service Worker. */
export type RuntimeMessage =
  | { type: 'RESCHEDULE_ALARMS' }
  | { type: 'SET_COMPANION_STATE'; state: CompanionState; autoResetMinutes?: number }
  | { type: 'SNOOZE_INVITES'; minutes: number }
  | { type: 'RESUME_INVITES' }
  | { type: 'TEST_INVITE' }
  | { type: 'PLAY_CHIME'; chime: PauseChimeId }
  | { type: 'OFFSCREEN_READY' }
  | {
      type: 'SOUND_PLAY';
      preset: SoundPresetId;
      volume: number;
      timerMinutes: SoundTimerMinutes;
    }
  | { type: 'SOUND_STOP' }
  | { type: 'SOUND_SET_VOLUME'; volume: number };

/** Mensagens enviadas exclusivamente do Background para o Offscreen Document. */
export type OffscreenMessage =
  | { target: 'offscreen'; type: 'OFFSCREEN_PLAY'; preset: SoundPresetId; volume: number }
  | { target: 'offscreen'; type: 'OFFSCREEN_STOP' }
  | { target: 'offscreen'; type: 'OFFSCREEN_VOLUME'; volume: number }
  | {
      target: 'offscreen';
      type: 'OFFSCREEN_CHIME';
      chime: Exclude<PauseChimeId, 'none'>;
      volume: number;
    };
