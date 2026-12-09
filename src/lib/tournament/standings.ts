import type {
  CategoryEntry,
  CompactMatch,
  PoolGroup,
  PoolStandingRow,
} from '../../types/tournament';
import { formatEntryDisplayName } from './poolGenerator';

/**
 * Calculates ranked pool standings from completed/walkover/retired pool matches.
 * Tie-breaker order: Points -> Match Wins -> Head-to-Head (2-way) -> Set Diff -> Game Diff -> Games Won -> Seed.
 */
export function calculatePoolStandings(
  pool: PoolGroup,
  entriesById: Record<string, CategoryEntry>,
  matches: CompactMatch[]
): PoolStandingRow[] {
  const rowsMap = new Map<string, PoolStandingRow>();

  for (const entryId of pool.entryIds) {
    const entry = entriesById[entryId];
    if (!entry) continue;
    rowsMap.set(entryId, {
      entryId,
      name: formatEntryDisplayName(entry),
      seed: entry.seed,
      played: 0,
      wins: 0,
      losses: 0,
      setsWon: 0,
      setsLost: 0,
      gamesWon: 0,
      gamesLost: 0,
      points: 0,
    });
  }

  const finishedMatches = matches.filter(
    (m) =>
      m.stage === 'pool' &&
      m.poolId === pool.id &&
      (m.status === 'completed' || m.status === 'walkover' || m.status === 'retired') &&
      m.winnerId
  );

  for (const m of finishedMatches) {
    if (!m.p1Id || !m.p2Id) continue;
    const r1 = rowsMap.get(m.p1Id);
    const r2 = rowsMap.get(m.p2Id);
    if (!r1 || !r2) continue;

    r1.played += 1;
    r2.played += 1;

    if (m.winnerId === m.p1Id) {
      r1.wins += 1;
      r1.points += 2;
      r2.losses += 1;
    } else if (m.winnerId === m.p2Id) {
      r2.wins += 1;
      r2.points += 2;
      r1.losses += 1;
    }

    for (const [g1, g2] of m.sets) {
      r1.gamesWon += g1;
      r1.gamesLost += g2;
      r2.gamesWon += g2;
      r2.gamesLost += g1;
      if (g1 > g2) {
        r1.setsWon += 1;
        r2.setsLost += 1;
      } else if (g2 > g1) {
        r2.setsWon += 1;
        r1.setsLost += 1;
      }
    }
  }

  const headToHeadWinner = (aId: string, bId: string): string | null => {
    const h2h = finishedMatches.find(
      (m) =>
        (m.p1Id === aId && m.p2Id === bId) ||
        (m.p1Id === bId && m.p2Id === aId)
    );
    return h2h?.winnerId ?? null;
  };

  const rows = Array.from(rowsMap.values());
  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;

    // Head-to-head when tied on points/wins
    const samePointCount = rows.filter((r) => r.points === a.points && r.wins === a.wins).length;
    if (samePointCount === 2) {
      const winner = headToHeadWinner(a.entryId, b.entryId);
      if (winner === a.entryId) return -1;
      if (winner === b.entryId) return 1;
    }

    const aSetDiff = a.setsWon - a.setsLost;
    const bSetDiff = b.setsWon - b.setsLost;
    if (bSetDiff !== aSetDiff) return bSetDiff - aSetDiff;

    const aGameDiff = a.gamesWon - a.gamesLost;
    const bGameDiff = b.gamesWon - b.gamesLost;
    if (bGameDiff !== aGameDiff) return bGameDiff - aGameDiff;

    if (b.gamesWon !== a.gamesWon) return b.gamesWon - a.gamesWon;

    return (a.seed ?? 999) - (b.seed ?? 999);
  });

  return rows;
}
