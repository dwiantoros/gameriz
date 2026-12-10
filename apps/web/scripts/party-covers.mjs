// Sampul game Party Kit: difoto langsung dari adegan 3D game itu sendiri (bukan ilustrasi SVG seperti game-covers.mjs),
// agar gambar kartu sama persis dengan yang dilihat pemain. Halaman game dibuka dengan ?cover=1: host menjalankan demo,
// memanggil game.cover() untuk mengatur kamera dan pose, lalu menandai document.body.dataset.cover = 'ready'.
// Hasilnya disimpan sebagai public/images/games/<slug>-{256,512,1024}.webp.
// Jalankan dengan server dev aktif:  node scripts/party-covers.mjs [base-url] [slug ...]
//   base-url bawaan http://localhost:4321; tanpa slug = semua game Party Kit.
import sharp from 'sharp';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'images', 'games');
const SIZES = [256, 512, 1024];

const reg = readFileSync(join(ROOT, 'src', 'party', 'registry.ts'), 'utf8');
const ALL = [...reg.matchAll(/^\s+'([a-z0-9-]+)': \(\) => import/gm)].map((m) => m[1]);

const args = process.argv.slice(2);
const base = (args[0]?.startsWith('http') ? args.shift() : 'http://localhost:4321').replace(/\/$/, '');
const slugs = args.length ? args : ALL;
const bad = slugs.filter((s) => !ALL.includes(s));
if (bad.length) {
  console.error(`Bukan game Party Kit: ${bad.join(', ')}`);
  process.exit(1);
}

mkdirSync(OUT, { recursive: true });
const browser = await launch({ width: 1024, height: 1024 });
let failed = 0;
try {
  for (const slug of slugs) {
    const page = await browser.page();
    const tmp = join(tmpdir(), `party-cover-${slug}.png`);
    await page.goto(`${base}/game-online/${slug}?cover=1`);
    const ok = await page.until('document.body.dataset.cover === "ready"', 240000);
    if (!ok) {
      console.error(`${slug}: sampul tidak siap dalam 4 menit\n${page.logs.slice(-10).join('\n')}`);
      failed++;
      await page.close();
      continue;
    }
    await page.shot(tmp);
    await page.close();
    let bytes = 0;
    for (const w of SIZES) {
      const buf = await sharp(tmp).resize(w, w).webp({ quality: w > 512 ? 78 : 82, effort: 6 }).toBuffer();
      writeFileSync(join(OUT, `${slug}-${w}.webp`), buf);
      bytes += buf.length;
    }
    rmSync(tmp, { force: true });
    console.log(`${slug}: ${(bytes / 1024).toFixed(0)} KB`);
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
