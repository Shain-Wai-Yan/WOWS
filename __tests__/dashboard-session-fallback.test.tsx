import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import DashboardPage from '../app/(root)/dashboard/page';

const { getCurrentSession } = vi.hoisted(() => ({ getCurrentSession: vi.fn() }));
vi.mock('@/lib/better-auth/session', () => ({ getCurrentSession }));
vi.mock('@/components/home/DashboardScreen', () => ({
  default: ({ isAuthenticated }: { isAuthenticated: boolean }) => (
    <p>{isAuthenticated ? 'Personal watchlist' : 'Public market movers'}</p>
  ),
}));

test('the public dashboard remains available during a failed session lookup', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    getCurrentSession.mockRejectedValueOnce(new Error('database unavailable'));
    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain('Account data is temporarily unavailable');
    expect(html).toContain('Public market movers');
    expect(html).not.toContain('Personal watchlist');
  } finally {
    log.mockRestore();
  }
});
