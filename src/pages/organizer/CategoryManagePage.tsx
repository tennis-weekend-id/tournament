import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Pencil,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { BracketView } from '../../components/common/BracketView';
import { PoolTable } from '../../components/common/PoolTable';
import { MatchStatusPill } from '../../components/common/StatusPill';
import {
  CategoryForm,
  type CategoryFormValues,
} from '../../components/organizer/CategoryForm';
import { TennisRulesEditor } from '../../components/organizer/TennisRulesEditor';
import { useAuth } from '../../contexts/AuthContext';
import {
  formatRulesSummary,
  isDoublesDivision,
  resolveMatchRules,
} from '../../lib/sports/sportRegistry';
import {
  generateDirectKnockoutBracket,
  generateKnockoutFromPools,
} from '../../lib/tournament/bracketGenerator';
import {
  formatEntryDisplayName,
  generatePoolSchedule,
  randomizePools,
} from '../../lib/tournament/poolGenerator';
import { calculatePoolStandings } from '../../lib/tournament/standings';
import { formatScoreSummary } from '../../lib/tournament/tennisScoring';
import {
  addOrUpdateCategoryEntry,
  appendKnockoutMatches,
  commitCategoryDraw,
  deleteCategoryDraw,
  getCategoryDoc,
  getTournament,
  removeCategoryEntry,
  startLiveMatch,
  updateCategoryConfig,
  updateMatchRules,
} from '../../services/tournamentService';
import type {
  CategoryDoc,
  CategoryEntry,
  CategoryStageStatus,
  CompactMatch,
  PoolGroup,
  TennisRulesConfig,
  Tournament,
} from '../../types/tournament';

type ManageTab = 'players' | 'draw' | 'matches';

export function CategoryManagePage() {
  const { tournamentId, categoryId } = useParams<{
    tournamentId: string;
    categoryId: string;
  }>();
  const navigate = useNavigate();
  const { firebaseUser, isAdmin } = useAuth();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [category, setCategory] = useState<CategoryDoc | null>(null);
  const [tab, setTab] = useState<ManageTab>('players');
  const [loading, setLoading] = useState(true);

  // Manual entry fields
  const [playerName, setPlayerName] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [seedInput, setSeedInput] = useState('');
  const [clubInput, setClubInput] = useState('');

  // Draft randomized draw preview
  const [previewPools, setPreviewPools] = useState<PoolGroup[] | null>(null);
  const [previewMatches, setPreviewMatches] = useState<Record<string, CompactMatch> | null>(
    null
  );
  const [poolCountEdit, setPoolCountEdit] = useState(2);
  const [selectedCourtByMatch, setSelectedCourtByMatch] = useState<Record<string, string>>(
    {}
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingCategory, setEditingCategory] = useState(false);
  const [editingMatchRulesId, setEditingMatchRulesId] = useState<string | null>(null);
  const [draftMatchRules, setDraftMatchRules] = useState<TennisRulesConfig | null>(
    null
  );

  const loadAll = async () => {
    if (!tournamentId || !categoryId) return;
    setLoading(true);
    const [t, c] = await Promise.all([
      getTournament(tournamentId),
      getCategoryDoc(tournamentId, categoryId),
    ]);
    setTournament(t);
    setCategory(c);
    if (c?.config.poolCount) setPoolCountEdit(c.config.poolCount);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, [tournamentId, categoryId]);

  const entries = useMemo(
    () =>
      Object.values(category?.entries ?? {}).sort(
        (a, b) => (a.seed ?? 999) - (b.seed ?? 999) || a.name.localeCompare(b.name)
      ),
    [category]
  );

  const matchesList = useMemo(
    () =>
      Object.values(category?.matches ?? {}).sort(
        (a, b) => a.round - b.round || a.slot - b.slot
      ),
    [category]
  );

  const handleAddManualPlayer = async (e: FormEvent) => {
    e.preventDefault();
    if (!tournament || !category || !playerName.trim()) return;
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const id = `e_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const parsedSeed = Number.parseInt(seedInput, 10);
      const entry: CategoryEntry = {
        id,
        name: playerName.trim(),
        partnerName: partnerName.trim() || undefined,
        seed: Number.isFinite(parsedSeed) && parsedSeed > 0 ? parsedSeed : undefined,
        club: clubInput.trim() || undefined,
        status: 'approved',
        createdAt: Date.now(),
      };
      const approvedCount =
        entries.filter((x) => x.status === 'approved').length + 1;
      await addOrUpdateCategoryEntry(tournament.id, category.id, entry, approvedCount);
      setCategory({
        ...category,
        entries: { ...category.entries, [entry.id]: entry },
      });
      setPlayerName('');
      setPartnerName('');
      setSeedInput('');
      setClubInput('');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to add player.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveEntry = async (entryId: string) => {
    if (!tournament || !category) return;
    setErrorMsg(null);
    const nextEntries = { ...category.entries };
    delete nextEntries[entryId];
    const remaining = Object.values(nextEntries).filter(
      (e) => e.status === 'approved'
    ).length;
    try {
      await removeCategoryEntry(tournament.id, category.id, entryId, remaining);
      setCategory({ ...category, entries: nextEntries });
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to remove player.');
    }
  };

  const generateDrawPreview = (): boolean => {
    if (!category) return false;
    const active = entries.filter((e) => e.status === 'approved');
    if (active.length < 2) {
      setErrorMsg('Add at least 2 players before generating a draw.');
      return false;
    }
    setErrorMsg(null);

    if (category.config.format === 'pool_knockout') {
      const safePoolCount =
        Number.isFinite(poolCountEdit) && poolCountEdit > 0 ? Math.floor(poolCountEdit) : 1;
      const pools = randomizePools(active, safePoolCount);
      const matchMap: Record<string, CompactMatch> = {};
      for (const pool of pools) {
        for (const m of generatePoolSchedule(pool, category.entries)) {
          matchMap[m.id] = m;
        }
      }
      setPreviewPools(pools);
      setPreviewMatches(matchMap);
    } else {
      const ko = generateDirectKnockoutBracket(
        active,
        category.config.thirdPlaceMatch
      );
      setPreviewPools([]);
      setPreviewMatches(ko);
    }
    return true;
  };

  const handlePreviewRandomize = () => {
    setNotice(null);
    generateDrawPreview();
  };

  const hasPublishedDraw =
    Boolean(category) &&
    (category!.pools.length > 0 || matchesList.length > 0);
  const hasStartedMatches = matchesList.some(
    (m) => Boolean(m.p1Id && m.p2Id) && m.status !== 'scheduled'
  );

  const handleCommitDraw = async () => {
    if (!tournament || !category || !previewMatches) return;
    if (
      hasPublishedDraw &&
      hasStartedMatches &&
      !window.confirm(
        'Some matches in the existing draw have already started or completed. Publishing this new draw will replace all existing matches and scores. Continue?'
      )
    ) {
      return;
    }
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const nextStatus =
        category.config.format === 'pool_knockout' ? 'pool' : 'knockout';
      await commitCategoryDraw(
        tournament.id,
        category.id,
        nextStatus,
        previewPools ?? [],
        previewMatches
      );
      setCategory({
        ...category,
        status: nextStatus,
        pools: previewPools ?? [],
        matches: previewMatches,
      });
      setPreviewPools(null);
      setPreviewMatches(null);
      setSelectedCourtByMatch({});
      setTab('matches');
      setNotice('Draw published! You can now assign courts and start live scoring.');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to publish draw.');
    } finally {
      setBusy(false);
    }
  };

  const performDeleteDraw = async (redoAfterDelete: boolean) => {
    if (!tournament || !category) return;
    const confirmMsg = hasStartedMatches
      ? 'Some matches have already started or completed. Deleting this draw will remove all matches, scores, and active live courts. Continue?'
      : 'Delete the published draw? All pools and scheduled matches for this category will be removed.';
    if (!window.confirm(confirmMsg)) {
      return;
    }

    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const nextStatus: CategoryStageStatus =
        tournament.status === 'registration' ? 'registration' : 'draft';
      await deleteCategoryDraw(tournament.id, category.id, nextStatus);
      setCategory({
        ...category,
        status: nextStatus,
        pools: [],
        matches: {},
      });
      setSelectedCourtByMatch({});
      setPreviewPools(null);
      setPreviewMatches(null);

      if (redoAfterDelete) {
        setTab('draw');
        if (generateDrawPreview()) {
          setNotice(
            'Previous draw deleted and new draw preview generated. Review and click Publish Draw.'
          );
        } else {
          setNotice('Previous draw deleted.');
        }
      } else {
        setTab('draw');
        setNotice('Draw deleted. You can now edit players or generate a new draw.');
      }
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to delete draw.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdvancePoolsToKnockout = async () => {
    if (!tournament || !category || category.pools.length === 0) return;
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const standingsByPool: Record<string, ReturnType<typeof calculatePoolStandings>> =
        {};
      for (const p of category.pools) {
        standingsByPool[p.id] = calculatePoolStandings(
          p,
          category.entries,
          matchesList
        );
      }
      const ko = generateKnockoutFromPools(
        category.pools,
        standingsByPool,
        category.config.advancePerPool,
        category.config.thirdPlaceMatch
      );
      await appendKnockoutMatches(tournament.id, category.id, ko);
      setCategory({
        ...category,
        status: 'knockout',
        matches: { ...category.matches, ...ko },
      });
      setNotice('Knockout bracket generated from current pool standings!');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to build knockout bracket.');
    } finally {
      setBusy(false);
    }
  };

  const handleLaunchScorer = async (match: CompactMatch) => {
    if (!tournament || !category) return;
    const court =
      selectedCourtByMatch[match.id] ?? match.court ?? tournament.courts[0] ?? 'Court 1';
    if (match.status === 'live' || match.status === 'called' || match.status === 'paused') {
      navigate(`/host/score/${tournament.id}/${category.id}/${match.id}`);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await startLiveMatch(tournament, category, match, court, 'live');
      navigate(`/host/score/${tournament.id}/${category.id}/${match.id}`);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to start live match.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCategoryEdit = async (values: CategoryFormValues) => {
    if (!tournament || !category) return;
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const nextStatus = values.status ?? category.status;
      await updateCategoryConfig(
        tournament.id,
        category.id,
        values.name,
        values.config,
        nextStatus
      );
      setCategory({
        ...category,
        name: values.name,
        config: values.config,
        status: nextStatus,
      });
      if (values.config.poolCount > 0) {
        setPoolCountEdit(values.config.poolCount);
      }
      setEditingCategory(false);
      setNotice('Category settings updated.');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to update category.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenMatchRules = (match: CompactMatch) => {
    if (!category) return;
    if (editingMatchRulesId === match.id) {
      setEditingMatchRulesId(null);
      setDraftMatchRules(null);
      return;
    }
    const { rules } = resolveMatchRules(category, match);
    setEditingMatchRulesId(match.id);
    setDraftMatchRules({ ...rules });
    setErrorMsg(null);
    setNotice(null);
  };

  const handleSaveMatchRules = async (matchId: string) => {
    if (!tournament || !category || !draftMatchRules) return;
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await updateMatchRules(tournament.id, category.id, matchId, draftMatchRules);
      const existingMatch = category.matches[matchId];
      if (existingMatch) {
        setCategory({
          ...category,
          matches: {
            ...category.matches,
            [matchId]: { ...existingMatch, rules: draftMatchRules },
          },
        });
      }
      setEditingMatchRulesId(null);
      setDraftMatchRules(null);
      setNotice('Match scoring rules updated.');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to update match rules.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetMatchRules = async (matchId: string) => {
    if (!tournament || !category) return;
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await updateMatchRules(tournament.id, category.id, matchId, null);
      const existingMatch = category.matches[matchId];
      if (existingMatch) {
        const nextMatch = { ...existingMatch };
        delete nextMatch.rules;
        setCategory({
          ...category,
          matches: {
            ...category.matches,
            [matchId]: nextMatch,
          },
        });
      }
      setEditingMatchRulesId(null);
      setDraftMatchRules(null);
      setNotice('Match scoring rules reset to category default.');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to reset match rules.');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !tournament || !category) {
    return <div className="h-40 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />;
  }

  const canManage =
    isAdmin ||
    (Boolean(firebaseUser?.uid) &&
      (tournament.ownerId === firebaseUser?.uid ||
        tournament.organizerIds.includes(firebaseUser?.uid ?? '')));

  if (!canManage) {
    return (
      <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-800/70 dark:bg-rose-950/50">
        <p className="text-sm font-bold text-rose-800 dark:text-rose-300">
          You can only manage categories in tournaments you created or co-host.
        </p>
        <Link
          to="/host"
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Host Studio
        </Link>
      </div>
    );
  }

  const hasKnockoutAlready = matchesList.some((m) => m.stage === 'knockout');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to={`/host/tournament/${tournament.id}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {tournament.title}
        </Link>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-orange-800 dark:bg-orange-950/70 dark:text-orange-300">
            {category.name}
          </span>
          <button
            type="button"
            onClick={() => setEditingCategory((v) => !v)}
            aria-label="Edit category settings"
            className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {editingCategory ? (
              <>
                <X className="h-3.5 w-3.5" /> Close
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </>
            )}
          </button>
        </div>
      </div>

      {editingCategory && (
        <CategoryForm
          key={category.id}
          mode="edit"
          initialName={category.name}
          initialConfig={category.config}
          initialStatus={category.status}
          hasExistingDraw={
            Object.keys(category.matches).length > 0 || category.pools.length > 0
          }
          busy={busy}
          onCancel={() => setEditingCategory(false)}
          onSubmit={handleSaveCategoryEdit}
        />
      )}

      {/* Tabs */}
      <div className="flex rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
        {(
          [
            { id: 'players', label: `Players (${entries.length})` },
            { id: 'draw', label: 'Draw / Pools' },
            { id: 'matches', label: `Matches (${matchesList.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[38px] flex-1 rounded-xl text-xs font-semibold ${
              tab === t.id
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* PLAYERS TAB */}
      {tab === 'players' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddManualPlayer}
            className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <UserPlus className="h-4 w-4 text-emerald-600" />
              Add Participant
            </div>
            <input
              type="text"
              required
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Player 1 Name"
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            {isDoublesDivision(category.config.division) && (
              <input
                type="text"
                required
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                placeholder="Partner Name"
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                placeholder="Seed # (optional)"
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="text"
                value={clubInput}
                onChange={(e) => setClubInput(e.target.value)}
                placeholder="Club (optional)"
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] w-full rounded-xl bg-slate-900 text-xs font-bold text-white dark:bg-emerald-600"
            >
              Add to Roster
            </button>
          </form>

          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {entries.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No entries yet.
              </div>
            ) : (
              entries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between px-4 py-3 text-xs"
                >
                  <div>
                    <div className="font-semibold">
                      {formatEntryDisplayName(entry)}
                      {entry.seed && (
                        <span className="ml-1.5 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-950/70 dark:text-violet-300">
                          Seed #{entry.seed}
                        </span>
                      )}
                    </div>
                    {entry.club && (
                      <div className="text-[11px] text-slate-400">{entry.club}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveEntry(entry.id)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                    title="Remove entry"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* DRAW & RANDOMIZER TAB */}
      {tab === 'draw' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold">Draw &amp; Pool Randomizer</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Seeded players are balanced across pools/halves automatically; unseeded
              players are cryptographically shuffled.
            </p>

            {category.config.format === 'pool_knockout' && (
              <label className="flex items-center justify-between text-xs font-semibold">
                <span>Number of Pools</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={poolCountEdit}
                  onChange={(e) => setPoolCountEdit(Number(e.target.value))}
                  className="min-h-[40px] w-20 rounded-xl border border-slate-300 bg-white px-3 text-center dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handlePreviewRandomize}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-xs font-bold text-white disabled:opacity-50 dark:bg-emerald-600"
            >
              <Shuffle className="h-4 w-4" />
              {previewMatches
                ? 'Re-Shuffle Preview'
                : hasPublishedDraw
                  ? 'Generate New Draw Preview'
                  : 'Randomize Draw Preview'}
            </button>
          </div>

          {previewMatches && (
            <div className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50/30 p-4 dark:border-emerald-800 dark:bg-emerald-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-800 uppercase dark:text-emerald-300">
                  Preview (Not Published Yet)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setPreviewPools(null);
                      setPreviewMatches(null);
                    }}
                    className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCommitDraw}
                    className="min-h-[38px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white disabled:opacity-50"
                  >
                    {busy ? 'Saving...' : 'Publish Draw'}
                  </button>
                </div>
              </div>

              {previewPools && previewPools.length > 0 ? (
                previewPools.map((p) => (
                  <PoolTable
                    key={p.id}
                    poolName={p.name}
                    rows={calculatePoolStandings(p, category.entries, [])}
                    advanceCount={category.config.advancePerPool}
                  />
                ))
              ) : (
                <BracketView matches={Object.values(previewMatches)} />
              )}
            </div>
          )}

          {hasPublishedDraw && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    Published Draw
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {category.pools.length > 0 ? `${category.pools.length} pools · ` : ''}
                    {matchesList.length} matches
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => performDeleteDraw(true)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Redo Draw
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => performDeleteDraw(false)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Draw
                  </button>
                </div>
              </div>

              {!previewMatches && (
                <div className="space-y-3 pt-1">
                  {category.pools.length > 0 &&
                    category.pools.map((p) => (
                      <PoolTable
                        key={p.id}
                        poolName={p.name}
                        rows={calculatePoolStandings(p, category.entries, matchesList)}
                        advanceCount={category.config.advancePerPool}
                      />
                    ))}
                  {hasKnockoutAlready && <BracketView matches={matchesList} />}
                </div>
              )}
            </div>
          )}

          {category.config.format === 'pool_knockout' &&
            category.pools.length > 0 &&
            !hasKnockoutAlready && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold">Ready for Knockout Stage?</div>
                    <div className="text-[11px] text-slate-500">
                      Seeds top {category.config.advancePerPool} from each pool into the
                      elimination bracket.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAdvancePoolsToKnockout}
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white"
                  >
                    <Trophy className="h-4 w-4" />
                    Build Bracket
                  </button>
                </div>
              </div>
            )}
        </div>
      )}

      {/* MATCHES & COURTS TAB */}
      {tab === 'matches' && (
        <div className="space-y-2.5">
          {matchesList.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Generate a draw in the Draw / Pools tab first.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {matchesList.length} matches in draw
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => performDeleteDraw(true)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Redo Draw
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => performDeleteDraw(false)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Draw
                  </button>
                </div>
              </div>
              {matchesList.map((m) => {
              const readyToPlay = Boolean(m.p1Id && m.p2Id);
              const isFinished =
                m.status === 'completed' ||
                m.status === 'walkover' ||
                m.status === 'retired';
              const isActiveLive =
                m.status === 'live' || m.status === 'called' || m.status === 'paused';
              const resolved = resolveMatchRules(category, m);
              const isEditingRules = editingMatchRulesId === m.id && draftMatchRules;

              return (
                <div
                  key={m.id}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {m.roundLabel}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {m.status === 'scheduled' && (
                        <button
                          type="button"
                          onClick={() => handleOpenMatchRules(m)}
                          aria-label={`Adjust rules for ${m.roundLabel} ${m.p1Name} vs ${m.p2Name}`}
                          className="inline-flex min-h-[26px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[10px] font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          Rules
                        </button>
                      )}
                      <MatchStatusPill status={m.status} />
                    </div>
                  </div>

                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {m.p1Name} <span className="font-normal text-slate-400">vs</span>{' '}
                    {m.p2Name}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {formatRulesSummary(resolved.rules)}
                    </span>
                    {resolved.source === 'finals' && (
                      <span className="rounded-md bg-amber-50 px-2 py-0.5 font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Finals Rule
                      </span>
                    )}
                    {resolved.source === 'match' && (
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Custom Match
                      </span>
                    )}
                  </div>

                  {isEditingRules && (
                    <div className="mt-3 space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/25 p-3 dark:border-emerald-800/70 dark:bg-emerald-950/20">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                        Match Scoring Override
                      </div>
                      <TennisRulesEditor
                        value={draftMatchRules}
                        onChange={setDraftMatchRules}
                        scoringModeLabel="Match Scoring Mode"
                        presetLabel="Match Preset"
                      />
                      <div className="flex flex-wrap gap-2">
                        {m.rules && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResetMatchRules(m.id)}
                            className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            Reset Default
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditingMatchRulesId(null);
                            setDraftMatchRules(null);
                          }}
                          className="min-h-[38px] flex-1 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveMatchRules(m.id)}
                          className="min-h-[38px] flex-1 rounded-xl bg-emerald-600 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {busy ? 'Saving...' : 'Save Match Rules'}
                        </button>
                      </div>
                    </div>
                  )}

                  {m.sets.length > 0 && (
                    <div className="mt-1 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {formatScoreSummary(m.sets, m.tiebreaks)}
                    </div>
                  )}

                  {readyToPlay && !isFinished && (
                    <div className="mt-3 flex items-center gap-2">
                      <select
                        value={
                          selectedCourtByMatch[m.id] ??
                          m.court ??
                          tournament.courts[0] ??
                          'Court 1'
                        }
                        onChange={(e) =>
                          setSelectedCourtByMatch((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                        disabled={isActiveLive}
                        className="min-h-[38px] flex-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                      >
                        {tournament.courts.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleLaunchScorer(m)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {isActiveLive ? 'Scorer' : 'Start Live'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
