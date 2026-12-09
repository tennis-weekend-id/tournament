import { useState, type FormEvent } from 'react';
import {
  DIVISION_LABELS,
  findMatchingRulePresetId,
  TENNIS_RULE_PRESETS,
} from '../../lib/sports/sportRegistry';
import type {
  CategoryConfig,
  CategoryStageStatus,
  DivisionType,
  ScoringMode,
  TournamentFormat,
} from '../../types/tournament';

const CATEGORY_STATUS_OPTIONS: Array<{ value: CategoryStageStatus; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'registration', label: 'Upcoming / Roster Setup' },
  { value: 'pool', label: 'Pool Stage' },
  { value: 'knockout', label: 'Knockout Stage' },
  { value: 'completed', label: 'Completed' },
];

export interface CategoryFormValues {
  name: string;
  config: CategoryConfig;
  status?: CategoryStageStatus;
}

interface CategoryFormProps {
  mode: 'create' | 'edit';
  initialName?: string;
  initialConfig?: CategoryConfig;
  initialStatus?: CategoryStageStatus;
  hasExistingDraw?: boolean;
  busy?: boolean;
  onCancel?: () => void;
  onSubmit: (values: CategoryFormValues) => Promise<void> | void;
}

export function CategoryForm({
  mode,
  initialName,
  initialConfig,
  initialStatus,
  hasExistingDraw = false,
  busy = false,
  onCancel,
  onSubmit,
}: CategoryFormProps) {
  const initialDivision: DivisionType = initialConfig?.division ?? 'mens_singles';
  const matchedPreset = initialConfig
    ? findMatchingRulePresetId(initialConfig.rules)
    : TENNIS_RULE_PRESETS[0].id;

  const [name, setName] = useState(initialName ?? DIVISION_LABELS[initialDivision]);
  const [division, setDivision] = useState<DivisionType>(initialDivision);
  const [format, setFormat] = useState<TournamentFormat>(
    initialConfig?.format ?? 'pool_knockout'
  );
  const [scoringMode, setScoringMode] = useState<ScoringMode>(
    initialConfig?.rules.scoringMode ?? 'point'
  );
  const [presetId, setPresetId] = useState<string>(matchedPreset ?? 'custom');
  const [poolCount, setPoolCount] = useState<number>(
    initialConfig?.poolCount && initialConfig.poolCount > 0
      ? initialConfig.poolCount
      : 2
  );
  const [advancePerPool, setAdvancePerPool] = useState<number>(
    initialConfig?.advancePerPool && initialConfig.advancePerPool > 0
      ? initialConfig.advancePerPool
      : 2
  );
  const [thirdPlaceMatch, setThirdPlaceMatch] = useState<boolean>(
    initialConfig?.thirdPlaceMatch ?? true
  );
  const [status, setStatus] = useState<CategoryStageStatus>(
    initialStatus ?? 'draft'
  );

  const handleDivisionChange = (nextDiv: DivisionType) => {
    const prevDefaultName = DIVISION_LABELS[division];
    setDivision(nextDiv);
    if (!name.trim() || name.trim() === prevDefaultName) {
      setName(DIVISION_LABELS[nextDiv]);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const baseRules =
      presetId === 'custom' && initialConfig
        ? {
            setsToWin: initialConfig.rules.setsToWin,
            gamesPerSet: initialConfig.rules.gamesPerSet,
            tiebreakAt: initialConfig.rules.tiebreakAt,
            noAd: initialConfig.rules.noAd,
            superTiebreakFinalSet: initialConfig.rules.superTiebreakFinalSet,
          }
        : (TENNIS_RULE_PRESETS.find((p) => p.id === presetId) ?? TENNIS_RULE_PRESETS[0])
            .rules;

    const config: CategoryConfig = {
      format,
      division,
      rules: { ...baseRules, scoringMode },
      poolCount: format === 'pool_knockout' ? poolCount : 0,
      advancePerPool: format === 'pool_knockout' ? advancePerPool : 0,
      thirdPlaceMatch,
      ...(initialConfig?.maxEntries !== undefined
        ? { maxEntries: initialConfig.maxEntries }
        : {}),
    };

    await onSubmit({
      name: name.trim(),
      config,
      ...(mode === 'edit' && initialStatus ? { status } : {}),
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-3xl border border-emerald-200 bg-white p-4 dark:border-emerald-800/70 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold">
          {mode === 'create' ? 'New Category' : 'Edit Category'}
        </h3>
      </div>

      <label className="block space-y-1 text-[11px] font-semibold text-slate-500">
        <span>Category Name</span>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Category Name"
          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-[11px] font-semibold text-slate-500">
          <span>Division</span>
          <select
            value={division}
            onChange={(e) => handleDivisionChange(e.target.value as DivisionType)}
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {presetId === 'custom' && (
              <option value="custom">Custom Rules (keep existing)</option>
            )}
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
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>
        </div>
      )}

      {mode === 'edit' && initialStatus && (
        <label className="block space-y-1 text-[11px] font-semibold text-slate-500">
          <span>Category Stage</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as CategoryStageStatus)}
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {CATEGORY_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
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

      {hasExistingDraw && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
          Draw already exists. Changing draw format or pool count won&apos;t alter
          published matches until you re-publish in Draw / Pools.
        </p>
      )}

      <div className="flex gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
        >
          {busy
            ? 'Saving...'
            : mode === 'create'
              ? 'Create Category'
              : 'Save Category'}
        </button>
      </div>
    </form>
  );
}
