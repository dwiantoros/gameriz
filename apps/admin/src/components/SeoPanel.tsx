import { countWords } from '@gameriz/shared';

// CMS-5 + SEO section of the PRD: meta fields with counters, Google preview, and pre-publish checks.

export function Counter({ value, min, max }: { value: string; min: number; max: number }) {
  const n = value.length;
  const cls = n === 0 ? 'muted' : n < min || n > max ? 'warn' : 'ok';
  return (
    <span className={`counter ${cls}`}>
      {n} karakter (ideal {min}–{max})
    </span>
  );
}

export function GooglePreview({ url, title, description }: { url: string; title: string; description: string }) {
  return (
    <div className="serp">
      <div className="serp-url">{url}</div>
      <div className="serp-title">{title.length > 60 ? title.slice(0, 60) + '…' : title || 'Judul artikel'}</div>
      <div className="serp-desc">{description.length > 160 ? description.slice(0, 160) + '…' : description || 'Meta description akan tampil di sini.'}</div>
    </div>
  );
}

export interface SeoCheckInput {
  title: string;
  metaTitle: string;
  metaDescription: string;
  html: string;
  hasFeatured: boolean;
  featuredAlt: string;
  focusKeyword: string;
  keyPoints: string;
  siteHost: string;
}

export function seoChecks(i: SeoCheckInput): { ok: boolean; text: string }[] {
  const out: { ok: boolean; text: string }[] = [];
  const t = i.metaTitle || i.title;
  out.push({ ok: t.length > 0 && t.length <= 60, text: `Judul SEO ${t.length}/60 karakter` });
  out.push({ ok: i.metaDescription.length >= 70 && i.metaDescription.length <= 160, text: 'Meta description 70–160 karakter' });
  out.push({ ok: i.hasFeatured, text: 'Ada gambar utama' });
  out.push({ ok: !i.hasFeatured || i.featuredAlt.trim().length > 0, text: 'Alt text gambar utama terisi' });
  const doc = new DOMParser().parseFromString(i.html, 'text/html');
  const imgsNoAlt = [...doc.querySelectorAll('img')].filter((img) => !img.getAttribute('alt')).length;
  out.push({ ok: imgsNoAlt === 0, text: imgsNoAlt ? `${imgsNoAlt} gambar di isi tanpa alt text` : 'Semua gambar di isi punya alt text' });
  const internal = [...doc.querySelectorAll('a[href]')].some((a) => {
    const h = a.getAttribute('href') ?? '';
    return h.startsWith('/') || h.includes(i.siteHost);
  });
  out.push({ ok: internal, text: 'Ada tautan internal ke artikel lain' });
  const points = i.keyPoints.split('\n').filter((l) => l.trim()).length;
  out.push({ ok: points >= 2, text: points ? `${points} poin penting (disarankan 2–5)` : 'Isi "Poin penting" agar mudah dikutip Google & AI' });
  const subheads = doc.querySelectorAll('h2, h3').length;
  out.push({ ok: subheads >= 2, text: `${subheads} subjudul H2/H3 (disarankan ≥ 2 agar struktur jelas)` });
  const words = countWords(i.html);
  out.push({ ok: words >= 300, text: `Panjang isi ${words} kata (disarankan ≥ 300)` });
  const kw = i.focusKeyword.trim().toLowerCase();
  if (kw) {
    const firstP = doc.querySelector('p')?.textContent?.toLowerCase() ?? '';
    const subheads = [...doc.querySelectorAll('h2, h3')].map((h) => h.textContent?.toLowerCase() ?? '');
    out.push({ ok: t.toLowerCase().includes(kw), text: 'Kata kunci fokus ada di judul' });
    out.push({ ok: firstP.includes(kw), text: 'Kata kunci fokus ada di paragraf pertama' });
    out.push({ ok: subheads.some((s) => s.includes(kw)), text: 'Kata kunci fokus ada di subjudul' });
  }
  return out;
}
