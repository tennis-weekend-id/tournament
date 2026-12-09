import { describe, expect, it } from 'vitest';
import {
  adjustGame,
  applyQuickTiebreak,
  awardPoint,
  createInitialScore,
  finishSpecialMatch,
  formatScoreSummary,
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
});
