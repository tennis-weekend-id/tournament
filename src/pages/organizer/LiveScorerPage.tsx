import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Undo2,
} from 'lucide-react';
import { MatchStatusPill } from '../../components/common/StatusPill';
import { useAuth } from '../../contexts/AuthContext';
import { formatRulesSummary } from '../../lib/sports/sportRegistry';
import {
  adjustGame,
  applyQuickTiebreak,
  awardPoint,
  finishSpecialMatch,
  formatScoreSummary,
  getDeuceMode,
  getTiebreakTargetPoints,
  isGoldenPointActive,
  type TennisScoreState,
} from '../../lib/tournament/tennisScoring';
import {
  completeMatch,
  getCategoryDoc,
  getTournament,
  subscribeSingleLiveMatch,
  updateLiveMatchScore,
} from '../../services/tournamentService';
import type { CategoryDoc, LiveMatchDoc, Tournament } from '../../types/tournament';

export function LiveScorerPage() {
  const { tournamentId, categoryId, matchId } = useParams<{
    tournamentId: string;
    categoryId: string;
    matchId: string;
  }>();
  const navigate = useNavigate();
  const { firebaseUser, isAdmin } = useAuth();

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [category, setCategory] = useState<CategoryDoc | null>(null);
  const [liveDoc, setLiveDoc] = useState<LiveMatchDoc | null>(null);
  const [score, setScore] = useState<TennisScoreState | null>(null);
  const [undoStack, setUndoStack] = useState<TennisScoreState[]>([]);
  const [tbInput, setTbInput] = useState<[string, string]>(['7', '5']);
  const [tbError, setTbError] = useState<string | null>(null);
  const [showSpecialModal, setShowSpecialModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const initializedRef = useRef(false);

  // Keep screen awake during court scoring
  useEffect(() => {
    let sentinel: { release: () => Promise<void> } | null = null;
    if ('wakeLock' in navigator) {
      (
        navigator as unknown as {
          wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        }
      ).wakeLock
        .request('screen')
        .then((s) => {
          sentinel = s;
        })
        .catch(() => {});
    }
    return () => {
      sentinel?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!tournamentId || !categoryId || !matchId) return;
    getTournament(tournamentId).then(setTournament);
    getCategoryDoc(tournamentId, categoryId).then(setCategory);
    const unsub = subscribeSingleLiveMatch(tournamentId, matchId, (doc) => {
      setLiveDoc(doc);
      if (doc && !initializedRef.current) {
        initializedRef.current = true;
        setScore({
          sets: doc.sets.length ? doc.sets : [[0, 0]],
          tiebreaks: doc.tiebreaks ?? {},
          points: doc.points ?? ['0', '0'],
          deuceCount: doc.deuceCount ?? 0,
          server: doc.server ?? 1,
          inTiebreak: doc.inTiebreak ?? false,
          isSuperTiebreak: doc.isSuperTiebreak ?? false,
          winner: null,
          outcome: null,
        });
        const initialTbTarget = doc.isSuperTiebreak
          ? 10
          : getTiebreakTargetPoints(doc.rules);
        setTbInput([String(initialTbTarget), String(initialTbTarget - 2)]);
      }
    });
    return () => unsub();
  }, [tournamentId, categoryId, matchId]);

  const syncScoreToFirestore = async (
    next: TennisScoreState,
    statusOverride?: 'live' | 'paused'
  ) => {
    if (!tournamentId || !matchId || !liveDoc) return;
    await updateLiveMatchScore(tournamentId, matchId, {
      status: statusOverride ?? (liveDoc.status === 'called' ? 'live' : liveDoc.status),
      server: next.server,
      sets: next.sets,
      tiebreaks: next.tiebreaks,
      points: next.points,
      deuceCount: next.deuceCount,
      inTiebreak: next.inTiebreak,
      isSuperTiebreak: next.isSuperTiebreak,
    });
  };

  const pushNextState = async (next: TennisScoreState) => {
    if (!score) return;
    setUndoStack((prev) => [...prev.slice(-24), score]);
    setScore(next);
    await syncScoreToFirestore(next, 'live');
  };

  const handlePoint = (winner: 1 | 2) => {
    if (!score || !liveDoc) return;
    const next = awardPoint(score, liveDoc.rules, winner);
    void pushNextState(next);
  };

  const handleGameDelta = (player: 1 | 2, delta: 1 | -1) => {
    if (!score || !liveDoc) return;
    setTbError(null);
    const next = adjustGame(score, liveDoc.rules, player, delta);
    if (next !== score && (next.inTiebreak || next.isSuperTiebreak)) {
      const target = next.isSuperTiebreak
        ? 10
        : getTiebreakTargetPoints(liveDoc.rules);
      setTbInput([String(target), String(target - 2)]);
    }
    void pushNextState(next);
  };

  const handleApplyQuickTiebreak = () => {
    if (!score || !liveDoc) return;
    const a = Number.parseInt(tbInput[0], 10);
    const b = Number.parseInt(tbInput[1], 10);
    const target = score.isSuperTiebreak
      ? 10
      : getTiebreakTargetPoints(liveDoc.rules);
    if (
      !Number.isFinite(a) ||
      !Number.isFinite(b) ||
      a === b ||
      Math.max(a, b) < target ||
      Math.abs(a - b) < 2
    ) {
      setTbError(
        `Winner must reach at least ${target} pts and lead by 2 (e.g. ${target}-${target - 2}).`
      );
      return;
    }
    setTbError(null);
    const next = applyQuickTiebreak(score, liveDoc.rules, a, b);
    void pushNextState(next);
  };

  const handleUndo = async () => {
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return;
    setUndoStack((s) => s.slice(0, -1));
    setScore(prev);
    await syncScoreToFirestore(prev);
  };

  const handleToggleServer = async () => {
    if (!score) return;
    const next: TennisScoreState = {
      ...score,
      server: score.server === 1 ? 2 : 1,
    };
    setScore(next);
    await syncScoreToFirestore(next);
  };

  const handleTogglePause = async () => {
    if (!tournamentId || !matchId || !liveDoc) return;
    const nextStatus = liveDoc.status === 'paused' ? 'live' : 'paused';
    await updateLiveMatchScore(tournamentId, matchId, { status: nextStatus });
  };

  const handleConfirmFinish = async () => {
    if (!tournamentId || !category || !matchId || !liveDoc || !score || !score.winner) {
      return;
    }
    setBusy(true);
    try {
      const winnerId = score.winner === 1 ? liveDoc.p1Id : liveDoc.p2Id;
      const finalStatus =
        score.outcome === 'walkover'
          ? 'walkover'
          : score.outcome === 'retired'
            ? 'retired'
            : 'completed';
      await completeMatch(tournamentId, category, matchId, {
        status: finalStatus,
        sets: score.sets,
        tiebreaks: score.tiebreaks,
        winnerId,
        court: liveDoc.court,
      });
      navigate(`/host/tournament/${tournamentId}/category/${category.id}`);
    } finally {
      setBusy(false);
    }
  };

  if (tournament) {
    const canManage =
      isAdmin ||
      (Boolean(firebaseUser?.uid) &&
        (tournament.ownerId === firebaseUser?.uid ||
          tournament.organizerIds.includes(firebaseUser?.uid ?? '')));
    if (!canManage) {
      return (
        <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-800/70 dark:bg-rose-950/50">
          <p className="text-sm font-bold text-rose-800 dark:text-rose-300">
            You can only score matches in tournaments you created or co-host.
          </p>
          <Link
            to="/host"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Host Studio
          </Link>
        </div>
      );
    }
  }

  if (!liveDoc || !score) {
    return (
      <div className="space-y-4">
        <Link
          to={`/host/tournament/${tournamentId}/category/${categoryId}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Category
        </Link>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading live court scorer...
        </div>
      </div>
    );
  }

  const isPointMode = liveDoc.scoringMode === 'point';
  const tbTarget = getTiebreakTargetPoints(liveDoc.rules);
  const deuceMode = getDeuceMode(liveDoc.rules);
  const isGoldenPointNow =
    isPointMode &&
    score.winner === null &&
    isGoldenPointActive(
      liveDoc.rules,
      score.points,
      score.inTiebreak,
      score.isSuperTiebreak,
      score.deuceCount
    );
  const isFirstOnceDeuce =
    isPointMode &&
    deuceMode === 'once' &&
    !score.inTiebreak &&
    !score.isSuperTiebreak &&
    score.winner === null &&
    score.points[0] === '40' &&
    score.points[1] === '40' &&
    score.deuceCount === 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link
          to={`/host/tournament/${tournamentId}/category/${categoryId}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Matches
        </Link>
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {liveDoc.court}
          </span>
          <MatchStatusPill status={liveDoc.status} />
        </div>
      </div>

      {/* Match Scoreboard Header */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-1 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="truncate">
            {liveDoc.categoryName} · {liveDoc.roundLabel}
          </span>
          <span className="shrink-0 font-semibold text-emerald-700 dark:text-emerald-400">
            {isPointMode ? 'Point Mode' : 'Game Mode'}
          </span>
        </div>
        <div className="mb-3 text-[11px] font-medium text-slate-400">
          {formatRulesSummary(liveDoc.rules)}
        </div>

        <div className="space-y-2">
          {([1, 2] as const).map((playerNum) => {
            const idx = playerNum - 1;
            const name = playerNum === 1 ? liveDoc.p1Name : liveDoc.p2Name;
            const serving = score.server === playerNum;
            const isWinner = score.winner === playerNum;

            return (
              <div
                key={playerNum}
                className={`flex items-center justify-between rounded-2xl px-3.5 py-2.5 ${
                  isWinner
                    ? 'bg-emerald-50 ring-1 ring-emerald-300 dark:bg-emerald-950/40 dark:ring-emerald-700'
                    : 'bg-slate-50 dark:bg-slate-800/70'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      serving ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  />
                  <span className="truncate text-sm font-bold">{name}</span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-base font-extrabold">
                  {score.sets.map((s, sIdx) => (
                    <span
                      key={sIdx}
                      className="inline-flex min-w-[28px] justify-center rounded-lg bg-white px-1.5 py-0.5 dark:bg-slate-900"
                    >
                      {s[idx]}
                    </span>
                  ))}
                  {isPointMode && (
                    <span className="ml-1 inline-flex min-w-[40px] justify-center rounded-lg bg-slate-900 px-2 py-0.5 text-white dark:bg-emerald-600">
                      {score.points[idx]}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {(score.inTiebreak || score.isSuperTiebreak) && (
          <div className="mt-2.5 text-center text-xs font-bold text-amber-700 dark:text-amber-400">
            {score.isSuperTiebreak
              ? 'MATCH SUPER TIEBREAK (10 pts, win by 2)'
              : `SET TIEBREAK (${tbTarget} pts, win by 2)`}
          </div>
        )}
        {isFirstOnceDeuce && (
          <div className="mt-2.5 rounded-xl bg-sky-50 px-3 py-1.5 text-center text-xs font-extrabold tracking-wide text-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
            DEUCE (1x Advantage) — Next 40–40 will be Golden Point
          </div>
        )}
        {isGoldenPointNow && (
          <div className="mt-2.5 rounded-xl bg-amber-50 px-3 py-1.5 text-center text-xs font-extrabold tracking-wide text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
            GOLDEN POINT — Next point wins game
          </div>
        )}
      </div>

      {/* Match Winner Confirmation Banner */}
      {score.winner !== null && (
        <div className="space-y-3 rounded-3xl border border-emerald-300 bg-emerald-50 p-4 text-center dark:border-emerald-700 dark:bg-emerald-950/50">
          <div className="text-xs font-bold text-emerald-800 uppercase dark:text-emerald-300">
            Match Complete ({score.outcome === 'walkover' ? 'W/O' : score.outcome === 'retired' ? 'RET' : 'Final'})
          </div>
          <div className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Winner: {score.winner === 1 ? liveDoc.p1Name : liveDoc.p2Name}
          </div>
          <div className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
            {formatScoreSummary(score.sets, score.tiebreaks)}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirmFinish}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <CheckCircle2 className="h-5 w-5" />
            {busy ? 'Saving Final Result...' : 'Confirm & Save Match Result'}
          </button>
        </div>
      )}

      {/* Scoring Tap Pad */}
      {score.winner === null && (
        <>
          {isPointMode ? (
            <div className="grid grid-cols-2 gap-3">
              {([1, 2] as const).map((playerNum) => (
                <button
                  key={playerNum}
                  type="button"
                  onClick={() => handlePoint(playerNum)}
                  className="flex min-h-[150px] flex-col items-center justify-center gap-2 rounded-3xl border border-emerald-200 bg-white p-4 text-center shadow-xs transition active:scale-[0.97] active:bg-emerald-50 dark:border-emerald-800/70 dark:bg-slate-900 dark:active:bg-emerald-950/40"
                >
                  <span className="text-xs font-bold text-emerald-700 uppercase dark:text-emerald-400">
                    +1 Point
                  </span>
                  <span className="line-clamp-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    {playerNum === 1 ? liveDoc.p1Name : liveDoc.p2Name}
                  </span>
                  <span className="mt-1 rounded-xl bg-slate-900 px-3 py-1 font-mono text-xl font-extrabold text-white dark:bg-emerald-600">
                    {score.points[playerNum - 1]}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                {([1, 2] as const).map((playerNum) => (
                  <div
                    key={playerNum}
                    className="flex flex-col items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-4 text-center dark:border-slate-800 dark:bg-slate-900"
                  >
                    <span className="line-clamp-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                      {playerNum === 1 ? liveDoc.p1Name : liveDoc.p2Name}
                    </span>
                    <button
                      type="button"
                      disabled={score.inTiebreak || score.isSuperTiebreak}
                      onClick={() => handleGameDelta(playerNum, 1)}
                      className="flex min-h-[64px] w-full items-center justify-center gap-1 rounded-2xl bg-emerald-600 text-sm font-extrabold text-white active:scale-[0.97] disabled:opacity-40"
                    >
                      <Plus className="h-5 w-5" /> Game
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGameDelta(playerNum, -1)}
                      className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <Minus className="h-3.5 w-3.5" /> 1 Game
                    </button>
                  </div>
                ))}
              </div>

              {(score.inTiebreak || score.isSuperTiebreak) && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50/60 p-3.5 dark:border-amber-700/80 dark:bg-amber-950/30">
                  <div className="text-xs font-bold">
                    Enter Tiebreak Score ({score.isSuperTiebreak ? 10 : tbTarget} pts, win by 2)
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      value={tbInput[0]}
                      onChange={(e) => setTbInput([e.target.value, tbInput[1]])}
                      className="min-h-[42px] w-20 rounded-xl border border-slate-300 bg-white px-2 text-center font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                    <span className="font-bold">-</span>
                    <input
                      type="number"
                      min={0}
                      value={tbInput[1]}
                      onChange={(e) => setTbInput([tbInput[0], e.target.value])}
                      className="min-h-[42px] w-20 rounded-xl border border-slate-300 bg-white px-2 text-center font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={handleApplyQuickTiebreak}
                      className="min-h-[42px] flex-1 rounded-xl bg-amber-500 text-xs font-bold text-white"
                    >
                      Save TB
                    </button>
                  </div>
                  {tbError && (
                    <p className="mt-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                      {tbError}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Utility Controls */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          disabled={undoStack.length === 0}
          onClick={handleUndo}
          className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
        >
          <Undo2 className="h-4 w-4" />
          Undo
        </button>

        <button
          type="button"
          onClick={handleToggleServer}
          className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
        >
          <RefreshCw className="h-4 w-4" />
          Server
        </button>

        <button
          type="button"
          onClick={handleTogglePause}
          className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
        >
          {liveDoc.status === 'paused' ? (
            <Play className="h-4 w-4 text-emerald-600" />
          ) : (
            <Pause className="h-4 w-4 text-amber-600" />
          )}
          {liveDoc.status === 'paused' ? 'Resume' : 'Pause'}
        </button>

        <button
          type="button"
          onClick={() => setShowSpecialModal((v) => !v)}
          className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-rose-200 bg-rose-50 text-[11px] font-semibold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
        >
          <Flag className="h-4 w-4" />
          W/O·RET
        </button>
      </div>

      {showSpecialModal && (
        <div className="space-y-2.5 rounded-2xl border border-rose-200 bg-white p-4 dark:border-rose-800 dark:bg-slate-900">
          <div className="text-xs font-bold">End Match Early (Walkover / Retired)</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setScore(finishSpecialMatch(score, 'walkover', 1));
                setShowSpecialModal(false);
              }}
              className="min-h-[40px] rounded-xl bg-amber-500 px-2 text-xs font-bold text-white"
            >
              W/O &rarr; {liveDoc.p1Name}
            </button>
            <button
              type="button"
              onClick={() => {
                setScore(finishSpecialMatch(score, 'walkover', 2));
                setShowSpecialModal(false);
              }}
              className="min-h-[40px] rounded-xl bg-amber-500 px-2 text-xs font-bold text-white"
            >
              W/O &rarr; {liveDoc.p2Name}
            </button>
            <button
              type="button"
              onClick={() => {
                setScore(finishSpecialMatch(score, 'retired', 1));
                setShowSpecialModal(false);
              }}
              className="min-h-[40px] rounded-xl bg-rose-600 px-2 text-xs font-bold text-white"
            >
              RET &rarr; {liveDoc.p1Name}
            </button>
            <button
              type="button"
              onClick={() => {
                setScore(finishSpecialMatch(score, 'retired', 2));
                setShowSpecialModal(false);
              }}
              className="min-h-[40px] rounded-xl bg-rose-600 px-2 text-xs font-bold text-white"
            >
              RET &rarr; {liveDoc.p2Name}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
