import { createHmac, timingSafeEqual } from 'node:crypto';

const TOKEN_PAYLOAD = 'wows-stream-v1';

/** Creates the bearer token placed in NEXT_PUBLIC_STREAM_TOKEN. */
export function createStreamToken(secret: string): string {
  const signature = createHmac('sha256', secret).update(TOKEN_PAYLOAD).digest('base64url');
  return `${TOKEN_PAYLOAD}.${signature}`;
}

/** Verifies a token without leaking signature validity through timing. */
export function isValidStreamToken(token: string | undefined, secret: string): boolean {
  if (!token || !secret) return false;
  const [payload, signature] = token.split('.');
  if (payload !== TOKEN_PAYLOAD || !signature) return false;

  const expected = Buffer.from(createHmac('sha256', secret).update(payload).digest('base64url'));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
