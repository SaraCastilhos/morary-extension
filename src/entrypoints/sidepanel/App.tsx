import { useEffect, useState } from 'react';
import { SlidersHorizontal, SmilePlus, Wind } from 'lucide-react';
import { CompanionAvatar } from '@/components/CompanionAvatar';
import { BreathingView } from '@/features/breathing/BreathingView';
import { MoodView } from '@/features/mood/MoodView';
import { SettingsView } from '@/features/settings/SettingsView';
import { getMoraryState, STORAGE_KEYS } from '@/lib/storage';
import { COMPANION_META, type MoraryState } from '@/lib/types';

type Tab = 'pause' | 'mood' | 'settings';

const TABS: Array<{ id: Tab; label: string; icon: typeof Wind }> = [
  { id: 'pause', label: 'Pausa', icon: Wind },
  { id: 'mood', label: 'Humor', icon: SmilePlus },
  { id: 'settings', label: 'Ajustes', icon: SlidersHorizontal },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('pause');
  const [moraryState, setMoraryState] = useState<MoraryState>({
    companionState: 'neutral',
    companionUpdatedAt: Date.now(),
    pausesCompleted: 0,
    lastPauseAt: null,
    lastCriticalDateBySlot: {},
  });

  useEffect(() => {
    void getMoraryState().then(setMoraryState);

    const handleChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      const stateChange = changes[STORAGE_KEYS.state];
      if (stateChange?.newValue) {
        setMoraryState(stateChange.newValue as MoraryState);
      }
    };

    chrome.storage.onChanged.addListener(handleChange);
    return () => chrome.storage.onChanged.removeListener(handleChange);
  }, []);

  const meta = COMPANION_META[moraryState.companionState];

  return (
    <div
      className="flex min-h-screen flex-col text-[var(--foreground)]"
      style={{
        background:
          'linear-gradient(180deg, hsl(40, 38%, 97%) 0%, hsl(40, 33%, 98%) 100%)',
      }}
    >
      {/* Cabeçalho fixo com o companheiro e navegação */}
      <header
        className="sticky top-0 z-20 border-b px-4 pb-3 pt-4 backdrop-blur-sm"
        style={{ backgroundColor: 'hsla(40, 33%, 98%, 0.92)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CompanionAvatar state={moraryState.companionState} size="sm" />
            <div>
              <h1 className="font-display text-lg font-bold leading-none">
                Morary
              </h1>
              <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                {meta.emoji} {meta.label}
                {moraryState.pausesCompleted > 0 && (
                  <span> · {moraryState.pausesCompleted} pausa(s)</span>
                )}
              </p>
            </div>
          </div>

          <span
            className="rounded-full border px-2 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]"
            style={{ backgroundColor: 'var(--card)' }}
            title="Atalho global para abrir o Morary"
          >
            Alt+Shift+M
          </span>
        </div>

        <nav className="mt-3 grid grid-cols-3 gap-1 rounded-full border p-1" style={{ backgroundColor: 'var(--card)' }}>
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-all"
                style={{
                  backgroundColor: active
                    ? 'var(--background)'
                    : 'transparent',
                  color: active
                    ? 'var(--primary)'
                    : 'var(--muted-foreground)',
                  boxShadow: active
                    ? '0 1px 3px rgba(0, 0, 0, 0.06)'
                    : 'none',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Conteúdo principal da aba selecionada */}
      <main className="mx-auto w-full max-w-[440px] flex-1 p-4">
        {activeTab === 'pause' && (
          <BreathingView
            companionState={moraryState.companionState}
            onGoToMood={() => setActiveTab('mood')}
          />
        )}
        {activeTab === 'mood' && <MoodView />}
        {activeTab === 'settings' && <SettingsView />}
      </main>
    </div>
  );
}
