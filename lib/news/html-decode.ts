/**
 * Comprehensive HTML entity decoder for RSS and wire news feeds.
 * Decodes hexadecimal entities (e.g. &#x2018;, &#x2019;, &#x201C;, &#x201D;),
 * decimal entities (e.g. &#8217;, &#8220;, &#39;), and named HTML5 entities.
 */
export function decodeHtmlEntities(str?: string | null): string {
  if (!str) return '';
  return str
    // 1. Hexadecimal numeric entities e.g. &#x2018;
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, hex) => {
      try {
        const code = parseInt(hex, 16);
        return code ? String.fromCodePoint(code) : _;
      } catch {
        return _;
      }
    })
    // 2. Decimal numeric entities e.g. &#8217;
    .replace(/&#([0-9]{1,7});/g, (_, dec) => {
      try {
        const code = parseInt(dec, 10);
        return code ? String.fromCodePoint(code) : _;
      } catch {
        return _;
      }
    })
    // 3. Named entities (decode specific markup chars before general &amp;)
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rsquo;/g, '’')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&bull;/g, '•')
    .replace(/&copy;/g, '©')
    .replace(/&reg;/g, '®')
    .replace(/&trade;/g, '™')
    .replace(/&para;/g, '¶')
    .replace(/&cent;/g, '¢')
    .replace(/&pound;/g, '£')
    .replace(/&euro;/g, '€')
    .replace(/&yen;/g, '¥')
    .replace(/&amp;/g, '&');
}

const USELESS_HEADLINE_PATTERNS = [
  /^here['’]s the latest/i,
  /^live updates?:?$/i,
  /^breaking news:?$/i,
  /^update:?$/i,
  /^markets?:?$/i,
  /^oil:?$/i,
  /^watch:?$/i,
  /^watch now:?$/i,
  /^opinion:?$/i,
  /^editorial:?$/i,
  /^corrections?:?$/i,
  /^daily briefing:?$/i,
  /^top stories:?$/i,
  /^news alert:?$/i,
];

/**
 * Validates that a headline represents substantive editorial or market news,
 * rejecting single-word stubs, filler fragments, and feed boilerplate
 * while accepting legitimate concise headlines (e.g. "Fed cuts rates", "Oil surges 10%").
 */
export function isMeaningfulHeadline(raw?: string | null): boolean {
  if (!raw) return false;
  const clean = raw.trim();
  const words = clean.split(/\s+/).filter(Boolean);

  // Single-word headlines ("Oil", "Update", "Breaking", "Markets") are rejected
  if (words.length < 2) return false;

  // Minimum length check (8 characters accommodates "Fed cuts", "Oil +10%", etc.)
  if (clean.length < 8) return false;

  // Reject generic filler / stub patterns
  for (const pattern of USELESS_HEADLINE_PATTERNS) {
    if (pattern.test(clean)) return false;
  }

  // Must contain at least one substantial alphanumeric token
  const hasSubstantialToken = words.some((w) => /[a-zA-Z0-9]{2,}/.test(w));
  if (!hasSubstantialToken) return false;

  return true;
}
