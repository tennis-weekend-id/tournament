import {
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
  type UpdateData,
} from 'firebase/firestore';
import { requireDb } from '../lib/firebase';
import { advanceBracketWinner } from '../lib/tournament/bracketGenerator';
import type {
  CategoryConfig,
  CategoryDoc,
  CategoryEntry,
  CategoryStageStatus,
  CategorySummary,
  CompactMatch,
  LiveMatchDoc,
  PoolGroup,
  RegistrationRequest,
  Tournament,
  UserProfile,
  UserRole,
} from '../types/tournament';

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

// ============================================================================
// Public / Spectator Reads (Spark-optimized)
// ============================================================================

export async function listPublicTournaments(): Promise<Tournament[]> {
  const db = requireDb();
  const q = query(
    collection(db, 'tournaments'),
    where('visibility', '==', 'public'),
    limit(100)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as Tournament)
    .sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))
    .slice(0, 40);
}

export async function listOrganizerTournaments(
  uid: string,
  isAdmin: boolean
): Promise<Tournament[]> {
  const db = requireDb();
  if (isAdmin) {
    const q = query(collection(db, 'tournaments'), orderBy('startDate', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Tournament);
  }
  const q = query(
    collection(db, 'tournaments'),
    where('organizerIds', 'array-contains', uid),
    limit(40)
  );
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => d.data() as Tournament);
  return items.sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export async function getTournament(tournamentId: string): Promise<Tournament | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'tournaments', tournamentId));
  return snap.exists() ? (snap.data() as Tournament) : null;
}

export async function getCategoryDoc(
  tournamentId: string,
  categoryId: string
): Promise<CategoryDoc | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'tournaments', tournamentId, 'categories', categoryId));
  return snap.exists() ? (snap.data() as CategoryDoc) : null;
}

const ACTIVE_LIVE_STATUSES = new Set<LiveMatchDoc['status']>(['called', 'live', 'paused']);

/**
 * Subscribes ONLY to tiny ephemeral liveMatches documents (~400 B each).
 * Supports both global Live Feed (collectionGroup) and single-tournament Live tab.
 * Global feed avoids collectionGroup where/orderBy so it works without custom Firestore indexes.
 */
export function subscribeLiveMatches(
  tournamentId: string | undefined,
  onData: (matches: LiveMatchDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = requireDb();
  const q = tournamentId
    ? query(
        collection(db, 'tournaments', tournamentId, 'liveMatches'),
        orderBy('updatedAt', 'desc'),
        limit(24)
      )
    : query(collectionGroup(db, 'liveMatches'), limit(100));

  return onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs.map((d) => d.data() as LiveMatchDoc);
      if (tournamentId) {
        onData(docs);
        return;
      }
      onData(
        docs
          .filter((m) => ACTIVE_LIVE_STATUSES.has(m.status))
          .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
          .slice(0, 30)
      );
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeSingleLiveMatch(
  tournamentId: string,
  matchId: string,
  onData: (match: LiveMatchDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, 'tournaments', tournamentId, 'liveMatches', matchId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as LiveMatchDoc) : null);
    },
    (err) => onError?.(err)
  );
}

// ============================================================================
// Participant Self-Registration
// ============================================================================

export async function getMyRegistrationsForTournament(
  tournamentId: string,
  uid: string
): Promise<RegistrationRequest[]> {
  const db = requireDb();
  const q = query(
    collection(db, 'tournaments', tournamentId, 'registrations'),
    where('uid', '==', uid)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as RegistrationRequest);
}

export async function submitRegistration(
  tournamentId: string,
  categoryId: string,
  uid: string,
  payload: { displayName: string; partnerName?: string; club?: string; note?: string }
): Promise<RegistrationRequest> {
  const db = requireDb();
  const id = `${uid}_${categoryId}`;
  const req: RegistrationRequest = stripUndefined({
    id,
    tournamentId,
    categoryId,
    uid,
    displayName: payload.displayName.trim(),
    partnerName: payload.partnerName?.trim() || undefined,
    club: payload.club?.trim() || undefined,
    note: payload.note?.trim() || undefined,
    status: 'pending' as const,
    createdAt: Date.now(),
  });
  await setDoc(doc(db, 'tournaments', tournamentId, 'registrations', id), req);
  return req;
}

export async function withdrawRegistration(
  tournamentId: string,
  categoryId: string,
  uid: string
): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, 'tournaments', tournamentId, 'registrations', `${uid}_${categoryId}`));
}

export async function listRegistrations(
  tournamentId: string,
  categoryId?: string
): Promise<RegistrationRequest[]> {
  const db = requireDb();
  const col = collection(db, 'tournaments', tournamentId, 'registrations');
  const q = categoryId ? query(col, where('categoryId', '==', categoryId)) : query(col);
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as RegistrationRequest)
    .sort((a, b) => b.createdAt - a.createdAt);
}

// ============================================================================
// Organizer Tournament & Category Management
// ============================================================================

export async function createTournament(
  ownerId: string,
  input: Omit<
    Tournament,
    'id' | 'ownerId' | 'organizerIds' | 'categorySummaries' | 'liveMatchCount' | 'createdAt' | 'updatedAt'
  >
): Promise<Tournament> {
  const db = requireDb();
  const ref = doc(collection(db, 'tournaments'));
  const now = Date.now();
  const tournament: Tournament = stripUndefined({
    ...input,
    id: ref.id,
    ownerId,
    organizerIds: [ownerId],
    categorySummaries: [],
    liveMatchCount: 0,
    createdAt: now,
    updatedAt: now,
  });
  await setDoc(ref, tournament);
  return tournament;
}

export async function updateTournament(
  tournamentId: string,
  patch: Partial<
    Pick<
      Tournament,
      'title' | 'venue' | 'city' | 'description' | 'startDate' | 'endDate' | 'status' | 'visibility' | 'courts' | 'organizerIds'
    >
  >
): Promise<void> {
  const db = requireDb();
  const payload: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) {
      if (k === 'city' || k === 'description') {
        payload[k] = deleteField();
      }
    } else {
      payload[k] = v;
    }
  }
  await updateDoc(doc(db, 'tournaments', tournamentId), {
    ...payload,
    updatedAt: Date.now(),
  });
}

export async function deleteTournament(tournamentId: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, 'tournaments', tournamentId));
}

export async function createCategory(
  tournament: Tournament,
  name: string,
  config: CategoryConfig
): Promise<CategoryDoc> {
  const db = requireDb();
  const catRef = doc(collection(db, 'tournaments', tournament.id, 'categories'));
  const now = Date.now();
  const category: CategoryDoc = {
    id: catRef.id,
    tournamentId: tournament.id,
    name: name.trim(),
    config,
    status: tournament.status === 'registration' ? 'registration' : 'draft',
    entries: {},
    pools: [],
    matches: {},
    updatedAt: now,
  };

  const summary: CategorySummary = {
    id: catRef.id,
    name: category.name,
    division: config.division,
    format: config.format,
    scoringMode: config.rules.scoringMode,
    status: category.status,
    entryCount: 0,
  };

  const batch = writeBatch(db);
  batch.set(catRef, category);
  batch.update(doc(db, 'tournaments', tournament.id), {
    categorySummaries: [...tournament.categorySummaries, summary],
    updatedAt: now,
  });
  await batch.commit();
  return category;
}

async function syncCategorySummary(
  tournamentId: string,
  categoryId: string,
  updater: (s: CategorySummary) => CategorySummary
): Promise<void> {
  const db = requireDb();
  const tRef = doc(db, 'tournaments', tournamentId);
  const tSnap = await getDoc(tRef);
  if (!tSnap.exists()) return;
  const t = tSnap.data() as Tournament;
  const nextSummaries = t.categorySummaries.map((s) =>
    s.id === categoryId ? updater(s) : s
  );
  await updateDoc(tRef, {
    categorySummaries: nextSummaries,
    updatedAt: Date.now(),
  });
}

export async function updateCategoryConfig(
  tournamentId: string,
  categoryId: string,
  name: string,
  config: CategoryConfig,
  status?: CategoryStageStatus
): Promise<void> {
  const db = requireDb();
  const now = Date.now();
  const trimmedName = name.trim();
  const cleanConfig = stripUndefined(
    config as unknown as Record<string, unknown>
  ) as unknown as CategoryConfig;
  const catPatch: UpdateData<DocumentData> = {
    name: trimmedName,
    config: cleanConfig,
    updatedAt: now,
  };
  if (status) {
    catPatch.status = status;
  }
  await updateDoc(
    doc(db, 'tournaments', tournamentId, 'categories', categoryId),
    catPatch
  );
  await syncCategorySummary(tournamentId, categoryId, (s) => ({
    ...s,
    name: trimmedName,
    division: cleanConfig.division,
    format: cleanConfig.format,
    scoringMode: cleanConfig.rules.scoringMode,
    ...(status ? { status } : {}),
  }));
}

export async function addOrUpdateCategoryEntry(
  tournamentId: string,
  categoryId: string,
  entry: CategoryEntry,
  totalApprovedCount: number
): Promise<void> {
  const db = requireDb();
  const now = Date.now();
  await updateDoc(doc(db, 'tournaments', tournamentId, 'categories', categoryId), {
    [`entries.${entry.id}`]: stripUndefined(entry as unknown as Record<string, unknown>),
    updatedAt: now,
  });
  await syncCategorySummary(tournamentId, categoryId, (s) => ({
    ...s,
    entryCount: totalApprovedCount,
  }));
}

export async function removeCategoryEntry(
  tournamentId: string,
  categoryId: string,
  entryId: string,
  remainingApprovedCount: number
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'tournaments', tournamentId, 'categories', categoryId), {
    [`entries.${entryId}`]: deleteField(),
    updatedAt: Date.now(),
  });
  await syncCategorySummary(tournamentId, categoryId, (s) => ({
    ...s,
    entryCount: remainingApprovedCount,
  }));
}

export async function approveRegistrationToCategory(
  tournamentId: string,
  categoryId: string,
  reg: RegistrationRequest,
  newEntry: CategoryEntry,
  totalApprovedCount: number
): Promise<void> {
  const db = requireDb();
  const now = Date.now();
  const batch = writeBatch(db);
  batch.update(doc(db, 'tournaments', tournamentId, 'registrations', reg.id), {
    status: 'approved',
  });
  batch.update(doc(db, 'tournaments', tournamentId, 'categories', categoryId), {
    [`entries.${newEntry.id}`]: stripUndefined(newEntry as unknown as Record<string, unknown>),
    updatedAt: now,
  });
  await batch.commit();
  await syncCategorySummary(tournamentId, categoryId, (s) => ({
    ...s,
    entryCount: totalApprovedCount,
  }));
}

export async function rejectRegistration(
  tournamentId: string,
  registrationId: string
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'tournaments', tournamentId, 'registrations', registrationId), {
    status: 'rejected',
  });
}

function sanitizeMatches(
  matches: Record<string, CompactMatch>
): Record<string, CompactMatch> {
  const clean: Record<string, CompactMatch> = {};
  for (const [id, m] of Object.entries(matches)) {
    clean[id] = stripUndefined(
      m as unknown as Record<string, unknown>
    ) as unknown as CompactMatch;
  }
  return clean;
}

async function queueDeleteCategoryLiveMatches(
  tournamentId: string,
  categoryId: string,
  batch: ReturnType<typeof writeBatch>
): Promise<void> {
  const db = requireDb();
  const liveSnap = await getDocs(
    query(
      collection(db, 'tournaments', tournamentId, 'liveMatches'),
      where('categoryId', '==', categoryId)
    )
  );
  for (const d of liveSnap.docs) {
    batch.delete(d.ref);
  }
}

export async function commitCategoryDraw(
  tournamentId: string,
  categoryId: string,
  status: CategoryStageStatus,
  pools: PoolGroup[],
  matches: Record<string, CompactMatch>
): Promise<void> {
  const db = requireDb();
  const now = Date.now();
  const cleanMatches = sanitizeMatches(matches);
  const batch = writeBatch(db);
  batch.update(doc(db, 'tournaments', tournamentId, 'categories', categoryId), {
    status,
    pools,
    matches: cleanMatches,
    updatedAt: now,
  });
  await queueDeleteCategoryLiveMatches(tournamentId, categoryId, batch);
  await batch.commit();
  await syncCategorySummary(tournamentId, categoryId, (s) => ({
    ...s,
    status,
  }));
}

export async function deleteCategoryDraw(
  tournamentId: string,
  categoryId: string,
  nextStatus: CategoryStageStatus
): Promise<void> {
  const db = requireDb();
  const now = Date.now();
  const batch = writeBatch(db);
  batch.update(doc(db, 'tournaments', tournamentId, 'categories', categoryId), {
    status: nextStatus,
    pools: [],
    matches: {},
    updatedAt: now,
  });
  await queueDeleteCategoryLiveMatches(tournamentId, categoryId, batch);
  await batch.commit();
  await syncCategorySummary(tournamentId, categoryId, (s) => ({
    ...s,
    status: nextStatus,
  }));
}

export async function appendKnockoutMatches(
  tournamentId: string,
  categoryId: string,
  koMatches: Record<string, CompactMatch>
): Promise<void> {
  const db = requireDb();
  const now = Date.now();
  const patch: UpdateData<DocumentData> = {
    status: 'knockout',
    updatedAt: now,
  };
  for (const [id, m] of Object.entries(koMatches)) {
    patch[`matches.${id}`] = stripUndefined(m as unknown as Record<string, unknown>);
  }
  await updateDoc(doc(db, 'tournaments', tournamentId, 'categories', categoryId), patch);
  await syncCategorySummary(tournamentId, categoryId, (s) => ({
    ...s,
    status: 'knockout',
  }));
}

// ============================================================================
// Live Scoring & Match Lifecycle (Atomic Batch + Tiny 400 B Live Docs)
// ============================================================================

export async function startLiveMatch(
  tournament: Tournament,
  category: CategoryDoc,
  match: CompactMatch,
  court: string,
  initialStatus: 'called' | 'live' = 'live'
): Promise<LiveMatchDoc> {
  const db = requireDb();
  const now = Date.now();
  const liveDoc: LiveMatchDoc = {
    id: match.id,
    tournamentId: tournament.id,
    tournamentTitle: tournament.title,
    categoryId: category.id,
    categoryName: category.name,
    sport: tournament.sport,
    roundLabel: match.roundLabel,
    court,
    status: initialStatus,
    scoringMode: category.config.rules.scoringMode,
    rules: category.config.rules,
    p1Id: match.p1Id ?? '',
    p2Id: match.p2Id ?? '',
    p1Name: match.p1Name,
    p2Name: match.p2Name,
    server: 1,
    sets: match.sets.length ? match.sets : [[0, 0]],
    ...(match.tiebreaks ? { tiebreaks: match.tiebreaks } : {}),
    points: ['0', '0'],
    inTiebreak: false,
    isSuperTiebreak: false,
    updatedAt: now,
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'tournaments', tournament.id, 'liveMatches', match.id), liveDoc);
  batch.update(doc(db, 'tournaments', tournament.id, 'categories', category.id), {
    [`matches.${match.id}.status`]: initialStatus,
    [`matches.${match.id}.court`]: court,
    [`matches.${match.id}.updatedAt`]: now,
    updatedAt: now,
  });
  batch.update(doc(db, 'tournaments', tournament.id), {
    updatedAt: now,
  });
  await batch.commit();
  return liveDoc;
}

export async function updateLiveMatchScore(
  tournamentId: string,
  matchId: string,
  patch: Partial<
    Pick<
      LiveMatchDoc,
      'status' | 'court' | 'server' | 'sets' | 'tiebreaks' | 'points' | 'inTiebreak' | 'isSuperTiebreak'
    >
  >
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'tournaments', tournamentId, 'liveMatches', matchId), {
    ...stripUndefined(patch as Record<string, unknown>),
    updatedAt: Date.now(),
  });
}

export async function completeMatch(
  tournamentId: string,
  category: CategoryDoc,
  matchId: string,
  result: {
    status: 'completed' | 'walkover' | 'retired';
    sets: Array<[number, number]>;
    tiebreaks?: Record<number, [number, number]>;
    winnerId: string;
    court?: string;
  }
): Promise<void> {
  const db = requireDb();
  const now = Date.now();
  const existing = category.matches[matchId];
  if (!existing) return;

  const updatedMatch: CompactMatch = stripUndefined({
    ...existing,
    status: result.status,
    sets: result.sets,
    tiebreaks: result.tiebreaks && Object.keys(result.tiebreaks).length > 0 ? result.tiebreaks : undefined,
    winnerId: result.winnerId,
    court: result.court ?? existing.court,
    updatedAt: now,
    completedAt: now,
  });

  const allMatches = {
    ...category.matches,
    [matchId]: updatedMatch,
  };
  const advancedMatches = advanceBracketWinner(allMatches, matchId, result.winnerId, now);

  const catPatch: UpdateData<DocumentData> = {
    [`matches.${matchId}`]: updatedMatch,
    updatedAt: now,
  };
  if (existing.nextMatchId && advancedMatches[existing.nextMatchId]) {
    catPatch[`matches.${existing.nextMatchId}`] = stripUndefined(
      advancedMatches[existing.nextMatchId] as unknown as Record<string, unknown>
    );
  }
  if (existing.loserNextMatchId && advancedMatches[existing.loserNextMatchId]) {
    catPatch[`matches.${existing.loserNextMatchId}`] = stripUndefined(
      advancedMatches[existing.loserNextMatchId] as unknown as Record<string, unknown>
    );
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'tournaments', tournamentId, 'categories', category.id), catPatch);
  batch.delete(doc(db, 'tournaments', tournamentId, 'liveMatches', matchId));
  batch.update(doc(db, 'tournaments', tournamentId), {
    updatedAt: now,
  });
  await batch.commit();
}

// ============================================================================
// Admin Console User Management
// ============================================================================

export async function listUsersDirectory(): Promise<UserProfile[]> {
  const db = requireDb();
  const q = query(collection(db, 'users'), orderBy('updatedAt', 'desc'), limit(100));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as UserProfile);
}

export async function findUserByEmail(email: string): Promise<UserProfile | null> {
  const db = requireDb();
  const q = query(
    collection(db, 'users'),
    where('email', '==', email.trim().toLowerCase()),
    limit(1)
  );
  const snap = await getDocs(q);
  return snap.empty ? null : (snap.docs[0].data() as UserProfile);
}

export async function updateUserRole(uid: string, role: UserRole): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'users', uid), {
    role,
    updatedAt: Date.now(),
  });
}
