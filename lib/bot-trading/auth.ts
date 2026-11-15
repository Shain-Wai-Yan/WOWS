import { timingSafeEqual } from 'node:crypto';

/** Shared by Next routes and the standalone worker; no trading-engine imports. */
export function verifyBotAuth(request: Pick<Request, 'headers'>, secret = process.env.BOT_API_KEY): boolean {
  if (!secret) return false;
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return false;
  const provided = Buffer.from(header.slice(7).trim(), 'utf8');
  const expected = Buffer.from(secret, 'utf8');
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}
