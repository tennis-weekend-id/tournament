import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, ExternalLink, Plus, Trash2, X } from 'lucide-react';
import { TournamentStatusPill } from '../../components/common/StatusPill';
import { useAuth } from '../../contexts/AuthContext';
import {
  DIVISION_LABELS,
  TENNIS_RULE_PRESETS,
} from '../../lib/sports/sportRegistry';
import {
  createCategory,
  deleteTournament,
  findUserByEmail,
  getTournament,
  updateTournament,
} from '../../services/tournamentService';
import type {
  DivisionType,
  ScoringMode,
  Tournament,
  TournamentFormat,
  TournamentStatus,
} from '../../types/tournament';

export function OrganizerTournamentPage() {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAddCat, setShowAddCat] = useState(false);

  // Tournament edit fields
  const [courtsText, setCourtsText] = useState('');
  const [coHostEmail, setCoHostEmail] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Category creation fields
  const [catName, setCatName] = useState("Men's Singles");
  const [division, setDivision] = useState<DivisionType>('mens_singles');
  const [format, setFormat] = useState<TournamentFormat>('pool_knockout');
  const [scoringMode, setScoringMode] = useState<ScoringMode>('point');
  const [presetId, setPresetId] = useState(TENNIS_RULE_PRESETS[0].id);
  const [poolCount, setPoolCount] = useState(2);
  const [advancePerPool, setAdvancePerPool] = useState(2);
  const [thirdPlaceMatch, setThirdPlaceMatch] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!tournamentId) return;
    setLoading(true);
    const t = await getTournament(tournamentId);
    setTournament(t);
    if (t) setCourtsText(t.courts.join(', '));
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [tournamentId]);

  const handleStatusChange = async (status: TournamentStatus) => {
    if (!tournament) return;
    await updateTournament(tournament.id, { status });
    setTournament({ ...tournament, status });
  };

  const handleSaveCourts = async () => {
    if (!tournament) return;
    const courts = courtsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    await updateTournament(tournament.id, { courts });
    setTournament({ ...tournament, courts });
    setStatusMsg('Courts updated.');
  };

  const handleAddCoHost = async (e: FormEvent) => {
    e.preventDefault();
    if (!tournament || !coHostEmail.trim()) return;
    setStatusMsg(null);
    const found = await findUserByEmail(coHostEmail);
    if (!found) {
      setStatusMsg('No registered user found with that email.');
      return;
    }
    if (found.role === 'user') {
      setStatusMsg('User must have Organizer or Admin role first.');
      return;
    }
    const nextIds = Array.from(new Set([...tournament.organizerIds, found.uid]));
    await updateTournament(tournament.id, { organizerIds: nextIds });
    setTournament({ ...tournament, organizerIds: nextIds });
    setCoHostEmail('');
    setStatusMsg(`Added ${found.displayName} as co-organizer.`);
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!tournament) return;
    setBusy(true);
    try {
      const preset =
        TENNIS_RULE_PRESETS.find((p) => p.id === presetId) ?? TENNIS_RULE_PRESETS[0];
      const cat = await createCategory(tournament, catName, {
        format,
        division,
        rules: { ...preset.rules, scoringMode },
        poolCount: format === 'pool_knockout' ? poolCount : 0,
        advancePerPool: format === 'pool_knockout' ? advancePerPool : 0,
        thirdPlaceMatch,
      });
      setShowAddCat(false);
      navigate(`/host/tournament/${tournament.id}/category/${cat.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!tournament) return;
    if (!window.confirm(`Delete "${tournament.title}"? This removes the tournament entry.`)) {
      return;
    }
    await deleteTournament(tournament.id);
    navigate('/host');
  };

  if (loading) {
    return <div className="h-40 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />;
  }

  if (!tournament) {
    return <div className="text-sm">Tournament not found.</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link
          to="/host"
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Host Studio
        </Link>
        <Link
          to={`/tournaments/${tournament.id}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
        >
          Public View <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Tournament Controls */}
      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold">{tournament.title}</h1>
            <p className="text-xs text-slate-500">
              {tournament.venue} · {tournament.startDate}
            </p>
          </div>
          <TournamentStatusPill status={tournament.status} />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px] font-semibold text-slate-500">
            <span>Status</span>
            <select
              value={tournament.status}
              onChange={(e) => handleStatusChange(e.target.value as TournamentStatus)}
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="draft">Draft (Hidden)</option>
              <option value="registration">Open Registration</option>
              <option value="ongoing">Ongoing / Live</option>
              <option value="completed">Completed</option>
            </select>
          </label>
          <label className="space-y-1 text-[11px] font-semibold text-slate-500">
            <span>Visibility</span>
            <select
              value={tournament.visibility}
              onChange={async (e) => {
                const visibility = e.target.value as 'public' | 'unlisted';
                await updateTournament(tournament.id, { visibility });
                setTournament({ ...tournament, visibility });
              }}
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="public">Public</option>
              <option value="unlisted">Unlisted</option>
            </select>
          </label>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={courtsText}
            onChange={(e) => setCourtsText(e.target.value)}
            placeholder="Court 1, Court 2"
            className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="button"
            onClick={handleSaveCourts}
            className="min-h-[42px] rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white dark:bg-emerald-600"
          >
            Save Courts
          </button>
        </div>

        <form onSubmit={handleAddCoHost} className="flex gap-2">
          <input
            type="email"
            value={coHostEmail}
            onChange={(e) => setCoHostEmail(e.target.value)}
            placeholder="Co-organizer email..."
            className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Add Host
          </button>
        </form>

        {statusMsg && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {statusMsg}
          </p>
        )}
      </div>

      {/* Categories Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-extrabold">
          Categories ({tournament.categorySummaries.length})
        </h2>
        <button
          type="button"
          onClick={() => setShowAddCat((v) => !v)}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
        >
          {showAddCat ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showAddCat ? 'Close' : 'Add Category'}
        </button>
      </div>

      {/* Add Category Form */}
      {showAddCat && (
        <form
          onSubmit={handleCreateCategory}
          className="space-y-3 rounded-3xl border border-emerald-200 bg-white p-4 dark:border-emerald-800/70 dark:bg-slate-900"
        >
          <input
            type="text"
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Category Name"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-800"
          />

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-[11px] font-semibold text-slate-500">
              <span>Division</span>
              <select
                value={division}
                onChange={(e) => {
                  const div = e.target.value as DivisionType;
                  setDivision(div);
                  setCatName(DIVISION_LABELS[div]);
                }}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {Object.entries(DIVISION_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[11px] font-semibold text-slate-500">
              <span>Draw Format</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="pool_knockout">Pool Stage &rarr; Knockout</option>
                <option value="knockout">Direct Knockout</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-[11px] font-semibold text-slate-500">
              <span>Match Scoring</span>
              <select
                value={scoringMode}
                onChange={(e) => setScoringMode(e.target.value as ScoringMode)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="point">Point-by-Point (0/15/30/40)</option>
                <option value="game">Quick Game-by-Game</option>
              </select>
            </label>

            <label className="space-y-1 text-[11px] font-semibold text-slate-500">
              <span>Tennis Rules</span>
              <select
                value={presetId}
                onChange={(e) => setPresetId(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {TENNIS_RULE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {format === 'pool_knockout' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] font-semibold text-slate-500">
                <span>Number of Pools</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={poolCount}
                  onChange={(e) => setPoolCount(Number(e.target.value))}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1 text-[11px] font-semibold text-slate-500">
                <span>Advance per Pool</span>
                <input
                  type="number"
                  min={1}
                  max={4}
                  value={advancePerPool}
                  onChange={(e) => setAdvancePerPool(Number(e.target.value))}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={thirdPlaceMatch}
              onChange={(e) => setThirdPlaceMatch(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-600"
            />
            Include 3rd Place Playoff
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] w-full rounded-xl bg-emerald-600 text-xs font-bold text-white"
          >
            {busy ? 'Creating...' : 'Create Category'}
          </button>
        </form>
      )}

      {/* Categories List */}
      <div className="space-y-2.5">
        {tournament.categorySummaries.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            Add at least one category (e.g., Men&apos;s Singles) to start managing
            players and draws.
          </div>
        ) : (
          tournament.categorySummaries.map((cat) => (
            <Link
              key={cat.id}
              to={`/host/tournament/${tournament.id}/category/${cat.id}`}
              className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {cat.name}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span>
                    {cat.format === 'pool_knockout' ? 'Pool → KO' : 'Direct KO'}
                  </span>
                  <span>·</span>
                  <span>
                    {cat.scoringMode === 'point' ? 'Point-by-Point' : 'Game-by-Game'}
                  </span>
                  <span>·</span>
                  <span>{cat.entryCount} entries</span>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </Link>
          ))
        )}
      </div>

      {isAdmin && (
        <button
          type="button"
          onClick={handleDelete}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
        >
          <Trash2 className="h-4 w-4" />
          Delete Tournament
        </button>
      )}
    </div>
  );
}
