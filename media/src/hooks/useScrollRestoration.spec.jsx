import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act, render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { useScrollRestoration } from './useScrollRestoration';

// jsdom has no layout, so the page's scroll offset is a plain value the test controls.
let offset = 0;
const root = document.documentElement;
beforeEach(() => {
  offset = 0;
  sessionStorage.clear();
  Object.defineProperty(root, 'scrollTop', { configurable: true, get: () => offset, set: v => { offset = v; } });
});
afterEach(() => { delete root.scrollTop; });

function List() {
  useScrollRestoration(true, []);
  return <p>Library</p>;
}

describe('useScrollRestoration', () => {
  it('saves the page scroll (reported on window) and restores it on Back', async () => {
    const router = createMemoryRouter([
      { path: '/library', element: <List /> },
      { path: '/library/:id', element: <p>Title</p> },
    ], { initialEntries: ['/library'] });
    render(<RouterProvider router={router} />);

    offset = 1200;
    act(() => { window.dispatchEvent(new Event('scroll')); });
    expect(sessionStorage.getItem('rs-scroll:path:/library')).toBe('1200');

    await act(() => router.navigate('/library/7'));
    offset = 0;
    await act(() => router.navigate(-1));
    expect(offset).toBe(1200);
  });
});

describe('useScrollRestoration while the list reloads', () => {
  it('puts the page back when it shrinks under the restored position, and does not save that clamp', async () => {
    const router = createMemoryRouter([
      { path: '/movies', element: <List /> },
      { path: '/library/:id', element: <p>Title</p> },
    ], { initialEntries: ['/movies'] });
    render(<RouterProvider router={router} />);
    offset = 3900;
    act(() => { window.dispatchEvent(new Event('scroll')); });
    await act(() => router.navigate('/library/7'));
    await act(() => router.navigate(-1));
    expect(offset).toBe(3900);
    // The list re-fetches its first page: the browser clamps the page to 882.
    offset = 882;
    act(() => { window.dispatchEvent(new Event('scroll')); });
    expect(offset).toBe(3900);
    expect(sessionStorage.getItem('rs-scroll:path:/movies')).toBe('3900');
    // Once the person scrolls, their position is saved again.
    act(() => { window.dispatchEvent(new Event('wheel')); });
    offset = 1000;
    act(() => { window.dispatchEvent(new Event('scroll')); });
    expect(sessionStorage.getItem('rs-scroll:path:/movies')).toBe('1000');
  });
});
