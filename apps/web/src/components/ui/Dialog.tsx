import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';

export interface DialogProps {
  open: boolean;
  /** Names the object: "Discard batch INS-2026-A1". */
  title: string;
  /** One sentence stating the quantity and the consequence. */
  description?: string;
  onClose: () => void;
  children?: ReactNode;
  /** Repeats the verb: "Discard 6 units". Destructive dialogs pass level. */
  confirmLabel?: string;
  onConfirm?: () => void;
  confirmLevel?: 'primary' | 'destructive';
  confirmLoading?: boolean;
  cancelLabel?: string;
}

/**
 * Confirmation and short forms only. Escape closes, focus is trapped while open
 * and returns to the trigger on close, and the title id is per instance.
 */
export function Dialog({
  open,
  title,
  description,
  onClose,
  children,
  confirmLabel,
  onConfirm,
  confirmLevel = 'primary',
  confirmLoading = false,
  cancelLabel = 'Cancel',
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    returnFocusRef.current = document.activeElement as HTMLElement | null;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const raf = requestAnimationFrame(() => {
      const focusable = panelRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
      );
      focusable?.focus();
    });

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      cancelAnimationFrame(raf);
      returnFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className="relative z-10 w-full max-w-lg rounded-panel border border-border bg-surface-panel p-6 shadow-overlay"
      >
        <h2 id={titleId} className="text-section-title text-primary">
          {title}
        </h2>
        {description ? (
          <p id={descriptionId} className="mt-2 text-body text-secondary">
            {description}
          </p>
        ) : null}

        {children ? <div className="mt-4">{children}</div> : null}

        {onConfirm ? (
          <div className="mt-6 flex justify-end gap-2">
            <Button level="secondary" onClick={onClose}>
              {cancelLabel}
            </Button>
            <Button
              level={confirmLevel}
              onClick={onConfirm}
              loading={confirmLoading}
              loadingLabel={confirmLabel}
            >
              {confirmLabel}
            </Button>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
