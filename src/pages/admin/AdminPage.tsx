import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Database, Search, ShieldCheck, Trash2, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteTournament,
  findUserByEmail,
  listOrganizerTournaments,
  listUsersDirectory,
  updateUserRole,
} from '../../services/tournamentService';
import type { Tournament, UserProfile, UserRole } from '../../types/tournament';

export function AdminPage() {
  const { firebaseUser } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [searchEmail, setSearchEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [u, t] = await Promise.all([
        listUsersDirectory(),
        listOrganizerTournaments(firebaseUser.uid, true),
      ]);
      setUsers(u);
      setTournaments(t);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [firebaseUser]);

  const handleSearchEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!searchEmail.trim()) {
      load();
      return;
    }
    setMsg(null);
    const found = await findUserByEmail(searchEmail);
    if (!found) {
      setMsg('No user found with that email.');
      return;
    }
    setUsers([found]);
  };

  const handleRoleChange = async (uid: string, nextRole: UserRole) => {
    if (uid === firebaseUser?.uid && nextRole !== 'admin') {
      setMsg('You cannot demote your own active Admin account here.');
      return;
    }
    await updateUserRole(uid, nextRole);
    setUsers((prev) =>
      prev.map((u) => (u.uid === uid ? { ...u, role: nextRole } : u))
    );
    setMsg('User role updated.');
  };

  const handleDeleteTournament = async (t: Tournament) => {
    if (!window.confirm(`Delete "${t.title}" permanently?`)) return;
    await deleteTournament(t.id);
    setTournaments((prev) => prev.filter((item) => item.id !== t.id));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Admin Console</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage organizers, platform tournaments &amp; Spark plan telemetry.
          </p>
        </div>
      </div>

      {/* Spark Plan Health Summary */}
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs dark:border-emerald-800/70 dark:bg-emerald-950/25">
        <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
          <Database className="h-4 w-4" />
          Firebase Spark Plan Guardrails Active
        </div>
        <ul className="mt-2 space-y-1 text-slate-700 dark:text-slate-300">
          <li>• Single-doc category draws (1 read per category view)</li>
          <li>• Ephemeral ~400 B liveMatches docs (auto-deleted on match end)</li>
          <li>• Auto-paused listeners when mobile tabs are backgrounded</li>
          <li>• App v{__APP_VERSION__} · Persistent IndexedDB local cache enabled</li>
        </ul>
      </div>

      {/* User Role Management */}
      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-bold">
            <Users className="h-4 w-4 text-emerald-600" />
            Organizer &amp; User Roles
          </h2>
          <button
            type="button"
            onClick={() => {
              setSearchEmail('');
              load();
            }}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400"
          >
            Show All
          </button>
        </div>

        <form onSubmit={handleSearchEmail} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              value={searchEmail}
              onChange={(e) => setSearchEmail(e.target.value)}
              placeholder="Lookup user by email..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            className="min-h-[40px] rounded-xl bg-slate-900 px-3 text-xs font-bold text-white dark:bg-emerald-600"
          >
            Find
          </button>
        </form>

        {msg && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {msg}
          </p>
        )}

        {loading ? (
          <div className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.map((u) => (
              <div
                key={u.uid}
                className="flex items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-slate-900 dark:text-slate-100">
                    {u.displayName}
                  </div>
                  <div className="truncate text-[11px] text-slate-400">{u.email}</div>
                </div>
                <select
                  value={u.role}
                  onChange={(e) => handleRoleChange(u.uid, e.target.value as UserRole)}
                  className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="user">User</option>
                  <option value="organizer">Organizer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* All Tournaments Oversight */}
      <div className="space-y-2.5 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold">All Tournaments ({tournaments.length})</h2>
        {tournaments.map((t) => (
          <div
            key={t.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2.5 text-xs dark:border-slate-800"
          >
            <Link to={`/host/tournament/${t.id}`} className="min-w-0 flex-1">
              <div className="truncate font-bold">{t.title}</div>
              <div className="text-[11px] text-slate-400">
                {t.status} · {t.startDate}
              </div>
            </Link>
            <button
              type="button"
              onClick={() => handleDeleteTournament(t)}
              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
              title="Delete tournament"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
