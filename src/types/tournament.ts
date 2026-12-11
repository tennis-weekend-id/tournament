export type UserRole = 'admin' | 'organizer' | 'user';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  createdAt: number;
  updatedAt: number;
}

export type SportId = 'tennis' | 'table_tennis' | 'padel';

export type TournamentFormat = 'pool_knockout' | 'knockout';

export type ScoringMode = 'point' | 'game';

export type DivisionType =
  | 'mens_singles'
  | 'womens_singles'
  | 'mens_doubles'
  | 'womens_doubles'
  | 'mixed_doubles'
  | 'open_singles'
  | 'open_doubles';

export type TournamentStatus = 'draft' | 'registration' | 'ongoing' | 'completed';

export type CategoryStageStatus =
  | 'draft'
  | 'registration'
  | 'pool'
  | 'knockout'
  | 'completed';

export type MatchStatus =
  | 'scheduled'
  | 'called'
  | 'live'
  | 'paused'
  | 'completed'
  | 'walkover'
  | 'retired';

export type DeuceMode = 'golden_point' | 'once' | 'unlimited';

export type TiebreakPoints = 5 | 7 | 10;

export interface TennisRulesConfig {
  scoringMode: ScoringMode;
  setsToWin: 1 | 2;
  gamesPerSet: 4 | 5 | 6;
  tiebreakEnabled?: boolean;
  tiebreakAt: number;
  tiebreakPoints?: TiebreakPoints;
  noAd: boolean;
  deuceMode?: DeuceMode;
  superTiebreakFinalSet: boolean;
}

export type FinalRulesScope = 'final_only' | 'semis_and_final';

export interface CategoryConfig {
  format: TournamentFormat;
  division: DivisionType;
  rules: TennisRulesConfig;
  finalRules?: TennisRulesConfig;
  finalRulesScope?: FinalRulesScope;
  poolCount: number;
  advancePerPool: number;
  thirdPlaceMatch: boolean;
  maxEntries?: number;
}

export interface CategorySummary {
  id: string;
  name: string;
  division: DivisionType;
  format: TournamentFormat;
  scoringMode: ScoringMode;
  status: CategoryStageStatus;
  entryCount: number;
}

export interface Tournament {
  id: string;
  title: string;
  sport: SportId;
  venue: string;
  city?: string;
  description?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  status: TournamentStatus;
  visibility: 'public' | 'unlisted';
  ownerId: string;
  organizerIds: string[];
  courts: string[];
  defaultRules?: TennisRulesConfig;
  defaultFinalRules?: TennisRulesConfig;
  defaultFinalRulesScope?: FinalRulesScope;
  categorySummaries: CategorySummary[];
  liveMatchCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface CategoryEntry {
  id: string;
  name: string;
  partnerName?: string;
  uid?: string;
  partnerUid?: string;
  seed?: number;
  club?: string;
  status: 'approved' | 'withdrawn';
  poolId?: string;
  createdAt: number;
}

export interface PoolGroup {
  id: string;
  name: string;
  entryIds: string[];
}

export interface CompactMatch {
  id: string;
  stage: 'pool' | 'knockout' | 'third_place';
  poolId?: string;
  round: number;
  roundLabel: string;
  slot: number;
  p1Id: string | null;
  p2Id: string | null;
  p1Name: string;
  p2Name: string;
  status: MatchStatus;
  court?: string;
  rules?: TennisRulesConfig;
  sets: Array<[number, number]>;
  tiebreaks?: Record<number, [number, number]>;
  winnerId?: string | null;
  nextMatchId?: string;
  nextMatchSlot?: 1 | 2;
  loserNextMatchId?: string;
  loserNextMatchSlot?: 1 | 2;
  updatedAt: number;
  completedAt?: number;
}

export interface CategoryDoc {
  id: string;
  tournamentId: string;
  name: string;
  config: CategoryConfig;
  status: CategoryStageStatus;
  entries: Record<string, CategoryEntry>;
  pools: PoolGroup[];
  matches: Record<string, CompactMatch>;
  updatedAt: number;
}

export interface LiveMatchDoc {
  id: string;
  tournamentId: string;
  tournamentTitle: string;
  categoryId: string;
  categoryName: string;
  sport: SportId;
  roundLabel: string;
  court: string;
  status: 'called' | 'live' | 'paused';
  scoringMode: ScoringMode;
  rules: TennisRulesConfig;
  p1Id: string;
  p2Id: string;
  p1Name: string;
  p2Name: string;
  server: 1 | 2;
  sets: Array<[number, number]>;
  tiebreaks?: Record<number, [number, number]>;
  points: [string, string];
  deuceCount?: number;
  inTiebreak: boolean;
  isSuperTiebreak: boolean;
  updatedAt: number;
}

export interface PoolStandingRow {
  entryId: string;
  name: string;
  seed?: number;
  played: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  gamesWon: number;
  gamesLost: number;
  points: number;
}
