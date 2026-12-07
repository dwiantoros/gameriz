// Membuat sampul game: ilustrasi digambar sebagai SVG di sini, lalu dirender (resvg) dan disimpan sebagai WebP di
// public/images/games/<slug>-{256,512,1024}.webp. Gambar raster dipakai di situs karena SVG berfilter (tekstur, blur)
// berat dirender ulang browser di setiap ukuran tampil, terutama di HP murah.
// Jalankan: node scripts/game-covers.mjs   (tambahkan --svg untuk ikut menyimpan SVG sumber, untuk dicek)
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'images', 'games');

/* ---------- alat bantu ---------- */
const f = (n) => +n.toFixed(1);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Kapsul meruncing dari (x1,y1,r1) ke (x2,y2,r2): bentuk dasar anggota tubuh. */
function cap(x1, y1, r1, x2, y2, r2) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  const phi = Math.acos(Math.max(-1, Math.min(1, (r1 - r2) / d)));
  const p = (x, y, r, t) => `${f(x + r * Math.cos(t))} ${f(y + r * Math.sin(t))}`;
  const l2 = 2 * phi > Math.PI ? 1 : 0, l1 = 2 * Math.PI - 2 * phi > Math.PI ? 1 : 0;
  return `M${p(x1, y1, r1, a + phi)} L${p(x2, y2, r2, a + phi)} A${r2} ${r2} 0 ${l2} 0 ${p(x2, y2, r2, a - phi)} L${p(x1, y1, r1, a - phi)} A${r1} ${r1} 0 ${l1} 0 ${p(x1, y1, r1, a + phi)}Z`;
}
/** Rangkaian kapsul (bahu-siku-pergelangan, dsb.). */
const chain = (pts) => pts.slice(1).map((q, i) => cap(...pts[i], ...q)).join(' ');

/** Gradien linear sederhana. */
const lg = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1, extra = '') =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${extra}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
const rg = (id, stops, cx = 0.5, cy = 0.5, r = 0.5, extra = '') =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"${extra}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;

/** Filter cahaya: tepi terang dari arah (lx,ly) dan bayangan lembut di sisi sebaliknya. */
const litFilter = (id, rim = '#fff6d8', rimA = 0.9, dx = -2.2, dy = 1.8, shade = 0.5) => `
<filter id="${id}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
  <feOffset in="SourceAlpha" dx="${dx}" dy="${dy}" result="o1"/>
  <feComposite in="SourceAlpha" in2="o1" operator="out" result="rim"/>
  <feGaussianBlur in="rim" stdDeviation="0.7" result="rimb"/>
  <feFlood flood-color="${rim}" flood-opacity="${rimA}"/>
  <feComposite in2="rimb" operator="in" result="rimc"/>
  <feOffset in="SourceAlpha" dx="${-dx * 2.6}" dy="${-dy * 2.6}" result="o2"/>
  <feComposite in="SourceAlpha" in2="o2" operator="out" result="sh"/>
  <feGaussianBlur in="sh" stdDeviation="3" result="shb"/>
  <feFlood flood-color="#000"/>
  <feComposite in2="shb" operator="in" result="shc"/>
  <feComponentTransfer in="shc" result="shd"><feFuncA type="linear" slope="${shade}"/></feComponentTransfer>
  <feComposite in="shd" in2="SourceAlpha" operator="in" result="she"/>
  <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="she"/><feMergeNode in="rimc"/></feMerge>
</filter>`;

const COMMON = `
<filter id="grain" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="11" stitchTiles="stitch"/>
  <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.1 -0.42"/>
</filter>
<filter id="b1" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1"/></filter>
<filter id="b2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.5"/></filter>
<filter id="b6" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="b14" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
  <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="g"/>
  <feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>
${rg('vig', [[0.55, '#000', 0], [1, '#000', 0.6]], 0.5, 0.45, 0.78)}`;

function doc(title, defs, body, grain = 0.3) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320"><title>${title}</title><defs>${COMMON}${defs}</defs>${body}<rect width="320" height="320" fill="url(#vig)"/><rect width="320" height="320" filter="url(#grain)" opacity="${grain}" style="mix-blend-mode:overlay"/></svg>\n`;
}

/** Penonton tribun: barisan kepala dan badan, makin gelap ke atas. */
function crowd(seed, y0, y1, palette, skin = ['#f1c8a5', '#d9a57c', '#b07850', '#7d5236', '#5a3a26']) {
  const r = rng(seed);
  let s = '';
  for (let y = y0; y < y1; y += 9) {
    const depth = (y - y0) / (y1 - y0);
    const sz = 2 + depth * 1.4;
    for (let x = -4 + r() * 6; x < 324; x += 5.5 + r() * 3.5) {
      const yy = y + r() * 3;
      s += `<rect x="${f(x - sz)}" y="${f(yy + sz * 0.8)}" width="${f(sz * 2.1)}" height="${f(sz * 2.6)}" rx="${f(sz * 0.7)}" fill="${palette[Math.floor(r() * palette.length)]}"/>`;
      s += `<circle cx="${f(x)}" cy="${f(yy)}" r="${f(sz)}" fill="${skin[Math.floor(r() * skin.length)]}"/>`;
      if (r() < 0.12) s += `<path d="M${f(x - 1)} ${f(yy)} l${f(-2 - r() * 2)} ${f(-6 - r() * 3)}" stroke="${skin[1]}" stroke-width="${f(sz * 0.7)}" stroke-linecap="round"/>`;
    }
  }
  return s;
}

/* ---------- 1. Center Court Tennis ---------- */
function tenis() {
  const vy = 60, by = 158;
  const X = (xb, y) => f(160 + (xb - 160) * (y - vy) / (by - vy));
  const quad = (xa, xb, ya, yb) => `M${X(xa, ya)} ${ya} L${X(xb, ya)} ${ya} L${X(xb, yb)} ${yb} L${X(xa, yb)} ${yb}Z`;
  const lines = [
    `M${X(94, 158)} 158 H${X(226, 158)}`, `M${X(94, 158)} 158 L${X(94, 330)} 330`, `M${X(226, 158)} 158 L${X(226, 330)} 330`,
    `M${X(110, 158)} 158 L${X(110, 330)} 330`, `M${X(210, 158)} 158 L${X(210, 330)} 330`,
    `M${X(110, 176)} 176 H${X(210, 176)}`, `M${X(110, 252)} 252 H${X(210, 252)}`, 'M160 176 V252', 'M160 158 V161',
  ];
  const strings = [];
  for (let k = -5; k <= 5; k++) strings.push(`M${k * 2.6} -22 V22`, `M-16 ${k * 3.6} H16`);
  const defs = `
${lg('sky', [[0, '#03060f'], [1, '#0e1c3f']])}
${rg('flood', [[0, '#fffbe8'], [0.12, '#fff2c2', 0.9], [0.4, '#9fb8ff', 0.25], [1, '#3b5bdb', 0]])}
${lg('crowdShade', [[0, '#03060f', 0.9], [0.6, '#03060f', 0.35], [1, '#03060f', 0.15]])}
${lg('wall', [[0, '#12306a'], [1, '#0a1d45']])}
${lg('outer', [[0, '#1a3d70'], [1, '#14325e']])}
${lg('court', [[0, '#2a64c0'], [1, '#1f53a8']])}
${rg('pool', [[0, '#bcd4ff', 0.35], [1, '#bcd4ff', 0]], 0.5, 0.35, 0.6)}
${lg('skin', [[0, '#7a4a2e'], [0.55, '#b9764b'], [1, '#e2a477']], 0, 0, 1, 0)}
${lg('skinV', [[0, '#d99a6c'], [1, '#8a5534']])}
${lg('shirt', [[0, '#c9d3e6'], [0.45, '#f4f7fc'], [1, '#ffffff']], 0, 0, 1, 0)}
${lg('shorts', [[0, '#0b1633'], [1, '#1e3a8a']], 0, 0, 1, 0)}
${lg('hair', [[0, '#120a06'], [1, '#3b2414']], 0, 0, 1, 1)}
${rg('ball', [[0, '#f7ffb0'], [0.55, '#d7ef3a'], [1, '#93a81a']], 0.35, 0.3, 0.75)}
${lg('trail', [[0, '#e9ff6a', 0], [1, '#f2ff9e', 0.85]], 0, 0, 1, 0)}
${rg('shadow', [[0, '#000', 0.55], [1, '#000', 0]])}
<pattern id="net" width="3.2" height="3.2" patternUnits="userSpaceOnUse"><path d="M0 0 H3.2 M0 0 V3.2" stroke="#dbe4f5" stroke-width="0.45" stroke-opacity="0.55" fill="none"/></pattern>
<clipPath id="rhead"><ellipse rx="14.5" ry="20.5"/></clipPath>
${litFilter('lit', '#fff3cf', 0.95, -1.8, 1.4, 0.55)}`;
  const body = `
<rect width="320" height="320" fill="url(#sky)"/>
<g filter="url(#b1)">${crowd(4, 38, 132, ['#e11d48', '#f8fafc', '#facc15', '#2563eb', '#84cc16', '#1f2937', '#475569', '#f97316'])}</g>
<rect y="30" width="320" height="104" fill="url(#crowdShade)"/>
${[52, 76, 100, 122].map((y) => `<rect y="${y}" width="320" height="1.4" fill="#0a1226" opacity="0.7"/>`).join('')}
<rect y="132" width="320" height="26" fill="url(#wall)"/>
<rect y="132" width="320" height="2.5" fill="#84cc16"/>
${[[8, 64], [92, 136], [248, 64]].map(([x, w]) => `<rect x="${x}" y="139" width="${w}" height="13" rx="1.5" fill="#173d82"/><rect x="${x + 6}" y="143.5" width="${w * 0.55}" height="4" rx="1" fill="#c7e86f" opacity="0.85"/>`).join('')}
<rect x="88" y="138" width="144" height="15" rx="2" fill="#0a1636" stroke="#84cc16" stroke-opacity="0.5"/>
<text x="160" y="149.3" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="9.5" letter-spacing="3" text-anchor="middle" fill="#e8f5c8">CENTER COURT</text>
<path d="M0 158 H320 V320 H0Z" fill="url(#outer)"/>
<path d="${quad(94, 226, 158, 330)}" fill="url(#court)"/>
<ellipse cx="160" cy="240" rx="180" ry="110" fill="url(#pool)"/>
<g stroke="#f4f7ff" stroke-width="1.7" fill="none" opacity="0.92">${lines.map((d) => `<path d="${d}"/>`).join('')}</g>
<g>
  <path d="M62 185 Q160 189 258 185 L258 201 L62 201Z" fill="#06102a" opacity="0.55"/>
  <path d="M62 185 Q160 189 258 185 L258 201 L62 201Z" fill="url(#net)"/>
  <path d="M62 185 Q160 189 258 185" stroke="#fff" stroke-width="2.2" fill="none"/>
  <rect x="59" y="182" width="3.4" height="20" rx="1" fill="#2a3448"/><rect x="257.6" y="182" width="3.4" height="20" rx="1" fill="#2a3448"/>
  <path d="M62 201 Q160 204 258 201" stroke="#000" stroke-opacity="0.25" stroke-width="3" fill="none" filter="url(#b1)"/>
</g>
<ellipse cx="18" cy="14" rx="70" ry="50" fill="url(#flood)"/>
<ellipse cx="302" cy="14" rx="70" ry="50" fill="url(#flood)"/>
<ellipse cx="148" cy="306" rx="78" ry="11" fill="url(#shadow)"/>
<g filter="url(#lit)">
  <path d="${chain([[136, 222, 12], [118, 254, 8.5], [114, 268, 8.2], [106, 292, 4.8]])}" fill="url(#skin)"/>
  <path d="${chain([[164, 222, 12], [182, 256, 8.5], [186, 270, 8.2], [190, 294, 4.8]])}" fill="url(#skin)"/>
  <path d="${cap(118, 254, 3, 113, 266, 2.5)}" fill="#6b3f25" opacity="0.18" filter="url(#b1)"/>
  <path d="${cap(182, 256, 3, 186, 268, 2.5)}" fill="#6b3f25" opacity="0.18" filter="url(#b1)"/>
  <path d="${cap(108, 283, 6, 106, 292, 5.6)}" fill="#f5f7fb"/>
  <path d="${cap(189, 285, 6, 190, 294, 5.6)}" fill="#f5f7fb"/>
  <path d="M96 296 Q97 288 106 288 Q114 288 117 293 L119 300 Q108 305 95 302Z" fill="#f8fafc"/>
  <path d="M95 300 Q107 305 119 299 L119 302 Q107 308 95 304Z" fill="#9aa3b2"/>
  <path d="M101 293 l10 4" stroke="#84cc16" stroke-width="2" stroke-linecap="round"/>
  <path d="M183 298 Q184 289 192 289 Q202 290 206 296 L208 302 Q195 307 182 303Z" fill="#f8fafc"/>
  <path d="M182 302 Q195 307 208 301 L208 304 Q195 309 182 306Z" fill="#9aa3b2"/>
  <path d="M188 295 l11 3" stroke="#84cc16" stroke-width="2" stroke-linecap="round"/>
</g>
<g filter="url(#lit)">
  <path d="M128 202 Q150 197 172 201 L176 214 Q186 228 190 244 Q174 249 160 246 L152 226 L146 228 L140 244 Q124 245 110 239 Q116 222 125 212Z" fill="url(#shorts)"/>
  <path d="M152 226 L150 210" stroke="#050b1c" stroke-width="1" opacity="0.6"/>
  <path d="M174 212 Q182 228 186 243" stroke="#84cc16" stroke-width="1.6" fill="none" opacity="0.8"/>
</g>
<g filter="url(#lit)">
  <path d="${chain([[124, 142, 8.5], [100, 160, 6.8], [86, 149, 5.2]])}" fill="url(#skin)"/>
  <ellipse cx="83" cy="147" rx="6.4" ry="5.6" fill="#c98557" transform="rotate(-30 83 147)"/>
</g>
<g filter="url(#lit)">
  <path d="M140 126 Q150 131 160 125 L178 129 Q192 132 198 140 L192 155 L180 152 Q176 178 172 206 Q150 211 128 207 Q127 182 125 160 L112 160 L108 146 Q114 134 124 131Z" fill="url(#shirt)"/>
  <path d="M140 126 Q150 133 160 125" stroke="#84cc16" stroke-width="2.6" fill="none" stroke-linecap="round"/>
  <path d="M176 136 Q170 160 172 204 M130 140 Q136 168 132 204" stroke="#84cc16" stroke-width="2" fill="none" opacity="0.85"/>
  <path d="M146 150 Q152 172 148 198 M158 160 Q162 180 160 202 M138 172 q6 10 2 26" stroke="#8b98b3" stroke-width="1.3" fill="none" opacity="0.45"/>
  <path d="M192 155 L198 140" stroke="#84cc16" stroke-width="1.6"/>
</g>
<g filter="url(#lit)">
  <path d="${chain([[186, 144, 7.6], [208, 147, 6.6], [232, 133, 5.2]])}" fill="url(#skin)"/>
  <path d="M206 140 q6 2 8 8" stroke="#e7ad80" stroke-width="1.2" fill="none" opacity="0.7"/>
  <rect x="226" y="130" width="11" height="6" rx="2" fill="#f8fafc" transform="rotate(-30 231 133)"/>
</g>
<g filter="url(#lit)">
  <path d="${cap(150, 116, 7, 150, 131, 8)}" fill="url(#skinV)"/>
  <ellipse cx="149" cy="105" rx="15" ry="17" fill="#b9774c"/>
  <path d="M135 104 Q134 86 149 86 Q165 86 164 104 Q165 116 160 121 Q150 124 140 121 Q134 115 135 104Z" fill="url(#hair)"/>
  <path d="M137 115 q4 5 10 6 M152 120 q6 -2 9 -6 M142 92 q6 -3 14 0" stroke="#5a3a22" stroke-width="0.9" fill="none" opacity="0.7"/>
  <path d="M134.5 99 Q149 94 164.5 99 L164.3 104.5 Q149 99.5 134.7 104.5Z" fill="#84cc16"/>
  <path d="M163 108 q4.5 -1 4 5 q-0.5 4 -3.6 4" fill="#c4825a"/>
</g>
<g transform="translate(259 95) rotate(35)">
  <path d="M-2.4 20 L-2 46 L2 46 L2.4 20Z" fill="#2b2f3a"/>
  <path d="M-3 46 h6 v12 h-6z" fill="#1c2230"/>
  <path d="M-3 48 l6 2 M-3 52 l6 2 M-3 56 l6 2" stroke="#84cc16" stroke-width="1"/>
  <path d="M-2.4 20 L-7 31 M2.4 20 L7 31" stroke="#384055" stroke-width="2.4"/>
  <g clip-path="url(#rhead)"><g stroke="#f1f5f9" stroke-width="0.55" opacity="0.85">${strings.map((d) => `<path d="${d}"/>`).join('')}</g></g>
  <ellipse rx="14.5" ry="20.5" fill="none" stroke="#1b2333" stroke-width="3.6"/>
  <ellipse rx="14.5" ry="20.5" fill="none" stroke="#84cc16" stroke-width="1.6"/>
  <path d="M-9 -14 q4 -6 10 -6" stroke="#fff" stroke-width="1" fill="none" opacity="0.6"/>
</g>
<ellipse cx="232" cy="133" rx="6.2" ry="5.4" fill="#c27f52"/>
<path d="M236 92 Q262 85 290 78 L291 86 Q262 92 236 95Z" fill="url(#trail)" filter="url(#b1)"/>
<circle cx="292" cy="81" r="7.5" fill="url(#ball)"/>
<path d="M286 76 q6 5 4 12 M298 77 q-5 4 -3 11" stroke="#fbfff0" stroke-width="1" fill="none" opacity="0.85"/>`;
  return doc('Center Court Tennis', defs, body);
}

/* ---------- 2. Matchday Football ---------- */
function bola() {
  const stripes = [];
  const N = 9;
  for (let k = 0; k < N; k++) {
    const a = 128 + 192 * (k / N) ** 1.5, b = 128 + 192 * ((k + 1) / N) ** 1.5;
    stripes.push(`<rect y="${f(a)}" width="320" height="${f(b - a + 0.5)}" fill="${k % 2 ? '#2f8a3a' : '#277a31'}"/>`);
  }
  const lamp = (x, y) => {
    let s = `<rect x="${x - 2}" y="${y - 2}" width="44" height="24" rx="2" fill="#1d232c"/>`;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) s += `<rect x="${x + 1 + i * 6.6}" y="${y + 1 + j * 6.6}" width="5" height="5" rx="1" fill="#fffdf0"/>`;
    return s;
  };
  const defs = `
${lg('sky', [[0, '#02060b'], [1, '#0b2418']])}
${rg('flood', [[0, '#fffef5'], [0.15, '#fff8dc', 0.85], [0.5, '#c8f0d0', 0.18], [1, '#c8f0d0', 0]])}
${lg('beam', [[0, '#fffbe6', 0.22], [1, '#fffbe6', 0]])}
${lg('crowdShade', [[0, '#02060b', 0.85], [1, '#02060b', 0.2]])}
${lg('board', [[0, '#0f5a2a'], [1, '#0a3d1c']])}
${rg('pool', [[0, '#d8ffd0', 0.28], [1, '#d8ffd0', 0]], 0.5, 0.4, 0.6)}
${lg('skin', [[0, '#5a3420'], [0.55, '#94603d'], [1, '#c48a5e']], 0, 0, 1, 0)}
${lg('skinFar', [[0, '#3e2516'], [1, '#80512f']], 0, 0, 1, 0)}
${lg('kit', [[0, '#7a0f1c'], [0.5, '#c81e32'], [1, '#ef3e52']], 0, 0, 1, 0)}
${lg('shorts', [[0, '#b9c0cc'], [1, '#ffffff']], 0, 0, 1, 0)}
${rg('ballG', [[0, '#ffffff'], [0.6, '#eef0f3'], [1, '#9aa1ab']], 0.35, 0.3, 0.75)}
${lg('trail', [[0, '#ffffff', 0], [1, '#ffffff', 0.6]], 0, 0, 1, 0)}
${rg('shadow', [[0, '#000', 0.6], [1, '#000', 0]])}
<pattern id="net" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0 L4 4 M4 0 L0 4" stroke="#f1f5f9" stroke-width="0.4" stroke-opacity="0.6" fill="none"/></pattern>
<clipPath id="ballClip"><circle r="15"/></clipPath>
${litFilter('lit', '#fffbe8', 0.95, -1.8, 1.6, 0.55)}
${litFilter('litFar', '#fffbe8', 0.5, -1.4, 1.2, 0.6)}`;
  const body = `
<rect width="320" height="320" fill="url(#sky)"/>
<g filter="url(#b1)">${crowd(9, 36, 116, ['#c81e32', '#f8fafc', '#c81e32', '#16a34a', '#facc15', '#1f2937', '#334155'])}</g>
<rect y="28" width="320" height="90" fill="url(#crowdShade)"/>
<path d="M0 30 Q160 20 320 30 V36 Q160 26 0 36Z" fill="#0c1118"/>
<rect y="114" width="320" height="15" fill="url(#board)"/>
${[0, 64, 128, 192, 256].map((x, i) => `<rect x="${x + 4}" y="117" width="56" height="9" rx="1" fill="${i % 2 ? '#16a34a' : '#e8fbe9'}" opacity="0.9"/><rect x="${x + 10}" y="120" width="${28 + (i % 3) * 6}" height="3" fill="${i % 2 ? '#e8fbe9' : '#0f5a2a'}"/>`).join('')}
${stripes.join('')}
<ellipse cx="170" cy="230" rx="200" ry="110" fill="url(#pool)"/>
<g stroke="#eef9ef" stroke-width="1.5" fill="none" opacity="0.85">
  <path d="M0 140 H320"/>
  <path d="M118 140 L102 186 H330"/>
  <path d="M184 140 L180 152 H286 L290 140"/>
  <path d="M190 186 Q232 202 274 186"/>
</g>
<circle cx="234" cy="168" r="2" fill="#eef9ef"/>
<g>
  <path d="M200 140 L206 104 H262 L268 140Z" fill="#081a10" opacity="0.5"/>
  <path d="M200 140 L206 104 H262 L268 140Z" fill="url(#net)"/>
  <path d="M196 140 V100 H272 V140" stroke="#ffffff" stroke-width="3.2" fill="none"/>
  <path d="M196 140 V100 H272 V140" stroke="#9aa3ae" stroke-width="1" fill="none" transform="translate(1.2 0)"/>
</g>
<g filter="url(#litFar)" transform="translate(246 112) rotate(-22)">
  <path d="${chain([[0, 0, 4], [0, 16, 3.6]])}" fill="#eab308"/>
  <path d="${chain([[-2, -2, 1.6], [-14, -8, 1.3]])} ${chain([[2, -2, 1.6], [12, -10, 1.3]])}" fill="#eab308"/>
  <path d="${chain([[-1, 16, 2.4], [-6, 28, 1.6]])} ${chain([[1, 16, 2.4], [8, 27, 1.6]])}" fill="#111827"/>
  <circle cx="0" cy="-7" r="3.6" fill="#7a4a2c"/>
  <circle cx="-15" cy="-9" r="2" fill="#16a34a"/><circle cx="13" cy="-11" r="2" fill="#16a34a"/>
</g>
<path d="M0 0 L50 0 L150 320 L-40 320Z" fill="url(#beam)" opacity="0.45"/>
<path d="M270 0 L320 0 L360 320 L170 320Z" fill="url(#beam)" opacity="0.45"/>
<g>${lamp(4, 6)}${lamp(276, 6)}</g>
<ellipse cx="26" cy="18" rx="80" ry="56" fill="url(#flood)"/>
<ellipse cx="298" cy="18" rx="80" ry="56" fill="url(#flood)"/>
<ellipse cx="112" cy="300" rx="62" ry="9" fill="url(#shadow)"/>
<ellipse cx="232" cy="246" rx="18" ry="3.5" fill="url(#shadow)"/>
<g filter="url(#litFar)">
  <path d="${chain([[104, 206, 12], [109, 250, 8.4], [106, 268, 7.6], [101, 288, 4.8]])}" fill="url(#skinFar)"/>
  <path d="${cap(107, 262, 8, 101, 288, 5.6)}" fill="#9b1426"/>
  <path d="${cap(107, 262, 8.4, 106, 266, 8.2)}" fill="#f1f5f9"/>
  <path d="M95 284 Q100 282 106 284 L124 291 Q128 294 125 298 L96 298 Q92 292 95 284Z" fill="#111827"/>
  <path d="M100 289 l14 4" stroke="#a3e635" stroke-width="2"/>
  <path d="M96 298 L126 298" stroke="#a3e635" stroke-width="1.6"/>
</g>
<g filter="url(#litFar)">
  <path d="${chain([[114, 126, 7.6], [138, 140, 6.2], [158, 126, 4.8]])}" fill="url(#skinFar)"/>
  <ellipse cx="161" cy="124" rx="5.6" ry="5" fill="#6e4528"/>
  <path d="${cap(114, 126, 8.6, 128, 134, 7.6)}" fill="#9b1426"/>
</g>
<g filter="url(#lit)">
  <path d="M88 192 Q102 186 118 190 L124 206 Q118 222 108 226 L92 224 Q82 212 84 198Z" fill="url(#shorts)"/>
  <path d="M90 206 Q98 214 112 212" stroke="#c81e32" stroke-width="1.4" fill="none" opacity="0.7"/>
</g>
<g filter="url(#lit)">
  <path d="M92 116 Q104 112 116 116 Q128 124 128 142 Q126 168 120 196 Q102 200 86 194 Q80 168 80 142 Q82 122 92 116Z" fill="url(#kit)"/>
  <path d="M96 116 Q104 122 114 116" stroke="#f8fafc" stroke-width="2.6" fill="none"/>
  <path d="M84 150 Q100 160 124 150" stroke="#000" stroke-width="1.2" fill="none" opacity="0.18"/>
  <path d="M100 128 Q106 156 102 192 M114 132 q2 30 -2 60" stroke="#4a0812" stroke-width="1.2" fill="none" opacity="0.35"/>
  <text x="96" y="170" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="24" fill="#f8fafc" fill-opacity="0.92" transform="skewY(-4)">9</text>
</g>
<g filter="url(#lit)">
  <path d="${chain([[96, 208, 13], [140, 234, 9], [158, 234, 8], [180, 230, 5]])}" fill="url(#skin)"/>
  <path d="${cap(150, 234, 8.4, 180, 230, 5.6)}" fill="#c81e32"/>
  <path d="${cap(150, 234, 8.6, 154, 234, 8.4)}" fill="#f1f5f9"/>
  <path d="M176 222 Q184 220 192 224 L206 232 Q209 237 204 239 L184 238 Q176 236 176 222Z" fill="#111827"/>
  <path d="M182 228 l16 6" stroke="#a3e635" stroke-width="2"/>
  <path d="M88 200 Q100 196 112 204 L118 222 Q100 228 88 218Z" fill="url(#shorts)"/>
</g>
<g filter="url(#lit)">
  <path d="${chain([[96, 128, 8.2], [72, 148, 6.6], [56, 136, 5]])}" fill="url(#skin)"/>
  <ellipse cx="53" cy="134" rx="6" ry="5.4" fill="#8f5b38"/>
  <path d="${cap(98, 128, 9.4, 84, 140, 8.2)}" fill="url(#kit)"/>
  <path d="M80 136 l9 9" stroke="#f8fafc" stroke-width="1.6"/>
</g>
<g filter="url(#lit)">
  <path d="${cap(102, 102, 6.6, 106, 118, 7.6)}" fill="#7b4c2d"/>
  <path d="M86 92 Q86 76 102 76 Q118 76 118 92 Q120 96 122 99 Q119 101 117 101 Q116 108 110 110 Q100 112 92 106 Q86 100 86 92Z" fill="#94603d"/>
  <path d="M86 92 Q84 74 102 74 Q114 74 117 84 Q108 82 100 86 Q96 94 92 100 Q87 98 86 92Z" fill="#120b07"/>
  <path d="M110 89 q3 -1 6 0" stroke="#120b07" stroke-width="1.4" stroke-linecap="round"/>
  <circle cx="113" cy="92" r="1.1" fill="#0b0b0b"/>
  <ellipse cx="95" cy="94" rx="3" ry="4" fill="#7b4c2d"/>
  <path d="M112 104 q3 1 5 -1" stroke="#4a2a18" stroke-width="1" fill="none"/>
</g>
<path d="M150 212 Q190 206 214 204 L214 222 Q190 222 150 216Z" fill="url(#trail)" filter="url(#b2)"/>
<g transform="translate(228 210) rotate(18)">
  <circle r="15" fill="url(#ballG)"/>
  <g clip-path="url(#ballClip)" fill="#111827">
    <path d="M0 -5.5 L5.2 -1.7 L3.2 4.5 H-3.2 L-5.2 -1.7Z"/>
    <path d="M-12 -12 L-6 -14 L-3 -10 L-7 -6 L-12 -7Z M12 -12 L6 -14 L3 -10 L7 -6 L12 -7Z M-14 6 L-9 4 L-6 9 L-9 13 L-14 11Z M14 6 L9 4 L6 9 L9 13 L14 11Z M-3 14 H3 L4 17 H-4Z"/>
  </g>
  <g stroke="#6b7280" stroke-width="0.6" fill="none" opacity="0.8"><path d="M0 -5.5 V-11 M5.2 -1.7 L10 -4 M3.2 4.5 L7 9 M-3.2 4.5 L-7 9 M-5.2 -1.7 L-10 -4"/></g>
  <circle r="15" fill="none" stroke="#000" stroke-opacity="0.25"/>
</g>
<path d="M210 196 l8 -6 M214 228 l9 5 M244 204 l7 -2" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity="0.6"/>`;
  return doc('Matchday Football', defs, body);
}

/* ---------- 3. Turbo Kart ---------- */
function kart() {
  const vx = 160, vy = 112;
  const kerb = (side) => {
    let s = '';
    for (let k = 0; k < 12; k++) {
      const t0 = (k / 12) ** 1.7, t1 = ((k + 1) / 12) ** 1.7;
      const y0 = vy + 8 + t0 * 210, y1 = vy + 8 + t1 * 210;
      const w0 = 4 + t0 * 150, w1 = 4 + t1 * 150, k0 = 1 + t0 * 22, k1 = 1 + t1 * 22;
      const sx = (w, kk) => side < 0 ? [vx - w - kk, vx - w] : [vx + w, vx + w + kk];
      const [a0, b0] = sx(w0, k0), [a1, b1] = sx(w1, k1);
      s += `<path d="M${f(a0)} ${f(y0)} L${f(b0)} ${f(y0)} L${f(b1)} ${f(y1)} L${f(a1)} ${f(y1)}Z" fill="${k % 2 ? '#f8fafc' : '#e0262b'}"/>`;
    }
    return s;
  };
  const tire = (x, y, w, h, far = false) => `
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.32}" fill="${far ? '#0b0b0e' : '#141417'}"/>
  ${Array.from({ length: 7 }, (_, i) => `<path d="M${x + 3} ${f(y + 6 + i * (h - 12) / 6)} h${w - 6}" stroke="#2a2a30" stroke-width="2.2"/>`).join('')}
  <rect x="${x + w * 0.62}" y="${y + 4}" width="${w * 0.22}" height="${h - 8}" rx="3" fill="#fff" opacity="${far ? 0.05 : 0.12}"/>`;
  const defs = `
${lg('sky', [[0, '#170c2e'], [0.45, '#5a1f4f'], [0.8, '#d4553a'], [1, '#ffb260']])}
${rg('sun', [[0, '#fff6d6'], [0.25, '#ffd27a'], [0.55, '#ff8a3d', 0.55], [1, '#ff8a3d', 0]])}
${lg('asph', [[0, '#3d3640'], [0.4, '#2b282f'], [1, '#18171b']])}
${lg('kartBody', [[0, '#8a1c0c'], [0.35, '#ff5a1f'], [0.7, '#ff7a3d'], [1, '#c2360f']], 0, 0, 1, 0)}
${lg('nose', [[0, '#ff8a4a'], [0.5, '#ff5a1f'], [1, '#9c2a0c']])}
${lg('helmet', [[0, '#ffffff'], [0.6, '#dfe3ea'], [1, '#8d96a6']], 0, 0, 1, 1)}
${lg('visor', [[0, '#2d1846'], [0.45, '#ff7a3d'], [0.55, '#ffd27a'], [1, '#1a0f2b']], 0, 0, 1, 0)}
${lg('suit', [[0, '#1b1b22'], [0.5, '#30303a'], [1, '#1b1b22']], 0, 0, 1, 0)}
${lg('speed', [[0, '#fff', 0], [1, '#fff', 0.5]])}
${rg('shadow', [[0, '#000', 0.75], [1, '#000', 0]])}
${rg('smoke', [[0, '#e9e3ea', 0.55], [1, '#e9e3ea', 0]])}
<filter id="asphTex" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency="1.4 0.35" numOctaves="2" seed="5"/>
  <feColorMatrix values="0 0 0 0 0.9  0 0 0 0 0.9  0 0 0 0 0.95  0 0 0 0.6 -0.22"/>
</filter>
<filter id="grassTex" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency="0.25 1.2" numOctaves="2" seed="2"/>
  <feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.75  0 0 0 0 0.3  0 0 0 0.9 -0.35"/>
</filter>
<clipPath id="road"><path d="M${vx - 4} ${vy + 8} L${vx + 4} ${vy + 8} L${vx + 154} 330 L${vx - 154} 330Z"/></clipPath>
${litFilter('lit', '#ffd6a0', 0.95, -1.6, 1.6, 0.55)}`;
  const body = `
<rect width="320" height="320" fill="url(#sky)"/>
<circle cx="228" cy="104" r="70" fill="url(#sun)"/>
<circle cx="228" cy="106" r="17" fill="#fff1c9"/>
<path d="M0 104 Q30 94 60 100 T120 96 T190 102 T260 94 T320 100 V124 H0Z" fill="#3a1a3a"/>
<path d="M0 112 Q40 106 70 110 T150 108 T240 112 T320 108 V124 H0Z" fill="#26122a"/>
${Array.from({ length: 18 }, (_, i) => `<path d="M${i * 19 - 4} 118 q4 -${10 + (i * 7) % 9} 8 0" fill="#1a0d1f"/>`).join('')}
<path d="M0 120 H320 V124 H0Z" fill="#14091a"/>
<rect y="120" width="320" height="200" fill="#3d5a2a"/>
<rect y="120" width="320" height="200" fill="#2b3d1f" opacity="0.6"/>
<rect y="120" width="320" height="200" filter="url(#grassTex)" opacity="0.7"/>
<rect y="120" width="320" height="60" fill="#ff8a3d" opacity="0.12"/>
${Array.from({ length: 9 }, (_, i) => `<g transform="translate(${i < 5 ? 6 + i * 22 : 196 + (i - 5) * 32} ${116 + (i % 3)})"><path d="M0 0 q6 -22 12 0Z" fill="#1d1024"/><path d="M6 0 V4" stroke="#1d1024" stroke-width="2"/></g>`).join('')}
${[[18, 168], [292, 166], [34, 150], [278, 150]].map(([x, y]) => `<g transform="translate(${x} ${y})">${[0, 1, 2].map((k) => `<ellipse cx="0" cy="${-k * 4}" rx="9" ry="3.6" fill="${k % 2 ? '#f8fafc' : '#111'}" stroke="#000" stroke-opacity="0.4" stroke-width="0.6"/>`).join('')}</g>`).join('')}
<path d="M${vx - 4} ${vy + 8} L${vx + 4} ${vy + 8} L${vx + 154} 330 L${vx - 154} 330Z" fill="url(#asph)"/>
<g clip-path="url(#road)"><rect y="110" width="320" height="220" filter="url(#asphTex)" opacity="0.55"/>
  <path d="M160 120 L130 330 M160 120 L190 330" stroke="#ffb260" stroke-width="10" opacity="0.08"/>
  ${[0, 1, 2, 3, 4, 5].map((k) => { const t = (k / 6) ** 1.6, t2 = ((k + 0.5) / 6) ** 1.6; return `<path d="M${f(vx - 0.6 - t * 3)} ${f(vy + 8 + t * 210)} L${f(vx + 0.6 + t * 3)} ${f(vy + 8 + t * 210)} L${f(vx + 0.6 + t2 * 3)} ${f(vy + 8 + t2 * 210)} L${f(vx - 0.6 - t2 * 3)} ${f(vy + 8 + t2 * 210)}Z" fill="#f4efe6" opacity="0.8"/>`; }).join('')}
</g>
${kerb(-1)}${kerb(1)}
<g opacity="0.55">${[[30, 200, 18], [12, 250, 28], [290, 210, 18], [306, 262, 26], [60, 170, 10], [260, 168, 10]].map(([x, y, l]) => `<path d="M${x} ${y} l${x < 160 ? -l * 0.5 : l * 0.5} ${l}" stroke="url(#speed)" stroke-width="2" stroke-linecap="round"/>`).join('')}</g>
<ellipse cx="160" cy="300" rx="128" ry="16" fill="url(#shadow)"/>
<ellipse cx="66" cy="232" rx="40" ry="20" fill="url(#smoke)" filter="url(#b6)"/>
<ellipse cx="256" cy="230" rx="40" ry="20" fill="url(#smoke)" filter="url(#b6)"/>
<g filter="url(#lit)">${tire(62, 196, 32, 56, true)}${tire(226, 196, 32, 56, true)}</g>
<path d="M88 226 H232 V236 H88Z" fill="#1d1d22"/>
<g filter="url(#lit)">
  <path d="M96 236 Q92 210 112 198 L208 198 Q228 210 224 236 Z" fill="url(#kartBody)"/>
  <path d="M100 232 Q100 214 114 206 L206 206 Q220 214 220 232" stroke="#ffd2b0" stroke-width="1.2" fill="none" opacity="0.6"/>
  <text x="104" y="230" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="9" fill="#1b1b22" opacity="0.8">GT</text>
</g>
<g filter="url(#lit)">
  <path d="M118 178 Q160 160 202 178 L210 206 L110 206Z" fill="url(#suit)"/>
  <path d="M126 176 L132 206 M194 176 L188 206" stroke="#ff5a1f" stroke-width="3"/>
  <path d="M150 168 L160 186 L170 168" stroke="#ff5a1f" stroke-width="2.2" fill="none"/>
</g>
<g filter="url(#lit)">
  <path d="${chain([[124, 182, 8.5], [112, 202, 7], [134, 210, 6]])}" fill="url(#suit)"/>
  <path d="${chain([[196, 182, 8.5], [208, 202, 7], [186, 210, 6]])}" fill="url(#suit)"/>
  <path d="M114 192 l-4 8 M206 192 l4 8" stroke="#ff5a1f" stroke-width="2"/>
</g>
<g filter="url(#lit)">
  <path d="M128 210 Q160 200 192 210 Q194 218 186 220 L134 220 Q126 218 128 210Z" fill="#202027"/>
  <rect x="152" y="206" width="16" height="9" rx="2" fill="#0c0c10"/>
  <rect x="155" y="208" width="10" height="4" rx="1" fill="#2ee6a8" opacity="0.85"/>
  <ellipse cx="134" cy="211" rx="7.5" ry="6.4" fill="#ff5a1f"/><ellipse cx="186" cy="211" rx="7.5" ry="6.4" fill="#ff5a1f"/>
  <path d="M130 208 q4 -3 8 0 M182 208 q4 -3 8 0" stroke="#1b1b22" stroke-width="1.2" fill="none"/>
</g>
<g filter="url(#lit)">
  <path d="M130 160 Q128 128 160 126 Q192 128 190 160 Q190 176 176 180 L144 180 Q130 176 130 160Z" fill="url(#helmet)"/>
  <path d="M131 150 Q133 120 160 118 Q187 120 189 150 L184 150 Q182 126 160 125 Q138 126 136 150Z" fill="#ff5a1f"/>
  <path d="M160 118 V125" stroke="#1b1b22" stroke-width="3"/>
  <path d="M136 146 Q160 138 184 146 Q186 158 180 164 Q160 170 140 164 Q134 158 136 146Z" fill="url(#visor)"/>
  <path d="M140 150 Q160 144 180 150" stroke="#fff" stroke-width="1.6" fill="none" opacity="0.65"/>
  <path d="M146 162 q14 3 28 0" stroke="#000" stroke-width="1" fill="none" opacity="0.35"/>
  <path d="M138 132 q8 -8 18 -9" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity="0.75"/>
  <path d="M140 174 L180 174" stroke="#1b1b22" stroke-width="3" opacity="0.6"/>
</g>
<g filter="url(#lit)">
  <path d="M90 288 Q86 258 112 236 L208 236 Q234 258 230 288 Q206 298 160 298 Q114 298 90 288Z" fill="url(#nose)"/>
  <path d="M112 240 L208 240 Q222 252 226 270 Q190 260 160 260 Q130 260 94 270 Q98 252 112 240Z" fill="#fff" opacity="0.13"/>
  <path d="M100 286 Q160 296 220 286" stroke="#5a1406" stroke-width="2" fill="none" opacity="0.6"/>
  <ellipse cx="160" cy="268" rx="19" ry="15" fill="#f8fafc"/>
  <ellipse cx="160" cy="268" rx="19" ry="15" fill="none" stroke="#1b1b22" stroke-width="2"/>
  <text x="160" y="276" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="20" text-anchor="middle" fill="#1b1b22">7</text>
  <path d="M104 252 l14 -6 M216 252 l-14 -6" stroke="#1b1b22" stroke-width="3" stroke-linecap="round"/>
</g>
<g filter="url(#lit)">${tire(34, 236, 46, 70)}${tire(240, 236, 46, 70)}</g>
<rect x="56" y="262" width="6" height="18" rx="2" fill="#9aa3b2"/><rect x="258" y="262" width="6" height="18" rx="2" fill="#9aa3b2"/>
<path d="M80 282 H240" stroke="#2a2a30" stroke-width="6" stroke-linecap="round"/>
<path d="M80 280 H240" stroke="#9aa3b2" stroke-width="1.4" opacity="0.6"/>
<circle cx="112" cy="300" r="2" fill="#ffcf6b" filter="url(#glow)"/><circle cx="208" cy="303" r="1.6" fill="#ffcf6b" filter="url(#glow)"/>
<circle cx="96" cy="306" r="1.3" fill="#ffe8a0"/><circle cx="224" cy="309" r="1.2" fill="#ffe8a0"/>`;
  return doc('Turbo Kart', defs, body);
}

/* ---------- 4. Ular Neon ---------- */
function ular() {
  const P = [[54, 150], [330, 150], [-40, 262], [196, 236]];
  const bez = (t) => {
    const u = 1 - t;
    return [0, 1].map((i) => u * u * u * P[0][i] + 3 * u * u * t * P[1][i] + 3 * u * t * t * P[2][i] + t * t * t * P[3][i]);
  };
  const segs = [];
  const n = 46;
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, y] = bez(t);
    segs.push([x, y, 4 + 18 * t ** 1.3]);
  }
  const grid = [];
  for (let k = 1; k < 14; k++) { const y = 132 + 190 * (k / 13) ** 2.1; grid.push(`M0 ${f(y)} H320`); }
  for (let k = -12; k <= 12; k++) grid.push(`M${160 + k * 4} 132 L${160 + k * 70} 330`);
  const defs = `
${lg('sky', [[0, '#020812'], [0.6, '#08203a'], [1, '#3a0d4a']])}
${lg('floor', [[0, '#12062a'], [1, '#03040c']])}
${rg('seg', [[0, '#d9fff3'], [0.3, '#4ff0c4'], [0.7, '#14a88a'], [1, '#063d47']], 0.38, 0.3, 0.75)}
${rg('head', [[0, '#e2fff6'], [0.3, '#56f3c8'], [0.75, '#13a185'], [1, '#05343d']], 0.4, 0.3, 0.8)}
${rg('eye', [[0, '#fff9c4'], [0.6, '#facc15'], [1, '#a16207']], 0.4, 0.35, 0.7)}
${rg('orb', [[0, '#ffffff'], [0.3, '#ffe27a'], [0.7, '#f59e0b'], [1, '#b45309']], 0.38, 0.32, 0.75)}
${rg('orbGlow', [[0, '#ffd34d', 0.6], [1, '#ffd34d', 0]])}
${rg('horizon', [[0, '#ff3fd0', 0.5], [1, '#ff3fd0', 0]])}
${rg('reflect', [[0, '#22d3a5', 0.35], [1, '#22d3a5', 0]])}`;
  const body = `
<rect width="320" height="320" fill="url(#sky)"/>
${Array.from({ length: 40 }, (_, i) => { const r = rng(i + 3); return `<circle cx="${f(r() * 320)}" cy="${f(r() * 110)}" r="${f(0.4 + r() * 0.9)}" fill="#cfe9ff" opacity="${f(0.3 + r() * 0.6)}"/>`; }).join('')}
<ellipse cx="160" cy="132" rx="190" ry="40" fill="url(#horizon)"/>
<path d="M0 132 L40 108 L70 122 L110 92 L150 120 L190 100 L226 124 L262 96 L300 118 L320 110 V132Z" fill="#0a0420" stroke="#ff4fd8" stroke-width="1.2" stroke-opacity="0.8"/>
<path d="M0 132 L60 118 L100 128 L170 112 L230 128 L290 116 L320 124 V132Z" fill="#06021a" stroke="#22d3ee" stroke-width="0.8" stroke-opacity="0.5"/>
<rect y="132" width="320" height="188" fill="url(#floor)"/>
<g stroke="#22d3ee" stroke-width="1" fill="none" opacity="0.55" filter="url(#glow)">${grid.map((d) => `<path d="${d}"/>`).join('')}</g>
<rect y="131" width="320" height="2" fill="#ff8be6"/>
<ellipse cx="150" cy="268" rx="150" ry="40" fill="url(#reflect)"/>
<ellipse cx="266" cy="232" rx="30" ry="7" fill="url(#orbGlow)"/>
<g filter="url(#b6)" opacity="0.8">${segs.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y + r * 0.9)}" r="${f(r * 1.1)}" fill="#22d3a5" opacity="0.35"/>`).join('')}</g>
${segs.map(([x, y, r], i) => `<ellipse cx="${f(x)}" cy="${f(y + r * 0.85)}" rx="${f(r * 0.95)}" ry="${f(r * 0.3)}" fill="#000" opacity="0.35"/>`).join('')}
${segs.map(([x, y, r], i) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#seg)"/>${i % 2 ? '' : `<path d="M${f(x - r * 0.55)} ${f(y - r * 0.15)} q${f(r * 0.55)} ${f(-r * 0.45)} ${f(r * 1.1)} 0" stroke="#063d47" stroke-width="${f(r * 0.12)}" fill="none" opacity="0.5"/>`}`).join('')}
<g transform="translate(212 226) rotate(-14)">
  <path d="M-30 6 Q-34 -22 -4 -26 Q26 -28 40 -10 Q48 2 38 12 Q20 26 -8 24 Q-28 22 -30 6Z" fill="url(#head)"/>
  <path d="M-22 -10 q16 -12 40 -8" stroke="#ffffff" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.55"/>
  <path d="M-20 2 q10 8 28 6 M-10 14 q14 4 30 -2" stroke="#063d47" stroke-width="1.6" fill="none" opacity="0.5"/>
  <ellipse cx="8" cy="-14" rx="9" ry="8" fill="#063d47"/>
  <ellipse cx="8.5" cy="-14.5" rx="7.4" ry="6.6" fill="url(#eye)"/>
  <ellipse cx="9.5" cy="-14.5" rx="1.8" ry="5.6" fill="#0b0b0b"/>
  <circle cx="6" cy="-17" r="1.6" fill="#fff"/>
  <circle cx="36" cy="-6" r="1.4" fill="#063d47"/>
  <path d="M42 6 q12 1 20 -4 M62 2 l7 -4 M62 2 l6 4" stroke="#ff3d6e" stroke-width="2.2" fill="none" stroke-linecap="round"/>
  <path d="M6 -26 q-6 -8 -16 -6" stroke="#22d3a5" stroke-width="0" fill="none"/>
</g>
<circle cx="266" cy="196" r="34" fill="url(#orbGlow)"/>
<circle cx="266" cy="196" r="13" fill="url(#orb)" filter="url(#glow)"/>
<path d="M266 183 q4 -8 10 -9" stroke="#3f6212" stroke-width="2" fill="none"/>
<path d="M272 178 q8 -6 12 0 q-6 4 -12 0Z" fill="#4ade80"/>
${[[240, 176], [292, 186], [284, 216], [248, 214]].map(([x, y], i) => `<path d="M${x} ${y - 4} L${x + 1} ${y - 1} L${x + 4} ${y} L${x + 1} ${y + 1} L${x} ${y + 4} L${x - 1} ${y + 1} L${x - 4} ${y} L${x - 1} ${y - 1}Z" fill="#fff6c8" opacity="${0.5 + (i % 2) * 0.4}"/>`).join('')}`;
  return doc('Ular Neon', defs, body, 0.25);
}

/* ---------- 5. Pecah Bata ---------- */
function bata() {
  const cols = ['#ef4444', '#f97316', '#f59e0b', '#22c55e', '#06b6d4'];
  const missing = new Set(['3-2', '3-3', '4-2', '2-3']);
  let bricks = '';
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
    if (missing.has(`${r}-${c}`)) continue;
    const x = 8 + c * 51 + (r % 2 ? -12 : 0), y = 26 + r * 25, w = 47, h = 21;
    if (x + w < 0 || x > 320) continue;
    bricks += `<g transform="translate(${x} ${y})">
  <rect width="${w}" height="${h}" rx="3" fill="${cols[r]}"/>
  <rect width="${w}" height="${h}" rx="3" fill="url(#brickShade)"/>
  <path d="M3 2.5 H${w - 3}" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>
  <path d="M2 ${h - 1.5} H${w - 2}" stroke="#000" stroke-width="2" opacity="0.35"/>
  <rect x="4" y="5" width="${w * 0.35}" height="3" rx="1.5" fill="#fff" opacity="0.25"/>
</g>`;
  }
  const r = rng(21);
  const shards = Array.from({ length: 16 }, (_, i) => {
    const a = -Math.PI * (0.15 + r() * 0.7), d = 18 + r() * 46, x = 172 + Math.cos(a) * d * 1.3, y = 112 + Math.sin(a) * -d * 0.6 + 10;
    const s = 2.5 + r() * 5, rot = r() * 180;
    return `<path d="M0 ${-s} L${f(s * 0.9)} ${f(s * 0.3)} L${f(-s * 0.4)} ${f(s * 0.8)}Z" fill="${['#f59e0b', '#fbbf24', '#f97316'][i % 3]}" transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})" opacity="${f(0.6 + r() * 0.4)}"/>`;
  }).join('');
  const defs = `
${lg('bg', [[0, '#12060a'], [0.6, '#1d0b12'], [1, '#07040a']])}
${lg('brickShade', [[0, '#fff', 0.25], [0.45, '#fff', 0], [1, '#000', 0.4]])}
${rg('impact', [[0, '#fff8e1'], [0.2, '#ffcf6b', 0.9], [0.6, '#ff7a1a', 0.3], [1, '#ff7a1a', 0]])}
${rg('ballG', [[0, '#ffffff'], [0.45, '#fff1c9'], [1, '#ff9a3d']], 0.38, 0.32, 0.7)}
${lg('trail', [[0, '#ff7a1a', 0], [1, '#ffd27a', 0.8]])}
${lg('paddle', [[0, '#f4f6fa'], [0.35, '#9aa4b5'], [0.55, '#5b6578'], [1, '#c6cdd9']])}
${rg('padGlow', [[0, '#f97316', 0.6], [1, '#f97316', 0]])}
${lg('rail', [[0, '#2a2530'], [0.5, '#4a4352'], [1, '#1a161f']], 0, 0, 1, 0)}
${lg('floorG', [[0, '#1a0c12', 0], [1, '#f97316', 0.18]])}`;
  const body = `
<rect width="320" height="320" fill="url(#bg)"/>
<g opacity="0.12" stroke="#f97316">${Array.from({ length: 9 }, (_, i) => `<path d="M0 ${170 + i * 18} H320"/>`).join('')}${Array.from({ length: 11 }, (_, i) => `<path d="M${i * 32} 160 V320"/>`).join('')}</g>
<rect y="200" width="320" height="120" fill="url(#floorG)"/>
<rect x="0" y="0" width="8" height="320" fill="url(#rail)"/><rect x="312" y="0" width="8" height="320" fill="url(#rail)"/>
<g>${bricks}</g>
<g transform="translate(150 101) rotate(-9)">
  <path d="M0 0 H22 L18 12 L24 21 H2Z" fill="#f59e0b"/><path d="M27 -3 H47 V18 H31 L36 9Z" fill="#f59e0b" transform="translate(6 -6) rotate(12)"/>
  <path d="M0 0 H22 L18 12 L24 21 H2Z" fill="url(#brickShade)"/>
</g>
<circle cx="182" cy="118" r="48" fill="url(#impact)"/>
${shards}
<path d="M120 272 Q150 200 178 132 L188 136 Q160 204 128 274Z" fill="url(#trail)" filter="url(#b2)" opacity="0.8"/>
<circle cx="184" cy="128" r="22" fill="#ffd27a" opacity="0.3" filter="url(#b6)"/>
<circle cx="184" cy="128" r="10" fill="url(#ballG)" filter="url(#glow)"/>
<ellipse cx="128" cy="292" rx="90" ry="14" fill="url(#padGlow)"/>
<g transform="translate(128 280)">
  <rect x="-52" y="-8" width="104" height="16" rx="8" fill="url(#paddle)"/>
  <rect x="-60" y="-7" width="18" height="14" rx="7" fill="#f97316" filter="url(#glow)"/>
  <rect x="42" y="-7" width="18" height="14" rx="7" fill="#f97316" filter="url(#glow)"/>
  <rect x="-38" y="-5" width="76" height="3" rx="1.5" fill="#fff" opacity="0.8"/>
  <rect x="-16" y="1" width="32" height="3" rx="1.5" fill="#ffd27a"/>
</g>
<path d="M60 302 Q128 310 196 302" stroke="#f97316" stroke-width="1.5" fill="none" opacity="0.4" filter="url(#b1)"/>`;
  return doc('Pecah Bata', defs, body);
}

/* ---------- 6. Gabung Angka ---------- */
function angka() {
  const tiles = {
    '0-0': 2, '1-0': 8, '2-0': 32, '3-0': 4,
    '0-1': 16, '1-1': 128, '2-1': 64, '3-1': 2,
    '0-2': 4, '1-2': 512, '2-2': 0, '3-2': 256,
    '0-3': 2, '1-3': 2048, '3-3': 8,
  };
  const col = (n) => ({ 2: ['#f3efff', '#c9bdf5', '#3b0764'], 4: ['#e6ddff', '#b7a6f2', '#3b0764'], 8: ['#c4b5fd', '#8b6ff0', '#fff'], 16: ['#a78bfa', '#6d4ce0', '#fff'], 32: ['#8b5cf6', '#5b34d6', '#fff'], 64: ['#7c3aed', '#4c1d95', '#fff'], 128: ['#6366f1', '#3730a3', '#fff'], 256: ['#4f46e5', '#312e81', '#fff'], 512: ['#ec4899', '#9d174d', '#fff'], 1024: ['#fbbf24', '#b45309', '#3b1500'], 2048: ['#fde047', '#ca8a04', '#3b1500'] }[n]);
  const S = 62, G = 8;
  let t = '', gd = '';
  for (const [k, n] of Object.entries(tiles)) {
    if (!n) continue;
    const [c, r] = k.split('-').map(Number);
    const [a, b, tx] = col(n);
    gd += lg(`t${n}`, [[0, a], [1, b]]);
    const x = G + c * (S + G), y = G + r * (S + G);
    const fs = n >= 1000 ? 19 : n >= 100 ? 23 : 30;
    const pop = n === 2048;
    t += `<g transform="translate(${x} ${y})${pop ? ` translate(${S / 2} ${S / 2}) scale(1.12) translate(${-S / 2} ${-S / 2})` : ''}"${pop ? ' filter="url(#tileGlow)"' : ''}>
  <rect y="4" width="${S}" height="${S}" rx="9" fill="#000" opacity="0.35"/>
  <rect width="${S}" height="${S}" rx="9" fill="${b}"/>
  <rect width="${S}" height="${S - 4}" rx="9" fill="url(#t${n})"/>
  <rect x="3" y="3" width="${S - 6}" height="${S * 0.42}" rx="7" fill="#fff" opacity="0.22"/>
  <text x="${S / 2}" y="${S / 2 + fs * 0.36 - 1}" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${fs}" text-anchor="middle" fill="#000" opacity="0.18" transform="translate(0 1.6)">${n}</text>
  <text x="${S / 2}" y="${S / 2 + fs * 0.36 - 1}" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${fs}" text-anchor="middle" fill="${tx}">${n}</text>
</g>`;
  }
  const empty = `<rect x="${G + 2 * (S + G)}" y="${G + 3 * (S + G)}" width="${S}" height="${S}" rx="9" fill="#fff" opacity="0.05"/><path d="M${G + 2 * (S + G) + 8} ${G + 3 * (S + G) + 20} h40 M${G + 2 * (S + G) + 14} ${G + 3 * (S + G) + 31} h34 M${G + 2 * (S + G) + 8} ${G + 3 * (S + G) + 42} h40" stroke="#fde68a" stroke-width="2.4" stroke-linecap="round" opacity="0.5"/><rect x="${G + 2 * (S + G)}" y="${G + 2 * (S + G)}" width="${S}" height="${S}" rx="9" fill="#000" opacity="0.25"/>`;
  const cells = Array.from({ length: 16 }, (_, i) => `<rect x="${G + (i % 4) * (S + G)}" y="${G + Math.floor(i / 4) * (S + G)}" width="${S}" height="${S}" rx="9" fill="#1b1040" opacity="0.8"/>`).join('');
  const defs = `
${lg('bg', [[0, '#1a0b3d'], [1, '#090418']])}
${rg('bgGlow', [[0, '#7c3aed', 0.55], [1, '#7c3aed', 0]])}
${lg('board', [[0, '#3a2a7a'], [1, '#231656']])}
${rg('spark', [[0, '#fffbe6', 0], [0.45, '#fde047', 0.5], [0.75, '#f59e0b', 0.25], [1, '#f59e0b', 0]])}
<filter id="tileGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur in="SourceAlpha" stdDeviation="8" result="b"/><feFlood flood-color="#fbbf24" flood-opacity="0.9"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
${gd}`;
  const body = `
<rect width="320" height="320" fill="url(#bg)"/>
<circle cx="200" cy="90" r="170" fill="url(#bgGlow)"/>
${Array.from({ length: 26 }, (_, i) => { const r = rng(i + 40); return `<circle cx="${f(r() * 320)}" cy="${f(r() * 320)}" r="${f(0.6 + r() * 1.4)}" fill="#e9d5ff" opacity="${f(0.15 + r() * 0.4)}"/>`; }).join('')}
<g transform="translate(160 162) rotate(-8) translate(-146 -146)">
  <rect x="-6" y="2" width="304" height="304" rx="20" fill="#000" opacity="0.5" filter="url(#b14)"/>
  <rect width="292" height="292" rx="18" fill="#160c38"/>
  <rect y="0" width="292" height="286" rx="18" fill="url(#board)"/>
  <rect x="2" y="2" width="288" height="282" rx="16" fill="none" stroke="#fff" stroke-opacity="0.12"/>
  ${cells}${empty}${t}
  <circle cx="${G + (S + G) + S / 2}" cy="${G + 3 * (S + G) + S / 2}" r="58" fill="url(#spark)" opacity="0.55" style="mix-blend-mode:screen"/>
</g>
${[[104, 236], [70, 300], [176, 300], [150, 222]].map(([x, y], i) => `<path d="M${x} ${y - 6} L${x + 1.5} ${y - 1.5} L${x + 6} ${y} L${x + 1.5} ${y + 1.5} L${x} ${y + 6} L${x - 1.5} ${y + 1.5} L${x - 6} ${y} L${x - 1.5} ${y - 1.5}Z" fill="#fff6c8" opacity="${0.6 + (i % 2) * 0.35}"/>`).join('')}`;
  return doc('Gabung Angka', defs, body, 0.25);
}

/* ---------- 7. Kurir Lompat ---------- */
function kurir() {
  const r = rng(77);
  const skyline = (y0, color, lit, seed, minH, maxH) => {
    const rr = rng(seed);
    let s = '', x = -10;
    while (x < 330) {
      const w = 18 + rr() * 34, h = minH + rr() * (maxH - minH);
      s += `<rect x="${f(x)}" y="${f(y0 - h)}" width="${f(w)}" height="${f(h + 200)}" fill="${color}"/>`;
      if (rr() < 0.3) s += `<rect x="${f(x + w / 2 - 1)}" y="${f(y0 - h - 12)}" width="1.5" height="12" fill="${color}"/>`;
      if (lit) for (let yy = y0 - h + 5; yy < y0 + 40; yy += 7) for (let xx = x + 3; xx < x + w - 4; xx += 6) if (rr() < 0.32) s += `<rect x="${f(xx)}" y="${f(yy)}" width="2.6" height="3.4" fill="${rr() < 0.7 ? '#ffd98a' : '#9fe7ff'}" opacity="${f(0.35 + rr() * 0.5)}"/>`;
      x += w + 2;
    }
    return s;
  };
  const windows = (x0, x1, y0, y1) => {
    let s = '';
    for (let y = y0; y < y1; y += 18) for (let x = x0; x < x1; x += 16) {
      const on = r() < 0.55;
      s += `<rect x="${x}" y="${y}" width="10" height="12" fill="${on ? '#ffcf73' : '#0d1a2b'}" opacity="${on ? f(0.6 + r() * 0.4) : 1}"/>`;
      if (on) s += `<rect x="${x}" y="${y}" width="10" height="3" fill="#fff3c4" opacity="0.5"/>`;
    }
    return s;
  };
  const defs = `
${lg('sky', [[0, '#050b1f'], [0.55, '#0f2a4a'], [1, '#1f5560']])}
${rg('moon', [[0, '#fffbe8'], [0.7, '#f4e7c0'], [1, '#d9c79a']], 0.4, 0.4, 0.6)}
${rg('moonGlow', [[0, '#fef3c7', 0.4], [1, '#fef3c7', 0]])}
${rg('haze', [[0, '#5eead4', 0.25], [1, '#5eead4', 0]])}
${lg('bldL', [[0, '#162336'], [1, '#0a121f']], 0, 0, 1, 0)}
${lg('bldR', [[0, '#1a2a40'], [1, '#0b1422']], 0, 0, 1, 0)}
${lg('skin', [[0, '#7a4a2e'], [0.55, '#b9764b'], [1, '#e2a477']], 0, 0, 1, 0)}
${lg('jacket', [[0, '#a16207'], [0.45, '#facc15'], [1, '#fde68a']], 0, 0, 1, 0)}
${lg('pants', [[0, '#0b1a2e'], [1, '#1e3a5f']], 0, 0, 1, 0)}
${lg('box', [[0, '#0b4f4a'], [0.5, '#0f766e'], [1, '#14b8a6']], 0, 0, 1, 1)}
${lg('speed', [[0, '#fff', 0], [1, '#fff', 0.4]], 0, 0, 1, 0)}
${rg('shadow', [[0, '#000', 0.6], [1, '#000', 0]])}
${litFilter('lit', '#fff1c2', 0.95, -1.8, 1.6, 0.55)}`;
  const body = `
<rect width="320" height="320" fill="url(#sky)"/>
${Array.from({ length: 30 }, (_, i) => { const q = rng(i + 90); return `<circle cx="${f(q() * 320)}" cy="${f(q() * 120)}" r="${f(0.4 + q() * 0.8)}" fill="#fff" opacity="${f(0.3 + q() * 0.6)}"/>`; }).join('')}
<circle cx="250" cy="58" r="60" fill="url(#moonGlow)"/>
<circle cx="250" cy="58" r="22" fill="url(#moon)"/>
<circle cx="243" cy="52" r="4" fill="#d9c79a" opacity="0.6"/><circle cx="256" cy="64" r="3" fill="#d9c79a" opacity="0.5"/><circle cx="257" cy="49" r="2" fill="#d9c79a" opacity="0.5"/>
<g opacity="0.9">${skyline(190, '#0e1e33', true, 5, 30, 90)}</g>
<ellipse cx="160" cy="210" rx="220" ry="60" fill="url(#haze)"/>
<g>${skyline(222, '#0a1626', true, 8, 10, 50)}</g>
<path d="M0 232 H118 V320 H0Z" fill="url(#bldL)"/>
<path d="M0 228 H122 V234 H0Z" fill="#26364d"/>
${windows(8, 110, 246, 320)}
<rect x="18" y="204" width="26" height="24" rx="2" fill="#1c2a3e"/><path d="M18 204 Q31 194 44 204" fill="#24354d"/>
<path d="M22 228 V214 M40 228 V214" stroke="#0a121f" stroke-width="2"/>
<path d="M80 228 V196 M74 200 H86 M76 206 H84" stroke="#2c3e57" stroke-width="1.6"/>
<circle cx="80" cy="195" r="1.6" fill="#ff4d4d"/>
<path d="M216 222 H320 V320 H216Z" fill="url(#bldR)"/>
<path d="M212 218 H320 V225 H212Z" fill="#2a3b54"/>
${windows(226, 316, 236, 320)}
<rect x="270" y="196" width="34" height="22" fill="#1c2a3e"/><rect x="274" y="200" width="10" height="8" fill="#ffcf73" opacity="0.8"/>
<g opacity="0.65">${[[30, 120, 70], [10, 150, 50], [16, 180, 60]].map(([x, y, l]) => `<path d="M${x} ${y} h${l}" stroke="url(#speed)" stroke-width="2" stroke-linecap="round"/>`).join('')}</g>
<ellipse cx="236" cy="222" rx="30" ry="4" fill="url(#shadow)"/>
<g filter="url(#lit)">
  <path d="${chain([[140, 168, 10], [114, 186, 7.6], [90, 182, 5.2]])}" fill="url(#pants)"/>
  <path d="M78 176 Q86 174 92 178 L94 188 Q84 192 76 190Z" fill="#f8fafc"/>
  <path d="M76 190 L94 188" stroke="#ef4444" stroke-width="2"/>
</g>
<g filter="url(#lit)">
  <path d="${chain([[134, 116, 7], [124, 132, 6], [112, 142, 4.6]])}" fill="url(#jacket)"/>
  <circle cx="110" cy="144" r="5" fill="#b9764b"/>
</g>
<g filter="url(#lit)" transform="rotate(-10 122 118)">
  <path d="M98 104 L108 94 H144 L134 104Z" fill="#2dd4bf"/>
  <path d="M134 104 L144 94 V132 L134 142Z" fill="#0b4f4a"/>
  <rect x="98" y="104" width="36" height="38" rx="2" fill="url(#box)"/>
  <path d="M98 116 H134 M116 104 V142" stroke="#0b3b38" stroke-width="1" opacity="0.6"/>
  <rect x="103" y="122" width="26" height="12" rx="2" fill="#facc15"/>
  <path d="M107 126 h10 M107 130 h16" stroke="#0b3b38" stroke-width="1.4"/>
  <path d="M100 106 H132" stroke="#fff" stroke-width="1" opacity="0.4"/>
</g>
<g filter="url(#lit)">
  <path d="M136 108 Q150 100 164 108 Q168 132 160 160 Q148 170 134 164 Q130 136 136 108Z" fill="url(#jacket)" transform="rotate(14 150 136)"/>
  <path d="M146 112 Q152 136 146 160" stroke="#a16207" stroke-width="1.4" fill="none" opacity="0.7" transform="rotate(14 150 136)"/>
  <path d="M140 110 L132 160" stroke="#0f766e" stroke-width="4" transform="rotate(14 150 136)"/>
  <path d="M136 156 Q148 162 162 156" stroke="#0f766e" stroke-width="3" fill="none" transform="rotate(14 150 136)"/>
</g>
<g filter="url(#lit)">
  <path d="${chain([[146, 166, 10.5], [174, 168, 8], [178, 196, 5.4]])}" fill="url(#pants)"/>
  <path d="M170 194 Q178 190 186 194 L196 200 Q198 206 192 206 L172 204Z" fill="#f8fafc"/>
  <path d="M172 204 L194 206" stroke="#ef4444" stroke-width="2"/>
</g>
<g filter="url(#lit)">
  <path d="${chain([[160, 116, 7.2], [182, 122, 6], [198, 106, 4.6]])}" fill="url(#jacket)"/>
  <path d="${cap(188, 115, 5, 198, 106, 4.4)}" fill="url(#skin)"/>
  <ellipse cx="201" cy="103" rx="5.4" ry="4.6" fill="#c27f52"/>
</g>
<g filter="url(#lit)">
  <path d="${cap(156, 100, 5.6, 158, 112, 6.4)}" fill="#9b6340"/>
  <path d="M142 88 Q142 72 158 72 Q172 72 173 86 Q176 90 177 94 Q174 96 172 96 Q171 103 165 105 Q154 107 147 101 Q142 96 142 88Z" fill="#b9764b"/>
  <path d="M141 87 Q141 68 158 68 Q172 68 175 80 L190 84 Q186 89 174 86 Q160 82 150 88 Q146 94 141 87Z" fill="#facc15"/>
  <path d="M174 80 L190 84 Q186 88 174 85Z" fill="#a16207"/>
  <path d="M144 80 Q156 72 172 78" stroke="#0f766e" stroke-width="2" fill="none"/>
  <path d="M142 88 q-2 6 2 10" stroke="#2a1a10" stroke-width="3" fill="none"/>
  <circle cx="167" cy="90" r="1.2" fill="#111"/>
  <path d="M165 87 q3 -1 6 0" stroke="#2a1a10" stroke-width="1.2" stroke-linecap="round"/>
  <ellipse cx="152" cy="92" rx="3" ry="3.6" fill="#a1653f"/>
  <path d="M166 99 q3 1 5 -1" stroke="#5a3a22" stroke-width="1" fill="none"/>
  <path d="M146 104 Q130 108 112 104 Q124 112 146 110Z" fill="#ef4444" opacity="0.9"/>
</g>`;
  return doc('Kurir Lompat', defs, body);
}

/* ---------- 8. Ingat Kartu ---------- */
function kartu() {
  const back = (id) => `
  <rect width="74" height="104" rx="8" fill="#e8edf6"/>
  <rect x="4" y="4" width="66" height="96" rx="6" fill="url(#backG)"/>
  <rect x="4" y="4" width="66" height="96" rx="6" fill="url(#lattice)"/>
  <rect x="8" y="8" width="58" height="88" rx="4" fill="none" stroke="#fcd34d" stroke-width="1.2" opacity="0.85"/>
  <circle cx="37" cy="52" r="15" fill="#1e3a8a" stroke="#fcd34d" stroke-width="1.4"/>
  <path d="M37 41 l3.2 7 7.6 .8 -5.7 5.1 1.6 7.5 -6.7 -3.9 -6.7 3.9 1.6 -7.5 -5.7 -5.1 7.6 -.8z" fill="#fcd34d"/>
  <rect x="4" y="4" width="66" height="40" rx="6" fill="#fff" opacity="0.08"/>`;
  const face = `
  <rect width="74" height="104" rx="8" fill="#f8fafc"/>
  <rect x="4" y="4" width="66" height="96" rx="6" fill="url(#faceG)"/>
  <circle cx="37" cy="52" r="24" fill="url(#gemGlow)"/>
  <g transform="translate(37 52)">
    <path d="M-16 -6 L-8 -16 H8 L16 -6 L0 18Z" fill="url(#gemA)"/>
    <path d="M-16 -6 H16 L0 18Z" fill="url(#gemB)"/>
    <path d="M-8 -16 L-4 -6 L0 -16 L4 -6 L8 -16 M-16 -6 L-4 -6 L0 18 L4 -6 L16 -6 M-4 -6 H4" stroke="#e0f2fe" stroke-width="0.8" fill="none" opacity="0.8"/>
    <path d="M-6 -13 L-3 -8" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
  </g>
  <text x="9" y="18" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="11" fill="#1d4ed8">A</text>
  <text x="65" y="94" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="11" fill="#1d4ed8" text-anchor="end">A</text>
  <rect x="4" y="4" width="66" height="40" rx="6" fill="#fff" opacity="0.25"/>`;
  const card = (x, y, rot, inner, lift = 0) => `<g transform="translate(${x} ${y}) rotate(${rot})">
  <rect x="${4 + lift}" y="${6 + lift * 1.5}" width="74" height="104" rx="8" fill="#000" opacity="${0.45 - lift * 0.015}" filter="url(#b${lift > 6 ? 6 : 2})"/>
  <rect x="0" y="2" width="74" height="104" rx="8" fill="#9aa6b8"/>
  ${inner}
</g>`;
  const defs = `
${rg('felt', [[0, '#1d5a73'], [0.6, '#0e3446'], [1, '#04131c']], 0.45, 0.4, 0.75)}
<filter id="feltTex" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="4"/>
  <feColorMatrix values="0 0 0 0 0.6  0 0 0 0 0.9  0 0 0 0 1  0 0 0 0.5 -0.18"/>
</filter>
${rg('lamp', [[0, '#fff3d6', 0.35], [1, '#fff3d6', 0]])}
${lg('backG', [[0, '#3b82f6'], [1, '#1d3fb8']], 0, 0, 1, 1)}
<pattern id="lattice" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0 H8 M0 0 V8" stroke="#bfdbfe" stroke-width="0.7" stroke-opacity="0.35" fill="none"/><circle cx="4" cy="4" r="0.9" fill="#bfdbfe" fill-opacity="0.35"/></pattern>
${lg('faceG', [[0, '#ffffff'], [1, '#e7eef9']])}
${rg('gemGlow', [[0, '#38bdf8', 0.45], [1, '#38bdf8', 0]])}
${lg('gemA', [[0, '#bae6fd'], [1, '#0284c7']], 0, 0, 1, 1)}
${lg('gemB', [[0, '#38bdf8'], [1, '#0c4a6e']], 0, 0, 0, 1)}
${rg('spark', [[0, '#ffffff'], [0.3, '#bae6fd', 0.8], [1, '#38bdf8', 0]])}`;
  const body = `
<rect width="320" height="320" fill="url(#felt)"/>
<rect width="320" height="320" filter="url(#feltTex)" opacity="0.6"/>
<ellipse cx="150" cy="140" rx="190" ry="150" fill="url(#lamp)"/>
<path d="M-10 300 Q160 270 330 300 V330 H-10Z" fill="#3a2414"/>
<path d="M-10 300 Q160 270 330 300" stroke="#8a5a32" stroke-width="3" fill="none"/>
${card(18, 168, -18, back())}
${card(228, 176, 16, back())}
${card(40, 40, -10, face)}
${card(196, 30, 12, face)}
${card(118, 132, -3, back(), 10)}
<circle cx="160" cy="70" r="30" fill="url(#spark)" opacity="0.7"/>
${[[160, 70, 8], [132, 56, 4], [186, 92, 5], [150, 104, 3], [112, 34, 3], [208, 24, 4]].map(([x, y, s]) => `<path d="M${x} ${y - s} L${x + s * 0.25} ${y - s * 0.25} L${x + s} ${y} L${x + s * 0.25} ${y + s * 0.25} L${x} ${y + s} L${x - s * 0.25} ${y + s * 0.25} L${x - s} ${y} L${x - s * 0.25} ${y - s * 0.25}Z" fill="#fff"/>`).join('')}`;
  return doc('Ingat Kartu', defs, body, 0.3);
}

/* ---------- 9. Hujan Meteor ---------- */
function meteor() {
  const rock = (id, seed) => `
<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="5" seed="${seed}" result="n"/>
  <feDiffuseLighting in="n" surfaceScale="5" lighting-color="#ffe2c4" result="l"><feDistantLight azimuth="-60" elevation="40"/></feDiffuseLighting>
  <feComposite in="l" in2="SourceGraphic" operator="arithmetic" k1="1.25" result="m"/>
  <feComposite in="m" in2="SourceAlpha" operator="in"/>
</filter>`;
  const m = (x, y, r, rot, fid, trail = 1) => `<g transform="translate(${x} ${y}) rotate(${rot})">
  <path d="M${-r * 0.7} ${-r * 0.5} Q${-r * 4.2 * trail} ${-r * 2.2 * trail} ${-r * 6 * trail} ${-r * 3.3 * trail} Q${-r * 3.5 * trail} ${-r * 1.4 * trail} ${-r * 0.4} ${r * 0.7}Z" fill="url(#fire)" filter="url(#b2)"/>
  <circle r="${r * 1.4}" fill="url(#heat)"/>
  <path d="M${-r} ${-r * 0.2} Q${-r * 0.9} ${-r} ${-r * 0.1} ${-r * 0.95} Q${r * 0.8} ${-r * 1.05} ${r} ${-r * 0.1} Q${r * 1.05} ${r * 0.8} ${r * 0.1} ${r} Q${-r * 0.9} ${r * 0.95} ${-r} ${-r * 0.2}Z" fill="url(#rockG)" filter="url(#${fid})"/>
  <path d="M${-r * 0.4} ${-r * 0.1} l${r * 0.3} ${r * 0.2} l${r * 0.1} ${r * 0.4} M${r * 0.2} ${-r * 0.5} l${-r * 0.1} ${r * 0.3}" stroke="#ff7a1a" stroke-width="${f(r * 0.08)}" fill="none" opacity="0.8"/>
  <path d="M${-r * 0.95} ${-r * 0.2} Q${-r * 0.85} ${-r * 0.95} ${-r * 0.1} ${-r * 0.92}" stroke="#ffb35a" stroke-width="${f(r * 0.12)}" fill="none" opacity="0.7"/>
</g>`;
  const defs = `
${lg('space', [[0, '#05030f'], [1, '#12061f']])}
${rg('neb1', [[0, '#ec4899', 0.55], [1, '#ec4899', 0]])}
${rg('neb2', [[0, '#6d28d9', 0.6], [1, '#6d28d9', 0]])}
${rg('neb3', [[0, '#22d3ee', 0.3], [1, '#22d3ee', 0]])}
<filter id="nebTex" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="4" seed="9"/>
  <feColorMatrix values="0 0 0 0 0.95  0 0 0 0 0.5  0 0 0 0 0.9  0.9 0 0 0 -0.35"/>
</filter>
${rg('planet', [[0, '#7c5cd6'], [0.6, '#3b1f7a'], [1, '#12082b']], 0.7, 0.2, 0.9)}
${rg('atmo', [[0.86, '#f0abfc', 0], [0.93, '#f0abfc', 0.7], [1, '#f0abfc', 0]])}
${rg('rockG', [[0, '#b8a596'], [0.6, '#6b5b52'], [1, '#2a211d']], 0.65, 0.3, 0.8)}
${rg('heat', [[0.55, '#ff7a1a', 0.45], [1, '#ff7a1a', 0]])}
${lg('fire', [[0, '#ff3d00', 0], [0.6, '#ff7a1a', 0.6], [1, '#ffe08a', 0.95]], 0, 0, 1, 1)}
${lg('hull', [[0, '#5b6478'], [0.3, '#dfe5ef'], [0.5, '#ffffff'], [0.7, '#c7cfdc'], [1, '#4a5366']], 0, 0, 1, 0)}
${lg('wing', [[0, '#6d28d9'], [0.5, '#a855f7'], [1, '#4c1d95']], 0, 0, 1, 0)}
${lg('glass', [[0, '#a5f3fc'], [0.5, '#0891b2'], [1, '#083344']], 0, 0, 1, 1)}
${lg('flame', [[0, '#ffffff'], [0.3, '#fbcfe8'], [0.7, '#ec4899', 0.8], [1, '#ec4899', 0]])}
${lg('laser', [[0, '#fdf2f8', 0], [1, '#f9a8d4']])}
${rock('rock1', 3)}${rock('rock2', 8)}${rock('rock3', 14)}`;
  const body = `
<rect width="320" height="320" fill="url(#space)"/>
<ellipse cx="250" cy="70" rx="140" ry="90" fill="url(#neb1)"/>
<ellipse cx="80" cy="130" rx="130" ry="110" fill="url(#neb2)"/>
<ellipse cx="200" cy="200" rx="90" ry="60" fill="url(#neb3)"/>
<rect width="320" height="320" filter="url(#nebTex)" opacity="0.45" style="mix-blend-mode:screen"/>
${Array.from({ length: 90 }, (_, i) => { const q = rng(i + 200); const s = q(); return `<circle cx="${f(q() * 320)}" cy="${f(q() * 320)}" r="${f(0.3 + s * s * 1.4)}" fill="${s > 0.85 ? '#fde68a' : '#ffffff'}" opacity="${f(0.35 + q() * 0.6)}"/>`; }).join('')}
<circle cx="-30" cy="400" r="190" fill="url(#planet)"/>
<circle cx="-30" cy="400" r="196" fill="url(#atmo)"/>
${m(250, 80, 30, 22, 'rock1')}
${m(70, 60, 18, 30, 'rock2', 1.2)}
${m(272, 196, 12, 25, 'rock3', 1.3)}
<path d="M156 210 L156 104" stroke="url(#laser)" stroke-width="3" stroke-linecap="round" filter="url(#glow)"/>
<path d="M176 210 L218 106" stroke="url(#laser)" stroke-width="3" stroke-linecap="round" filter="url(#glow)" opacity="0.85"/>
<circle cx="220" cy="102" r="10" fill="#fbcfe8" opacity="0.7" filter="url(#b2)"/>
<g transform="translate(166 252)">
  <path d="M-10 34 Q-12 64 -6 80 Q0 66 0 40Z M10 34 Q12 64 6 80 Q0 66 0 40Z" fill="url(#flame)" filter="url(#b1)" transform="translate(0 0)"/>
  <path d="M-10 36 L-6 70 L-2 36Z M10 36 L6 70 L2 36Z" fill="#fff" opacity="0.8" filter="url(#b1)"/>
  <path d="M-12 -4 L-62 30 L-64 40 L-14 30Z" fill="url(#wing)"/>
  <path d="M12 -4 L62 30 L64 40 L14 30Z" fill="url(#wing)"/>
  <path d="M-62 30 L-64 40 L-40 36Z M62 30 L64 40 L40 36Z" fill="#ec4899"/>
  <path d="M-58 28 V14 M58 28 V14" stroke="#9aa4b5" stroke-width="3" stroke-linecap="round"/>
  <path d="M-50 33 L-16 22 M50 33 L16 22" stroke="#f0abfc" stroke-width="1" opacity="0.6"/>
  <path d="M0 -58 Q14 -30 16 10 L14 38 L-14 38 L-16 10 Q-14 -30 0 -58Z" fill="url(#hull)"/>
  <path d="M-14 38 L-22 44 L-12 44 M14 38 L22 44 L12 44" fill="#5b6478"/>
  <rect x="-15" y="34" width="10" height="7" rx="2" fill="#2a3040"/><rect x="5" y="34" width="10" height="7" rx="2" fill="#2a3040"/>
  <path d="M0 -40 Q8 -26 7 -12 Q0 -6 -7 -12 Q-8 -26 0 -40Z" fill="url(#glass)"/>
  <path d="M-3 -34 Q-5 -24 -4 -16" stroke="#ecfeff" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  <path d="M0 -4 V30 M-9 4 H9" stroke="#8b94a8" stroke-width="0.8" opacity="0.7"/>
  <path d="M-10 10 L-10 26 M10 10 L10 26" stroke="#ec4899" stroke-width="2.2"/>
</g>`;
  return doc('Hujan Meteor', defs, body, 0.25);
}

const covers = {
  tenis, 'sepak-bola': bola, 'balap-kart': kart, 'ular-neon': ular, 'pecah-bata': bata,
  'gabung-angka': angka, 'kurir-lompat': kurir, 'ingat-kartu': kartu, 'hujan-meteor': meteor,
};
export const COVER_SIZES = [256, 512, 1024];
mkdirSync(OUT, { recursive: true });
const keepSvg = process.argv.includes('--svg');
let total = 0;
for (const [slug, make] of Object.entries(covers)) {
  const svg = make();
  if (keepSvg) writeFileSync(join(OUT, `${slug}.svg`), svg);
  else rmSync(join(OUT, `${slug}.svg`), { force: true });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1024 }, font: { loadSystemFonts: true } }).render().asPng();
  for (const w of COVER_SIZES) {
    const buf = await sharp(png).resize(w, w).webp({ quality: w > 512 ? 74 : 80, effort: 6 }).toBuffer();
    writeFileSync(join(OUT, `${slug}-${w}.webp`), buf);
    total += buf.length;
  }
}
console.log(`${Object.keys(covers).length} sampul x ${COVER_SIZES.length} ukuran ditulis ke ${OUT} (${(total / 1024).toFixed(0)} KB total)`);
