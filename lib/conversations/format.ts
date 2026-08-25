/**
 * Pure helpers for chat persistence: deriving a title and bounding what gets
 * stored.
 *
 * Import-free so `npm test` can reach it — the runner is
 * `node --experimental-strip-types`, which cannot resolve the `../../` alias. Same
 * constraint that shapes `lib/paper-trading/engine.ts` and `lib/csv.ts`.
 */

/** Titles are a sidebar row, not a headline. */
export const TITLE_MAX_LENGTH = 60;

/** How many messages of a single conversation are kept. */
export const MAX_STORED_MESSAGES = 100;

/**
 * Reasoning traces are the largest thing in a turn and the least worth keeping
 * whole — `reasoning_effort: 'high'` can produce more thinking than answer.
 * Enough survives to show what the model was weighing.
 */
export const MAX_STORED_THOUGHT = 4_000;

export interface StoredMessage {
  role: 'user' | 'assistant';
  content: string;
  thought?: string;
}

/**
 * A conversation's title, taken from whatever the user asked first.
 *
 * Cut on a word boundary where one is available: "How concentrated am I in
 * te…" reads worse than "How concentrated am I…", and the boundary is only
 * skipped when the break would land so early that the title says nothing.
 */
export function deriveTitle(firstUserMessage: string | undefined | null): string {
  if (typeof firstUserMessage !== 'string') return 'New conversation';

  const flat = firstUserMessage.replace(/\s+/g, ' ').trim();
  if (flat.length === 0) return 'New conversation';

  // Code points, not UTF-16 units — slicing mid-surrogate stores half an emoji.
  const points = [...flat];
  if (points.length <= TITLE_MAX_LENGTH) return flat;

  const cut = points.slice(0, TITLE_MAX_LENGTH).join('');
  const lastSpace = cut.lastIndexOf(' ');
  // Below halfway the "word" is longer than most titles — a URL, a ticker
  // soup — and breaking there would leave almost nothing.
  const body = lastSpace > TITLE_MAX_LENGTH / 2 ? cut.slice(0, lastSpace) : cut;

  return `${body.trimEnd()}…`;
}

/**
 * What actually gets written: the most recent messages, with oversized
 * reasoning traces trimmed.
 *
 * Keeps the *tail* rather than the head, because a conversation that outgrows
 * the cap is one where the recent exchange is the part still being read. Empty
 * assistant turns are dropped — a failed request leaves one behind, and
 * reloading into a blank bubble looks like data loss.
 */
export function boundMessages(
  messages: readonly StoredMessage[],
  options: { maxMessages?: number; maxThought?: number } = {},
): StoredMessage[] {
  const maxMessages = options.maxMessages ?? MAX_STORED_MESSAGES;
  const maxThought = options.maxThought ?? MAX_STORED_THOUGHT;

  return messages
    .filter((m) => typeof m?.content === 'string' && m.content.trim().length > 0)
    .slice(-maxMessages)
    .map((m) => {
      const bounded: StoredMessage = { role: m.role, content: m.content };
      if (m.thought && m.thought.trim().length > 0) {
        const points = [...m.thought];
        bounded.thought =
          points.length <= maxThought ? m.thought : `${points.slice(0, maxThought).join('')}…`;
      }
      return bounded;
    });
}
