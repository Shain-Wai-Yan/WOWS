/**
 * A minimal RFC 4180 CSV writer.
 *
 * Import-free on purpose. `npm test` runs under `node --experimental-strip-types`,
 * which cannot resolve the `../` alias, so anything with an aliased import is
 * untestable — and quoting rules are exactly the kind of thing that should be
 * pinned by tests rather than eyeballed. Same reasoning as
 * `lib/paper-trading/engine.ts`.
 */

/**
 * Excel on Windows assumes the system codepage for a CSV with no byte-order
 * mark, so a note containing a curly quote or an emoji arrives as mojibake.
 * Prepended by the download path, not by `toCsv`, so the pure function stays a
 * pure function.
 */
export const UTF8_BOM = '﻿';

/** Characters that force a field to be quoted. */
const NEEDS_QUOTES = /[",\r\n]/;

/**
 * One CSV field. Null and undefined become empty rather than the strings
 * "null" and "undefined", which is what `String()` would give.
 *
 * Deliberately does *not* neutralise spreadsheet formula injection (a field
 * starting with `=`, `+`, `-` or `@`). The only text here a user did not type
 * themselves is their own trade data, so the sole person reachable by such a
 * payload is its author — while notes legitimately starting with `-` ("-5%
 * stop hit") are common, and prefixing them with an apostrophe would corrupt
 * real data to defend against nothing. Revisit if an export ever carries text
 * written by someone other than the person downloading it.
 */
export function csvField(value: unknown): string {
  if (value === null || value === undefined) return '';

  const text = String(value);
  // Surrounding whitespace is quoted too: it survives RFC 4180 unquoted, but
  // enough parsers trim it that keeping it is worth two characters.
  if (!NEEDS_QUOTES.test(text) && text.trim() === text) return text;

  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * A full CSV document, CRLF-terminated as the spec requires.
 *
 * Rows are positional; keeping them aligned with `headers` is the caller's job.
 */
export function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvField).join(','));
  return `${lines.join('\r\n')}\r\n`;
}
