import { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { Button, Input } from '../components/ui';
import AuthPageShell from '../components/AuthPageShell';
import ContourFlow from '../components/ContourFlow';

const WORKSPACE_HIGHLIGHTS = [
  {
    title: 'Snapshotted client rates',
    detail: 'Every billed hour keeps the exact rate captured when it was recorded.',
  },
  {
    title: 'Cross-page live stopwatch',
    detail: 'Keep one active session running while navigating across clients, tasks, and projects.',
  },
  {
    title: 'Atomic invoice locking',
    detail: 'Group unbilled sessions into numbered invoices with minor-unit math and Pro PDFs.',
  },
];

export default function LoginPage({
  mode = 'login',
  onSuccess,
  onNavigateRegister,
  onNavigateLogin,
  onNavigateForgot,
  onNavigateLanding,
}) {
  const { login, enterDemoWorkspace } = useAuth();
  const { toastSuccess } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [enteringDemo, setEnteringDemo] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    try {
      setSubmitting(true);
      await login(email.trim(), password);
      toastSuccess('Signed in to FreelanceFlow.');
      onSuccess?.();
    } catch (err) {
      setError(err.message || 'Unable to sign in. Check your credentials.');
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
      heading={mode === 'forgot' ? 'Reset workspace access.' : 'Sign in to your workspace.'}
      lead={
        mode === 'forgot'
          ? 'Review local password recovery options or explore the demo workspace.'
          : 'Pick up your client accounts, active stopwatch, and pending invoices right where you left off.'
      }
      highlights={WORKSPACE_HIGHLIGHTS}
      renderBackground={({ isDark }) => <ContourFlow isDark={isDark} />}
      onNavigateLanding={onNavigateLanding}
      headerAction={
        <Button variant="secondary" size="sm" onClick={onNavigateRegister}>
          Create account
        </Button>
      }
      footerAction={
        <button
          type="button"
          onClick={onNavigateRegister}
          className="hover:text-white transition-colors cursor-pointer"
        >
          Create account
        </button>
      }
    >
      {mode === 'forgot' ? (
        <div className="space-y-5">
          <div>
            <h2 className="font-display font-bold text-2xl text-[var(--ff-graphite)] tracking-tight">
              Password Reset Notice
            </h2>
            <p className="mt-1.5 text-sm text-[var(--ff-graphite-muted)]">
              Local workspace credential guidance.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)] text-xs sm:text-sm text-[var(--ff-graphite-muted)] leading-relaxed">
            Email password-reset delivery is not configured in this local FreelanceFlow instance. You can sign in with your existing password, register a new account, or launch the local demo workspace immediately.
          </div>

          <div className="flex flex-col gap-3 pt-1">
            <Button variant="primary" size="lg" onClick={onNavigateLogin} className="w-full">
              Return to Sign In
            </Button>
            <Button
              variant="secondary"
              size="lg"
              onClick={handleDemoEntry}
              loading={enteringDemo}
              className="w-full"
            >
              Continue in Local Demo Workspace
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div>
            <h2 className="font-display font-bold text-2xl text-[var(--ff-graphite)] tracking-tight">
              Sign in
            </h2>
            <p className="mt-1.5 text-sm text-[var(--ff-graphite-muted)]">
              Enter your email address and password to continue.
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
              id="login-email"
              label="Email address"
              type="email"
              autoComplete="email"
              required
              leftIcon={Mail}
              inputClassName="!bg-[var(--ff-cloud)]"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <div>
              <Input
                id="login-password"
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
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
              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={onNavigateForgot}
                  className="text-xs font-medium text-[var(--ff-graphite-muted)] hover:text-[var(--ff-coral-text)] cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              className="w-full"
            >
              Sign in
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
            New to FreelanceFlow?{' '}
            <button
              type="button"
              onClick={onNavigateRegister}
              className="font-semibold text-[var(--ff-coral-text)] hover:underline cursor-pointer"
            >
              Create a free account
            </button>
          </p>
        </>
      )}
    </AuthPageShell>
  );
}
