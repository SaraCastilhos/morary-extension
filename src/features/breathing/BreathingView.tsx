import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Pause, Play, RefreshCw, RotateCcw } from 'lucide-react';
import { CompanionAvatar } from '@/components/CompanionAvatar';
import { pickRandom, REFLECTIONS } from '@/data/reflections';
import {
  getMoraryState,
  getSettings,
  saveMoraryState,
  saveSettings,
  sendRuntimeMessage,
} from '@/lib/storage';
import type { BreathingPattern, CompanionState } from '@/lib/types';

interface Phase {
  label: string;
  hint: string;
  seconds: number;
  targetScale: number;
}

const PATTERNS: Record<
  BreathingPattern,
  { title: string; whenToUse: string; explanation: string; phases: Phase[] }
> = {
  '4-4-6': {
    title: 'Acalmar (4-4-6)',
    whenToUse: 'Ansiedade e mente acelerada',
    explanation:
      'Soltar o ar por mais tempo (6s) sinaliza ao corpo para desacelerar e aliviar a tensão.',
    phases: [
      { label: 'Inspire', hint: 'Pelo nariz, sem forçar', seconds: 4, targetScale: 1.24 },
      { label: 'Segure', hint: 'Acolha o ar com leveza', seconds: 4, targetScale: 1.24 },
      { label: 'Solte', hint: 'Devagar, relaxando os ombros', seconds: 6, targetScale: 0.92 },
    ],
  },
  '4-4-4-4': {
    title: 'Equilibrar (Quadrada)',
    whenToUse: 'Sobrecarga e retomada de foco',
    explanation:
      'Quatro tempos iguais (4s) trazem ritmo estável, presença e clareza mental.',
    phases: [
      { label: 'Inspire', hint: 'Encha o peito suavemente', seconds: 4, targetScale: 1.22 },
      { label: 'Segure', hint: 'Pausa serena', seconds: 4, targetScale: 1.22 },
      { label: 'Solte', hint: 'Esvazie devagar', seconds: 4, targetScale: 0.92 },
      { label: 'Descanse', hint: 'Silêncio antes de recomeçar', seconds: 4, targetScale: 0.92 },
    ],
  },
};

const TOTAL_CYCLES = 3;

interface BreathingViewProps {
  companionState: CompanionState;
  onGoToMood: () => void;
}

export function BreathingView({ companionState, onGoToMood }: BreathingViewProps) {
  const [pattern, setPattern] = useState<BreathingPattern>('4-4-6');
  const [isRunning, setIsRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [cycle, setCycle] = useState(1);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PATTERNS['4-4-6'].phases[0].seconds);
  const [reflection, setReflection] = useState(() => pickRandom(REFLECTIONS));

  const phases = useMemo(() => PATTERNS[pattern].phases, [pattern]);
  const currentPhase = phases[phaseIndex];
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    void getSettings().then((settings) => {
      setPattern(settings.breathingPattern);
      setSecondsLeft(PATTERNS[settings.breathingPattern].phases[0].seconds);
    });
  }, []);

  useEffect(() => {
    if (!isRunning) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;

        const nextPhaseIdx = phaseIndex + 1;
        if (nextPhaseIdx < phases.length) {
          setPhaseIndex(nextPhaseIdx);
          return phases[nextPhaseIdx].seconds;
        }

        if (cycle < TOTAL_CYCLES) {
          setCycle((c) => c + 1);
          setPhaseIndex(0);
          return phases[0].seconds;
        }

        // Fim dos 3 ciclos: celebração gentil e estado "Relaxado"
        setIsRunning(false);
        setCompleted(true);
        void (async () => {
          const state = await getMoraryState();
          await saveMoraryState({
            pausesCompleted: state.pausesCompleted + 1,
            lastPauseAt: Date.now(),
            companionState: 'relaxed',
            companionUpdatedAt: Date.now(),
          });
          await sendRuntimeMessage({
            type: 'SET_COMPANION_STATE',
            state: 'relaxed',
            autoResetMinutes: 120,
          });
        })();

        return 0;
      });
    }, 1000);

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isRunning, phaseIndex, cycle, phases]);

  const handleSelectPattern = async (next: BreathingPattern) => {
    setIsRunning(false);
    setCompleted(false);
    setPattern(next);
    setCycle(1);
    setPhaseIndex(0);
    setSecondsLeft(PATTERNS[next].phases[0].seconds);

    const current = await getSettings();
    await saveSettings({ ...current, breathingPattern: next });
  };

  const handleStartOrToggle = () => {
    if (completed) {
      handleReset();
      setIsRunning(true);
      return;
    }
    setIsRunning((prev) => !prev);
  };

  const handleReset = () => {
    setIsRunning(false);
    setCompleted(false);
    setCycle(1);
    setPhaseIndex(0);
    setSecondsLeft(phases[0].seconds);
  };

  const avatarScale = isRunning ? currentPhase.targetScale : completed ? 1.06 : 1;

  return (
    <div className="flex flex-col gap-4 animate-fade-up">
      {/* Seletor de ritmo + explicação clara */}
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-2">
          {(['4-4-6', '4-4-4-4'] as BreathingPattern[]).map((key) => {
            const active = pattern === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => void handleSelectPattern(key)}
                className="rounded-xl border px-3 py-2.5 text-left transition-all"
                style={{
                  backgroundColor: active
                    ? 'hsla(145, 22%, 72%, 0.22)'
                    : 'var(--card)',
                  borderColor: active ? 'var(--primary)' : 'var(--border)',
                }}
              >
                <div className="text-xs font-semibold text-[var(--foreground)]">
                  {PATTERNS[key].title}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-[var(--muted-foreground)]">
                  {PATTERNS[key].whenToUse}
                </div>
              </button>
            );
          })}
        </div>

        {/* Explicação do ritmo escolhido e sequência visual das fases */}
        <div
          className="rounded-2xl border px-3.5 py-3"
          style={{ backgroundColor: 'var(--card)' }}
        >
          <p className="text-[11px] leading-relaxed text-[var(--muted-foreground)]">
            {PATTERNS[pattern].explanation}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {phases.map((phase, idx) => {
              const isActivePhase = isRunning && idx === phaseIndex;
              return (
                <div key={`${pattern}-${phase.label}`} className="flex items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-all"
                    style={{
                      backgroundColor: isActivePhase
                        ? 'var(--primary)'
                        : 'var(--background)',
                      borderColor: isActivePhase ? 'var(--primary)' : 'var(--border)',
                      color: isActivePhase
                        ? 'var(--primary-foreground)'
                        : 'var(--foreground)',
                    }}
                  >
                    <span>{phase.label}</span>
                    <span
                      className={
                        isActivePhase
                          ? 'opacity-90'
                          : 'text-[var(--muted-foreground)]'
                      }
                    >
                      {phase.seconds}s
                    </span>
                  </span>
                  {idx < phases.length - 1 && (
                    <span
                      className="text-[10px] text-[var(--muted-foreground)]"
                      aria-hidden="true"
                    >
                      →
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Área principal da respiração */}
      <section
        className="flex flex-col items-center rounded-3xl border px-5 py-7 text-center"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <div className="relative flex h-44 w-44 items-center justify-center">
          {/* Halo circular que expande e contrai junto com a respiração */}
          <div
            className="absolute h-36 w-36 rounded-full"
            style={{
              background:
                'radial-gradient(circle, hsla(145, 25%, 72%, 0.32) 0%, hsla(145, 25%, 72%, 0.06) 70%, transparent 100%)',
              transform: `scale(${avatarScale})`,
              transition: isRunning
                ? `transform ${currentPhase.seconds * 1000}ms cubic-bezier(0.4, 0, 0.2, 1)`
                : 'transform 600ms ease-out',
            }}
            aria-hidden="true"
          />
          <CompanionAvatar
            state={completed ? 'relaxed' : companionState}
            size="lg"
            breathScale={isRunning ? avatarScale : undefined}
            breathDurationMs={currentPhase.seconds * 1000}
          />
        </div>

        {completed ? (
          <div className="mt-3 flex flex-col items-center animate-fade-up">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[hsla(145,25%,72%,0.25)] px-3 py-1 text-xs font-medium text-[var(--sage-deep)]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Pausa concluída
            </span>
            <h2 className="mt-2 font-display text-2xl font-semibold">
              Muito bem.
            </h2>
            <p className="mt-1 max-w-[260px] text-xs text-[var(--muted-foreground)]">
              Você dedicou um instante só para você. Que tal notar como seu corpo está agora?
            </p>
            <button
              type="button"
              onClick={onGoToMood}
              className="mt-4 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--muted)]"
              style={{ backgroundColor: 'var(--background)' }}
            >
              Registrar como me sinto
            </button>
          </div>
        ) : (
          <div className="mt-3">
            <div className="font-display text-2xl font-semibold text-[var(--foreground)]">
              {isRunning ? currentPhase.label : 'Pronto quando você quiser'}
            </div>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {isRunning
                ? `${currentPhase.hint} · Ciclo ${cycle} de ${TOTAL_CYCLES}`
                : `${TOTAL_CYCLES} ciclos tranquilos · cerca de ${
                    Math.round(
                      (phases.reduce((sum, p) => sum + p.seconds, 0) * TOTAL_CYCLES) / 10,
                    ) * 10
                  } segundos`}
            </p>
            {isRunning && (
              <div className="mt-3 font-display text-4xl font-bold tabular-nums text-[var(--primary)]">
                {secondsLeft}
              </div>
            )}
          </div>
        )}

        {/* Controles */}
        <div className="mt-5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleStartOrToggle}
            className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium transition-opacity hover:opacity-92"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'var(--primary-foreground)',
            }}
          >
            {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>
              {isRunning ? 'Pausar' : completed ? 'Respirar de novo' : 'Começar pausa'}
            </span>
          </button>

          {(isRunning || phaseIndex > 0 || cycle > 1) && (
            <button
              type="button"
              onClick={handleReset}
              title="Reiniciar"
              aria-label="Reiniciar exercício"
              className="flex h-10 w-10 items-center justify-center rounded-full border text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              style={{ backgroundColor: 'var(--background)' }}
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
        </div>
      </section>

      {/* Reflexão leve do momento */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'hsla(20, 60%, 85%, 0.18)' }}
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-[0.09em] text-[var(--peach-deep)]">
            Reflexão leve
          </span>
          <button
            type="button"
            onClick={() => setReflection((curr) => pickRandom(REFLECTIONS, curr))}
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--background)] hover:text-[var(--foreground)]"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Outra</span>
          </button>
        </div>
        <p className="text-sm leading-relaxed text-[var(--foreground)]">
          “{reflection}”
        </p>
      </section>
    </div>
  );
}
