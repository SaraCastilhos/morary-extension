import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, RotateCcw } from 'lucide-react';
import { CompanionAvatar } from '@/components/CompanionAvatar';
import {
  getMoraryState,
  saveMoraryState,
  sendRuntimeMessage,
} from '@/lib/storage';
import type { CompanionState } from '@/lib/types';

interface GroundingStep {
  count: number;
  emoji: string;
  title: string;
  hint: string;
}

const STEPS: GroundingStep[] = [
  {
    count: 5,
    emoji: '👀',
    title: '5 coisas que você vê agora',
    hint: 'Olhe devagar ao redor. Uma cor, uma sombra, um objeto simples na mesa.',
  },
  {
    count: 4,
    emoji: '✋',
    title: '4 coisas que consegue sentir no tato',
    hint: 'Os pés no chão, a roupa na pele, a temperatura da mão ou da cadeira.',
  },
  {
    count: 3,
    emoji: '👂',
    title: '3 sons ao seu redor',
    hint: 'Perto ou longe: o ventilador, a rua lá fora, sua própria respiração.',
  },
  {
    count: 2,
    emoji: '🌬️',
    title: '2 cheiros que você nota (ou lembra)',
    hint: 'Café, sabonete, chuva, ou até o cheiro leve do próprio ambiente.',
  },
  {
    count: 1,
    emoji: '🤍',
    title: '1 coisa boa ou neutra no seu corpo',
    hint: 'Pode ser só os ombros um pouco mais soltos, ou o ar entrando sem pressa.',
  },
];

interface GroundingViewProps {
  companionState: CompanionState;
  onGoToMood: () => void;
}

export function GroundingView({ companionState, onGoToMood }: GroundingViewProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [checked, setChecked] = useState<boolean[]>(
    () => Array(STEPS[0].count).fill(false),
  );
  const [done, setDone] = useState(false);

  const step = STEPS[stepIndex];
  const checkedCount = checked.filter(Boolean).length;

  const toggleDot = (idx: number) => {
    setChecked((prev) => prev.map((value, i) => (i === idx ? !value : value)));
  };

  const goToStep = (nextIndex: number) => {
    setStepIndex(nextIndex);
    setChecked(Array(STEPS[nextIndex].count).fill(false));
  };

  const handleNext = () => {
    if (stepIndex < STEPS.length - 1) {
      goToStep(stepIndex + 1);
      return;
    }

    setDone(true);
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
  };

  const handleRestart = () => {
    setDone(false);
    goToStep(0);
  };

  if (done) {
    return (
      <section
        className="flex flex-col items-center rounded-3xl border px-5 py-8 text-center animate-fade-up"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <CompanionAvatar state="relaxed" size="lg" />
        <span
          className="mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[var(--sage-deep)]"
          style={{ backgroundColor: 'var(--tint-sage)' }}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Voltou pro presente
        </span>
        <h2 className="mt-2 font-display text-2xl font-semibold">
          Respira devagar.
        </h2>
        <p className="mt-1.5 max-w-[260px] text-xs leading-relaxed text-[var(--muted-foreground)]">
          Você está aqui, agora, e já deu um passo para acalmar o corpo. Se quiser,
          anota como está se sentindo.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onGoToMood}
            className="rounded-full px-5 py-2 text-xs font-medium transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'var(--primary-foreground)',
            }}
          >
            Registrar humor
          </button>
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
            style={{ backgroundColor: 'var(--background)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Fazer de novo</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4 animate-fade-up">
      <div
        className="rounded-2xl border px-3.5 py-3"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <p className="text-[11px] leading-relaxed text-[var(--muted-foreground)]">
          A técnica <strong className="text-[var(--foreground)]">5-4-3-2-1</strong>{' '}
          ajuda quando a cabeça acelera demais. Vá notando cada sentido sem pressa e
          toque nas bolinhas se quiser marcar.
        </p>
      </div>

      <section
        className="flex flex-col items-center rounded-3xl border px-5 py-6 text-center"
        style={{ backgroundColor: 'var(--card)' }}
      >
        {/* Progresso discreto */}
        <div className="mb-4 flex items-center gap-1.5">
          {STEPS.map((s, idx) => (
            <span
              key={s.count}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{
                width: idx === stepIndex ? '24px' : '8px',
                backgroundColor:
                  idx <= stepIndex ? 'var(--primary)' : 'var(--border)',
              }}
            />
          ))}
        </div>

        <span className="text-3xl leading-none" aria-hidden="true">
          {step.emoji}
        </span>

        <h2 className="mt-3 font-display text-xl font-semibold">
          {step.title}
        </h2>
        <p className="mt-1.5 max-w-[280px] text-xs leading-relaxed text-[var(--muted-foreground)]">
          {step.hint}
        </p>

        {/* Bolinhas clicáveis opcionais */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {checked.map((isChecked, idx) => (
            <button
              key={`${step.count}-${idx}`}
              type="button"
              onClick={() => toggleDot(idx)}
              aria-label={`Marcar item ${idx + 1} de ${step.count}`}
              aria-pressed={isChecked}
              className="flex h-10 w-10 items-center justify-center rounded-full border transition-all"
              style={{
                backgroundColor: isChecked
                  ? 'var(--primary)'
                  : 'var(--background)',
                borderColor: isChecked ? 'var(--primary)' : 'var(--border)',
                color: isChecked
                  ? 'var(--primary-foreground)'
                  : 'var(--muted-foreground)',
                transform: isChecked ? 'scale(1.06)' : 'scale(1)',
              }}
            >
              {isChecked ? (
                <Check className="h-4 w-4" />
              ) : (
                <span className="text-xs font-medium">{idx + 1}</span>
              )}
            </button>
          ))}
        </div>

        <p className="mt-3 text-[10px] text-[var(--muted-foreground)]">
          {checkedCount} de {step.count} · pode avançar quando sentir vontade
        </p>

        {/* Navegação entre etapas */}
        <div className="mt-5 flex w-full items-center justify-between gap-2">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => goToStep(stepIndex - 1)}
            className="inline-flex items-center gap-1 rounded-full border px-3.5 py-2 text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-35"
            style={{ backgroundColor: 'var(--background)' }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar</span>
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-medium transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'var(--primary-foreground)',
            }}
          >
            <span>{stepIndex === STEPS.length - 1 ? 'Concluir' : 'Próximo'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      <div className="flex justify-center pt-1 opacity-90">
        <CompanionAvatar state={companionState} size="sm" />
      </div>
    </div>
  );
}
