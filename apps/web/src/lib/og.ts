import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

// Open Graph images with the article title, generated at build time (no Worker CPU used).
// They make links look good when shared on WhatsApp, Facebook, and X.

function font(pkg: string, file: string): Buffer {
  for (const dir of [join(process.cwd(), 'node_modules'), join(process.cwd(), '..', '..', 'node_modules')]) {
    const p = join(dir, '@fontsource', pkg, 'files', file);
    if (existsSync(p)) return readFileSync(p);
  }
  throw new Error(`Font ${file} tidak ditemukan. Jalankan npm install.`);
}

let fonts: { name: string; data: Buffer; weight: 400 | 700; style: 'normal' }[] | null = null;
const getFonts = () =>
  (fonts ??= [
    { name: 'Inter', data: font('inter', 'inter-latin-600-normal.woff'), weight: 400, style: 'normal' },
    { name: 'Display', data: font('barlow-condensed', 'barlow-condensed-latin-700-normal.woff'), weight: 700, style: 'normal' },
  ]);

type El = { type: string; props: { style?: Record<string, unknown>; children?: unknown } };
const h = (type: string, style: Record<string, unknown>, children?: unknown): El => ({ type, props: { style, children } });

export async function ogPng(opts: { title: string; kicker: string; site: string; brand: string; color: string }): Promise<Uint8Array> {
  const title = opts.title.length > 110 ? opts.title.slice(0, 107) + '…' : opts.title;
  const size = title.length > 70 ? 74 : 88;
  const VOLT = '#c6f135';
  const tree = h('div', {
    width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
    padding: '56px 72px 52px', backgroundColor: '#0d0e11', color: '#fff', fontFamily: 'Inter',
    borderBottom: `14px solid ${VOLT}`,
  }, [
    h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between' }, [
      h('div', { display: 'flex', fontFamily: 'Display', fontSize: 32, textTransform: 'uppercase', letterSpacing: 2, backgroundColor: opts.color, padding: '6px 16px 4px', borderRadius: 6 }, opts.kicker),
      h('div', { display: 'flex', alignItems: 'flex-end', fontFamily: 'Display', fontSize: 44, textTransform: 'uppercase' }, [
        h('span', {}, opts.brand),
        h('span', { width: 14, height: 14, backgroundColor: VOLT, marginLeft: 4, marginBottom: 10 }),
      ]),
    ]),
    h('div', { display: 'flex', fontFamily: 'Display', fontSize: size, lineHeight: 1.0, maxWidth: 1040 }, title),
    h('div', { display: 'flex', fontSize: 26, color: '#a8adb8' }, opts.site),
  ]);
  const svg = await satori(tree as never, { width: 1200, height: 630, fonts: getFonts() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
