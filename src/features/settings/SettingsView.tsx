import { useEffect, useState } from 'react';
import { Bell, Download, HeartHandshake, ShieldCheck, Trash2 } from 'lucide-react';
import {
  clearAllData,
  exportAllData,
  getSettings,
  saveSettings,
  sendRuntimeMessage,
} from '@/lib/storage';
import type { MorarySettings } from '@/lib/types';
import { DEFAULT_SETTINGS } from '@/lib/types';

const INTERVAL_OPTIONS: Array<{ value: MorarySettings['intervalMinutes']; label: string }> = [
  { value: 0, label: 'Desligado' },
  { value: 60, label: '1h' },
  { value: 120, label: '2h' },
  { value: 180, label: '3h' },
];

export function SettingsView() {
  const [settings, setSettings] = useState<MorarySettings>(DEFAULT_SETTINGS);
  const [confirmClear, setConfirmClear] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    void getSettings().then(setSettings);
  }, []);

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3000);
  };

  const updateSettings = async (patch: Partial<MorarySettings>) => {
    const next = { ...settings, ...patch };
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
    flashStatus('Convite de teste enviado! Confira a notificação do sistema.');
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

  const handleClearAll = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }

    await clearAllData();
    setSettings(DEFAULT_SETTINGS);
    setConfirmClear(false);
    await sendRuntimeMessage({ type: 'RESCHEDULE_ALARMS' });
    flashStatus('Todos os dados locais foram apagados.');
  };

  return (
    <div className="flex flex-col gap-4 animate-fade-up">
      {/* Ritmo de convites */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <h2 className="font-display text-base font-semibold">
          Ritmo das pausas
        </h2>
        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
          Escolha com que frequência o Morary envia um convite suave.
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
              Pausa todos os convites sem culpa nem cobranças.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.quietMode}
            onChange={(e) => void updateSettings({ quietMode: e.target.checked })}
            className="h-4 w-4 accent-[var(--primary)]"
          />
        </label>
      </section>

      {/* Horários críticos e Não Perturbe */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold">
              Horários críticos
            </h2>
            <p className="text-[11px] text-[var(--muted-foreground)]">
              Convites acolhedores no fim da tarde e à noite.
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
          <span>Testar convite agora</span>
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
              Privacidade local
            </h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
              Tudo fica salvo apenas neste navegador. Sem conta, sem servidor e sem
              acesso ao conteúdo dos sites que você visita.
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
            onClick={() => void handleClearAll()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors"
            style={{
              backgroundColor: confirmClear
                ? 'hsl(10, 65%, 92%)'
                : 'var(--background)',
              borderColor: confirmClear
                ? 'hsl(10, 55%, 65%)'
                : 'var(--border)',
              color: confirmClear ? 'hsl(10, 50%, 35%)' : 'var(--foreground)',
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{confirmClear ? 'Confirmar exclusão' : 'Apagar tudo'}</span>
          </button>
        </div>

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
        style={{ backgroundColor: 'hsla(20, 60%, 85%, 0.16)' }}
      >
        <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-[var(--peach-deep)]" />
        <p className="text-[11px] leading-relaxed text-[var(--muted-foreground)]">
          O Morary não substitui acompanhamento psicológico. Se você estiver passando
          por um momento difícil e precisar conversar, o{' '}
          <strong className="text-[var(--foreground)]">CVV</strong> atende
          gratuitamente 24h pelo telefone{' '}
          <strong className="text-[var(--foreground)]">188</strong>.
        </p>
      </footer>
    </div>
  );
}
