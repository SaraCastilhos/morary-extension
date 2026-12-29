import { useEffect, useState } from 'react';
import { Keyboard, ShieldCheck } from 'lucide-react';
import { CompanionAvatar } from '@/components/CompanionAvatar';
import {
  getSettings,
  saveMoraryState,
  saveSettings,
  sendRuntimeMessage,
} from '@/lib/storage';
import type { MorarySettings } from '@/lib/types';

const INTERVAL_OPTIONS: Array<{ value: MorarySettings['intervalMinutes']; label: string }> = [
  { value: 0, label: 'Desligado' },
  { value: 60, label: '1h' },
  { value: 120, label: '2h' },
  { value: 180, label: '3h' },
];

interface OnboardingViewProps {
  compact?: boolean;
  onComplete: () => void;
}

/**
 * Boas-vindas leve exibida uma única vez na primeira abertura.
 * Apresenta a privacidade local, o atalho rápido e deixa escolher o ritmo das pausas.
 */
export function OnboardingView({ compact = false, onComplete }: OnboardingViewProps) {
  const [intervalMinutes, setIntervalMinutes] =
    useState<MorarySettings['intervalMinutes']>(180);

  useEffect(() => {
    void getSettings().then((settings) => {
      setIntervalMinutes(settings.intervalMinutes);
    });
  }, []);

  const finish = async (saveInterval: boolean) => {
    if (saveInterval) {
      const latest = await getSettings();
      await saveSettings({ ...latest, intervalMinutes });
      await sendRuntimeMessage({ type: 'RESCHEDULE_ALARMS' });
    }
    await saveMoraryState({ onboardingDone: true });
    onComplete();
  };

  return (
    <main
      className={`flex flex-col items-center justify-center text-center text-[var(--foreground)] ${
        compact ? 'w-[340px] p-5' : 'min-h-screen p-6'
      }`}
      style={{ background: 'var(--surface-gradient)' }}
    >
      <section
        className={`w-full rounded-3xl border animate-fade-up ${
          compact ? 'p-4' : 'max-w-[380px] p-6'
        }`}
        style={{ backgroundColor: 'var(--card)' }}
      >
        <div className="flex justify-center">
          <CompanionAvatar state="invite" size={compact ? 'md' : 'lg'} />
        </div>

        <h1 className={`mt-3 font-display font-semibold ${compact ? 'text-xl' : 'text-2xl'}`}>
          Oi, eu sou o Morary
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted-foreground)]">
          Um espaço calmo para respirar, ouvir sons tranquilos e anotar como você está —
          sem metas rígidas nem cobranças.
        </p>

        <div className="mt-4 flex flex-col gap-2 text-left">
          <div
            className="flex items-start gap-2.5 rounded-2xl border px-3 py-2.5"
            style={{ backgroundColor: 'var(--tint-sage)' }}
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
            <p className="text-[11px] leading-snug text-[var(--foreground)]">
              <strong>100% local e privado.</strong> Sem conta, sem servidores e sem ler
              os sites que você visita.
            </p>
          </div>

          <div
            className="flex items-center gap-2.5 rounded-2xl border px-3 py-2.5"
            style={{ backgroundColor: 'var(--background)' }}
          >
            <Keyboard className="h-4 w-4 shrink-0 text-[var(--peach-deep)]" />
            <p className="text-[11px] text-[var(--muted-foreground)]">
              Atalho rápido:{' '}
              <kbd
                className="rounded border px-1.5 py-0.5 font-mono text-[10px] text-[var(--foreground)]"
                style={{ backgroundColor: 'var(--card)' }}
              >
                Alt+Shift+M
              </kbd>
            </p>
          </div>
        </div>

        <div className="mt-4 text-left">
          <p className="mb-1.5 text-[11px] font-medium text-[var(--foreground)]">
            De quanto em quanto tempo prefere um convite de pausa?
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {INTERVAL_OPTIONS.map((option) => {
              const active = intervalMinutes === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setIntervalMinutes(option.value)}
                  className="rounded-xl border py-1.5 text-xs font-medium transition-all"
                  style={{
                    backgroundColor: active ? 'var(--primary)' : 'var(--background)',
                    color: active ? 'var(--primary-foreground)' : 'var(--foreground)',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => void finish(true)}
            className="w-full rounded-full px-4 py-2.5 text-sm font-medium transition-opacity hover:opacity-92"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'var(--primary-foreground)',
            }}
          >
            Começar
          </button>

          <button
            type="button"
            onClick={() => void finish(false)}
            className="w-full rounded-full py-1.5 text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
          >
            Pular por agora
          </button>
        </div>
      </section>
    </main>
  );
}
