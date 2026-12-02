import sanitizeHtml from 'sanitize-html';
import { safeEmbedUrl, safeHttpUrl, safeLinkUrl } from '@gameriz/shared';

// Article HTML comes from the TipTap editor in the browser (or from the AI writer/translator). It is sanitized
// here on save, so everything stored in D1 (and rendered by the static build and fallback Worker) is safe.
// The public site renders it again with renderArticleBody(), which re-checks embeds (defense in depth).
export function cleanHtml(html: string): string {
  return sanitizeHtml(String(html ?? '').slice(0, 1_000_000), {
    allowedTags: [
      'p', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 's', 'u', 'a', 'ul', 'ol', 'li', 'blockquote',
      'figure', 'figcaption', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'br', 'code', 'pre',
      'div', 'sup', 'sub', 'mark',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
      div: ['data-embed', 'data-url'],
      p: ['style'],
    },
    allowedStyles: { p: { 'text-align': [/^(left|right|center|justify)$/] } },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['https'] },
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    // One <h1> per page: the article title. Headings inside the body start at h2.
    transformTags: {
      h1: 'h2',
      h5: 'h4',
      h6: 'h4',
      a: (tagName, attribs) => {
        const href = attribs.href ?? '';
        const safe = /^(mailto|tel):/i.test(href) ? href : href.startsWith('#') ? href : safeLinkUrl(href);
        const out: Record<string, string> = {};
        if (safe) out.href = safe;
        if (attribs.title) out.title = attribs.title;
        // New tabs never get a handle on this page (reverse tabnabbing).
        if (attribs.target === '_blank') {
          out.target = '_blank';
          out.rel = 'noopener noreferrer';
        } else if (attribs.rel && /^[a-z ]+$/i.test(attribs.rel)) out.rel = attribs.rel;
        return { tagName, attribs: out };
      },
      img: (tagName, attribs) => {
        const out: Record<string, string> = { ...attribs, src: safeHttpUrl(attribs.src, { httpsOnly: true }) };
        for (const k of ['width', 'height']) if (out[k] && !/^\d{1,5}$/.test(out[k])) delete out[k];
        return { tagName, attribs: out };
      },
      div: (tagName, attribs) => {
        const provider = attribs['data-embed'] ?? '';
        const url = safeEmbedUrl(provider, (attribs['data-url'] ?? '').replace(/&amp;/g, '&'));
        const out: Record<string, string> = url ? { 'data-embed': provider, 'data-url': url } : {};
        return { tagName, attribs: out };
      },
    },
    exclusiveFilter: (frame) =>
      (frame.tag === 'div' && !frame.attribs['data-embed']) || (frame.tag === 'img' && !frame.attribs.src),
  });
}

/** Plain text field: trimmed, without control characters, capped. Rendered escaped by the site. */
export function cleanText(input: unknown, max = 500): string {
  // eslint-disable-next-line no-control-regex
  return String(input ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}
