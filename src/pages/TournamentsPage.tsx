import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ChevronRight, MapPin, Search, Users } from 'lucide-react';
import { SportBadge, TournamentStatusPill } from '../components/common/StatusPill';
import { useAuth } from '../contexts/AuthContext';
import { SPORT_REGISTRY } from '../lib/sports/sportRegistry';
import { listPublicTournaments } from '../services/tournamentService';
import type { Tournament, TournamentStatus } from '../types/tournament';

type FilterTab = 'all' | TournamentStatus;

export function TournamentsPage() {
  const { isConfigured } = useAuth();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(isConfigured);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isConfigured) return;
    setLoading(true);
    listPublicTournaments()
      .then((items) => {
        setTournaments(items);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [isConfigured]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tournaments.filter((t) => {
      if (filter !== 'all' && t.status !== filter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.venue.toLowerCase().includes(q) ||
        (t.city ?? '').toLowerCase().includes(q)
      );
    });
  }, [tournaments, filter, search]);

  const filterTabs: Array<{ id: FilterTab; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'ongoing', label: 'Ongoing' },
    { id: 'registration', label: 'Upcoming' },
    { id: 'completed', label: 'Past' },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          Tournaments
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Draws, pool standings, schedules &amp; past results.
        </p>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tournament or venue..."
          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:ring-emerald-900/60"
        />
      </div>

      {/* Segmented Filter */}
      <div className="flex rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] flex-1 rounded-xl text-xs font-semibold transition ${
              filter === tab.id
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="overflow-hidden rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700 wrap-anywhere dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          No tournaments match this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((t) => {
            const sportDef = SPORT_REGISTRY[t.sport];
            const totalPlayers = t.categorySummaries.reduce(
              (acc, c) => acc + c.entryCount,
              0
            );
            return (
              <Link
                key={t.id}
                to={`/tournaments/${t.id}`}
                className={`block rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300 active:scale-[0.99] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 ${sportDef.cardBorderClass}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SportBadge sport={t.sport} />
                    <TournamentStatusPill status={t.status} />
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </div>

                <h2 className="mt-2.5 text-base font-bold text-slate-900 dark:text-slate-100">
                  {t.title}
                </h2>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {t.venue}
                    {t.city ? `, ${t.city}` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {t.startDate}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {t.categorySummaries.length} cats · {totalPlayers} entries
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
