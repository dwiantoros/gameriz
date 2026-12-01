import sanitizeHtml from 'sanitize-html';

// Article HTML comes from the TipTap editor in the browser. It is sanitized here on save, so
// everything stored in D1 (and rendered by the static build and fallback Worker) is safe.
export function cleanHtml(html: string): string {
  return sanitizeHtml(html, {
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
    allowedSchemesByTag: { img: ['https', 'http'] },
    // One <h1> per page: the article title. Headings inside the body start at h2.
    transformTags: { h1: 'h2', h5: 'h4', h6: 'h4' },
    exclusiveFilter: (frame) =>
      frame.tag === 'div' && !(frame.attribs['data-embed'] && /^(youtube|tiktok|instagram)$/.test(frame.attribs['data-embed'])),
  });
}
