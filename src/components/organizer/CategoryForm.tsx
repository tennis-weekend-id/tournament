import { useState, type FormEvent } from 'react';
import {
  DIVISION_LABELS,
  getDefaultTennisRules,
  TENNIS_RULE_PRESETS,
} from '../../lib/sports/sportRegistry';
import type {
  CategoryConfig,
  CategoryStageStatus,
  DivisionType,
  FinalRulesScope,
  TennisRulesConfig,
  TournamentFormat,
} from '../../types/tournament';
import { TennisRulesEditor } from './TennisRulesEditor';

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
  defaultRules?: TennisRulesConfig;
  defaultFinalRules?: TennisRulesConfig;
  defaultFinalRulesScope?: FinalRulesScope;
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
  defaultRules,
  defaultFinalRules,
  defaultFinalRulesScope,
  hasExistingDraw = false,
  busy = false,
  onCancel,
  onSubmit,
}: CategoryFormProps) {
  const initialDivision: DivisionType = initialConfig?.division ?? 'mens_singles';
  const initialBaseRules: TennisRulesConfig =
    initialConfig?.rules ?? defaultRules ?? getDefaultTennisRules();
  const defaultFinalsPreset =
    TENNIS_RULE_PRESETS.find((p) => p.id === 'best_of_3_super')?.rules ??
    TENNIS_RULE_PRESETS[0].rules;

  const [name, setName] = useState(initialName ?? DIVISION_LABELS[initialDivision]);
  const [division, setDivision] = useState<DivisionType>(initialDivision);
  const [format, setFormat] = useState<TournamentFormat>(
    initialConfig?.format ?? 'pool_knockout'
  );
  const [rules, setRules] = useState<TennisRulesConfig>(initialBaseRules);
  const [useFinalRules, setUseFinalRules] = useState<boolean>(
    Boolean(initialConfig?.finalRules ?? (mode === 'create' ? defaultFinalRules : undefined))
  );
  const [finalRulesScope, setFinalRulesScope] = useState<FinalRulesScope>(
    initialConfig?.finalRulesScope ??
      (mode === 'create' ? defaultFinalRulesScope : undefined) ??
      'final_only'
  );
  const [finalRules, setFinalRules] = useState<TennisRulesConfig>(
    initialConfig?.finalRules ??
      (mode === 'create' ? defaultFinalRules : undefined) ?? {
        scoringMode: initialBaseRules.scoringMode,
        ...defaultFinalsPreset,
      }
  );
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

    const config: CategoryConfig = {
      format,
      division,
      rules,
      ...(useFinalRules ? { finalRules, finalRulesScope } : {}),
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

      {/* Regular Match Scoring Rules */}
      <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/30">
        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          Regular Match Scoring (Pool / R32–Quarterfinals)
        </div>
        <TennisRulesEditor value={rules} onChange={setRules} />
      </div>

      {/* Finals Scoring Override */}
      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/30">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={useFinalRules}
            onChange={(e) => setUseFinalRules(e.target.checked)}
            className="h-4 w-4 rounded accent-emerald-600"
          />
          Use different scoring preset for Finals
        </label>

        {useFinalRules && (
          <div className="space-y-2.5 pt-1">
            <label className="block space-y-1 text-[11px] font-semibold text-slate-500">
              <span>Apply Finals Rules To</span>
              <select
                value={finalRulesScope}
                onChange={(e) =>
                  setFinalRulesScope(e.target.value as FinalRulesScope)
                }
                className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="final_only">Final Match Only</option>
                <option value="semis_and_final">Semifinals &amp; Final</option>
              </select>
            </label>

            <TennisRulesEditor
              value={finalRules}
              onChange={setFinalRules}
              scoringModeLabel="Finals Scoring Mode"
              presetLabel="Finals Preset"
            />
          </div>
        )}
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
