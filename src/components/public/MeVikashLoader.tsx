import React from 'react';

interface MeVikashLoaderProps {
  compact?: boolean;
  label?: string;
}

/**
 * Reusable theme-adaptive HOPG lattice & STM tunneling probe logo animation
 * for lazy-loaded routes and interactive transitions.
 */
export function MeVikashLoader({ compact = false, label }: MeVikashLoaderProps) {
  return (
    <div
      role="status"
      aria-label={label || 'Loading meVikash'}
      className={`flex flex-col items-center justify-center gap-5 bg-[var(--bg-canvas)] text-[var(--text-primary)] ${
        compact ? 'min-h-[320px] py-16' : 'min-h-[calc(100vh-4rem)] py-24'
      }`}
    >
      <div className={`relative flex items-center justify-center ${compact ? 'w-20 h-20' : 'w-28 h-28'}`} aria-hidden="true">
        <div
          className="absolute inset-0 rounded-full border border-dashed border-[var(--accent-border)] opacity-60 animate-spin"
          style={{ animationDuration: '9s' }}
        />
        <svg
          className={`relative z-10 overflow-visible ${compact ? 'w-14 h-14' : 'w-20 h-20'}`}
          viewBox="0 0 100 100"
          fill="none"
        >
          <polygon
            points="50,8 86.4,29 86.4,71 50,92 13.6,71 13.6,29"
            stroke="var(--accent)"
            strokeWidth="1.9"
            fill="var(--bg-surface)"
          />
          <polygon
            points="50,24 72,50 50,76 28,50"
            stroke="var(--text-primary)"
            strokeOpacity="0.72"
            strokeWidth="1.2"
          />
          <circle cx="50" cy="50" r="6" fill="var(--accent)" className="animate-pulse" />
          <circle cx="50" cy="8" r="3.4" fill="var(--accent)" />
          <circle cx="86.4" cy="71" r="3.4" fill="var(--accent)" />
          <circle cx="13.6" cy="71" r="3.4" fill="var(--accent)" />
        </svg>
      </div>
      <div className="font-display text-lg tracking-[-0.02em] leading-none">
        <span className="font-normal text-[var(--text-primary)]">me</span>
        <span className="font-semibold text-[var(--accent-text)]">Vikash</span>
      </div>
      {label ? (
        <p className="text-[11px] font-mono tracking-[0.18em] uppercase text-zinc-400">
          {label}
        </p>
      ) : null}
    </div>
  );
}
