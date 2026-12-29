import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Pencil,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  addMoodEntry,
  buildGentleInsight,
  buildWeeklyChart,
  moveMoodEntryToTrash,
  permanentlyDeleteMoodEntry,
  purgeExpiredMoodTrashEntries,
  restoreMoodEntry,
  sendRuntimeMessage,
  STORAGE_KEYS,
  TRASH_RETENTION_DAYS,
  updateMoodEntryNote,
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

function formatRemainingDays(deletedAt: number): string {
  const expiresAt = deletedAt + TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const remainingMs = expiresAt - Date.now();
  const days = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
  return days === 1 ? 'Expira em 1 dia' : `Expira em ${days} dias`;
}

export function MoodView() {
  const [entries, setEntries] = useState<MoodEntry[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<MoodLevel | null>(null);
  const [intensity, setIntensity] = useState(3);
  const [note, setNote] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState('');
  const [pendingDelete, setPendingDelete] = useState<{
    entry: MoodEntry;
    mode: 'trash' | 'permanent';
  } | null>(null);
  const [lastTrashedId, setLastTrashedId] = useState<string | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [visibleCount, setVisibleCount] = useState(6);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void purgeExpiredMoodTrashEntries().then(setEntries);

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
    return () => {
      chrome.storage.onChanged.removeListener(handleChange);
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const activeEntries = useMemo(
    () => entries.filter((entry) => !entry.deletedAt),
    [entries],
  );
  const trashedEntries = useMemo(
    () =>
      entries
        .filter((entry) => entry.deletedAt !== undefined)
        .sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0)),
    [entries],
  );
  const weeklyBars = useMemo(() => buildWeeklyChart(activeEntries), [activeEntries]);
  const insight = useMemo(() => buildGentleInsight(activeEntries), [activeEntries]);
  const recentEntries = useMemo(
    () => activeEntries.slice(0, visibleCount),
    [activeEntries, visibleCount],
  );

  const startEditing = (entry: MoodEntry) => {
    setEditingId(entry.id);
    setEditingNote(entry.note ?? '');
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingNote('');
  };

  const handleSaveEdit = async (entryId: string) => {
    await updateMoodEntryNote(entryId, editingNote);
    cancelEditing();
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const { entry, mode } = pendingDelete;
    setPendingDelete(null);

    if (editingId === entry.id) {
      cancelEditing();
    }

    if (mode === 'trash') {
      await moveMoodEntryToTrash(entry.id);
      setLastTrashedId(entry.id);
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      undoTimerRef.current = window.setTimeout(() => {
        setLastTrashedId(null);
        undoTimerRef.current = null;
      }, 8000);
      return;
    }

    await permanentlyDeleteMoodEntry(entry.id);
    if (lastTrashedId === entry.id) {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
      setLastTrashedId(null);
    }
  };

  const handleRestore = async (entryId: string) => {
    await restoreMoodEntry(entryId);
    if (lastTrashedId === entryId) {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
      setLastTrashedId(null);
    }
  };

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
                    ? 'var(--tint-sage-strong)'
                    : 'transparent',
                  boxShadow: active ? '0 0 0 2px var(--ring-sage)' : 'none',
                }}
              >
                <span className="text-2xl leading-none">{option.emoji}</span>
                <span className="text-[10px] text-[var(--muted-foreground)]">
                  {option.shortLabel}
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
            {activeEntries.length} {activeEntries.length === 1 ? 'registro' : 'registros'}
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
          style={{ backgroundColor: 'var(--tint-sage)' }}
        >
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sage-deep)]" />
          <p className="text-[11px] leading-relaxed text-[var(--foreground)]">
            {insight}
          </p>
        </div>
      </section>

      {/* Aviso rápido com opção de desfazer */}
      {lastTrashedId && (
        <div
          className="flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 animate-fade-up"
          style={{ backgroundColor: 'var(--tint-peach)' }}
        >
          <span className="text-[11px] text-[var(--foreground)]">
            Registro movido para a lixeira.
          </span>
          <button
            type="button"
            onClick={() => void handleRestore(lastTrashedId)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--background)]"
            style={{
              backgroundColor: 'var(--card)',
              borderColor: 'var(--primary)',
              color: 'var(--primary)',
            }}
          >
            <RotateCcw className="h-3 w-3" />
            <span>Desfazer</span>
          </button>
        </div>
      )}

      {/* Histórico recente */}
      {recentEntries.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="px-1 text-[11px] font-medium uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Registros recentes
          </h3>
          {recentEntries.map((entry) => {
            const option = MOOD_OPTIONS.find((o) => o.level === entry.level);
            const isEditing = editingId === entry.id;
            return (
              <div
                key={entry.id}
                className="flex items-start gap-3 rounded-xl border px-3 py-2.5"
                style={{ backgroundColor: 'var(--card)' }}
              >
                <span className="text-xl leading-none">{option?.emoji ?? '😐'}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-[var(--foreground)]">
                        {option?.label} · {entry.intensity}/5
                      </span>
                      <span className="text-[10px] text-[var(--muted-foreground)]">
                        {formatRelativeTime(entry.timestamp)}
                        {entry.updatedAt ? ' · editado' : ''}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => startEditing(entry)}
                          title={entry.note ? 'Editar nota' : 'Adicionar nota'}
                          aria-label="Editar nota do registro"
                          className="rounded-full p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ entry, mode: 'trash' })}
                        title="Mover para a lixeira"
                        aria-label="Mover registro para a lixeira"
                        className="rounded-full p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {isEditing ? (
                    <div className="mt-2 flex flex-col gap-2">
                      <textarea
                        value={editingNote}
                        onChange={(e) => setEditingNote(e.target.value)}
                        rows={2}
                        maxLength={240}
                        autoFocus
                        aria-label="Editar nota do humor"
                        placeholder="Escreva ou edite sua nota (opcional)"
                        className="w-full resize-none rounded-xl border px-3 py-2 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]"
                        style={{ backgroundColor: 'var(--background)' }}
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEditing}
                          className="rounded-full border px-3 py-1 text-[11px] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                          style={{ backgroundColor: 'var(--background)' }}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(entry.id)}
                          className="rounded-full px-3 py-1 text-[11px] font-medium transition-opacity hover:opacity-90"
                          style={{
                            backgroundColor: 'var(--primary)',
                            color: 'var(--primary-foreground)',
                          }}
                        >
                          Salvar
                        </button>
                      </div>
                    </div>
                  ) : (
                    entry.note && (
                      <p className="mt-1 break-words text-xs text-[var(--muted-foreground)]">
                        {entry.note}
                      </p>
                    )
                  )}
                </div>
              </div>
            );
          })}

          {activeEntries.length > visibleCount ? (
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 10)}
              className="w-full rounded-full border py-2 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              style={{ backgroundColor: 'var(--card)' }}
            >
              Ver mais registros (+{activeEntries.length - visibleCount})
            </button>
          ) : (
            visibleCount > 6 &&
            activeEntries.length > 6 && (
              <button
                type="button"
                onClick={() => setVisibleCount(6)}
                className="w-full rounded-full py-1.5 text-[11px] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
              >
                Mostrar menos
              </button>
            )
          )}
        </section>
      )}

      {/* Lixeira recolhível (recuperação por até 7 dias) */}
      {trashedEntries.length > 0 && (
        <section className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setShowTrash((prev) => !prev)}
            aria-expanded={showTrash}
            className="flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
            style={{ backgroundColor: 'var(--card)' }}
          >
            <span className="inline-flex items-center gap-2">
              <Trash2 className="h-3.5 w-3.5" />
              <span>Lixeira ({trashedEntries.length})</span>
            </span>
            {showTrash ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {showTrash && (
            <div className="flex flex-col gap-2 animate-fade-up">
              <p className="px-1 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
                Ficam aqui por até {TRASH_RETENTION_DAYS} dias caso você mude de
                ideia. Depois disso, são apagados de vez.
              </p>

              {trashedEntries.map((entry) => {
                const option = MOOD_OPTIONS.find((o) => o.level === entry.level);
                return (
                  <div
                    key={entry.id}
                    className="flex flex-col gap-2.5 rounded-xl border px-3 py-2.5 opacity-85"
                    style={{ backgroundColor: 'var(--card)' }}
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-xl leading-none">
                        {option?.emoji ?? '😐'}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[var(--foreground)]">
                            {option?.label} · {entry.intensity}/5
                          </span>
                          <span className="text-[10px] text-[var(--peach-deep)]">
                            {entry.deletedAt !== undefined
                              ? formatRemainingDays(entry.deletedAt)
                              : ''}
                          </span>
                        </div>
                        <span className="text-[10px] text-[var(--muted-foreground)]">
                          {formatRelativeTime(entry.timestamp)}
                        </span>
                        {entry.note && (
                          <p className="mt-1 break-words text-xs text-[var(--muted-foreground)]">
                            {entry.note}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRestore(entry.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border py-1.5 text-[11px] font-medium transition-opacity hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--tint-sage)',
                          borderColor: 'var(--primary)',
                          color: 'var(--primary)',
                        }}
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Restaurar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ entry, mode: 'permanent' })}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border py-1.5 text-[11px] font-medium transition-colors hover:bg-[var(--danger-bg)]"
                        style={{
                          backgroundColor: 'var(--background)',
                          borderColor: 'var(--border)',
                          color: 'var(--danger-text)',
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Apagar de vez</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Modal de confirmação antes de apagar */}
      {pendingDelete && (
        <ConfirmDialog
          title={
            pendingDelete.mode === 'trash'
              ? 'Apagar este registro?'
              : 'Apagar de vez?'
          }
          description={
            pendingDelete.mode === 'trash'
              ? `Tem certeza que deseja apagar este registro? Ele vai para a lixeira e você ainda pode recuperar por até ${TRASH_RETENTION_DAYS} dias.`
              : 'Tem certeza que deseja apagar este registro de vez? Depois disso não dá mais para recuperar.'
          }
          confirmLabel={
            pendingDelete.mode === 'trash' ? 'Sim, apagar' : 'Apagar de vez'
          }
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void handleConfirmDelete()}
        >
          {(() => {
            const option = MOOD_OPTIONS.find(
              (o) => o.level === pendingDelete.entry.level,
            );
            return (
              <>
                <div className="font-medium text-[var(--foreground)]">
                  {option?.emoji ?? '😐'} {option?.label} ·{' '}
                  {pendingDelete.entry.intensity}/5
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">
                  {formatRelativeTime(pendingDelete.entry.timestamp)}
                </div>
                {pendingDelete.entry.note && (
                  <p className="mt-1 break-words text-[var(--muted-foreground)]">
                    {pendingDelete.entry.note}
                  </p>
                )}
              </>
            );
          })()}
        </ConfirmDialog>
      )}
    </div>
  );
}
