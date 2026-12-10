// Tekstur prosedural untuk game Party Kit (digambar di canvas saat game dimuat, tanpa file gambar): ubin keramik,
// paving blok, kayu, beton, lumpur, lava, air kolam, lapangan basket, kain, papan permainan, dan label nama.
// Setiap tekstur punya variasi warna, noda, dan sambungan agar permukaan tidak terlihat datar seperti kartun.
import * as THREE from 'three';
import { rng } from '../kart/tex';

export { rng };

let maxAniso = 4;
export function setAniso(n: number) {
  maxAniso = n;
}

export function cnv(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

export function toTex(c: HTMLCanvasElement, repeat = true, color = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

export function shade(hex: string, k: number) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return '#' + c.getHexString();
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, r: () => number, cols: string[], size = 2, alpha = 1) {
  g.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[(r() * cols.length) | 0];
    const s = size * (0.4 + r());
    g.fillRect(r() * w, r() * h, s, s);
  }
  g.globalAlpha = 1;
}

/** Bercak lembut berulang mulus (tile): variasi warna besar seperti noda dan pudar. */
function blotches(g: CanvasRenderingContext2D, w: number, h: number, n: number, r: () => number, col: string, alpha: number, rmin = 20, rmax = 80) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = rmin + r() * (rmax - rmin);
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, col);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = alpha;
      g.fillStyle = gr;
      g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  g.globalAlpha = 1;
}

const cache = new Map<string, THREE.Texture>();
export function cached<T extends THREE.Texture>(key: string, make: () => T): T {
  let t = cache.get(key) as T | undefined;
  if (!t) cache.set(key, (t = make()));
  return t;
}

/** Paving blok (conblock) abu-abu: pola susun bata dengan nat gelap dan lumut tipis. */
export function paving(base = '#8f8a82', seed = 5) {
  return cached(`pav|${base}|${seed}`, () => {
    const [c, g] = cnv(512, 512);
    const r = rng(seed);
    g.fillStyle = shade(base, 0.45);
    g.fillRect(0, 0, 512, 512);
    const bw = 64, bh = 32;
    for (let row = 0; row < 16; row++) {
      for (let col = -1; col < 9; col++) {
        const x = col * bw + (row % 2 ? bw / 2 : 0), y = row * bh;
        const k = 0.85 + r() * 0.3;
        g.fillStyle = shade(base, k);
        g.beginPath();
        g.roundRect(x + 2, y + 2, bw - 4, bh - 4, 4);
        g.fill();
        const gr = g.createLinearGradient(x, y, x, y + bh);
        gr.addColorStop(0, 'rgba(255,255,255,0.10)');
        gr.addColorStop(1, 'rgba(0,0,0,0.14)');
        g.fillStyle = gr;
        g.fill();
      }
    }
    speckle(g, 512, 512, 22000, r, [shade(base, 0.7), shade(base, 1.2), '#5d5a52'], 1.6, 0.6);
    blotches(g, 512, 512, 30, r, 'rgba(70,80,40,1)', 0.12, 10, 50);
    blotches(g, 512, 512, 20, r, 'rgba(20,20,20,1)', 0.12, 20, 70);
    return toTex(c);
  });
}

/** Ubin keramik mengilap satu warna dengan nat dan pantulan halus (untuk Lantai Panas). */
export function tile(color: string, seed = 1) {
  return cached(`tile|${color}|${seed}`, () => {
    const [c, g] = cnv(256, 256);
    const r = rng(seed);
    g.fillStyle = '#d9d4cb';
    g.fillRect(0, 0, 256, 256);
    const gr = g.createLinearGradient(0, 0, 256, 256);
    gr.addColorStop(0, shade(color, 1.18));
    gr.addColorStop(0.5, color);
    gr.addColorStop(1, shade(color, 0.82));
    g.fillStyle = gr;
    g.beginPath();
    g.roundRect(8, 8, 240, 240, 10);
    g.fill();
    blotches(g, 256, 256, 10, r, shade(color, 1.35), 0.18, 20, 70);
    speckle(g, 256, 256, 2500, r, [shade(color, 0.85), shade(color, 1.15)], 1.2, 0.5);
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(12, 12, 232, 232, 8);
    g.stroke();
    return toTex(c, false);
  });
}

/** Papan kayu (lantai panggung, meja, tiang): serat memanjang, simpul kayu, sambungan papan. */
export function wood(base = '#8a5a34', seed = 3, planks = 6) {
  return cached(`wood|${base}|${seed}|${planks}`, () => {
    const [c, g] = cnv(512, 512);
    const r = rng(seed);
    const pw = 512 / planks;
    for (let i = 0; i < planks; i++) {
      g.fillStyle = shade(base, 0.85 + r() * 0.3);
      g.fillRect(i * pw, 0, pw, 512);
      for (let k = 0; k < 40; k++) {
        g.strokeStyle = r() > 0.5 ? shade(base, 0.7) : shade(base, 1.2);
        g.globalAlpha = 0.25 + r() * 0.3;
        g.lineWidth = 0.6 + r() * 1.4;
        const x = i * pw + r() * pw;
        g.beginPath();
        g.moveTo(x, 0);
        for (let y = 0; y <= 512; y += 32) g.lineTo(x + Math.sin(y / 60 + k) * 2.5 + (r() - 0.5) * 1.5, y);
        g.stroke();
      }
      g.globalAlpha = 1;
      if (r() > 0.4) {
        const kx = i * pw + pw * (0.3 + r() * 0.4), ky = r() * 512;
        const kg = g.createRadialGradient(kx, ky, 0, kx, ky, 9);
        kg.addColorStop(0, shade(base, 0.4));
        kg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = kg;
        g.fillRect(kx - 12, ky - 16, 24, 32);
      }
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(i * pw, 0, 2, 512);
      const cut = r() * 512;
      g.fillRect(i * pw, cut, pw, 2);
    }
    return toTex(c);
  });
}

/** Beton cor dengan pori, retak rambut, dan noda air. */
export function concrete(base = '#9a9890', seed = 9) {
  return cached(`conc|${base}|${seed}`, () => {
    const [c, g] = cnv(512, 512);
    const r = rng(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    blotches(g, 512, 512, 60, r, shade(base, 0.75), 0.25, 20, 90);
    blotches(g, 512, 512, 40, r, shade(base, 1.2), 0.2, 20, 70);
    speckle(g, 512, 512, 26000, r, [shade(base, 0.6), shade(base, 1.25), shade(base, 0.85)], 1.4, 0.7);
    g.strokeStyle = 'rgba(40,40,40,0.35)';
    for (let i = 0; i < 6; i++) {
      g.lineWidth = 0.8;
      let x = r() * 512, y = r() * 512;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 12; k++) {
        x += (r() - 0.5) * 30;
        y += (r() - 0.3) * 20;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    return toTex(c);
  });
}

/** Rumput lapangan kampung: helai, tanah kering di beberapa titik. */
export function grass(seed = 4) {
  return cached(`grass|${seed}`, () => {
    const S = 1024;
    const [c, g] = cnv(S, S);
    const r = rng(seed);
    g.fillStyle = '#4f7d2e';
    g.fillRect(0, 0, S, S);
    // variasi warna lebar yang lembut (bagian subur, bagian kering), lalu ribuan helai tipis berkontras rendah
    blotches(g, S, S, 70, r, '#5f8f34', 0.22, 60, 200);
    blotches(g, S, S, 40, r, '#3f6a24', 0.22, 50, 160);
    blotches(g, S, S, 16, r, '#8a8350', 0.14, 30, 110);
    for (let i = 0; i < 70000; i++) {
      const x = r() * S, y = r() * S, l = 30 + r() * 22;
      g.globalAlpha = 0.22 + r() * 0.3;
      g.strokeStyle = `hsl(${85 + r() * 25},${40 + r() * 20}%,${l}%)`;
      g.lineWidth = 0.6 + r() * 0.8;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (r() - 0.5) * 4, y - 4, x + (r() - 0.5) * 6, y - 5 - r() * 8);
      g.stroke();
    }
    g.globalAlpha = 1;
    return toTex(c);
  });
}

/** Lumpur basah: coklat gelap dengan genangan mengilap. */
export function mud(seed = 8) {
  return cached(`mud|${seed}`, () => {
    const [c, g] = cnv(512, 512);
    const r = rng(seed);
    g.fillStyle = '#4a3522';
    g.fillRect(0, 0, 512, 512);
    blotches(g, 512, 512, 50, r, '#2e2015', 0.5, 20, 80);
    blotches(g, 512, 512, 30, r, '#6b4d31', 0.4, 10, 50);
    blotches(g, 512, 512, 14, r, '#8d7b66', 0.35, 10, 40);
    speckle(g, 512, 512, 12000, r, ['#3b2a1b', '#5c4229', '#241810'], 2, 0.7);
    return toTex(c);
  });
}

/** Lava: kerak hitam retak dengan cahaya oranye di celahnya (dipakai sebagai map + emissiveMap). */
export function lava(seed = 12) {
  return cached(`lava|${seed}`, () => {
    const [c, g] = cnv(512, 512);
    const r = rng(seed);
    const gr = g.createLinearGradient(0, 0, 512, 512);
    gr.addColorStop(0, '#ff7a1a');
    gr.addColorStop(0.5, '#ffb52e');
    gr.addColorStop(1, '#ff5a12');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
    blotches(g, 512, 512, 40, r, '#fff1a0', 0.35, 10, 50);
    // lempeng kerak
    for (let i = 0; i < 70; i++) {
      const x = r() * 512, y = r() * 512, s = 18 + r() * 46;
      for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
        g.fillStyle = r() > 0.5 ? '#2a1410' : '#3a1a10';
        g.beginPath();
        const n = 7;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2, rr = s * (0.6 + r() * 0.45);
          const px = x + dx + Math.cos(a) * rr, py = y + dy + Math.sin(a) * rr;
          if (k) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
        g.closePath();
        g.fill();
      }
    }
    speckle(g, 512, 512, 4000, r, ['#1b0b06', '#4a2210'], 2, 0.6);
    return toTex(c);
  });
}

/** Air kolam: biru jernih dengan kaustik cahaya. */
export function pool(seed = 6) {
  return cached(`pool|${seed}`, () => {
    const [c, g] = cnv(512, 512);
    const r = rng(seed);
    g.fillStyle = '#1f86b8';
    g.fillRect(0, 0, 512, 512);
    blotches(g, 512, 512, 40, r, '#2fb3d9', 0.4, 30, 90);
    g.strokeStyle = 'rgba(220,250,255,0.45)';
    for (let i = 0; i < 260; i++) {
      g.lineWidth = 1 + r() * 2.2;
      const x = r() * 512, y = r() * 512, l = 10 + r() * 30;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + l * 0.3, y - 6 * r(), x + l * 0.7, y + 6 * r(), x + l, y + (r() - 0.5) * 6);
      g.stroke();
    }
    return toTex(c);
  });
}

/** Kain/terpal polos dengan anyaman halus (bendera, karung goni, celemek). */
export function fabric(color: string, seed = 2, coarse = false) {
  return cached(`fab|${color}|${seed}|${coarse}`, () => {
    const [c, g] = cnv(256, 256);
    const r = rng(seed);
    g.fillStyle = color;
    g.fillRect(0, 0, 256, 256);
    const step = coarse ? 6 : 3;
    g.globalAlpha = coarse ? 0.35 : 0.18;
    for (let y = 0; y < 256; y += step) {
      g.fillStyle = shade(color, 0.7);
      g.fillRect(0, y, 256, 1);
    }
    for (let x = 0; x < 256; x += step) {
      g.fillStyle = shade(color, 1.25);
      g.fillRect(x, 0, 1, 256);
    }
    g.globalAlpha = 1;
    blotches(g, 256, 256, 12, r, shade(color, 0.75), 0.25, 15, 50);
    if (coarse) speckle(g, 256, 256, 3000, r, [shade(color, 0.6), shade(color, 1.3)], 1.4, 0.6);
    return toTex(c);
  });
}

/** Parket lapangan basket indoor/outdoor: papan memanjang dengan pernis. */
export function hardwood() {
  return wood('#c48a4f', 21, 16);
}

/** Label nama melayang di atas kepala pemain. */
export function label(text: string, color: string) {
  const [c, g] = cnv(512, 128);
  g.font = '800 62px "Barlow Condensed", system-ui, Arial, sans-serif';
  const w = Math.min(500, g.measureText(text).width + 70);
  g.fillStyle = 'rgba(10,12,20,0.78)';
  g.beginPath();
  g.roundRect((512 - w) / 2, 18, w, 86, 43);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.arc((512 - w) / 2 + 40, 61, 15, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(text, (512 - w) / 2 + 64, 64, w - 80);
  return toTex(c, false);
}

/** Sprite label nama (lebar 1.6 m di dunia). */
export function labelSprite(text: string, color: string, width = 1.6) {
  const m = new THREE.SpriteMaterial({ map: label(text, color), depthTest: false, transparent: true });
  const s = new THREE.Sprite(m);
  s.scale.set(width, width / 4, 1);
  s.renderOrder = 10;
  return s;
}

/** Bayangan lembut bulat di lantai. */
export function blob() {
  return cached('blob', () => {
    const [c, g] = cnv(64, 64);
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.6)');
    gr.addColorStop(0.6, 'rgba(0,0,0,0.25)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return toTex(c, false);
  });
}

/** Cahaya lembut (percikan, ledakan, lampu). */
export function glow(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') {
  return cached(`glow|${inner}|${mid}`, () => {
    const [c, g] = cnv(128, 128);
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner);
    gr.addColorStop(0.35, mid);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    return toTex(c, false);
  });
}

/** Asap: gumpalan abu-abu lembut. */
export function smoke() {
  return cached('smoke', () => {
    const [c, g] = cnv(128, 128);
    const r = rng(77);
    for (let i = 0; i < 14; i++) {
      const x = 34 + r() * 60, y = 34 + r() * 60, rad = 18 + r() * 26;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(255,255,255,0.35)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    }
    return toTex(c, false);
  });
}

/** Spanduk teks (papan nama lomba, papan skor). */
export function banner(text: string, bg: string, fg: string, w = 1024, h = 192, sub = '') {
  const [c, g] = cnv(w, h);
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, bg);
  gr.addColorStop(1, shade(bg, 0.65));
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  speckle(g, w, h, 4000, rng(3), ['rgba(255,255,255,0.08)', 'rgba(0,0,0,0.1)'], 2);
  g.font = `800 italic ${Math.round(h * 0.5)}px "Barlow Condensed", system-ui, Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = fg;
  g.fillText(text, w / 2, h * (sub ? 0.4 : 0.53), w - 40);
  if (sub) {
    g.font = `700 ${Math.round(h * 0.2)}px system-ui, Arial, sans-serif`;
    g.globalAlpha = 0.85;
    g.fillText(sub, w / 2, h * 0.8, w - 40);
  }
  return toTex(c, false);
}

/** Bendera merah putih kecil untuk umbul-umbul. */
export function redWhite() {
  return cached('rw', () => {
    const [c, g] = cnv(64, 64);
    g.fillStyle = '#d0202b';
    g.fillRect(0, 0, 64, 32);
    g.fillStyle = '#f4f1ea';
    g.fillRect(0, 32, 64, 32);
    return toTex(c, false);
  });
}

/** Tekstur bata ekspos untuk dinding warung dan arena. */
export function brick(base = '#9b4a32', seed = 14) {
  return cached(`brick|${base}|${seed}`, () => {
    const [c, g] = cnv(512, 512);
    const r = rng(seed);
    g.fillStyle = '#b5ab9b';
    g.fillRect(0, 0, 512, 512);
    const bw = 64, bh = 24;
    for (let row = 0; row < 22; row++) {
      for (let col = -1; col < 9; col++) {
        const x = col * bw + (row % 2 ? bw / 2 : 0), y = row * bh;
        g.fillStyle = shade(base, 0.75 + r() * 0.45);
        g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      }
    }
    speckle(g, 512, 512, 18000, r, [shade(base, 0.6), shade(base, 1.3), '#6d6255'], 1.5, 0.55);
    blotches(g, 512, 512, 20, r, 'rgba(0,0,0,1)', 0.12, 20, 80);
    return toTex(c);
  });
}

/** Keramik dinding dapur putih kecil (subway tile). */
export function kitchenTile() {
  return cached('ktile', () => {
    const [c, g] = cnv(256, 256);
    const r = rng(31);
    g.fillStyle = '#c9c6bd';
    g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
      const x = col * 64 + (row % 2 ? 32 : 0), y = row * 32;
      const gr = g.createLinearGradient(x, y, x, y + 32);
      gr.addColorStop(0, '#fbfaf6');
      gr.addColorStop(1, '#e4e1d8');
      g.fillStyle = gr;
      g.fillRect(x + 2, y + 2, 60, 28);
    }
    blotches(g, 256, 256, 8, r, 'rgba(150,120,60,1)', 0.08, 10, 40);
    return toTex(c);
  });
}
