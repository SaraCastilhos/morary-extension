import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CompanionAvatar } from '@/components/CompanionAvatar';
import { pickRandom, REFLECTIONS } from '@/data/reflections';
import { BreathingSoundCue, type BreathingCuePhase } from '@/lib/breathingAudio';
import {
  getMoraryState,
  getSettings,
  saveMoraryState,
  saveSettings,
  sendRuntimeMessage,
} from '@/lib/storage';
import type {
  BreathingCycles,
  BreathingPattern,
  CompanionState,
} from '@/lib/types';

interface Phase {
  label: string;
  hint: string;
  cue: BreathingCuePhase;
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
      { label: 'Inspire', hint: 'Pelo nariz, sem forçar', cue: 'inhale', seconds: 4, targetScale: 1.24 },
      { label: 'Segure', hint: 'Acolha o ar com leveza', cue: 'hold', seconds: 4, targetScale: 1.24 },
      { label: 'Solte', hint: 'Devagar, relaxando os ombros', cue: 'exhale', seconds: 6, targetScale: 0.92 },
    ],
  },
  '4-4-4-4': {
    title: 'Equilibrar (Quadrada)',
    whenToUse: 'Sobrecarga e retomada de foco',
    explanation:
      'Quatro tempos iguais (4s) trazem ritmo estável, presença e clareza mental.',
    phases: [
      { label: 'Inspire', hint: 'Encha o peito suavemente', cue: 'inhale', seconds: 4, targetScale: 1.22 },
      { label: 'Segure', hint: 'Pausa serena', cue: 'hold', seconds: 4, targetScale: 1.22 },
      { label: 'Solte', hint: 'Esvazie devagar', cue: 'exhale', seconds: 4, targetScale: 0.92 },
      { label: 'Descanse', hint: 'Silêncio antes de recomeçar', cue: 'rest', seconds: 4, targetScale: 0.92 },
    ],
  },
};

const CYCLE_OPTIONS: Array<{ value: BreathingCycles; label: string; approx: string }> = [
  { value: 3, label: 'Curta', approx: '~45s' },
  { value: 5, label: 'Média', approx: '~1m15' },
  { value: 8, label: 'Longa', approx: '~2 min' },
];

interface BreathingViewProps {
  companionState: CompanionState;
  onGoToMood: () => void;
}

export function BreathingView({ companionState, onGoToMood }: BreathingViewProps) {
  const [pattern, setPattern] = useState<BreathingPattern>('4-4-6');
  const [totalCycles, setTotalCycles] = useState<BreathingCycles>(3);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [cycle, setCycle] = useState(1);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PATTERNS['4-4-6'].phases[0].seconds);
  const [reflection, setReflection] = useState(() => pickRandom(REFLECTIONS));

  const phases = useMemo(() => PATTERNS[pattern].phases, [pattern]);
  const currentPhase = phases[phaseIndex];
  const timerRef = useRef<number | null>(null);
  const soundRef = useRef<BreathingSoundCue | null>(null);
  const soundEnabledRef = useRef(true);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    soundRef.current = new BreathingSoundCue();
    void getSettings().then((settings) => {
      setPattern(settings.breathingPattern);
      setTotalCycles(settings.breathingCycles ?? 3);
      setSoundEnabled(settings.breathingSoundEnabled ?? true);
      setSecondsLeft(PATTERNS[settings.breathingPattern].phases[0].seconds);
    });
    return () => {
      soundRef.current?.dispose();
      soundRef.current = null;
    };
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
          if (soundEnabledRef.current) {
            soundRef.current?.playPhase(phases[nextPhaseIdx].cue);
          }
          return phases[nextPhaseIdx].seconds;
        }

        if (cycle < totalCycles) {
          setCycle((c) => c + 1);
          setPhaseIndex(0);
          if (soundEnabledRef.current) {
            soundRef.current?.playPhase(phases[0].cue);
          }
          return phases[0].seconds;
        }

        // Fim dos ciclos: celebração gentil, sino suave e estado "Mais leve"
        setIsRunning(false);
        setCompleted(true);
        if (soundEnabledRef.current) {
          soundRef.current?.playComplete();
        }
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
  }, [isRunning, phaseIndex, cycle, phases, totalCycles]);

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

  const handleSelectCycles = async (next: BreathingCycles) => {
    setIsRunning(false);
    setCompleted(false);
    setTotalCycles(next);
    setCycle(1);
    setPhaseIndex(0);
    setSecondsLeft(phases[0].seconds);

    const current = await getSettings();
    await saveSettings({ ...current, breathingCycles: next });
  };

  const handleToggleSound = async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    const current = await getSettings();
    await saveSettings({ ...current, breathingSoundEnabled: next });
  };

  const handleStartOrToggle = () => {
    if (completed) {
      handleReset();
      setIsRunning(true);
      if (soundEnabledRef.current) {
        soundRef.current?.playPhase(phases[0].cue);
      }
      return;
    }
    const willRun = !isRunning;
    setIsRunning(willRun);
    if (willRun && soundEnabledRef.current) {
      soundRef.current?.playPhase(phases[phaseIndex].cue);
    }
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
                  backgroundColor: active ? 'var(--tint-sage)' : 'var(--card)',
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

        {/* Seletor de duração + guia sonoro para fazer de olhos fechados */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {CYCLE_OPTIONS.map((option) => {
              const active = totalCycles === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => void handleSelectCycles(option.value)}
                  className="rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all"
                  style={{
                    backgroundColor: active ? 'var(--primary)' : 'var(--card)',
                    color: active ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                  }}
                >
                  {option.label}{' '}
                  <span className="opacity-80">{option.approx}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void handleToggleSound()}
            aria-pressed={soundEnabled}
            title={
              soundEnabled
                ? 'Silenciar guia sonoro'
                : 'Ativar guia sonoro para olhos fechados'
            }
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors"
            style={{
              backgroundColor: soundEnabled ? 'var(--tint-sage)' : 'var(--card)',
              borderColor: soundEnabled ? 'var(--primary)' : 'var(--border)',
              color: soundEnabled ? 'var(--primary)' : 'var(--muted-foreground)',
            }}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span>{soundEnabled ? 'Guia ativo' : 'Sem som'}</span>
          </button>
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
                'radial-gradient(circle, var(--glow-neutral) 0%, transparent 72%)',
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
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[var(--sage-deep)]"
              style={{ backgroundColor: 'var(--tint-sage)' }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Pausa feita
            </span>
            <h2 className="mt-2 font-display text-2xl font-semibold">
              Pronto.
            </h2>
            <p className="mt-1 max-w-[260px] text-xs text-[var(--muted-foreground)]">
              Que bom que você parou um pouquinho. Quer anotar como está se sentindo agora?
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
                ? `${currentPhase.hint} · Ciclo ${cycle} de ${totalCycles}`
                : `${totalCycles} ciclos tranquilos · cerca de ${
                    Math.round(
                      (phases.reduce((sum, p) => sum + p.seconds, 0) * totalCycles) / 10,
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
        style={{ backgroundColor: 'var(--tint-peach)' }}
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
