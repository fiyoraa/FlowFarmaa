import { Check, Loader2 } from 'lucide-react';
import { getFriendlyErrorMessage } from '../../api/error-messages';
import { InlineBanner } from './InlineBanner';
import { Skeleton } from './Skeleton';

export function LoadingState({ label = 'Loading records' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3 py-4">
      <span className="flex items-center gap-2 text-caption text-tertiary">
        <Loader2 aria-hidden="true" className="h-3.5 w-3.5 motion-safe:animate-spin" />
        {label}
      </span>
      <Skeleton count={4} />
    </div>
  );
}

export function ErrorAlert({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null;
  const message = getFriendlyErrorMessage(error);

  return (
    <InlineBanner
      family="danger"
      action={
        onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-control border border-danger px-3 py-1 text-caption font-medium text-danger hover:bg-danger-subtle"
          >
            Try again
          </button>
        ) : undefined
      }
    >
      <p>{message}</p>
    </InlineBanner>
  );
}

/**
 * Confirms what happened using the action's own verb: "Prescription verified".
 * A banner is used rather than a transient toast so the confirmation stays
 * readable for a slow reader; the app shell also raises a toast for actions.
 */
export function SuccessBanner({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss?: () => void;
}) {
  if (!message) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 rounded-panel border border-ok bg-ok-subtle p-3 text-body text-ok"
    >
      <div className="flex items-center gap-2">
        <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
        <p>{message}</p>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 text-caption font-medium text-ok underline hover:no-underline"
        >
          Dismiss
        </button>
      ) : null}
    </div>
  );
}

/** Re-export so screens that only import from StateFeedback keep working. */
export { EmptyState, EmptyStateArt } from './EmptyState';

