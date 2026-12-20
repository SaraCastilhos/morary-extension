import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import { JOURNAL_PROMPTS } from '@/data/journalPrompts';
import { pickRandom } from '@/data/reflections';
import { getAudioBlob, saveAudioBlob } from '@/lib/audioDb';
import {
  addJournalEntry,
  deleteJournalEntry,
  getJournalEntries,
  sendRuntimeMessage,
  STORAGE_KEYS,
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

function AudioEntryPlayer({ audioId, durationSec }: { audioId: string; durationSec?: number }) {
  const [playing, setPlaying] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  const handleToggle = async () => {
    if (playing && audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
      return;
    }

    let currentUrl = url;
    if (!currentUrl) {
      const blob = await getAudioBlob(audioId);
      if (!blob) return;
      currentUrl = URL.createObjectURL(blob);
      setUrl(currentUrl);
    }

    const audio = audioRef.current ?? new Audio(currentUrl);
    audio.src = currentUrl;
    audio.onended = () => setPlaying(false);
    audioRef.current = audio;
    await audio.play();
    setPlaying(true);
  };

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      className="mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors hover:bg-[var(--muted)]"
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
  );
}

export function JournalView() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [activePrompt, setActivePrompt] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'prompt' | 'denied'>('unknown');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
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
    void getJournalEntries().then(setEntries);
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
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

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

      {/* Lista de registros anteriores */}
      {entries.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="px-1 text-[11px] font-medium uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Suas anotações ({entries.length})
          </h3>
          {entries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-2xl border p-3.5"
              style={{ backgroundColor: 'var(--card)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-[var(--muted-foreground)]">
                  {formatDate(entry.timestamp)}
                </span>
                <button
                  type="button"
                  onClick={() => void deleteJournalEntry(entry)}
                  title="Apagar anotação"
                  aria-label="Apagar anotação"
                  className="rounded-full p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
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
                />
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
