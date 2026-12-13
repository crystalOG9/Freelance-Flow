import { useState } from 'react';
import { CheckCircle2, CreditCard, LogOut, Moon, Sun, User } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { Badge, Button, Card, PageHeader, StaggerGroup, StaggerItem } from '../components/ui';

export default function Settings() {
  const { user, togglePlan, logout } = useAuth();
  const { toastSuccess, toastError } = useToast();
  const [switchingPlan, setSwitchingPlan] = useState(false);
  const [theme, setTheme] = useState(() => {
    if (typeof document === 'undefined') return 'light';
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  });

  const handleTogglePlan = async () => {
    try {
      setSwitchingPlan(true);
      const updated = await togglePlan();
      if (updated?.plan) {
        toastSuccess(`Workspace switched to ${updated.plan === 'PRO' ? 'Pro' : 'Free'} plan.`);
      } else {
        toastError('Unable to switch workspace plan.');
      }
    } finally {
      setSwitchingPlan(false);
    }
  };

  const applyTheme = (nextTheme) => {
    setTheme(nextTheme);
    if (nextTheme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem('freelanceflow_theme', nextTheme);
    } catch {
      // ignore storage errors in restricted environments
    }
    toastSuccess(`Switched interface theme to ${nextTheme === 'dark' ? 'Dark' : 'Cloud Light'}.`);
  };

  const isPro = user?.plan === 'PRO';

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="Manage your workspace profile details, subscription tier, and interface theme."
      />

      <StaggerGroup className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
      {/* Profile Section */}
      <StaggerItem className="h-full">
      <Card padding="md" className="space-y-4 h-full flex flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--ff-coral-tint)] border border-[var(--ff-peach-border)] text-[var(--ff-coral-text)] flex items-center justify-center shrink-0">
              <User className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--ff-graphite)]">Profile &amp; Account</h2>
              <p className="text-xs text-[var(--ff-graphite-muted)]">
                Authenticated identity stored in your FreelanceFlow workspace
              </p>
            </div>
          </div>
          <Badge variant={isPro ? 'coral' : 'neutral'}>{isPro ? 'Pro' : 'Free'}</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <div className="p-3.5 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)]">
            <span className="text-xs font-medium text-[var(--ff-graphite-muted)]">
              Display Name
            </span>
            <p className="mt-1 text-sm font-semibold text-[var(--ff-graphite)]">
              {user?.displayName || 'Workspace User'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)]">
            <span className="text-xs font-medium text-[var(--ff-graphite-muted)]">
              Account Email
            </span>
            <p className="mt-1 text-sm font-semibold text-[var(--ff-graphite)] truncate">
              {user?.email || '—'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)]">
            <span className="text-xs font-medium text-[var(--ff-graphite-muted)]">
              Workspace ID
            </span>
            <p className="mt-1 font-mono-num text-xs font-semibold text-[var(--ff-graphite-muted)]">
              {user?.id || '—'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)]">
            <span className="text-xs font-medium text-[var(--ff-graphite-muted)]">
              Member Since
            </span>
            <p className="mt-1 font-mono-num text-xs font-semibold text-[var(--ff-graphite-muted)]">
              {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Active session'}
            </p>
          </div>
        </div>

        {typeof logout === 'function' && (
          <div className="pt-2 border-t border-[var(--ff-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-[var(--ff-graphite-muted)]">
              Profile details are configured during registration in this API version.
            </span>
            <Button variant="secondary" size="sm" icon={LogOut} onClick={logout}>
              Sign Out
            </Button>
          </div>
        )}
      </Card>
      </StaggerItem>

      {/* Subscription Tier */}
      <StaggerItem className="h-full">
      <Card padding="md" className="space-y-4 h-full flex flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)] text-[var(--ff-graphite)] flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--ff-graphite)]">Subscription Plan</h2>
              <p className="text-xs text-[var(--ff-graphite-muted)]">
                Switch between Free and Pro capabilities in this environment
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            className={`p-4 rounded-xl border ${
              !isPro
                ? 'border-[var(--ff-coral)] bg-[var(--ff-coral-tint)]/55'
                : 'border-[var(--ff-border)] bg-[var(--ff-surface-subtle)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[var(--ff-graphite)]">Free Tier</span>
              {!isPro && <Badge variant="coral">Current</Badge>}
            </div>
            <ul className="mt-3 space-y-1.5 text-xs text-[var(--ff-graphite-muted)]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--ff-graphite-subtle)] shrink-0" />
                <span>Up to 2 active client accounts</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--ff-graphite-subtle)] shrink-0" />
                <span>Live stopwatch, projects, and invoice previews</span>
              </li>
            </ul>
          </div>

          <div
            className={`p-4 rounded-xl border ${
              isPro
                ? 'border-[var(--ff-coral)] bg-[var(--ff-coral-tint)]/55'
                : 'border-[var(--ff-border)] bg-[var(--ff-surface-subtle)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[var(--ff-graphite)]">Pro Plan</span>
              {isPro && <Badge variant="coral">Current</Badge>}
            </div>
            <ul className="mt-3 space-y-1.5 text-xs text-[var(--ff-graphite-muted)]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--ff-coral-text)] shrink-0" />
                <span>Unlimited client accounts</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--ff-coral-text)] shrink-0" />
                <span>Protected print-ready PDF invoice exports</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <Button
            variant={isPro ? 'secondary' : 'primary'}
            size="sm"
            onClick={handleTogglePlan}
            loading={switchingPlan}
          >
            {isPro ? 'Switch to Free Plan' : 'Upgrade to Pro Plan'}
          </Button>
        </div>
      </Card>
      </StaggerItem>
      </StaggerGroup>

      {/* Theme Preferences */}
      <Card padding="md" className="ff-animate-in space-y-4">
        <div>
          <h2 className="text-base font-bold text-[var(--ff-graphite)]">Interface Theme</h2>
          <p className="text-xs text-[var(--ff-graphite-muted)] mt-0.5">
            Cloud Light is the primary signature palette; Complementary Dark Mode is also supported locally.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => applyTheme('light')}
            className={`ff-choice-card p-4 rounded-xl border text-left transition-[transform,border-color,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.985] cursor-pointer flex items-center gap-3 ${
              theme === 'light'
                ? 'border-[var(--ff-coral)] bg-[var(--ff-coral-tint)]/55'
                : 'border-[var(--ff-border)] hover:border-[var(--ff-border-strong)]'
            }`}
          >
            <div className="w-9 h-9 rounded-lg bg-[var(--ff-swatch-light)] border border-black/10 text-[var(--ff-coral-ink)] flex items-center justify-center shrink-0">
              <Sun className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--ff-graphite)]">
                Cloud Light
              </div>
              <div className="text-xs text-[var(--ff-graphite-muted)]">Signature</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => applyTheme('dark')}
            className={`ff-choice-card p-4 rounded-xl border text-left transition-[transform,border-color,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.985] cursor-pointer flex items-center gap-3 ${
              theme === 'dark'
                ? 'border-[var(--ff-coral)] bg-[var(--ff-coral-tint)]/55'
                : 'border-[var(--ff-border)] hover:border-[var(--ff-border-strong)]'
            }`}
          >
            <div className="w-9 h-9 rounded-lg bg-[var(--ff-swatch-dark)] border border-white/15 text-[var(--ff-coral)] flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--ff-graphite)]">
                Graphite Dark
              </div>
              <div className="text-xs text-[var(--ff-graphite-muted)]">Dark UI</div>
            </div>
          </button>
        </div>
      </Card>
    </div>
  );
}
