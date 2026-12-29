import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Headphones,
  Moon,
  SlidersHorizontal,
  SmilePlus,
  Sun,
  Volume2,
  Wind,
} from 'lucide-react';
import { CompanionAvatar } from '@/components/CompanionAvatar';
import { OnboardingView } from '@/components/OnboardingView';
import { PauseView } from '@/features/breathing/PauseView';
import { JournalView } from '@/features/journal/JournalView';
import { MoodView } from '@/features/mood/MoodView';
import { SettingsView } from '@/features/settings/SettingsView';
import { SoundsView } from '@/features/sounds/SoundsView';
import {
  getMoraryState,
  getSoundState,
  sendRuntimeMessage,
  STORAGE_KEYS,
} from '@/lib/storage';
import { useTheme } from '@/lib/theme';
import {
  COMPANION_META,
  DEFAULT_SOUND_STATE,
  DEFAULT_STATE,
  type MoraryState,
  type SoundState,
} from '@/lib/types';

type Tab = 'pause' | 'journal' | 'sounds' | 'mood';

const TABS: Array<{ id: Tab; label: string; icon: typeof Wind }> = [
  { id: 'pause', label: 'Pausa', icon: Wind },
  { id: 'journal', label: 'Diário', icon: BookOpen },
  { id: 'sounds', label: 'Sons', icon: Headphones },
  { id: 'mood', label: 'Humor', icon: SmilePlus },
];

export default function App() {
  const { effectiveTheme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<Tab>('pause');
  const [showSettings, setShowSettings] = useState(false);
  const [soundState, setSoundState] = useState<SoundState>(DEFAULT_SOUND_STATE);
  const [loaded, setLoaded] = useState(false);
  const [moraryState, setMoraryState] = useState<MoraryState>({
    ...DEFAULT_STATE,
    companionUpdatedAt: Date.now(),
  });

  useEffect(() => {
    void getMoraryState().then((state) => {
      setMoraryState(state);
      setLoaded(true);
    });
    void getSoundState().then(setSoundState);

    const handleChange = (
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
    };

    chrome.storage.onChanged.addListener(handleChange);
    return () => chrome.storage.onChanged.removeListener(handleChange);
  }, []);

  const meta = COMPANION_META[moraryState.companionState];

  if (!loaded) {
    return (
      <div
        className="min-h-screen"
        style={{ background: 'var(--surface-gradient)' }}
      />
    );
  }

  if (!moraryState.onboardingDone) {
    return (
      <OnboardingView
        onComplete={() =>
          setMoraryState((prev) => ({ ...prev, onboardingDone: true }))
        }
      />
    );
  }

  return (
    <div
      className="flex min-h-screen flex-col text-[var(--foreground)]"
      style={{ background: 'var(--surface-gradient)' }}
    >
      {/* Cabeçalho fixo com o companheiro, tema e ajustes */}
      <header
        className="sticky top-0 z-20 border-b px-4 pb-3 pt-4 backdrop-blur-sm"
        style={{ backgroundColor: 'var(--header-bg)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <CompanionAvatar state={moraryState.companionState} size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold leading-none">
                Morary
              </h1>
              <p className="mt-1 truncate text-[11px] text-[var(--muted-foreground)]">
                {meta.emoji} {meta.label}
                {moraryState.pausesCompleted > 0 && (
                  <span> · {moraryState.pausesCompleted} pausa(s)</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {soundState.isPlaying && (
              <button
                type="button"
                onClick={() => void sendRuntimeMessage({ type: 'SOUND_STOP' })}
                title="Som tocando — clique para pausar"
                aria-label="Pausar som relaxante"
                className="flex h-8 w-8 items-center justify-center rounded-full border text-[var(--primary)] transition-colors hover:opacity-85"
                style={{
                  backgroundColor: 'var(--tint-sage)',
                  borderColor: 'var(--primary)',
                }}
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
            )}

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
              className="flex h-8 w-8 items-center justify-center rounded-full border text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              style={{ backgroundColor: 'var(--card)' }}
            >
              {effectiveTheme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              title={showSettings ? 'Voltar' : 'Ajustes'}
              aria-label={showSettings ? 'Voltar' : 'Abrir ajustes'}
              className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              style={{
                backgroundColor: showSettings ? 'var(--tint-sage)' : 'var(--card)',
                color: showSettings ? 'var(--primary)' : 'var(--muted-foreground)',
                borderColor: showSettings ? 'var(--primary)' : 'var(--border)',
              }}
            >
              {showSettings ? (
                <ArrowLeft className="h-3.5 w-3.5" />
              ) : (
                <SlidersHorizontal className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {!showSettings && (
          <nav
            className="mt-3 grid grid-cols-4 gap-1 rounded-full border p-1"
            style={{ backgroundColor: 'var(--card)' }}
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="inline-flex items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-medium transition-all"
                  style={{
                    backgroundColor: active
                      ? 'var(--background)'
                      : 'transparent',
                    color: active
                      ? 'var(--primary)'
                      : 'var(--muted-foreground)',
                    boxShadow: active
                      ? '0 1px 3px rgba(0, 0, 0, 0.08)'
                      : 'none',
                  }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* Conteúdo principal */}
      <main className="mx-auto w-full max-w-[440px] flex-1 p-4">
        {showSettings ? (
          <SettingsView />
        ) : activeTab === 'pause' ? (
          <PauseView
            companionState={moraryState.companionState}
            onGoToMood={() => setActiveTab('mood')}
          />
        ) : activeTab === 'journal' ? (
          <JournalView />
        ) : activeTab === 'sounds' ? (
          <SoundsView />
        ) : (
          <MoodView />
        )}
      </main>
    </div>
  );
}
