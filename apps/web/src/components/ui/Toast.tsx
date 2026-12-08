/* eslint-disable react-refresh/only-export-components */
import { X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';

export type ToastTone = 'ok' | 'danger';

export interface ToastMessage {
  id: number;
  /** The action's own verb: "Prescription verified". */
  message: string;
  tone: ToastTone;
  /** Reversible actions offer Undo. Stock and safety actions never do. */
  onUndo?: () => void;
}

interface ToastContextValue {
  /** Raise a confirmation. Errors stay until dismissed. */
  show: (toast: Omit<ToastMessage, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * A toast that offers Undo stays long enough to read the message and act on
 * it: 8 seconds, or 5 seconds when there is nothing to undo.
 */
const AUTO_DISMISS_MS = 5000;
const AUTO_DISMISS_UNDO_MS = 8000;

const TONE_CLASS: Record<ToastTone, string> = {
  ok: 'border-ok text-ok',
  danger: 'border-danger text-danger',
};

/**
 * One toast region per app shell, bottom right on desktop and bottom on
 * phones. Confirmations leave on their own; errors stay until dismissed and
 * say what to do next. No exclamation marks, no "Success!".
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const show = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = nextId.current++;
      setToasts((current) => [...current, { ...toast, id }]);
      if (toast.tone === 'ok') {
        const timer = window.setTimeout(
          () => dismiss(id),
          toast.onUndo ? AUTO_DISMISS_UNDO_MS : AUTO_DISMISS_MS,
        );
        timers.current.set(id, timer);
      }
    },
    [dismiss],
  );

  useEffect(() => {
    const timersAtUnmount = timers.current;
    return () => {
      for (const timer of timersAtUnmount.values()) window.clearTimeout(timer);
      timersAtUnmount.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          aria-atomic="false"
          className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:items-end"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role={toast.tone === 'danger' ? 'alert' : 'status'}
              className={[
                'overlay-enter pointer-events-auto flex w-full max-w-sm items-start justify-between gap-3 rounded-panel border bg-surface-panel p-3 shadow-overlay',
                TONE_CLASS[toast.tone],
              ].join(' ')}
            >
              <p className="min-w-0 text-body text-primary">{toast.message}</p>
              <div className="flex shrink-0 items-center gap-1">
                {toast.onUndo ? (
                  <Button
                    level="tertiary"
                    size="md"
                    onClick={() => {
                      toast.onUndo?.();
                      dismiss(toast.id);
                    }}
                  >
                    Undo
                  </Button>
                ) : null}
                <button
                  type="button"
                  aria-label="Dismiss"
                  onClick={() => dismiss(toast.id)}
                  className="rounded-control p-1.5 text-secondary hover:bg-surface-subtle"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

const NOOP_TOASTS: ToastContextValue = { show: () => undefined };

/**
 * The toast API. A component rendered outside the shell (a unit test, or a
 * page mounted on its own) gets a silent no-op rather than a crash, because a
 * missing confirmation is a smaller failure than a blank screen.
 */
export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  return context ?? NOOP_TOASTS;
}
