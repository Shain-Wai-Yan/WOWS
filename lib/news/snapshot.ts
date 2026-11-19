import type { MarketStory } from './types.ts';
import { decodeNewsPayload } from './snapshot-codec.ts';

/** Validate stored data before the public read path filters/maps it. */
export function parseStoredStories(value: unknown): MarketStory[] | null {
  try {
    const stories: unknown = typeof value === 'string' ? JSON.parse(decodeNewsPayload(value)) : value;
    if (!Array.isArray(stories) || stories.length > 1000) return null;
    if (!stories.every((story) => story && typeof story === 'object'
      && typeof story.id === 'string' && typeof story.headline === 'string'
      && typeof story.summary === 'string' && typeof story.category === 'string'
      && typeof story.importance === 'string' && typeof story.primaryAuthority === 'string'
      && Number.isFinite(story.lastUpdatedAt)
      && Array.isArray(story.tickers) && story.tickers.every((t: unknown) => typeof t === 'string')
      && Array.isArray(story.macroAssets) && story.macroAssets.every((t: unknown) => typeof t === 'string')
      && Array.isArray(story.sources) && story.sources.every((source: { name?: unknown; url?: unknown } | null) => source
        && typeof source.name === 'string' && typeof source.url === 'string'))) return null;
    return stories as MarketStory[];
  } catch { return null; }
}
