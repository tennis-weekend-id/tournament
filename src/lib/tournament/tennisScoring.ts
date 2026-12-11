import type { DeuceMode, TennisRulesConfig } from '../../types/tournament';

export interface TennisScoreState {
  sets: Array<[number, number]>;
  tiebreaks: Record<number, [number, number]>;
  points: [string, string];
  deuceCount: number;
  server: 1 | 2;
  inTiebreak: boolean;
  isSuperTiebreak: boolean;
  winner: 1 | 2 | null;
  outcome: 'normal' | 'walkover' | 'retired' | null;
}

const STANDARD_POINTS = ['0', '15', '30', '40'] as const;

export function getDeuceMode(rules: TennisRulesConfig): DeuceMode {
  if (rules.deuceMode) return rules.deuceMode;
  return rules.noAd ? 'golden_point' : 'unlimited';
}

export function isTiebreakEnabled(rules: TennisRulesConfig): boolean {
  if (typeof rules.tiebreakEnabled === 'boolean') return rules.tiebreakEnabled;
  return rules.tiebreakAt > 0;
}

export function getTiebreakTargetPoints(rules: TennisRulesConfig): number {
  return rules.tiebreakPoints ?? 7;
}

export function isGoldenPointActive(
  rules: TennisRulesConfig,
  points: [string, string],
  inTiebreak: boolean,
  isSuperTiebreak: boolean,
  deuceCount = 0
): boolean {
  if (inTiebreak || isSuperTiebreak) return false;
  if (points[0] !== '40' || points[1] !== '40') return false;
  const mode = getDeuceMode(rules);
  if (mode === 'golden_point') return true;
  if (mode === 'once') return deuceCount >= 1;
  return false;
}

export function createInitialScore(
  _rules: TennisRulesConfig,
  startingServer: 1 | 2 = 1
): TennisScoreState {
  return {
    sets: [[0, 0]],
    tiebreaks: {},
    points: ['0', '0'],
    deuceCount: 0,
    server: startingServer,
    inTiebreak: false,
    isSuperTiebreak: false,
    winner: null,
    outcome: null,
  };
}

function cloneState(state: TennisScoreState): TennisScoreState {
  return {
    sets: state.sets.map(([a, b]) => [a, b] as [number, number]),
    tiebreaks: Object.fromEntries(
      Object.entries(state.tiebreaks).map(([k, v]) => [Number(k), [v[0], v[1]] as [number, number]])
    ),
    points: [state.points[0], state.points[1]],
    deuceCount: state.deuceCount ?? 0,
    server: state.server,
    inTiebreak: state.inTiebreak,
    isSuperTiebreak: state.isSuperTiebreak,
    winner: state.winner,
    outcome: state.outcome,
  };
}

function countSetsWon(
  sets: Array<[number, number]>,
  rules: TennisRulesConfig,
  hasActiveTiebreak: boolean
): [number, number] {
  let p1Sets = 0;
  let p2Sets = 0;
  for (let i = 0; i < sets.length; i++) {
    const [g1, g2] = sets[i];
    const isLast = i === sets.length - 1;
    // Skip unfinished current set unless match is over
    if (isLast && hasActiveTiebreak) continue;
    if (isSetFinished(g1, g2, rules, i)) {
      if (g1 > g2) p1Sets += 1;
      else if (g2 > g1) p2Sets += 1;
    }
  }
  return [p1Sets, p2Sets];
}

export function isSetFinished(
  g1: number,
  g2: number,
  rules: TennisRulesConfig,
  setIndex: number
): boolean {
  const isDecidingSuper =
    rules.superTiebreakFinalSet &&
    rules.setsToWin === 2 &&
    setIndex === 2;

  if (isDecidingSuper) {
    // Super tiebreak is stored directly as points in tiebreaks[2] or games [1,0]/[0,1]
    return (g1 === 1 && g2 === 0) || (g2 === 1 && g1 === 0);
  }

  const max = Math.max(g1, g2);
  const min = Math.min(g1, g2);
  const target = rules.gamesPerSet;

  if (!isTiebreakEnabled(rules)) {
    // No tiebreak: first player/team to reach gamesPerSet wins immediately (e.g. 6-5)
    return max >= target;
  }

  const tbTrigger = rules.tiebreakAt;

  // Won via tiebreak (e.g., 7-6 when tbTrigger=6, 6-5 when tbTrigger=5, 5-4 when tbTrigger=4, 4-3 when tbTrigger=3)
  if (max === tbTrigger + 1 && min === tbTrigger) return true;
  // Won by 2 clear games at or above target (e.g., 7-5 for 6 games, 6-4 for 5 games, 5-3 for 4 games)
  if (max >= target && max - min >= 2) return true;
  return false;
}

function shouldStartTiebreak(g1: number, g2: number, rules: TennisRulesConfig): boolean {
  return isTiebreakEnabled(rules) && g1 === rules.tiebreakAt && g2 === rules.tiebreakAt;
}

function toggleServer(server: 1 | 2): 1 | 2 {
  return server === 1 ? 2 : 1;
}

function advanceAfterCompletedSet(next: TennisScoreState, rules: TennisRulesConfig): TennisScoreState {
  const [p1Sets, p2Sets] = countSetsWon(next.sets, rules, false);
  if (p1Sets >= rules.setsToWin) {
    next.winner = 1;
    next.outcome = 'normal';
    next.points = ['0', '0'];
    next.inTiebreak = false;
    next.isSuperTiebreak = false;
    return next;
  }
  if (p2Sets >= rules.setsToWin) {
    next.winner = 2;
    next.outcome = 'normal';
    next.points = ['0', '0'];
    next.inTiebreak = false;
    next.isSuperTiebreak = false;
    return next;
  }

  // Start next set
  const nextSetIndex = next.sets.length;
  const isSuper =
    rules.superTiebreakFinalSet &&
    rules.setsToWin === 2 &&
    nextSetIndex === 2;

  next.sets.push([0, 0]);
  next.points = ['0', '0'];
  next.inTiebreak = isSuper;
  next.isSuperTiebreak = isSuper;
  if (isSuper) {
    next.tiebreaks[nextSetIndex] = [0, 0];
  }
  return next;
}

/**
 * Awards a single point in Point-by-Point mode and returns a new immutable TennisScoreState.
 */
export function awardPoint(
  state: TennisScoreState,
  rules: TennisRulesConfig,
  pointWinner: 1 | 2
): TennisScoreState {
  if (state.winner !== null) return state;
  const next = cloneState(state);
  const wIdx = pointWinner === 1 ? 0 : 1;
  const lIdx = pointWinner === 1 ? 1 : 0;
  const setIdx = next.sets.length - 1;

  // Tiebreak / Super-Tiebreak scoring
  if (next.inTiebreak || next.isSuperTiebreak) {
    const p1 = Number.parseInt(next.points[0], 10) || 0;
    const p2 = Number.parseInt(next.points[1], 10) || 0;
    const tb: [number, number] = [p1, p2];
    tb[wIdx] += 1;

    next.tiebreaks[setIdx] = [tb[0], tb[1]];
    next.points = [String(tb[0]), String(tb[1])];

    const targetPoints = next.isSuperTiebreak ? 10 : getTiebreakTargetPoints(rules);
    const totalPoints = tb[0] + tb[1];

    if (tb[wIdx] >= targetPoints && tb[wIdx] - tb[lIdx] >= 2) {
      if (next.isSuperTiebreak) {
        next.sets[setIdx][wIdx] = 1;
        next.sets[setIdx][lIdx] = 0;
      } else {
        next.sets[setIdx][wIdx] += 1;
      }
      next.inTiebreak = false;
      next.isSuperTiebreak = false;
      next.points = ['0', '0'];
      next.deuceCount = 0;
      next.server = toggleServer(next.server);
      return advanceAfterCompletedSet(next, rules);
    }

    // Standard tiebreak service rotation: swap after 1st point, then every 2 points
    if (totalPoints % 2 === 1) {
      next.server = toggleServer(next.server);
    }
    return next;
  }

  // Standard game point progression
  const currW = next.points[wIdx];
  const currL = next.points[lIdx];
  const deuceMode = getDeuceMode(rules);

  let gameWon = false;

  if (currW === 'AD') {
    gameWon = true;
  } else if (currW === '40') {
    if (currL === '40') {
      if (deuceMode === 'golden_point' || (deuceMode === 'once' && next.deuceCount >= 1)) {
        gameWon = true;
      } else {
        next.points[wIdx] = 'AD';
      }
    } else if (currL === 'AD') {
      next.points[lIdx] = '40';
      next.deuceCount += 1;
    } else {
      gameWon = true;
    }
  } else {
    const idx = STANDARD_POINTS.indexOf(currW as (typeof STANDARD_POINTS)[number]);
    next.points[wIdx] = STANDARD_POINTS[Math.min(idx + 1, 3)];
  }

  if (!gameWon) return next;

  // Game won
  next.points = ['0', '0'];
  next.deuceCount = 0;
  next.sets[setIdx][wIdx] += 1;
  next.server = toggleServer(next.server);

  const [g1, g2] = next.sets[setIdx];
  if (isSetFinished(g1, g2, rules, setIdx)) {
    return advanceAfterCompletedSet(next, rules);
  }
  if (shouldStartTiebreak(g1, g2, rules)) {
    next.inTiebreak = true;
    next.tiebreaks[setIdx] = [0, 0];
  }

  return next;
}

/**
 * Adjusts games directly in Quick Game-by-Game mode (+1 or -1).
 */
export function adjustGame(
  state: TennisScoreState,
  rules: TennisRulesConfig,
  player: 1 | 2,
  delta: 1 | -1
): TennisScoreState {
  const next = cloneState(state);
  if (delta === 1 && (next.winner !== null || next.inTiebreak || next.isSuperTiebreak)) {
    return state;
  }

  const idx = player === 1 ? 0 : 1;
  let setIdx = next.sets.length - 1;

  if (delta === -1) {
    // Allow undoing the last game even if match just completed
    if (next.sets[setIdx][0] === 0 && next.sets[setIdx][1] === 0 && setIdx > 0) {
      next.sets.pop();
      delete next.tiebreaks[setIdx];
      setIdx = next.sets.length - 1;
    }
    if (next.sets[setIdx][idx] <= 0) return state;
    next.sets[setIdx][idx] -= 1;
    delete next.tiebreaks[setIdx];
    next.deuceCount = 0;
    next.winner = null;
    next.outcome = null;
    next.inTiebreak = shouldStartTiebreak(next.sets[setIdx][0], next.sets[setIdx][1], rules);
    next.isSuperTiebreak =
      rules.superTiebreakFinalSet && rules.setsToWin === 2 && setIdx === 2;
    return next;
  }

  // delta === +1
  next.sets[setIdx][idx] += 1;
  next.server = toggleServer(next.server);

  const [g1, g2] = next.sets[setIdx];
  if (isSetFinished(g1, g2, rules, setIdx)) {
    return advanceAfterCompletedSet(next, rules);
  }

  next.inTiebreak = shouldStartTiebreak(g1, g2, rules);
  return next;
}

/**
 * Records a completed tiebreak score in Quick Game-by-Game mode (e.g., 7-5 at 6-6 -> becomes 7-6(5)).
 */
export function applyQuickTiebreak(
  state: TennisScoreState,
  rules: TennisRulesConfig,
  tb1: number,
  tb2: number
): TennisScoreState {
  const targetPoints = state.isSuperTiebreak ? 10 : getTiebreakTargetPoints(rules);
  if (
    tb1 === tb2 ||
    Math.max(tb1, tb2) < targetPoints ||
    Math.abs(tb1 - tb2) < 2
  ) {
    return state;
  }
  const next = cloneState(state);
  const setIdx = next.sets.length - 1;
  const winnerIdx = tb1 > tb2 ? 0 : 1;

  next.tiebreaks[setIdx] = [tb1, tb2];
  if (next.isSuperTiebreak) {
    next.sets[setIdx][winnerIdx] = 1;
    next.sets[setIdx][winnerIdx === 0 ? 1 : 0] = 0;
  } else {
    next.sets[setIdx][winnerIdx] += 1;
  }
  next.inTiebreak = false;
  next.isSuperTiebreak = false;
  next.points = ['0', '0'];
  next.deuceCount = 0;
  return advanceAfterCompletedSet(next, rules);
}

export function finishSpecialMatch(
  state: TennisScoreState,
  outcome: 'walkover' | 'retired',
  winner: 1 | 2
): TennisScoreState {
  const next = cloneState(state);
  next.winner = winner;
  next.outcome = outcome;
  next.inTiebreak = false;
  next.isSuperTiebreak = false;
  return next;
}

export function formatScoreSummary(
  sets: Array<[number, number]>,
  tiebreaks?: Record<number, [number, number]>
): string {
  if (!sets.length) return '0-0';
  return sets
    .map(([g1, g2], idx) => {
      const tb = tiebreaks?.[idx];
      // Super tiebreak stored as [1, 0] or [0, 1] with tb values
      if (tb && ((g1 === 1 && g2 === 0) || (g1 === 0 && g2 === 1))) {
        return `${tb[0]}-${tb[1]}`;
      }
      if (tb) {
        const loserTb = g1 > g2 ? tb[1] : tb[0];
        return `${g1}-${g2}(${loserTb})`;
      }
      return `${g1}-${g2}`;
    })
    .join(', ');
}
