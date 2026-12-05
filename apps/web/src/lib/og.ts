import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

// Open Graph images with the article title, generated at build time (no Worker CPU used).
// They make links look good when shared on WhatsApp, Facebook, Discord, and X.
// Look: a game HUD — neon grid floor, corner brackets, slanted kicker tag, XP bar, and the logo mark glowing on the right.

function font(pkg: string, file: string): Buffer {
  for (const dir of [join(process.cwd(), 'node_modules'), join(process.cwd(), '..', '..', 'node_modules')]) {
    const p = join(dir, '@fontsource', pkg, 'files', file);
    if (existsSync(p)) return readFileSync(p);
  }
  throw new Error(`Font ${file} tidak ditemukan. Jalankan npm install.`);
}

type Font = { name: string; data: Buffer; weight: 400 | 700 | 800; style: 'normal' | 'italic' };
let fonts: Font[] | null = null;
const getFonts = () =>
  (fonts ??= [
    { name: 'Inter', data: font('inter', 'inter-latin-600-normal.woff'), weight: 400, style: 'normal' },
    { name: 'Inter', data: font('inter', 'inter-latin-800-normal.woff'), weight: 800, style: 'normal' },
    { name: 'Display', data: font('barlow-condensed', 'barlow-condensed-latin-700-normal.woff'), weight: 700, style: 'normal' },
    { name: 'Display', data: font('barlow-condensed', 'barlow-condensed-latin-800-italic.woff'), weight: 800, style: 'italic' },
  ]);

type El = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown): El => ({ type, props: { style, children } });
const img = (svg: string, style: Record<string, unknown>): El => ({
  type: 'img',
  props: { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`, style },
});

const W = 1200;
const H = 630;
const VOLT = '#c6f135';
const BG = '#07080b';

// The logo mark from favicon.svg (32×32 viewBox), without its background tile.
const MARK_G =
  'M21.5 9.5h-7.2c-3 0-5.3 2.4-5.3 5.4v2.2c0 3 2.3 5.4 5.3 5.4h4.6l1.7-7.1h-6l-.7 2.7h2.7l-.4 1.6h-1.9c-1.4 0-2.4-1-2.4-2.6v-2.2c0-1.6 1-2.6 2.4-2.6h6.5z';
const MARK_DOT = 'M22.6 19.2h3.4l-.8 3.3h-3.4z';

/** Perspective grid floor, scanlines, HUD corner brackets and a big glowing logo mark on the right. */
function backdrop(accent: string): string {
  const horizon = 430;
  const vx = 860; // vanishing point x
  const rays = Array.from({ length: 25 }, (_, i) => {
    const x = -1400 + i * 160;
    return `<line x1="${vx}" y1="${horizon}" x2="${x}" y2="${H + 40}"/>`;
  }).join('');
  const rows = [6, 16, 32, 56, 92, 140, 210].map((y) => `<line x1="0" y1="${horizon + y}" x2="${W}" y2="${horizon + y}"/>`).join('');
  const b = 34; // bracket inset
  const L = 46; // bracket arm length
  const brackets = [
    `M${b} ${b + L}V${b}H${b + L}`,
    `M${W - b - L} ${b}H${W - b}V${b + L}`,
    `M${b} ${H - b - L}V${H - b}H${b + L}`,
    `M${W - b - L} ${H - b}H${W - b}V${H - b - L}`,
  ]
    .map((d) => `<path d="${d}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="g1" cx="0.78" cy="0.42" r="0.55">
      <stop offset="0" stop-color="${VOLT}" stop-opacity="0.28"/><stop offset="1" stop-color="${VOLT}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="g2" cx="0.05" cy="1" r="0.7">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.55"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/>
    </linearGradient>
    <mask id="floor"><rect x="0" y="${horizon}" width="${W}" height="${H - horizon}" fill="url(#fade)"/></mask>
    <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" fill-opacity="0.35"/></pattern>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>
  <rect width="${W}" height="${H}" fill="${BG}"/>
  <rect width="${W}" height="${H}" fill="url(#g2)"/>
  <rect width="${W}" height="${H}" fill="url(#g1)"/>
  <g mask="url(#floor)" stroke="${VOLT}" stroke-opacity="0.45" stroke-width="1.5">${rays}${rows}</g>
  <g transform="translate(780 70) scale(13)">
    <g filter="url(#glow)" opacity="0.7"><path d="${MARK_G}" fill="${VOLT}"/></g>
    <path d="${MARK_G}" fill="#ffffff" fill-opacity="0.06" stroke="${VOLT}" stroke-width="0.12"/>
    <path d="${MARK_DOT}" fill="${VOLT}"/>
  </g>
  <rect width="${W}" height="${H}" fill="url(#scan)"/>
  <g fill="none" stroke="${VOLT}" stroke-width="4" stroke-linecap="square">${brackets}</g>
</svg>`;
}

const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${VOLT}"/><path d="${MARK_G}" fill="${BG}"/><path d="${MARK_DOT}" fill="${BG}"/></svg>`;

/** Segmented XP bar. */
function xpBar(accent: string): El {
  const segs = 22;
  const filled = 16;
  return h(
    'div',
    { display: 'flex', gap: 5 },
    Array.from({ length: segs }, (_, i) =>
      h('div', {
        width: 14,
        height: 14,
        transform: 'skewX(-20deg)',
        backgroundColor: i < filled ? (i >= filled - 3 ? accent : VOLT) : 'rgba(255,255,255,0.12)',
      }),
    ),
  );
}

export async function ogPng(opts: { title: string; kicker: string; site: string; brand: string; color: string }): Promise<Uint8Array> {
  const title = opts.title.length > 110 ? opts.title.slice(0, 107) + '…' : opts.title;
  const size = title.length > 80 ? 70 : title.length > 50 ? 84 : 100;
  const tree = h(
    'div',
    {
      width: '100%', height: '100%', display: 'flex', position: 'relative',
      backgroundColor: BG, color: '#fff', fontFamily: 'Inter',
    },
    [
      img(backdrop(opts.color), { position: 'absolute', left: 0, top: 0, width: W, height: H }),
      h(
        'div',
        {
          position: 'absolute', left: 0, top: 0, width: W, height: H,
          display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 76px 60px',
        },
        [
          // Top bar: logo + wordmark, status pill.
          h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between' }, [
            h('div', { display: 'flex', alignItems: 'center' }, [
              img(logo, { width: 52, height: 52 }),
              h('div', { display: 'flex', fontFamily: 'Display', fontWeight: 700, fontSize: 46, letterSpacing: 3, marginLeft: 16, textTransform: 'uppercase' }, opts.brand),
            ]),
            h('div', {
              display: 'flex', alignItems: 'center', fontSize: 20, fontWeight: 800, letterSpacing: 3, color: VOLT,
              border: `2px solid ${VOLT}`, padding: '8px 18px', borderRadius: 4, backgroundColor: 'rgba(7,8,11,0.7)',
            }, [
              h('div', { width: 12, height: 12, borderRadius: 6, backgroundColor: VOLT, marginRight: 12, boxShadow: `0 0 12px ${VOLT}` }),
              'ONLINE',
            ]),
          ]),
          // Kicker tag + title.
          h('div', { display: 'flex', flexDirection: 'column' }, [
            h('div', { display: 'flex', marginBottom: 22 }, [
              h('div', {
                display: 'flex', transform: 'skewX(-14deg)', backgroundColor: opts.color, padding: '6px 22px 4px',
                borderLeft: `8px solid ${VOLT}`, boxShadow: `0 0 28px ${opts.color}`,
              }, [
                h('div', { display: 'flex', transform: 'skewX(14deg)', fontFamily: 'Display', fontWeight: 700, fontSize: 32, letterSpacing: 3, textTransform: 'uppercase' }, opts.kicker),
              ]),
            ]),
            h('div', {
              display: 'flex', fontFamily: 'Display', fontWeight: 800, fontStyle: 'italic', fontSize: size, lineHeight: 0.98,
              textTransform: 'uppercase', maxWidth: 900, textShadow: `0 4px 0 rgba(0,0,0,0.6), 0 0 34px rgba(198,241,53,0.35)`,
            }, title),
          ]),
          // Bottom HUD: XP bar + host.
          h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between' }, [
            h('div', { display: 'flex', alignItems: 'center' }, [
              h('div', { display: 'flex', fontFamily: 'Display', fontWeight: 700, fontSize: 26, color: VOLT, letterSpacing: 2, marginRight: 16 }, 'XP'),
              xpBar(opts.color),
            ]),
            h('div', { display: 'flex', fontSize: 24, fontWeight: 800, letterSpacing: 1, color: '#e6e8ee' }, [
              h('div', { width: 12, height: 18, backgroundColor: VOLT, transform: 'skewX(-20deg)', marginRight: 14 }),
              opts.site,
            ]),
          ]),
        ],
      ),
    ],
  );
  const svg = await satori(tree as never, { width: W, height: H, fonts: getFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
}
