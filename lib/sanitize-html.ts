import sanitize from 'sanitize-html';

/**
 * Parser-based sanitizer for HTML coming from Strapi or an LLM.
 *
 * Inline styles are intentionally not accepted. Even when CSS does not execute
 * JavaScript, properties such as `position: fixed` and a high `z-index` let
 * untrusted content cover the application with a convincing fake interface.
 */
const ALLOWED_TAGS = [
  'a',
  'b',
  'blockquote',
  'br',
  'caption',
  'code',
  'div',
  'em',
  'figcaption',
  'figure',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'li',
  'ol',
  'p',
  'pre',
  's',
  'span',
  'strike',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'u',
  'ul',
] as const;

const STRAPI_BASE = (process.env.NEXT_PUBLIC_STRAPI_API_URL || 'https://api.shainwaiyan.com/api')
  .replace(/\/api\/?$/, '');

export interface SanitizeHtmlOptions {
  /**
   * Article bodies may contain editorial images. Email/LLM content defaults to
   * false so it cannot add an invisible third-party tracking request.
   */
  allowImages?: boolean;
}

function transformHref(attribs: sanitize.Attributes): sanitize.Tag {
  const href = attribs.href?.trim();
  const next: sanitize.Attributes = {};

  if (href && !href.startsWith('//')) {
    next.href = href;
    if (/^https?:\/\//i.test(href)) {
      next.target = '_blank';
      next.rel = 'noopener noreferrer';
    }
  }

  if (attribs.title) next.title = attribs.title;
  return { tagName: 'a', attribs: next };
}

function transformImage(attribs: sanitize.Attributes): sanitize.Tag {
  let src = attribs.src?.trim();
  if (src?.startsWith('/uploads/')) src = `${STRAPI_BASE}${src}`;

  const next: sanitize.Attributes = {
    loading: 'lazy',
    decoding: 'async',
    referrerpolicy: 'no-referrer',
  };

  if (src && !src.startsWith('//')) next.src = src;
  if (attribs.alt) next.alt = attribs.alt;
  if (/^\d{1,5}$/.test(attribs.width ?? '')) next.width = attribs.width;
  if (/^\d{1,5}$/.test(attribs.height ?? '')) next.height = attribs.height;

  return { tagName: 'img', attribs: next };
}

export function sanitizeHtml(input: string, options: SanitizeHtmlOptions = {}): string {
  const allowedTags = options.allowImages ? [...ALLOWED_TAGS, 'img'] : [...ALLOWED_TAGS];

  return sanitize(input, {
    allowedTags,
    allowedAttributes: {
      '*': ['title', 'dir'],
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height', 'loading', 'decoding', 'referrerpolicy'],
      td: ['colspan', 'rowspan', 'align', 'valign'],
      th: ['colspan', 'rowspan', 'scope', 'align', 'valign'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: {
      a: ['http', 'https', 'mailto', 'tel'],
      img: ['http', 'https'],
    },
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript'],
    transformTags: {
      a: (_tagName, attribs) => transformHref(attribs),
      ...(options.allowImages
        ? { img: (_tagName: string, attribs: sanitize.Attributes) => transformImage(attribs) }
        : {}),
    },
  });
}
