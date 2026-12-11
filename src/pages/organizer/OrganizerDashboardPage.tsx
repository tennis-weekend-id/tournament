import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, ChevronRight, MapPin, Plus, X } from 'lucide-react';
import { SportBadge, TournamentStatusPill } from '../../components/common/StatusPill';
import { TournamentScoringSection } from '../../components/organizer/TournamentScoringSection';
import { useAuth } from '../../contexts/AuthContext';
import {
  getDefaultTennisRules,
  TENNIS_RULE_PRESETS,
} from '../../lib/sports/sportRegistry';
import {
  createTournament,
  listOrganizerTournaments,
} from '../../services/tournamentService';
import type {
  FinalRulesScope,
  TennisRulesConfig,
  Tournament,
} from '../../types/tournament';

export function OrganizerDashboardPage() {
  const { firebaseUser, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [city, setCity] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [courtsText, setCourtsText] = useState('Court 1, Court 2, Court 3');
  const defaultFinalsPreset =
    TENNIS_RULE_PRESETS.find((p) => p.id === 'best_of_3_super')?.rules ??
    TENNIS_RULE_PRESETS[0].rules;
  const [useDefaultRules, setUseDefaultRules] = useState(false);
  const [defaultRules, setDefaultRules] = useState<TennisRulesConfig>(
    getDefaultTennisRules()
  );
  const [useDefaultFinalRules, setUseDefaultFinalRules] = useState(false);
  const [defaultFinalRules, setDefaultFinalRules] = useState<TennisRulesConfig>({
    scoringMode: 'point',
    ...defaultFinalsPreset,
  });
  const [defaultFinalRulesScope, setDefaultFinalRulesScope] =
    useState<FinalRulesScope>('final_only');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    setLoading(true);
    listOrganizerTournaments(firebaseUser.uid, isAdmin)
      .then(setTournaments)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [firebaseUser, isAdmin]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setBusy(true);
    setError(null);
    try {
      const courts = courtsText
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const created = await createTournament(firebaseUser.uid, {
        title: title.trim(),
        sport: 'tennis',
        venue: venue.trim(),
        city: city.trim() || undefined,
        startDate,
        endDate,
        status: 'registration',
        visibility: 'public',
        courts: courts.length ? courts : ['Court 1'],
        ...(useDefaultRules ? { defaultRules } : {}),
        ...(useDefaultRules && useDefaultFinalRules
          ? { defaultFinalRules, defaultFinalRulesScope }
          : {}),
      });
      navigate(`/host/tournament/${created.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Host Studio</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create tournaments, randomize draws &amp; score live matches.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white transition hover:bg-emerald-700"
        >
          {showCreate ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showCreate ? 'Close' : 'New Event'}
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-3xl border border-emerald-200 bg-white p-4 shadow-xs dark:border-emerald-800/70 dark:bg-slate-900"
        >
          <h2 className="text-sm font-bold">New Tennis Tournament</h2>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tournament Title (e.g. Weekend Open 2026)"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Club / Venue"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City (optional)"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1 text-[11px] font-semibold text-slate-500">
              <span>Start Date</span>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1 text-[11px] font-semibold text-slate-500">
              <span>End Date</span>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>
          </div>
          <label className="block space-y-1 text-[11px] font-semibold text-slate-500">
            <span>Courts (comma-separated)</span>
            <input
              type="text"
              value={courtsText}
              onChange={(e) => setCourtsText(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>
          <TournamentScoringSection
            useDefaultRules={useDefaultRules}
            onToggleDefaultRules={setUseDefaultRules}
            defaultRules={defaultRules}
            onChangeDefaultRules={setDefaultRules}
            useDefaultFinalRules={useDefaultFinalRules}
            onToggleDefaultFinalRules={setUseDefaultFinalRules}
            defaultFinalRules={defaultFinalRules}
            onChangeDefaultFinalRules={setDefaultFinalRules}
            defaultFinalRulesScope={defaultFinalRulesScope}
            onChangeDefaultFinalRulesScope={setDefaultFinalRulesScope}
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] w-full rounded-xl bg-emerald-600 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {busy ? 'Creating...' : 'Create Tournament'}
          </button>
        </form>
      )}

      {error && (
        <div className="overflow-hidden rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 wrap-anywhere dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />
      ) : tournaments.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          You haven&apos;t created any tournaments yet. Tap &ldquo;New Event&rdquo; to
          start.
        </div>
      ) : (
        <div className="space-y-3">
          {tournaments.map((t) => (
            <Link
              key={t.id}
              to={`/host/tournament/${t.id}`}
              className="block rounded-2xl border border-l-4 border-slate-200 border-l-orange-500 bg-white p-4 shadow-xs dark:border-slate-800 dark:border-l-orange-500 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <SportBadge sport={t.sport} />
                  <TournamentStatusPill status={t.status} />
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
              <h2 className="mt-2 text-base font-bold text-slate-900 dark:text-slate-100">
                {t.title}
              </h2>
              <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {t.venue}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {t.startDate}
                </span>
                <span>{t.categorySummaries.length} categories</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
