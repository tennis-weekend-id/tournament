import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveMatchDoc, Tournament } from '../../types/tournament';

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn((_db, ...path: string[]) => ({ type: 'collection', path })),
  collectionGroup: vi.fn((_db, id: string) => ({ type: 'collectionGroup', id })),
  query: vi.fn((target, ...constraints: unknown[]) => ({ target, constraints })),
  where: vi.fn((field: string, op: string, value: unknown) => ({ type: 'where', field, op, value })),
  orderBy: vi.fn((field: string, dir: string) => ({ type: 'orderBy', field, dir })),
  limit: vi.fn((count: number) => ({ type: 'limit', count })),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(),
}));

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<typeof import('firebase/firestore')>('firebase/firestore');
  return {
    ...actual,
    collection: firestoreMocks.collection,
    collectionGroup: firestoreMocks.collectionGroup,
    query: firestoreMocks.query,
    where: firestoreMocks.where,
    orderBy: firestoreMocks.orderBy,
    limit: firestoreMocks.limit,
    getDocs: firestoreMocks.getDocs,
    onSnapshot: firestoreMocks.onSnapshot,
  };
});

vi.mock('../../lib/firebase', () => ({
  requireDb: () => ({ mockedDb: true }),
}));

import { listPublicTournaments, subscribeLiveMatches } from '../tournamentService';

describe('tournamentService index-free public queries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('subscribes to global liveMatches without composite where/orderBy constraints and sorts/filters client-side', () => {
    const unsub = vi.fn();
    let capturedOnNext: ((snap: { docs: Array<{ data: () => LiveMatchDoc }> }) => void) | undefined;
    firestoreMocks.onSnapshot.mockImplementation((_q, onNext) => {
      capturedOnNext = onNext;
      return unsub;
    });

    const received: LiveMatchDoc[][] = [];
    const returnedUnsub = subscribeLiveMatches(undefined, (matches) => {
      received.push(matches);
    });

    expect(returnedUnsub).toBe(unsub);
    expect(firestoreMocks.collectionGroup).toHaveBeenCalledWith({ mockedDb: true }, 'liveMatches');
    expect(firestoreMocks.where).not.toHaveBeenCalled();
    expect(firestoreMocks.orderBy).not.toHaveBeenCalled();
    expect(firestoreMocks.limit).toHaveBeenCalledWith(100);

    const makeMatch = (id: string, status: LiveMatchDoc['status'], updatedAt: number): LiveMatchDoc => ({
      id,
      tournamentId: 't1',
      tournamentTitle: 'Open',
      categoryId: 'c1',
      categoryName: 'MS',
      sport: 'tennis',
      roundLabel: 'QF',
      court: 'Court 1',
      status,
      scoringMode: 'point',
      rules: {
        scoringMode: 'point',
        setsToWin: 1,
        gamesPerSet: 6,
        tiebreakAt: 6,
        noAd: false,
        superTiebreakFinalSet: false,
      },
      p1Id: 'p1',
      p2Id: 'p2',
      p1Name: 'A',
      p2Name: 'B',
      server: 1,
      sets: [[0, 0]],
      points: ['0', '0'],
      inTiebreak: false,
      isSuperTiebreak: false,
      updatedAt,
    });

    capturedOnNext?.({
      docs: [
        { data: () => makeMatch('m1', 'called', 100) },
        { data: () => makeMatch('m2', 'completed' as LiveMatchDoc['status'], 300) },
        { data: () => makeMatch('m3', 'live', 250) },
      ],
    });

    expect(received).toHaveLength(1);
    expect(received[0].map((m) => m.id)).toEqual(['m3', 'm1']);
  });

  it('lists public tournaments without composite orderBy and sorts by startDate descending', async () => {
    const makeTournament = (id: string, startDate: string): Tournament => ({
      id,
      title: id,
      sport: 'tennis',
      venue: 'Club',
      startDate,
      endDate: startDate,
      status: 'ongoing',
      visibility: 'public',
      courts: ['Court 1'],
      ownerId: 'u1',
      organizerIds: ['u1'],
      categorySummaries: [],
      liveMatchCount: 0,
      createdAt: 1,
      updatedAt: 1,
    });

    firestoreMocks.getDocs.mockResolvedValue({
      docs: [
        { data: () => makeTournament('older', '2026-01-10') },
        { data: () => makeTournament('newer', '2026-03-15') },
      ],
    });

    const items = await listPublicTournaments();

    expect(firestoreMocks.where).toHaveBeenCalledWith('visibility', '==', 'public');
    expect(firestoreMocks.orderBy).not.toHaveBeenCalled();
    expect(items.map((t) => t.id)).toEqual(['newer', 'older']);
  });
});
