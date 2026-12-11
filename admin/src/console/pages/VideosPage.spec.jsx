import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteMediaItem, getAdminVideos } from '../../api';
import { renderConsole } from '../testing';
import { VideosPage } from './VideosPage';

vi.mock('../../api', async original => ({
  ...(await original()),
  getAdminVideos: vi.fn(), deleteMediaItem: vi.fn(),
  getStorageLocations: vi.fn(async () => ({ items: [] })),
  getLibraries: vi.fn(async () => ({ items: [] })),
}));

const video = (id, title) => ({ id, title, performers: [], metadataSource: 'FILENAME', dateAdded: new Date().toISOString() });

describe('deleting titles', () => {
  beforeEach(() => {
    getAdminVideos.mockResolvedValue({ items: [video(1, 'Alpha'), video(2, 'Beta')], total: 2, counts: {} });
    deleteMediaItem.mockReset();
  });

  it('asks before deleting one title and does nothing on cancel', async () => {
    const user = userEvent.setup();
    renderConsole(<VideosPage />, { route: '/admin/videos' });
    await user.click(await screen.findByRole('button', { name: 'Delete Alpha' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    expect(deleteMediaItem).not.toHaveBeenCalled();
  });

  it('needs the word typed for several, and carries on past one that fails', async () => {
    deleteMediaItem.mockImplementation(async id => { if (id === 1) throw new Error('read-only disk'); });
    const user = userEvent.setup();
    renderConsole(<VideosPage />, { route: '/admin/videos' });
    await user.click(await screen.findByRole('checkbox', { name: 'Select all videos on this page' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    const go = within(dialog).getByRole('button', { name: 'Delete permanently' });
    expect(go).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(go);
    await waitFor(() => expect(deleteMediaItem).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('title selected', { exact: false })).toHaveTextContent('1 title selected');
  });
});

describe('selecting and sorting', () => {
  const all = Array.from({ length: 60 }, (_, i) => video(i + 1, `Title ${i + 1}`));
  beforeEach(() => {
    getAdminVideos.mockReset();
    getAdminVideos.mockImplementation(async ({ limit, offset }) => ({ items: all.slice(offset, offset + limit), total: all.length, counts: {} }));
  });

  it('selects titles beyond the page', async () => {
    const user = userEvent.setup();
    renderConsole(<VideosPage />, { route: '/admin/videos' });
    await user.click(await screen.findByRole('checkbox', { name: 'Select Title 1' }));
    await user.click(screen.getByRole('button', { name: 'Select all 60' }));
    expect(await screen.findByText('titles selected', { exact: false })).toHaveTextContent('60 titles selected');
    expect(screen.queryByRole('button', { name: 'Select all 60' })).toBeNull();
  });

  it('sorts from a column heading and reverses on the next click', async () => {
    const user = userEvent.setup();
    renderConsole(<VideosPage />, { route: '/admin/videos' });
    await user.click(await screen.findByRole('button', { name: 'Sort by Title' }));
    await waitFor(() => expect(getAdminVideos).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'title' })));
    await user.click(await screen.findByRole('button', { name: 'Sort by Title, currently ascending' }));
    await waitFor(() => expect(getAdminVideos).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'title_desc' })));
  });
});
