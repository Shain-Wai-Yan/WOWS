import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import DashboardPage, { revalidate } from '../app/(root)/dashboard/page';

const { getCurrentSession } = vi.hoisted(() => ({ getCurrentSession: vi.fn() }));
vi.mock('@/lib/better-auth/session', () => ({ getCurrentSession }));
vi.mock('@/components/home/DashboardScreen', () => ({
  default: ({ isAuthenticated }: { isAuthenticated: boolean }) => (
    <p>{isAuthenticated ? 'Personal watchlist' : 'Public market movers'}</p>
  ),
}));

test('the public dashboard ISR shell renders public market movers without server session lookup', () => {
  expect(revalidate).toBe(300);
  getCurrentSession.mockRejectedValueOnce(new Error('database unavailable'));
  const html = renderToStaticMarkup(<DashboardPage />);
  expect(getCurrentSession).not.toHaveBeenCalled();
  expect(html).toContain('Public market movers');
  expect(html).not.toContain('Personal watchlist');
});
