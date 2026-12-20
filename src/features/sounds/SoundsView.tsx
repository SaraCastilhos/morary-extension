import { useEffect, useState } from 'react';
import { Headphones, Pause, Play, Volume2 } from 'lucide-react';
import { SOUND_PRESETS } from '@/data/journalPrompts';
import { getSoundState, sendRuntimeMessage, STORAGE_KEYS } from '@/lib/storage';
import {
  DEFAULT_SOUND_STATE,
  type SoundPresetId,
  type SoundState,
  type SoundTimerMinutes,
} from '@/lib/types';

const TIMER_OPTIONS: Array<{ value: SoundTimerMinutes; label: string }> = [
  { value: 0, label: 'Livre' },
  { value: 5, label: '5 min' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
];

function formatRemaining(timerEndsAt: number | null, nowMs: number): string | null {
  if (!timerEndsAt) return null;
  const diffSec = Math.max(0, Math.ceil((timerEndsAt - nowMs) / 1000));
  if (diffSec === 0) return null;
  const mins = Math.floor(diffSec / 60);
  const secs = String(diffSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function SoundsView() {
  const [soundState, setSoundState] = useState<SoundState>(DEFAULT_SOUND_STATE);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    void getSoundState().then(setSoundState);

    const handleChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      const soundChange = changes[STORAGE_KEYS.soundState];
      if (soundChange?.newValue) {
        setSoundState(soundChange.newValue as SoundState);
      }
    };

    chrome.storage.onChanged.addListener(handleChange);
    return () => chrome.storage.onChanged.removeListener(handleChange);
  }, []);

  useEffect(() => {
    if (!soundState.isPlaying || !soundState.timerEndsAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [soundState.isPlaying, soundState.timerEndsAt]);

  const activePreset = SOUND_PRESETS.find((p) => p.id === soundState.preset) ?? SOUND_PRESETS[0];
  const remaining = soundState.isPlaying ? formatRemaining(soundState.timerEndsAt, nowMs) : null;

  const handleTogglePlay = async () => {
    if (soundState.isPlaying) {
      setSoundState((prev) => ({ ...prev, isPlaying: false, timerEndsAt: null }));
      await sendRuntimeMessage({ type: 'SOUND_STOP' });
      return;
    }

    setNowMs(Date.now());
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

  const handleSelectPreset = async (preset: SoundPresetId) => {
    setSoundState((prev) => ({ ...prev, preset }));
    if (soundState.isPlaying) {
      setNowMs(Date.now());
      await sendRuntimeMessage({
        type: 'SOUND_PLAY',
        preset,
        volume: soundState.volume,
        timerMinutes: soundState.timerMinutes,
      });
    }
  };

  const handleVolumeChange = async (volume: number) => {
    setSoundState((prev) => ({ ...prev, volume }));
    await sendRuntimeMessage({ type: 'SOUND_SET_VOLUME', volume });
  };

  const handleSelectTimer = async (timerMinutes: SoundTimerMinutes) => {
    setSoundState((prev) => ({ ...prev, timerMinutes }));
    if (soundState.isPlaying) {
      setNowMs(Date.now());
      await sendRuntimeMessage({
        type: 'SOUND_PLAY',
        preset: soundState.preset,
        volume: soundState.volume,
        timerMinutes,
      });
    }
  };

  return (
    <div className="flex flex-col gap-4 animate-fade-up">
      {/* Escolha da paisagem sonora */}
      <div className="grid grid-cols-2 gap-2.5">
        {SOUND_PRESETS.map((preset) => {
          const isSelected = soundState.preset === preset.id;
          const isActivePlaying = isSelected && soundState.isPlaying;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => void handleSelectPreset(preset.id)}
              className="flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all"
              style={{
                backgroundColor: isSelected ? 'var(--tint-sage)' : 'var(--card)',
                borderColor: isSelected ? 'var(--primary)' : 'var(--border)',
              }}
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-xl leading-none">{preset.emoji}</span>
                {isActivePlaying && (
                  <span
                    className="h-2 w-2 rounded-full animate-pulse-soft"
                    style={{ backgroundColor: 'var(--primary)' }}
                    aria-label="Tocando"
                  />
                )}
              </div>
              <div className="mt-2.5 text-xs font-semibold text-[var(--foreground)]">
                {preset.title}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-[var(--muted-foreground)]">
                {preset.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Player principal */}
      <section
        className="flex flex-col gap-4 rounded-3xl border p-5"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.08em] text-[var(--muted-foreground)]">
              {soundState.isPlaying ? 'Tocando agora' : 'Pronto para tocar'}
            </p>
            <h2 className="mt-0.5 font-display text-lg font-semibold">
              {activePreset.emoji} {activePreset.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void handleTogglePlay()}
            aria-label={soundState.isPlaying ? 'Pausar som' : 'Tocar som'}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'var(--primary-foreground)',
            }}
          >
            {soundState.isPlaying ? (
              <Pause className="h-5 w-5" />
            ) : (
              <Play className="ml-0.5 h-5 w-5" />
            )}
          </button>
        </div>

        {/* Volume */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--muted-foreground)]">
            <label
              htmlFor="sound-volume"
              className="inline-flex items-center gap-1.5"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Volume</span>
            </label>
            <span className="font-medium text-[var(--foreground)]">
              {Math.round(soundState.volume * 100)}%
            </span>
          </div>
          <input
            id="sound-volume"
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={soundState.volume}
            onChange={(e) => void handleVolumeChange(Number(e.target.value))}
            className="w-full accent-[var(--primary)]"
          />
        </div>

        {/* Timer */}
        <div>
          <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--muted-foreground)]">
            <span>Desligar sozinho em</span>
            {remaining && (
              <span className="font-mono text-[11px] font-medium text-[var(--primary)]">
                {remaining}
              </span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {TIMER_OPTIONS.map((option) => {
              const active = soundState.timerMinutes === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => void handleSelectTimer(option.value)}
                  className="rounded-xl border py-1.5 text-xs font-medium transition-all"
                  style={{
                    backgroundColor: active
                      ? 'var(--primary)'
                      : 'var(--background)',
                    color: active
                      ? 'var(--primary-foreground)'
                      : 'var(--foreground)',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div
        className="flex items-start gap-2.5 rounded-2xl border px-3.5 py-3"
        style={{ backgroundColor: 'var(--tint-peach)' }}
      >
        <Headphones className="mt-0.5 h-4 w-4 shrink-0 text-[var(--peach-deep)]" />
        <p className="text-[11px] leading-relaxed text-[var(--muted-foreground)]">
          Todos os sons ficam guardados na própria extensão e funcionam sem
          internet. Pode fechar este painel que o áudio continua tocando
          suavemente em segundo plano.
        </p>
      </div>
    </div>
  );
}
