import { useId } from 'react';

/**
 * Accessible form input with label, helper text, error state, and icon slots.
 */
export default function Input({
  id,
  label = null,
  error = null,
  helperText = null,
  leftIcon = null,
  rightElement = null,
  required = false,
  className = '',
  inputClassName = '',
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  const describedBy = [
    error ? errorId : null,
    helperText ? helperId : null,
  ]
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <div className={`w-full ${className}`.trim()}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-cyber-text mb-1.5"
        >
          {label}
          {required && (
            <span className="text-cyber-danger ml-1" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span
            className="absolute left-3 text-cyber-muted pointer-events-none inline-flex"
            aria-hidden="true"
          >
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`w-full rounded-lg bg-cyber-surface border px-3.5 py-2.5 text-sm text-cyber-text placeholder:text-cyber-muted transition-colors duration-150 focus:outline-none focus:ring-2 disabled:opacity-50 disabled:cursor-not-allowed ${
            leftIcon ? 'pl-10' : ''
          } ${rightElement ? 'pr-10' : ''} ${
            error
              ? 'border-cyber-danger focus:border-cyber-danger focus:ring-cyber-danger/30'
              : 'border-cyber-border focus:border-cyber-accent focus:ring-cyber-accent/30'
          } ${inputClassName}`.trim()}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-2.5 inline-flex items-center">
            {rightElement}
          </div>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-cyber-danger">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p id={helperId} className="mt-1.5 text-xs text-cyber-muted">
          {helperText}
        </p>
      )}
    </div>
  );
}
