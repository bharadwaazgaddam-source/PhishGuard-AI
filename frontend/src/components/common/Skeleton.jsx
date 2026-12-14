/**
 * Accessible loading placeholder with text, rectangle, circle, and card variants.
 */
export default function Skeleton({
  variant = 'text',
  width,
  height,
  lines = 1,
  className = '',
}) {
  if (variant === 'circle') {
    return (
      <div
        aria-hidden="true"
        className={`animate-pulse rounded-full bg-cyber-border/60 ${className}`.trim()}
        style={{ width: width || '2.5rem', height: height || '2.5rem' }}
      />
    );
  }

  if (variant === 'card') {
    return (
      <div
        aria-hidden="true"
        className={`animate-pulse rounded-xl border border-cyber-border bg-cyber-card p-5 space-y-3 ${className}`.trim()}
        style={{ width, height }}
      >
        <div className="h-4 w-1/3 rounded bg-cyber-border/70" />
        <div className="h-7 w-1/2 rounded bg-cyber-border/60" />
        <div className="h-3 w-2/3 rounded bg-cyber-border/50" />
      </div>
    );
  }

  if (variant === 'rect') {
    return (
      <div
        aria-hidden="true"
        className={`animate-pulse rounded-lg bg-cyber-border/60 ${className}`.trim()}
        style={{ width: width || '100%', height: height || '1.25rem' }}
      />
    );
  }

  const lineCount = Math.max(1, lines);
  return (
    <div aria-hidden="true" className={`space-y-2 ${className}`.trim()} style={{ width }}>
      {Array.from({ length: lineCount }).map((_, idx) => (
        <div
          key={idx}
          className={`animate-pulse h-3.5 rounded bg-cyber-border/60 ${
            idx === lineCount - 1 && lineCount > 1 ? 'w-3/4' : 'w-full'
          }`}
          style={{ height }}
        />
      ))}
    </div>
  );
}
