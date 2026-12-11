import type {
  CategoryDoc,
  CompactMatch,
  DivisionType,
  FinalRulesScope,
  SportId,
  TennisRulesConfig,
} from '../../types/tournament';
import {
  getDeuceMode,
  getTiebreakTargetPoints,
  isTiebreakEnabled,
} from '../tournament/tennisScoring';

export interface SportDefinition {
  id: SportId;
  label: string;
  enabled: boolean;
  badgeClass: string;
  activePillClass: string;
  cardBorderClass: string;
  dotClass: string;
}

/**
 * Sport metadata aligned with MatchUp's Slate + Emerald + Sport-Accent design system.
 * Only Tennis is enabled in v1; Table Tennis and Padel adapters are pre-registered for future expansion.
 */
export const SPORT_REGISTRY: Record<SportId, SportDefinition> = {
  tennis: {
    id: 'tennis',
    label: 'Tennis',
    enabled: true,
    badgeClass:
      'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800/80',
    activePillClass: 'bg-orange-600 text-white border-orange-600',
    cardBorderClass: 'border-l-4 border-l-orange-500',
    dotClass: 'bg-orange-500',
  },
  table_tennis: {
    id: 'table_tennis',
    label: 'Table Tennis',
    enabled: false,
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800/80',
    activePillClass: 'bg-indigo-600 text-white border-indigo-600',
    cardBorderClass: 'border-l-4 border-l-indigo-500',
    dotClass: 'bg-indigo-500',
  },
  padel: {
    id: 'padel',
    label: 'Padel',
    enabled: false,
    badgeClass:
      'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-800/80',
    activePillClass: 'bg-cyan-700 text-white border-cyan-700',
    cardBorderClass: 'border-l-4 border-l-cyan-500',
    dotClass: 'bg-cyan-500',
  },
};

export const DIVISION_LABELS: Record<DivisionType, string> = {
  mens_singles: "Men's Singles",
  womens_singles: "Women's Singles",
  mens_doubles: "Men's Doubles",
  womens_doubles: "Women's Doubles",
  mixed_doubles: 'Mixed Doubles',
  open_singles: 'Open Singles',
  open_doubles: 'Open Doubles',
};

export function isDoublesDivision(division: DivisionType): boolean {
  return division.includes('doubles');
}

export const TENNIS_RULE_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  rules: Omit<TennisRulesConfig, 'scoringMode'>;
}> = [
  {
    id: 'single_set_6',
    label: 'Single Set (First to 6)',
    description: '1 set to 6 games, 7-pt tiebreak at 6-6, unlimited deuce',
    rules: {
      setsToWin: 1,
      gamesPerSet: 6,
      tiebreakEnabled: true,
      tiebreakAt: 6,
      tiebreakPoints: 7,
      noAd: false,
      deuceMode: 'unlimited',
      superTiebreakFinalSet: false,
    },
  },
  {
    id: 'amateur_quick_6',
    label: 'Amateur Quick 6 (1x Deuce, No TB)',
    description: '1 set to 6 games (first to 6 wins), 1x deuce then golden point',
    rules: {
      setsToWin: 1,
      gamesPerSet: 6,
      tiebreakEnabled: false,
      tiebreakAt: 0,
      tiebreakPoints: 7,
      noAd: false,
      deuceMode: 'once',
      superTiebreakFinalSet: false,
    },
  },
  {
    id: 'short_set_5',
    label: 'Short Set (First to 5)',
    description: '1 set to 5 games, 7-pt tiebreak at 5-5, 1x deuce',
    rules: {
      setsToWin: 1,
      gamesPerSet: 5,
      tiebreakEnabled: true,
      tiebreakAt: 5,
      tiebreakPoints: 7,
      noAd: false,
      deuceMode: 'once',
      superTiebreakFinalSet: false,
    },
  },
  {
    id: 'short_set_4',
    label: 'Fast4 Set (First to 4)',
    description: '1 set to 4 games, Golden Point, 5-pt tiebreak at 3-3',
    rules: {
      setsToWin: 1,
      gamesPerSet: 4,
      tiebreakEnabled: true,
      tiebreakAt: 3,
      tiebreakPoints: 5,
      noAd: true,
      deuceMode: 'golden_point',
      superTiebreakFinalSet: false,
    },
  },
  {
    id: 'best_of_3_super',
    label: 'Best of 3 + Match Tiebreak',
    description: '2 sets to 6 games, 7-pt tiebreak at 6-6, 10-pt super tiebreak at 1-1',
    rules: {
      setsToWin: 2,
      gamesPerSet: 6,
      tiebreakEnabled: true,
      tiebreakAt: 6,
      tiebreakPoints: 7,
      noAd: false,
      deuceMode: 'unlimited',
      superTiebreakFinalSet: true,
    },
  },
  {
    id: 'best_of_3_full',
    label: 'Best of 3 Full Sets',
    description: '2 sets to win, 6 games per set, 7-pt tiebreaks',
    rules: {
      setsToWin: 2,
      gamesPerSet: 6,
      tiebreakEnabled: true,
      tiebreakAt: 6,
      tiebreakPoints: 7,
      noAd: false,
      deuceMode: 'unlimited',
      superTiebreakFinalSet: false,
    },
  },
];

export function findMatchingRulePresetId(rules: TennisRulesConfig): string | null {
  const tbEnabled = isTiebreakEnabled(rules);
  const deuceMode = getDeuceMode(rules);
  const tbPoints = getTiebreakTargetPoints(rules);

  const matched = TENNIS_RULE_PRESETS.find((p) => {
    const pTbEnabled = p.rules.tiebreakEnabled ?? p.rules.tiebreakAt > 0;
    const pDeuce = p.rules.deuceMode ?? (p.rules.noAd ? 'golden_point' : 'unlimited');
    const pTbPoints = p.rules.tiebreakPoints ?? 7;

    if (
      p.rules.setsToWin !== rules.setsToWin ||
      p.rules.gamesPerSet !== rules.gamesPerSet ||
      pTbEnabled !== tbEnabled ||
      pDeuce !== deuceMode ||
      p.rules.superTiebreakFinalSet !== rules.superTiebreakFinalSet
    ) {
      return false;
    }
    if (!tbEnabled) return true;
    return p.rules.tiebreakAt === rules.tiebreakAt && pTbPoints === tbPoints;
  });
  return matched?.id ?? null;
}

export function getDefaultTennisRules(): TennisRulesConfig {
  return {
    scoringMode: 'point',
    ...TENNIS_RULE_PRESETS[0].rules,
  };
}

export function formatRulesSummary(rules: TennisRulesConfig): string {
  const setsLabel =
    rules.setsToWin === 1
      ? `1 Set to ${rules.gamesPerSet}`
      : rules.superTiebreakFinalSet
        ? `Bo3 to ${rules.gamesPerSet} (10-pt STB)`
        : `Bo3 to ${rules.gamesPerSet}`;

  const tbLabel = isTiebreakEnabled(rules)
    ? `TB@${rules.tiebreakAt} (${getTiebreakTargetPoints(rules)}-pt)`
    : `No TB (First to ${rules.gamesPerSet})`;

  if (rules.scoringMode === 'game') {
    return `Quick Game · ${setsLabel} · ${tbLabel}`;
  }

  const deuceMode = getDeuceMode(rules);
  const deuceLabel =
    deuceMode === 'golden_point'
      ? 'Golden Point'
      : deuceMode === 'once'
        ? '1x Deuce'
        : 'Deuce';
  return `${setsLabel} · ${tbLabel} · ${deuceLabel}`;
}

export function isFinalsScopeMatch(
  match: Pick<CompactMatch, 'roundLabel'>,
  scope: FinalRulesScope = 'final_only'
): boolean {
  if (match.roundLabel === 'Final') return true;
  if (scope === 'semis_and_final' && match.roundLabel === 'Semifinals') return true;
  return false;
}

export function resolveMatchRules(
  category: Pick<CategoryDoc, 'config'>,
  match: Pick<CompactMatch, 'roundLabel' | 'rules'>
): { rules: TennisRulesConfig; source: 'match' | 'finals' | 'category' } {
  if (match.rules) {
    return { rules: match.rules, source: 'match' };
  }
  if (
    category.config.finalRules &&
    isFinalsScopeMatch(match, category.config.finalRulesScope ?? 'final_only')
  ) {
    return { rules: category.config.finalRules, source: 'finals' };
  }
  return { rules: category.config.rules, source: 'category' };
}
