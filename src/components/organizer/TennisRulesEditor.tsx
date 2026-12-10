import {
  findMatchingRulePresetId,
  formatRulesSummary,
  TENNIS_RULE_PRESETS,
} from '../../lib/sports/sportRegistry';
import type { ScoringMode, TennisRulesConfig } from '../../types/tournament';

interface TennisRulesEditorProps {
  value: TennisRulesConfig;
  onChange: (next: TennisRulesConfig) => void;
  scoringModeLabel?: string;
  presetLabel?: string;
  compact?: boolean;
}

function getTiebreakOptions(gamesPerSet: 4 | 6 | 8): number[] {
  if (gamesPerSet === 4) return [3, 4];
  if (gamesPerSet === 8) return [7, 8];
  return [5, 6];
}

export function TennisRulesEditor({
  value,
  onChange,
  scoringModeLabel = 'Match Scoring',
  presetLabel = 'Scoring Preset',
  compact = false,
}: TennisRulesEditorProps) {
  const matchedPreset = findMatchingRulePresetId(value) ?? 'custom';
  const tiebreakOptions = getTiebreakOptions(value.gamesPerSet);

  const handlePresetChange = (presetId: string) => {
    const preset = TENNIS_RULE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChange({
      ...preset.rules,
      scoringMode: value.scoringMode,
    });
  };

  const handleGamesPerSetChange = (gamesPerSet: 4 | 6 | 8) => {
    const defaultTb = gamesPerSet === 6 ? 6 : gamesPerSet - 1;
    onChange({
      ...value,
      gamesPerSet,
      tiebreakAt: defaultTb,
    });
  };

  const handleSetsToWinChange = (setsToWin: 1 | 2) => {
    onChange({
      ...value,
      setsToWin,
      superTiebreakFinalSet: setsToWin === 2 ? value.superTiebreakFinalSet : false,
    });
  };

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-[11px] font-semibold text-slate-500">
          <span>{scoringModeLabel}</span>
          <select
            value={value.scoringMode}
            onChange={(e) =>
              onChange({ ...value, scoringMode: e.target.value as ScoringMode })
            }
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="point">Point-by-Point (0/15/30/40)</option>
            <option value="game">Quick Game-by-Game</option>
          </select>
        </label>

        <label className="space-y-1 text-[11px] font-semibold text-slate-500">
          <span>{presetLabel}</span>
          <select
            value={matchedPreset}
            onChange={(e) => handlePresetChange(e.target.value)}
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {matchedPreset === 'custom' && (
              <option value="custom">Custom Rules</option>
            )}
            {TENNIS_RULE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Deuce vs Golden Point (No-Ad) */}
      {value.scoringMode === 'point' && (
        <div className="space-y-1">
          <div className="text-[11px] font-semibold text-slate-500">
            At 40–40 (Deuce Rule)
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={!value.noAd}
              onClick={() => onChange({ ...value, noAd: false })}
              className={`min-h-[38px] rounded-xl border px-2.5 text-xs font-bold transition ${
                !value.noAd
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              Deuce (Advantage)
            </button>
            <button
              type="button"
              aria-pressed={value.noAd}
              onClick={() => onChange({ ...value, noAd: true })}
              className={`min-h-[38px] rounded-xl border px-2.5 text-xs font-bold transition ${
                value.noAd
                  ? 'border-amber-500 bg-amber-500 text-white'
                  : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              Golden Point (No-Ad)
            </button>
          </div>
        </div>
      )}

      {/* Adjustable Sets / Games / Tiebreak */}
      <div className="grid grid-cols-3 gap-2">
        <label className="space-y-1 text-[11px] font-semibold text-slate-500">
          <span>Sets</span>
          <select
            value={value.setsToWin}
            onChange={(e) =>
              handleSetsToWinChange(Number(e.target.value) as 1 | 2)
            }
            className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value={1}>1 Set</option>
            <option value={2}>Best of 3</option>
          </select>
        </label>

        <label className="space-y-1 text-[11px] font-semibold text-slate-500">
          <span>Games / Set</span>
          <select
            value={value.gamesPerSet}
            onChange={(e) =>
              handleGamesPerSetChange(Number(e.target.value) as 4 | 6 | 8)
            }
            className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value={4}>4 Games</option>
            <option value={6}>6 Games</option>
            <option value={8}>8 Games</option>
          </select>
        </label>

        <label className="space-y-1 text-[11px] font-semibold text-slate-500">
          <span>Tiebreak at</span>
          <select
            value={
              tiebreakOptions.includes(value.tiebreakAt)
                ? value.tiebreakAt
                : tiebreakOptions[0]
            }
            onChange={(e) =>
              onChange({ ...value, tiebreakAt: Number(e.target.value) })
            }
            className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {tiebreakOptions.map((tb) => (
              <option key={tb} value={tb}>
                {tb}–{tb}
              </option>
            ))}
          </select>
        </label>
      </div>

      {value.setsToWin === 2 && (
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={value.superTiebreakFinalSet}
            onChange={(e) =>
              onChange({ ...value, superTiebreakFinalSet: e.target.checked })
            }
            className="h-4 w-4 rounded accent-emerald-600"
          />
          10-pt Match Super Tiebreak for 3rd Set
        </label>
      )}

      {!compact && (
        <div className="rounded-xl bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
          Active format: <span className="font-bold">{formatRulesSummary(value)}</span>
        </div>
      )}
    </div>
  );
}
