import type {
  CategoryEntry,
  CompactMatch,
  PoolGroup,
  PoolStandingRow,
} from '../../types/tournament';
import { formatEntryDisplayName, shuffleArray } from './poolGenerator';

/**
 * Generates standard tournament seed positions for a power-of-2 bracket (e.g. 4, 8, 16, 32).
 * Index 0 is top slot; returns 1-based seed numbers at each slot index.
 * Example for size 8: [1, 8, 4, 5, 3, 6, 2, 7] -> matches: (1v8), (4v5), (3v6), (2v7).
 */
export function buildSeedSlotOrder(bracketSize: number): number[] {
  let order = [1, 2];
  while (order.length < bracketSize) {
    const nextSize = order.length * 2 + 1;
    const expanded: number[] = [];
    for (let i = 0; i < order.length; i++) {
      const seed = order[i];
      if (i % 2 === 0) {
        expanded.push(seed, nextSize - seed);
      } else {
        expanded.push(nextSize - seed, seed);
      }
    }
    order = expanded;
  }
  return order;
}

export function getKnockoutRoundLabel(round: number, totalRounds: number): string {
  const fromEnd = totalRounds - round;
  if (fromEnd === 0) return 'Final';
  if (fromEnd === 1) return 'Semifinals';
  if (fromEnd === 2) return 'Quarterfinals';
  return `Round of ${2 ** (fromEnd + 1)}`;
}

interface BracketSlotPlayer {
  id: string | null;
  name: string;
}

function buildEliminationTree(
  orderedSlots: BracketSlotPlayer[],
  thirdPlaceMatch: boolean,
  now: number
): Record<string, CompactMatch> {
  const bracketSize = orderedSlots.length;
  const totalRounds = Math.log2(bracketSize);
  const matches: Record<string, CompactMatch> = {};

  // Build skeleton rounds bottom-up or top-down with deterministic IDs
  for (let r = 1; r <= totalRounds; r++) {
    const matchCount = bracketSize / 2 ** r;
    const roundLabel = getKnockoutRoundLabel(r, totalRounds);

    for (let s = 1; s <= matchCount; s++) {
      const id = `ko_r${r}_m${s}`;
      const nextRound = r + 1;
      const nextSlot = Math.ceil(s / 2);
      const nextMatchId = r < totalRounds ? `ko_r${nextRound}_m${nextSlot}` : undefined;
      const nextMatchSlot: 1 | 2 | undefined = r < totalRounds ? (s % 2 === 1 ? 1 : 2) : undefined;

      const isSemifinal = thirdPlaceMatch && totalRounds >= 2 && r === totalRounds - 1;

      matches[id] = {
        id,
        stage: 'knockout',
        round: r,
        roundLabel,
        slot: s,
        p1Id: null,
        p2Id: null,
        p1Name: 'TBD',
        p2Name: 'TBD',
        status: 'scheduled',
        sets: [],
        ...(nextMatchId ? { nextMatchId, nextMatchSlot } : {}),
        ...(isSemifinal
          ? {
              loserNextMatchId: 'ko_3rd',
              loserNextMatchSlot: (s === 1 ? 1 : 2) as 1 | 2,
            }
          : {}),
        updatedAt: now,
      };
    }
  }

  if (thirdPlaceMatch && totalRounds >= 2) {
    matches['ko_3rd'] = {
      id: 'ko_3rd',
      stage: 'third_place',
      round: totalRounds,
      roundLabel: '3rd Place',
      slot: 2,
      p1Id: null,
      p2Id: null,
      p1Name: 'TBD',
      p2Name: 'TBD',
      status: 'scheduled',
      sets: [],
      updatedAt: now,
    };
  }

  // Populate Round 1 and auto-advance BYEs
  const r1Count = bracketSize / 2;
  for (let s = 1; s <= r1Count; s++) {
    const m = matches[`ko_r1_m${s}`];
    const p1 = orderedSlots[(s - 1) * 2];
    const p2 = orderedSlots[(s - 1) * 2 + 1];

    m.p1Id = p1.id;
    m.p1Name = p1.id ? p1.name : 'BYE';
    m.p2Id = p2.id;
    m.p2Name = p2.id ? p2.name : 'BYE';

    if (p1.id && !p2.id) {
      m.status = 'completed';
      m.winnerId = p1.id;
      m.completedAt = now;
      if (m.nextMatchId && m.nextMatchSlot) {
        const nextM = matches[m.nextMatchId];
        if (m.nextMatchSlot === 1) {
          nextM.p1Id = p1.id;
          nextM.p1Name = p1.name;
        } else {
          nextM.p2Id = p1.id;
          nextM.p2Name = p1.name;
        }
      }
    } else if (!p1.id && p2.id) {
      m.status = 'completed';
      m.winnerId = p2.id;
      m.completedAt = now;
      if (m.nextMatchId && m.nextMatchSlot) {
        const nextM = matches[m.nextMatchId];
        if (m.nextMatchSlot === 1) {
          nextM.p1Id = p2.id;
          nextM.p1Name = p2.name;
        } else {
          nextM.p2Id = p2.id;
          nextM.p2Name = p2.name;
        }
      }
    } else if (!p1.id && !p2.id) {
      m.status = 'completed';
      m.winnerId = null;
      m.completedAt = now;
    }
  }

  return matches;
}

/**
 * Creates a Direct Knockout single-elimination bracket with standard seed placement and automatic BYEs.
 */
export function generateDirectKnockoutBracket(
  entries: CategoryEntry[],
  thirdPlaceMatch: boolean,
  now = Date.now()
): Record<string, CompactMatch> {
  const active = entries.filter((e) => e.status === 'approved');
  if (active.length < 2) return {};

  let bracketSize = 2;
  while (bracketSize < active.length) bracketSize *= 2;

  const seeded = active
    .filter((e) => typeof e.seed === 'number' && e.seed > 0)
    .sort((a, b) => (a.seed ?? 999) - (b.seed ?? 999));

  const unseeded = shuffleArray(
    active.filter((e) => typeof e.seed !== 'number' || e.seed <= 0)
  );

  // Ranked list length = active.length; positions > active.length become BYEs (highest seeds face BYEs!)
  const ranked: Array<CategoryEntry | null> = [...seeded, ...unseeded];
  while (ranked.length < bracketSize) {
    ranked.push(null);
  }

  const slotOrder = buildSeedSlotOrder(bracketSize);
  const orderedSlots: BracketSlotPlayer[] = slotOrder.map((seedRank) => {
    const entry = ranked[seedRank - 1];
    return entry
      ? { id: entry.id, name: formatEntryDisplayName(entry) }
      : { id: null, name: 'BYE' };
  });

  return buildEliminationTree(orderedSlots, thirdPlaceMatch, now);
}

/**
 * Generates a Knockout bracket from Pool Standings, cross-seeding qualifiers
 * (e.g., A1 vs B2, B1 vs A2 for 2 pools) to avoid immediate same-pool rematches.
 */
export function generateKnockoutFromPools(
  pools: PoolGroup[],
  standingsByPool: Record<string, PoolStandingRow[]>,
  advancePerPool: number,
  thirdPlaceMatch: boolean,
  now = Date.now()
): Record<string, CompactMatch> {
  const qualifiers: BracketSlotPlayer[] = [];

  if (pools.length === 2 && advancePerPool === 2) {
    const poolA = standingsByPool[pools[0].id] ?? [];
    const poolB = standingsByPool[pools[1].id] ?? [];
    const a1 = poolA[0];
    const a2 = poolA[1];
    const b1 = poolB[0];
    const b2 = poolB[1];
    // Semi 1: A1 vs B2; Semi 2: B1 vs A2
    const ordered: BracketSlotPlayer[] = [
      a1 ? { id: a1.entryId, name: a1.name } : { id: null, name: 'BYE' },
      b2 ? { id: b2.entryId, name: b2.name } : { id: null, name: 'BYE' },
      b1 ? { id: b1.entryId, name: b1.name } : { id: null, name: 'BYE' },
      a2 ? { id: a2.entryId, name: a2.name } : { id: null, name: 'BYE' },
    ];
    return buildEliminationTree(ordered, thirdPlaceMatch, now);
  }

  // General N pools: rank by finish tier (all #1s, then all #2s reversed, etc.)
  for (let rank = 0; rank < advancePerPool; rank++) {
    const poolOrder = rank % 2 === 0 ? pools : [...pools].reverse();
    for (const pool of poolOrder) {
      const row = (standingsByPool[pool.id] ?? [])[rank];
      if (row) {
        qualifiers.push({ id: row.entryId, name: row.name });
      }
    }
  }

  if (qualifiers.length < 2) return {};

  let bracketSize = 2;
  while (bracketSize < qualifiers.length) bracketSize *= 2;

  const padded: Array<BracketSlotPlayer | null> = [...qualifiers];
  while (padded.length < bracketSize) padded.push(null);

  const slotOrder = buildSeedSlotOrder(bracketSize);
  const orderedSlots: BracketSlotPlayer[] = slotOrder.map((seedRank) => {
    const q = padded[seedRank - 1];
    return q ?? { id: null, name: 'BYE' };
  });

  return buildEliminationTree(orderedSlots, thirdPlaceMatch, now);
}

/**
 * Pure helper that returns updated match patches when a knockout match finishes,
 * advancing the winner into nextMatchId (and loser into 3rd-place match if configured).
 */
export function advanceBracketWinner(
  matches: Record<string, CompactMatch>,
  completedMatchId: string,
  winnerId: string,
  now = Date.now()
): Record<string, CompactMatch> {
  const completed = matches[completedMatchId];
  if (!completed) return matches;

  const updated: Record<string, CompactMatch> = { ...matches };
  const winnerName =
    winnerId === completed.p1Id ? completed.p1Name : completed.p2Name;
  const loserId =
    winnerId === completed.p1Id ? completed.p2Id : completed.p1Id;
  const loserName =
    winnerId === completed.p1Id ? completed.p2Name : completed.p1Name;

  if (completed.nextMatchId && completed.nextMatchSlot) {
    const nextMatch = updated[completed.nextMatchId];
    if (nextMatch) {
      updated[completed.nextMatchId] = {
        ...nextMatch,
        ...(completed.nextMatchSlot === 1
          ? { p1Id: winnerId, p1Name: winnerName }
          : { p2Id: winnerId, p2Name: winnerName }),
        updatedAt: now,
      };
    }
  }

  if (completed.loserNextMatchId && completed.loserNextMatchSlot && loserId) {
    const thirdMatch = updated[completed.loserNextMatchId];
    if (thirdMatch) {
      updated[completed.loserNextMatchId] = {
        ...thirdMatch,
        ...(completed.loserNextMatchSlot === 1
          ? { p1Id: loserId, p1Name: loserName }
          : { p2Id: loserId, p2Name: loserName }),
        updatedAt: now,
      };
    }
  }

  return updated;
}
