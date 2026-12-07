// After `astro build` + Pagefind:
//  - minify the hand-written CSS/JS in public/ (Astro does not process public/)
//  - write _redirects and _headers (cache policy + Link preload headers for Cloudflare Early Hints)
//  - write the IndexNow key file when INDEXNOW_KEY is set
//  - run the on-page SEO + performance checks (fails the build on errors)
//  - warn when the static file count approaches the Workers Static Assets limit
//    (PRD: ~20,000 files per deploy on the free plan; verify).
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { transform } from 'esbuild';
import { runSeoCheck } from './seo-check.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const data = JSON.parse(await readFile(join(root, '.data', 'site.json'), 'utf8'));

// --- minify public assets
const versions = {};
// Every stylesheet and script under public/ is minified and versioned. Listed from disk, not by hand: a file missing
// from a hand-written list kept its plain URL and, with the year-long immutable cache, browsers never saw its updates.
const listed = async (dir, ext, loader) =>
  (await readdir(join(dist, dir))).filter((f) => f.endsWith(ext)).map((f) => [`${dir}/${f}`, loader]);
for (const [file, loader] of [
  ...(await listed('styles', '.css', 'css')),
  ...(await listed('scripts', '.js', 'js')),
  ...(await listed('scripts/games', '.js', 'js')),
]) {
  const path = join(dist, file);
  const src = await readFile(path, 'utf8');
  const { code } = await transform(src, { loader, minify: true, target: loader === 'css' ? ['chrome100', 'safari15', 'firefox100'] : 'es2018' });
  await writeFile(path, code);
  console.log(`[postbuild] ${file}: ${(src.length / 1024).toFixed(1)} KB -> ${(code.length / 1024).toFixed(1)} KB`);
  versions[`/${file}`] = `/${file}?v=${createHash('sha256').update(code).digest('hex').slice(0, 10)}`;
}

// --- cache busting: public/ files keep their names, so every page links them with ?v=<content hash>.
// A new deploy changes the URL whenever the file changes, so browsers never keep an old stylesheet and the
// files can be cached for a year. The fallback Worker reads the same map from /assets.json.
async function htmlFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...(await htmlFiles(join(dir, e.name))));
    else if (e.name.endsWith('.html')) out.push(join(dir, e.name));
  }
  return out;
}
for (const file of await htmlFiles(dist)) {
  const html = await readFile(file, 'utf8');
  let next = html;
  for (const [plain, versioned] of Object.entries(versions)) next = next.replaceAll(`"${plain}"`, `"${versioned}"`);
  if (next !== html) await writeFile(file, next);
}
await writeFile(join(dist, 'assets.json'), JSON.stringify(versions));

// --- _redirects (301s created by slug changes in the CMS)
const MAX_STATIC_REDIRECTS = 2000; // Cloudflare limit for static redirects; verify current number. The rest is served by the Worker from D1.
// Same rules as the CMS: a site path with one leading "/" (never "//host"), or an absolute http(s) URL.
const valid = data.redirects.filter((r) => /^\/(?![/\\])\S*$/.test(r.from_path) && /^(\/(?![/\\])|https?:\/\/)\S*$/.test(r.to_path));
const lines = valid.slice(0, MAX_STATIC_REDIRECTS).map((r) => `${r.from_path} ${r.to_path} ${r.status_code || 301}`);
await writeFile(join(dist, '_redirects'), lines.join('\n') + '\n');
if (valid.length > MAX_STATIC_REDIRECTS) {
  console.warn(`[postbuild] ${valid.length} redirect; hanya ${MAX_STATIC_REDIRECTS} ditulis ke _redirects, sisanya dilayani Worker dari D1.`);
}

// --- _headers
// Security headers for every static file. The same list is applied by the fallback Worker (worker/index.ts),
// which keeps its own copy because _headers does not apply to Worker responses.
//  - HSTS: browsers only ever use HTTPS for www.gameriz.com.
//  - CSP: no <base> hijacking, no plugins, no framing by other sites, forms only post to this site, and any
//    stray http:// subresource is upgraded. script-src is intentionally not restricted: AdSense loads scripts
//    from many rotating Google domains, and article HTML is already sanitized on save (no user scripts exist).
//  - Permissions-Policy: the site never needs camera, microphone, location, USB, or payment APIs.
const SECURITY_HEADERS = [
  ['Strict-Transport-Security', 'max-age=63072000; includeSubDomains'],
  ['X-Content-Type-Options', 'nosniff'],
  ['X-Frame-Options', 'SAMEORIGIN'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Content-Security-Policy', "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; upgrade-insecure-requests"],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=(), payment=(), serial=(), hid=()'],
  ['Cross-Origin-Opener-Policy', 'same-origin-allow-popups'],
];
// The Link header lets Cloudflare send 103 Early Hints (enable "Early Hints" in Speed settings), so the
// browser starts fetching CSS and the headline font before the HTML arrives.
await writeFile(
  join(dist, '_headers'),
  `/_astro/*
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/og/*
  Cache-Control: public, max-age=604800
/images/games/*
  Cache-Control: public, max-age=604800
/pagefind/*
  Cache-Control: public, max-age=3600
/styles/*
  Cache-Control: public, max-age=31536000, immutable
/scripts/*
  Cache-Control: public, max-age=31536000, immutable
/assets.json
  Cache-Control: no-cache
/*
${SECURITY_HEADERS.map(([k, v]) => `  ${k}: ${v}`).join('\n')}
  Link: <${versions['/styles/site.css']}>; rel=preload; as=style, </fonts/barlow-condensed-700.woff2>; rel=preload; as=font; type=font/woff2; crossorigin
`,
);

// --- IndexNow key file (Bing, Yandex, Seznam, Naver; Bing's index also feeds Copilot and ChatGPT search)
const indexNowKey = process.env.INDEXNOW_KEY;
if (indexNowKey) {
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(indexNowKey)) throw new Error('INDEXNOW_KEY harus 8-128 karakter huruf/angka/tanda minus.');
  await writeFile(join(dist, `${indexNowKey}.txt`), indexNowKey);
}

// --- on-page SEO + performance checks
const errors = await runSeoCheck(dist);

// --- file count
async function count(dir) {
  let n = 0;
  for (const e of await readdir(dir, { withFileTypes: true })) n += e.isDirectory() ? await count(join(dir, e.name)) : 1;
  return n;
}
const files = await count(dist);
const LIMIT = 20000;
console.log(`[postbuild] ${files} file statis, ${lines.length} redirect.`);
if (files > LIMIT * 0.8) console.warn(`[postbuild] PERINGATAN: ${files} file, mendekati batas ${LIMIT} file per deploy. Lihat bagian "Batas free tier" di README.`);
if (files > LIMIT || errors > 0) process.exit(1);
