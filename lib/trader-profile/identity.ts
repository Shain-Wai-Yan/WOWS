import { randomBytes } from 'node:crypto';

export const PUBLIC_TRADER_ID_PATTERN = /^trd_[a-z2-7]{16}$/;

export function createPublicTraderId(bytes: () => Buffer = () => randomBytes(10)): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
  const source = bytes();
  let bits = 0;
  let value = 0;
  let encoded = '';
  for (const byte of source) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      encoded += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) encoded += alphabet[(value << (5 - bits)) & 31];
  return `trd_${encoded.slice(0, 16)}`;
}

export function normalizePublicTraderId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase().replace(/^trd-/, 'trd_');
  return PUBLIC_TRADER_ID_PATTERN.test(normalized) ? normalized : null;
}
