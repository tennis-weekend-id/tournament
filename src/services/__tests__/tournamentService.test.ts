import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CategoryDoc, LiveMatchDoc, Tournament } from '../../types/tournament';

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn((_db, ...path: string[]) => ({ type: 'collection', path })),
  collectionGroup: vi.fn((_db, id: string) => ({ type: 'collectionGroup', id })),
  doc: vi.fn((_db, ...path: string[]) => ({ type: 'doc', path })),
  query: vi.fn((target, ...constraints: unknown[]) => ({ target, constraints })),
  where: vi.fn((field: string, op: string, value: unknown) => ({ type: 'where', field, op, value })),
  orderBy: vi.fn((field: string, dir: string) => ({ type: 'orderBy', field, dir })),
  limit: vi.fn((count: number) => ({ type: 'limit', count })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  updateDoc: vi.fn(),
  deleteField: vi.fn(() => ({ type: 'deleteField' })),
  writeBatch: vi.fn(),
  onSnapshot: vi.fn(),
}));

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<typeof import('firebase/firestore')>('firebase/firestore');
  return {
    ...actual,
    collection: firestoreMocks.collection,
    collectionGroup: firestoreMocks.collectionGroup,
    doc: firestoreMocks.doc,
    query: firestoreMocks.query,
    where: firestoreMocks.where,
    orderBy: firestoreMocks.orderBy,
    limit: firestoreMocks.limit,
    getDoc: firestoreMocks.getDoc,
    getDocs: firestoreMocks.getDocs,
    updateDoc: firestoreMocks.updateDoc,
    deleteField: firestoreMocks.deleteField,
    writeBatch: firestoreMocks.writeBatch,
    onSnapshot: firestoreMocks.onSnapshot,
  };
});

vi.mock('../../lib/firebase', () => ({
  requireDb: () => ({ mockedDb: true }),
}));

import {
  addTournamentOrganizer,
  applyTournamentScoringDefaultsToCategories,
  commitCategoryDraw,
  completeMatch,
  deleteCategoryDraw,
  getCategoryDoc,
  listHostEligibleUsers,
  listPublicTournaments,
  removeTournamentOrganizer,
  startLiveMatch,
  subscribeLiveMatches,
  subscribeSingleLiveMatch,
  updateCategoryConfig,
  updateLiveMatchScore,
  updateMatchRules,
  updateTournament,
} from '../tournamentService';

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

describe('tournament and category editing service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.updateDoc.mockResolvedValue(undefined);
  });

  it('updates tournament fields and deletes cleared optional city/description', async () => {
    await updateTournament('t1', {
      title: 'Summer Open',
      venue: 'Center Court',
      city: undefined,
      description: undefined,
      startDate: '2026-06-01',
      endDate: '2026-06-02',
    });

    expect(firestoreMocks.doc).toHaveBeenCalledWith({ mockedDb: true }, 'tournaments', 't1');
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1'] },
      expect.objectContaining({
        title: 'Summer Open',
        venue: 'Center Court',
        city: { type: 'deleteField' },
        description: { type: 'deleteField' },
        startDate: '2026-06-01',
        endDate: '2026-06-02',
        updatedAt: expect.any(Number),
      })
    );
  });

  it('updates category config, strips undefined maxEntries, and syncs summary', async () => {
    const existingTournament: Tournament = {
      id: 't1',
      title: 'Open',
      sport: 'tennis',
      venue: 'Club',
      startDate: '2026-05-01',
      endDate: '2026-05-02',
      status: 'registration',
      visibility: 'public',
      courts: ['Court 1'],
      ownerId: 'u1',
      organizerIds: ['u1'],
      categorySummaries: [
        {
          id: 'c1',
          name: "Men's Singles",
          division: 'mens_singles',
          format: 'pool_knockout',
          scoringMode: 'point',
          status: 'registration',
          entryCount: 4,
        },
      ],
      liveMatchCount: 0,
      createdAt: 1,
      updatedAt: 1,
    };

    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => existingTournament,
    });

    await updateCategoryConfig(
      't1',
      'c1',
      '  Open Singles A  ',
      {
        format: 'knockout',
        division: 'open_singles',
        rules: {
          scoringMode: 'game',
          setsToWin: 1,
          gamesPerSet: 6,
          tiebreakAt: 6,
          noAd: false,
          superTiebreakFinalSet: false,
        },
        poolCount: 0,
        advancePerPool: 0,
        thirdPlaceMatch: false,
        maxEntries: undefined,
      },
      'pool'
    );

    expect(firestoreMocks.updateDoc).toHaveBeenNthCalledWith(
      1,
      { type: 'doc', path: ['tournaments', 't1', 'categories', 'c1'] },
      expect.objectContaining({
        name: 'Open Singles A',
        status: 'pool',
        config: expect.not.objectContaining({ maxEntries: undefined }),
      })
    );

    expect(firestoreMocks.updateDoc).toHaveBeenNthCalledWith(
      2,
      { type: 'doc', path: ['tournaments', 't1'] },
      expect.objectContaining({
        categorySummaries: [
          expect.objectContaining({
            id: 'c1',
            name: 'Open Singles A',
            division: 'open_singles',
            format: 'knockout',
            scoringMode: 'game',
            status: 'pool',
            entryCount: 4,
          }),
        ],
      })
    );
  });

  it('commits category draw, strips undefined match fields, deletes stale live matches, and syncs summary', async () => {
    const batch = {
      update: vi.fn(),
      delete: vi.fn(),
      commit: vi.fn().mockResolvedValue(undefined),
    };
    firestoreMocks.writeBatch.mockReturnValue(batch);
    firestoreMocks.getDocs.mockResolvedValue({
      docs: [{ ref: { type: 'doc', path: ['tournaments', 't1', 'liveMatches', 'old_m1'] } }],
    });
    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        id: 't1',
        categorySummaries: [
          {
            id: 'c1',
            name: 'Singles',
            division: 'mens_singles',
            format: 'knockout',
            scoringMode: 'point',
            status: 'draft',
            entryCount: 4,
          },
        ],
      }),
    });

    await commitCategoryDraw('t1', 'c1', 'knockout', [], {
      ko_r1_m1: {
        id: 'ko_r1_m1',
        stage: 'knockout',
        round: 1,
        roundLabel: 'Final',
        slot: 1,
        p1Id: 'p1',
        p2Id: 'p2',
        p1Name: 'Player 1',
        p2Name: 'Player 2',
        status: 'scheduled',
        sets: [],
        nextMatchId: undefined,
        loserNextMatchId: undefined,
        updatedAt: 1000,
      },
    });

    expect(batch.update).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1', 'categories', 'c1'] },
      expect.objectContaining({
        status: 'knockout',
        pools: [],
        matches: {
          ko_r1_m1: expect.not.objectContaining({
            nextMatchId: undefined,
            loserNextMatchId: undefined,
          }),
        },
      })
    );
    const updatePayload = batch.update.mock.calls[0][1];
    expect('nextMatchId' in updatePayload.matches.ko_r1_m1).toBe(false);
    expect('loserNextMatchId' in updatePayload.matches.ko_r1_m1).toBe(false);
    expect(batch.delete).toHaveBeenCalledWith({
      type: 'doc',
      path: ['tournaments', 't1', 'liveMatches', 'old_m1'],
    });
    expect(batch.commit).toHaveBeenCalledTimes(1);
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1'] },
      expect.objectContaining({
        categorySummaries: [expect.objectContaining({ id: 'c1', status: 'knockout' })],
      })
    );
  });

  it('deletes category draw, clears pools/matches and live matches, and resets summary status', async () => {
    const batch = {
      update: vi.fn(),
      delete: vi.fn(),
      commit: vi.fn().mockResolvedValue(undefined),
    };
    firestoreMocks.writeBatch.mockReturnValue(batch);
    firestoreMocks.getDocs.mockResolvedValue({
      docs: [{ ref: { type: 'doc', path: ['tournaments', 't1', 'liveMatches', 'm1'] } }],
    });
    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        id: 't1',
        categorySummaries: [
          {
            id: 'c1',
            name: 'Singles',
            division: 'mens_singles',
            format: 'pool_knockout',
            scoringMode: 'point',
            status: 'pool',
            entryCount: 4,
          },
        ],
      }),
    });

    await deleteCategoryDraw('t1', 'c1', 'registration');

    expect(batch.update).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1', 'categories', 'c1'] },
      expect.objectContaining({
        status: 'registration',
        pools: [],
        matches: {},
      })
    );
    expect(batch.delete).toHaveBeenCalledWith({
      type: 'doc',
      path: ['tournaments', 't1', 'liveMatches', 'm1'],
    });
    expect(batch.commit).toHaveBeenCalledTimes(1);
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1'] },
      expect.objectContaining({
        categorySummaries: [expect.objectContaining({ id: 'c1', status: 'registration' })],
      })
    );
  });

  it('encodes sets without nested arrays on live match writes and decodes them on reads', async () => {
    const batch = {
      set: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      commit: vi.fn().mockResolvedValue(undefined),
    };
    firestoreMocks.writeBatch.mockReturnValue(batch);

    const tournament: Tournament = {
      id: 't1',
      title: 'Open',
      sport: 'tennis',
      venue: 'Club',
      startDate: '2026-05-01',
      endDate: '2026-05-02',
      status: 'ongoing',
      visibility: 'public',
      courts: ['Court 1'],
      ownerId: 'u1',
      organizerIds: ['u1'],
      categorySummaries: [],
      liveMatchCount: 0,
      createdAt: 1,
      updatedAt: 1,
    };

    const category: CategoryDoc = {
      id: 'c1',
      tournamentId: 't1',
      name: 'Singles',
      status: 'knockout',
      config: {
        format: 'knockout',
        division: 'mens_singles',
        rules: {
          scoringMode: 'point',
          setsToWin: 1,
          gamesPerSet: 6,
          tiebreakAt: 6,
          noAd: false,
          superTiebreakFinalSet: false,
        },
        poolCount: 0,
        advancePerPool: 0,
        thirdPlaceMatch: false,
      },
      entries: {},
      pools: [],
      matches: {
        m1: {
          id: 'm1',
          stage: 'knockout',
          round: 1,
          roundLabel: 'Final',
          slot: 1,
          p1Id: 'p1',
          p2Id: 'p2',
          p1Name: 'Alice',
          p2Name: 'Bob',
          status: 'scheduled',
          sets: [],
          updatedAt: 1,
        },
      },
      updatedAt: 1,
    };

    const created = await startLiveMatch(tournament, category, category.matches.m1, 'Court 1', 'live');
    expect(created.sets).toEqual([[0, 0]]);
    expect(batch.set).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1', 'liveMatches', 'm1'] },
      expect.objectContaining({
        sets: [{ p1: 0, p2: 0 }],
      })
    );
    expect(batch.commit).toHaveBeenCalledTimes(1);

    await updateLiveMatchScore('t1', 'm1', {
      sets: [
        [6, 4],
        [1, 0],
      ],
    });
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1', 'liveMatches', 'm1'] },
      expect.objectContaining({
        sets: [
          { p1: 6, p2: 4 },
          { p1: 1, p2: 0 },
        ],
      })
    );

    await completeMatch('t1', category, 'm1', {
      status: 'completed',
      sets: [[6, 4]],
      winnerId: 'p1',
      court: 'Court 1',
    });
    expect(batch.update).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1', 'categories', 'c1'] },
      expect.objectContaining({
        'matches.m1': expect.objectContaining({
          sets: [{ p1: 6, p2: 4 }],
          winnerId: 'p1',
        }),
      })
    );

    firestoreMocks.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        ...category,
        matches: {
          m1: {
            ...category.matches.m1,
            status: 'completed',
            sets: [{ p1: 6, p2: 4 }],
          },
        },
      }),
    });
    const fetchedCategory = await getCategoryDoc('t1', 'c1');
    expect(fetchedCategory?.matches.m1.sets).toEqual([[6, 4]]);

    let liveCallback: ((snap: { exists: () => boolean; data: () => unknown }) => void) | undefined;
    firestoreMocks.onSnapshot.mockImplementationOnce((_ref, onNext) => {
      liveCallback = onNext;
      return vi.fn();
    });
    const receivedLive: Array<LiveMatchDoc | null> = [];
    subscribeSingleLiveMatch('t1', 'm1', (doc) => receivedLive.push(doc));
    liveCallback?.({
      exists: () => true,
      data: () => ({
        ...created,
        sets: [{ p1: 3, p2: 2 }],
      }),
    });
    expect(receivedLive[0]?.sets).toEqual([[3, 2]]);
  });

  it('resolves finals and per-match rules in startLiveMatch and persists updateMatchRules', async () => {
    const batch = {
      set: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      commit: vi.fn().mockResolvedValue(undefined),
    };
    firestoreMocks.writeBatch.mockReturnValue(batch);

    const tournament: Tournament = {
      id: 't1',
      title: 'Open',
      sport: 'tennis',
      venue: 'Club',
      startDate: '2026-05-01',
      endDate: '2026-05-02',
      status: 'ongoing',
      visibility: 'public',
      courts: ['Court 1'],
      ownerId: 'u1',
      organizerIds: ['u1'],
      categorySummaries: [],
      liveMatchCount: 0,
      createdAt: 1,
      updatedAt: 1,
    };

    const finalRules = {
      scoringMode: 'point' as const,
      setsToWin: 2 as const,
      gamesPerSet: 6 as const,
      tiebreakAt: 6,
      noAd: false,
      superTiebreakFinalSet: true,
    };

    const matchOverride = {
      scoringMode: 'point' as const,
      setsToWin: 1 as const,
      gamesPerSet: 4 as const,
      tiebreakAt: 3,
      noAd: true,
      superTiebreakFinalSet: false,
    };

    const category: CategoryDoc = {
      id: 'c1',
      tournamentId: 't1',
      name: 'Singles',
      status: 'knockout',
      config: {
        format: 'knockout',
        division: 'mens_singles',
        rules: {
          scoringMode: 'point',
          setsToWin: 1,
          gamesPerSet: 6,
          tiebreakEnabled: false,
          tiebreakAt: 0,
          noAd: true,
          deuceMode: 'golden_point',
          superTiebreakFinalSet: false,
        },
        finalRules,
        finalRulesScope: 'final_only',
        poolCount: 0,
        advancePerPool: 0,
        thirdPlaceMatch: false,
      },
      entries: {},
      pools: [],
      matches: {
        m_final: {
          id: 'm_final',
          stage: 'knockout',
          round: 2,
          roundLabel: 'Final',
          slot: 1,
          p1Id: 'p1',
          p2Id: 'p2',
          p1Name: 'Alice',
          p2Name: 'Bob',
          status: 'scheduled',
          sets: [],
          updatedAt: 1,
        },
        m_semi: {
          id: 'm_semi',
          stage: 'knockout',
          round: 1,
          roundLabel: 'Semifinals',
          slot: 1,
          p1Id: 'p1',
          p2Id: 'p3',
          p1Name: 'Alice',
          p2Name: 'Cara',
          status: 'scheduled',
          rules: matchOverride,
          sets: [],
          updatedAt: 1,
        },
      },
      updatedAt: 1,
    };

    const liveFinal = await startLiveMatch(tournament, category, category.matches.m_final, 'Court 1', 'live');
    expect(liveFinal.rules).toEqual(finalRules);

    const liveSemi = await startLiveMatch(tournament, category, category.matches.m_semi, 'Court 2', 'live');
    expect(liveSemi.rules).toEqual(matchOverride);

    await updateMatchRules('t1', 'c1', 'm_semi', matchOverride);
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1', 'categories', 'c1'] },
      expect.objectContaining({
        'matches.m_semi.rules': matchOverride,
      })
    );

    await updateMatchRules('t1', 'c1', 'm_semi', null);
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1', 'categories', 'c1'] },
      expect.objectContaining({
        'matches.m_semi.rules': { type: 'deleteField' },
      })
    );
  });

  it('manages co-organizers while protecting the tournament owner', async () => {
    firestoreMocks.getDocs.mockResolvedValue({
      docs: [
        { data: () => ({ uid: 'u2', displayName: 'Budi', email: 'budi@club.test', role: 'organizer', createdAt: 1, updatedAt: 1 }) },
        { data: () => ({ uid: 'u1', displayName: 'Andi', email: 'andi@club.test', role: 'admin', createdAt: 1, updatedAt: 1 }) },
      ],
    });

    const eligible = await listHostEligibleUsers();
    expect(firestoreMocks.where).toHaveBeenCalledWith('role', 'in', ['organizer', 'admin']);
    expect(eligible.map((u) => u.uid)).toEqual(['u1', 'u2']);

    const added = await addTournamentOrganizer('t1', 'u2', ['u1']);
    expect(added).toEqual(['u1', 'u2']);
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1'] },
      expect.objectContaining({ organizerIds: ['u1', 'u2'] })
    );

    const removed = await removeTournamentOrganizer('t1', 'u1', 'u2', ['u1', 'u2']);
    expect(removed).toEqual(['u1']);

    await expect(
      removeTournamentOrganizer('t1', 'u1', 'u1', ['u1', 'u2'])
    ).rejects.toThrow('Tournament owner cannot be removed.');
  });

  it('applies tournament scoring defaults and finals overrides across existing categories', async () => {
    const batchMocks = {
      set: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      commit: vi.fn().mockResolvedValue(undefined),
    };
    firestoreMocks.writeBatch.mockReturnValue(batchMocks);
    firestoreMocks.getDocs.mockResolvedValue({
      docs: [{ ref: { id: 'c1' } }, { ref: { id: 'c2' } }],
    });
    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        id: 't1',
        categorySummaries: [
          { id: 'c1', name: 'Singles', scoringMode: 'point' },
          { id: 'c2', name: 'Doubles', scoringMode: 'point' },
        ],
      }),
    });

    const baseRules = {
      scoringMode: 'game' as const,
      setsToWin: 1 as const,
      gamesPerSet: 5 as const,
      tiebreakEnabled: true,
      tiebreakAt: 5,
      tiebreakPoints: 5 as const,
      noAd: false,
      deuceMode: 'once' as const,
      superTiebreakFinalSet: false,
    };
    const finalRules = {
      ...baseRules,
      scoringMode: 'point' as const,
      setsToWin: 2 as const,
      gamesPerSet: 6 as const,
      tiebreakAt: 6,
      tiebreakPoints: 7 as const,
      superTiebreakFinalSet: true,
    };

    await applyTournamentScoringDefaultsToCategories(
      't1',
      baseRules,
      finalRules,
      'semis_and_final'
    );

    expect(batchMocks.update).toHaveBeenCalledTimes(3);
    expect(batchMocks.update).toHaveBeenCalledWith(
      { id: 'c1' },
      expect.objectContaining({
        'config.rules': baseRules,
        'config.finalRules': finalRules,
        'config.finalRulesScope': 'semis_and_final',
      })
    );
    expect(batchMocks.update).toHaveBeenCalledWith(
      { type: 'doc', path: ['tournaments', 't1'] },
      expect.objectContaining({
        categorySummaries: [
          { id: 'c1', name: 'Singles', scoringMode: 'game' },
          { id: 'c2', name: 'Doubles', scoringMode: 'game' },
        ],
      })
    );
    expect(batchMocks.commit).toHaveBeenCalledTimes(1);
  });
});
