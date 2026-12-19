import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import {
  addMoodEntry,
  buildGentleInsight,
  buildWeeklyChart,
  getMoodEntries,
  sendRuntimeMessage,
  STORAGE_KEYS,
} from '@/lib/storage';
import { MOOD_OPTIONS, type MoodEntry, type MoodLevel } from '@/lib/types';

function formatRelativeTime(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const isSameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const timeStr = date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (isSameDay) return `Hoje, ${timeStr}`;
  const dateStr = date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
  return `${dateStr}, ${timeStr}`;
}

export function MoodView() {
  const [entries, setEntries] = useState<MoodEntry[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<MoodLevel | null>(null);
  const [intensity, setIntensity] = useState(3);
  const [note, setNote] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    void getMoodEntries().then(setEntries);

    const handleChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      if (changes[STORAGE_KEYS.moodEntries]) {
        const next = changes[STORAGE_KEYS.moodEntries].newValue as MoodEntry[] | undefined;
        setEntries(Array.isArray(next) ? next : []);
      }
    };

    chrome.storage.onChanged.addListener(handleChange);
    return () => chrome.storage.onChanged.removeListener(handleChange);
  }, []);

  const weeklyBars = useMemo(() => buildWeeklyChart(entries), [entries]);
  const insight = useMemo(() => buildGentleInsight(entries), [entries]);
  const recentEntries = useMemo(() => entries.slice(0, 6), [entries]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedLevel) return;

    await addMoodEntry({
      level: selectedLevel,
      intensity,
      note,
    });

    await sendRuntimeMessage({
      type: 'SET_COMPANION_STATE',
      state: 'relaxed',
      autoResetMinutes: 120,
    });

    setNote('');
    setSelectedLevel(null);
    setIntensity(3);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3200);
  };

  return (
    <div className="flex flex-col gap-4 animate-fade-up">
      {/* Formulário de registro emocional */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
          Como me sinto agora
        </p>

        <div className="flex items-center justify-between gap-1">
          {MOOD_OPTIONS.map((option) => {
            const active = selectedLevel === option.level;
            return (
              <button
                key={option.level}
                type="button"
                onClick={() => setSelectedLevel(option.level)}
                title={option.label}
                aria-label={option.label}
                aria-pressed={active}
                className="flex flex-col items-center gap-1 rounded-2xl px-2 py-2 transition-all"
                style={{
                  backgroundColor: active
                    ? 'hsla(145, 22%, 72%, 0.32)'
                    : 'transparent',
                  boxShadow: active
                    ? '0 0 0 2px hsla(145, 25%, 35%, 0.3)'
                    : 'none',
                }}
              >
                <span className="text-2xl leading-none">{option.emoji}</span>
                <span className="text-[10px] text-[var(--muted-foreground)]">
                  {option.label.split(' ')[option.level === 1 || option.level === 5 ? 1 : 0]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Intensidade */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--muted-foreground)]">
            <label htmlFor="mood-intensity">Intensidade emocional</label>
            <span className="font-medium text-[var(--foreground)]">
              {intensity}/5
            </span>
          </div>
          <input
            id="mood-intensity"
            type="range"
            min={1}
            max={5}
            step={1}
            value={intensity}
            onChange={(e) => setIntensity(Number(e.target.value))}
            className="w-full accent-[var(--primary)]"
          />
        </div>

        {/* Nota breve opcional */}
        <div className="mt-3">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={240}
            rows={2}
            placeholder="Quer anotar em uma frase o que está sentindo? (opcional)"
            className="w-full resize-none rounded-xl border px-3 py-2 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]"
            style={{ backgroundColor: 'var(--background)' }}
          />
        </div>

        <button
          type="submit"
          disabled={!selectedLevel}
          className="mt-3 w-full rounded-full px-4 py-2 text-sm font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
          style={{
            backgroundColor: 'var(--primary)',
            color: 'var(--primary-foreground)',
          }}
        >
          Salvar registro
        </button>

        {savedNotice && (
          <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-[var(--sage-deep)] animate-fade-up">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Guardado só no seu navegador.</span>
          </p>
        )}
      </form>

      {/* Gráfico semanal fiel ao protótipo do Morary */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold">
            Últimos 7 dias
          </h2>
          <span className="text-[11px] text-[var(--muted-foreground)]">
            {entries.length} {entries.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        <div className="flex flex-col gap-2.5">
          {weeklyBars.map((day) => (
            <div key={day.dateKey} className="flex items-center gap-3">
              <span
                className={`w-8 text-xs ${
                  day.isToday
                    ? 'font-semibold text-[var(--primary)]'
                    : 'text-[var(--muted-foreground)]'
                }`}
              >
                {day.dayLabel}
              </span>
              <div
                className="h-2.5 flex-1 overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--muted)' }}
                title={
                  day.count > 0
                    ? `${day.count} registro(s) · média ${day.averageLevel}/5`
                    : 'Sem registros neste dia'
                }
              >
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${day.value}%`,
                    background:
                      'linear-gradient(to right, var(--sage), var(--primary))',
                  }}
                />
              </div>
              <span className="w-6 text-right text-[10px] text-[var(--muted-foreground)]">
                {day.count > 0 ? day.count : '—'}
              </span>
            </div>
          ))}
        </div>

        {/* Insight gentil gerado localmente */}
        <div
          className="mt-4 flex items-start gap-2 rounded-xl border px-3 py-2.5"
          style={{ backgroundColor: 'hsla(145, 20%, 72%, 0.14)' }}
        >
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sage-deep)]" />
          <p className="text-[11px] leading-relaxed text-[var(--foreground)]">
            {insight}
          </p>
        </div>
      </section>

      {/* Histórico recente */}
      {recentEntries.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="px-1 text-[11px] font-medium uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Registros recentes
          </h3>
          {recentEntries.map((entry) => {
            const option = MOOD_OPTIONS.find((o) => o.level === entry.level);
            return (
              <div
                key={entry.id}
                className="flex items-start gap-3 rounded-xl border px-3 py-2.5"
                style={{ backgroundColor: 'var(--card)' }}
              >
                <span className="text-xl leading-none">{option?.emoji ?? '😐'}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--foreground)]">
                      {option?.label} · {entry.intensity}/5
                    </span>
                    <span className="shrink-0 text-[10px] text-[var(--muted-foreground)]">
                      {formatRelativeTime(entry.timestamp)}
                    </span>
                  </div>
                  {entry.note && (
                    <p className="mt-1 break-words text-xs text-[var(--muted-foreground)]">
                      {entry.note}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
