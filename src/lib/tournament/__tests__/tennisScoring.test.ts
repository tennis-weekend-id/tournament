import { describe, expect, it } from 'vitest';
import {
  adjustGame,
  applyQuickTiebreak,
  awardPoint,
  createInitialScore,
  finishSpecialMatch,
  formatScoreSummary,
  isGoldenPointActive,
} from '../tennisScoring';
import type { TennisRulesConfig } from '../../../types/tournament';

const stdSetRules: TennisRulesConfig = {
  scoringMode: 'point',
  setsToWin: 1,
  gamesPerSet: 6,
  tiebreakAt: 6,
  noAd: false,
  superTiebreakFinalSet: false,
};

const bo3SuperRules: TennisRulesConfig = {
  scoringMode: 'point',
  setsToWin: 2,
  gamesPerSet: 6,
  tiebreakAt: 6,
  noAd: true,
  superTiebreakFinalSet: true,
};

function winGame(
  state: ReturnType<typeof createInitialScore>,
  rules: TennisRulesConfig,
  player: 1 | 2
) {
  let s = state;
  for (let i = 0; i < 4; i++) {
    s = awardPoint(s, rules, player);
  }
  return s;
}

describe('tennisScoring', () => {
  it('progresses points 0 -> 15 -> 30 -> 40 -> AD -> Game and alternates server', () => {
    let s = createInitialScore(stdSetRules, 1);
    s = awardPoint(s, stdSetRules, 1);
    expect(s.points).toEqual(['15', '0']);
    s = awardPoint(s, stdSetRules, 1);
    s = awardPoint(s, stdSetRules, 1);
    expect(s.points).toEqual(['40', '0']);

    // Reach deuce 40-40
    s = awardPoint(s, stdSetRules, 2);
    s = awardPoint(s, stdSetRules, 2);
    s = awardPoint(s, stdSetRules, 2);
    expect(s.points).toEqual(['40', '40']);

    // Advantage P1 -> back to Deuce -> Advantage P2 -> P2 wins game
    s = awardPoint(s, stdSetRules, 1);
    expect(s.points).toEqual(['AD', '40']);
    s = awardPoint(s, stdSetRules, 2);
    expect(s.points).toEqual(['40', '40']);
    s = awardPoint(s, stdSetRules, 2);
    expect(s.points).toEqual(['40', 'AD']);
    s = awardPoint(s, stdSetRules, 2);
    expect(s.sets).toEqual([[0, 1]]);
    expect(s.points).toEqual(['0', '0']);
    expect(s.server).toBe(2);
  });

  it('resolves No-Ad sudden death at 40-40', () => {
    let s = createInitialScore(bo3SuperRules, 1);
    for (let i = 0; i < 3; i++) s = awardPoint(s, bo3SuperRules, 1);
    for (let i = 0; i < 3; i++) s = awardPoint(s, bo3SuperRules, 2);
    expect(s.points).toEqual(['40', '40']);
    s = awardPoint(s, bo3SuperRules, 1);
    expect(s.sets).toEqual([[1, 0]]);
  });

  it('plays a 7-point tiebreak at 6-6 and alternates server correctly', () => {
    let s = createInitialScore(stdSetRules, 1);
    for (let g = 0; g < 6; g++) {
      s = winGame(s, stdSetRules, 1);
      s = winGame(s, stdSetRules, 2);
    }
    expect(s.sets).toEqual([[6, 6]]);
    expect(s.inTiebreak).toBe(true);
    const tbStartServer = s.server;

    // 1st point swaps server
    s = awardPoint(s, stdSetRules, 1);
    expect(s.server).not.toBe(tbStartServer);
    // 2nd point keeps server
    s = awardPoint(s, stdSetRules, 1);
    expect(s.server).not.toBe(tbStartServer);
    // 3rd point swaps back
    s = awardPoint(s, stdSetRules, 1);
    expect(s.server).toBe(tbStartServer);

    for (let i = 0; i < 4; i++) {
      s = awardPoint(s, stdSetRules, 1);
    }
    expect(s.sets).toEqual([[7, 6]]);
    expect(s.tiebreaks[0]).toEqual([7, 0]);
    expect(s.winner).toBe(1);
    expect(formatScoreSummary(s.sets, s.tiebreaks)).toBe('7-6(0)');
  });

  it('handles Best of 3 with 10-point super tiebreak in 3rd set', () => {
    let s = createInitialScore(bo3SuperRules, 1);
    // P1 wins Set 1 (6-0)
    for (let g = 0; g < 6; g++) s = winGame(s, bo3SuperRules, 1);
    expect(s.sets).toEqual([[6, 0], [0, 0]]);

    // P2 wins Set 2 (0-6)
    for (let g = 0; g < 6; g++) s = winGame(s, bo3SuperRules, 2);
    expect(s.sets).toEqual([[6, 0], [0, 6], [0, 0]]);
    expect(s.isSuperTiebreak).toBe(true);

    // P2 wins super tiebreak 10-8
    for (let i = 0; i < 8; i++) s = awardPoint(s, bo3SuperRules, 1);
    for (let i = 0; i < 10; i++) s = awardPoint(s, bo3SuperRules, 2);
    expect(s.winner).toBe(2);
    expect(formatScoreSummary(s.sets, s.tiebreaks)).toBe('6-0, 0-6, 8-10');
  });

  it('supports quick Game-by-Game scoring, tiebreak entry, undo, and walkover', () => {
    let s = createInitialScore({ ...stdSetRules, scoringMode: 'game' }, 1);
    for (let i = 0; i < 6; i++) {
      s = adjustGame(s, stdSetRules, 1, 1);
      s = adjustGame(s, stdSetRules, 2, 1);
    }
    expect(s.inTiebreak).toBe(true);

    s = applyQuickTiebreak(s, stdSetRules, 7, 5);
    expect(s.winner).toBe(1);
    expect(formatScoreSummary(s.sets, s.tiebreaks)).toBe('7-6(5)');

    // Undo last game reverts winner
    s = adjustGame(s, stdSetRules, 1, -1);
    expect(s.winner).toBeNull();
    expect(s.sets[0]).toEqual([6, 6]);

    // Walkover finishes cleanly
    s = finishSpecialMatch(s, 'walkover', 2);
    expect(s.winner).toBe(2);
    expect(s.outcome).toBe('walkover');
  });

  it('supports 1x Deuce then Golden Point', () => {
    const onceRules: TennisRulesConfig = {
      ...stdSetRules,
      deuceMode: 'once',
      noAd: false,
    };
    let s = createInitialScore(onceRules, 1);
    for (let i = 0; i < 3; i++) s = awardPoint(s, onceRules, 1);
    for (let i = 0; i < 3; i++) s = awardPoint(s, onceRules, 2);
    expect(s.points).toEqual(['40', '40']);
    expect(s.deuceCount).toBe(0);
    expect(isGoldenPointActive(onceRules, s.points, false, false, s.deuceCount)).toBe(false);

    // 1st deuce plays Advantage
    s = awardPoint(s, onceRules, 1);
    expect(s.points).toEqual(['AD', '40']);
    // Back to 40-40 -> now Golden Point!
    s = awardPoint(s, onceRules, 2);
    expect(s.points).toEqual(['40', '40']);
    expect(s.deuceCount).toBe(1);
    expect(isGoldenPointActive(onceRules, s.points, false, false, s.deuceCount)).toBe(true);

    // Next point wins game immediately
    s = awardPoint(s, onceRules, 2);
    expect(s.sets).toEqual([[0, 1]]);
    expect(s.deuceCount).toBe(0);
  });

  it('supports No Tiebreak (first to N wins, e.g. 6-5 or 5-4 or 4-3)', () => {
    const noTb6: TennisRulesConfig = {
      ...stdSetRules,
      gamesPerSet: 6,
      tiebreakEnabled: false,
      tiebreakAt: 0,
    };
    let s = createInitialScore({ ...noTb6, scoringMode: 'game' }, 1);
    for (let i = 0; i < 5; i++) {
      s = adjustGame(s, noTb6, 1, 1);
      s = adjustGame(s, noTb6, 2, 1);
    }
    expect(s.sets).toEqual([[5, 5]]);
    expect(s.inTiebreak).toBe(false);
    expect(s.winner).toBeNull();

    // Player 2 reaches 6 first -> wins 5-6 immediately
    s = adjustGame(s, noTb6, 2, 1);
    expect(s.sets).toEqual([[5, 6]]);
    expect(s.winner).toBe(2);
    expect(s.inTiebreak).toBe(false);
  });

  it('requires win-by-2 or tiebreak when tiebreak is enabled for 5-game set (e.g. 6-4 or 6-5 TB)', () => {
    const set5Tb: TennisRulesConfig = {
      scoringMode: 'game',
      setsToWin: 1,
      gamesPerSet: 5,
      tiebreakEnabled: true,
      tiebreakAt: 5,
      tiebreakPoints: 5,
      noAd: false,
      deuceMode: 'once',
      superTiebreakFinalSet: false,
    };

    // 4-4 -> 5-4 does not finish; 6-4 finishes
    let s = createInitialScore(set5Tb, 1);
    for (let i = 0; i < 4; i++) {
      s = adjustGame(s, set5Tb, 1, 1);
      s = adjustGame(s, set5Tb, 2, 1);
    }
    s = adjustGame(s, set5Tb, 1, 1);
    expect(s.sets).toEqual([[5, 4]]);
    expect(s.winner).toBeNull();
    s = adjustGame(s, set5Tb, 1, 1);
    expect(s.sets).toEqual([[6, 4]]);
    expect(s.winner).toBe(1);

    // 5-5 triggers 5-pt tiebreak (win by 2)
    let tbMatch = createInitialScore({ ...set5Tb, scoringMode: 'point' }, 1);
    for (let i = 0; i < 5; i++) {
      tbMatch = winGame(tbMatch, set5Tb, 1);
      tbMatch = winGame(tbMatch, set5Tb, 2);
    }
    expect(tbMatch.inTiebreak).toBe(true);
    for (let i = 0; i < 4; i++) tbMatch = awardPoint(tbMatch, set5Tb, 1);
    for (let i = 0; i < 4; i++) tbMatch = awardPoint(tbMatch, set5Tb, 2);
    // 4-4 in 5-pt TB -> 5-4 does NOT win yet (must lead by 2)
    tbMatch = awardPoint(tbMatch, set5Tb, 1);
    expect(tbMatch.winner).toBeNull();
    tbMatch = awardPoint(tbMatch, set5Tb, 1);
    expect(tbMatch.winner).toBe(1);
    expect(tbMatch.sets).toEqual([[6, 5]]);
    expect(tbMatch.tiebreaks[0]).toEqual([6, 4]);
  });

  it('supports 10-pt set tiebreak and blocks +Game bypass while inTiebreak', () => {
    const tb10Rules: TennisRulesConfig = {
      ...stdSetRules,
      scoringMode: 'game',
      tiebreakEnabled: true,
      tiebreakAt: 6,
      tiebreakPoints: 10,
    };
    let s = createInitialScore(tb10Rules, 1);
    for (let i = 0; i < 6; i++) {
      s = adjustGame(s, tb10Rules, 1, 1);
      s = adjustGame(s, tb10Rules, 2, 1);
    }
    expect(s.inTiebreak).toBe(true);
    // +1 Game should not bypass tiebreak
    expect(adjustGame(s, tb10Rules, 1, 1)).toBe(s);
    // 7-5 is rejected for 10-pt tiebreak
    expect(applyQuickTiebreak(s, tb10Rules, 7, 5)).toBe(s);
    // 10-8 is accepted
    s = applyQuickTiebreak(s, tb10Rules, 10, 8);
    expect(s.winner).toBe(1);
    expect(formatScoreSummary(s.sets, s.tiebreaks)).toBe('7-6(8)');
  });
});
