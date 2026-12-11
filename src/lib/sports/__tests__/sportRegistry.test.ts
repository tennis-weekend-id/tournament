import { describe, expect, it } from 'vitest';
import {
  formatRulesSummary,
  resolveMatchRules,
} from '../sportRegistry';
import type { CategoryDoc, CompactMatch, TennisRulesConfig } from '../../../types/tournament';

const regularRules: TennisRulesConfig = {
  scoringMode: 'point',
  setsToWin: 1,
  gamesPerSet: 5,
  tiebreakEnabled: true,
  tiebreakAt: 5,
  tiebreakPoints: 7,
  noAd: true,
  deuceMode: 'golden_point',
  superTiebreakFinalSet: false,
};

const finalRules: TennisRulesConfig = {
  scoringMode: 'point',
  setsToWin: 2,
  gamesPerSet: 6,
  tiebreakEnabled: true,
  tiebreakAt: 6,
  tiebreakPoints: 7,
  noAd: false,
  deuceMode: 'unlimited',
  superTiebreakFinalSet: true,
};

const customMatchRules: TennisRulesConfig = {
  scoringMode: 'point',
  setsToWin: 1,
  gamesPerSet: 4,
  tiebreakAt: 3,
  noAd: true,
  superTiebreakFinalSet: false,
};

const baseCategory: Pick<CategoryDoc, 'config'> = {
  config: {
    format: 'pool_knockout',
    division: 'mens_singles',
    rules: regularRules,
    finalRules,
    finalRulesScope: 'final_only',
    poolCount: 2,
    advancePerPool: 2,
    thirdPlaceMatch: true,
  },
};

function makeMatch(roundLabel: string, rules?: TennisRulesConfig): Pick<CompactMatch, 'roundLabel' | 'rules'> {
  return { roundLabel, ...(rules ? { rules } : {}) };
}

describe('sportRegistry rules resolution & formatting', () => {
  it('resolves category, finals, and per-match rules in priority order', () => {
    expect(resolveMatchRules(baseCategory, makeMatch('Pool A · R1'))).toEqual({
      rules: regularRules,
      source: 'category',
    });

    expect(resolveMatchRules(baseCategory, makeMatch('Semifinals'))).toEqual({
      rules: regularRules,
      source: 'category',
    });

    expect(resolveMatchRules(baseCategory, makeMatch('Final'))).toEqual({
      rules: finalRules,
      source: 'finals',
    });

    const semisAndFinalCat: Pick<CategoryDoc, 'config'> = {
      config: { ...baseCategory.config, finalRulesScope: 'semis_and_final' },
    };
    expect(resolveMatchRules(semisAndFinalCat, makeMatch('Semifinals'))).toEqual({
      rules: finalRules,
      source: 'finals',
    });

    expect(resolveMatchRules(semisAndFinalCat, makeMatch('Final', customMatchRules))).toEqual({
      rules: customMatchRules,
      source: 'match',
    });
  });

  it('formats concise rule summaries for Deuce, 1x Deuce, Golden Point, No TB, Super Tiebreak, and Quick Game', () => {
    expect(formatRulesSummary(regularRules)).toBe('1 Set to 5 · TB@5 (7-pt) · Golden Point');
    expect(formatRulesSummary(finalRules)).toBe('Bo3 to 6 (10-pt STB) · TB@6 (7-pt) · Deuce');
    expect(
      formatRulesSummary({
        scoringMode: 'point',
        setsToWin: 1,
        gamesPerSet: 6,
        tiebreakEnabled: false,
        tiebreakAt: 0,
        noAd: false,
        deuceMode: 'once',
        superTiebreakFinalSet: false,
      })
    ).toBe('1 Set to 6 · No TB (First to 6) · 1x Deuce');
    expect(
      formatRulesSummary({ ...regularRules, scoringMode: 'game', gamesPerSet: 6, tiebreakAt: 6 })
    ).toBe('Quick Game · 1 Set to 6 · TB@6 (7-pt)');
  });
});
