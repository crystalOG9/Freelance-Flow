import { useState } from 'react';
import { ArrowLeft, Check, Moon, Sun } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

/**
 * Shared Hallmark editorial auth shell for Login and Registration views.
 * Keeps Light and Dark Mode parity, theme toggle state, edge-aligned nav,
 * and letter-close footer consistent across unauthenticated entry screens.
 */
export default function AuthPageShell({
  heading,
  lead,
  highlights = [],
  headerAction,
  footerAction,
  renderBackground,
  onNavigateLanding,
  children,
}) {
  const [isDark, setIsDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark'
  );

  const handleToggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem('freelanceflow_theme', nextDark ? 'dark' : 'light');
    } catch {
      // Ignore storage access errors in restricted frames
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--ff-cloud)] text-[var(--ff-graphite)]">
      {/* Single-Row Edge-Aligned Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--ff-border)] bg-[var(--ff-cloud)]/95 backdrop-blur-sm">
        <div className="max-w-[1312px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onNavigateLanding}
            aria-label="FreelanceFlow home"
            className="inline-flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--ff-coral)] cursor-pointer"
          >
            <BrandLogo markSize={32} textClassName="text-lg" />
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-9 h-9 rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] hover:border-[var(--ff-border-strong)] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={onNavigateLanding}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Home
            </button>

            {headerAction}
          </div>
        </div>
      </header>

      {/* Main Split Editorial Auth Stage */}
      <div className="relative flex-1 flex flex-col overflow-hidden">
        {typeof renderBackground === 'function' && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
            {renderBackground({ isDark })}
          </div>
        )}

        <main className="relative z-10 flex-1 flex items-center">
          <div className="max-w-[1312px] w-full mx-auto px-5 sm:px-8 py-10 sm:py-14 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
              {/* Left Context Column */}
              <div className="lg:col-span-6 lg:pt-4">
                <h1 className="font-display font-bold text-[2.5rem] sm:text-[3.25rem] lg:text-[4rem] leading-[1.06] tracking-[-0.03em] text-[var(--ff-graphite)]">
                  {heading}
                </h1>

                <p className="mt-5 text-base sm:text-lg leading-[1.55] text-[var(--ff-graphite-muted)] max-w-[44ch]">
                  {lead}
                </p>

                {highlights.length > 0 && (
                  <ul className="mt-10 pt-8 border-t border-[var(--ff-border)] space-y-5">
                    {highlights.map((item) => (
                      <li key={item.title} className="flex items-start gap-3">
                        <Check
                          className="w-4 h-4 text-[var(--ff-coral-text)] mt-1 shrink-0"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-display font-bold text-base text-[var(--ff-graphite)]">
                            {item.title}
                          </p>
                          <p className="mt-1 text-sm text-[var(--ff-graphite-muted)] leading-relaxed">
                            {item.detail}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Right Auth Card */}
              <div className="lg:col-span-5 lg:col-start-8">
                <div className="bg-[var(--ff-surface)] border border-[var(--ff-border-strong)] rounded-2xl p-6 sm:p-8 shadow-[var(--ff-shadow-card)]">
                  {children}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Letter Close Footer */}
      <footer className="relative z-20 bg-[var(--ff-sidebar-bg)] text-[var(--ff-sidebar-text)] border-t border-[var(--ff-sidebar-border)]">
        <div className="max-w-[1312px] mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateLanding}
              aria-label="Back to FreelanceFlow landing page"
              className="inline-flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--ff-coral)] cursor-pointer"
            >
              <BrandLogo dark markSize={28} />
            </button>
            <span className="text-xs text-[var(--ff-sidebar-text)]/65">
              Client CRM, time tracking, and invoicing.
            </span>
          </div>

          <div className="flex items-center gap-6 text-xs text-[var(--ff-sidebar-text)]/80">
            <button
              type="button"
              onClick={onNavigateLanding}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Home
            </button>
            {footerAction}
          </div>
        </div>
      </footer>
    </div>
  );
}
