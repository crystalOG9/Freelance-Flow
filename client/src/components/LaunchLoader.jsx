import { useEffect, useState } from 'react';

const CURTAIN_HOLD_MS = 2400;
const CURTAIN_SPLIT_MS = 1020;

/**
 * Staggered 3-bar FreelanceFlow emblem animated left-to-right.
 */
export function BrandLoomMark({ loop = false, className = '' }) {
  return (
    <div
      className={`ff-loom-tile w-20 h-20 rounded-2xl border border-[var(--ff-sidebar-border)] bg-[var(--ff-pro-avatar-bg)] flex flex-col justify-center px-4 gap-2.5 shadow-[var(--ff-shadow-modal)] ${
        loop ? 'ff-loom-infinite' : ''
      } ${className}`}
    >
      <div className="ff-loom-bar-1 h-2.5 rounded-full w-full bg-[var(--ff-sidebar-text)]" />
      <div className="ff-loom-bar-2 h-2.5 rounded-full w-[78%] bg-[var(--ff-coral)]" />
      <div className="ff-loom-bar-3 h-2 rounded-full w-[48%] bg-[var(--ff-peach)]" />
    </div>
  );
}

/**
 * Initial full-screen FreelanceFlow preloader combining the staggered 3-bar loom
 * sequence (~2.4s) with a smooth vertical Graphite split-curtain reveal (~1s).
 */
export default function LaunchLoader({ ready = true }) {
  const [reducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [beatElapsed, setBeatElapsed] = useState(() => reducedMotion);
  const [opening, setOpening] = useState(() => reducedMotion && ready);
  const [dismissed, setDismissed] = useState(() => reducedMotion && ready);

  useEffect(() => {
    if (reducedMotion) return undefined;
    const timer = window.setTimeout(() => {
      setBeatElapsed(true);
    }, CURTAIN_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [reducedMotion]);

  useEffect(() => {
    if (dismissed || !ready || !beatElapsed) return undefined;

    if (reducedMotion) {
      const doneNow = window.setTimeout(() => {
        setOpening(true);
        setDismissed(true);
      }, 0);
      return () => window.clearTimeout(doneNow);
    }

    const openTimer = window.setTimeout(() => {
      setOpening(true);
    }, 0);
    const doneTimer = window.setTimeout(() => {
      setDismissed(true);
    }, CURTAIN_SPLIT_MS);

    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(doneTimer);
    };
  }, [ready, beatElapsed, dismissed, reducedMotion]);

  if (dismissed) return null;

  return (
    <div
      aria-hidden="true"
      role="presentation"
      className={`fixed inset-0 z-[100] overflow-hidden select-none ${
        opening ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      {/* Upper Curtain */}
      <div
        className="absolute inset-x-0 top-0 h-1/2 bg-[var(--ff-sidebar-bg)] transition-transform duration-[980ms] ease-[cubic-bezier(0.76,0,0.24,1)]"
        style={{ transform: opening ? 'translateY(-102%)' : 'translateY(0%)' }}
      />

      {/* Lower Curtain */}
      <div
        className="absolute inset-x-0 bottom-0 h-1/2 bg-[var(--ff-sidebar-bg)] transition-transform duration-[980ms] ease-[cubic-bezier(0.76,0,0.24,1)]"
        style={{ transform: opening ? 'translateY(102%)' : 'translateY(0%)' }}
      />

      {/* Centered 3-Bar Loom Emblem */}
      <div
        className="absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          opacity: opening ? 0 : 1,
          transform: opening ? 'scale(0.9)' : 'scale(1)',
        }}
      >
        <BrandLoomMark />
      </div>
    </div>
  );
}
