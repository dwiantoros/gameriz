import { MEDIA_WIDTHS } from '@gameriz/shared';

// PRD decision 2: images are compressed in the browser before upload. Each upload produces WebP
// files at 400/800/1600 px wide. Images narrower than a target are not upscaled; that variant is
// stored at the original width so every URL in a srcset exists.

export interface PreparedImage {
  width: number;
  height: number;
  variants: Record<number, Blob>;
}

const QUALITY = 0.82;

async function toWebp(bitmap: ImageBitmap, width: number): Promise<Blob> {
  const w = Math.min(width, bitmap.width);
  const h = Math.round((bitmap.height * w) / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia di browser ini.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', QUALITY));
  if (!blob || blob.type !== 'image/webp') throw new Error('Browser tidak bisa membuat WebP. Gunakan Chrome, Edge, atau Firefox terbaru.');
  return blob;
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith('image/')) throw new Error('File bukan gambar.');
  const bitmap = await createImageBitmap(file);
  try {
    const variants: Record<number, Blob> = {};
    for (const w of MEDIA_WIDTHS) variants[w] = await toWebp(bitmap, w);
    const largest = Math.min(1600, bitmap.width);
    return { width: largest, height: Math.round((bitmap.height * largest) / bitmap.width), variants };
  } finally {
    bitmap.close();
  }
}

export function buildUploadForm(file: File, img: PreparedImage, alt: string, credit: string): FormData {
  const fd = new FormData();
  fd.set('filename', file.name);
  fd.set('width', String(img.width));
  fd.set('height', String(img.height));
  fd.set('alt', alt);
  fd.set('credit', credit);
  for (const w of MEDIA_WIDTHS) fd.set(`w${w}`, new File([img.variants[w]], `${w}.webp`, { type: 'image/webp' }));
  return fd;
}
