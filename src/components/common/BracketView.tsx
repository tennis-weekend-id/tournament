import { formatScoreSummary } from '../../lib/tournament/tennisScoring';
import type { CompactMatch } from '../../types/tournament';
import { MatchStatusPill } from './StatusPill';

interface BracketViewProps {
  matches: CompactMatch[];
}

export function BracketView({ matches }: BracketViewProps) {
  const koMatches = matches.filter((m) => m.stage === 'knockout');
  const thirdPlace = matches.find((m) => m.stage === 'third_place');

  if (koMatches.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Knockout bracket has not been generated yet.
      </div>
    );
  }

  const rounds = Array.from(new Set(koMatches.map((m) => m.round))).sort((a, b) => a - b);

  return (
    <div className="space-y-4">
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
        {rounds.map((roundNum) => {
          const roundMatches = koMatches
            .filter((m) => m.round === roundNum)
            .sort((a, b) => a.slot - b.slot);
          const roundLabel = roundMatches[0]?.roundLabel ?? `Round ${roundNum}`;

          return (
            <div key={roundNum} className="w-[260px] shrink-0 snap-start space-y-2.5">
              <div className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold tracking-wide text-slate-700 uppercase dark:bg-slate-800 dark:text-slate-300">
                {roundLabel}
              </div>

              <div className="space-y-2.5">
                {roundMatches.map((m) => (
                  <BracketMatchBox key={m.id} match={m} />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {thirdPlace && (
        <div className="space-y-2">
          <div className="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            3rd Place Playoff
          </div>
          <BracketMatchBox match={thirdPlace} />
        </div>
      )}
    </div>
  );
}

function BracketMatchBox({ match }: { match: CompactMatch }) {
  const p1Won = Boolean(match.winnerId && match.winnerId === match.p1Id);
  const p2Won = Boolean(match.winnerId && match.winnerId === match.p2Id);
  const hasSets = match.sets.length > 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-slate-400">
          {match.court ? match.court : `Match ${match.slot}`}
        </span>
        <MatchStatusPill status={match.status} />
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {([
          { name: match.p1Name, won: p1Won, idx: 0 as const },
          { name: match.p2Name, won: p2Won, idx: 1 as const },
        ]).map((row) => (
          <div key={row.idx} className="flex items-center justify-between gap-2 py-1.5 text-xs">
            <span
              className={`truncate ${
                row.won
                  ? 'font-bold text-emerald-700 dark:text-emerald-400'
                  : row.name === 'BYE' || row.name === 'TBD'
                    ? 'text-slate-400 italic'
                    : 'font-medium text-slate-800 dark:text-slate-200'
              }`}
            >
              {row.name}
            </span>
            {hasSets && (
              <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {match.sets
                  .map((s, i) => {
                    const tb = match.tiebreaks?.[i];
                    const isSuper =
                      tb && ((s[0] === 1 && s[1] === 0) || (s[0] === 0 && s[1] === 1));
                    return isSuper ? tb[row.idx] : s[row.idx];
                  })
                  .join(' ')}
              </span>
            )}
          </div>
        ))}
      </div>

      {match.status === 'walkover' && (
        <div className="mt-1 text-[10px] font-medium text-amber-700 dark:text-amber-400">
          Walkover
        </div>
      )}
      {match.status === 'retired' && (
        <div className="mt-1 text-[10px] font-medium text-rose-600 dark:text-rose-400">
          Retired · {formatScoreSummary(match.sets, match.tiebreaks)}
        </div>
      )}
    </div>
  );
}
