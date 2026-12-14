import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-cyber-cta hover:bg-cyber-ctaHover text-white border-transparent shadow-sm shadow-cyber-cta/25',
  secondary:
    'bg-cyber-card hover:bg-cyber-border/70 text-cyber-text border-cyber-border',
  outline:
    'bg-transparent hover:bg-cyber-card text-cyber-text border-cyber-border hover:border-cyber-accent/60',
  ghost:
    'bg-transparent hover:bg-cyber-card/80 text-cyber-muted hover:text-cyber-text border-transparent',
  danger:
    'bg-cyber-danger/15 hover:bg-cyber-danger/25 text-cyber-danger border-cyber-danger/40',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-md',
  md: 'h-10 px-4 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-base gap-2.5 rounded-lg',
};

/**
 * Reusable accessible button with cyber theme variants and loading state.
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  leftIcon = null,
  rightIcon = null,
  className = '',
  children,
  ...props
}) {
  const isDisabled = disabled || loading;
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center font-medium border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent focus-visible:ring-offset-2 focus-visible:ring-offset-cyber-bg disabled:opacity-50 disabled:cursor-not-allowed ${variantClass} ${sizeClass} ${className}`.trim()}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!loading && rightIcon && (
        <span className="shrink-0 inline-flex">{rightIcon}</span>
      )}
    </button>
  );
}
