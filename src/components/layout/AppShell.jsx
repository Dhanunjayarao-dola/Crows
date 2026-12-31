import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Film,
  FolderOpen,
  Home,
  LogOut,
  Map,
  Menu,
  MessageSquareText,
  Moon,
  Plus,
  Radio,
  Search,
  Settings,
  Sun,
  User,
  X,
} from 'lucide-react';
import { NAVIGATION_ITEMS } from '../../config/navigation';
import { ROLES_META } from '../../config/taxonomy';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useStudyTimer } from '../../context/StudyTimerContext';
import {
  listNotifications,
  markNotificationRead,
} from '../../lib/dataAdapter';
import { CrowLogo } from '../brand/CrowLogo';
import { Badge } from '../ui/Primitives';
import { TimerWidget } from '../study/TimerWidget';
import { SearchBar } from './SearchBar';
import { community } from '../../lib/community/service';

const ICON_MAP = {
  Home,
  CheckSquare,
  Compass,
  Building2,
  Map,
  FolderOpen,
  Film,
  MessageSquareText,
  BookOpen,
  Briefcase,
  Radio,
  Clock,
};

export function AppShell() {
  const { user, logout, backendStatus, hasRole } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { mode: timerMode, setMode: setTimerMode } = useStudyTimer();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState(null); // 'notifications' | 'create' | 'account' | null
  const [notifications, setNotifications] = useState([]);
  const [serviceError, setServiceError] = useState('');

  const topbarRef = useRef(null);

  useEffect(() => {
    let active = true;
    if (user?.id) {
      (backendStatus.isLiveBackend ? community("sync").catch(() => null) : Promise.resolve())
        .then(() => listNotifications(user.id)).then((items) => {
        if (active) setNotifications(items);
      }).catch(err => { if (active) setServiceError(err.message); });
    } else {
      setNotifications([]);
    }
    return () => {
      active = false;
    };
  }, [user?.id, backendStatus.isLiveBackend]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (topbarRef.current && !topbarRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  async function handleMarkRead(notifId, actionUrl) {
    if (!user?.id) return;
    try { await markNotificationRead(user.id, notifId); }
    catch (err) { setServiceError(err.message); return; }
    setNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, isRead: true } : n))
    );
    setOpenMenu(null);
    if (/^\/(?![\\/])/.test(actionUrl)) navigate(actionUrl);
  }

  async function handleLogout() {
    setOpenMenu(null);
    try { await logout(); }
    catch (err) { setServiceError(err.message); return; }
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-[var(--crow-bg-main)] text-[var(--crow-text-primary)] flex flex-col">
      <TimerWidget />
      {/* Persistent Top Navigation */}
      <header
        ref={topbarRef}
        className="sticky top-0 z-30 h-14 border-b border-[var(--crow-border)] bg-[var(--crow-bg-secondary)] px-3 lg:px-5 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden rounded-md p-2 text-[var(--crow-text-secondary)] hover:bg-[var(--crow-bg-surface)] hover:text-[var(--crow-text-primary)]"
            aria-label="Toggle navigation drawer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <Link to="/" className="flex items-center gap-2 focus-visible:rounded-md">
            <CrowLogo size="sm" showWordmark />
          </Link>

          <span className="hidden lg:inline-flex whitespace-nowrap">
            <Badge tone={backendStatus.isLiveBackend ? 'success' : 'warning'}>
              {backendStatus.isLiveBackend ? 'Supabase Live' : 'Phase 1 · Dev Adapter'}
            </Badge>
          </span>
        </div>

        <div className="flex-1 max-w-md hidden md:block"><SearchBar /></div>
        <Link to="/search" className="md:hidden p-2" aria-label="Global search"><Search size={18}/></Link>

        {/* Top Bar Actions */}
        <div className="flex items-center gap-1.5">
          {/* Create Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'create' ? null : 'create')}
              aria-expanded={openMenu === 'create'}
              aria-label="Create menu"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-surface)] px-2.5 text-xs font-medium text-[var(--crow-text-primary)] hover:bg-[var(--crow-bg-hover)] cursor-pointer"
            >
              <Plus className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
              <span className="hidden sm:inline">Create</span>
            </button>

            {openMenu === 'create' && (
              <div className="absolute right-0 top-11 z-40 w-64 rounded-lg border border-[var(--crow-border)] bg-[var(--crow-bg-secondary)] p-2 shadow-xl text-xs">
                <p className="px-2 py-1 font-semibold text-[var(--crow-text-muted)]">Phase 1 Actions</p>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    navigate('/preparation?new=1');
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-2 text-left hover:bg-[var(--crow-bg-surface)]"
                >
                  <span>Add Today’s Study Task</span>
                  <Badge tone="accent">Active</Badge>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    navigate(hasRole('individual_creator') ? '/creator' : '/creator/onboarding');
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-2 text-left hover:bg-[var(--crow-bg-surface)]"
                >
                  <span>{hasRole('individual_creator') ? 'Open Creator Space' : 'Activate Creator Role'}</span>
                  <Badge tone="accent">Active</Badge>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    navigate('/academies/onboarding');
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-2 text-left hover:bg-[var(--crow-bg-surface)]"
                >
                  <span>Register Coaching Institute</span>
                  <Badge tone="accent">Active</Badge>
                </button>
                <div className="my-1.5 border-t border-[var(--crow-border)]" />
                <p className="px-2 py-1 font-semibold text-[var(--crow-text-muted)]">Scheduled Phases</p>
                <div className="space-y-0.5 px-2 py-1 text-[var(--crow-text-muted)]">
                  <div className="flex justify-between py-1">
                    <span>Publish Daily Briefing</span>
                    <span>Phase 3</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span>Start Study Room</span>
                    <span>Phase 4</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span>Host Hourly Learning</span>
                    <span>Phase 5</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'notifications' ? null : 'notifications')}
              aria-expanded={openMenu === 'notifications'}
              aria-label="Notifications"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-surface)] text-[var(--crow-text-secondary)] hover:text-[var(--crow-text-primary)] cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--crow-accent)] px-1 text-[10px] font-semibold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {openMenu === 'notifications' && (
              <div className="absolute right-0 top-11 z-40 w-80 rounded-lg border border-[var(--crow-border)] bg-[var(--crow-bg-secondary)] p-3 shadow-xl">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--crow-text-primary)]">Notifications</span>
                  <span className="text-[11px] text-[var(--crow-text-muted)]">{unreadCount} unread</span>
                </div>
                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--crow-text-muted)]">
                    No notifications yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => handleMarkRead(n.id, n.actionUrl)}
                        className={`w-full rounded-md border p-2.5 text-left transition-colors ${
                          n.isRead
                            ? 'border-[var(--crow-border)] bg-[var(--crow-bg-main)]/50 opacity-75'
                            : 'border-[var(--crow-accent)]/35 bg-[var(--crow-accent-subtle)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-[var(--crow-text-primary)]">{n.title}</p>
                          {n.isRead && <Check className="h-3.5 w-3.5 text-[var(--crow-success)] shrink-0" />}
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--crow-text-secondary)]">{n.body}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-surface)] text-[var(--crow-text-secondary)] hover:text-[var(--crow-text-primary)] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Account Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'account' ? null : 'account')}
              aria-expanded={openMenu === 'account'}
              aria-label="Account menu"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-surface)] px-2.5 text-xs font-medium text-[var(--crow-text-primary)] hover:bg-[var(--crow-bg-hover)] cursor-pointer"
            >
              <User className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
              <span className="hidden sm:inline max-w-[140px] truncate">
                {user?.fullName || user?.email || 'Account'}
              </span>
            </button>

            {openMenu === 'account' && (
              <div className="absolute right-0 top-11 z-40 w-64 rounded-lg border border-[var(--crow-border)] bg-[var(--crow-bg-secondary)] p-3 shadow-xl text-xs">
                <div className="border-b border-[var(--crow-border)] pb-2.5">
                  <p className="font-semibold text-[var(--crow-text-primary)] truncate">
                    {user?.fullName || 'Aspirant'}
                  </p>
                  <p className="text-[11px] text-[var(--crow-text-muted)] truncate">{user?.email}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(user?.roles || ['student']).map((r) => (
                      <Badge key={r} tone="accent">
                        {ROLES_META[r]?.label || r}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="mt-2 space-y-1">
                  <button type="button" onClick={() => {
                    setOpenMenu(null); setTimerMode(timerMode === 'hidden' ? 'expanded' : 'hidden');
                  }} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-[var(--crow-bg-surface)]">
                    <Clock className="h-3.5 w-3.5" />{timerMode === 'hidden' ? 'Restore study timer' : 'Hide study timer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      navigate('/settings');
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-[var(--crow-bg-surface)]"
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>Profile & Preferences</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      navigate('/settings');
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-[var(--crow-bg-surface)]"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Account Settings & Privacy</span>
                  </button>
                  {hasRole('platform_admin') && (
                    <button type="button" onClick={()=>{setOpenMenu(null);navigate('/briefing-moderation');}}
                      className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-[var(--crow-bg-surface)]">
                      Briefing moderation
                    </button>
                  )}
                  {(hasRole('institute_admin') || hasRole('institute_faculty')) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        navigate('/academies/dashboard');
                      }}
                      className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-[var(--crow-bg-surface)]"
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      <span>Academy Dashboard</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[var(--crow-error)] hover:bg-[var(--crow-error-bg)]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Body: Collapsible Persistent Sidebar + Desktop Workspace */}
      <div className="flex flex-1 min-h-0">
        {mobileOpen && (
          <div
            className="fixed inset-0 z-20 bg-black/50 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <aside
          aria-label="Primary sidebar navigation"
          className={`${
            mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          } fixed lg:static inset-y-14 left-0 z-20 flex flex-col border-r border-[var(--crow-border)] bg-[var(--crow-bg-secondary)] transition-all duration-200 ${
            collapsed ? 'lg:w-16 w-60' : 'w-60'
          }`}
        >
          <nav className="flex-1 overflow-y-auto p-2.5 space-y-1">
            {!collapsed && !backendStatus.isLiveBackend && (
              <div className="lg:hidden px-2 py-1 text-xs text-[var(--crow-warning)]">Local development · fictional data</div>
            )}
            {NAVIGATION_ITEMS.map((item) => {
              const Icon = ICON_MAP[item.icon] || Home;
              const isCreatorItem = item.id === 'creator-space';
              const targetPath =
                isCreatorItem && !hasRole('individual_creator')
                  ? '/creator/onboarding'
                  : item.path;

              return (
                <NavLink
                  key={item.id}
                  to={targetPath}
                  end={item.path === '/'}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[var(--crow-accent-subtle)] text-[var(--crow-accent-lavender)] border border-[var(--crow-accent)]/30'
                        : item.available
                        ? 'text-[var(--crow-text-secondary)] hover:bg-[var(--crow-bg-surface)] hover:text-[var(--crow-text-primary)] border border-transparent'
                        : 'text-[var(--crow-text-muted)] hover:bg-[var(--crow-bg-surface)]/60 border border-transparent'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && !item.available && (
                    <span className="rounded border border-[var(--crow-border)] px-1.5 py-0.5 text-[10px] text-[var(--crow-text-muted)]">
                      Ph {item.phase}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center justify-between border-t border-[var(--crow-border)] p-2.5">
            {!collapsed && (
              <span className="text-[11px] text-[var(--crow-text-muted)]">
                CROW · Preparation
              </span>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              className="rounded-md p-1.5 text-[var(--crow-text-secondary)] hover:bg-[var(--crow-bg-surface)] hover:text-[var(--crow-text-primary)] cursor-pointer"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          </div>
        </aside>

        <main className="flex-1 min-w-0 overflow-y-auto px-4 py-6 lg:px-8">
          <div className="mx-auto max-w-[1360px]">
            {serviceError && <p role="alert">{serviceError} <button onClick={() => setServiceError('')}>Dismiss</button></p>}
            <Outlet />
            <footer className="mt-8 flex flex-wrap gap-4 border-t border-[var(--crow-border)] py-4 text-xs text-[var(--crow-text-secondary)]">
              <Link to="/information/terms">Terms</Link><Link to="/information/privacy">Privacy</Link>
              <Link to="/information/community">Community guidelines</Link><Link to="/information/support">Support</Link>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}
