import { NavLink, Link } from 'react-router-dom';
import {
  CalendarDays,
  Laptop,
  LogIn,
  Moon,
  Radio,
  ShieldCheck,
  Sun,
  Trophy,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import type { ReactNode } from 'react';

export function AppShell({ children }: { children: ReactNode }) {
  const { firebaseUser, role, isAdmin, isOrganizer, isConfigured } = useAuth();
  const { mode, cycleMode } = useTheme();

  const ThemeIcon = mode === 'dark' ? Moon : mode === 'light' ? Sun : Laptop;

  const navItems = [
    { to: '/', label: 'Live', icon: Radio, end: true },
    { to: '/tournaments', label: 'Events', icon: Trophy },
    { to: '/my-matches', label: 'Matches', icon: CalendarDays },
    ...(isOrganizer ? [{ to: '/host', label: 'Host', icon: Wrench }] : []),
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];

  return (
    <div className="min-h-dvh overflow-x-clip bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Frosted Safe-Area Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-slate-50/90 backdrop-blur-md pt-safe dark:border-slate-800/80 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2 px-4 py-2.5">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="./icons/icon.svg"
              alt="Tournament"
              className="h-9 w-9 rounded-xl shadow-xs"
            />
            <div className="leading-tight">
              <div className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                Tournament
              </div>
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                by Tennis Weekend
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={cycleMode}
              aria-label={`Theme: ${mode}`}
              title={`Theme: ${mode}`}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ThemeIcon className="h-4 w-4" />
            </button>

            <Link
              to="/auth"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {firebaseUser ? (
                <>
                  <UserCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="capitalize">
                    {firebaseUser.isAnonymous ? 'Guest' : role}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Sign In</span>
                </>
              )}
            </Link>
          </div>
        </div>
      </header>

      {/* Main Mobile Container */}
      <main className="mx-auto w-full max-w-lg px-4 pb-24 pt-4">
        {!isConfigured && (
          <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-700/80 dark:bg-amber-950/50 dark:text-amber-200">
            <div className="font-bold">Firebase not configured</div>
            <p className="mt-1 opacity-90">
              Copy <code>.env.example</code> to <code>.env</code> and add your{' '}
              <code>VITE_FIREBASE_*</code> keys to connect Auth and Cloud Firestore.
            </p>
          </div>
        )}
        {children}
      </main>

      {/* Frosted Sticky Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 w-full border-t border-slate-200/80 bg-white/95 backdrop-blur-md pb-safe dark:border-slate-800/80 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-lg items-center justify-around px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
                    isActive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
