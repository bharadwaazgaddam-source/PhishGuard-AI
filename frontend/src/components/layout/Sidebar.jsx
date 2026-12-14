import { useEffect } from 'react';
import { Shield, X } from 'lucide-react';

/**
 * Responsive navigation sidebar: persistent on lg+ screens, off-canvas drawer on mobile.
 */
export default function Sidebar({
  brandName = 'PhishGuard AI',
  items = [],
  activeItemId = null,
  onSelectItem = null,
  mobileOpen = false,
  onCloseMobile = null,
  footer = null,
  className = '',
}) {
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onCloseMobile?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleItemClick = (item, event) => {
    if (item.onClick) {
      item.onClick(event);
    }
    if (onSelectItem) {
      onSelectItem(item);
    }
    if (mobileOpen) {
      onCloseMobile?.();
    }
  };

  const navContent = (
    <div className="flex h-full flex-col bg-cyber-surface border-r border-cyber-border w-64">
      <div className="flex h-16 items-center justify-between px-5 border-b border-cyber-border shrink-0">
        <div className="flex items-center gap-2.5 font-semibold text-cyber-text tracking-tight">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-cyber-accent/15 border border-cyber-accent/30 text-cyber-accent">
            <Shield className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>{brandName}</span>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-lg p-1.5 text-cyber-muted hover:text-cyber-text hover:bg-cyber-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {items.map((item) => {
          const isActive =
            typeof item.active === 'boolean'
              ? item.active
              : activeItemId !== null && item.id === activeItemId;
          const Element = item.href ? 'a' : 'button';

          return (
            <Element
              key={item.id || item.label}
              href={item.href}
              type={item.href ? undefined : 'button'}
              onClick={(event) => handleItemClick(item, event)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-accent ${
                isActive
                  ? 'bg-cyber-accent/15 text-cyber-accent border border-cyber-accent/30'
                  : 'text-cyber-muted hover:text-cyber-text hover:bg-cyber-card/80 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                {item.icon && (
                  <span className="shrink-0 inline-flex" aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge && (
                <span className="shrink-0 rounded-full bg-cyber-card px-2 py-0.5 text-[11px] font-mono text-cyber-muted border border-cyber-border">
                  {item.badge}
                </span>
              )}
            </Element>
          );
        })}
      </nav>

      {footer && (
        <div className="border-t border-cyber-border p-4 shrink-0">{footer}</div>
      )}
    </div>
  );

  return (
    <>
      <aside className={`hidden lg:flex lg:shrink-0 ${className}`.trim()}>
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="relative z-10 flex h-full"
          >
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
