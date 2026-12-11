import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { TournamentStatusPill } from '../../components/common/StatusPill';
import {
  CategoryForm,
  type CategoryFormValues,
} from '../../components/organizer/CategoryForm';
import { CoOrganizersTab } from '../../components/organizer/CoOrganizersTab';
import { TournamentScoringSection } from '../../components/organizer/TournamentScoringSection';
import {
  formatRulesSummary,
  getDefaultTennisRules,
  TENNIS_RULE_PRESETS,
} from '../../lib/sports/sportRegistry';
import {
  applyTournamentScoringDefaultsToCategories,
  createCategory,
  deleteTournament,
  getCategoryDoc,
  getTournament,
  updateCategoryConfig,
  updateTournament,
} from '../../services/tournamentService';
import { useAuth } from '../../contexts/AuthContext';
import type {
  CategoryDoc,
  FinalRulesScope,
  TennisRulesConfig,
  Tournament,
  TournamentStatus,
} from '../../types/tournament';

type TournamentManageTab = 'categories' | 'organizers';

export function OrganizerTournamentPage() {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const navigate = useNavigate();
  const { firebaseUser, isAdmin } = useAuth();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TournamentManageTab>('categories');
  const [showAddCat, setShowAddCat] = useState(false);

  // Tournament edit fields
  const [editingTournament, setEditingTournament] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [courtsText, setCourtsText] = useState('');
  const defaultFinalsPreset =
    TENNIS_RULE_PRESETS.find((p) => p.id === 'best_of_3_super')?.rules ??
    TENNIS_RULE_PRESETS[0].rules;
  const [useDefaultRules, setUseDefaultRules] = useState(false);
  const [editDefaultRules, setEditDefaultRules] = useState<TennisRulesConfig>(
    getDefaultTennisRules()
  );
  const [useDefaultFinalRules, setUseDefaultFinalRules] = useState(false);
  const [editDefaultFinalRules, setEditDefaultFinalRules] =
    useState<TennisRulesConfig>({
      scoringMode: 'point',
      ...defaultFinalsPreset,
    });
  const [editDefaultFinalRulesScope, setEditDefaultFinalRulesScope] =
    useState<FinalRulesScope>('final_only');
  const [applyScoringToExisting, setApplyScoringToExisting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Category editing state
  const [editingCategory, setEditingCategory] = useState<CategoryDoc | null>(null);
  const [loadingCatId, setLoadingCatId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const syncTournamentFields = (t: Tournament) => {
    setEditTitle(t.title);
    setEditVenue(t.venue);
    setEditCity(t.city ?? '');
    setEditDescription(t.description ?? '');
    setEditStartDate(t.startDate);
    setEditEndDate(t.endDate);
    setCourtsText(t.courts.join(', '));
    setUseDefaultRules(Boolean(t.defaultRules));
    setEditDefaultRules(t.defaultRules ?? getDefaultTennisRules());
    setUseDefaultFinalRules(Boolean(t.defaultFinalRules));
    setEditDefaultFinalRules(
      t.defaultFinalRules ?? {
        scoringMode: t.defaultRules?.scoringMode ?? 'point',
        ...defaultFinalsPreset,
      }
    );
    setEditDefaultFinalRulesScope(t.defaultFinalRulesScope ?? 'final_only');
    setApplyScoringToExisting(false);
  };

  const load = async () => {
    if (!tournamentId) return;
    setLoading(true);
    try {
      const t = await getTournament(tournamentId);
      setTournament(t);
      if (t) syncTournamentFields(t);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [tournamentId]);

  const handleOpenEditTournament = () => {
    if (!tournament) return;
    syncTournamentFields(tournament);
    setErrorMsg(null);
    setStatusMsg(null);
    setEditingTournament(true);
  };

  const handleSaveTournamentDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (!tournament) return;
    if (editEndDate < editStartDate) {
      setErrorMsg('End date must be on or after start date.');
      return;
    }

    const trimmedTitle = editTitle.trim();
    const trimmedVenue = editVenue.trim();
    if (!trimmedTitle || !trimmedVenue) return;

    const courts = courtsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const nextCourts = courts.length ? courts : ['Court 1'];
    const trimmedCity = editCity.trim() || undefined;
    const trimmedDescription = editDescription.trim() || undefined;
    const nextDefaultRules = useDefaultRules ? editDefaultRules : undefined;
    const nextDefaultFinalRules =
      useDefaultRules && useDefaultFinalRules ? editDefaultFinalRules : undefined;
    const nextDefaultFinalRulesScope =
      useDefaultRules && useDefaultFinalRules ? editDefaultFinalRulesScope : undefined;

    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await updateTournament(tournament.id, {
        title: trimmedTitle,
        venue: trimmedVenue,
        city: trimmedCity,
        description: trimmedDescription,
        startDate: editStartDate,
        endDate: editEndDate,
        courts: nextCourts,
        defaultRules: nextDefaultRules,
        defaultFinalRules: nextDefaultFinalRules,
        defaultFinalRulesScope: nextDefaultFinalRulesScope,
      });

      let nextSummaries = tournament.categorySummaries;
      if (
        applyScoringToExisting &&
        nextDefaultRules &&
        tournament.categorySummaries.length > 0
      ) {
        await applyTournamentScoringDefaultsToCategories(
          tournament.id,
          nextDefaultRules,
          nextDefaultFinalRules,
          nextDefaultFinalRulesScope
        );
        nextSummaries = tournament.categorySummaries.map((s) => ({
          ...s,
          scoringMode: nextDefaultRules.scoringMode,
        }));
      }

      setTournament({
        ...tournament,
        title: trimmedTitle,
        venue: trimmedVenue,
        city: trimmedCity,
        description: trimmedDescription,
        startDate: editStartDate,
        endDate: editEndDate,
        courts: nextCourts,
        defaultRules: nextDefaultRules,
        defaultFinalRules: nextDefaultFinalRules,
        defaultFinalRulesScope: nextDefaultFinalRulesScope,
        categorySummaries: nextSummaries,
      });
      setCourtsText(nextCourts.join(', '));
      setEditingTournament(false);
      setStatusMsg(
        applyScoringToExisting && nextDefaultRules
          ? 'Tournament details & category scoring rules updated.'
          : 'Tournament details updated.'
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (status: TournamentStatus) => {
    if (!tournament) return;
    await updateTournament(tournament.id, { status });
    setTournament({ ...tournament, status });
  };

  const handleSaveCourts = async () => {
    if (!tournament) return;
    const parsed = courtsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const courts = parsed.length ? parsed : ['Court 1'];
    await updateTournament(tournament.id, { courts });
    setTournament({ ...tournament, courts });
    setCourtsText(courts.join(', '));
    setStatusMsg('Courts updated.');
  };

  const handleCreateCategory = async (values: CategoryFormValues) => {
    if (!tournament) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const cat = await createCategory(tournament, values.name, values.config);
      setShowAddCat(false);
      navigate(`/host/tournament/${tournament.id}/category/${cat.id}`);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleStartEditCategory = async (categoryId: string) => {
    if (!tournament) return;
    if (editingCategory?.id === categoryId) {
      setEditingCategory(null);
      return;
    }
    setLoadingCatId(categoryId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const catDoc = await getCategoryDoc(tournament.id, categoryId);
      if (!catDoc) {
        setErrorMsg('Category could not be loaded.');
        return;
      }
      setEditingCategory(catDoc);
      setShowAddCat(false);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoadingCatId(null);
    }
  };

  const handleSaveCategoryEdit = async (values: CategoryFormValues) => {
    if (!tournament || !editingCategory) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const nextStatus = values.status ?? editingCategory.status;
      await updateCategoryConfig(
        tournament.id,
        editingCategory.id,
        values.name,
        values.config,
        nextStatus
      );
      setTournament({
        ...tournament,
        categorySummaries: tournament.categorySummaries.map((s) =>
          s.id === editingCategory.id
            ? {
                ...s,
                name: values.name,
                division: values.config.division,
                format: values.config.format,
                scoringMode: values.config.rules.scoringMode,
                status: nextStatus,
              }
            : s
        ),
      });
      setEditingCategory(null);
      setStatusMsg(`Updated "${values.name}".`);
    } catch (err) {
      setErrorMsg((err as Error).message);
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

  const canManage =
    isAdmin ||
    (Boolean(firebaseUser?.uid) &&
      (tournament.ownerId === firebaseUser?.uid ||
        tournament.organizerIds.includes(firebaseUser?.uid ?? '')));

  if (!canManage) {
    return (
      <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-800/70 dark:bg-rose-950/50">
        <p className="text-sm font-bold text-rose-800 dark:text-rose-300">
          You can only modify tournaments you created or co-host.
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
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold">{tournament.title}</h1>
            <p className="text-xs text-slate-500">
              {tournament.venue}
              {tournament.city ? `, ${tournament.city}` : ''} · {tournament.startDate}
              {tournament.endDate && tournament.endDate !== tournament.startDate
                ? ` – ${tournament.endDate}`
                : ''}
            </p>
            {tournament.description && (
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {tournament.description}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <TournamentStatusPill status={tournament.status} />
            <button
              type="button"
              onClick={() =>
                editingTournament
                  ? setEditingTournament(false)
                  : handleOpenEditTournament()
              }
              aria-label="Edit tournament details"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {editingTournament ? (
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

        {editingTournament && (
          <form
            onSubmit={handleSaveTournamentDetails}
            className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/30 p-3.5 dark:border-emerald-800/70 dark:bg-emerald-950/20"
          >
            <h2 className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
              Edit Tournament Details
            </h2>
            <label className="block space-y-1 text-[11px] font-semibold text-slate-500">
              <span>Title</span>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Tournament Title"
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] font-semibold text-slate-500">
                <span>Venue</span>
                <input
                  type="text"
                  required
                  value={editVenue}
                  onChange={(e) => setEditVenue(e.target.value)}
                  placeholder="Club / Venue"
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1 text-[11px] font-semibold text-slate-500">
                <span>City (optional)</span>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  placeholder="City"
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] font-semibold text-slate-500">
                <span>Start Date</span>
                <input
                  type="date"
                  required
                  value={editStartDate}
                  onChange={(e) => setEditStartDate(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1 text-[11px] font-semibold text-slate-500">
                <span>End Date</span>
                <input
                  type="date"
                  required
                  value={editEndDate}
                  onChange={(e) => setEditEndDate(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </label>
            </div>
            <label className="block space-y-1 text-[11px] font-semibold text-slate-500">
              <span>Description (optional)</span>
              <textarea
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Format notes, entry rules, contact info..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>
            <label className="block space-y-1 text-[11px] font-semibold text-slate-500">
              <span>Courts (comma-separated)</span>
              <input
                type="text"
                value={courtsText}
                onChange={(e) => setCourtsText(e.target.value)}
                placeholder="Court 1, Court 2"
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>
            <TournamentScoringSection
              useDefaultRules={useDefaultRules}
              onToggleDefaultRules={setUseDefaultRules}
              defaultRules={editDefaultRules}
              onChangeDefaultRules={setEditDefaultRules}
              useDefaultFinalRules={useDefaultFinalRules}
              onToggleDefaultFinalRules={setUseDefaultFinalRules}
              defaultFinalRules={editDefaultFinalRules}
              onChangeDefaultFinalRules={setEditDefaultFinalRules}
              defaultFinalRulesScope={editDefaultFinalRulesScope}
              onChangeDefaultFinalRulesScope={setEditDefaultFinalRulesScope}
              existingCategoryCount={tournament.categorySummaries.length}
              applyToExisting={applyScoringToExisting}
              onToggleApplyToExisting={setApplyScoringToExisting}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditingTournament(false)}
                className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] flex-1 rounded-xl bg-emerald-600 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px] font-semibold text-slate-500">
            <span>Status</span>
            <select
              value={tournament.status}
              onChange={(e) => handleStatusChange(e.target.value as TournamentStatus)}
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="draft">Draft (Hidden)</option>
              <option value="registration">Upcoming</option>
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

        {!editingTournament && (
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
        )}

        {tournament.defaultRules && !editingTournament && (
          <div className="space-y-1 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
            <div>
              Default preset (R32–QF):{' '}
              <span className="font-bold">{formatRulesSummary(tournament.defaultRules)}</span>
            </div>
            {tournament.defaultFinalRules && (
              <div>
                Finals preset (
                {tournament.defaultFinalRulesScope === 'semis_and_final'
                  ? 'Semis & Final'
                  : 'Final only'}
                ):{' '}
                <span className="font-bold">
                  {formatRulesSummary(tournament.defaultFinalRules)}
                </span>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <p className="text-xs font-medium text-rose-700 dark:text-rose-400">
            {errorMsg}
          </p>
        )}

        {statusMsg && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {statusMsg}
          </p>
        )}
      </div>

      {/* Section Tabs */}
      <div className="flex rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`min-h-[38px] flex-1 rounded-xl text-xs font-semibold transition ${
            activeTab === 'categories'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Categories ({tournament.categorySummaries.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('organizers')}
          className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition ${
            activeTab === 'organizers'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Organizers ({Array.from(new Set([tournament.ownerId, ...tournament.organizerIds])).length})
        </button>
      </div>

      {activeTab === 'organizers' ? (
        <CoOrganizersTab
          tournament={tournament}
          isAdmin={isAdmin}
          onOrganizersChanged={(nextIds) =>
            setTournament((prev) =>
              prev ? { ...prev, organizerIds: nextIds } : prev
            )
          }
        />
      ) : (
        <>
          {/* Categories Header */}
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold">
              Categories ({tournament.categorySummaries.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowAddCat((v) => !v);
                setEditingCategory(null);
              }}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
            >
              {showAddCat ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {showAddCat ? 'Close' : 'Add Category'}
            </button>
          </div>

          {/* Add Category Form */}
          {showAddCat && (
            <CategoryForm
              mode="create"
              defaultRules={tournament.defaultRules}
              defaultFinalRules={tournament.defaultFinalRules}
              defaultFinalRulesScope={tournament.defaultFinalRulesScope}
              busy={busy}
              onCancel={() => setShowAddCat(false)}
              onSubmit={handleCreateCategory}
            />
          )}

      {/* Categories List */}
      <div className="space-y-2.5">
        {tournament.categorySummaries.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            Add at least one category (e.g., Men&apos;s Singles) to start managing
            players and draws.
          </div>
        ) : (
          tournament.categorySummaries.map((cat) => {
            const isEditingThis = editingCategory?.id === cat.id;
            return (
              <div key={cat.id} className="space-y-2">
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <Link
                    to={`/host/tournament/${tournament.id}/category/${cat.id}`}
                    className="min-w-0 flex-1"
                  >
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {cat.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span>
                        {cat.format === 'pool_knockout' ? 'Pool → KO' : 'Direct KO'}
                      </span>
                      <span>·</span>
                      <span>
                        {cat.scoringMode === 'point'
                          ? 'Point-by-Point'
                          : 'Game-by-Game'}
                      </span>
                      <span>·</span>
                      <span>{cat.entryCount} entries</span>
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={loadingCatId === cat.id}
                      onClick={() => handleStartEditCategory(cat.id)}
                      aria-label={`Edit category ${cat.name}`}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {isEditingThis ? (
                        <X className="h-3.5 w-3.5" />
                      ) : (
                        <Pencil className="h-3.5 w-3.5" />
                      )}
                      {loadingCatId === cat.id
                        ? '...'
                        : isEditingThis
                          ? 'Close'
                          : 'Edit'}
                    </button>
                    <Link
                      to={`/host/tournament/${tournament.id}/category/${cat.id}`}
                      aria-label={`Open ${cat.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>

                {isEditingThis && editingCategory && (
                  <CategoryForm
                    key={editingCategory.id}
                    mode="edit"
                    initialName={editingCategory.name}
                    initialConfig={editingCategory.config}
                    initialStatus={editingCategory.status}
                    hasExistingDraw={
                      Object.keys(editingCategory.matches).length > 0 ||
                      editingCategory.pools.length > 0
                    }
                    busy={busy}
                    onCancel={() => setEditingCategory(null)}
                    onSubmit={handleSaveCategoryEdit}
                  />
                )}
              </div>
            );
          })
        )}
      </div>
        </>
      )}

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
