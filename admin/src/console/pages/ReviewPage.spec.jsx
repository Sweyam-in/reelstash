import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../../api', () => ({
  artworkUrl: () => '', confirmReview: vi.fn(), dismissMatchSuggestion: vi.fn(), getMatchSuggestions: vi.fn(), getOverview: vi.fn(), getReviewQueue: vi.fn(),
  matchMediaProvider: vi.fn(), unmatchMediaProvider: vi.fn(), getLibraries: vi.fn(() => Promise.resolve({ items: [] })),
}));
import { dismissMatchSuggestion, getMatchSuggestions, getOverview, getReviewQueue, matchMediaProvider } from '../../api';
import { renderConsole } from '../testing';
import { ReviewPage, compareRows } from './ReviewPage';

const close = {
  mediaItemId: 7, fileName: 'metropolis.restored.2010.mkv', title: 'metropolis',
  candidates: [
    { provider: 'tmdb', externalId: '19', title: 'Metropolis', date: '1927-01-10', site: 'UFA', score: 87, dateMatch: false, siteMatch: false, performers: ['Brigitte Helm'] },
    { provider: 'tmdb', externalId: '20', title: 'The Complete Metropolis', date: '2010-02-12', score: 81, dateMatch: true },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  getMatchSuggestions.mockResolvedValue({ items: [close], total: 1 });
  getOverview.mockResolvedValue({ duplicateGroups: 2 });
  getReviewQueue.mockResolvedValue({ items: [] });
  matchMediaProvider.mockResolvedValue({});
  dismissMatchSuggestion.mockResolvedValue({});
});

describe('ReviewPage focus mode', () => {
  it('compares the file with the best candidate and confirms it with Enter', async () => {
    renderConsole(<ReviewPage />, { route: '/admin/review?lane=look' });
    const focus = await screen.findByRole('region', { name: /Matches for metropolis.restored.2010.mkv/ });
    expect(within(focus).getByText('Match · 1 of 1')).toBeInTheDocument();
    expect(within(focus).getByText('87%')).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(matchMediaProvider).toHaveBeenCalledWith(7, 'tmdb', '19'));
  });

  it('picks another candidate by its number', async () => {
    renderConsole(<ReviewPage />, { route: '/admin/review?lane=look' });
    await screen.findByRole('region', { name: /Matches for/ });
    await userEvent.keyboard('2');
    await waitFor(() => expect(matchMediaProvider).toHaveBeenCalledWith(7, 'tmdb', '20'));
  });

  it('marks which details agree', () => {
    const rows = compareRows(close, close.candidates[0]);
    expect(rows.find(r => r.k === 'Title').ok).toBe(true);
    expect(rows.find(r => r.k === 'Year').ok).toBe(false);
  });
});
