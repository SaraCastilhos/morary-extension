import { useEffect, useState } from 'react';
import { Moon, PanelRightOpen, Play, Sparkles, Sun, Volume2 } from 'lucide-react';
import { CompanionAvatar } from '@/components/CompanionAvatar';
import { OnboardingView } from '@/components/OnboardingView';
import { SOUND_PRESETS } from '@/data/journalPrompts';
import {
  addMoodEntry,
  getMoraryState,
  getSettings,
  getSoundState,
  sendRuntimeMessage,
  STORAGE_KEYS,
} from '@/lib/storage';
import { useTheme } from '@/lib/theme';
import {
  COMPANION_META,
  DEFAULT_SOUND_STATE,
  DEFAULT_STATE,
  MOOD_OPTIONS,
  type MoodLevel,
  type MorarySettings,
  type MoraryState,
  type SoundState,
} from '@/lib/types';

/**
 * Popup do Morary (check-in rápido).
 * `chrome.sidePanel.open({ windowId })` é chamado de forma síncrona no onClick.
 */
export default function App() {
  const { effectiveTheme, toggleTheme } = useTheme();
  const [loaded, setLoaded] = useState(false);
  const [moraryState, setMoraryState] = useState<MoraryState>({
    ...DEFAULT_STATE,
    companionUpdatedAt: Date.now(),
  });
  const [quietMode, setQuietMode] = useState(false);
  const [soundState, setSoundState] = useState<SoundState>(DEFAULT_SOUND_STATE);
  const [currentWindowId, setCurrentWindowId] = useState<number | null>(null);
  const [selectedMood, setSelectedMood] = useState<MoodLevel | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([getMoraryState(), getSoundState(), getSettings()]).then(
      ([state, sound, settings]) => {
        setMoraryState(state);
        setSoundState(sound);
        setQuietMode(settings.quietMode);
        setLoaded(true);
      },
    );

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
        setMoraryState(changes[STORAGE_KEYS.state].newValue as MoraryState);
      }
      if (changes[STORAGE_KEYS.soundState]?.newValue) {
        setSoundState(changes[STORAGE_KEYS.soundState].newValue as SoundState);
      }
      if (changes[STORAGE_KEYS.settings]?.newValue) {
        setQuietMode(
          Boolean((changes[STORAGE_KEYS.settings].newValue as MorarySettings).quietMode),
        );
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  const companionState = moraryState.companionState;
  const meta = COMPANION_META[companionState];
  const activePreset =
    SOUND_PRESETS.find((p) => p.id === soundState.preset) ?? SOUND_PRESETS[0];
  const isSnoozed =
    !quietMode &&
    moraryState.snoozeUntil !== null &&
    moraryState.snoozeUntil > Date.now();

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
    setMoraryState((prev) => ({ ...prev, companionState: 'relaxed' }));
    setFeedback('Salvo por aqui. Obrigado por olhar para você.');
    await sendRuntimeMessage({
      type: 'SET_COMPANION_STATE',
      state: 'relaxed',
      autoResetMinutes: 120,
    });
  };

  const handleLater = async () => {
    const snoozeUntil = Date.now() + 120 * 60 * 1000;
    setMoraryState((prev) => ({ ...prev, companionState: 'silent', snoozeUntil }));
    setFeedback('Tudo bem. Avisos pausados por 2h.');
    await sendRuntimeMessage({
      type: 'SNOOZE_INVITES',
      minutes: 120,
    });
  };

  const handleResumeInvites = async () => {
    setMoraryState((prev) => ({ ...prev, companionState: 'neutral', snoozeUntil: null }));
    setFeedback('Avisos retomados no seu ritmo.');
    await sendRuntimeMessage({ type: 'RESUME_INVITES' });
  };

  const handleToggleQuickSound = async () => {
    if (soundState.isPlaying) {
      setSoundState((prev) => ({ ...prev, isPlaying: false, timerEndsAt: null }));
      await sendRuntimeMessage({ type: 'SOUND_STOP' });
      return;
    }

    setSoundState((prev) => ({
      ...prev,
      isPlaying: true,
      timerEndsAt:
        prev.timerMinutes > 0 ? Date.now() + prev.timerMinutes * 60 * 1000 : null,
    }));
    await sendRuntimeMessage({
      type: 'SOUND_PLAY',
      preset: soundState.preset,
      volume: soundState.volume,
      timerMinutes: soundState.timerMinutes,
    });
  };

  if (!loaded) {
    return (
      <main
        className="h-[400px] w-[340px]"
        style={{ background: 'var(--surface-gradient)' }}
      />
    );
  }

  if (!moraryState.onboardingDone) {
    return (
      <OnboardingView
        compact
        onComplete={() =>
          setMoraryState((prev) => ({ ...prev, onboardingDone: true }))
        }
      />
    );
  }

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

      {/* Barra discreta do último som usado (play/pause rápido em 1 clique) */}
      <div
        className="mt-3 flex items-center justify-between gap-2 rounded-full border px-3 py-1.5 text-[11px] transition-colors"
        style={{
          backgroundColor: soundState.isPlaying ? 'var(--tint-sage)' : 'var(--card)',
          borderColor: soundState.isPlaying ? 'var(--primary)' : 'var(--border)',
        }}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5 text-[var(--foreground)]">
          {soundState.isPlaying ? (
            <Volume2 className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
          ) : (
            <span className="shrink-0 leading-none">{activePreset.emoji}</span>
          )}
          <span className="truncate">{activePreset.title}</span>
        </span>
        <button
          type="button"
          onClick={() => void handleToggleQuickSound()}
          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium text-[var(--sage-deep)] hover:underline"
        >
          {!soundState.isPlaying && <Play className="h-2.5 w-2.5" />}
          <span>{soundState.isPlaying ? 'Pausar' : 'Tocar'}</span>
        </button>
      </div>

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

        {isSnoozed ? (
          <div className="flex items-center justify-between gap-2 px-1 py-1 text-[11px] text-[var(--muted-foreground)]">
            <span>Avisos pausados por agora</span>
            <button
              type="button"
              onClick={() => void handleResumeInvites()}
              className="font-medium text-[var(--sage-deep)] hover:underline"
            >
              Retomar avisos agora
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleLater()}
            className="w-full rounded-full py-1.5 text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
          >
            Agora não (depois)
          </button>
        )}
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
