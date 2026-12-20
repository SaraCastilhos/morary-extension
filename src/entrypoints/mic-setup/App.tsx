import { useState } from 'react';
import { CheckCircle2, Mic, ShieldCheck } from 'lucide-react';
import { CompanionAvatar } from '@/components/CompanionAvatar';
import { useTheme } from '@/lib/theme';

/**
 * Página dedicada para pedir permissão de microfone no Manifest V3.
 *
 * Por que uma aba separada?
 * - Pedir microfone direto no Popup fecha o popup quando o aviso do navegador
 *   rouba o foco, quebrando a experiência.
 * - Uma vez concedida aqui para a origem da extensão (`chrome-extension://...`),
 *   a gravação de voz funciona direto no Painel Lateral (aba Diário).
 */
export default function App() {
  useTheme();
  const [status, setStatus] = useState<'idle' | 'requesting' | 'granted' | 'denied'>('idle');

  const requestMic = async () => {
    setStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Libera o microfone imediatamente — só queríamos salvar a permissão.
      stream.getTracks().forEach((track) => track.stop());
      setStatus('granted');
    } catch {
      setStatus('denied');
    }
  };

  return (
    <main
      className="flex min-h-screen items-center justify-center p-6 text-[var(--foreground)]"
      style={{ background: 'var(--surface-gradient)' }}
    >
      <section
        className="w-full max-w-md rounded-3xl border p-8 text-center animate-fade-up"
        style={{ backgroundColor: 'var(--card)' }}
      >
        <div className="flex justify-center">
          <CompanionAvatar state={status === 'granted' ? 'relaxed' : 'neutral'} size="lg" />
        </div>

        <h1 className="mt-4 font-display text-2xl font-bold">
          {status === 'granted'
            ? 'Tudo pronto!'
            : 'Ativar microfone no Morary'}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
          {status === 'granted'
            ? 'O microfone foi liberado. Você já pode fechar esta aba e gravar seus áudios direto na aba Diário do painel lateral.'
            : 'Para você poder desabafar falando no Diário, o navegador precisa de uma permissão rápida aqui nesta aba.'}
        </p>

        <div
          className="mt-5 flex items-start gap-2.5 rounded-2xl border p-3.5 text-left"
          style={{ backgroundColor: 'var(--tint-sage)' }}
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
          <p className="text-xs leading-relaxed text-[var(--foreground)]">
            Seus áudios ficam guardados só no seu computador (IndexedDB local). Nada é
            enviado para servidores nem ouvido por ninguém.
          </p>
        </div>

        {status === 'denied' && (
          <p
            className="mt-4 rounded-xl border px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--danger-bg)',
              borderColor: 'var(--danger-border)',
              color: 'var(--danger-text)',
            }}
          >
            O navegador bloqueou o microfone. Se quiser tentar depois, clique no ícone
            de configurações ao lado da barra de endereço e permita o microfone.
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2">
          {status === 'granted' ? (
            <button
              type="button"
              onClick={() => window.close()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--primary-foreground)',
              }}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Fechar esta aba</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={status === 'requesting'}
              onClick={() => void requestMic()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--primary-foreground)',
              }}
            >
              <Mic className="h-4 w-4" />
              <span>
                {status === 'requesting'
                  ? 'Aguardando permissão…'
                  : 'Permitir microfone'}
              </span>
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
