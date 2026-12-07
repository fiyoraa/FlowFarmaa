import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

export type ButtonLevel = 'primary' | 'secondary' | 'tertiary' | 'destructive';
export type ButtonSize = 'md' | 'lg' | 'touch';

const LEVEL_CLASSES: Record<ButtonLevel, string> = {
  primary: 'bg-accent text-accent-contrast hover:bg-accent-hover',
  secondary: 'border border-border-strong bg-transparent text-primary hover:bg-surface-subtle',
  tertiary: 'text-accent hover:underline',
  destructive: 'bg-danger text-danger-contrast hover:opacity-90',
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
 * stock"), never "Submit" or "Continue". See docs/design-system.md section 6.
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
        'inline-flex items-center justify-center gap-2 rounded-control font-medium',
        'transition-colors duration-150 ease-out',
        'disabled:cursor-not-allowed disabled:opacity-50',
        LEVEL_CLASSES[level],
        SIZE_CLASSES[size],
        className,
      ].join(' ')}
      {...rest}
    >
      {icon}
      <span className={loading ? 'opacity-70' : undefined}>{label}</span>
    </button>
  );
});
