import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/useAuth';
import { ToastProvider } from './components/ToastProvider';
import ErrorBoundary from './components/ErrorBoundary';
import LaunchLoader, { BrandLoomMark } from './components/LaunchLoader';
import Navbar from './components/Navbar';
import { DashboardSkeleton } from './components/ui';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Clients = lazy(() => import('./pages/Clients'));
const Projects = lazy(() => import('./pages/Projects'));
const Tasks = lazy(() => import('./pages/Tasks'));
const TimeTracking = lazy(() => import('./pages/TimeTracking'));
const Invoices = lazy(() => import('./pages/Invoices'));
const Settings = lazy(() => import('./pages/Settings'));

const PROTECTED_TABS = new Set([
  'dashboard',
  'clients',
  'projects',
  'tasks',
  'time',
  'invoices',
  'settings',
]);

const PUBLIC_ROUTES = new Set(['landing', 'login', 'register', 'forgot-password']);

function parseRouteFromPath(pathname) {
  const parts = String(pathname || '/').replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  const head = parts[0] || '';

  if (!head) {
    return { kind: 'root', tab: 'dashboard', invoiceId: null, projectId: null };
  }
  if (head === 'login' || head === 'register' || head === 'forgot-password') {
    return { kind: head, tab: 'dashboard', invoiceId: null, projectId: null };
  }
  const tab = PROTECTED_TABS.has(head) ? head : 'dashboard';
  const invoiceId = tab === 'invoices' && parts[1] ? parts[1] : null;
  const projectId = tab === 'projects' && parts[1] ? parts[1] : null;
  return { kind: 'app', tab, invoiceId, projectId };
}

function MainApp() {
  const { user, loading } = useAuth();
  const [route, setRoute] = useState(() => parseRouteFromPath(window.location.pathname));
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('freelanceflow_theme');
      if (savedTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  const navigateUrl = useCallback((nextPath, replace = false) => {
    const parsed = parseRouteFromPath(nextPath);
    setRoute(parsed);
    if (window.location.pathname !== nextPath) {
      if (replace) {
        window.history.replaceState(parsed, '', nextPath);
      } else {
        window.history.pushState(parsed, '', nextPath);
      }
    }
  }, []);

  const navigateToTab = useCallback(
    (nextTab, detailId = null) => {
      const safeTab = PROTECTED_TABS.has(nextTab) ? nextTab : 'dashboard';
      let nextPath = safeTab === 'dashboard' ? '/' : `/${safeTab}`;
      if (safeTab === 'invoices' && detailId) {
        nextPath = `/invoices/${encodeURIComponent(detailId)}`;
      } else if (safeTab === 'projects' && detailId) {
        nextPath = `/projects/${encodeURIComponent(detailId)}`;
      }
      navigateUrl(nextPath);
    },
    [navigateUrl]
  );

  const handleInvoiceRouteChange = useCallback((invoiceId) => {
    const nextPath = invoiceId ? `/invoices/${encodeURIComponent(invoiceId)}` : '/invoices';
    setRoute((prev) => ({ ...prev, kind: 'app', tab: 'invoices', invoiceId: invoiceId || null }));
    if (window.location.pathname !== nextPath) {
      window.history.replaceState(
        { kind: 'app', tab: 'invoices', invoiceId: invoiceId || null },
        '',
        nextPath
      );
    }
  }, []);

  const handleProjectRouteChange = useCallback((projectId) => {
    const nextPath = projectId ? `/projects/${encodeURIComponent(projectId)}` : '/projects';
    setRoute((prev) => ({ ...prev, kind: 'app', tab: 'projects', projectId: projectId || null }));
    if (window.location.pathname !== nextPath) {
      window.history.replaceState(
        { kind: 'app', tab: 'projects', projectId: projectId || null },
        '',
        nextPath
      );
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleTimerStopped = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleDataChanged = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  const renderContent = () => {
    if (loading) {
      return <div className="min-h-screen bg-[var(--ff-cloud)]" />;
    }

    // Unauthenticated Public & Protected Route Handling
    if (!user) {
      const isAuthRoute = PUBLIC_ROUTES.has(route.kind);
      const isExplicitProtected = route.kind === 'app';
      const targetTab = isExplicitProtected ? route.tab : 'dashboard';
      const targetDetail = isExplicitProtected ? route.invoiceId || route.projectId : null;
      const publicKey =
        route.kind === 'register'
          ? 'register'
          : route.kind === 'login' || route.kind === 'forgot-password' || isExplicitProtected
            ? route.kind === 'forgot-password'
              ? 'forgot-password'
              : 'login'
            : 'landing';

      return (
        <Suspense
          fallback={
            <div className="min-h-screen bg-[var(--ff-cloud)] flex items-center justify-center">
              <BrandLoomMark loop />
            </div>
          }
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={publicKey}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {publicKey === 'register' ? (
                <RegisterPage
                  onSuccess={() => navigateToTab('dashboard')}
                  onNavigateLogin={() => navigateUrl('/login')}
                  onNavigateLanding={() => navigateUrl('/')}
                />
              ) : publicKey === 'login' || publicKey === 'forgot-password' ? (
                <LoginPage
                  mode={publicKey === 'forgot-password' ? 'forgot' : 'login'}
                  onSuccess={() =>
                    isExplicitProtected ? navigateToTab(targetTab, targetDetail) : navigateUrl('/')
                  }
                  onNavigateRegister={() => navigateUrl('/register')}
                  onNavigateLogin={() => navigateUrl('/login')}
                  onNavigateForgot={() => navigateUrl('/forgot-password')}
                  onNavigateLanding={() => navigateUrl('/')}
                />
              ) : !isAuthRoute || route.kind === 'root' ? (
                <LandingPage
                  onNavigateLogin={() => navigateUrl('/login')}
                  onNavigateRegister={() => navigateUrl('/register')}
                  onWorkspaceEntered={() => navigateUrl('/')}
                />
              ) : null}
            </motion.div>
          </AnimatePresence>
        </Suspense>
      );
    }

    // Authenticated Workspace Experience
    const activeTab = PROTECTED_TABS.has(route.tab) ? route.tab : 'dashboard';

    return (
      <Navbar
        activeTab={activeTab}
        setActiveTab={(tab) => navigateToTab(tab, null)}
        hasSettingsRoute
        refreshTrigger={refreshTrigger}
        onTimerStopped={handleTimerStopped}
        onSignedOut={() => navigateUrl('/login')}
      >
        <ErrorBoundary title="Unable to display this workspace view">
          <Suspense
            fallback={
              <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
                <DashboardSkeleton />
              </div>
            }
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === 'dashboard' && (
                  <Dashboard
                    refreshTrigger={refreshTrigger}
                    setActiveTab={(tab) => navigateToTab(tab, null)}
                    onOpenProject={(projectId) => navigateToTab('projects', projectId)}
                    onOpenInvoice={(invoiceId) => navigateToTab('invoices', invoiceId)}
                    onDataChanged={handleDataChanged}
                  />
                )}
                {activeTab === 'clients' && (
                  <Clients refreshTrigger={refreshTrigger} onDataChanged={handleDataChanged} />
                )}
                {activeTab === 'projects' && (
                  <Projects
                    refreshTrigger={refreshTrigger}
                    initialProjectId={route.projectId}
                    onProjectRouteChange={handleProjectRouteChange}
                    onDataChanged={handleDataChanged}
                  />
                )}
                {activeTab === 'tasks' && <Tasks refreshTrigger={refreshTrigger} />}
                {activeTab === 'time' && (
                  <TimeTracking refreshTrigger={refreshTrigger} onTimerStopped={handleTimerStopped} />
                )}
                {activeTab === 'invoices' && (
                  <Invoices
                    refreshTrigger={refreshTrigger}
                    initialInvoiceId={route.invoiceId}
                    onInvoiceRouteChange={handleInvoiceRouteChange}
                  />
                )}
                {activeTab === 'settings' && <Settings />}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </ErrorBoundary>
      </Navbar>
    );
  };

  return (
    <>
      <LaunchLoader ready={!loading} />
      {renderContent()}
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary title="FreelanceFlow encountered an unexpected error">
        <AuthProvider>
          <ToastProvider>
            <MainApp />
          </ToastProvider>
        </AuthProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
