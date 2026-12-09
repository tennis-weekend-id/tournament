import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, LogIn } from 'lucide-react';
import { MatchStatusPill } from '../components/common/StatusPill';
import { useAuth } from '../contexts/AuthContext';
import { formatScoreSummary } from '../lib/tournament/tennisScoring';
import {
  getCategoryDoc,
  listPublicTournaments,
} from '../services/tournamentService';
import type { CompactMatch, Tournament } from '../types/tournament';

interface ParticipantMatchItem {
  tournament: Tournament;
  categoryName: string;
  match: CompactMatch;
}

export function MyMatchesPage() {
  const { firebaseUser, isConfigured } = useAuth();
  const [items, setItems] = useState<ParticipantMatchItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isConfigured || !firebaseUser || firebaseUser.isAnonymous) return;
    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const tournaments = await listPublicTournaments();
        const active = tournaments.slice(0, 6);
        const found: ParticipantMatchItem[] = [];

        for (const t of active) {
          for (const summary of t.categorySummaries) {
            const cat = await getCategoryDoc(t.id, summary.id);
            if (!cat) continue;
            const myEntryIds = new Set(
              Object.values(cat.entries)
                .filter(
                  (e) =>
                    e.uid === firebaseUser.uid || e.partnerUid === firebaseUser.uid
                )
                .map((e) => e.id)
            );
            if (myEntryIds.size === 0) continue;

            for (const m of Object.values(cat.matches)) {
              if (
                (m.p1Id && myEntryIds.has(m.p1Id)) ||
                (m.p2Id && myEntryIds.has(m.p2Id))
              ) {
                found.push({
                  tournament: t,
                  categoryName: cat.name,
                  match: m,
                });
              }
            }
          }
        }
        if (!cancelled) setItems(found);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isConfigured, firebaseUser]);

  if (!firebaseUser || firebaseUser.isAnonymous) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <CalendarDays className="mx-auto h-9 w-9 text-emerald-600 dark:text-emerald-400" />
        <h1 className="mt-3 text-base font-extrabold">Your Match Schedule</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Sign in to self-register for tournaments and view your upcoming court calls &amp;
          results.
        </p>
        <Link
          to="/auth"
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white"
        >
          <LogIn className="h-4 w-4" />
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight">My Matches</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Matches linked to your account across recent tournaments.
        </p>
      </div>

      {loading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          No matches found for your account yet. Join an open tournament in{' '}
          <Link to="/tournaments" className="font-bold text-emerald-600 dark:text-emerald-400">
            Events
          </Link>
          .
        </div>
      ) : (
        <div className="space-y-3">
          {items.map(({ tournament, categoryName, match }) => (
            <Link
              key={`${tournament.id}_${match.id}`}
              to={`/tournaments/${tournament.id}`}
              className="block rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {tournament.title} · {categoryName}
                </span>
                <MatchStatusPill status={match.status} />
              </div>
              <div className="mt-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                {match.p1Name} vs {match.p2Name}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                <span>
                  {match.roundLabel}
                  {match.court ? ` · ${match.court}` : ''}
                </span>
                {match.sets.length > 0 && (
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {formatScoreSummary(match.sets, match.tiebreaks)}
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
