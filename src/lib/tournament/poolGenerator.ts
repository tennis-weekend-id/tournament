import type { CategoryEntry, CompactMatch, PoolGroup } from '../../types/tournament';

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function formatEntryDisplayName(entry: Pick<CategoryEntry, 'name' | 'partnerName'>): string {
  return entry.partnerName ? `${entry.name} / ${entry.partnerName}` : entry.name;
}

/**
 * Distributes active entries into balanced pools using seed-aware snake placement
 * followed by cryptographic random shuffling for unseeded players.
 */
export function randomizePools(entries: CategoryEntry[], poolCount: number): PoolGroup[] {
  const active = entries.filter((e) => e.status === 'approved');
  const requestedPools = Number.isFinite(poolCount) ? Math.floor(poolCount) : 1;
  const safePoolCount = Math.max(1, Math.min(requestedPools, Math.max(1, active.length)));

  const pools: PoolGroup[] = Array.from({ length: safePoolCount }, (_, idx) => ({
    id: `pool_${String.fromCharCode(65 + idx).toLowerCase()}`,
    name: `Pool ${String.fromCharCode(65 + idx)}`,
    entryIds: [],
  }));

  const seeded = active
    .filter((e) => typeof e.seed === 'number' && e.seed > 0)
    .sort((a, b) => (a.seed ?? 999) - (b.seed ?? 999));

  const unseeded = shuffleArray(
    active.filter((e) => typeof e.seed !== 'number' || e.seed <= 0)
  );

  // Snake distribution for seeded entries so #1 and #2 stay in opposite pools
  seeded.forEach((entry, index) => {
    const cycle = Math.floor(index / safePoolCount);
    const pos = index % safePoolCount;
    const poolIndex = cycle % 2 === 0 ? pos : safePoolCount - 1 - pos;
    pools[poolIndex].entryIds.push(entry.id);
  });

  // Fill shortest pool first for unseeded entries to guarantee max size difference <= 1
  for (const entry of unseeded) {
    let minPool = pools[0];
    for (const p of pools) {
      if (p.entryIds.length < minPool.entryIds.length) {
        minPool = p;
      }
    }
    minPool.entryIds.push(entry.id);
  }

  return pools;
}

/**
 * Generates a balanced Round-Robin match schedule for a single pool using the circle method.
 */
export function generatePoolSchedule(
  pool: PoolGroup,
  entriesById: Record<string, CategoryEntry>,
  now = Date.now()
): CompactMatch[] {
  const ids: Array<string | null> = [...pool.entryIds];
  if (ids.length < 2) return [];

  if (ids.length % 2 === 1) {
    ids.push(null); // BYE sentinel
  }

  const n = ids.length;
  const rounds = n - 1;
  const half = n / 2;
  const rotating = ids.slice(1);
  const matches: CompactMatch[] = [];
  let slotCounter = 1;

  for (let r = 0; r < rounds; r++) {
    const roundList = [ids[0], ...rotating];
    for (let i = 0; i < half; i++) {
      const p1Id = roundList[i];
      const p2Id = roundList[n - 1 - i];
      if (!p1Id || !p2Id) continue;

      const e1 = entriesById[p1Id];
      const e2 = entriesById[p2Id];
      matches.push({
        id: `${pool.id}_r${r + 1}_m${slotCounter}`,
        stage: 'pool',
        poolId: pool.id,
        round: r + 1,
        roundLabel: `${pool.name} · R${r + 1}`,
        slot: slotCounter,
        p1Id,
        p2Id,
        p1Name: e1 ? formatEntryDisplayName(e1) : 'TBD',
        p2Name: e2 ? formatEntryDisplayName(e2) : 'TBD',
        status: 'scheduled',
        sets: [],
        updatedAt: now,
      });
      slotCounter += 1;
    }
    // Rotate clockwise: move last element to front
    const last = rotating.pop();
    if (last !== undefined) rotating.unshift(last);
  }

  return matches;
}
