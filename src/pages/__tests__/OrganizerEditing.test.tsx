import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { CategoryDoc, Tournament } from '../../types/tournament';

const authState = vi.hoisted(() => ({
  firebaseUser: { uid: 'u1' },
  isAdmin: false,
  isOrganizer: true,
}));

const serviceMocks = vi.hoisted(() => ({
  getTournament: vi.fn(),
  getCategoryDoc: vi.fn(),
  updateTournament: vi.fn(),
  updateCategoryConfig: vi.fn(),
  applyTournamentScoringDefaultsToCategories: vi.fn(),
  createCategory: vi.fn(),
  deleteTournament: vi.fn(),
  findUserByEmail: vi.fn(),
  listHostEligibleUsers: vi.fn(),
  getUsersByIds: vi.fn(),
  addTournamentOrganizer: vi.fn(),
  removeTournamentOrganizer: vi.fn(),
  updateMatchRules: vi.fn(),
  commitCategoryDraw: vi.fn(),
  deleteCategoryDraw: vi.fn(),
  startLiveMatch: vi.fn(),
  subscribeLiveMatches: vi.fn(() => vi.fn()),
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('../../services/tournamentService', () => ({
  getTournament: serviceMocks.getTournament,
  getCategoryDoc: serviceMocks.getCategoryDoc,
  updateTournament: serviceMocks.updateTournament,
  updateCategoryConfig: serviceMocks.updateCategoryConfig,
  applyTournamentScoringDefaultsToCategories: serviceMocks.applyTournamentScoringDefaultsToCategories,
  createCategory: serviceMocks.createCategory,
  deleteTournament: serviceMocks.deleteTournament,
  findUserByEmail: serviceMocks.findUserByEmail,
  listHostEligibleUsers: serviceMocks.listHostEligibleUsers,
  getUsersByIds: serviceMocks.getUsersByIds,
  addTournamentOrganizer: serviceMocks.addTournamentOrganizer,
  removeTournamentOrganizer: serviceMocks.removeTournamentOrganizer,
  updateMatchRules: serviceMocks.updateMatchRules,
  addOrUpdateCategoryEntry: vi.fn(),
  appendKnockoutMatches: vi.fn(),
  commitCategoryDraw: serviceMocks.commitCategoryDraw,
  deleteCategoryDraw: serviceMocks.deleteCategoryDraw,
  removeCategoryEntry: vi.fn(),
  startLiveMatch: serviceMocks.startLiveMatch,
  subscribeLiveMatches: serviceMocks.subscribeLiveMatches,
}));

import { OrganizerTournamentPage } from '../organizer/OrganizerTournamentPage';
import { CategoryManagePage } from '../organizer/CategoryManagePage';
import { TournamentDetailPage } from '../TournamentDetailPage';

const sampleTournament: Tournament = {
  id: 't1',
  title: 'Spring Classic',
  sport: 'tennis',
  venue: 'Metro Club',
  city: 'Jakarta',
  description: 'Weekend event',
  startDate: '2026-04-10',
  endDate: '2026-04-12',
  status: 'registration',
  visibility: 'public',
  ownerId: 'u1',
  organizerIds: ['u1'],
  courts: ['Court 1', 'Court 2'],
  categorySummaries: [
    {
      id: 'c1',
      name: "Men's Singles",
      division: 'mens_singles',
      format: 'pool_knockout',
      scoringMode: 'point',
      status: 'registration',
      entryCount: 2,
    },
  ],
  liveMatchCount: 0,
  createdAt: 1000,
  updatedAt: 1000,
};

const sampleCategory: CategoryDoc = {
  id: 'c1',
  tournamentId: 't1',
  name: "Men's Singles",
  status: 'registration',
  config: {
    format: 'pool_knockout',
    division: 'mens_singles',
    rules: {
      scoringMode: 'point',
      setsToWin: 1,
      gamesPerSet: 6,
      tiebreakEnabled: true,
      tiebreakAt: 6,
      tiebreakPoints: 7,
      noAd: false,
      deuceMode: 'unlimited',
      superTiebreakFinalSet: false,
    },
    poolCount: 2,
    advancePerPool: 2,
    thirdPlaceMatch: true,
  },
  entries: {},
  pools: [],
  matches: {},
  updatedAt: 1000,
};

describe('OrganizerTournamentPage & CategoryManagePage editing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.firebaseUser = { uid: 'u1' };
    authState.isAdmin = false;
    authState.isOrganizer = true;
    serviceMocks.getTournament.mockResolvedValue(sampleTournament);
    serviceMocks.getCategoryDoc.mockResolvedValue(sampleCategory);
    serviceMocks.updateTournament.mockResolvedValue(undefined);
    serviceMocks.updateCategoryConfig.mockResolvedValue(undefined);
    serviceMocks.applyTournamentScoringDefaultsToCategories.mockResolvedValue(undefined);
    serviceMocks.commitCategoryDraw.mockResolvedValue(undefined);
    serviceMocks.deleteCategoryDraw.mockResolvedValue(undefined);
    serviceMocks.startLiveMatch.mockResolvedValue(undefined);
    serviceMocks.listHostEligibleUsers.mockResolvedValue([]);
    serviceMocks.getUsersByIds.mockResolvedValue([]);
    serviceMocks.addTournamentOrganizer.mockResolvedValue(['u1']);
    serviceMocks.removeTournamentOrganizer.mockResolvedValue(['u1']);
    serviceMocks.updateMatchRules.mockResolvedValue(undefined);
  });

  it('allows editing tournament details and saving changes', async () => {
    render(
      <MemoryRouter initialEntries={['/host/tournament/t1']}>
        <Routes>
          <Route
            path="/host/tournament/:tournamentId"
            element={<OrganizerTournamentPage />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Spring Classic')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit tournament details' }));

    const titleInput = screen.getByDisplayValue('Spring Classic');
    const venueInput = screen.getByDisplayValue('Metro Club');
    const cityInput = screen.getByDisplayValue('Jakarta');

    fireEvent.change(titleInput, { target: { value: 'Autumn Classic' } });
    fireEvent.change(venueInput, { target: { value: 'Grand Arena' } });
    fireEvent.change(cityInput, { target: { value: 'Bandung' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(serviceMocks.updateTournament).toHaveBeenCalledWith(
        't1',
        expect.objectContaining({
          title: 'Autumn Classic',
          venue: 'Grand Arena',
          city: 'Bandung',
        })
      );
    });

    expect(await screen.findByText('Autumn Classic')).toBeTruthy();
    expect(screen.getByText(/Grand Arena, Bandung/)).toBeTruthy();
  });

  it('allows editing a created category from OrganizerTournamentPage', async () => {
    render(
      <MemoryRouter initialEntries={['/host/tournament/t1']}>
        <Routes>
          <Route
            path="/host/tournament/:tournamentId"
            element={<OrganizerTournamentPage />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("Men's Singles")).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: "Edit category Men's Singles" })
    );

    const catNameInput = await screen.findByLabelText('Category Name');
    fireEvent.change(catNameInput, { target: { value: 'Pro Men Singles' } });
    fireEvent.change(screen.getByLabelText('Match Scoring'), {
      target: { value: 'game' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save Category' }));

    await waitFor(() => {
      expect(serviceMocks.updateCategoryConfig).toHaveBeenCalledWith(
        't1',
        'c1',
        'Pro Men Singles',
        expect.objectContaining({
          rules: expect.objectContaining({ scoringMode: 'game' }),
        }),
        'registration'
      );
    });

    expect(await screen.findByText('Pro Men Singles')).toBeTruthy();
    expect(screen.getByText('Game-by-Game')).toBeTruthy();
  });

  it('allows editing category settings directly inside CategoryManagePage', async () => {
    render(
      <MemoryRouter initialEntries={['/host/tournament/t1/category/c1']}>
        <Routes>
          <Route
            path="/host/tournament/:tournamentId/category/:categoryId"
            element={<CategoryManagePage />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("Men's Singles")).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit category settings' }));

    const catNameInput = screen.getByLabelText('Category Name');
    fireEvent.change(catNameInput, { target: { value: 'Open Singles Elite' } });
    fireEvent.change(screen.getByLabelText('Draw Format'), {
      target: { value: 'knockout' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save Category' }));

    await waitFor(() => {
      expect(serviceMocks.updateCategoryConfig).toHaveBeenCalledWith(
        't1',
        'c1',
        'Open Singles Elite',
        expect.objectContaining({
          format: 'knockout',
          poolCount: 0,
          advancePerPool: 0,
        }),
        'registration'
      );
    });

    expect(await screen.findByText('Open Singles Elite')).toBeTruthy();
  });

  it('publishes a knockout draw, shows errors on failure, and supports deleting and redoing the draw', async () => {
    const knockoutCategory: CategoryDoc = {
      ...sampleCategory,
      config: {
        ...sampleCategory.config,
        format: 'knockout',
        poolCount: 0,
        advancePerPool: 0,
        thirdPlaceMatch: false,
      },
      entries: {
        p1: { id: 'p1', name: 'Alice', status: 'approved', createdAt: 1 },
        p2: { id: 'p2', name: 'Bob', status: 'approved', createdAt: 2 },
        p3: { id: 'p3', name: 'Cara', status: 'approved', createdAt: 3 },
        p4: { id: 'p4', name: 'Dan', status: 'approved', createdAt: 4 },
      },
    };
    serviceMocks.getCategoryDoc.mockResolvedValue(knockoutCategory);
    serviceMocks.commitCategoryDraw.mockRejectedValueOnce(new Error('Permission denied'));

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <MemoryRouter initialEntries={['/host/tournament/t1/category/c1']}>
        <Routes>
          <Route
            path="/host/tournament/:tournamentId/category/:categoryId"
            element={<CategoryManagePage />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("Men's Singles")).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Draw / Pools' }));
    fireEvent.click(screen.getByRole('button', { name: 'Randomize Draw Preview' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publish Draw' }));

    const alertEl = await screen.findByRole('alert');
    expect(alertEl.textContent).toContain('Permission denied');

    fireEvent.click(screen.getByRole('button', { name: 'Publish Draw' }));

    await waitFor(() => {
      expect(serviceMocks.commitCategoryDraw).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByText('Draw published! You can now assign courts and start live scoring.')
    ).toBeTruthy();
    expect(screen.getByText('3 matches in draw')).toBeTruthy();

    // Redo Draw deletes existing draw and opens a fresh preview
    fireEvent.click(screen.getByRole('button', { name: 'Redo Draw' }));
    await waitFor(() => {
      expect(serviceMocks.deleteCategoryDraw).toHaveBeenCalledWith(
        't1',
        'c1',
        'registration'
      );
    });
    expect(await screen.findByText('Preview (Not Published Yet)')).toBeTruthy();

    // Publish again, then Delete Draw completely
    fireEvent.click(screen.getByRole('button', { name: 'Publish Draw' }));
    expect(await screen.findByText('3 matches in draw')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Draw' }));
    await waitFor(() => {
      expect(serviceMocks.deleteCategoryDraw).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByText('Draw deleted. You can now edit players or generate a new draw.')
    ).toBeTruthy();
    expect(screen.queryByText('Published Draw')).toBeNull();

    confirmSpy.mockRestore();
  });

  it('restricts organizers from editing another organizer tournament while allowing admins', async () => {
    authState.firebaseUser = { uid: 'other-org' };
    authState.isAdmin = false;
    authState.isOrganizer = true;

    const { unmount } = render(
      <MemoryRouter initialEntries={['/host/tournament/t1']}>
        <Routes>
          <Route
            path="/host/tournament/:tournamentId"
            element={<OrganizerTournamentPage />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(
      await screen.findByText('You can only modify tournaments you created or co-host.')
    ).toBeTruthy();
    unmount();

    authState.isAdmin = true;
    render(
      <MemoryRouter initialEntries={['/host/tournament/t1']}>
        <Routes>
          <Route
            path="/host/tournament/:tournamentId"
            element={<OrganizerTournamentPage />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Spring Classic')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit tournament details' })).toBeTruthy();
  });

  it('does not allow players to self-register on TournamentDetailPage', async () => {
    authState.firebaseUser = { uid: 'basic-user' };
    authState.isAdmin = false;
    authState.isOrganizer = false;

    render(
      <MemoryRouter initialEntries={['/tournaments/t1']}>
        <Routes>
          <Route
            path="/tournaments/:tournamentId"
            element={<TournamentDetailPage />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Spring Classic')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Players \(0\)/ }));

    expect(
      await screen.findByText('Participants are managed by the tournament organizer.')
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Join Category' })).toBeNull();
    expect(screen.queryByText(/Register for/)).toBeNull();
  });

  it('shows Start Live without a Call button and launches the scorer on click', async () => {
    const categoryWithMatch: CategoryDoc = {
      ...sampleCategory,
      status: 'knockout',
      matches: {
        m1: {
          id: 'm1',
          stage: 'knockout',
          round: 1,
          roundLabel: 'Final',
          slot: 1,
          p1Id: 'p1',
          p2Id: 'p2',
          p1Name: 'Alice',
          p2Name: 'Bob',
          status: 'scheduled',
          sets: [],
          updatedAt: 1000,
        },
      },
    };
    serviceMocks.getCategoryDoc.mockResolvedValue(categoryWithMatch);

    render(
      <MemoryRouter initialEntries={['/host/tournament/t1/category/c1']}>
        <Routes>
          <Route
            path="/host/tournament/:tournamentId/category/:categoryId"
            element={<CategoryManagePage />}
          />
          <Route
            path="/host/score/:tournamentId/:categoryId/:matchId"
            element={<div>Live Scorer Route</div>}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("Men's Singles")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Matches \(1\)/ }));

    expect(screen.queryByRole('button', { name: 'Call' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start Live' }));

    await waitFor(() => {
      expect(serviceMocks.startLiveMatch).toHaveBeenCalledWith(
        sampleTournament,
        categoryWithMatch,
        categoryWithMatch.matches.m1,
        'Court 1',
        'live'
      );
    });
    expect(await screen.findByText('Live Scorer Route')).toBeTruthy();
  });

  it('manages co-organizers inside the Organizers tab on OrganizerTournamentPage', async () => {
    serviceMocks.listHostEligibleUsers.mockResolvedValue([
      {
        uid: 'u1',
        displayName: 'Owner Andi',
        email: 'andi@club.test',
        role: 'organizer',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        uid: 'u2',
        displayName: 'CoHost Budi',
        email: 'budi@club.test',
        role: 'organizer',
        createdAt: 1,
        updatedAt: 1,
      },
    ]);
    serviceMocks.addTournamentOrganizer.mockResolvedValue(['u1', 'u2']);
    serviceMocks.removeTournamentOrganizer.mockResolvedValue(['u1']);

    render(
      <MemoryRouter initialEntries={['/host/tournament/t1']}>
        <Routes>
          <Route
            path="/host/tournament/:tournamentId"
            element={<OrganizerTournamentPage />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Spring Classic')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Organizers \(1\)/ }));

    expect(await screen.findByText('Owner Andi')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove Owner Andi' })).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: 'Add CoHost Budi' }));

    await waitFor(() => {
      expect(serviceMocks.addTournamentOrganizer).toHaveBeenCalledWith('t1', 'u2', ['u1']);
    });
    expect(await screen.findByText('Added CoHost Budi as co-organizer.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Organizers \(2\)/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove CoHost Budi' }));
    await waitFor(() => {
      expect(serviceMocks.removeTournamentOrganizer).toHaveBeenCalledWith('t1', 'u1', 'u2', ['u1', 'u2']);
    });
    expect(await screen.findByText('Removed CoHost Budi from this tournament.')).toBeTruthy();
  });

  it('supports Golden Point toggle, Finals preset override, and per-match rule override', async () => {
    const categoryWithMatches: CategoryDoc = {
      ...sampleCategory,
      status: 'knockout',
      matches: {
        m1: {
          id: 'm1',
          stage: 'knockout',
          round: 1,
          roundLabel: 'Semifinals',
          slot: 1,
          p1Id: 'p1',
          p2Id: 'p2',
          p1Name: 'Alice',
          p2Name: 'Bob',
          status: 'scheduled',
          sets: [],
          updatedAt: 1000,
        },
        m2: {
          id: 'm2',
          stage: 'knockout',
          round: 2,
          roundLabel: 'Final',
          slot: 1,
          p1Id: null,
          p2Id: null,
          p1Name: 'TBD',
          p2Name: 'TBD',
          status: 'scheduled',
          sets: [],
          updatedAt: 1000,
        },
      },
    };
    serviceMocks.getCategoryDoc.mockResolvedValue(categoryWithMatches);

    render(
      <MemoryRouter initialEntries={['/host/tournament/t1/category/c1']}>
        <Routes>
          <Route
            path="/host/tournament/:tournamentId/category/:categoryId"
            element={<CategoryManagePage />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("Men's Singles")).toBeTruthy();

    // Edit category to enable Golden Point and Finals override
    fireEvent.click(screen.getByRole('button', { name: 'Edit category settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Golden Point' }));
    fireEvent.click(screen.getByLabelText('Use different scoring preset for Finals'));
    fireEvent.click(screen.getByRole('button', { name: 'Save Category' }));

    await waitFor(() => {
      expect(serviceMocks.updateCategoryConfig).toHaveBeenCalledWith(
        't1',
        'c1',
        "Men's Singles",
        expect.objectContaining({
          rules: expect.objectContaining({ noAd: true, deuceMode: 'golden_point' }),
          finalRules: expect.objectContaining({ setsToWin: 2, noAd: false }),
          finalRulesScope: 'final_only',
        }),
        'knockout'
      );
    });

    // Switch to Matches tab: Final shows Finals Rule, Semifinals can be overridden dynamically
    fireEvent.click(screen.getByRole('button', { name: /Matches \(2\)/ }));
    expect(screen.getByText('Finals Rule')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'Adjust rules for Semifinals Alice vs Bob' })
    );
    fireEvent.change(screen.getByLabelText('Match Preset'), {
      target: { value: 'short_set_4' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Match Rules' }));

    await waitFor(() => {
      expect(serviceMocks.updateMatchRules).toHaveBeenCalledWith(
        't1',
        'c1',
        'm1',
        expect.objectContaining({ gamesPerSet: 4, noAd: true, tiebreakPoints: 5 })
      );
    });
    expect(await screen.findByText('Custom Match')).toBeTruthy();
  });

  it('allows configuring tournament-level R32–QF & Semis/Finals scoring and applying to existing categories', async () => {
    render(
      <MemoryRouter initialEntries={['/host/tournament/t1']}>
        <Routes>
          <Route
            path="/host/tournament/:tournamentId"
            element={<OrganizerTournamentPage />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Spring Classic')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit tournament details' }));

    fireEvent.click(
      screen.getByLabelText('Set tournament scoring preset (Pool & R32–Quarterfinals)')
    );
    fireEvent.change(screen.getByLabelText('Games / Set'), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByRole('button', { name: '1x Deuce' }));
    fireEvent.click(screen.getByRole('button', { name: 'No Tiebreak (First to 5)' }));

    fireEvent.click(
      screen.getByLabelText('Use different scoring preset for Semis / Finals')
    );
    fireEvent.change(screen.getByLabelText('Apply Finals Rules To'), {
      target: { value: 'semis_and_final' },
    });
    fireEvent.click(
      screen.getByLabelText('Apply these scoring rules to all existing categories (1)')
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(serviceMocks.updateTournament).toHaveBeenCalledWith(
        't1',
        expect.objectContaining({
          defaultRules: expect.objectContaining({
            gamesPerSet: 5,
            deuceMode: 'once',
            tiebreakEnabled: false,
          }),
          defaultFinalRules: expect.objectContaining({
            setsToWin: 2,
          }),
          defaultFinalRulesScope: 'semis_and_final',
        })
      );
      expect(
        serviceMocks.applyTournamentScoringDefaultsToCategories
      ).toHaveBeenCalledWith(
        't1',
        expect.objectContaining({
          gamesPerSet: 5,
          deuceMode: 'once',
          tiebreakEnabled: false,
        }),
        expect.objectContaining({ setsToWin: 2 }),
        'semis_and_final'
      );
    });
  });
});
