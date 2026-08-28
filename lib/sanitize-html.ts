/**
 * Small, dependency-free sanitizer for HTML coming from the CMS or an LLM.
 *
 * This is intentionally an allowlist. It is not a general-purpose HTML
 * renderer: only the elements and attributes used by WOWS article/email
 * templates survive, and links are restricted to http(s).
 */
const ALLOWED_TAGS = new Set(['a', 'br', 'div', 'h3', 'li', 'ol', 'p', 'span', 'strong', 'ul']);
const ALLOWED_ATTRIBUTES = new Set(['class', 'style']);

export function sanitizeHtml(input: string): string {
  return input
    .replace(/<!--[\s\S]*?-->/g, '')
    // Disallowed container elements can carry executable text between their
    // tags. Remove the complete container before applying the tag allowlist;
    // stripping only `<script>` would leave `alert(1)` in the rendered output.
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|template)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(\/?)\s*([a-z0-9]+)([^>]*)>/gi, (_match, closing: string, rawTag: string, rawAttributes: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) return '';
      if (closing) return '</' + tag + '>';
      if (tag === 'br') return '<br>';

      const attributes: string[] = [];
      rawAttributes.replace(
        /([a-zA-Z:-]+)\s*=\s*(['"])(.*?)\2/gs,
        (_attributeMatch, rawName: string, _quote: string, rawValue: string) => {
          const name = rawName.toLowerCase();
          const value = rawValue.trim();
          if (ALLOWED_ATTRIBUTES.has(name)) {
            if (name === 'style' && /(url\s*\(|expression\s*\(|javascript:)/i.test(value)) return rawValue;
            attributes.push(name + '="' + value.replace(/"/g, '&quot;') + '"');
          } else if (name === 'href' && /^https?:\/\//i.test(value)) {
            attributes.push('href="' + value.replace(/"/g, '&quot;') + '"');
            attributes.push('target="_blank"');
            attributes.push('rel="noopener noreferrer"');
          }
          return rawValue;
        },
      );

      return attributes.length > 0 ? '<' + tag + ' ' + attributes.join(' ') + '>' : '<' + tag + '>';
    });
}
