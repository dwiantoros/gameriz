// On-page SEO + performance guard, run on every build (see postbuild.mjs).
// Errors fail the build so a broken page never reaches Google; warnings are printed for the redaksi.
//
// Checked on every HTML page:
//  - <html lang="id"> (or "en" under /en), hreflang pairs, exactly one <h1>, non-empty <title> and meta description, absolute canonical,
//    og:image, robots meta, valid JSON-LD
//  - every <img> has alt and width/height (CLS), no internal link points to a page that does not exist
//  - performance budget: HTML size, render-blocking resources, executable scripts
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const BUDGET = { htmlKB: 120, cssKB: 40 };
// Scripts allowed on public pages: lazy ads/embeds, AdSense, analytics, Pagefind on /cari only, and the
// calculators' own bundles (Astro emits them to /_astro/, and only /kalkulator pages include them), the /game-online
// hub + player + one game script per game page, and the 3D party games (Turbo Kart with its phone gamepad /pad,
// Matchday Football with /pad-bola, Center Court Tennis with /pad-tenis, the Party Kit games with /pad-party), which are
// also Astro bundles.
// Pages besides /kalkulator that may load Astro bundles (/_astro/*.js).
// Party Kit games (src/lib/games-party.ts and its English twin) all use the 3D KitPlayer and the /pad-party phone page.
const kitSlugs = async (file) => [...(await readFile(new URL(`../src/lib/${file}`, import.meta.url), 'utf8')).matchAll(/^\s{4}slug: '([a-z0-9-]+)'/gm)].map((m) => m[1]);
const KIT_PAGES = [...(await kitSlugs('games-party.ts')).map((s) => `/game-online/${s}`), ...(await kitSlugs('games-party-en.ts')).map((s) => `/en/games/${s}`)];
const PARTY_PAGES = ['/game-online/balap-kart', '/game-online/sepak-bola', '/game-online/tenis', '/en/games/kart-racing', '/en/games/football', '/en/games/tennis', ...KIT_PAGES];
const BUNDLE_PAGES = [...PARTY_PAGES, '/pad', '/pad-bola', '/pad-tenis', '/pad-party', '/en/pad', '/en/pad-football', '/en/pad-tennis', '/en/pad-party'];
const ALLOWED_SCRIPTS = [/^\/_astro\/[\w.-]+\.js$/, /^\/scripts\/(site|search|heroes|game-hub|game-shell|games\/[a-z0-9-]+)\.js(\?v=[0-9a-f]+)?$/, /^https:\/\/pagead2\.googlesyndication\.com\//, /^https:\/\/static\.cloudflareinsights\.com\//, /^\/pagefind\//];

async function htmlFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'pagefind') out.push(...(await htmlFiles(p)));
    } else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

const attr = (tag, name) => tag.match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((v) => v !== undefined);

function routeExists(dist, href, redirects) {
  const path = decodeURI(href.split(/[?#]/)[0]);
  if (path === '/') return existsSync(join(dist, 'index.html'));
  if (redirects.has(path)) return true;
  const clean = path.replace(/\/$/, '');
  return [clean, `${clean}.html`, join(clean, 'index.html')].some((p) => existsSync(join(dist, p)));
}

export async function runSeoCheck(dist) {
  const files = await htmlFiles(dist);
  const redirectsFile = join(dist, '_redirects');
  const redirects = new Set(
    existsSync(redirectsFile) ? (await readFile(redirectsFile, 'utf8')).split('\n').map((l) => l.split(' ')[0]).filter(Boolean) : [],
  );
  const cssKB = existsSync(join(dist, 'styles/site.css')) ? (await readFile(join(dist, 'styles/site.css'))).length / 1024 : 0;
  const errors = [];
  const warnings = [];
  let maxHtml = { kb: 0, page: '' };

  for (const file of files) {
    const page = '/' + relative(dist, file).split(sep).join('/').replace(/\.html$/, '').replace(/(^|\/)index$/, '');
    const html = await readFile(file, 'utf8');
    const err = (m) => errors.push(`${page}: ${m}`);
    const warn = (m) => warnings.push(`${page}: ${m}`);
    const isNoindex = /<meta name="robots" content="noindex/i.test(html);
    const is404 = page === '/404';

    const kb = Buffer.byteLength(html) / 1024;
    if (kb > maxHtml.kb) maxHtml = { kb, page };
    // /hero-ml lists every hero card in the HTML (crawlable without JS); it compresses to ~20 KB over the wire.
    const htmlBudget = page === '/hero-ml' ? 200 : BUDGET.htmlKB;
    if (kb > htmlBudget) warn(`HTML ${kb.toFixed(0)} KB melebihi anggaran ${htmlBudget} KB`);

    const wantLang = page === '/en' || page.startsWith('/en/') ? 'en' : 'id';
    if (!new RegExp(`<html[^>]*\\slang="${wantLang}"`, 'i').test(html)) err(`tidak ada <html lang="${wantLang}">`);
    // hreflang links must be absolute and come in pairs (a page and its translation).
    const hreflangs = html.match(/<link rel="alternate" hreflang="[^"]+"[^>]*>/gi) ?? [];
    if (hreflangs.length === 1) err('hreflang tanpa pasangan bahasa');
    for (const l of hreflangs) if (!/href="https:\/\//.test(l)) err(`hreflang harus URL absolut: ${l}`);
    const h1 = (html.match(/<h1[\s>]/gi) ?? []).length;
    if (h1 !== 1) err(`harus tepat 1 <h1>, ditemukan ${h1}`);
    const title = html.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() ?? '';
    if (!title) err('<title> kosong');
    else if (title.length > 70 && !isNoindex) warn(`judul ${title.length} karakter (Google memotong sekitar 60-70)`);
    const desc = attr(html.match(/<meta name="description"[^>]*>/i)?.[0] ?? '', 'content') ?? '';
    if (!desc) err('meta description kosong');
    else if ((desc.length < 50 || desc.length > 170) && !isNoindex && !is404) warn(`meta description ${desc.length} karakter (ideal 70-160)`);
    const canonical = attr(html.match(/<link rel="canonical"[^>]*>/i)?.[0] ?? '', 'href') ?? '';
    if (!/^https:\/\//.test(canonical)) err(`canonical harus URL absolut https, ditemukan "${canonical}"`);
    if (!/<meta property="og:image" content="https?:\/\/[^"]+"/i.test(html)) err('og:image tidak ada');
    if (!/<meta name="robots"/i.test(html)) err('meta robots tidak ada');

    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
      try {
        const ld = JSON.parse(m[1]);
        if (!ld['@context']) err('JSON-LD tanpa @context');
      } catch (e) {
        err(`JSON-LD tidak valid: ${e.message}`);
      }
    }

    for (const img of html.match(/<img\b[^>]*>/gi) ?? []) {
      const src = attr(img, 'src') ?? '?';
      if (attr(img, 'alt') === undefined) err(`<img> tanpa atribut alt: ${src}`);
      if (!attr(img, 'width') || !attr(img, 'height')) {
        // Images inside article bodies come from the editor; the CSS keeps them responsive, but missing
        // dimensions can shift layout. Warn rather than fail, so one old image does not block publishing.
        warn(`<img> tanpa width/height (risiko CLS): ${src}`);
      }
    }

    for (const a of html.match(/<a\b[^>]*\shref="\/[^"]*"[^>]*>/gi) ?? []) {
      const href = attr(a, 'href');
      if (!href || href.startsWith('//') || href.startsWith('/cdn-cgi/')) continue;
      if (!routeExists(dist, href, redirects)) err(`tautan internal rusak: ${href}`);
    }

    const blocking = (html.match(/<link rel="stylesheet"[^>]*>/gi) ?? []).length;
    // /cari loads Pagefind's stylesheet; calculator pages add /styles/calc.css, hero pages /styles/hero.css, game pages /styles/game.css.
    if (blocking > (PARTY_PAGES.includes(page) ? 3 : page.startsWith('/kalkulator') || page.startsWith('/hero-ml') || page.startsWith('/game-online') || page.startsWith('/en/games') || page === '/pasang-iklan' ? 2 : 1) && page !== '/cari' && page !== '/en/search') warn(`${blocking} stylesheet render-blocking (target 1)`);
    for (const s of html.match(/<script\b[^>]*\ssrc="[^"]+"[^>]*>/gi) ?? []) {
      const src = attr(s, 'src');
      if (src.startsWith('/_astro/') && !page.startsWith('/kalkulator') && !BUNDLE_PAGES.includes(page)) err(`skrip bundel Astro di luar /kalkulator dan game 3D: ${src}`);
      if (!ALLOWED_SCRIPTS.some((re) => re.test(src))) err(`skrip tidak diizinkan di halaman publik: ${src}`);
      // type="module" scripts are deferred by the browser.
      if (!/\s(async|defer)[\s>=]/.test(s) && !/\stype="module"/.test(s) && !src.startsWith('/pagefind/')) err(`skrip render-blocking (tanpa async/defer): ${src}`);
    }
  }

  if (cssKB > BUDGET.cssKB) warnings.push(`site.css ${cssKB.toFixed(1)} KB melebihi anggaran ${BUDGET.cssKB} KB`);
  const shownWarnings = warnings.slice(0, 40);
  for (const w of shownWarnings) console.warn(`[seo] peringatan  ${w}`);
  if (warnings.length > shownWarnings.length) console.warn(`[seo] ... dan ${warnings.length - shownWarnings.length} peringatan lain`);
  for (const e of errors) console.error(`[seo] ERROR  ${e}`);
  console.log(
    `[seo] ${files.length} halaman dicek: ${errors.length} error, ${warnings.length} peringatan. ` +
      `HTML terbesar ${maxHtml.kb.toFixed(1)} KB (${maxHtml.page}), CSS ${cssKB.toFixed(1)} KB.`,
  );
  return errors.length;
}
