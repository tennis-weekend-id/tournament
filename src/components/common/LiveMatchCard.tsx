import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import {
  getDeuceMode,
  isGoldenPointActive,
} from '../../lib/tournament/tennisScoring';
import type { LiveMatchDoc } from '../../types/tournament';
import { MatchStatusPill, SportBadge } from './StatusPill';

interface LiveMatchCardProps {
  match: LiveMatchDoc;
  showTournamentTitle?: boolean;
}

export function LiveMatchCard({ match, showTournamentTitle = true }: LiveMatchCardProps) {
  const isCalled = match.status === 'called';
  const deuceMode = match.rules ? getDeuceMode(match.rules) : 'unlimited';
  const isGoldenPoint =
    match.scoringMode === 'point' &&
    Boolean(match.rules) &&
    isGoldenPointActive(
      match.rules,
      match.points,
      match.inTiebreak,
      match.isSuperTiebreak,
      match.deuceCount ?? 0
    );
  const cardSurface = isCalled
    ? 'border-sky-400 bg-sky-50/25 ring-1 ring-sky-200 dark:border-sky-500 dark:bg-sky-950/30 dark:ring-sky-800/70'
    : 'border-emerald-200 bg-emerald-50/20 dark:border-emerald-800/70 dark:bg-emerald-950/25';

  return (
    <Link
      to={`/tournaments/${match.tournamentId}?cat=${encodeURIComponent(match.categoryId)}`}
      className={`block rounded-2xl border p-4 shadow-xs transition active:scale-[0.99] ${cardSurface}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <SportBadge sport={match.sport} />
          <span className="truncate text-xs font-medium text-slate-600 dark:text-slate-400">
            {match.categoryName} · {match.roundLabel}
          </span>
        </div>
        <MatchStatusPill status={match.status} />
      </div>

      <div className="space-y-2">
        {([0, 1] as const).map((idx) => {
          const isServing = match.server === idx + 1;
          const playerName = idx === 0 ? match.p1Name : match.p2Name;
          return (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 rounded-xl bg-white/90 px-3 py-2 dark:bg-slate-900/90"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isServing
                      ? 'bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.2)]'
                      : 'bg-transparent'
                  }`}
                  title={isServing ? 'Serving' : undefined}
                />
                <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {playerName}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 font-mono text-sm">
                {match.sets.map((setScore, sIdx) => {
                  const tb = match.tiebreaks?.[sIdx];
                  const isSuper =
                    tb &&
                    ((setScore[0] === 1 && setScore[1] === 0) ||
                      (setScore[0] === 0 && setScore[1] === 1));
                  const displayVal = isSuper ? tb[idx] : setScore[idx];
                  const isCurrentSet = sIdx === match.sets.length - 1;
                  return (
                    <span
                      key={sIdx}
                      className={`inline-flex min-w-[26px] items-center justify-center rounded-lg px-1.5 py-0.5 text-center font-bold ${
                        isCurrentSet
                          ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {displayVal}
                    </span>
                  );
                })}

                {match.scoringMode === 'point' && (
                  <span className="ml-1 inline-flex min-w-[34px] items-center justify-center rounded-lg bg-slate-900 px-2 py-0.5 text-center text-xs font-bold text-white dark:bg-emerald-600">
                    {match.points[idx]}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
            <MapPin className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            {match.court || 'Court TBA'}
          </span>
          {isGoldenPoint ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
              GOLDEN POINT
            </span>
          ) : match.scoringMode === 'point' && deuceMode === 'golden_point' ? (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              No-Ad
            </span>
          ) : (
            match.scoringMode === 'point' &&
            deuceMode === 'once' && (
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                1x Deuce
              </span>
            )
          )}
        </div>
        {showTournamentTitle && (
          <span className="truncate pl-2">{match.tournamentTitle}</span>
        )}
      </div>
    </Link>
  );
}
