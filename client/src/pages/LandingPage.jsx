import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Moon,
  Sun,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import RisographSheet from '../components/RisographSheet';
import { Badge, Button } from '../components/ui';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';

const CAPABILITIES = [
  {
    id: 'crm',
    shortLabel: 'Client Ledger',
    title: 'CRM with Snapshotted Rates',
    description:
      'Store client contacts, default currencies, and hourly billing rates. Rate changes never rewrite historical logged hours.',
    previewTitle: 'Client Rate Snapshot',
    previewBadge: 'Locked on Entry',
    previewRows: [
      { label: 'Example Studio Ltd', detail: 'Active client rate · USD', value: 'Rate Locked' },
      { label: 'Past Logged Hours', detail: 'Historical hourly rate preserved', value: 'Immutable' },
      { label: 'Billing Contact', detail: 'Primary invoice recipient', value: 'billing@example.com' },
    ],
    previewNote: 'Updating a client hourly rate only applies to future time entries and projects.',
  },
  {
    id: 'projects',
    shortLabel: 'Scope & Tasks',
    title: 'Linear-Speed Projects & Tasks',
    description:
      'Track deliverable checklists, deadlines, and live budget burn bars across every active client engagement.',
    previewTitle: 'Engagement Burn Monitor',
    previewBadge: 'On Track',
    previewRows: [
      { label: 'Client Portal Build', detail: 'Hours rolled into budget tracker', value: 'On Track' },
      { label: 'Component Token Audit', detail: 'Deliverable milestone', value: 'Completed' },
      { label: 'Checkout Flow QA', detail: 'Scheduled sprint deliverable', value: 'In Progress' },
    ],
    previewNote: 'Logged hours roll straight into project utilization without manual spreadsheets.',
  },
  {
    id: 'stopwatch',
    shortLabel: 'Live Timer',
    title: 'Persistent Cross-Page Stopwatch',
    description:
      'Start a live session from the utility bar and keep timing smoothly as you move between clients, tasks, and invoices.',
    previewTitle: 'Single-Timer Persistence',
    previewBadge: 'Server Verified',
    previewRows: [
      { label: 'Active Session Rule', detail: 'Prevents overlapping clocks', value: 'Single timer' },
      { label: 'Route Navigation', detail: 'Stays pinned across workspace', value: 'Persisted' },
      { label: 'Manual Entry Support', detail: 'Backfill start and end times', value: 'Supported' },
    ],
    previewNote: 'Stopping the timer records a rounded minor-unit entry linked to your project.',
  },
  {
    id: 'invoicing',
    shortLabel: 'Minor-Unit Billing',
    title: 'Atomic Invoicing & PDF Export',
    description:
      'Lock unbilled logs inside transactional invoices with tax, discounts, payment status tracking, and clean Pro PDFs.',
    previewTitle: 'Transactional Invoice Lock',
    previewBadge: 'Pro PDF Ready',
    previewRows: [
      { label: 'Locked Unbilled Entries', detail: 'Duplicate billing prevented', value: 'Locked' },
      { label: 'Discounts & Tax Math', detail: 'Exact minor-unit rounding', value: 'Exact' },
      { label: 'Payment Status & PDF', detail: 'Ready for client delivery', value: 'Verified' },
    ],
    previewNote: 'Every billed session is locked atomically so hours cannot be invoiced twice.',
  },
];

const WORKFLOW_STEPS = [
  {
    id: 'setup',
    title: 'Organize clients & engagements',
    description:
      'Create client profiles with default hourly rates, then scope project budgets and milestone tasks.',
  },
  {
    id: 'track',
    title: 'Track every billable hour',
    description:
      'Run the always-visible stopwatch or add manual time entries; each record snapshots its exact hourly rate.',
  },
  {
    id: 'bill',
    title: 'Generate & reconcile invoices',
    description:
      'Filter unbilled sessions, preview totals in minor units, mark partial or full payments, and export PDFs.',
  },
];

const HERO_PILLARS = [
  {
    id: 'crm',
    title: 'Client CRM',
    detail: 'Rate snapshotting and currency defaults per client.',
  },
  {
    id: 'budgets',
    title: 'Project Budgets',
    detail: 'Deliverable checklists and live hour burn tracking.',
  },
  {
    id: 'stopwatch',
    title: 'Live Stopwatch',
    detail: 'Persistent timer with single-session enforcement.',
  },
  {
    id: 'invoicing',
    title: 'PDF Invoicing',
    detail: 'Transactional unbilled locking and payment tracking.',
  },
];

export default function LandingPage({
  onNavigateLogin,
  onNavigateRegister,
  onWorkspaceEntered,
}) {
  const { enterDemoWorkspace } = useAuth();
  const { toastSuccess, toastError } = useToast();

  const [enteringDemo, setEnteringDemo] = useState(false);
  const [isDark, setIsDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark'
  );
  const [activeCapabilityIdx, setActiveCapabilityIdx] = useState(0);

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

  const handleTryDemo = async () => {
    setEnteringDemo(true);
    try {
      await enterDemoWorkspace();
      toastSuccess('Demo workspace ready.');
      onWorkspaceEntered?.();
    } catch (err) {
      toastError(err?.message || 'Unable to launch the local demo workspace.');
    } finally {
      setEnteringDemo(false);
    }
  };

  const activeCapability = CAPABILITIES[activeCapabilityIdx] || CAPABILITIES[0];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--ff-cloud)] text-[var(--ff-graphite)] relative">
      {/* Full-Page Tactile Risograph Cotton Sheet & Dry-Brush Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
        <RisographSheet isDark={isDark} />
      </div>

      {/* Sticky Single-Row Edge-Aligned Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--ff-border)] bg-[var(--ff-cloud)]/90 backdrop-blur-sm">
        <div className="max-w-[1312px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <a
            href="#top"
            aria-label="FreelanceFlow home"
            className="inline-flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--ff-coral)] shrink-0"
          >
            <BrandLogo markSize={30} textClassName="text-base sm:text-lg" />
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-8">
            <a
              href="#features"
              className="text-sm font-medium text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] transition-colors"
            >
              Features
            </a>
            <a
              href="#workflow"
              className="text-sm font-medium text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] transition-colors"
            >
              How it works
            </a>
            <a
              href="#pricing"
              className="text-sm font-medium text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] transition-colors"
            >
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] hover:border-[var(--ff-border-strong)] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={onNavigateLogin}
              className="px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Sign in
            </button>

            <Button variant="secondary" size="sm" onClick={onNavigateRegister} className="px-2.5 sm:px-3">
              Get started
            </Button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 relative z-10">
        {/* Band 1: Full-Width Left-Aligned Editorial Hero */}
        <section aria-labelledby="hero-heading" className="relative">
          <div className="max-w-[1312px] mx-auto px-5 sm:px-8 pt-12 pb-14 sm:pt-16 sm:pb-16 lg:pt-20 lg:pb-16">
            <div className="max-w-5xl">
              <h1
                id="hero-heading"
                className="font-display font-bold text-[2.75rem] sm:text-[3.75rem] lg:text-[4.5rem] leading-[1.04] tracking-[-0.032em] text-[var(--ff-graphite)]"
              >
                Run freelance work with structured calm.
              </h1>

              <p className="mt-6 text-base sm:text-lg lg:text-xl leading-[1.55] text-[var(--ff-graphite-muted)] max-w-2xl">
                Manage client accounts, project budgets, live timer hours, and PDF invoices.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button variant="primary" size="lg" onClick={onNavigateRegister}>
                  Create Free Account
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Button>

                <Button
                  variant="secondary"
                  size="lg"
                  onClick={handleTryDemo}
                  loading={enteringDemo}
                >
                  Explore Local Demo Workspace
                </Button>
              </div>
            </div>

            <div className="mt-12 sm:mt-14 pt-8 border-t border-[var(--ff-border)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              {HERO_PILLARS.map((item) => (
                <div key={item.id}>
                  <p className="font-display font-bold text-base text-[var(--ff-graphite)]">
                    {item.title}
                  </p>
                  <p className="mt-1.5 text-sm text-[var(--ff-graphite-muted)] leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Band 2: Interactive Capabilities Switcher */}
        <section
          id="features"
          aria-labelledby="features-heading"
          className="bg-[var(--ff-surface)]/55 border-y border-[var(--ff-border)]"
        >
          <div className="max-w-[1312px] mx-auto px-5 sm:px-8 py-16 sm:py-24">
            <div className="max-w-2xl">
              <h2
                id="features-heading"
                className="font-display font-bold text-[1.875rem] sm:text-[2.5rem] lg:text-[2.75rem] leading-[1.1] tracking-[-0.025em] text-[var(--ff-graphite)]"
              >
                One pipeline from rate to invoice.
              </h2>
              <p className="mt-4 text-base sm:text-lg text-[var(--ff-graphite-muted)] leading-relaxed">
                Every rate, logged session, and project milestone stays linked inside one financial ledger.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              {/* Hairline Capability List (No Icon Boxes) */}
              <div
                role="tablist"
                aria-label="Core workspace capabilities"
                className="lg:col-span-6 border-y border-[var(--ff-border)] divide-y divide-[var(--ff-border)]"
              >
                {CAPABILITIES.map((cap, idx) => {
                  const isSelected = activeCapabilityIdx === idx;
                  return (
                    <button
                      key={cap.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setActiveCapabilityIdx(idx)}
                      className={`w-full text-left py-5 px-4 border-l-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--ff-cloud)] border-l-[var(--ff-coral)]'
                          : 'bg-transparent border-l-transparent hover:bg-[var(--ff-surface-subtle)]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-4">
                        <h3 className="font-display font-bold text-lg text-[var(--ff-graphite)]">
                          {cap.title}
                        </h3>
                        <span className="text-xs font-medium text-[var(--ff-coral-text)] shrink-0">
                          {cap.shortLabel}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-[var(--ff-graphite-muted)] leading-relaxed">
                        {cap.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Active Capability Detail Panel */}
              <div className="lg:col-span-6">
                <div className="bg-[var(--ff-cloud)] border border-[var(--ff-border)] rounded-2xl p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--ff-border)]">
                    <div>
                      <p className="text-xs font-medium text-[var(--ff-coral-text)]">
                        {activeCapability.shortLabel}
                      </p>
                      <h3 className="font-display font-bold text-xl text-[var(--ff-graphite)] mt-0.5">
                        {activeCapability.previewTitle}
                      </h3>
                    </div>
                    <Badge variant="success">{activeCapability.previewBadge}</Badge>
                  </div>

                  <div className="mt-5 space-y-3">
                    {activeCapability.previewRows.map((row) => (
                      <div
                        key={row.label}
                        className="p-4 rounded-xl bg-[var(--ff-surface)] border border-[var(--ff-border)] flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--ff-graphite)] truncate">
                            {row.label}
                          </p>
                          <p className="text-xs text-[var(--ff-graphite-muted)] mt-0.5">
                            {row.detail}
                          </p>
                        </div>
                        <span className="font-mono-num text-sm font-semibold text-[var(--ff-graphite)] shrink-0">
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="mt-5 text-xs text-[var(--ff-graphite-muted)] leading-relaxed">
                    {activeCapability.previewNote}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Band 3: Ordered Workflow Columns */}
        <section id="workflow" aria-labelledby="workflow-heading">
          <div className="max-w-[1312px] mx-auto px-5 sm:px-8 py-16 sm:py-24">
            <div className="max-w-2xl">
              <h2
                id="workflow-heading"
                className="font-display font-bold text-[1.875rem] sm:text-[2.5rem] lg:text-[2.75rem] leading-[1.1] tracking-[-0.025em] text-[var(--ff-graphite)]"
              >
                Three steps to settled revenue.
              </h2>
              <p className="mt-4 text-base sm:text-lg text-[var(--ff-graphite-muted)] leading-relaxed">
                Configure rates once per client, record work anywhere in the workspace, and close out clean invoices.
              </p>
            </div>

            <ol className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10 mt-12">
              {WORKFLOW_STEPS.map((item) => (
                <li
                  key={item.id}
                  className="border-t-2 border-[var(--ff-border-strong)] pt-6"
                >
                  <h3 className="font-display font-bold text-xl text-[var(--ff-graphite)]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm sm:text-base text-[var(--ff-graphite-muted)] leading-relaxed">
                    {item.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Band 4: Equal-Surface Tier Comparison */}
        <section
          id="pricing"
          aria-labelledby="pricing-heading"
          className="bg-[var(--ff-surface)]/55 border-t border-[var(--ff-border)]"
        >
          <div className="max-w-[1312px] mx-auto px-5 sm:px-8 py-16 sm:py-24">
            <div className="max-w-2xl">
              <h2
                id="pricing-heading"
                className="font-display font-bold text-[1.875rem] sm:text-[2.5rem] lg:text-[2.75rem] leading-[1.1] tracking-[-0.025em] text-[var(--ff-graphite)]"
              >
                Start free, move to Pro anytime.
              </h2>
              <p className="mt-4 text-base sm:text-lg text-[var(--ff-graphite-muted)] leading-relaxed">
                Toggle between Free and Pro directly in Settings when exploring this local workspace.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 mt-10 items-stretch">
              {/* Free Plan */}
              <div className="bg-[var(--ff-cloud)] border border-[var(--ff-border)] rounded-2xl p-7 sm:p-8 flex flex-col">
                <p className="text-xs font-medium text-[var(--ff-graphite-muted)]">Starter</p>
                <h3 className="font-display font-bold text-2xl text-[var(--ff-graphite)] mt-1">
                  Free
                </h3>
                <p className="mt-3 flex items-baseline gap-2">
                  <span className="font-display font-bold text-4xl text-[var(--ff-graphite)]">
                    $0
                  </span>
                  <span className="text-sm text-[var(--ff-graphite-muted)]">/ forever</span>
                </p>

                <ul className="mt-6 pt-6 border-t border-[var(--ff-border)] space-y-3 text-sm text-[var(--ff-graphite-muted)] flex-1">
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[var(--ff-graphite-muted)] mt-0.5 shrink-0" aria-hidden="true" />
                    Up to two active client accounts
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[var(--ff-graphite-muted)] mt-0.5 shrink-0" aria-hidden="true" />
                    Unlimited projects, tasks, and time entries
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[var(--ff-graphite-muted)] mt-0.5 shrink-0" aria-hidden="true" />
                    Persistent stopwatch &amp; in-app invoice previews
                  </li>
                </ul>

                <div className="mt-8">
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={onNavigateRegister}
                    className="w-full"
                  >
                    Start on Free
                  </Button>
                </div>
              </div>

              {/* Pro Plan — Same Surface Polarity, Highlighted by Border + Badge + CTA */}
              <div className="bg-[var(--ff-cloud)] border-2 border-[var(--ff-coral)] rounded-2xl p-7 sm:p-8 flex flex-col">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-[var(--ff-coral-text)]">Full Suite</p>
                  <Badge variant="coral">Pro Workspace</Badge>
                </div>
                <h3 className="font-display font-bold text-2xl text-[var(--ff-graphite)] mt-1">
                  Pro
                </h3>
                <p className="mt-3 flex items-baseline gap-2">
                  <span className="font-display font-bold text-4xl text-[var(--ff-graphite)]">
                    Workspace Pro
                  </span>
                  <span className="text-sm text-[var(--ff-graphite-muted)]">
                    included in local toggle
                  </span>
                </p>

                <ul className="mt-6 pt-6 border-t border-[var(--ff-border)] space-y-3 text-sm text-[var(--ff-graphite)] flex-1">
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[var(--ff-coral-text)] mt-0.5 shrink-0" aria-hidden="true" />
                    Unlimited client accounts
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[var(--ff-coral-text)] mt-0.5 shrink-0" aria-hidden="true" />
                    Protected print-ready PDF invoice exports
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[var(--ff-coral-text)] mt-0.5 shrink-0" aria-hidden="true" />
                    Full revenue breakdown &amp; payment audit history
                  </li>
                </ul>

                <div className="mt-8">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={handleTryDemo}
                    loading={enteringDemo}
                    className="w-full"
                  >
                    Launch Demo Workspace
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Letter Close Footer */}
      <footer className="relative z-20 bg-[var(--ff-sidebar-bg)] text-[var(--ff-sidebar-text)] border-t border-[var(--ff-sidebar-border)]">
        <div className="max-w-[1312px] mx-auto px-5 sm:px-8 py-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-8">
          <div>
            <a
              href="#top"
              aria-label="Back to top"
              className="inline-flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--ff-coral)]"
            >
              <BrandLogo dark markSize={30} />
            </a>
            <p className="mt-2.5 text-xs text-[var(--ff-sidebar-text)]/70 max-w-sm">
              Client CRM, time tracking, and precision invoicing for independent professionals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-[var(--ff-sidebar-text)]/80">
            <button
              type="button"
              onClick={onNavigateLogin}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={onNavigateRegister}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Create account
            </button>
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-white transition-colors">
              How it works
            </a>
            <a href="#pricing" className="hover:text-white transition-colors">
              Pricing
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
