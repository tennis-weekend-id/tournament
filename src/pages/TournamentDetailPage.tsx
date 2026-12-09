import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { BracketView } from '../components/common/BracketView';
import { LiveMatchCard } from '../components/common/LiveMatchCard';
import { PoolTable } from '../components/common/PoolTable';
import {
  MatchStatusPill,
  SportBadge,
  TournamentStatusPill,
} from '../components/common/StatusPill';
import { useAuth } from '../contexts/AuthContext';
import { useVisibilityPause } from '../hooks/useVisibilityPause';
import { formatEntryDisplayName } from '../lib/tournament/poolGenerator';
import { calculatePoolStandings } from '../lib/tournament/standings';
import { formatScoreSummary } from '../lib/tournament/tennisScoring';
import {
  getCategoryDoc,
  getTournament,
  subscribeLiveMatches,
} from '../services/tournamentService';
import type {
  CategoryDoc,
  LiveMatchDoc,
  Tournament,
} from '../types/tournament';

type DetailTab = 'live' | 'pools' | 'bracket' | 'results' | 'players';

export function TournamentDetailPage() {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { firebaseUser, isAdmin, isOrganizer } = useAuth();
  const { isActive, resume } = useVisibilityPause();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [selectedCatId, setSelectedCatId] = useState<string>(
    searchParams.get('cat') ?? ''
  );
  const [category, setCategory] = useState<CategoryDoc | null>(null);
  const [liveMatches, setLiveMatches] = useState<LiveMatchDoc[]>([]);
  const [tab, setTab] = useState<DetailTab>('live');
  const [loading, setLoading] = useState(true);
  const [catLoading, setCatLoading] = useState(false);

  useEffect(() => {
    if (!tournamentId) return;
    setLoading(true);
    getTournament(tournamentId)
      .then((t) => {
        setTournament(t);
        if (t && t.categorySummaries.length > 0) {
          const fromQuery = searchParams.get('cat');
          const initial =
            fromQuery && t.categorySummaries.some((c) => c.id === fromQuery)
              ? fromQuery
              : t.categorySummaries[0].id;
          setSelectedCatId(initial);
        }
      })
      .finally(() => setLoading(false));
  }, [tournamentId]);

  const loadCategory = async (tid: string, cid: string) => {
    setCatLoading(true);
    try {
      const doc = await getCategoryDoc(tid, cid);
      setCategory(doc);
      if (doc) {
        // Default tab sensibly if user hasn't picked one
        if (doc.config.format === 'knockout' && tab === 'pools') {
          setTab('bracket');
        }
      }
    } finally {
      setCatLoading(false);
    }
  };

  useEffect(() => {
    if (!tournamentId || !selectedCatId) return;
    loadCategory(tournamentId, selectedCatId);
  }, [tournamentId, selectedCatId]);

  useEffect(() => {
    if (!tournamentId || !isActive) return;
    const unsub = subscribeLiveMatches(tournamentId, (items) => {
      setLiveMatches(items);
    });
    return () => unsub();
  }, [tournamentId, isActive]);

  const allMatches = useMemo(
    () => Object.values(category?.matches ?? {}),
    [category]
  );

  const completedMatches = useMemo(
    () =>
      allMatches
        .filter(
          (m) =>
            (m.status === 'completed' ||
              m.status === 'walkover' ||
              m.status === 'retired') &&
            m.p1Id &&
            m.p2Id
        )
        .sort((a, b) => (b.completedAt ?? b.updatedAt) - (a.completedAt ?? a.updatedAt)),
    [allMatches]
  );

  const upcomingMatches = useMemo(
    () =>
      allMatches
        .filter((m) => m.status === 'scheduled' && m.p1Id && m.p2Id)
        .sort((a, b) => a.round - b.round || a.slot - b.slot),
    [allMatches]
  );

  const approvedEntries = useMemo(
    () =>
      Object.values(category?.entries ?? {})
        .filter((e) => e.status === 'approved')
        .sort((a, b) => (a.seed ?? 999) - (b.seed ?? 999) || a.name.localeCompare(b.name)),
    [category]
  );

  const handleSelectCat = (cid: string) => {
    setSelectedCatId(cid);
    setSearchParams({ cat: cid });
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-28 animate-pulse rounded-3xl bg-white dark:bg-slate-900" />
        <div className="h-44 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm font-semibold">Tournament not found.</p>
        <Link
          to="/tournaments"
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Events
        </Link>
      </div>
    );
  }

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'live', label: `Live (${liveMatches.length})` },
    ...(category?.config.format === 'pool_knockout'
      ? [{ id: 'pools' as const, label: 'Pools' }]
      : []),
    { id: 'bracket', label: 'Bracket' },
    { id: 'results', label: `Results (${completedMatches.length})` },
    { id: 'players', label: `Players (${approvedEntries.length})` },
  ];

  const canManage =
    isAdmin ||
    (isOrganizer &&
      (tournament.ownerId === firebaseUser?.uid ||
        tournament.organizerIds.includes(firebaseUser?.uid ?? '')));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link
          to="/tournaments"
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Events
        </Link>
        <div className="flex items-center gap-2">
          {selectedCatId && (
            <button
              type="button"
              onClick={() => {
                resume();
                loadCategory(tournament.id, selectedCatId);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </button>
          )}
          {canManage && (
            <Link
              to={`/host/tournament/${tournament.id}`}
              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
            >
              Manage
            </Link>
          )}
        </div>
      </div>

      {/* Tournament Summary Header */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <SportBadge sport={tournament.sport} />
          <TournamentStatusPill status={tournament.status} />
        </div>
        <h1 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-slate-100">
          {tournament.title}
        </h1>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" />
            {tournament.venue}
            {tournament.city ? `, ${tournament.city}` : ''}
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" />
            {tournament.startDate} – {tournament.endDate}
          </span>
        </div>
        {tournament.description && (
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            {tournament.description}
          </p>
        )}
      </div>

      {/* Category Selector Pills */}
      {tournament.categorySummaries.length > 0 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {tournament.categorySummaries.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCat(cat.id)}
              className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-xs font-bold transition ${
                selectedCatId === cat.id
                  ? 'border-orange-600 bg-orange-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {/* Detail Tabs */}
      <div className="flex gap-1 overflow-x-auto rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[38px] shrink-0 flex-1 rounded-xl px-3 text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'live' && (
        <div className="space-y-3">
          {liveMatches.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No courts currently live for this tournament.
            </div>
          ) : (
            liveMatches.map((m) => (
              <LiveMatchCard key={m.id} match={m} showTournamentTitle={false} />
            ))
          )}

          {upcomingMatches.length > 0 && (
            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                Up Next ({category?.name})
              </h3>
              {upcomingMatches.slice(0, 6).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-slate-400">
                      {m.roundLabel}
                    </div>
                    <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                      {m.p1Name} vs {m.p2Name}
                    </div>
                  </div>
                  <MatchStatusPill status={m.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {catLoading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />
      ) : (
        category && (
          <>
            {tab === 'pools' && (
              <div className="space-y-4">
                {category.pools.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    Pools have not been randomized yet.
                  </div>
                ) : (
                  category.pools.map((pool) => {
                    const rows = calculatePoolStandings(
                      pool,
                      category.entries,
                      allMatches
                    );
                    const poolMatches = allMatches
                      .filter((m) => m.poolId === pool.id)
                      .sort((a, b) => a.round - b.round || a.slot - b.slot);
                    return (
                      <div key={pool.id} className="space-y-2">
                        <PoolTable
                          poolName={pool.name}
                          rows={rows}
                          advanceCount={category.config.advancePerPool}
                        />
                        {poolMatches.length > 0 && (
                          <div className="space-y-1.5">
                            {poolMatches.map((m) => (
                              <div
                                key={m.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                              >
                                <div className="min-w-0">
                                  <span className="text-[10px] font-semibold text-slate-400">
                                    R{m.round} ·{' '}
                                  </span>
                                  <span
                                    className={
                                      m.winnerId === m.p1Id
                                        ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                        : 'font-medium'
                                    }
                                  >
                                    {m.p1Name}
                                  </span>
                                  <span className="mx-1.5 text-slate-400">vs</span>
                                  <span
                                    className={
                                      m.winnerId === m.p2Id
                                        ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                        : 'font-medium'
                                    }
                                  >
                                    {m.p2Name}
                                  </span>
                                </div>
                                <div className="shrink-0 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                  {m.sets.length > 0
                                    ? formatScoreSummary(m.sets, m.tiebreaks)
                                    : m.court || 'Scheduled'}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'bracket' && <BracketView matches={allMatches} />}

            {tab === 'results' && (
              <div className="space-y-2.5">
                {completedMatches.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    No completed matches yet in {category.name}.
                  </div>
                ) : (
                  completedMatches.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
                        <span>{m.roundLabel}</span>
                        <MatchStatusPill status={m.status} />
                      </div>
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 space-y-1">
                          <div
                            className={`truncate ${
                              m.winnerId === m.p1Id
                                ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {m.p1Name}
                          </div>
                          <div
                            className={`truncate ${
                              m.winnerId === m.p2Id
                                ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {m.p2Name}
                          </div>
                        </div>
                        <div className="shrink-0 font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                          {m.status === 'walkover'
                            ? 'W/O'
                            : formatScoreSummary(m.sets, m.tiebreaks)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'players' && (
              <div className="space-y-3">
                <p className="px-1 text-xs text-slate-500 dark:text-slate-400">
                  Participants are managed by the tournament organizer.
                </p>

                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                  {approvedEntries.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      No confirmed players yet.
                    </div>
                  ) : (
                    approvedEntries.map((e, idx) => (
                      <div
                        key={e.id}
                        className="flex items-center justify-between px-4 py-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-5 text-slate-400">{idx + 1}.</span>
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatEntryDisplayName(e)}
                            </div>
                            {e.club && (
                              <div className="text-[11px] text-slate-400">{e.club}</div>
                            )}
                          </div>
                        </div>
                        {e.seed && (
                          <span className="rounded-lg bg-violet-50 px-2 py-0.5 text-[11px] font-bold text-violet-700 dark:bg-violet-950/70 dark:text-violet-300">
                            Seed #{e.seed}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
