import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Download,
  HeartHandshake,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { PAUSE_CHIMES } from '@/data/journalPrompts';
import {
  clearAllData,
  exportAllData,
  getSettings,
  importBackupData,
  parseBackupJson,
  saveSettings,
  sendRuntimeMessage,
  STORAGE_KEYS,
  type ParsedBackup,
} from '@/lib/storage';
import { useTheme } from '@/lib/theme';
import { DEFAULT_SETTINGS, type MorarySettings, type ThemeMode } from '@/lib/types';

const INTERVAL_OPTIONS: Array<{ value: MorarySettings['intervalMinutes']; label: string }> = [
  { value: 0, label: 'Desligado' },
  { value: 60, label: '1h' },
  { value: 120, label: '2h' },
  { value: 180, label: '3h' },
];

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
  { value: 'system', label: 'Automático', icon: Monitor },
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
];

export function SettingsView() {
  const { themeMode, setTheme } = useTheme();
  const [settings, setSettings] = useState<MorarySettings>(DEFAULT_SETTINGS);
  const [confirmClear, setConfirmClear] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<ParsedBackup | null>(null);
  const [applyImportedSettings, setApplyImportedSettings] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void getSettings().then(setSettings);

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      const settingsChange = changes[STORAGE_KEYS.settings];
      if (settingsChange?.newValue) {
        setSettings({
          ...DEFAULT_SETTINGS,
          ...(settingsChange.newValue as Partial<MorarySettings>),
        });
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3000);
  };

  const updateSettings = async (patch: Partial<MorarySettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    const latest = await getSettings();
    const next = { ...latest, ...patch };
    setSettings(next);
    await saveSettings(next);
    await sendRuntimeMessage({ type: 'RESCHEDULE_ALARMS' });
  };

  const updateCriticalTime = (index: number, value: string) => {
    const nextTimes = [...settings.criticalTimes];
    nextTimes[index] = value;
    void updateSettings({ criticalTimes: nextTimes });
  };

  const handleTestInvite = async () => {
    await sendRuntimeMessage({ type: 'TEST_INVITE' });
    flashStatus('Convite de teste enviado! Olha a notificação do navegador.');
  };

  const handleExport = async () => {
    const json = await exportAllData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `morary-dados-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    flashStatus('Backup JSON exportado.');
  };

  const handleImportFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportError(null);
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      setApplyImportedSettings(false);
      setPendingImport(parsed);
    } catch (err) {
      setPendingImport(null);
      setImportError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler esse arquivo.',
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    const summary = await importBackupData(pendingImport, {
      applySettings: applyImportedSettings,
    });
    setPendingImport(null);
    setApplyImportedSettings(false);
    if (summary.appliedSettings) {
      await sendRuntimeMessage({ type: 'RESCHEDULE_ALARMS' });
    }
    const parts: string[] = [];
    if (summary.addedMoods > 0) parts.push(`${summary.addedMoods} humor(es)`);
    if (summary.addedJournals > 0) parts.push(`${summary.addedJournals} nota(s)`);
    if (summary.appliedSettings) parts.push('ajustes aplicados');
    flashStatus(
      parts.length > 0
        ? `Backup mesclado: ${parts.join(', ')}.`
        : 'Tudo desse backup já estava por aqui.',
    );
  };

  const handleClearAll = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }

    await clearAllData();
    setSettings(DEFAULT_SETTINGS);
    setConfirmClear(false);
    await sendRuntimeMessage({ type: 'SOUND_STOP' });
    await sendRuntimeMessage({ type: 'RESCHEDULE_ALARMS' });
    flashStatus('Pronto, tudo foi apagado deste navegador.');
  };

  return (
    <div className="flex flex-col gap-4 animate-fade-up">
      {/* Aparência (Modo Claro / Escuro) */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <h2 className="font-display text-base font-semibold">Aparência</h2>
        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
          Escolha o tema que fica mais confortável para os seus olhos.
        </p>

        <div className="mt-3 grid grid-cols-3 gap-1.5">
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = themeMode === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => void setTheme(option.value)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition-all"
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
                <Icon className="h-3.5 w-3.5" />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Ritmo de convites */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <h2 className="font-display text-base font-semibold">
          Ritmo das pausas
        </h2>
        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
          De quanto em quanto tempo você quer um aviso gentil para parar um pouco?
        </p>

        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {INTERVAL_OPTIONS.map((option) => {
            const active = settings.intervalMinutes === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => void updateSettings({ intervalMinutes: option.value })}
                className="rounded-xl border py-2 text-xs font-medium transition-all"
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

        {/* Modo silencioso */}
        <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 border-t pt-3.5">
          <div>
            <div className="text-xs font-medium text-[var(--foreground)]">
              Modo silencioso
            </div>
            <div className="text-[11px] text-[var(--muted-foreground)]">
              Deixa tudo quietinho, sem avisos nem cobranças.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.quietMode}
            onChange={(e) => void updateSettings({ quietMode: e.target.checked })}
            className="h-4 w-4 accent-[var(--primary)]"
          />
        </label>

        {/* Toque gentil do convite de pausa */}
        <div className="mt-4 border-t pt-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-[var(--foreground)]">
                Toque do convite
              </div>
              <div className="text-[11px] text-[var(--muted-foreground)]">
                Som curtinho quando chegar a hora da pausa.
              </div>
            </div>
            <button
              type="button"
              disabled={settings.pauseChime === 'none'}
              onClick={() =>
                void sendRuntimeMessage({
                  type: 'PLAY_CHIME',
                  chime: settings.pauseChime,
                })
              }
              className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-40"
              style={{ backgroundColor: 'var(--background)' }}
            >
              <Volume2 className="h-3 w-3 text-[var(--primary)]" />
              <span>Ouvir prévia</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PAUSE_CHIMES.map((chime) => {
              const active = settings.pauseChime === chime.id;
              return (
                <button
                  key={chime.id}
                  type="button"
                  title={chime.description}
                  onClick={() => void updateSettings({ pauseChime: chime.id })}
                  className="rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-all"
                  style={{
                    backgroundColor: active ? 'var(--primary)' : 'var(--background)',
                    color: active ? 'var(--primary-foreground)' : 'var(--foreground)',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                  }}
                >
                  {chime.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Horários críticos e Não Perturbe */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold">
              Horários mais puxados
            </h2>
            <p className="text-[11px] text-[var(--muted-foreground)]">
              Um aviso a mais no fim da tarde e à noite, quando costuma pesar.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.criticalHoursEnabled}
            onChange={(e) =>
              void updateSettings({ criticalHoursEnabled: e.target.checked })
            }
            className="h-4 w-4 accent-[var(--primary)]"
          />
        </label>

        {settings.criticalHoursEnabled && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="critical-1"
                className="mb-1 block text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Fim da tarde
              </label>
              <input
                id="critical-1"
                type="time"
                value={settings.criticalTimes[0] ?? '18:00'}
                onChange={(e) => updateCriticalTime(0, e.target.value)}
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs"
                style={{ backgroundColor: 'var(--background)' }}
              />
            </div>
            <div>
              <label
                htmlFor="critical-2"
                className="mb-1 block text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Noite
              </label>
              <input
                id="critical-2"
                type="time"
                value={settings.criticalTimes[1] ?? '21:00'}
                onChange={(e) => updateCriticalTime(1, e.target.value)}
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs"
                style={{ backgroundColor: 'var(--background)' }}
              />
            </div>
          </div>
        )}

        <div className="mt-4 border-t pt-3.5">
          <div className="mb-2 text-xs font-medium text-[var(--foreground)]">
            Não perturbe (descanso)
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="dnd-start"
                className="mb-1 block text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                De
              </label>
              <input
                id="dnd-start"
                type="time"
                value={settings.dndStart}
                onChange={(e) => void updateSettings({ dndStart: e.target.value })}
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs"
                style={{ backgroundColor: 'var(--background)' }}
              />
            </div>
            <div>
              <label
                htmlFor="dnd-end"
                className="mb-1 block text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Até
              </label>
              <input
                id="dnd-end"
                type="time"
                value={settings.dndEnd}
                onChange={(e) => void updateSettings({ dndEnd: e.target.value })}
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs"
                style={{ backgroundColor: 'var(--background)' }}
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleTestInvite()}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--muted)]"
          style={{ backgroundColor: 'var(--background)' }}
        >
          <Bell className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Testar aviso agora</span>
        </button>
      </section>

      {/* Privacidade e dados locais */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
          <div>
            <h2 className="font-display text-base font-semibold">
              Seus dados ficam só aqui
            </h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
              Sem conta, sem servidor e sem ler nada dos sites que você abre. Suas
              notas e áudios ficam guardados só neste navegador.
            </p>
          </div>
        </div>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors hover:bg-[var(--muted)]"
            style={{ backgroundColor: 'var(--background)' }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors hover:bg-[var(--muted)]"
            style={{ backgroundColor: 'var(--background)' }}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Importar JSON</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportFileChange(e)}
            className="hidden"
          />
        </div>

        <button
          type="button"
          onClick={() => void handleClearAll()}
          className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors"
          style={{
            backgroundColor: confirmClear
              ? 'var(--danger-bg)'
              : 'var(--background)',
            borderColor: confirmClear
              ? 'var(--danger-border)'
              : 'var(--border)',
            color: confirmClear ? 'var(--danger-text)' : 'var(--foreground)',
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{confirmClear ? 'Confirmar exclusão' : 'Apagar tudo'}</span>
        </button>

        {importError && (
          <p
            className="mt-2.5 rounded-xl border px-3 py-2 text-[11px]"
            style={{
              backgroundColor: 'var(--danger-bg)',
              borderColor: 'var(--danger-border)',
              color: 'var(--danger-text)',
            }}
          >
            {importError}
          </p>
        )}

        {pendingImport && (
          <div
            className="mt-3 rounded-2xl border p-3.5 animate-fade-up"
            style={{ backgroundColor: 'var(--tint-sage)' }}
          >
            <p className="text-xs font-semibold text-[var(--foreground)]">
              Backup encontrado
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
              {pendingImport.moodEntries.length} registro(s) de humor e{' '}
              {pendingImport.journalEntries.length} anotação(ões) do diário.
              Vamos mesclar sem apagar nada do que você já tem.
            </p>

            {pendingImport.settings && (
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[11px] text-[var(--foreground)]">
                <input
                  type="checkbox"
                  checked={applyImportedSettings}
                  onChange={(e) => setApplyImportedSettings(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--primary)]"
                />
                <span>Também aplicar os ajustes deste backup</span>
              </label>
            )}

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="flex-1 rounded-full border py-1.5 text-[11px] font-medium transition-colors hover:bg-[var(--muted)]"
                style={{
                  backgroundColor: 'var(--background)',
                  color: 'var(--foreground)',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmImport()}
                className="flex-1 rounded-full py-1.5 text-[11px] font-medium transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--primary)',
                  color: 'var(--primary-foreground)',
                }}
              >
                Importar agora
              </button>
            </div>
          </div>
        )}

        {confirmClear && (
          <button
            type="button"
            onClick={() => setConfirmClear(false)}
            className="mt-2 w-full text-center text-[11px] text-[var(--muted-foreground)] underline"
          >
            Cancelar
          </button>
        )}

        {statusMessage && (
          <p className="mt-2.5 text-center text-[11px] text-[var(--sage-deep)] animate-fade-up">
            {statusMessage}
          </p>
        )}
      </section>

      {/* Nota ética e apoio */}
      <footer
        className="flex items-start gap-2.5 rounded-2xl border p-3.5"
        style={{ backgroundColor: 'var(--tint-peach)' }}
      >
        <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-[var(--peach-deep)]" />
        <p className="text-[11px] leading-relaxed text-[var(--muted-foreground)]">
          O Morary não substitui terapia. Se você estiver num momento difícil e
          quiser conversar com alguém, o{' '}
          <strong className="text-[var(--foreground)]">CVV</strong> atende de
          graça, 24h, pelo <strong className="text-[var(--foreground)]">188</strong>.
        </p>
      </footer>
    </div>
  );
}
