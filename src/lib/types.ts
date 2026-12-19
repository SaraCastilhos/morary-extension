/**
 * Tipos centrais e constantes de domínio do Morary.
 */

export type CompanionState = 'neutral' | 'invite' | 'relaxed' | 'silent';

export type MoodLevel = 1 | 2 | 3 | 4 | 5;

export interface MoodEntry {
  id: string;
  timestamp: number;
  /** Data local no formato YYYY-MM-DD para agrupar o gráfico semanal. */
  dateKey: string;
  level: MoodLevel;
  /** Intensidade emocional de 1 (leve) a 5 (intenso). */
  intensity: number;
  note?: string;
}

export type BreathingPattern = '4-4-6' | '4-4-4-4';

export interface MorarySettings {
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
  breathingPattern: BreathingPattern;
}

export interface MoraryState {
  companionState: CompanionState;
  companionUpdatedAt: number;
  pausesCompleted: number;
  lastPauseAt: number | null;
  /** Evita disparar o mesmo horário crítico mais de uma vez no mesmo dia. */
  lastCriticalDateBySlot: Record<string, string>;
}

export interface CompanionMeta {
  emoji: string;
  label: string;
  description: string;
  badgeText: string;
}

export const COMPANION_META: Record<CompanionState, CompanionMeta> = {
  neutral: {
    emoji: '🌿',
    label: 'Neutro',
    description: 'Presente e discreto, acompanhando seu ritmo.',
    badgeText: 'Por aqui com calma',
  },
  invite: {
    emoji: '✨',
    label: 'Convite',
    description: 'Um lembrete gentil de que vale fazer uma pequena pausa.',
    badgeText: 'Que tal uma pausa?',
  },
  relaxed: {
    emoji: '😌',
    label: 'Relaxado',
    description: 'Sinal suave após um momento de autocuidado.',
    badgeText: 'Obrigado por se cuidar',
  },
  silent: {
    emoji: '🤍',
    label: 'Silencioso',
    description: 'Quieto, sem cobranças. Sempre existe o "depois".',
    badgeText: 'Sem pressa, no seu tempo',
  },
};

export interface MoodOption {
  level: MoodLevel;
  emoji: string;
  label: string;
  /** Porcentagem visual para a barra do gráfico semanal. */
  barValue: number;
}

export const MOOD_OPTIONS: MoodOption[] = [
  { level: 1, emoji: '😰', label: 'Muito ansioso', barValue: 20 },
  { level: 2, emoji: '😟', label: 'Preocupado', barValue: 40 },
  { level: 3, emoji: '😐', label: 'Neutro', barValue: 60 },
  { level: 4, emoji: '🙂', label: 'Bem', barValue: 80 },
  { level: 5, emoji: '😊', label: 'Muito bem', barValue: 100 },
];

export const DEFAULT_SETTINGS: MorarySettings = {
  intervalMinutes: 180,
  criticalHoursEnabled: true,
  criticalTimes: ['18:00', '21:00'],
  quietMode: false,
  dndStart: '23:00',
  dndEnd: '08:00',
  breathingPattern: '4-4-6',
};

export const DEFAULT_STATE: MoraryState = {
  companionState: 'neutral',
  companionUpdatedAt: Date.now(),
  pausesCompleted: 0,
  lastPauseAt: null,
  lastCriticalDateBySlot: {},
};

/** Mensagens tipadas trocadas entre Popup/SidePanel e o Background Service Worker. */
export type RuntimeMessage =
  | { type: 'RESCHEDULE_ALARMS' }
  | { type: 'SET_COMPANION_STATE'; state: CompanionState; autoResetMinutes?: number }
  | { type: 'TEST_INVITE' };
