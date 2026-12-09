import { SPORT_REGISTRY } from '../../lib/sports/sportRegistry';
import type { MatchStatus, SportId, TournamentStatus } from '../../types/tournament';

export function SportBadge({ sport }: { sport: SportId }) {
  const def = SPORT_REGISTRY[sport];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-semibold ${def.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${def.dotClass}`} />
      {def.label}
    </span>
  );
}

const MATCH_STATUS_META: Record<
  MatchStatus,
  { label: string; className: string; pulse?: boolean }
> = {
  live: {
    label: 'LIVE',
    pulse: true,
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  called: {
    label: 'ON COURT',
    className:
      'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  },
  paused: {
    label: 'PAUSED',
    className:
      'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/80 dark:bg-amber-950/50 dark:text-amber-300',
  },
  scheduled: {
    label: 'UPCOMING',
    className:
      'border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300',
  },
  completed: {
    label: 'FINAL',
    className:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  walkover: {
    label: 'W/O',
    className:
      'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/80 dark:bg-amber-950/50 dark:text-amber-300',
  },
  retired: {
    label: 'RET',
    className:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300',
  },
};

export function MatchStatusPill({ status }: { status: MatchStatus }) {
  const meta = MATCH_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${meta.className}`}
    >
      {meta.pulse && (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
      )}
      {meta.label}
    </span>
  );
}

const TOURNAMENT_STATUS_META: Record<
  TournamentStatus,
  { label: string; className: string }
> = {
  draft: {
    label: 'Draft',
    className:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  registration: {
    label: 'Open Registration',
    className:
      'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  },
  ongoing: {
    label: 'Ongoing',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  completed: {
    label: 'Completed',
    className:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
  },
};

export function TournamentStatusPill({ status }: { status: TournamentStatus }) {
  const meta = TOURNAMENT_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}
