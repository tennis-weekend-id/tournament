import type { PoolStandingRow } from '../../types/tournament';

interface PoolTableProps {
  poolName: string;
  rows: PoolStandingRow[];
  advanceCount: number;
}

export function PoolTable({ poolName, rows, advanceCount }: PoolTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/70">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{poolName}</h3>
        {advanceCount > 0 && (
          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            Top {advanceCount} advance
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="py-2 pl-4 pr-2 font-semibold">#</th>
              <th className="py-2 pr-2 font-semibold">Player</th>
              <th className="px-2 py-2 text-center font-semibold">W-L</th>
              <th className="px-2 py-2 text-center font-semibold">Sets</th>
              <th className="px-2 py-2 text-center font-semibold">G+/-</th>
              <th className="py-2 pl-2 pr-4 text-right font-semibold">Pts</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row, idx) => {
              const qualifies = idx < advanceCount;
              const gameDiff = row.gamesWon - row.gamesLost;
              return (
                <tr
                  key={row.entryId}
                  className={
                    qualifies
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                      : undefined
                  }
                >
                  <td className="py-2.5 pl-4 pr-2 font-bold text-slate-700 dark:text-slate-300">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                        qualifies
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </td>
                  <td className="py-2.5 pr-2 font-medium text-slate-900 dark:text-slate-100">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate max-w-[140px]">{row.name}</span>
                      {row.seed && (
                        <span className="rounded bg-violet-50 px-1 text-[10px] font-bold text-violet-700 dark:bg-violet-950/70 dark:text-violet-300">
                          [{row.seed}]
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono text-slate-700 dark:text-slate-300">
                    {row.wins}-{row.losses}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono text-slate-600 dark:text-slate-400">
                    {row.setsWon}-{row.setsLost}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono text-slate-600 dark:text-slate-400">
                    {gameDiff > 0 ? `+${gameDiff}` : gameDiff}
                  </td>
                  <td className="py-2.5 pl-2 pr-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                    {row.points}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-400">
                  No players in pool yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
