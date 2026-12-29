import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Mic,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { JOURNAL_PROMPTS } from '@/data/journalPrompts';
import { pickRandom } from '@/data/reflections';
import { getAudioBlob, saveAudioBlob } from '@/lib/audioDb';
import {
  addJournalEntry,
  moveJournalEntryToTrash,
  permanentlyDeleteJournalEntry,
  purgeExpiredTrashEntries,
  restoreJournalEntry,
  sendRuntimeMessage,
  STORAGE_KEYS,
  TRASH_RETENTION_DAYS,
  updateJournalEntryText,
} from '@/lib/storage';
import type { JournalEntry } from '@/lib/types';

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRemainingDays(deletedAt: number): string {
  const expiresAt = deletedAt + TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const remainingMs = expiresAt - Date.now();
  const days = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
  return days === 1 ? 'Expira em 1 dia' : `Expira em ${days} dias`;
}

function truncatePreview(text: string, maxLength = 100): string {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength).trimEnd()}…`;
}

function extensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('mpeg')) return 'mp3';
  return 'webm';
}

function AudioEntryPlayer({
  audioId,
  durationSec,
  timestamp,
}: {
  audioId: string;
  durationSec?: number;
  timestamp: number;
}) {
  const [playing, setPlaying] = useState(false);
  const [missingAudio, setMissingAudio] = useState(false);
  const urlRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.onended = null;
        audioRef.current.src = '';
        audioRef.current = null;
      }
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    };
  }, []);

  const handleToggle = async () => {
    if (playing && audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
      return;
    }

    let currentUrl = urlRef.current;
    if (!currentUrl) {
      const blob = await getAudioBlob(audioId);
      if (!blob) {
        setMissingAudio(true);
        return;
      }
      currentUrl = URL.createObjectURL(blob);
      urlRef.current = currentUrl;
    }

    const audio = audioRef.current ?? new Audio(currentUrl);
    if (audio.src !== currentUrl) {
      audio.src = currentUrl;
    }
    audio.onended = () => setPlaying(false);
    audioRef.current = audio;
    await audio.play();
    setPlaying(true);
  };

  const handleDownload = async () => {
    const blob = await getAudioBlob(audioId);
    if (!blob) {
      setMissingAudio(true);
      return;
    }
    const d = new Date(timestamp);
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(
      d.getMinutes(),
    ).padStart(2, '0')}`;
    const ext = extensionFromMime(blob.type);
    const tempUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = tempUrl;
    link.download = `morary-audio-${stamp}.${ext}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(tempUrl), 1000);
  };

  if (missingAudio) {
    return (
      <p className="mt-2 text-[11px] text-[var(--muted-foreground)]">
        Áudio indisponível neste navegador.
      </p>
    );
  }

  return (
    <div className="mt-2 flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => void handleToggle()}
        className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors hover:bg-[var(--muted)]"
        style={{ backgroundColor: 'var(--background)' }}
      >
        {playing ? (
          <Pause className="h-3.5 w-3.5 text-[var(--primary)]" />
        ) : (
          <Play className="h-3.5 w-3.5 text-[var(--primary)]" />
        )}
        <span>{playing ? 'Pausar áudio' : 'Ouvir áudio'}</span>
        {durationSec !== undefined && (
          <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
            {formatSeconds(durationSec)}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => void handleDownload()}
        title="Baixar áudio"
        aria-label="Baixar áudio"
        className="flex h-7 w-7 items-center justify-center rounded-full border text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
        style={{ backgroundColor: 'var(--background)' }}
      >
        <Download className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function JournalView() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [activePrompt, setActivePrompt] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<{
    entry: JournalEntry;
    mode: 'trash' | 'permanent';
  } | null>(null);
  const [lastTrashedId, setLastTrashedId] = useState<string | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'prompt' | 'denied'>('unknown');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  const checkMicPermission = async () => {
    try {
      const status = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      setMicPermission(status.state);
      status.onchange = () => setMicPermission(status.state);
    } catch {
      setMicPermission('prompt');
    }
  };

  useEffect(() => {
    void purgeExpiredTrashEntries().then(setEntries);
    void checkMicPermission();

    const handleChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      if (changes[STORAGE_KEYS.journalEntries]) {
        const next = changes[STORAGE_KEYS.journalEntries].newValue as
          | JournalEntry[]
          | undefined;
        setEntries(Array.isArray(next) ? next : []);
      }
    };

    chrome.storage.onChanged.addListener(handleChange);
    return () => {
      chrome.storage.onChanged.removeListener(handleChange);
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const activeEntries = entries.filter((entry) => !entry.deletedAt);
  const trashedEntries = entries
    .filter((entry) => entry.deletedAt !== undefined)
    .sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0));

  const startEditing = (entry: JournalEntry) => {
    setEditingId(entry.id);
    setEditingText(entry.text ?? '');
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingText('');
  };

  const handleSaveEdit = async (entryId: string) => {
    if (!editingText.trim()) return;
    await updateJournalEntryText(entryId, editingText);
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
      await moveJournalEntryToTrash(entry.id);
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

    await permanentlyDeleteJournalEntry(entry);
    if (lastTrashedId === entry.id) {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
      setLastTrashedId(null);
    }
  };

  const handleRestore = async (entryId: string) => {
    await restoreJournalEntry(entryId);
    if (lastTrashedId === entryId) {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
      setLastTrashedId(null);
    }
  };

  const flashSaved = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2800);
  };

  const handleSaveText = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;

    await addJournalEntry({
      prompt: activePrompt ?? undefined,
      text,
    });
    await sendRuntimeMessage({
      type: 'SET_COMPANION_STATE',
      state: 'relaxed',
      autoResetMinutes: 120,
    });

    setText('');
    setActivePrompt(null);
    flashSaved();
  };

  const handleOpenMicSetup = () => {
    void chrome.tabs.create({ url: chrome.runtime.getURL('mic-setup.html') });
  };

  const handleStartRecording = async () => {
    setRecordError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        const audioId = `audio-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        void (async () => {
          await saveAudioBlob(audioId, blob);
          await addJournalEntry({
            prompt: activePrompt ?? undefined,
            audioId,
            audioDurationSec: durationSec,
          });
          await sendRuntimeMessage({
            type: 'SET_COMPANION_STATE',
            state: 'relaxed',
            autoResetMinutes: 120,
          });
          setActivePrompt(null);
          flashSaved();
        })();
      };

      startedAtRef.current = Date.now();
      setRecordSeconds(0);
      setIsRecording(true);
      recorder.start();

      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setRecordError('Não foi possível acessar o microfone. Tente ativar na aba dedicada.');
      setMicPermission('prompt');
    }
  };

  const handleStopRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    recorderRef.current?.stop();
  };

  return (
    <div className="flex flex-col gap-4 animate-fade-up">
      {/* Escrita livre ou guiada */}
      <form
        onSubmit={(e) => void handleSaveText(e)}
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold">
            Colocar para fora
          </h2>
          <button
            type="button"
            onClick={() =>
              setActivePrompt((curr) => pickRandom(JOURNAL_PROMPTS, curr ?? undefined))
            }
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--background)] hover:text-[var(--foreground)]"
            style={{ backgroundColor: 'var(--background)' }}
          >
            <RefreshCw className="h-3 w-3" />
            <span>{activePrompt ? 'Outra pergunta' : 'Me dá uma pergunta'}</span>
          </button>
        </div>

        {activePrompt && (
          <p
            className="mb-2.5 rounded-xl border px-3 py-2 text-xs italic text-[var(--foreground)]"
            style={{ backgroundColor: 'var(--tint-sage)' }}
          >
            “{activePrompt}”
          </p>
        )}

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="Escreva do jeito que vier, sem se preocupar em escrever bonito. Isso fica só aqui."
          className="w-full resize-none rounded-xl border px-3 py-2.5 text-xs leading-relaxed text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]"
          style={{ backgroundColor: 'var(--background)' }}
        />

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="text-[10px] text-[var(--muted-foreground)]">
            Salvo apenas neste navegador
          </span>
          <button
            type="submit"
            disabled={!text.trim()}
            className="rounded-full px-4 py-1.5 text-xs font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'var(--primary-foreground)',
            }}
          >
            Guardar nota
          </button>
        </div>

        {savedNotice && (
          <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-[var(--sage-deep)] animate-fade-up">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Guardado com você.</span>
          </p>
        )}
      </form>

      {/* Fala emocional (gravação local em IndexedDB) */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold">
              Ou falar em voz alta
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
              Às vezes é mais fácil falar do que escrever. O áudio fica salvo só aqui.
            </p>
          </div>
          <Mic className="mt-0.5 h-4 w-4 shrink-0 text-[var(--peach-deep)]" />
        </div>

        {recordError && (
          <p
            className="mt-2.5 rounded-xl border px-3 py-2 text-[11px]"
            style={{
              backgroundColor: 'var(--danger-bg)',
              borderColor: 'var(--danger-border)',
              color: 'var(--danger-text)',
            }}
          >
            {recordError}
          </p>
        )}

        <div className="mt-3">
          {micPermission === 'granted' ? (
            isRecording ? (
              <div className="flex items-center justify-between gap-3 rounded-full border px-4 py-2" style={{ backgroundColor: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}>
                <span className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--danger-text)' }}>
                  <span className="h-2 w-2 rounded-full animate-pulse" style={{ backgroundColor: 'var(--danger-text)' }} />
                  Gravando · <span className="font-mono">{formatSeconds(recordSeconds)}</span>
                </span>
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--background)',
                    color: 'var(--foreground)',
                  }}
                >
                  <Square className="h-3 w-3" />
                  <span>Parar</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartRecording()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--muted)]"
                style={{ backgroundColor: 'var(--background)' }}
              >
                <Mic className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>Gravar um áudio curto</span>
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={handleOpenMicSetup}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--muted)]"
              style={{ backgroundColor: 'var(--background)' }}
            >
              <Mic className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Ativar microfone</span>
            </button>
          )}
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

      {/* Lista de registros anteriores */}
      {activeEntries.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="px-1 text-[11px] font-medium uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Suas anotações ({activeEntries.length})
          </h3>
          {activeEntries.map((entry) => {
            const isEditing = editingId === entry.id;
            return (
              <article
                key={entry.id}
                className="rounded-2xl border p-3.5"
                style={{ backgroundColor: 'var(--card)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[var(--muted-foreground)]">
                    {formatDate(entry.timestamp)}
                    {entry.updatedAt ? ' · editado' : ''}
                  </span>
                  <div className="flex items-center gap-1">
                    {entry.text !== undefined && !isEditing && (
                      <button
                        type="button"
                        onClick={() => startEditing(entry)}
                        title="Editar anotação"
                        aria-label="Editar anotação"
                        className="rounded-full p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDelete({ entry, mode: 'trash' })}
                      title="Mover para a lixeira"
                      aria-label="Mover anotação para a lixeira"
                      className="rounded-full p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {entry.prompt && (
                  <p className="mt-1 text-[11px] italic text-[var(--muted-foreground)]">
                    “{entry.prompt}”
                  </p>
                )}
                {isEditing ? (
                  <div className="mt-2 flex flex-col gap-2">
                    <textarea
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      rows={4}
                      maxLength={2000}
                      autoFocus
                      aria-label="Editar anotação"
                      className="w-full resize-none rounded-xl border px-3 py-2 text-xs leading-relaxed text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]"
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
                        disabled={!editingText.trim()}
                        onClick={() => void handleSaveEdit(entry.id)}
                        className="rounded-full px-3 py-1 text-[11px] font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
                        style={{
                          backgroundColor: 'var(--primary)',
                          color: 'var(--primary-foreground)',
                        }}
                      >
                        Salvar alterações
                      </button>
                    </div>
                  </div>
                ) : (
                  entry.text && (
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--foreground)]">
                      {entry.text}
                    </p>
                  )
                )}
                {entry.audioId && (
                  <AudioEntryPlayer
                    audioId={entry.audioId}
                    durationSec={entry.audioDurationSec}
                    timestamp={entry.timestamp}
                  />
                )}
              </article>
            );
          })}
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

              {trashedEntries.map((entry) => (
                <article
                  key={entry.id}
                  className="rounded-2xl border p-3.5 opacity-85"
                  style={{ backgroundColor: 'var(--card)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] text-[var(--muted-foreground)]">
                      {formatDate(entry.timestamp)}
                    </span>
                    <span className="text-[10px] text-[var(--peach-deep)]">
                      {entry.deletedAt !== undefined
                        ? formatRemainingDays(entry.deletedAt)
                        : ''}
                    </span>
                  </div>
                  {entry.prompt && (
                    <p className="mt-1 text-[11px] italic text-[var(--muted-foreground)]">
                      “{entry.prompt}”
                    </p>
                  )}
                  {entry.text && (
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--foreground)]">
                      {entry.text}
                    </p>
                  )}
                  {entry.audioId && (
                    <AudioEntryPlayer
                      audioId={entry.audioId}
                      durationSec={entry.audioDurationSec}
                      timestamp={entry.timestamp}
                    />
                  )}
                  <div className="mt-3 flex gap-2">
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
                </article>
              ))}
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
          <div className="text-[10px] text-[var(--muted-foreground)]">
            {formatDate(pendingDelete.entry.timestamp)}
          </div>
          {pendingDelete.entry.audioId && (
            <div className="mt-1 font-medium text-[var(--foreground)]">
              🎙️ Gravação de voz
              {pendingDelete.entry.audioDurationSec !== undefined
                ? ` (${formatSeconds(pendingDelete.entry.audioDurationSec)})`
                : ''}
            </div>
          )}
          {pendingDelete.entry.text && (
            <p className="mt-1 break-words text-[var(--muted-foreground)]">
              {truncatePreview(pendingDelete.entry.text)}
            </p>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
