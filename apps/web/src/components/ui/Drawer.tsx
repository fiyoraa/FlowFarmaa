import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface DrawerProps {
  open: boolean;
  /** Names the object the drawer holds: "Prescription RX-2026-0102". */
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Side the drawer enters from. The pharmacist detail panel slides from the right. */
  side?: 'right' | 'left';
}

/**
 * A side panel for the pharmacist detail on narrow screens.
 *
 * Escape closes, focus is trapped while open and returns to the trigger, and
 * the scrim carries no colour of its own. Below 640 px this becomes a full
 * page because the drawer would leave nothing readable behind it.
 */
export function Drawer({ open, title, onClose, children, side = 'right' }: DrawerProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;

    const onKeyDown = (event: KeyboardEvent) => {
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

    document.addEventListener('keydown', onKeyDown);
    const frame = requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>('button:not([disabled]), [href], input:not([disabled])')
        ?.focus();
    });
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      cancelAnimationFrame(frame);
      returnFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0"
        style={{ backgroundColor: 'var(--scrim)' }}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={[
          'overlay-surface overlay-enter absolute inset-y-0 flex w-full max-w-[560px] flex-col',
          side === 'right' ? 'right-0 rounded-l-dialog' : 'left-0 rounded-r-dialog',
        ].join(' ')}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 id={titleId} className="truncate text-subsection-title text-primary">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close panel"
            onClick={onClose}
            className="rounded-control p-2 text-secondary hover:bg-surface-subtle"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
