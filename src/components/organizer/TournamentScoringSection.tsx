import type { FinalRulesScope, TennisRulesConfig } from '../../types/tournament';
import { TennisRulesEditor } from './TennisRulesEditor';

interface TournamentScoringSectionProps {
  useDefaultRules: boolean;
  onToggleDefaultRules: (checked: boolean) => void;
  defaultRules: TennisRulesConfig;
  onChangeDefaultRules: (next: TennisRulesConfig) => void;
  useDefaultFinalRules: boolean;
  onToggleDefaultFinalRules: (checked: boolean) => void;
  defaultFinalRules: TennisRulesConfig;
  onChangeDefaultFinalRules: (next: TennisRulesConfig) => void;
  defaultFinalRulesScope: FinalRulesScope;
  onChangeDefaultFinalRulesScope: (next: FinalRulesScope) => void;
  existingCategoryCount?: number;
  applyToExisting?: boolean;
  onToggleApplyToExisting?: (checked: boolean) => void;
}

export function TournamentScoringSection({
  useDefaultRules,
  onToggleDefaultRules,
  defaultRules,
  onChangeDefaultRules,
  useDefaultFinalRules,
  onToggleDefaultFinalRules,
  defaultFinalRules,
  onChangeDefaultFinalRules,
  defaultFinalRulesScope,
  onChangeDefaultFinalRulesScope,
  existingCategoryCount = 0,
  applyToExisting = false,
  onToggleApplyToExisting,
}: TournamentScoringSectionProps) {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
        <input
          type="checkbox"
          checked={useDefaultRules}
          onChange={(e) => onToggleDefaultRules(e.target.checked)}
          className="h-4 w-4 rounded accent-emerald-600"
        />
        Set tournament scoring preset (Pool &amp; R32–Quarterfinals)
      </label>

      {useDefaultRules && (
        <div className="space-y-3 pt-1">
          <TennisRulesEditor
            value={defaultRules}
            onChange={onChangeDefaultRules}
            scoringModeLabel="Default Scoring Mode"
            presetLabel="Default Preset"
          />

          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white/70 p-3 dark:border-slate-700 dark:bg-slate-900/50">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={useDefaultFinalRules}
                onChange={(e) => onToggleDefaultFinalRules(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-600"
              />
              Use different scoring preset for Semis / Finals
            </label>

            {useDefaultFinalRules && (
              <div className="space-y-2.5 pt-1">
                <label className="block space-y-1 text-[11px] font-semibold text-slate-500">
                  <span>Apply Finals Rules To</span>
                  <select
                    value={defaultFinalRulesScope}
                    onChange={(e) =>
                      onChangeDefaultFinalRulesScope(e.target.value as FinalRulesScope)
                    }
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="final_only">Final Match Only</option>
                    <option value="semis_and_final">Semifinals &amp; Final</option>
                  </select>
                </label>

                <TennisRulesEditor
                  value={defaultFinalRules}
                  onChange={onChangeDefaultFinalRules}
                  scoringModeLabel="Finals Scoring Mode"
                  presetLabel="Finals Preset"
                />
              </div>
            )}
          </div>

          {existingCategoryCount > 0 && onToggleApplyToExisting && (
            <label className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
              <input
                type="checkbox"
                checked={applyToExisting}
                onChange={(e) => onToggleApplyToExisting(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-600"
              />
              Apply these scoring rules to all existing categories ({existingCategoryCount})
            </label>
          )}
        </div>
      )}
    </div>
  );
}
