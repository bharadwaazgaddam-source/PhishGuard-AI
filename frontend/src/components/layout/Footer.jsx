import { Shield } from 'lucide-react';

/**
 * Responsive dark navy footer with brand summary and optional links.
 */
export default function Footer({
  brandName = 'PhishGuard AI',
  tagline = 'AI-assisted phishing detection & threat triage.',
  links = [],
  copyright = null,
  className = '',
}) {
  const year = new Date().getFullYear();

  return (
    <footer
      className={`border-t border-cyber-border bg-cyber-surface text-sm text-cyber-muted ${className}`.trim()}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-cyber-text font-semibold">
            <Shield className="h-4 w-4 text-cyber-accent" aria-hidden="true" />
            <span>{brandName}</span>
          </div>
          {tagline && <p className="text-xs text-cyber-muted">{tagline}</p>}
        </div>

        {links.length > 0 && (
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
            {links.map((link) => (
              <a
                key={link.label}
                href={link.href || '#'}
                onClick={link.onClick}
                className="text-xs text-cyber-muted hover:text-cyber-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent rounded"
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}

        <p className="text-xs text-cyber-muted">
          {copyright || `© ${year} ${brandName}. All rights reserved.`}
        </p>
      </div>
    </footer>
  );
}
