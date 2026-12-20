import { useEffect, useState } from 'react';
import { Moon, PanelRightOpen, Sparkles, Sun, Volume2 } from 'lucide-react';
import { CompanionAvatar } from '@/components/CompanionAvatar';
import { SOUND_PRESETS } from '@/data/journalPrompts';
import {
  addMoodEntry,
  getMoraryState,
  getSoundState,
  sendRuntimeMessage,
  STORAGE_KEYS,
} from '@/lib/storage';
import { useTheme } from '@/lib/theme';
import {
  COMPANION_META,
  DEFAULT_SOUND_STATE,
  MOOD_OPTIONS,
  type CompanionState,
  type MoodLevel,
  type MoraryState,
  type SoundState,
} from '@/lib/types';

/**
 * Popup do Morary (check-in rápido).
 * `chrome.sidePanel.open({ windowId })` é chamado de forma síncrona no onClick.
 */
export default function App() {
  const { effectiveTheme, toggleTheme } = useTheme();
  const [companionState, setCompanionState] = useState<CompanionState>('neutral');
  const [soundState, setSoundState] = useState<SoundState>(DEFAULT_SOUND_STATE);
  const [currentWindowId, setCurrentWindowId] = useState<number | null>(null);
  const [selectedMood, setSelectedMood] = useState<MoodLevel | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    void getMoraryState().then((state) => {
      setCompanionState(state.companionState);
    });
    void getSoundState().then(setSoundState);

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
      if (changes[STORAGE_KEYS.state]?.newValue) {
        setCompanionState((changes[STORAGE_KEYS.state].newValue as MoraryState).companionState);
      }
      if (changes[STORAGE_KEYS.soundState]?.newValue) {
        setSoundState(changes[STORAGE_KEYS.soundState].newValue as SoundState);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  const meta = COMPANION_META[companionState];
  const playingPreset = SOUND_PRESETS.find((p) => p.id === soundState.preset);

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
      height: 700,
    });
    window.close();
  };

  const handleQuickMood = async (level: MoodLevel) => {
    setSelectedMood(level);
    await addMoodEntry({ level, intensity: 3 });
    setCompanionState('relaxed');
    setFeedback('Salvo por aqui. Obrigado por olhar para você.');
    await sendRuntimeMessage({
      type: 'SET_COMPANION_STATE',
      state: 'relaxed',
      autoResetMinutes: 120,
    });
  };

  const handleLater = async () => {
    setCompanionState('silent');
    setFeedback('Tudo bem. Sempre existe o depois.');
    await sendRuntimeMessage({
      type: 'SET_COMPANION_STATE',
      state: 'silent',
      autoResetMinutes: 120,
    });
  };

  return (
    <main
      className="w-[340px] p-5 text-[var(--foreground)]"
      style={{ background: 'var(--surface-gradient)' }}
    >
      {/* Topo discreto com estado e botão de tema */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="font-display text-lg font-semibold tracking-tight">
          Morary
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
            style={{
              backgroundColor:
                companionState === 'invite' ? 'var(--tint-sage)' : 'var(--card)',
              color:
                companionState === 'invite'
                  ? 'var(--sage-deep)'
                  : 'var(--muted-foreground)',
            }}
          >
            <span>{meta.emoji}</span>
            <span>{meta.label}</span>
          </span>

          <button
            type="button"
            onClick={() => void toggleTheme()}
            title={
              effectiveTheme === 'dark'
                ? 'Mudar para modo claro'
                : 'Mudar para modo escuro'
            }
            aria-label={
              effectiveTheme === 'dark'
                ? 'Mudar para modo claro'
                : 'Mudar para modo escuro'
            }
            className="flex h-7 w-7 items-center justify-center rounded-full border text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
            style={{ backgroundColor: 'var(--card)' }}
          >
            {effectiveTheme === 'dark' ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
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

      {/* Faixa rápida caso um som relaxante esteja tocando */}
      {soundState.isPlaying && playingPreset && (
        <div
          className="mt-3 flex items-center justify-between gap-2 rounded-full border px-3 py-1.5 text-[11px]"
          style={{ backgroundColor: 'var(--tint-sage)', borderColor: 'var(--primary)' }}
        >
          <span className="inline-flex items-center gap-1.5 text-[var(--foreground)]">
            <Volume2 className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>{playingPreset.title}</span>
          </span>
          <button
            type="button"
            onClick={() => void sendRuntimeMessage({ type: 'SOUND_STOP' })}
            className="rounded-full px-2 py-0.5 text-[10px] font-medium text-[var(--sage-deep)] hover:underline"
          >
            Pausar
          </button>
        </div>
      )}

      {/* Check-in rápido de humor */}
      <section
        className="mt-4 rounded-2xl border p-3.5"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <p className="mb-2.5 text-center text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted-foreground)]">
          Como você está agora?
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
                    ? 'var(--tint-sage-strong)'
                    : 'transparent',
                  boxShadow: isActive ? '0 0 0 2px var(--ring-sage)' : 'none',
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
        <kbd
          className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
          style={{ backgroundColor: 'var(--card)' }}
        >
          Alt+Shift+M
        </kbd>
      </p>
    </main>
  );
}
