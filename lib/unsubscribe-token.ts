import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signed tokens for the unsubscribe link in the daily digest.
 *
 * The link has to work from an email client with no session, so the token is
 * the only thing proving the request is legitimate. It must therefore be
 * unguessable: a bare user id in the URL would let anyone unsubscribe anyone
 * else by iterating ids.
 *
 * Signed with `BETTER_AUTH_SECRET` — no new secret to configure or rotate, and
 * it is already required for the app to boot.
 */

const SEPARATOR = '.';

function secret(): string {
  const value = process.env.BETTER_AUTH_SECRET;
  if (!value) throw new Error('BETTER_AUTH_SECRET is not set — cannot sign unsubscribe tokens');
  return value;
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

export function createUnsubscribeToken(userId: string): string {
  const payload = Buffer.from(userId, 'utf8').toString('base64url');
  return `${payload}${SEPARATOR}${sign(payload)}`;
}

/** Returns the user id, or null when the token is malformed or the signature does not match. */
export function verifyUnsubscribeToken(token: string | undefined | null): string | null {
  if (!token) return null;

  const [payload, signature] = token.split(SEPARATOR);
  if (!payload || !signature) return null;

  let expected: string;
  try {
    expected = sign(payload);
  } catch {
    return null;
  }

  const given = Buffer.from(signature);
  const want = Buffer.from(expected);

  // `timingSafeEqual` throws on a length mismatch, so that has to be checked
  // first — and checking it separately is safe, since the length of an HMAC
  // digest is not a secret.
  if (given.length !== want.length) return null;
  if (!timingSafeEqual(given, want)) return null;

  const userId = Buffer.from(payload, 'base64url').toString('utf8');
  return userId || null;
}
