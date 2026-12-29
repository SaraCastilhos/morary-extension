import type { CompanionState } from '@/lib/types';

interface CompanionAvatarProps {
  state: CompanionState;
  size?: 'sm' | 'md' | 'lg';
  /** Quando definido (exercício de respiração), controla a escala manualmente. */
  breathScale?: number;
  breathDurationMs?: number;
}

const SIZE_CLASSES = {
  sm: 'w-10 h-10',
  md: 'w-20 h-20',
  lg: 'w-28 h-28',
} as const;

const GLOW_STYLES: Record<CompanionState, string> = {
  neutral: 'var(--glow-neutral)',
  invite: 'var(--glow-invite)',
  relaxed: 'var(--glow-relaxed)',
  silent: 'var(--glow-silent)',
};

const AVATAR_SRC: Record<CompanionState, string> = {
  neutral: '/companion/morary.png',
  invite: '/companion/invite.png',
  relaxed: '/companion/relaxed.png',
  silent: '/companion/silent.png',
};

const AVATAR_ALT: Record<CompanionState, string> = {
  neutral: 'Companheiro Morary — Por aqui',
  invite: 'Companheiro Morary — Convite para pausa',
  relaxed: 'Companheiro Morary — Mais leve',
  silent: 'Companheiro Morary — Quietinho',
};

/**
 * Representação visual do companheiro Morary nos 4 estados simbólicos:
 * - Neutro: respiração suave
 * - Convite: leve pulso + aura verde sage
 * - Relaxado: brilho acolhedor quente (peach)
 * - Silencioso: quieto e suave, sem cobranças
 */
export function CompanionAvatar({
  state,
  size = 'md',
  breathScale,
  breathDurationMs = 4000,
}: CompanionAvatarProps) {
  const isManualBreath = breathScale !== undefined;

  const animationClass = isManualBreath
    ? ''
    : state === 'invite'
      ? 'animate-float'
      : state === 'neutral' || state === 'relaxed'
        ? 'animate-breathe'
        : 'opacity-85';

  const glowClass = !isManualBreath && state === 'invite' ? 'animate-pulse-soft' : '';

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full ${SIZE_CLASSES[size]} ${glowClass}`}
      aria-label={AVATAR_ALT[state]}
    >
      <div
        className="absolute inset-0 rounded-full blur-xl transition-colors duration-700"
        style={{ backgroundColor: GLOW_STYLES[state], transform: 'scale(1.15)' }}
        aria-hidden="true"
      />
      <img
        src={AVATAR_SRC[state]}
        alt={AVATAR_ALT[state]}
        className={`relative z-10 h-full w-full select-none object-contain ${animationClass}`}
        style={
          isManualBreath
            ? {
                transform: `scale(${breathScale})`,
                transition: `transform ${breathDurationMs}ms cubic-bezier(0.4, 0, 0.2, 1)`,
              }
            : undefined
        }
        draggable={false}
      />
    </div>
  );
}
