import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

export type ButtonLevel = 'primary' | 'secondary' | 'tertiary' | 'destructive';
export type ButtonSize = 'md' | 'lg' | 'touch';

const LEVEL_CLASSES: Record<ButtonLevel, string> = {
  primary:
    'border border-transparent bg-action bg-action-gradient text-action-contrast hover:bg-action-hover hover:bg-none active:brightness-95 shadow-rest',
  secondary: 'border border-border-strong bg-surface-panel text-primary hover:bg-surface-subtle',
  tertiary: 'text-action hover:bg-action-subtle',
  destructive: 'bg-danger text-danger-contrast hover:brightness-95',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'h-9 px-3 text-body',
  lg: 'h-10 px-4 text-body',
  touch: 'h-11 px-4 text-body',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  level?: ButtonLevel;
  size?: ButtonSize;
  /** Replaces the label while an action is in flight. Width is kept stable. */
  loading?: boolean;
  loadingLabel?: string;
  icon?: ReactNode;
}

/**
 * One primary button per view. The label states the result ("Verify and reserve
 * stock"), never "Submit" or "Continue". Primary carries a very small same-hue
 * lift, per DESIGN.md section 5.4, and presses with a subtle scale.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    level = 'secondary',
    size = 'md',
    loading = false,
    loadingLabel,
    icon,
    disabled,
    className = '',
    children,
    ...rest
  },
  ref,
) {
  const label = loading ? (loadingLabel ?? children) : children;

  return (
    <button
      ref={ref}
      type={rest.type ?? 'button'}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[
        'pressable inline-flex items-center justify-center gap-2 rounded-control font-medium',
        'transition-[background-color,color,filter,box-shadow] duration-fast ease-out-token',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none',
        LEVEL_CLASSES[level],
        SIZE_CLASSES[size],
        className,
      ].join(' ')}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : (
        icon
      )}
      <span className={loading ? 'opacity-80' : undefined}>{label}</span>
    </button>
  );
});
