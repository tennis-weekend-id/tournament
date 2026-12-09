import { describe, expect, it } from 'vitest';
import type { CategoryEntry } from '../../../types/tournament';
import { generatePoolSchedule, randomizePools } from '../poolGenerator';
import { calculatePoolStandings } from '../standings';
import {
  advanceBracketWinner,
  generateDirectKnockoutBracket,
  generateKnockoutFromPools,
} from '../bracketGenerator';

function makeEntries(count: number, seededCount = 0): CategoryEntry[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Player ${idx + 1}`,
    seed: idx < seededCount ? idx + 1 : undefined,
    status: 'approved',
    createdAt: 1000 + idx,
  }));
}

describe('poolGenerator, standings & bracketGenerator', () => {
  it('distributes seeds across separate pools and balances pool sizes', () => {
    const entries = makeEntries(10, 4);
    const pools = randomizePools(entries, 2);

    expect(pools).toHaveLength(2);
    expect(pools[0].entryIds).toHaveLength(5);
    expect(pools[1].entryIds).toHaveLength(5);

    // Seed 1 and Seed 2 must be in different pools
    const p1InA = pools[0].entryIds.includes('p1');
    const p2InA = pools[0].entryIds.includes('p2');
    expect(p1InA).not.toBe(p2InA);

    // Total unique players preserved
    const allIds = [...pools[0].entryIds, ...pools[1].entryIds];
    expect(new Set(allIds).size).toBe(10);
  });

  it('generates complete round-robin schedule with n*(n-1)/2 matches', () => {
    const entries = makeEntries(5);
    const entriesById = Object.fromEntries(entries.map((e) => [e.id, e]));
    const pool = { id: 'pool_a', name: 'Pool A', entryIds: entries.map((e) => e.id) };

    const schedule = generatePoolSchedule(pool, entriesById);
    expect(schedule).toHaveLength(10); // 5 * 4 / 2

    const pairKeys = new Set(
      schedule.map((m) => [m.p1Id, m.p2Id].sort().join('__'))
    );
    expect(pairKeys.size).toBe(10);
  });

  it('ranks pool standings using wins, head-to-head, and game diff', () => {
    const entries = makeEntries(3);
    const entriesById = Object.fromEntries(entries.map((e) => [e.id, e]));
    const pool = { id: 'pool_a', name: 'Pool A', entryIds: ['p1', 'p2', 'p3'] };
    const matches = generatePoolSchedule(pool, entriesById);

    // p2 beats p1 (6-4), p1 beats p3 (6-0), p2 beats p3 (6-2) -> p2 1st, p1 2nd, p3 3rd
    for (const m of matches) {
      if ((m.p1Id === 'p1' && m.p2Id === 'p2') || (m.p1Id === 'p2' && m.p2Id === 'p1')) {
        m.status = 'completed';
        m.winnerId = 'p2';
        m.sets = m.p1Id === 'p2' ? [[6, 4]] : [[4, 6]];
      } else if ((m.p1Id === 'p1' && m.p2Id === 'p3') || (m.p1Id === 'p3' && m.p2Id === 'p1')) {
        m.status = 'completed';
        m.winnerId = 'p1';
        m.sets = m.p1Id === 'p1' ? [[6, 0]] : [[0, 6]];
      } else {
        m.status = 'completed';
        m.winnerId = 'p2';
        m.sets = m.p1Id === 'p2' ? [[6, 2]] : [[2, 6]];
      }
    }

    const standings = calculatePoolStandings(pool, entriesById, matches);
    expect(standings.map((r) => r.entryId)).toEqual(['p2', 'p1', 'p3']);
    expect(standings[0].points).toBe(4);
  });

  it('creates direct knockout bracket with BYEs for top seeds and advances winners', () => {
    const entries = makeEntries(6, 2); // 6 players -> size 8 bracket, 2 BYEs for Seed 1 & Seed 2
    const bracket = generateDirectKnockoutBracket(entries, true);

    expect(bracket['ko_r1_m1'].status).toBe('completed');
    expect(bracket['ko_r1_m1'].winnerId).toBe('p1');
    expect(bracket['ko_r2_m1'].p1Id).toBe('p1'); // Seed 1 auto-advanced to SF

    // Finish ko_r1_m2 and check advancement
    const r1m2 = bracket['ko_r1_m2'];
    const m2Winner = r1m2.p1Id!;
    const updated = advanceBracketWinner(bracket, 'ko_r1_m2', m2Winner);
    expect(updated['ko_r2_m1'].p2Id).toBe(m2Winner);

    // Finish SF1 -> loser goes to 3rd place match, winner to Final
    const afterSf1 = advanceBracketWinner(updated, 'ko_r2_m1', 'p1');
    expect(afterSf1['ko_r3_m1'].p1Id).toBe('p1');
    expect(afterSf1['ko_3rd'].p1Id).toBe(m2Winner);
  });

  it('cross-pairs 2 pools into knockout semifinals (A1 vs B2, B1 vs A2)', () => {
    const pools = [
      { id: 'pool_a', name: 'Pool A', entryIds: ['a1', 'a2'] },
      { id: 'pool_b', name: 'Pool B', entryIds: ['b1', 'b2'] },
    ];
    const standings = {
      pool_a: [
        { entryId: 'a1', name: 'A1', played: 1, wins: 1, losses: 0, setsWon: 1, setsLost: 0, gamesWon: 6, gamesLost: 2, points: 2 },
        { entryId: 'a2', name: 'A2', played: 1, wins: 0, losses: 1, setsWon: 0, setsLost: 1, gamesWon: 2, gamesLost: 6, points: 0 },
      ],
      pool_b: [
        { entryId: 'b1', name: 'B1', played: 1, wins: 1, losses: 0, setsWon: 1, setsLost: 0, gamesWon: 6, gamesLost: 3, points: 2 },
        { entryId: 'b2', name: 'B2', played: 1, wins: 0, losses: 1, setsWon: 0, setsLost: 1, gamesWon: 3, gamesLost: 6, points: 0 },
      ],
    };

    const ko = generateKnockoutFromPools(pools, standings, 2, true);
    expect(ko['ko_r1_m1'].p1Id).toBe('a1');
    expect(ko['ko_r1_m1'].p2Id).toBe('b2');
    expect(ko['ko_r1_m2'].p1Id).toBe('b1');
    expect(ko['ko_r1_m2'].p2Id).toBe('a2');
    expect(ko['ko_3rd']).toBeDefined();
  });

  it('omits undefined fields on generated direct knockout matches for Firestore compatibility', () => {
    const entries = makeEntries(4, 2);
    const bracket = generateDirectKnockoutBracket(entries, false);

    for (const match of Object.values(bracket)) {
      for (const [key, value] of Object.entries(match)) {
        expect(value, `${match.id}.${key} should not be undefined`).not.toBeUndefined();
      }
    }
  });
});
