import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CheckSquare,
  Clock,
  CreditCard,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings as SettingsIcon,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { BrandLogo } from './BrandLogo';
import Stopwatch from './Stopwatch';

const PRIMARY_NAV = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients', shortLabel: 'Clients', icon: Users },
  { id: 'projects', label: 'Projects', shortLabel: 'Projects', icon: FolderKanban },
  { id: 'tasks', label: 'Tasks', shortLabel: 'Tasks', icon: CheckSquare },
  { id: 'time', label: 'Time Tracking', shortLabel: 'Time', icon: Clock },
  { id: 'invoices', label: 'Invoices', shortLabel: 'Invoices', icon: FileText },
];

const MOBILE_BAR_ITEMS = PRIMARY_NAV.filter((item) => item.id !== 'tasks');

function getInitials(name, email) {
  const source = (name || email || 'FF').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function Navbar({
  activeTab,
  setActiveTab,
  hasSettingsRoute = false,
  refreshTrigger = 0,
  onTimerStopped,
  onSignedOut,
  children,
}) {
  const { user, togglePlan, logout } = useAuth();
  const { toastSuccess, toastError } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [switchingPlan, setSwitchingPlan] = useState(false);
  const profileContainerRef = useRef(null);
  const hoverCloseTimerRef = useRef(null);
  const sidebarCloseTimerRef = useRef(null);
  const sidebarHoverOpenedAtRef = useRef(0);
  const profileHoverOpenedAtRef = useRef(0);

  const allNav = hasSettingsRoute
    ? [...PRIMARY_NAV, { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: SettingsIcon }]
    : PRIMARY_NAV;
  const activeNav = allNav.find((n) => n.id === activeTab) || PRIMARY_NAV[0];

  useEscapeKey(mobileMenuOpen, () => setMobileMenuOpen(false));
  useEscapeKey(sidebarOpen, () => setSidebarOpen(false));
  useEscapeKey(profileOpen, () => setProfileOpen(false));

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        profileContainerRef.current &&
        !profileContainerRef.current.contains(event.target)
      ) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
      if (sidebarCloseTimerRef.current) clearTimeout(sidebarCloseTimerRef.current);
    };
  }, []);

  const openSidebarHover = () => {
    if (sidebarCloseTimerRef.current) {
      clearTimeout(sidebarCloseTimerRef.current);
      sidebarCloseTimerRef.current = null;
    }
    setSidebarOpen((prev) => {
      if (!prev) sidebarHoverOpenedAtRef.current = Date.now();
      return true;
    });
  };

  const closeSidebarHover = () => {
    if (sidebarCloseTimerRef.current) clearTimeout(sidebarCloseTimerRef.current);
    sidebarCloseTimerRef.current = window.setTimeout(() => {
      setSidebarOpen(false);
    }, 180);
  };

  const openProfileHover = () => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setProfileOpen((prev) => {
      if (!prev) profileHoverOpenedAtRef.current = Date.now();
      return true;
    });
  };

  const closeProfileHover = () => {
    if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setProfileOpen(false);
    }, 150);
  };

  const handleSelectTab = (id) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
    setSidebarOpen(false);
    setProfileOpen(false);
    sidebarHoverOpenedAtRef.current = 0;
    profileHoverOpenedAtRef.current = 0;
  };

  const handleTogglePlan = async () => {
    if (!togglePlan || switchingPlan) return;
    try {
      setSwitchingPlan(true);
      const updated = await togglePlan();
      if (updated?.plan) {
        toastSuccess(`Switched workspace to ${updated.plan === 'PRO' ? 'Pro' : 'Free'} plan.`);
      } else {
        toastError('Unable to switch workspace plan.');
      }
    } finally {
      setSwitchingPlan(false);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[var(--ff-sidebar-bg)] text-[var(--ff-sidebar-text)] select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => handleSelectTab('dashboard')}
          className="flex items-center text-left cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--ff-coral)]"
        >
          <BrandLogo dark markSize={32} textClassName="text-base" />
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-white/60 hover:text-white rounded-lg cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Navigation */}
      <nav aria-label="Main navigation" className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        <div className="px-3 pb-2 text-xs font-medium text-white/55">
          Workspace
        </div>
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 cursor-pointer ${
                isActive
                  ? 'bg-[var(--ff-coral-soft-14)] text-white font-semibold'
                  : 'text-white/70 hover:text-white hover:bg-white/6'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="ff-sidebar-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[var(--ff-coral)]"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={`w-4 h-4 shrink-0 transition-[color,transform] duration-150 group-hover:translate-x-0.5 ${
                  isActive ? 'text-[var(--ff-coral)]' : 'text-white/50 group-hover:text-white/80'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        {hasSettingsRoute && (
          <div className="pt-4 mt-4 border-t border-white/10">
            <div className="px-3 pb-2 text-xs font-medium text-white/55">
              Account
            </div>
            <button
              type="button"
              onClick={() => handleSelectTab('settings')}
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              className={`group relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-[var(--ff-coral-soft-14)] text-white font-semibold'
                  : 'text-white/70 hover:text-white hover:bg-white/6'
              }`}
            >
              {activeTab === 'settings' && (
                <motion.span
                  layoutId="ff-sidebar-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[var(--ff-coral)]"
                  aria-hidden="true"
                />
              )}
              <SettingsIcon
                className={`w-4 h-4 shrink-0 transition-[color,transform] duration-150 group-hover:translate-x-0.5 ${
                  activeTab === 'settings'
                    ? 'text-[var(--ff-coral)]'
                    : 'text-white/50 group-hover:text-white/80'
                }`}
                aria-hidden="true"
              />
              <span>Settings</span>
            </button>
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--ff-cloud)] text-[var(--ff-graphite)] flex">
      {/* Desktop Left-Edge Hover Sensor (reveals sidebar on hover) */}
      <div
        onMouseEnter={openSidebarHover}
        aria-hidden="true"
        className="hidden lg:flex fixed inset-y-0 left-0 w-4 z-40 items-center justify-start cursor-pointer"
      >
        {!sidebarOpen && (
          <span className="w-1.5 h-16 rounded-r-full bg-[var(--ff-graphite)]/25 hover:bg-[var(--ff-coral)] transition-colors" />
        )}
      </div>

      {/* Desktop Auto-Hide Slide-Over Graphite Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.aside
            initial={{ x: -264 }}
            animate={{ x: 0 }}
            exit={{ x: -264 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onMouseEnter={openSidebarHover}
            onMouseLeave={closeSidebarHover}
            aria-label="Workspace sidebar"
            className="hidden lg:block fixed inset-y-0 left-0 w-64 z-50 border-r border-[var(--ff-sidebar-border)] shadow-[var(--ff-shadow-sidebar)]"
          >
            {sidebarContent}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile Drawer Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 lg:hidden flex"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
          >
            <div
              className="fixed inset-0 bg-[var(--ff-overlay)] backdrop-blur-[2px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-72 max-w-[82vw] h-full z-10 shadow-2xl"
            >
              {sidebarContent}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-[var(--ff-white)]/92 backdrop-blur-md border-b border-[var(--ff-border)] sticky top-0 z-20 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth >= 1024) {
                  setSidebarOpen((prev) => {
                    if (prev && Date.now() - sidebarHoverOpenedAtRef.current < 320) {
                      return true;
                    }
                    return !prev;
                  });
                } else {
                  setMobileMenuOpen(true);
                }
              }}
              onMouseEnter={() => {
                if (window.innerWidth >= 1024) openSidebarHover();
              }}
              className="p-2 rounded-xl text-[var(--ff-graphite)] hover:bg-[var(--ff-cloud)] transition-colors cursor-pointer shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('dashboard')}
              className="hidden lg:flex items-center pr-3 border-r border-[var(--ff-border)] cursor-pointer shrink-0"
            >
              <BrandLogo markSize={28} textClassName="text-sm" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <div className="hidden sm:flex w-7 h-7 rounded-lg bg-[var(--ff-coral-tint)] border border-[var(--ff-peach-border)] items-center justify-center text-[var(--ff-coral-text)] shrink-0">
                <activeNav.icon className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
              <span className="hidden sm:inline text-sm font-semibold text-[var(--ff-graphite)] truncate">
                {activeNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
            <Stopwatch refreshTrigger={refreshTrigger} onTimerStopped={onTimerStopped} />

            {/* Upper-Right Profile Avatar & Subscription Hover Popover */}
            <div
              ref={profileContainerRef}
              onMouseEnter={openProfileHover}
              onMouseLeave={closeProfileHover}
              className="relative"
            >
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => {
                    if (prev && Date.now() - profileHoverOpenedAtRef.current < 320) {
                      return true;
                    }
                    return !prev;
                  });
                }}
                aria-expanded={profileOpen}
                aria-haspopup="true"
                aria-label={`Profile and subscription menu for ${user?.displayName || 'Workspace User'}`}
                className={`group relative w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-[border-color,box-shadow] duration-150 cursor-pointer border ${
                  user?.plan === 'PRO'
                    ? 'bg-[var(--ff-pro-avatar-bg)] text-[var(--ff-pro-avatar-fg)] border-[var(--ff-coral)]/55 shadow-[var(--ff-pro-avatar-shadow)] hover:border-[var(--ff-coral)] hover:shadow-[var(--ff-pro-avatar-shadow-hover)]'
                    : 'bg-[var(--ff-coral-tint)] text-[var(--ff-coral-text)] border-[var(--ff-peach-border)] hover:border-[var(--ff-coral)]'
                }`}
              >
                {user?.plan === 'PRO' && (
                  <span
                    className="ff-pro-avatar-ring z-0 pointer-events-none"
                    data-testid="pro-avatar-ring"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">
                  {getInitials(user?.displayName, user?.email)}
                </span>
                <span
                  className={`absolute -bottom-0.5 -right-0.5 z-20 w-2.5 h-2.5 rounded-full border-2 border-[var(--ff-white)] ${
                    user?.plan === 'PRO' ? 'bg-[var(--ff-coral)]' : 'bg-emerald-500'
                  }`}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                    role="region"
                    aria-label="Account and subscription details"
                    className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-[var(--ff-surface)] border border-[var(--ff-border)] shadow-[var(--ff-shadow-popover)] p-4 z-50 space-y-3.5"
                  >
                    {/* User Identity */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border ${
                            user?.plan === 'PRO'
                              ? 'bg-[var(--ff-pro-avatar-bg)] text-[var(--ff-pro-avatar-fg)] border-[var(--ff-coral)]'
                              : 'bg-[var(--ff-coral-tint)] text-[var(--ff-coral-text)] border-[var(--ff-peach-border)]'
                          }`}
                        >
                          {getInitials(user?.displayName, user?.email)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--ff-graphite)] truncate">
                            {user?.displayName || 'Workspace User'}
                          </p>
                          <p className="text-xs text-[var(--ff-graphite-muted)] truncate">
                            {user?.email || 'workspace@freelanceflow.local'}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full shrink-0 border ${
                          user?.plan === 'PRO'
                            ? 'bg-[var(--ff-coral)] text-[var(--ff-coral-ink)] border-transparent'
                            : 'bg-[var(--ff-cloud)] text-[var(--ff-graphite-muted)] border-[var(--ff-border)]'
                        }`}
                      >
                        {user?.plan === 'PRO' ? 'Pro' : 'Free'}
                      </span>
                    </div>

                    {/* Subscription Overview Card */}
                    <div className="rounded-xl bg-[var(--ff-cloud)] border border-[var(--ff-border)] p-3 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ff-graphite)]">
                          <CreditCard className="w-3.5 h-3.5 text-[var(--ff-coral-text)]" />
                          <span>Subscription</span>
                        </span>
                        <span className="font-mono-num text-[11px] font-semibold text-[var(--ff-graphite-muted)]">
                          {user?.plan === 'PRO' ? 'Pro Plan' : 'Free Tier'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleTogglePlan}
                        disabled={switchingPlan}
                        className={`w-full mt-1 flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-55 ${
                          user?.plan === 'PRO'
                            ? 'bg-[var(--ff-white)] border border-[var(--ff-border-strong)] text-[var(--ff-graphite)] hover:bg-[var(--ff-cloud-muted)]'
                            : 'ff-btn-primary'
                        }`}
                      >
                        <span>
                          {switchingPlan
                            ? 'Updating plan…'
                            : user?.plan === 'PRO'
                              ? 'Switch to Free Plan'
                              : 'Upgrade to Pro Plan'}
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </div>

                    {/* Account Details & Quick Links */}
                    <div className="pt-2 border-t border-[var(--ff-border)] space-y-1 text-xs">
                      {user?.createdAt && (
                        <div className="px-2 py-1 flex items-center justify-between text-[11px] text-[var(--ff-graphite-muted)]">
                          <span>Member since</span>
                          <span className="font-mono-num">
                            {new Date(user.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      )}
                      {hasSettingsRoute && (
                        <button
                          type="button"
                          onClick={() => handleSelectTab('settings')}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[var(--ff-graphite)] hover:bg-[var(--ff-cloud)] font-medium transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <SettingsIcon className="w-3.5 h-3.5 text-[var(--ff-graphite-muted)]" />
                          <span>Account settings</span>
                        </button>
                      )}
                      {typeof logout === 'function' && (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            logout();
                            onSignedOut?.();
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[var(--ff-danger)] hover:bg-[var(--ff-danger-bg)] font-medium transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign out</span>
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="flex-1 pb-24 md:pb-12">{children}</main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--ff-white)]/96 backdrop-blur-md border-t border-[var(--ff-border)] px-1.5 py-1 flex items-center justify-around shadow-[var(--ff-shadow-dock)]"
      >
        {MOBILE_BAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl min-w-[56px] transition-[color,background-color,transform] duration-150 active:scale-95 cursor-pointer ${
                isActive
                  ? 'text-[var(--ff-coral-text)] bg-[var(--ff-coral-tint)]'
                  : 'text-[var(--ff-graphite-muted)] hover:text-[var(--ff-graphite)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="ff-mobile-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute top-0 left-3 right-3 h-0.5 rounded-full bg-[var(--ff-coral)]"
                  aria-hidden="true"
                />
              )}
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="mt-0.5 text-[10px] font-semibold tracking-tight">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
