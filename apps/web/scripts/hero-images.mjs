// Mengimpor gambar hero ML yang dimiliki/berlisensi redaksi ke public/hero-ml/<slug>.webp (persegi 440×440).
// <HeroEmblem /> otomatis memakai file itu; hero tanpa file tetap tampil dengan emblem inisial.
//
// Jalankan: node scripts/hero-images.mjs <folder-sumber> [--force]
//   - Nama file sumber = nama hero, bebas huruf besar/kecil dan pemisah: "Yu Zhong.png", "yu-zhong.jpg", "X.Borg.webp".
//   - Format apa saja yang dibaca sharp (png, jpg, webp, avif). Dipotong persegi dari tengah-atas (wajah biasanya di atas).
//   - Tanpa --force, file yang sudah ada di public/hero-ml dilewati.
// Di akhir dicetak daftar hero yang belum punya gambar.
import sharp from 'sharp';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'hero-ml');
const SIZE = 440;

const [src, ...flags] = process.argv.slice(2);
const force = flags.includes('--force');
if (!src || !existsSync(src)) {
  console.error('Pakai: node scripts/hero-images.mjs <folder-sumber> [--force]');
  process.exit(1);
}

// Sama dengan slugify() di @gameriz/shared, yang dipakai heroes.ts untuk slug hero.
const slugify = (s) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' dan ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);

const data = readFileSync(join(ROOT, 'src', 'lib', 'heroes-data.ts'), 'utf8');
const names = [...data.matchAll(/^\s*h\((['"])(.+?)\1,/gm)].map((m) => m[2].replace(/\\'/g, "'"));
const bySlug = new Map(names.map((n) => [slugify(n), n]));
// Cocokkan juga tanpa pemisah sama sekali ("xborg" = "x-borg").
const byFlat = new Map(names.map((n) => [slugify(n).replace(/-/g, ''), slugify(n)]));

mkdirSync(OUT, { recursive: true });
const IMG = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.tif', '.tiff']);
let done = 0, skipped = 0;
const unknown = [];

for (const file of readdirSync(src)) {
  if (!IMG.has(extname(file).toLowerCase())) continue;
  const key = slugify(basename(file, extname(file)));
  const slug = bySlug.has(key) ? key : byFlat.get(key.replace(/-/g, ''));
  if (!slug) { unknown.push(file); continue; }
  const out = join(OUT, `${slug}.webp`);
  if (existsSync(out) && !force) { skipped++; continue; }
  await sharp(join(src, file))
    .resize(SIZE, SIZE, { fit: 'cover', position: 'north' })
    .webp({ quality: 82 })
    .toFile(out);
  done++;
}

const missing = [...bySlug].filter(([slug]) => !existsSync(join(OUT, `${slug}.webp`))).map(([, n]) => n);
console.log(`Diimpor ${done}, dilewati ${skipped} (sudah ada; pakai --force untuk menimpa).`);
if (unknown.length) console.log(`Nama file tak cocok dengan hero mana pun (${unknown.length}): ${unknown.join(', ')}`);
console.log(missing.length ? `Belum punya gambar (${missing.length}/${names.length}): ${missing.join(', ')}` : `Semua ${names.length} hero sudah punya gambar.`);
