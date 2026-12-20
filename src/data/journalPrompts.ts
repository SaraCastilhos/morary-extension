import type { SoundPresetId } from '@/lib/types';

/** Perguntas gentis e opcionais para ajudar quando dá branco na hora de escrever. */
export const JOURNAL_PROMPTS: string[] = [
  'O que está ocupando mais espaço na sua cabeça agora?',
  'Como o seu corpo está se sentindo hoje?',
  'Teve algo hoje — mesmo bem pequeno — que te deixou mais tranquilo?',
  'Do que você acha que mais precisa neste resto de dia?',
  'Se pudesse tirar um peso das costas agora, qual seria?',
  'O que você diria para alguém querido que estivesse passando pelo mesmo que você?',
  'Que parte do dia te cansou mais?',
  'O que pode esperar até amanhã?',
];

export interface SoundPresetMeta {
  id: SoundPresetId;
  emoji: string;
  title: string;
  description: string;
}

export const SOUND_PRESETS: SoundPresetMeta[] = [
  {
    id: 'rain',
    emoji: '🌧️',
    title: 'Chuva calma',
    description: 'Gravação real de chuva constante e suave.',
  },
  {
    id: 'brown',
    emoji: '🪵',
    title: 'Ruído marrom',
    description: 'Som grave, contínuo e aveludado — ótimo para acalmar a mente.',
  },
  {
    id: 'breeze',
    emoji: '🍃',
    title: 'Brisa na natureza',
    description: 'Vento leve nas árvores com passarinhos ao fundo.',
  },
  {
    id: 'harmonic',
    emoji: '🌙',
    title: 'Fundo noturno',
    description: 'Acorde musical suave e quentinho para o fim do dia.',
  },
];
