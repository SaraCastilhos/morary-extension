import { useEffect, useState } from 'react';
import { PanelRightOpen, Sparkles } from 'lucide-react';
import { CompanionAvatar } from '@/components/CompanionAvatar';
import {
  addMoodEntry,
  getMoraryState,
  sendRuntimeMessage,
  STORAGE_KEYS,
} from '@/lib/storage';
import {
  COMPANION_META,
  MOOD_OPTIONS,
  type CompanionState,
  type MoodLevel,
  type MoraryState,
} from '@/lib/types';

/**
 * Popup do Morary (check-in rápido de 5 segundos).
 *
 * Detalhe técnico importante de Manifest V3:
 * - O `chrome.sidePanel.open({ windowId })` precisa ser chamado de forma
 *   SÍNCRONA dentro do clique do usuário (`onClick`), sem `await` antes.
 * - Por isso buscamos o `windowId` atual logo ao montar o componente.
 */
export default function App() {
  const [companionState, setCompanionState] = useState<CompanionState>('neutral');
  const [currentWindowId, setCurrentWindowId] = useState<number | null>(null);
  const [selectedMood, setSelectedMood] = useState<MoodLevel | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    void getMoraryState().then((state) => {
      setCompanionState(state.companionState);
    });

    void chrome.windows.getCurrent().then((win) => {
      if (win.id !== undefined) {
        setCurrentWindowId(win.id);
      }
    });

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      const stateChange = changes[STORAGE_KEYS.state];
      if (stateChange?.newValue) {
        setCompanionState((stateChange.newValue as MoraryState).companionState);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  const meta = COMPANION_META[companionState];

  const handleOpenSidePanel = () => {
    if (currentWindowId !== null && chrome.sidePanel?.open) {
      void chrome.sidePanel.open({ windowId: currentWindowId });
      window.close();
      return;
    }

    void chrome.windows.create({
      url: chrome.runtime.getURL('sidepanel.html'),
      type: 'popup',
      width: 420,
      height: 680,
    });
    window.close();
  };

  const handleQuickMood = async (level: MoodLevel) => {
    setSelectedMood(level);
    await addMoodEntry({ level, intensity: 3 });
    setCompanionState('relaxed');
    setFeedback('Registro salvo localmente. Obrigado por olhar para você.');
    await sendRuntimeMessage({
      type: 'SET_COMPANION_STATE',
      state: 'relaxed',
      autoResetMinutes: 120,
    });
  };

  const handleLater = async () => {
    setCompanionState('silent');
    setFeedback('Tudo bem. Sempre existe o "depois".');
    await sendRuntimeMessage({
      type: 'SET_COMPANION_STATE',
      state: 'silent',
      autoResetMinutes: 120,
    });
  };

  return (
    <main
      className="w-[340px] p-5 text-[var(--foreground)]"
      style={{
        background:
          'linear-gradient(180deg, hsl(40, 40%, 97%) 0%, hsl(40, 33%, 98%) 100%)',
      }}
    >
      {/* Topo discreto com estado atual */}
      <div className="mb-3 flex items-center justify-between">
        <span className="font-display text-lg font-semibold tracking-tight">
          Morary
        </span>
        <span
          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
          style={{
            backgroundColor:
              companionState === 'invite'
                ? 'hsla(145, 25%, 72%, 0.25)'
                : 'var(--card)',
            color:
              companionState === 'invite'
                ? 'var(--sage-deep)'
                : 'var(--muted-foreground)',
          }}
        >
          <span>{meta.emoji}</span>
          <span>{meta.label}</span>
        </span>
      </div>

      {/* Companheiro central */}
      <div className="flex flex-col items-center py-2 text-center animate-fade-up">
        <CompanionAvatar state={companionState} size="md" />
        <h1 className="mt-3 font-display text-xl font-semibold">
          {meta.badgeText}
        </h1>
        <p className="mt-1 max-w-[260px] text-xs text-[var(--muted-foreground)]">
          {meta.description}
        </p>
      </div>

      {/* Check-in rápido de humor */}
      <section
        className="mt-4 rounded-2xl border p-3.5"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <p className="mb-2.5 text-center text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted-foreground)]">
          Como você se sente agora?
        </p>
        <div className="flex items-center justify-between gap-1">
          {MOOD_OPTIONS.map((option) => {
            const isActive = selectedMood === option.level;
            return (
              <button
                key={option.level}
                type="button"
                onClick={() => void handleQuickMood(option.level)}
                title={option.label}
                aria-label={option.label}
                className="flex h-11 w-11 items-center justify-center rounded-full text-xl transition-all duration-200 hover:scale-105"
                style={{
                  backgroundColor: isActive
                    ? 'hsla(145, 22%, 72%, 0.35)'
                    : 'transparent',
                  boxShadow: isActive
                    ? '0 0 0 2px hsla(145, 25%, 35%, 0.35)'
                    : 'none',
                }}
              >
                {option.emoji}
              </button>
            );
          })}
        </div>

        {feedback && (
          <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--sage-deep)] animate-fade-up">
            <Sparkles className="h-3 w-3 shrink-0" />
            <span>{feedback}</span>
          </p>
        )}
      </section>

      {/* Ações principais */}
      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={handleOpenSidePanel}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition-opacity hover:opacity-92"
          style={{
            backgroundColor: 'var(--primary)',
            color: 'var(--primary-foreground)',
          }}
        >
          <PanelRightOpen className="h-4 w-4" />
          <span>Abrir espaço de pausa</span>
        </button>

        <button
          type="button"
          onClick={() => void handleLater()}
          className="w-full rounded-full py-1.5 text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
        >
          Agora não (depois)
        </button>
      </div>

      {/* Dica de atalho */}
      <p className="mt-3 text-center text-[10px] text-[var(--muted-foreground)]">
        Atalho rápido:{' '}
        <kbd className="rounded border bg-[var(--card)] px-1.5 py-0.5 font-mono text-[10px]">
          Alt+Shift+M
        </kbd>
      </p>
    </main>
  );
}
