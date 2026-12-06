// Memeriksa bentuk sirkuit Balap Kart Gaspol (src/kart/tracks.ts): radius tikungan minimum dan jarak minimum antara
// bagian lintasan yang tidak bersebelahan (pembatas tidak boleh saling tembus). Jalankan: node scripts/kart-tracks-check.mjs
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { CatmullRomCurve3, Vector3 } from 'three';

const out = await build({ entryPoints: [fileURLToPath(new URL('../src/kart/tracks.ts', import.meta.url))], bundle: true, format: 'esm', write: false, platform: 'node' });
const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
let bad = 0;
for (const t of mod.TRACKS) {
  const curve = new CatmullRomCurve3(t.pts.map(([x, z, y]) => new Vector3(x, y, z)), true, 'centripetal');
  const len = curve.getLength();
  const N = Math.round(len / 2);
  const p = curve.getSpacedPoints(N).slice(0, N);
  const edge = t.half + mod.SHOULDER;
  let minR = Infinity, minRAt = 0;
  for (let i = 0; i < N; i++) {
    const a = p[(i - 3 + N) % N], b = p[i], c = p[(i + 3) % N];
    const h1 = Math.atan2(b.x - a.x, b.z - a.z), h2 = Math.atan2(c.x - b.x, c.z - b.z);
    let d = h2 - h1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const r = (6 * len / N) / Math.max(1e-6, Math.abs(d));
    if (r < minR) { minR = r; minRAt = i / N; }
  }
  let minD = Infinity, at = '';
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const gap = Math.min(j - i, N - (j - i)) * (len / N);
    if (gap < edge * 4) continue;
    const dd = Math.hypot(p[i].x - p[j].x, p[i].z - p[j].z);
    if (dd < minD) { minD = dd; at = `${(i / N).toFixed(2)}~${(j / N).toFixed(2)}`; }
  }
  const okR = minR > edge * 1.6, okD = minD > edge * 2 + 6;
  if (!okR || !okD) bad++;
  console.log(`${t.id}: panjang ${len.toFixed(0)} m, radius min ${minR.toFixed(1)} (di ${minRAt.toFixed(2)}) ${okR ? 'ok' : 'TERLALU TAJAM'}, jarak min ${minD.toFixed(1)} (${at}) ${okD ? 'ok' : 'TERLALU DEKAT'}`);
}
if (bad) process.exit(1);
