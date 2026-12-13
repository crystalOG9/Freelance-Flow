import { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { Button, Input } from '../components/ui';
import AuthPageShell from '../components/AuthPageShell';
import ContourFlow from '../components/ContourFlow';

const WORKSPACE_GUARANTEES = [
  {
    title: 'Starter workspace tier',
    detail: 'Up to two active client accounts with unlimited projects, tasks, and tracked sessions.',
  },
  {
    title: 'Isolated workspace scope',
    detail: 'Client billing rates, active stopwatches, and generated invoices remain private to your account.',
  },
  {
    title: 'Switch plans anytime',
    detail: 'Toggle between Free and Pro in Settings whenever you want print-ready PDF invoice exports.',
  },
];

export default function RegisterPage({
  onSuccess,
  onNavigateLogin,
  onNavigateLanding,
}) {
  const { register, enterDemoWorkspace } = useAuth();
  const { toastSuccess } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [enteringDemo, setEnteringDemo] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!displayName.trim()) {
      setError('Please enter your name or studio name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    try {
      setSubmitting(true);
      await register(email.trim(), password, displayName.trim());
      toastSuccess('Account created. Welcome to FreelanceFlow.');
      onSuccess?.();
    } catch (err) {
      setError(err.message || 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoEntry = async () => {
    setError(null);
    try {
      setEnteringDemo(true);
      await enterDemoWorkspace();
      toastSuccess('Entered local demo workspace.');
      onSuccess?.();
    } catch (err) {
      setError(err.message || 'Demo workspace entry is unavailable.');
    } finally {
      setEnteringDemo(false);
    }
  };

  return (
    <AuthPageShell
      heading="Create your free workspace."
      lead="Manage client accounts, project budgets, live timer hours, and PDF invoices."
      highlights={WORKSPACE_GUARANTEES}
      renderBackground={({ isDark }) => <ContourFlow isDark={isDark} />}
      onNavigateLanding={onNavigateLanding}
      headerAction={
        <Button variant="secondary" size="sm" onClick={onNavigateLogin}>
          Sign in
        </Button>
      }
      footerAction={
        <button
          type="button"
          onClick={onNavigateLogin}
          className="hover:text-white transition-colors cursor-pointer"
        >
          Sign in
        </button>
      }
    >
      <div>
        <h2 className="font-display font-bold text-2xl text-[var(--ff-graphite)] tracking-tight">
          Account details
        </h2>
        <p className="mt-1.5 text-sm text-[var(--ff-graphite-muted)]">
          Enter your name, work email, and a password to begin.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 p-3.5 rounded-xl bg-[var(--ff-danger-bg)] border border-[var(--ff-danger-border)] text-[var(--ff-danger)] text-xs font-medium"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <Input
          id="register-name"
          label="Full name or studio"
          type="text"
          autoComplete="name"
          required
          leftIcon={User}
          inputClassName="!bg-[var(--ff-cloud)]"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />

        <Input
          id="register-email"
          label="Work email"
          type="email"
          autoComplete="email"
          required
          leftIcon={Mail}
          inputClassName="!bg-[var(--ff-cloud)]"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Input
          id="register-password"
          label="Password"
          hint="At least 6 characters"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          required
          leftIcon={Lock}
          inputClassName="!bg-[var(--ff-cloud)]"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="p-1 text-[var(--ff-graphite-subtle)] hover:text-[var(--ff-graphite)] cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          }
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          className="w-full mt-2"
        >
          Create Account
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </Button>
      </form>

      <div className="relative flex items-center my-6">
        <div className="flex-grow border-t border-[var(--ff-border)]" />
        <span className="shrink-0 mx-3 text-xs font-medium text-[var(--ff-graphite-subtle)]">
          Or explore first
        </span>
        <div className="flex-grow border-t border-[var(--ff-border)]" />
      </div>

      <Button
        variant="secondary"
        size="lg"
        loading={enteringDemo}
        onClick={handleDemoEntry}
        className="w-full"
      >
        Continue in Local Demo Workspace
      </Button>

      <p className="mt-6 text-center text-xs text-[var(--ff-graphite-muted)]">
        Already have an account?{' '}
        <button
          type="button"
          onClick={onNavigateLogin}
          className="font-semibold text-[var(--ff-coral-text)] hover:underline cursor-pointer"
        >
          Sign in
        </button>
      </p>
    </AuthPageShell>
  );
}
