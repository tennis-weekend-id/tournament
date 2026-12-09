import { useState, type FormEvent } from 'react';
import { LogOut, MailCheck, ShieldAlert } from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { useAuth } from '../contexts/AuthContext';

export function AuthPage() {
  const {
    firebaseUser,
    profile,
    role,
    isConfigured,
    isBootstrapEmailPendingAdmin,
    signInEmail,
    signUpEmail,
    signInGoogle,
    signInApple,
    signInGuest,
    resetPassword,
    resendVerification,
    signOut,
    refreshProfile,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runAction = async (fn: () => Promise<void>, successText?: string) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await fn();
      if (successText) setMessage(successText);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'signin') {
      runAction(() => signInEmail(email, password));
    } else {
      runAction(
        () => signUpEmail(email, password, displayName),
        'Account created! Verification email sent.'
      );
    }
  };

  if (firebaseUser) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-bold tracking-wide text-emerald-700 uppercase dark:text-emerald-400">
            Signed In Account
          </div>
          <h1 className="mt-1 text-lg font-extrabold text-slate-900 dark:text-slate-100">
            {profile?.displayName ?? firebaseUser.displayName ?? 'Guest Spectator'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {firebaseUser.isAnonymous ? 'Anonymous Guest Session' : firebaseUser.email}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 capitalize dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
              Role: {firebaseUser.isAnonymous ? 'guest' : role}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              UID: {firebaseUser.uid.slice(0, 10)}…
            </span>
          </div>

          {role === 'user' && !firebaseUser.isAnonymous && (
            <p className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
              Your account has standard view-only access. An admin can promote your
              account to Organizer if you need to create and manage tournaments.
            </p>
          )}

          {!firebaseUser.isAnonymous && !firebaseUser.emailVerified && (
            <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-700/80 dark:bg-amber-950/50 dark:text-amber-200">
              <div className="flex items-center gap-1.5 font-bold">
                <MailCheck className="h-4 w-4" />
                Email not verified yet
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(resendVerification, 'Verification email re-sent.')
                }
                className="mt-2 font-bold underline"
              >
                Resend verification link
              </button>
            </div>
          )}

          {isBootstrapEmailPendingAdmin && (
            <div className="mt-4 rounded-2xl border border-violet-200 bg-violet-50 p-3.5 text-xs text-violet-900 dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-200">
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldAlert className="h-4 w-4" />
                Root Admin Bootstrap Needed
              </div>
              <p className="mt-1">
                In Firebase Console &rarr; Firestore &rarr;{' '}
                <code>users/{firebaseUser.uid}</code>, set <code>role</code> to{' '}
                <code>&quot;admin&quot;</code>, then tap Refresh Role.
              </p>
              <button
                type="button"
                onClick={() => runAction(refreshProfile, 'Role refreshed.')}
                className="mt-2 rounded-lg bg-violet-700 px-3 py-1.5 text-[11px] font-bold text-white"
              >
                Refresh Role
              </button>
            </div>
          )}

          {message && (
            <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {message}
            </p>
          )}
          {error && (
            <p className="mt-3 text-xs font-medium text-rose-600 wrap-anywhere dark:text-rose-400">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(signOut)}
            className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <BrandLogo size="md" />
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
              {mode === 'signin' ? 'Sign In' : 'Create Account'}
            </h1>
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              Tournament · by Tennis Weekend
            </p>
          </div>
        </div>
        <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
          Anyone can watch live scores and browse tournaments without signing in. New
          accounts start with standard view-only access until an admin assigns the
          Organizer role.
        </p>

        <div className="mt-4 flex rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMode('signin')}
            className={`min-h-[38px] flex-1 rounded-xl text-xs font-semibold ${
              mode === 'signin'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`min-h-[38px] flex-1 rounded-xl text-xs font-semibold ${
              mode === 'signup'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Full Name"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:border-slate-700 dark:bg-slate-800 dark:focus:ring-emerald-900/60"
            />
          )}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:border-slate-700 dark:bg-slate-800 dark:focus:ring-emerald-900/60"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 characters)"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:border-slate-700 dark:bg-slate-800 dark:focus:ring-emerald-900/60"
          />

          <button
            type="submit"
            disabled={busy || !isConfigured}
            className="min-h-[44px] w-full rounded-xl bg-emerald-600 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {busy
              ? 'Please wait...'
              : mode === 'signin'
                ? 'Sign In with Email'
                : 'Create Account'}
          </button>
        </form>

        {mode === 'signin' && email && (
          <button
            type="button"
            disabled={busy || !isConfigured}
            onClick={() =>
              runAction(() => resetPassword(email), 'Password reset email sent.')
            }
            className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
          >
            Forgot password?
          </button>
        )}

        <div className="my-4 flex items-center gap-3 text-[11px] text-slate-400">
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          OR CONTINUE WITH
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy || !isConfigured}
            onClick={() => runAction(signInGoogle)}
            className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            Continue with Google
          </button>
          <button
            type="button"
            disabled={busy || !isConfigured}
            onClick={() => runAction(signInApple)}
            className="min-h-[48px] w-full rounded-xl bg-slate-900 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            Continue with Apple
          </button>
          <button
            type="button"
            disabled={busy || !isConfigured}
            onClick={() => runAction(signInGuest)}
            className="min-h-[44px] w-full rounded-xl bg-slate-100 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50 dark:bg-slate-800/70 dark:text-slate-300"
          >
            Continue as Guest
          </button>
        </div>

        {message && (
          <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {message}
          </p>
        )}
        {error && (
          <p className="mt-3 text-xs font-medium text-rose-600 wrap-anywhere dark:text-rose-400">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
