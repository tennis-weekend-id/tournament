import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    firebaseUser: null,
    role: 'user',
    isAdmin: false,
    isOrganizer: false,
    isConfigured: true,
  }),
}));

vi.mock('../../contexts/ThemeContext', () => ({
  useTheme: () => ({
    mode: 'light',
    cycleMode: vi.fn(),
  }),
}));

vi.mock('../../hooks/useVisibilityPause', () => ({
  useVisibilityPause: () => ({
    isActive: true,
    isIdlePaused: false,
    resume: vi.fn(),
  }),
}));

vi.mock('../../services/tournamentService', () => ({
  subscribeLiveMatches: (
    _tid: string | undefined,
    _onData: unknown,
    onError?: (err: Error) => void
  ) => {
    onError?.(
      new Error(
        'The query requires an index. You can create it here: https://console.firebase.google.com/v1/r/project/demo/firestore/indexes?create_composite=ClRwcm9qZWN0cy9kZW1vL2RhdGFiYXNlcy8oZGVmYXVsdCkvY29sbGVjdGlvbkdyb3Vwcy9saXZlTWF0Y2hlcy9pbmRleGVzL18QARoKCgZzdGF0dXMQARoNCgl1cGRhdGVkQXQQAhoMCghfX25hbWVfXxAC'
      )
    );
    return vi.fn();
  },
}));

import { AppShell } from '../../components/layout/AppShell';
import { LiveFeedPage } from '../LiveFeedPage';

describe('LiveFeedPage mobile layout with long error messages', () => {
  it('wraps long error URLs and keeps bottom navigation rendered inside overflow-x-clip shell', () => {
    const { container } = render(
      <MemoryRouter>
        <AppShell>
          <LiveFeedPage />
        </AppShell>
      </MemoryRouter>
    );

    const alert = screen.getByText(/Could not load live courts:/);
    expect(alert.className).toContain('wrap-anywhere');
    expect(alert.className).toContain('overflow-hidden');

    const shell = container.firstElementChild as HTMLElement;
    expect(shell.className).toContain('overflow-x-clip');

    const nav = container.querySelector('nav');
    expect(nav).not.toBeNull();
    expect(nav?.className).toContain('w-full');
    const navQueries = within(nav as HTMLElement);
    expect(navQueries.getByRole('link', { name: 'Live' })).toBeTruthy();
    expect(navQueries.getByRole('link', { name: 'Events' })).toBeTruthy();
    expect(navQueries.queryByRole('link', { name: 'Matches' })).toBeNull();
    expect(navQueries.queryByRole('link', { name: 'Host' })).toBeNull();
    expect(navQueries.queryByRole('link', { name: 'Admin' })).toBeNull();
  });
});
