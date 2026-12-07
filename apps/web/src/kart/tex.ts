// Tekstur prosedural (digambar di canvas saat game dimuat, tanpa file gambar): aspal, curb, tanah, dinding pembatas,
// papan kotak-kotak garis start, kotak item, pad turbo, jendela gedung, cahaya lembut, dan spanduk teks.
import * as THREE from 'three';

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

let maxAniso = 4;
export function setAniso(n: number) {
  maxAniso = n;
}

function toTex(c: HTMLCanvasElement, repeat = true, color = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, r: () => number, cols: string[], size = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[(r() * cols.length) | 0];
    const s = size * (0.5 + r());
    g.fillRect(r() * w, r() * h, s, s);
  }
}

function shade(hex: string, k: number) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return '#' + c.getHexString();
}

/** Aspal: bintik kerikil, bekas ban gelap, garis tepi putih. Lebar tekstur = lebar jalan, 1 ulangan = 2x lebar. */
export function asphalt(base: string, night = false) {
  const [c, g] = canvas(512, 1024);
  const r = rng(7);
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 1024);
  speckle(g, 512, 1024, 26000, r, [shade(base, 0.82), shade(base, 1.18), shade(base, 0.7), shade(base, 1.3)], 2);
  // bekas ban
  g.globalAlpha = 0.18;
  g.fillStyle = shade(base, 0.55);
  for (const x of [150, 200, 312, 362]) g.fillRect(x, 0, 22, 1024);
  g.globalAlpha = 1;
  // tambalan
  for (let i = 0; i < 7; i++) {
    g.fillStyle = shade(base, 0.88 + r() * 0.08);
    g.globalAlpha = 0.5;
    g.fillRect(40 + r() * 400, r() * 1000, 30 + r() * 60, 20 + r() * 80);
  }
  g.globalAlpha = 1;
  g.fillStyle = night ? '#e8e2ff' : '#f3f1ea';
  g.fillRect(14, 0, 9, 1024);
  g.fillRect(489, 0, 9, 1024);
  // garis tengah putus-putus
  g.fillStyle = night ? '#ffd84a' : '#f6f2e4';
  g.globalAlpha = 0.85;
  for (let y = 0; y < 1024; y += 256) g.fillRect(250, y + 40, 12, 140);
  g.globalAlpha = 1;
  return toTex(c);
}

export function curb(a = '#d62c2c', b = '#f4f1ea') {
  const [c, g] = canvas(32, 128);
  g.fillStyle = a;
  g.fillRect(0, 0, 32, 64);
  g.fillStyle = b;
  g.fillRect(0, 64, 32, 64);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(0, 0, 3, 128);
  return toTex(c);
}

export function noiseGround(a: string, b: string, seed = 3, grass = false) {
  const [c, g] = canvas(512, 512);
  const r = rng(seed);
  g.fillStyle = a;
  g.fillRect(0, 0, 512, 512);
  // gumpalan warna besar (tile mulus: gambar juga di sisi seberang)
  for (let i = 0; i < 90; i++) {
    const x = r() * 512, y = r() * 512, rad = 20 + r() * 60;
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, b);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.35;
      g.fillStyle = gr;
      g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  g.globalAlpha = 1;
  speckle(g, 512, 512, grass ? 30000 : 18000, r, [shade(a, 0.8), shade(a, 1.15), shade(b, 0.9), shade(b, 1.2)], grass ? 2.4 : 1.6);
  if (grass) {
    g.globalAlpha = 0.5;
    for (let i = 0; i < 5000; i++) {
      g.strokeStyle = r() > 0.5 ? shade(a, 1.3) : shade(b, 0.75);
      const x = r() * 512, y = r() * 512;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 4);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  return toTex(c);
}

/** Dinding pembatas: blok merah-putih (siang) atau panel gelap dengan garis neon (malam). */
export function wall(night: boolean) {
  const [c, g] = canvas(256, 64);
  if (night) {
    g.fillStyle = '#1b1a24';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#2a2936';
    for (let x = 0; x < 256; x += 64) g.fillRect(x + 2, 8, 60, 40);
    g.fillStyle = '#29e7ff';
    g.fillRect(0, 52, 256, 6);
    g.fillStyle = '#ff3fb4';
    g.fillRect(0, 2, 256, 3);
  } else {
    for (let x = 0; x < 256; x += 64) {
      g.fillStyle = (x / 64) % 2 ? '#f4f1ea' : '#d8322f';
      g.fillRect(x, 0, 64, 64);
    }
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, 56, 256, 8);
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(0, 0, 256, 4);
  }
  return toTex(c);
}

export function checker() {
  const [c, g] = canvas(256, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) {
    g.fillStyle = (x + y) % 2 ? '#111' : '#f5f5f5';
    g.fillRect(x * 16, y * 16, 16, 16);
  }
  return toTex(c);
}

export function itemBox() {
  const [c, g] = canvas(128, 128);
  const gr = g.createLinearGradient(0, 0, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(1, 'rgba(255,255,255,0.35)');
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = gr;
  g.lineWidth = 10;
  g.strokeRect(5, 5, 118, 118);
  g.font = '900 86px system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.shadowColor = 'rgba(0,0,0,0.35)';
  g.shadowBlur = 6;
  g.fillText('?', 64, 70);
  return toTex(c, false);
}

export function chevrons() {
  const [c, g] = canvas(128, 256);
  g.clearRect(0, 0, 128, 256);
  for (let i = 0; i < 2; i++) {
    const y = i * 128;
    const gr = g.createLinearGradient(0, y + 110, 0, y + 20);
    gr.addColorStop(0, '#ff7a00');
    gr.addColorStop(1, '#ffe14a');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(14, y + 104);
    g.lineTo(64, y + 30);
    g.lineTo(114, y + 104);
    g.lineTo(90, y + 104);
    g.lineTo(64, y + 66);
    g.lineTo(38, y + 104);
    g.closePath();
    g.fill();
  }
  return toTex(c);
}

/** Jendela gedung untuk emissiveMap: kotak menyala acak. */
export function windows(seed: number) {
  const [c, g] = canvas(128, 256);
  const r = rng(seed);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 256);
  const cols = ['#ffd27a', '#ffe9b5', '#9fe7ff', '#ff9ad8', '#fff3d6'];
  for (let y = 6; y < 256; y += 16) for (let x = 6; x < 128; x += 15) {
    if (r() < 0.55) {
      g.fillStyle = cols[(r() * cols.length) | 0];
      g.globalAlpha = 0.5 + r() * 0.5;
      g.fillRect(x, y, 9, 10);
    }
  }
  g.globalAlpha = 1;
  return toTex(c);
}

export function glow(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') {
  const [c, g] = canvas(128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.35, mid);
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return toTex(c, false);
}

/** Bayangan lembut di bawah kart dan pohon. */
export function blob() {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)');
  gr.addColorStop(0.6, 'rgba(0,0,0,0.25)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return toTex(c, false);
}

export function banner(text: string, bg: string, fg: string, w = 1024, h = 160, sub = '') {
  const [c, g] = canvas(w, h);
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, bg);
  gr.addColorStop(1, shade(bg, 0.6));
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.15)';
  g.fillRect(0, 0, w, 8);
  g.font = `900 italic ${Math.round(h * 0.56)}px "Barlow Condensed", system-ui, Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = fg;
  g.fillText(text, w / 2, h * (sub ? 0.42 : 0.53));
  if (sub) {
    g.font = `700 ${Math.round(h * 0.18)}px system-ui, Arial, sans-serif`;
    g.globalAlpha = 0.85;
    g.fillText(sub, w / 2, h * 0.82);
  }
  return toTex(c, false);
}

/** Label nama di atas kart pemain lain. */
export function nameTag(text: string, color: string) {
  const [c, g] = canvas(256, 64);
  g.font = '800 34px system-ui, Arial, sans-serif';
  const w = Math.min(248, g.measureText(text).width + 34);
  g.fillStyle = 'rgba(10,12,20,0.7)';
  g.beginPath();
  g.roundRect((256 - w) / 2, 8, w, 46, 23);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.arc((256 - w) / 2 + 20, 31, 8, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(text, (256 - w) / 2 + 34, 32, w - 44);
  return toTex(c, false);
}

/** Gradasi vertikal untuk sisi gunung/gedung jauh. */
export function water() {
  const [c, g] = canvas(256, 256);
  const r = rng(11);
  g.fillStyle = '#2a8fc4';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) {
    g.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(10,60,110,0.35)';
    g.lineWidth = 1 + r() * 2;
    const x = r() * 256, y = r() * 256, l = 6 + r() * 18;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + l / 2, y - 3, x + l, y);
    g.stroke();
  }
  return toTex(c);
}

// ------------------------------------------------------------------ kart realistis: dekal, nomor, wearpack, helm, ban
const cache = new Map<string, THREE.CanvasTexture>();
function cached(key: string, make: () => THREE.CanvasTexture) {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
}

/** Side pod: warna dasar, garis diagonal kontras, lingkaran nomor (UV planar dari samping). */
export function kartDecal(color: string, num: number) {
  return cached(`decal|${color}|${num}`, () => {
    const [c, g] = canvas(512, 128);
    g.fillStyle = color;
    g.fillRect(0, 0, 512, 128);
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0.18)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0)');
    gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(40, 128); g.lineTo(150, 0); g.lineTo(190, 0); g.lineTo(80, 128); g.fill();
    g.fillStyle = shade(color, 0.55);
    g.beginPath();
    g.moveTo(92, 128); g.lineTo(202, 0); g.lineTo(222, 0); g.lineTo(112, 128); g.fill();
    g.fillStyle = '#f7f7f5';
    g.beginPath();
    g.arc(330, 64, 44, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111';
    g.font = '900 64px "Barlow Condensed", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(num), 330, 68);
    return toTex(c, false);
  });
}

/** Pelat nomor depan: kuning dengan angka hitam (gaya balap kart). */
export function numberPlate(num: number) {
  return cached(`plate|${num}`, () => {
    const [c, g] = canvas(256, 192);
    g.fillStyle = '#f5d21f';
    g.fillRect(0, 0, 256, 192);
    g.strokeStyle = '#111';
    g.lineWidth = 8;
    g.strokeRect(6, 6, 244, 180);
    g.fillStyle = '#111';
    g.font = '900 150px "Barlow Condensed", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(num), 128, 104);
    return toTex(c, false);
  });
}

/** Wearpack: warna tim dengan panel bahu gelap, garis samping putih, jahitan. */
export function suitTex(color: string) {
  return cached(`suit|${color}`, () => {
    const [c, g] = canvas(256, 256);
    g.fillStyle = color;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(0,0,0,0.38)';
    g.fillRect(0, 0, 256, 70);
    g.fillStyle = '#f4f4f2';
    g.fillRect(56, 0, 14, 256);
    g.fillRect(186, 0, 14, 256);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.setLineDash([3, 3]);
    for (const x of [40, 90, 166, 216]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
    g.setLineDash([]);
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    return toTex(c, true);
  });
}

/** Helm (SphereGeometry: depan +z di u = 0.25): warna tim, garis tengah, aksen gelap. */
export function helmetTex(color: string) {
  return cached(`helmet|${color}`, () => {
    const [c, g] = canvas(512, 256);
    g.fillStyle = '#f4f4f2';
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = color;
    g.fillRect(0, 120, 512, 136);
    g.beginPath();
    g.moveTo(0, 120);
    for (let x = 0; x <= 512; x += 16) g.lineTo(x, 120 - 26 * Math.max(0, Math.cos(((x / 512) * 2 - 0.5) * Math.PI)));
    g.lineTo(512, 256); g.lineTo(0, 256); g.fill();
    // garis tengah dari depan ke belakang (u = 0.25 dan 0.75)
    g.fillStyle = color;
    g.fillRect(118, 0, 20, 130);
    g.fillRect(374, 0, 20, 130);
    g.fillStyle = shade(color, 0.5);
    g.fillRect(0, 200, 512, 10);
    return toTex(c, false);
  });
}

/** Ban slick: karet hitam dengan dinding samping abu-abu dan alur halus (UV silinder). */
export function tireTex() {
  return cached('tire', () => {
    const [c, g] = canvas(256, 64);
    g.fillStyle = '#18181b';
    g.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.25)';
      g.fillRect(Math.random() * 256, Math.random() * 64, 2, 1);
    }
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(0, 8, 256, 2);
    g.fillRect(0, 54, 256, 2);
    return toTex(c, true);
  });
}
