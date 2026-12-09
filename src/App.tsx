import { lazy, Suspense, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthPage } from './pages/AuthPage';
import { LiveFeedPage } from './pages/LiveFeedPage';
import { MyMatchesPage } from './pages/MyMatchesPage';
import { TournamentDetailPage } from './pages/TournamentDetailPage';
import { TournamentsPage } from './pages/TournamentsPage';

// Lazy-load Host & Admin chunks so spectators stay ultra-lightweight
const OrganizerDashboardPage = lazy(() =>
  import('./pages/organizer/OrganizerDashboardPage').then((m) => ({
    default: m.OrganizerDashboardPage,
  }))
);
const OrganizerTournamentPage = lazy(() =>
  import('./pages/organizer/OrganizerTournamentPage').then((m) => ({
    default: m.OrganizerTournamentPage,
  }))
);
const CategoryManagePage = lazy(() =>
  import('./pages/organizer/CategoryManagePage').then((m) => ({
    default: m.CategoryManagePage,
  }))
);
const LiveScorerPage = lazy(() =>
  import('./pages/organizer/LiveScorerPage').then((m) => ({
    default: m.LiveScorerPage,
  }))
);
const AdminPage = lazy(() =>
  import('./pages/admin/AdminPage').then((m) => ({ default: m.AdminPage }))
);

function RouteFallback() {
  return (
    <div className="h-44 animate-pulse rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
  );
}

function RequireRole({
  allow,
  children,
}: {
  allow: 'organizer' | 'admin';
  children: ReactNode;
}) {
  const { loading, isAdmin, isOrganizer } = useAuth();
  if (loading) return <RouteFallback />;
  if (allow === 'admin' && !isAdmin) return <Navigate to="/" replace />;
  if (allow === 'organizer' && !isOrganizer) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <HashRouter>
          <AppShell>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<LiveFeedPage />} />
                <Route path="/tournaments" element={<TournamentsPage />} />
                <Route
                  path="/tournaments/:tournamentId"
                  element={<TournamentDetailPage />}
                />
                <Route path="/my-matches" element={<MyMatchesPage />} />
                <Route path="/auth" element={<AuthPage />} />

                <Route
                  path="/host"
                  element={
                    <RequireRole allow="organizer">
                      <OrganizerDashboardPage />
                    </RequireRole>
                  }
                />
                <Route
                  path="/host/tournament/:tournamentId"
                  element={
                    <RequireRole allow="organizer">
                      <OrganizerTournamentPage />
                    </RequireRole>
                  }
                />
                <Route
                  path="/host/tournament/:tournamentId/category/:categoryId"
                  element={
                    <RequireRole allow="organizer">
                      <CategoryManagePage />
                    </RequireRole>
                  }
                />
                <Route
                  path="/host/score/:tournamentId/:categoryId/:matchId"
                  element={
                    <RequireRole allow="organizer">
                      <LiveScorerPage />
                    </RequireRole>
                  }
                />

                <Route
                  path="/admin"
                  element={
                    <RequireRole allow="admin">
                      <AdminPage />
                    </RequireRole>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </AppShell>
        </HashRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
