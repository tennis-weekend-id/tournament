import type {
  CategoryDoc,
  CompactMatch,
  DivisionType,
  FinalRulesScope,
  SportId,
  TennisRulesConfig,
} from '../../types/tournament';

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
    id: 'pro_set_8',
    label: 'Pro Set (First to 8)',
    description: '1 set to 8 games, 7-pt tiebreak at 7-7',
    rules: {
      setsToWin: 1,
      gamesPerSet: 8,
      tiebreakAt: 7,
      noAd: false,
      superTiebreakFinalSet: false,
    },
  },
  {
    id: 'single_set_6',
    label: 'Single Set (First to 6)',
    description: '1 set to 6 games, 7-pt tiebreak at 6-6',
    rules: {
      setsToWin: 1,
      gamesPerSet: 6,
      tiebreakAt: 6,
      noAd: false,
      superTiebreakFinalSet: false,
    },
  },
  {
    id: 'short_set_4',
    label: 'Fast4 Set (First to 4)',
    description: '1 set to 4 games, No-Ad, tiebreak at 3-3',
    rules: {
      setsToWin: 1,
      gamesPerSet: 4,
      tiebreakAt: 3,
      noAd: true,
      superTiebreakFinalSet: false,
    },
  },
  {
    id: 'best_of_3_super',
    label: 'Best of 3 + Match Tiebreak',
    description: '2 sets to 6 games, 10-pt super tiebreak at 1-1',
    rules: {
      setsToWin: 2,
      gamesPerSet: 6,
      tiebreakAt: 6,
      noAd: false,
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
      tiebreakAt: 6,
      noAd: false,
      superTiebreakFinalSet: false,
    },
  },
];

export function findMatchingRulePresetId(rules: TennisRulesConfig): string | null {
  const matched = TENNIS_RULE_PRESETS.find(
    (p) =>
      p.rules.setsToWin === rules.setsToWin &&
      p.rules.gamesPerSet === rules.gamesPerSet &&
      p.rules.tiebreakAt === rules.tiebreakAt &&
      p.rules.noAd === rules.noAd &&
      p.rules.superTiebreakFinalSet === rules.superTiebreakFinalSet
  );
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

  if (rules.scoringMode === 'game') {
    return `Quick Game · ${setsLabel} · TB@${rules.tiebreakAt}`;
  }

  const deuceLabel = rules.noAd ? 'Golden Point' : 'Deuce';
  return `${setsLabel} · TB@${rules.tiebreakAt} · ${deuceLabel}`;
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
