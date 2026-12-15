// Renders public/favicon.svg into the raster icons that search engines and apps need:
// Google Search shows a site icon only from a square bitmap whose size is a multiple of 48px, and many
// crawlers, chat apps and older browsers ignore SVG favicons. Run after changing favicon.svg:
//   node scripts/favicons.mjs
// The outputs are committed in public/ (they are small and only change with the logo).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const pub = join(import.meta.dirname, '..', 'public');
// The logo is a full-bleed square (no rounded corners) at every size: search engines, iOS and Android apply their own
// mask, and Google shows it as the fallback thumbnail for pages it has no image for yet.
const svg = readFileSync(join(pub, 'favicon.svg'), 'utf8');

const png = (source, size) => Buffer.from(new Resvg(source, { fitTo: { mode: 'width', value: size } }).render().asPng());

for (const size of [48, 96, 192, 512]) writeFileSync(join(pub, `favicon-${size}.png`), png(svg, size));
writeFileSync(join(pub, 'apple-touch-icon.png'), png(svg, 180));

// favicon.ico with PNG-compressed 16, 32 and 48px images (supported by every browser since Windows Vista).
const images = [16, 32, 48].map((size) => ({ size, data: png(svg, size) }));
const header = Buffer.alloc(6 + 16 * images.length);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(images.length, 4);
let offset = header.length;
images.forEach(({ size, data }, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(size, e); // width
  header.writeUInt8(size, e + 1); // height
  header.writeUInt8(0, e + 2); // palette
  header.writeUInt8(0, e + 3); // reserved
  header.writeUInt16LE(1, e + 4); // color planes
  header.writeUInt16LE(32, e + 6); // bits per pixel
  header.writeUInt32LE(data.length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += data.length;
});
writeFileSync(join(pub, 'favicon.ico'), Buffer.concat([header, ...images.map((x) => x.data)]));

writeFileSync(
  join(pub, 'site.webmanifest'),
  JSON.stringify(
    {
      name: 'Gameriz',
      short_name: 'Gameriz',
      icons: [
        { src: '/favicon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/favicon-512.png', sizes: '512x512', type: 'image/png' },
      ],
      theme_color: '#ffffff',
      background_color: '#ffffff',
      display: 'browser',
    },
    null,
    2,
  ) + '\n',
);
console.log('[favicons] favicon.ico, favicon-{48,96,192,512}.png, apple-touch-icon.png, site.webmanifest');
