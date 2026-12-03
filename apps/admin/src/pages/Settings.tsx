import { useEffect, useState } from 'react';
import type { AllSettings, MenuItem } from '@gameriz/shared';
import { api } from '../lib/api';
import { useApp } from '../App';

// CMS-8: site settings, menus, featured content, social links, /link page, SEO & analytics.

const CALC_MENU_ITEM = { label: 'Kalkulator', url: '/kalkulator' };
const toLines = (items: { label: string; url: string }[]) => items.map((i) => `${i.label} | ${i.url}`).join('\n');
const fromLines = (s: string) =>
  s.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter(([a, b]) => a && b).map(([label, url]) => ({ label, url }));
const toIds = (ids: number[]) => ids.join(', ');
const fromIds = (s: string) => s.split(',').map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n > 0);

export function Settings() {
  const { reloadSettings, categories } = useApp();
  const [s, setS] = useState<AllSettings | null>(null);
  const [menus, setMenus] = useState<{ header: string; footer: string }>({ header: '', footer: '' });
  const [linkItems, setLinkItems] = useState('');
  const [home, setHome] = useState({ hero: '', picks: '', popular: '', featured: '' });
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.get<AllSettings>('/settings').then((r) => {
      setS(r);
      setLinkItems(toLines(r.link_page.items));
      setHome({
        hero: r.home.hero_post_id ? String(r.home.hero_post_id) : '',
        picks: toIds(r.home.pick_post_ids),
        popular: toIds(r.home.popular_post_ids),
        featured: toIds(r.home.featured_category_ids),
      });
    });
    api.get<Record<string, MenuItem[]>>('/settings/menus').then((m) => setMenus({ header: toLines(m.header ?? []), footer: toLines(m.footer ?? []) }));
  }, []);

  if (!s) return <p>Memuat…</p>;

  async function saveKey<K extends keyof AllSettings>(key: K, value: AllSettings[K]) {
    try {
      await api.put(`/settings/${key}`, value);
      setMsg('Tersimpan. Situs akan diperbarui dalam beberapa menit.');
      reloadSettings();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function saveMenu(loc: 'header' | 'footer') {
    try {
      await api.put(`/settings/menus/${loc}`, fromLines(menus[loc]));
      setMsg(`Menu ${loc} tersimpan. Situs akan diperbarui dalam beberapa menit.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  // What the site shows while the header menu is empty: active channels in order, then Kalkulator.
  const defaultHeader = toLines([
    ...categories.filter((c) => c.active).sort((a, b) => a.sort_order - b.sort_order).map((c) => ({ label: c.name, url: `/${c.slug}` })),
    CALC_MENU_ITEM,
  ]);
  const hasCalc = fromLines(menus.header).some((m) => m.url === CALC_MENU_ITEM.url);

  const upd = <K extends keyof AllSettings>(key: K, patch: Partial<AllSettings[K]>) => setS({ ...s, [key]: { ...s[key], ...patch } });

  return (
    <div className="narrow">
      {msg && <p className="notice">{msg}</p>}

      <section className="box form">
        <h3>Identitas situs</h3>
        <label>Nama situs<input value={s.site.name} onChange={(e) => upd('site', { name: e.target.value })} /></label>
        <label>Tagline<input value={s.site.tagline} onChange={(e) => upd('site', { tagline: e.target.value })} /></label>
        <label>Deskripsi (meta beranda)<textarea rows={2} value={s.site.description} onChange={(e) => upd('site', { description: e.target.value })} /></label>
        <label>Tagline (English, untuk /en)<input value={s.site.tagline_en ?? ''} onChange={(e) => upd('site', { tagline_en: e.target.value })} /></label>
        <label>Deskripsi (English, meta beranda /en)<textarea rows={2} value={s.site.description_en ?? ''} onChange={(e) => upd('site', { description_en: e.target.value })} /></label>
        <label>URL situs<input value={s.site.url} onChange={(e) => upd('site', { url: e.target.value })} /></label>
        <label>URL logo (https://, unggah di Media lalu salin URL)<input value={s.site.logo_url} onChange={(e) => upd('site', { logo_url: e.target.value })} /></label>
        <label>Nama organisasi/penerbit (schema publisher)<input value={s.site.organization_name} onChange={(e) => upd('site', { organization_name: e.target.value })} /></label>
        <button className="btn primary" onClick={() => saveKey('site', s.site)}>Simpan</button>
      </section>

      <section className="box form">
        <h3>Menu</h3>
        <p className="muted small">
          Satu per baris: <code>Label | /url</code>, urutan baris = urutan di header. Menu header kosong = kanal aktif + Kalkulator.
          Halaman kalkulator ada di <code>/kalkulator</code>.
        </p>
        <label>Header<textarea rows={7} value={menus.header} placeholder={defaultHeader} onChange={(e) => setMenus({ ...menus, header: e.target.value })} /></label>
        <div className="row">
          <button className="btn" onClick={() => saveMenu('header')}>Simpan menu header</button>
          {!menus.header.trim() && (
            <button className="btn small" onClick={() => setMenus({ ...menus, header: defaultHeader })}>Isi dengan menu bawaan untuk diedit</button>
          )}
          {menus.header.trim() !== '' && !hasCalc && (
            <button className="btn small" onClick={() => setMenus({ ...menus, header: `${menus.header.trimEnd()}\n${toLines([CALC_MENU_ITEM])}` })}>+ Tambah Kalkulator</button>
          )}
        </div>
        <label>Footer<textarea rows={5} value={menus.footer} onChange={(e) => setMenus({ ...menus, footer: e.target.value })} /></label>
        <button className="btn" onClick={() => saveMenu('footer')}>Simpan menu footer</button>
      </section>

      <section className="box form">
        <h3>Beranda</h3>
        <p className="muted small">Isi ID artikel (angka di URL editor). Kosong = otomatis artikel terbaru.</p>
        <label>Berita utama (1 ID)<input value={home.hero} onChange={(e) => setHome({ ...home, hero: e.target.value })} /></label>
        <label>4 berita pilihan (ID, pisahkan koma)<input value={home.picks} onChange={(e) => setHome({ ...home, picks: e.target.value })} /></label>
        <label>Terpopuler (ID, pisahkan koma)<input value={home.popular} onChange={(e) => setHome({ ...home, popular: e.target.value })} /></label>
        <label>Kategori unggulan di beranda (ID kategori, urut)<input value={home.featured} onChange={(e) => setHome({ ...home, featured: e.target.value })} /></label>
        <button
          className="btn primary"
          onClick={() =>
            saveKey('home', {
              hero_post_id: fromIds(home.hero)[0] ?? null,
              pick_post_ids: fromIds(home.picks).slice(0, 4),
              popular_post_ids: fromIds(home.popular).slice(0, 10),
              featured_category_ids: fromIds(home.featured),
            })
          }
        >
          Simpan
        </button>
      </section>

      <section className="box form">
        <h3>Media sosial</h3>
        {(Object.keys(s.social) as (keyof AllSettings['social'])[]).map((k) => (
          <label key={k}>{k}<input value={s.social[k]} placeholder="https://" onChange={(e) => upd('social', { [k]: e.target.value })} /></label>
        ))}
        <button className="btn primary" onClick={() => saveKey('social', s.social)}>Simpan</button>
      </section>

      <section className="box form">
        <h3>Halaman /link (pengganti Linktree)</h3>
        <label>Judul<input value={s.link_page.title} onChange={(e) => upd('link_page', { title: e.target.value })} /></label>
        <label>Intro<input value={s.link_page.intro} onChange={(e) => upd('link_page', { intro: e.target.value })} /></label>
        <label>Tautan tetap di atas (satu per baris: <code>Label | URL</code>)<textarea rows={4} value={linkItems} onChange={(e) => setLinkItems(e.target.value)} /></label>
        <label>Jumlah artikel terbaru<input type="number" min={0} max={20} value={s.link_page.latest_count} onChange={(e) => upd('link_page', { latest_count: Number(e.target.value) })} /></label>
        <button className="btn primary" onClick={() => saveKey('link_page', { ...s.link_page, items: fromLines(linkItems) })}>Simpan</button>
        <p className="muted small">Pasang di bio: <code>{s.site.url}/link?utm_source=tiktok&amp;utm_medium=social&amp;utm_campaign=bio</code> (ganti tiktok dengan instagram/youtube).</p>
      </section>

      <section className="box form">
        <h3>SEO & analytics</h3>
        <label>Google Search Console verification (isi content meta tag)<input value={s.seo.google_site_verification} onChange={(e) => upd('seo', { google_site_verification: e.target.value })} /></label>
        <label>Cloudflare Web Analytics token<input value={s.seo.cf_analytics_token} onChange={(e) => upd('seo', { cf_analytics_token: e.target.value })} /></label>
        <label>Baris tambahan robots.txt<textarea rows={3} value={s.seo.robots_extra} onChange={(e) => upd('seo', { robots_extra: e.target.value })} /></label>
        <button className="btn primary" onClick={() => saveKey('seo', s.seo)}>Simpan</button>
      </section>
    </div>
  );
}
