import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PauseCircle, Radio, RefreshCw, Trophy } from 'lucide-react';
import { LiveMatchCard } from '../components/common/LiveMatchCard';
import { useAuth } from '../contexts/AuthContext';
import { useVisibilityPause } from '../hooks/useVisibilityPause';
import { subscribeLiveMatches } from '../services/tournamentService';
import type { LiveMatchDoc } from '../types/tournament';

export function LiveFeedPage() {
  const { isConfigured } = useAuth();
  const { isActive, isIdlePaused, resume } = useVisibilityPause();
  const [liveMatches, setLiveMatches] = useState<LiveMatchDoc[]>([]);
  const [loading, setLoading] = useState(isConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isConfigured || !isActive) return;
    setLoading(true);
    const unsub = subscribeLiveMatches(
      undefined,
      (matches) => {
        setLiveMatches(matches);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [isConfigured, isActive]);

  return (
    <div className="space-y-4">
      {/* Brand Highlight Banner */}
      <div className="rounded-3xl border border-emerald-200 bg-linear-to-br from-slate-900 via-slate-900 to-emerald-950 p-5 text-white shadow-sm dark:border-emerald-800/70">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              <Radio className="h-3 w-3 animate-pulse" />
              REAL-TIME COURTS
            </div>
            <h1 className="mt-2 text-lg font-extrabold tracking-tight">
              Live Tournament Scores
            </h1>
            <p className="mt-0.5 text-xs text-slate-300">
              Watch ongoing tennis matches point-by-point or browse draws &amp; results.
            </p>
          </div>
          <Link
            to="/tournaments"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white transition hover:bg-emerald-500"
          >
            <Trophy className="h-4 w-4" />
            Events
          </Link>
        </div>
      </div>

      {isIdlePaused && (
        <button
          type="button"
          onClick={resume}
          className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:border-amber-700/80 dark:bg-amber-950/50 dark:text-amber-300"
        >
          <PauseCircle className="h-4 w-4" />
          Live updates paused to save mobile data · Tap to resume
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      )}

      {error && (
        <div className="overflow-hidden rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700 wrap-anywhere dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
          Could not load live courts: {error}
        </div>
      )}

      {loading && liveMatches.length === 0 ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : liveMatches.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <Radio className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
            No matches live right now
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Check upcoming schedules, pool tables, and past match results in Events.
          </p>
          <Link
            to="/tournaments"
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-slate-900 px-5 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            Browse Tournaments
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {liveMatches.map((m) => (
            <LiveMatchCard key={`${m.tournamentId}_${m.id}`} match={m} />
          ))}
        </div>
      )}
    </div>
  );
}
