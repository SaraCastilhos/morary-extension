import { useEffect, type ReactNode } from 'react';

interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
  children?: ReactNode;
}

/**
 * Modal de confirmação acessível compartilhado (Diário e Humor).
 * Usa apenas tokens de `src/styles/tokens.css` para leitura confortável
 * tanto no modo claro quanto no escuro.
 */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  onCancel,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[2px]"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)' }}
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="w-full max-w-[340px] rounded-3xl border p-5 shadow-lg animate-fade-up"
        style={{ backgroundColor: 'var(--card)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3
          id="confirm-dialog-title"
          className="font-display text-lg font-semibold text-[var(--foreground)]"
        >
          {title}
        </h3>

        <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted-foreground)]">
          {description}
        </p>

        {children && (
          <div
            className="mt-3 rounded-xl border px-3 py-2 text-[11px]"
            style={{ backgroundColor: 'var(--background)' }}
          >
            {children}
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-full border py-2 text-xs font-medium transition-colors hover:bg-[var(--muted)]"
            style={{
              backgroundColor: 'var(--background)',
              color: 'var(--foreground)',
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 rounded-full border py-2 text-xs font-medium transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--danger-bg)',
              borderColor: 'var(--danger-border)',
              color: 'var(--danger-text)',
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
