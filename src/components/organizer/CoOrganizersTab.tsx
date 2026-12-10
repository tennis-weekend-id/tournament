import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Search, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import {
  addTournamentOrganizer,
  findUserByEmail,
  getUsersByIds,
  listHostEligibleUsers,
  removeTournamentOrganizer,
} from '../../services/tournamentService';
import type { Tournament, UserProfile } from '../../types/tournament';

interface CoOrganizersTabProps {
  tournament: Tournament;
  isAdmin: boolean;
  onOrganizersChanged: (nextOrganizerIds: string[]) => void;
}

export function CoOrganizersTab({
  tournament,
  isAdmin,
  onOrganizersChanged,
}: CoOrganizersTabProps) {
  const [eligibleUsers, setEligibleUsers] = useState<UserProfile[]>([]);
  const [usersById, setUsersById] = useState<Record<string, UserProfile>>({});
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const teamIds = useMemo(
    () =>
      Array.from(
        new Set([tournament.ownerId, ...tournament.organizerIds].filter(Boolean))
      ),
    [tournament.ownerId, tournament.organizerIds]
  );

  useEffect(() => {
    let active = true;
    const loadUsers = async () => {
      setLoadingUsers(true);
      try {
        const eligible = await listHostEligibleUsers();
        const byId: Record<string, UserProfile> = {};
        for (const u of eligible) {
          byId[u.uid] = u;
        }
        const missingIds = teamIds.filter((uid) => !byId[uid]);
        if (missingIds.length > 0) {
          const extra = await getUsersByIds(missingIds);
          for (const u of extra) {
            byId[u.uid] = u;
          }
        }
        if (active) {
          setEligibleUsers(eligible);
          setUsersById(byId);
        }
      } catch (err) {
        if (active) {
          setErrorMsg((err as Error).message || 'Could not load organizers.');
        }
      } finally {
        if (active) setLoadingUsers(false);
      }
    };
    void loadUsers();
    return () => {
      active = false;
    };
  }, [tournament.id, teamIds.join(',')]);

  const assignedSet = useMemo(() => new Set(teamIds), [teamIds]);

  const availableOrganizers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return eligibleUsers
      .filter((u) => !assignedSet.has(u.uid))
      .filter(
        (u) =>
          !q ||
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
      );
  }, [eligibleUsers, assignedSet, searchTerm]);

  const handleAddUser = async (user: UserProfile) => {
    if (assignedSet.has(user.uid)) {
      setStatusMsg(`${user.displayName} is already an organizer for this tournament.`);
      setErrorMsg(null);
      return;
    }
    setBusyUid(user.uid);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const nextIds = await addTournamentOrganizer(
        tournament.id,
        user.uid,
        tournament.organizerIds
      );
      setUsersById((prev) => ({ ...prev, [user.uid]: user }));
      onOrganizersChanged(nextIds);
      setStatusMsg(`Added ${user.displayName} as co-organizer.`);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to add co-organizer.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemoveUser = async (uid: string) => {
    setBusyUid(uid);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const nextIds = await removeTournamentOrganizer(
        tournament.id,
        tournament.ownerId,
        uid,
        tournament.organizerIds
      );
      const removedName = usersById[uid]?.displayName ?? uid;
      onOrganizersChanged(nextIds);
      setStatusMsg(`Removed ${removedName} from this tournament.`);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to remove co-organizer.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleAddByEmail = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = emailInput.trim();
    if (!trimmed) return;
    setBusyUid('email-lookup');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const found = await findUserByEmail(trimmed);
      if (!found) {
        setErrorMsg('No registered user found with that email.');
        return;
      }
      if (found.role === 'user') {
        setErrorMsg('User must have Organizer or Admin role first.');
        return;
      }
      if (assignedSet.has(found.uid)) {
        setStatusMsg(`${found.displayName} is already an organizer for this tournament.`);
        setEmailInput('');
        return;
      }
      const nextIds = await addTournamentOrganizer(
        tournament.id,
        found.uid,
        tournament.organizerIds
      );
      setUsersById((prev) => ({ ...prev, [found.uid]: found }));
      onOrganizersChanged(nextIds);
      setEmailInput('');
      setStatusMsg(`Added ${found.displayName} as co-organizer.`);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to add co-organizer.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
        >
          <span>{errorMsg}</span>
          {isAdmin && errorMsg.includes('Organizer or Admin role') && (
            <span className="ml-1.5">
              <Link to="/admin" className="font-bold underline">
                Open Admin Console
              </Link>
            </span>
          )}
        </div>
      )}

      {statusMsg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Current Host Team */}
      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold">
            <Users className="h-4 w-4 text-emerald-600" />
            Tournament Organizers ({teamIds.length})
          </h2>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Assigned co-organizers can manage categories, players, draws, and live scoring for this tournament.
        </p>

        {loadingUsers ? (
          <div className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
        ) : (
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
            {teamIds.map((uid) => {
              const user = usersById[uid];
              const isOwner = uid === tournament.ownerId;
              const displayName = user?.displayName || (isOwner ? 'Tournament Owner' : uid);
              return (
                <div
                  key={uid}
                  className="flex items-center justify-between gap-2 px-3.5 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-bold text-slate-900 dark:text-slate-100">
                        {displayName}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isOwner
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {isOwner ? 'Owner' : 'Co-Organizer'}
                      </span>
                      {user?.role === 'admin' && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                          <Shield className="h-2.5 w-2.5" /> Admin
                        </span>
                      )}
                    </div>
                    {user?.email && (
                      <div className="truncate text-[11px] text-slate-400">
                        {user.email}
                      </div>
                    )}
                  </div>

                  {!isOwner && (
                    <button
                      type="button"
                      disabled={busyUid !== null}
                      onClick={() => handleRemoveUser(uid)}
                      aria-label={`Remove ${displayName}`}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {busyUid === uid ? '...' : 'Remove'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Co-Organizer */}
      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="flex items-center gap-1.5 text-sm font-bold">
          <UserPlus className="h-4 w-4 text-emerald-600" />
          Add Co-Organizer
        </h3>

        {/* Quick pick from eligible organizer/admin directory */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter organizers by name or email..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {!loadingUsers && (
            <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
              {availableOrganizers.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  {eligibleUsers.length === 0
                    ? 'No other users with Organizer role found yet.'
                    : 'No matching unassigned organizers found.'}
                  {isAdmin && (
                    <div className="mt-1">
                      <Link
                        to="/admin"
                        className="font-semibold text-emerald-700 underline dark:text-emerald-400"
                      >
                        Promote users to Organizer in Admin Console
                      </Link>
                    </div>
                  )}
                </div>
              ) : (
                availableOrganizers.map((u) => (
                  <div
                    key={u.uid}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-bold text-slate-900 dark:text-slate-100">
                          {u.displayName}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {u.role}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {u.email}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyUid !== null}
                      onClick={() => handleAddUser(u)}
                      aria-label={`Add ${u.displayName}`}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-[11px] font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {busyUid === u.uid ? '...' : 'Add'}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Exact Email Fallback */}
        <form onSubmit={handleAddByEmail} className="space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="text-[11px] font-semibold text-slate-500">
            Or add directly by email
          </div>
          <div className="flex gap-2">
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="Co-organizer email..."
              className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={busyUid !== null}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Add Host
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
