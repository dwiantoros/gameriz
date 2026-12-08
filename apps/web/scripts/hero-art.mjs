// Ilustrasi orisinal Gameriz untuk kartu hero ML: siluet petarung generik sesuai role utama (Tank berperisai,
// Fighter berpedang, Assassin bertudung, Mage dengan orb, Marksman dengan busur, Support dengan tongkat),
// latar dan warna yang divariasikan per hero dari slug-nya. Bukan gambar karakter game.
// Hasil: public/images/hero-art/<slug>-{160,400}.webp. <HeroEmblem /> memakainya bila tidak ada gambar berlisensi
// di public/hero-ml/<slug>.webp.
// Jalankan: node scripts/hero-art.mjs   (tambahkan --svg untuk ikut menyimpan SVG sumber, untuk dicek)
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'images', 'hero-art');
const keepSvg = process.argv.includes('--svg');

// Sama dengan slugify() di @gameriz/shared.
const slugify = (s) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' dan ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);

// Sama dengan ROLE_COLOR di src/lib/heroes.ts.
const ROLE_COLOR = { Tank: '#3b82f6', Fighter: '#f97316', Assassin: '#e11d48', Mage: '#a855f7', Marksman: '#eab308', Support: '#14b8a6' };

const src = readFileSync(join(ROOT, 'src', 'lib', 'heroes-data.ts'), 'utf8');
const heroes = [...src.matchAll(/^\s*h\((['"])(.+?)\1,\s*\[([^\]]*)\]/gm)].map((m) => ({
  name: m[2].replace(/\\'/g, "'"),
  roles: [...m[3].matchAll(/'(\w+)'/g)].map((r) => r[1]),
}));

/* ---------- alat bantu ---------- */
const f = (n) => +n.toFixed(1);
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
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
function hueOf(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
// resvg tidak membaca semua sintaks hsl(), jadi warna diubah ke hex di sini.
function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const c = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
  return `#${c(0)}${c(8)}${c(4)}`;
}
const mirror = (d) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${f(440 - +x)} ${y}`);

/* ---------- bagian tubuh (kanvas 440×440, pusat x = 220) ---------- */
const BUST = 'M60 440 C66 372 118 330 176 314 L196 300 L244 300 L264 314 C322 330 374 372 380 440 Z';
const NECK = 'M197 244 L243 244 L248 306 L192 306 Z';
const HEAD = '<ellipse cx="220" cy="214" rx="45" ry="55"/>';
const EYES = '<path d="M190 212 L214 219 L212 225 L191 220 Z"/><path d="M250 212 L226 219 L228 225 L249 220 Z"/>';
const PAULDRON = 'M64 366 C62 318 116 294 172 304 C180 332 162 364 118 376 Z';
const HAIR_SHORT = 'M172 222 C160 160 200 140 232 146 C268 150 284 186 268 224 C262 196 246 180 222 178 C200 180 182 194 172 222 Z';
const HAIR_LONG = 'M168 228 C154 160 198 138 228 144 C276 150 292 196 276 250 C284 290 300 310 312 322 L270 318 C262 290 266 250 262 214 C252 188 232 178 214 180 C190 184 178 204 178 236 C176 270 170 296 150 320 L122 324 C150 300 166 270 168 228 Z';

function figure(role, v, ink) {
  // ink: { body, rim, eye, accent, metal }
  const B = (d) => `<path d="${d}"/>`;
  const back = [], front = [], top = [];
  let head = HEAD, eyesOn = true;

  if (role === 'Tank') {
    top.push(B('M162 262 C156 150 284 150 278 262 L260 272 L180 272 Z'));
    top.push(`<rect x="182" y="204" width="76" height="26" rx="8" fill="#03050c"/>`);
    if (v === 0) top.push(B('M176 176 C142 166 126 134 134 100 C150 132 170 146 192 156 Z'), B(mirror('M176 176 C142 166 126 134 134 100 C150 132 170 146 192 156 Z')));
    else top.push(B('M214 156 C220 112 258 92 300 98 C268 114 248 134 234 162 Z'));
    front.push(B(PAULDRON), B(mirror(PAULDRON)));
    front.push(`<path d="M146 326 L294 326 L294 392 C294 424 256 442 220 456 C184 442 146 424 146 392 Z" fill="url(#metal)"/>`);
    front.push(`<path d="M220 340 L262 362 L262 396 C262 416 240 428 220 436 C200 428 178 416 178 396 L178 362 Z" fill="none" stroke="${ink.accent}" stroke-width="6"/>`);
  } else if (role === 'Fighter') {
    back.push(`<g transform="rotate(-36 220 300)"><path d="M206 330 L206 46 L220 14 L234 46 L234 330 Z" fill="url(#metal)"/><path d="M220 30 L220 320" stroke="#ffffff" stroke-opacity="0.45" stroke-width="2" fill="none"/><rect x="164" y="328" width="112" height="18" rx="6"/><rect x="210" y="344" width="20" height="70" rx="4"/></g>`);
    if (v === 0) top.push(B('M168 214 L156 160 L182 174 L184 132 L206 162 L222 112 L238 160 L258 130 L260 172 L286 156 L274 214 C262 190 240 176 220 176 C198 176 178 190 168 214 Z'));
    else {
      top.push(B(HAIR_SHORT), B('M262 192 C306 188 328 230 312 280 C304 246 288 226 264 216 Z'));
      top.push(`<rect x="172" y="184" width="96" height="12" rx="5" fill="${ink.accent}"/>`);
    }
    front.push(B(PAULDRON));
    front.push(`<path d="M196 330 L244 330 L232 400 L208 400 Z" fill="${ink.accent}" opacity="0.85"/>`);
  } else if (role === 'Assassin') {
    back.push(`<g transform="rotate(32 220 330)"><path d="M212 330 L212 110 L220 84 L228 110 L228 330 Z" fill="url(#metal)"/><rect x="190" y="326" width="60" height="12" rx="4"/></g>`);
    back.push(`<g transform="rotate(-32 220 330)"><path d="M212 330 L212 110 L220 84 L228 110 L228 330 Z" fill="url(#metal)"/><rect x="190" y="326" width="60" height="12" rx="4"/></g>`);
    if (v === 0) {
      top.push(B('M220 128 C290 136 300 228 296 306 L144 306 C140 228 150 136 220 128 Z'));
      top.push(`<ellipse cx="220" cy="226" rx="36" ry="44" fill="#02030a"/>`);
    } else {
      top.push(B(HAIR_SHORT));
      top.push(`<path d="M172 230 L268 230 L264 266 C242 282 198 282 176 266 Z" fill="${ink.accent}" opacity="0.9"/>`);
      front.push(`<path d="M244 302 C300 300 352 282 404 238 C376 290 330 320 268 330 Z" fill="${ink.accent}"/>`);
    }
    front.push(`<path d="M150 330 L290 330 L220 420 Z" fill="#000" opacity="0.25"/>`);
  } else if (role === 'Mage') {
    back.push(`<g fill="none" stroke="${ink.accent}" opacity="0.55"><circle cx="220" cy="214" r="132" stroke-width="3"/><circle cx="220" cy="214" r="114" stroke-width="2" stroke-dasharray="6 10"/><path d="M220 82 L334 280 L106 280 Z M220 346 L106 148 L334 148 Z" stroke-width="2"/></g>`);
    if (v === 0) {
      top.push(B('M164 178 C190 128 214 76 270 36 C250 92 262 140 278 178 Z'));
      top.push('<ellipse cx="220" cy="180" rx="96" ry="17"/>');
      top.push(`<path d="M176 168 L266 168" stroke="${ink.accent}" stroke-width="7"/>`);
    } else {
      top.push(B('M220 124 C296 132 306 236 300 312 L140 312 C134 236 144 132 220 124 Z'));
      top.push(`<ellipse cx="220" cy="228" rx="38" ry="46" fill="#02030a"/>`);
      top.push(`<path d="M220 158 L232 172 L220 186 L208 172 Z" fill="${ink.eye}" filter="url(#glow)"/>`);
    }
    front.push(`<circle cx="328" cy="336" r="30" fill="${ink.eye}" filter="url(#glow)"/><circle cx="320" cy="328" r="10" fill="#fff" opacity="0.8"/>`);
    front.push(`<path d="M290 380 C300 352 316 354 326 368 C342 360 354 372 352 392 Z"/>`);
  } else if (role === 'Marksman') {
    back.push(`<path d="M118 96 C34 200 34 320 118 430" fill="none" stroke="#0a0e1c" stroke-width="14" stroke-linecap="round"/><path d="M118 96 C34 200 34 320 118 430" fill="none" stroke="${ink.rim}" stroke-width="3" opacity="0.8"/><path d="M118 96 L118 430" stroke="${ink.rim}" stroke-width="2" opacity="0.7"/>`);
    back.push(`<g transform="rotate(18 300 300)" stroke="#0a0e1c" stroke-width="6">${[0, 1, 2].map((i) => `<path d="M${290 + i * 14} 330 L${290 + i * 14} 220"/><path d="M${284 + i * 14} 236 L${290 + i * 14} 214 L${296 + i * 14} 236 Z" fill="${ink.accent}" stroke="none"/>`).join('')}</g>`);
    top.push(B(v === 0 ? HAIR_SHORT : HAIR_LONG));
    if (v === 0) top.push(`<rect x="170" y="204" width="100" height="26" rx="12" fill="#03050c"/><rect x="170" y="204" width="100" height="26" rx="12" fill="none" stroke="${ink.accent}" stroke-width="4"/>`);
    front.push(`<path d="M120 320 L330 420" stroke="${ink.accent}" stroke-width="12"/>`);
  } else {
    // Support
    back.push(`<rect x="320" y="120" width="12" height="330" rx="5" fill="url(#metal)"/><circle cx="326" cy="104" r="30" fill="none" stroke="url(#metal)" stroke-width="8"/><path d="M326 82 L340 104 L326 126 L312 104 Z" fill="${ink.eye}" filter="url(#glow)"/>`);
    top.push(B(HAIR_LONG));
    if (v === 0) top.push(`<ellipse cx="220" cy="140" rx="60" ry="14" fill="none" stroke="${ink.eye}" stroke-width="6" filter="url(#glow)"/>`);
    else top.push(`<g fill="${ink.accent}">${[-1, 1].map((s) => `<path d="M${220 + s * 20} 172 C${220 + s * 48} 150 ${220 + s * 70} 160 ${220 + s * 80} 140 C${220 + s * 76} 176 ${220 + s * 50} 186 ${220 + s * 24} 182 Z"/>`).join('')}</g>`);
    front.push(`<path d="M196 330 L244 330 L220 372 Z" fill="${ink.accent}"/><path d="M220 386 L228 400 L220 414 L212 400 Z" fill="${ink.eye}" filter="url(#glow)"/>`);
  }

  const eyes = eyesOn ? `<g fill="${ink.eye}" filter="url(#glow)">${EYES}</g>` : '';
  return `
  <g fill="url(#body)" stroke="${ink.rim}" stroke-width="3" stroke-linejoin="round">${back.join('')}</g>
  <g fill="url(#body)" stroke="${ink.rim}" stroke-width="3" stroke-linejoin="round">
    <path d="${BUST}"/><path d="${NECK}"/>${head}
  </g>
  <g fill="url(#body)" stroke="${ink.rim}" stroke-width="3" stroke-linejoin="round">${top.join('')}</g>
  ${eyes}
  <g fill="url(#body)" stroke="${ink.rim}" stroke-width="3" stroke-linejoin="round">${front.join('')}</g>`;
}

const ACCENTS = ['#facc15', '#22d3ee', '#f472b6', '#a3e635', '#fb923c', '#c4b5fd', '#f87171', '#5eead4'];

function art(hero) {
  const slug = slugify(hero.name);
  const r = rng(hash(slug));
  const main = hero.roles[0];
  const h = hueOf(ROLE_COLOR[main]) + (r() - 0.5) * 36;
  const second = hero.roles[1];
  const eye = second ? ROLE_COLOR[second] : ACCENTS[Math.floor(r() * ACCENTS.length)];
  const ink = { rim: hsl(h, 95, 74), eye, accent: hsl(h + (r() < 0.5 ? 0 : 24), 85, 58) };
  const v = r() < 0.5 ? 0 : 1;

  const rays = 9 + Math.floor(r() * 7), rot = r() * 360;
  const rayEls = Array.from({ length: rays }, (_, i) => {
    const a0 = ((rot + (i * 360) / rays) * Math.PI) / 180, a1 = a0 + (Math.PI / rays) * 0.55;
    return `<path d="M220 200 L${f(220 + Math.cos(a0) * 420)} ${f(200 + Math.sin(a0) * 420)} L${f(220 + Math.cos(a1) * 420)} ${f(200 + Math.sin(a1) * 420)} Z"/>`;
  }).join('');
  const motes = Array.from({ length: 22 }, () => `<circle cx="${f(30 + r() * 380)}" cy="${f(30 + r() * 300)}" r="${f(1.5 + r() * 3.5)}" opacity="${f(0.3 + r() * 0.6)}"/>`).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="440" viewBox="0 0 440 440">
  <defs>
    <radialGradient id="bg" cx="0.5" cy="0.44" r="0.7">
      <stop offset="0" stop-color="${hsl(h, 85, 62)}"/>
      <stop offset="0.45" stop-color="${hsl(h, 70, 30)}"/>
      <stop offset="1" stop-color="#070a16"/>
    </radialGradient>
    <linearGradient id="body" x1="0.2" y1="0" x2="0.7" y2="1">
      <stop offset="0" stop-color="${hsl(h, 35, 22)}"/>
      <stop offset="1" stop-color="#05070f"/>
    </linearGradient>
    <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${hsl(h, 30, 78)}"/>
      <stop offset="0.5" stop-color="${hsl(h, 20, 42)}"/>
      <stop offset="1" stop-color="${hsl(h, 30, 16)}"/>
    </linearGradient>
    <linearGradient id="fog" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.55" stop-color="#05070f" stop-opacity="0"/>
      <stop offset="1" stop-color="#05070f" stop-opacity="0.85"/>
    </linearGradient>
    <filter id="glow" x="-1" y="-1" width="3" height="3">
      <feGaussianBlur stdDeviation="4" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter>
  </defs>
  <rect width="440" height="440" fill="url(#bg)"/>
  <g fill="#ffffff" opacity="0.07">${rayEls}</g>
  <g fill="${ink.rim}" filter="url(#soft)">${motes}</g>
  ${figure(main, v, ink)}
  <rect width="440" height="440" fill="url(#fog)"/>
</svg>`;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const hero of heroes) {
  const slug = slugify(hero.name);
  const svg = art(hero);
  if (keepSvg) writeFileSync(join(OUT, `${slug}.svg`), svg);
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 400 } }).render().asPng();
  await sharp(png).webp({ quality: 80 }).toFile(join(OUT, `${slug}-400.webp`));
  await sharp(png).resize(160, 160).webp({ quality: 80 }).toFile(join(OUT, `${slug}-160.webp`));
}
console.log(`${heroes.length} ilustrasi hero -> ${OUT}`);
