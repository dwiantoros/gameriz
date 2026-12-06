import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { FOOTER_MAX_COLUMNS, MENU_MAX_ITEMS, safeLinkUrl, type FooterColumn, type MenuItem } from '@gameriz/shared';
import { api } from '../lib/api';
import { useApp } from '../App';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';

// Visual editor for the site's header menu and footer columns (table `menus`, read by the public site at build time).
// Header: [] = automatic (active channels, then Game, Hero ML, Kalkulator).
// Footer: no columns = automatic (Kanal + site pages marked "Tampil di footer" + Pasang Iklan). RSS and the language
// switch always close the last column.
// English edition: the same items, each linked to its /en counterpart and labelled with label_en (or the counterpart's
// English name). Items with no English page are left out there (see apps/web/src/lib/data.ts, toEn).

type Tab = 'header' | 'footer';
type Lang = 'id' | 'en';
/** Where an item leads in the English edition: url null = not shown there. maybe = only when the hub has English articles. */
interface EnInfo {
  url: string | null;
  name: string;
  maybe?: boolean;
}
type EnOf = (url: string) => EnInfo;
interface Row extends MenuItem {
  key: number;
  label_en: string;
}
interface Col {
  key: number;
  title: string;
  title_en: string;
  source: FooterColumn['source'];
  items: Row[];
}
interface Suggestion extends MenuItem {
  group: string;
  hint?: string;
}
interface Draft {
  header: Row[];
  footer: Col[];
}

const FEATURES: MenuItem[] = [
  { label: 'Game', url: '/game-online' },
  { label: 'Hero ML', url: '/hero-ml' },
  { label: 'Kalkulator', url: '/kalkulator' },
];
const PASANG_IKLAN: MenuItem = { label: 'Pasang Iklan', url: '/pasang-iklan' };
const EXTRA_LINKS: MenuItem[] = [PASANG_IKLAN, { label: 'Cari', url: '/cari' }, { label: 'Link (bio)', url: '/link' }];
// Same colors as the public site (apps/web/src/lib/data.ts), so the preview underline matches.
const CHANNEL_COLORS: Record<string, string> = {
  berita: '#e5251b',
  gaming: '#7c3aed',
  teknologi: '#0a7cff',
  'kebutuhan-publik': '#0f9d58',
  finansial: '#d97706',
};
const FALLBACK_COLORS = ['#db2777', '#0891b2', '#65a30d', '#9333ea', '#ea580c'];

let seq = 0;
const withKeys = (items: MenuItem[]): Row[] => items.map((i) => ({ label: i.label, url: i.url, label_en: i.label_en ?? '', key: ++seq }));
const toCols = (cols: FooterColumn[]): Col[] =>
  cols.map((c) => ({ key: ++seq, title: c.title, title_en: c.title_en ?? '', source: c.source, items: withKeys(c.items ?? []) }));
const strip = (rows: Row[]): MenuItem[] =>
  rows.map(({ label, url, label_en }) => ({ label: label.trim(), url: url.trim(), ...(label_en.trim() ? { label_en: label_en.trim() } : {}) }));
const stripCols = (cols: Col[]): FooterColumn[] =>
  cols.map((c) => ({
    title: c.title.trim(),
    ...(c.title_en.trim() ? { title_en: c.title_en.trim() } : {}),
    source: c.source,
    items: c.source === 'links' ? strip(c.items) : [],
  }));
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const normUrl = (u: string) => u.trim().replace(/\/+$/, '') || '/';
const isExternal = (u: string) => /^https?:\/\//i.test(u.trim());
const fixUrl = (u: string) => (u.trim().startsWith('www.') ? `https://${u.trim()}` : u.trim());
const rowError = (r: MenuItem) =>
  !r.label.trim() ? 'Label wajib diisi.' : !r.url.trim() ? 'Tujuan wajib diisi.' : !safeLinkUrl(r.url) ? 'Gunakan path situs (/kanal) atau URL lengkap (https://…).' : '';

export function Menus() {
  const { categories, topics, site } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('header');
  const [saved, setSaved] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft>({ header: [], footer: [] });
  const [legacyFooter, setLegacyFooter] = useState<MenuItem[]>([]);
  const [lang, setLang] = useState<Lang>('id');
  const [pages, setPages] = useState<{
    id: number; title: string; slug: string; published: number; in_footer: number; sort_order: number;
    title_en: string; slug_en: string; published_en: number; has_en_content: number;
  }[]>([]);
  const [target, setTarget] = useState(0); // footer column that the add panel adds to
  const [saving, setSaving] = useState(false);
  const [removed, setRemoved] = useState<{ undo: () => void; text: string } | null>(null);
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState({ label: '', url: '' });
  const [customTried, setCustomTried] = useState(false);
  const [focusKey, setFocusKey] = useState<number | null>(null);

  useEffect(() => {
    api.get<Record<string, unknown>>('/settings/menus').then((m) => {
      const s: Draft = {
        header: withKeys((m.header as MenuItem[]) ?? []),
        footer: toCols((m.footer_columns as FooterColumn[]) ?? []),
      };
      setLegacyFooter((m.footer as MenuItem[]) ?? []);
      setSaved(s);
      setDraft(s);
    }).catch((e) => toast('error', (e as Error).message));
    api.get<typeof pages>('/pages').then(setPages).catch(() => setPages([]));
  }, [toast]);

  const dirtyHeader = !!saved && !sameJson(strip(saved.header), strip(draft.header));
  const dirtyFooter = !!saved && !sameJson(stripCols(saved.footer), stripCols(draft.footer));
  const dirty = dirtyHeader || dirtyFooter;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Focus the field of something that was just added.
  useEffect(() => {
    if (focusKey == null) return;
    document.querySelector<HTMLInputElement>(`[data-focus-key="${focusKey}"]`)?.focus();
    setFocusKey(null);
  }, [focusKey]);

  const activeCats = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [categories],
  );
  const channelLinks: MenuItem[] = useMemo(() => activeCats.map((c) => ({ label: c.name, url: `/${c.slug}` })), [activeCats]);
  const autoHeader: MenuItem[] = useMemo(() => [...channelLinks, ...FEATURES], [channelLinks]);
  const footerPages: MenuItem[] = useMemo(
    () => pages.filter((p) => p.published && p.in_footer).sort((a, b) => a.sort_order - b.sort_order).map((p) => ({ label: p.title, url: `/${p.slug}` })),
    [pages],
  );
  const autoFooter: FooterColumn[] = useMemo(() => [
    { title: 'Kanal', title_en: 'Sections', source: 'channels', items: [] },
    {
      title: site.name,
      title_en: site.name,
      source: 'links',
      items: [...footerPages, ...legacyFooter, ...(legacyFooter.some((m) => m.url === PASANG_IKLAN.url) ? [] : [PASANG_IKLAN])],
    },
  ], [site.name, footerPages, legacyFooter]);

  const suggestions: Suggestion[] = useMemo(() => {
    const catById = new Map(categories.map((c) => [c.id, c]));
    return [
      ...activeCats.map((c) => ({ group: 'Kanal', label: c.name, url: `/${c.slug}` })),
      ...topics.filter((t) => t.active && catById.get(t.category_id)?.active).map((t) => {
        const cat = catById.get(t.category_id)!;
        return { group: 'Subkanal', label: t.name, url: `/${cat.slug}/${t.slug}`, hint: cat.name };
      }),
      ...FEATURES.map((f) => ({ group: 'Fitur situs', ...f })),
      ...pages.filter((p) => p.published).map((p) => ({ group: 'Halaman', label: p.title, url: `/${p.slug}` })),
      ...EXTRA_LINKS.map((f) => ({ group: 'Lainnya', ...f })),
    ];
  }, [activeCats, categories, topics, pages]);

  if (!saved) {
    return (
      <div className="skeleton-page" aria-busy="true">
        <div className="sk sk--title" />
        <div className="sk sk--block" />
      </div>
    );
  }

  const colorFor = (url: string) => {
    const i = activeCats.findIndex((c) => normUrl(`/${c.slug}`) === normUrl(url));
    return i < 0 ? 'var(--volt)' : CHANNEL_COLORS[activeCats[i].slug] ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length];
  };

  const catBySlug = new Map(categories.map((c) => [c.slug, c]));
  const enOf: EnOf = (raw) => {
    const url = raw.trim();
    if (isExternal(url)) return { url, name: '' };
    if (url === '/en' || url.startsWith('/en/')) return { url, name: '' };
    const path = normUrl(url.split(/[?#]/)[0]);
    if (path === '/') return { url: '/en', name: 'Home' };
    if (path === '/cari') return { url: '/en/search', name: 'Search' };
    if (path === '/rss.xml') return { url: '/en/rss.xml', name: 'RSS' };
    const [a, b, extra] = path.slice(1).split('/');
    const cat = catBySlug.get(a);
    if (cat?.active && !extra) {
      const catEn = cat.slug_en || cat.slug;
      if (!b) return { url: `/en/${catEn}`, name: cat.name_en || cat.name };
      const t = topics.find((x) => x.category_id === cat.id && x.slug === b && x.active);
      if (t) return { url: `/en/${catEn}/${t.slug_en || t.slug}`, name: t.name_en || t.name, maybe: true };
    }
    const pg = !b ? pages.find((x) => x.slug === a) : undefined;
    if (pg && pg.published && pg.published_en && pg.title_en && pg.slug_en && pg.has_en_content) return { url: `/en/${pg.slug_en}`, name: pg.title_en };
    return { url: null, name: '' };
  };
  const enLabel = (m: MenuItem) => m.label_en?.trim() || enOf(m.url).name || m.label;
  const en = lang === 'en';

  const headerAuto = draft.header.length === 0;
  const footerAuto = draft.footer.length === 0;
  const setHeader = (header: Row[]) => setDraft((d) => ({ ...d, header }));
  const setFooter = (footer: Col[]) => setDraft((d) => ({ ...d, footer }));
  const updateCol = (key: number, patch: Partial<Col>) => setFooter(draft.footer.map((c) => (c.key === key ? { ...c, ...patch } : c)));

  // Where the add panel puts things.
  const targetCol = tab === 'footer' && !footerAuto ? draft.footer[Math.min(target, draft.footer.length - 1)] : null;
  const addList: MenuItem[] = tab === 'header' ? (headerAuto ? autoHeader : draft.header) : targetCol?.items ?? [];
  const addBlocked =
    tab === 'footer' && footerAuto ? 'Sesuaikan footer dulu untuk menambah tautan.'
    : targetCol?.source === 'channels' ? `Kolom “${targetCol.title || 'tanpa judul'}” berisi kanal otomatis. Pilih kolom tautan lain atau ubah isinya ke “Tautan pilihan”.`
    : addList.length >= MENU_MAX_ITEMS ? `Maksimal ${MENU_MAX_ITEMS} tautan per ${tab === 'header' ? 'menu' : 'kolom'}.`
    : '';
  const inList = new Set(addList.map((r) => normUrl(r.url)));

  function add(item: MenuItem) {
    if (addBlocked) return toast('error', addBlocked);
    const [row] = withKeys([item]);
    if (tab === 'header') setHeader([...(headerAuto ? withKeys(autoHeader) : draft.header), row]);
    else if (targetCol) updateCol(targetCol.key, { items: [...targetCol.items, row] });
    setFocusKey(row.key);
  }
  function addCustom() {
    setCustomTried(true);
    const url = fixUrl(custom.url);
    if (!custom.label.trim() || !safeLinkUrl(url)) return;
    add({ label: custom.label.trim(), url });
    setCustom({ label: '', url: '' });
    setCustomTried(false);
  }

  function customizeFooter() {
    setFooter(toCols(autoFooter));
    setTarget(1);
  }
  function addColumn() {
    if (draft.footer.length >= FOOTER_MAX_COLUMNS) return;
    const col: Col = { key: ++seq, title: '', title_en: '', source: 'links', items: [] };
    setLang('id');
    setFooter([...draft.footer, col]);
    setTarget(draft.footer.length);
    setFocusKey(col.key);
  }
  function moveCol(i: number, to: number) {
    if (to < 0 || to >= draft.footer.length) return;
    const list = [...draft.footer];
    const [c] = list.splice(i, 1);
    list.splice(to, 0, c);
    setFooter(list);
    if (target === i) setTarget(to);
    else if (target === to) setTarget(i);
  }
  function removeCol(i: number) {
    const before = draft.footer;
    const col = before[i];
    setFooter(before.filter((_, j) => j !== i));
    setTarget((t) => Math.max(0, t > i ? t - 1 : Math.min(t, before.length - 2)));
    setRemoved({ text: `Kolom “${col.title || 'tanpa judul'}” dihapus.`, undo: () => setFooter(before) });
  }

  // Per-tab problems block saving.
  const headerErrors = draft.header.filter((r) => rowError(r)).length;
  const footerErrors =
    draft.footer.filter((c) => !c.title.trim()).length +
    draft.footer.reduce((n, c) => n + (c.source === 'links' ? c.items.filter((r) => rowError(r)).length : 0), 0);
  const errorCount = headerErrors + footerErrors;

  async function save() {
    if (!saved) return;
    if (headerErrors || footerErrors) {
      setTab(headerErrors ? 'header' : 'footer');
      return toast('error', 'Masih ada isian yang ditandai merah. Perbaiki dulu, lalu simpan lagi.');
    }
    setSaving(true);
    try {
      if (dirtyHeader) await api.put('/settings/menus/header', strip(draft.header));
      if (dirtyFooter) await api.put('/settings/menus/footer_columns', stripCols(draft.footer));
      setSaved(draft);
      setRemoved(null);
      toast('ok', 'Menu tersimpan. Situs diperbarui dalam beberapa menit.');
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const q = query.trim().toLowerCase();
  const filtered = suggestions.filter((s) => !q || s.label.toLowerCase().includes(q) || s.url.toLowerCase().includes(q) || s.hint?.toLowerCase().includes(q));
  const groups = [...new Set(filtered.map((s) => s.group))];
  const customUrlBad = customTried && !safeLinkUrl(fixUrl(custom.url));
  const customLabelBad = customTried && !custom.label.trim();

  // In English mode the preview shows what /en will render: English labels, only items with an English page.
  const toPreview = (items: MenuItem[]) =>
    en ? items.filter((m) => m.label && enOf(m.url).url).map((m) => ({ label: enLabel(m), url: m.url })) : items.filter((m) => m.label);
  const enChannels = activeCats.map((c) => ({ label: c.name_en || c.name, url: `/${c.slug}` }));
  const headerPreview = headerAuto ? (en ? enChannels : autoHeader) : toPreview(strip(draft.header));
  const footerPreview = footerAuto && en
    ? [{ title: 'Sections', links: enChannels }, { title: site.name, links: toPreview(footerPages) }]
    : (footerAuto ? autoFooter : stripCols(draft.footer))
        .map((c) => ({
          title: en ? c.title_en || c.title : c.title,
          channels: c.source === 'channels',
          links: c.source === 'channels' ? (en ? enChannels : channelLinks) : toPreview(c.items),
        }))
        .filter((c) => !en || c.channels || c.links.length);

  const addPanel = (
    <aside className="box menu-add">
      <h3>Tambah tautan</h3>
      {tab === 'footer' && !footerAuto && (
        <label className="add-target">Tambahkan ke kolom
          <select value={Math.min(target, draft.footer.length - 1)} onChange={(e) => setTarget(Number(e.target.value))}>
            {draft.footer.map((c, i) => (
              <option key={c.key} value={i}>{i + 1}. {c.title || 'Tanpa judul'}{c.source === 'channels' ? ' (kanal otomatis)' : ''}</option>
            ))}
          </select>
        </label>
      )}
      {addBlocked && <p className="hint-box">{addBlocked}</p>}
      <label className="search" style={{ margin: '0 0 10px' }}>
        <Icon name="search" size={16} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari kanal, subkanal, halaman…" aria-label="Cari tautan" />
      </label>
      <div className="pick-groups">
        {groups.map((g) => (
          <div key={g} className="pick-group">
            <div className="pick-group__title">{g}</div>
            {filtered.filter((s) => s.group === g).map((s) => {
              const there = inList.has(normUrl(s.url));
              return (
                <button
                  key={s.url}
                  type="button"
                  className={there ? 'pick added' : 'pick'}
                  disabled={there || !!addBlocked}
                  onClick={() => add({ label: s.label, url: s.url })}
                  title={there ? 'Sudah ada' : `Tambahkan ${s.url}`}
                >
                  <span className="pick__text">
                    <span>{s.label}{s.hint && <small> · {s.hint}</small>}</span>
                    <code>{s.url}</code>
                  </span>
                  <Icon name={there ? 'check' : 'plus'} size={15} />
                </button>
              );
            })}
          </div>
        ))}
        {!groups.length && <p className="muted small">Tidak ada yang cocok dengan “{query}”. Pakai tautan kustom di bawah.</p>}
      </div>

      <div className="custom-link">
        <div className="pick-group__title">Tautan kustom</div>
        <label>Label
          <input value={custom.label} maxLength={100} placeholder="mis. Promo Ramadan" aria-invalid={customLabelBad} onChange={(e) => setCustom({ ...custom, label: e.target.value })} />
        </label>
        {customLabelBad && <span className="field-error">Label wajib diisi.</span>}
        <label>Tujuan
          <input
            value={custom.url}
            placeholder="/halaman atau https://situs-lain.com"
            aria-invalid={customUrlBad}
            onChange={(e) => setCustom({ ...custom, url: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && addCustom()}
          />
        </label>
        {customUrlBad && <span className="field-error">Gunakan path situs yang diawali “/” atau URL lengkap dengan https://.</span>}
        <button type="button" className="btn" onClick={addCustom} disabled={!!addBlocked}><Icon name="plus" size={16} /> Tambahkan</button>
      </div>
    </aside>
  );

  return (
    <div className={dirty ? 'menu-page has-savebar' : 'menu-page'}>
      <p className="page-intro">
        Atur tautan navigasi situs. Seret <Icon name="grip" size={14} /> untuk mengubah urutan, ubah label langsung di kotaknya,
        lalu tekan <strong>Simpan menu</strong>. Situs diperbarui setelah build selesai (beberapa menit).
      </p>

      <div className="menu-toolbar">
      <div className="tabs" role="tablist">
        {(['header', 'footer'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'tab active' : 'tab'} onClick={() => { setTab(t); setRemoved(null); }}>
            {t === 'header' ? 'Menu header' : 'Footer'}
            <span className="tab-count">
              {t === 'header' ? (headerAuto ? 'Otomatis' : `${draft.header.length} tautan`) : footerAuto ? 'Otomatis' : `${draft.footer.length} kolom`}
            </span>
            {(t === 'header' ? dirtyHeader : dirtyFooter) && <span className="dot-changed" title="Belum disimpan" />}
          </button>
        ))}
      </div>
        <div className="lang-switch">
          <span>Label untuk</span>
          <div className="seg" role="radiogroup" aria-label="Bahasa label">
            <button type="button" role="radio" aria-checked={!en} className={!en ? 'active' : ''} onClick={() => setLang('id')}>Indonesia</button>
            <button type="button" role="radio" aria-checked={en} className={en ? 'active' : ''} onClick={() => setLang('en')}>English (/en)</button>
          </div>
        </div>
      </div>
      {en && (
        <p className="hint-box en-hint">
          <strong>Mode English:</strong> urutan dan isi menu sama dengan versi Indonesia. Di sini Anda hanya mengisi label bahasa Inggris
          (kosong = nama English kanal/halaman). Tautan tanpa halaman bahasa Inggris, seperti Game, Hero ML, Kalkulator, dan Pasang Iklan, tidak tampil di /en.
        </p>
      )}

      {/* Live preview */}
      <section className="menu-preview" aria-label="Pratinjau">
        <div className="menu-preview__label"><Icon name="eye" size={14} /> Pratinjau {tab === 'header' ? 'header' : 'footer'} · {en ? 'versi English (/en)' : 'versi Indonesia'}</div>
        {tab === 'header' ? (
          <div className="mp-header">
            <span className="mp-logo">{site.name}<i /></span>
            <nav className="mp-nav">
              {headerPreview.map((m, i) => <span key={i} style={{ ['--c' as string]: colorFor(m.url) }}>{m.label}</span>)}
            </nav>
          </div>
        ) : (
          <div className="mp-footer" style={{ ['--cols' as string]: footerPreview.length }}>
            <div className="mp-footer__brand">
              <span className="mp-logo">{site.name}<i /></span>
              <p>{site.tagline}</p>
            </div>
            {footerPreview.map((c, i) => (
              <div key={i} className="mp-footer__col">
                <strong>{c.title || <em>Tanpa judul</em>}</strong>
                {c.links.map((m, j) => <span key={j}>{m.label}</span>)}
                {i === footerPreview.length - 1 && (
                  <>
                    <span className="sys">RSS</span>
                    <span className="sys">{en ? 'Baca dalam Bahasa Indonesia' : 'Read in English'}</span>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="menu-grid">
        {tab === 'header' ? (
          <section className="box menu-items">
            <SectionHead
              title="Menu header"
              desc="Baris navigasi utama di bagian atas setiap halaman."
              count={`${headerAuto ? autoHeader.length : draft.header.length}/${MENU_MAX_ITEMS} tautan`}
              warn={draft.header.length >= MENU_MAX_ITEMS}
            />
            {headerAuto ? (
              <AutoCard
                text={<>Header mengikuti <strong>kanal aktif</strong> (urutan dari Kanal &amp; tag), lalu Game, Hero ML, dan Kalkulator. Kanal baru otomatis ikut masuk.</>}
                items={autoHeader}
                action="Sesuaikan menu header"
                onCustomize={() => setHeader(withKeys(autoHeader))}
                note="Setelah disesuaikan, kanal baru tidak lagi masuk otomatis. Anda bisa kembali ke mode otomatis kapan saja."
              />
            ) : (
              <>
                <LinkList
                  lang={lang}
                  enOf={enOf}
                  rows={draft.header}
                  onChange={setHeader}
                  colorFor={colorFor}
                  onRemoved={(text, undo) => setRemoved({ text, undo })}
                  empty="Belum ada tautan. Tambahkan dari panel “Tambah tautan”."
                />
                <ResetAuto
                  label="Kembalikan header ke mode otomatis"
                  confirm="Kembalikan header ke mode otomatis? Urutan dan label yang Anda atur akan diganti dengan kanal aktif + Game, Hero ML, Kalkulator."
                  onReset={() => setHeader([])}
                />
              </>
            )}
            {removed && <UndoBar text={removed.text} onUndo={() => { removed.undo(); setRemoved(null); }} />}
          </section>
        ) : (
          <section className="menu-items">
            <div className="box">
              <SectionHead
                title="Kolom footer"
                desc={<>Kolom tautan di samping logo. Logo, tagline, dan media sosial diatur di <a href="#/settings">Pengaturan</a>.</>}
                count={`${footerAuto ? autoFooter.length : draft.footer.length}/${FOOTER_MAX_COLUMNS} kolom`}
                warn={draft.footer.length >= FOOTER_MAX_COLUMNS}
              />
              {footerAuto ? (
                <AutoCard
                  text={<>Footer menampilkan kolom <strong>Kanal</strong> (kanal aktif) dan kolom <strong>{site.name}</strong> berisi halaman yang dicentang <em>Tampil di footer</em> + Pasang Iklan.</>}
                  items={autoFooter[1].items}
                  listTitle={`Isi kolom ${site.name} sekarang`}
                  action="Sesuaikan footer"
                  onCustomize={customizeFooter}
                  note="Setelah disesuaikan, isi footer diatur di sini (centang “Tampil di footer” di Halaman tidak dipakai lagi). Anda bisa kembali ke mode otomatis kapan saja."
                />
              ) : (
                <p className="muted small" style={{ margin: 0 }}>
                  <Icon name="alert" size={13} /> <strong>RSS</strong> dan <strong>Read in English</strong> selalu ditambahkan otomatis di akhir kolom terakhir.
                </p>
              )}
            </div>

            {!footerAuto && draft.footer.map((c, i) => {
              const titleBad = !c.title.trim();
              const isTarget = i === Math.min(target, draft.footer.length - 1);
              return (
                <div key={c.key} className={isTarget && c.source === 'links' ? 'box col-card is-target' : 'box col-card'}>
                  <div className="col-card__head">
                    <span className="col-card__num">Kolom {i + 1}</span>
                    <div className="spacer" />
                    <button type="button" className="icon-btn sm" onClick={() => moveCol(i, i - 1)} disabled={i === 0} aria-label="Geser kolom ke kiri" title="Geser ke kiri">
                      <Icon name="arrowLeft" size={16} />
                    </button>
                    <button type="button" className="icon-btn sm" onClick={() => moveCol(i, i + 1)} disabled={i === draft.footer.length - 1} aria-label="Geser kolom ke kanan" title="Geser ke kanan">
                      <Icon name="arrowRight" size={16} />
                    </button>
                    <button type="button" className="icon-btn sm danger" onClick={() => removeCol(i)} aria-label={`Hapus kolom ${c.title}`} title="Hapus kolom">
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                  {en ? (
                    <label>Judul kolom (English)
                      <input value={c.title_en} maxLength={60} placeholder={c.title ? `Kosong = “${c.title}”` : 'mis. About us'} onChange={(e) => updateCol(c.key, { title_en: e.target.value })} />
                    </label>
                  ) : (
                    <label>Judul kolom
                      <input data-focus-key={c.key} value={c.title} maxLength={60} placeholder="mis. Tentang kami" aria-invalid={titleBad} onChange={(e) => updateCol(c.key, { title: e.target.value })} />
                    </label>
                  )}
                  {titleBad && <span className="field-error">Judul kolom wajib diisi.</span>}
                  <div className="seg" role="radiogroup" aria-label="Isi kolom">
                    <button type="button" role="radio" aria-checked={c.source === 'channels'} className={c.source === 'channels' ? 'active' : ''} onClick={() => updateCol(c.key, { source: 'channels' })}>
                      <Icon name="sparkles" size={14} /> Kanal otomatis
                    </button>
                    <button type="button" role="radio" aria-checked={c.source === 'links'} className={c.source === 'links' ? 'active' : ''} onClick={() => { updateCol(c.key, { source: 'links' }); setTarget(i); }}>
                      <Icon name="menu" size={14} /> Tautan pilihan
                    </button>
                  </div>
                  {c.source === 'channels' ? (
                    <p className="muted small">Menampilkan semua kanal aktif: {channelLinks.map((l) => l.label).join(', ') || '—'}.</p>
                  ) : (
                    <>
                      <LinkList
                        lang={lang}
                        enOf={enOf}
                        rows={c.items}
                        onChange={(items) => updateCol(c.key, { items })}
                        onRemoved={(text, undo) => setRemoved({ text, undo })}
                        empty="Kolom ini masih kosong. Tambahkan tautan dari panel “Tambah tautan”."
                      />
                      {!isTarget && (
                        <button type="button" className="btn ghost small" onClick={() => setTarget(i)}>
                          <Icon name="plus" size={14} /> Tambah tautan ke kolom ini
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}

            {removed && <UndoBar text={removed.text} onUndo={() => { removed.undo(); setRemoved(null); }} />}

            {!footerAuto && (
              <div className="row">
                <button type="button" className="btn" onClick={addColumn} disabled={draft.footer.length >= FOOTER_MAX_COLUMNS}>
                  <Icon name="plus" size={16} /> Tambah kolom
                </button>
                <ResetAuto
                  label="Kembalikan footer ke mode otomatis"
                  confirm="Kembalikan footer ke mode otomatis? Kolom yang Anda atur akan diganti dengan Kanal + halaman yang dicentang “Tampil di footer”."
                  onReset={() => setFooter([])}
                />
              </div>
            )}
          </section>
        )}

        {addPanel}
      </div>

      {dirty && (
        <div className="savebar" role="region" aria-label="Simpan perubahan">
          <span>
            <Icon name="alert" size={16} /> Ada perubahan yang belum disimpan
            {errorCount > 0 && <strong className="savebar__err"> · {errorCount} isian perlu diperbaiki</strong>}
          </span>
          <div className="row" style={{ margin: 0 }}>
            <button type="button" className="btn ghost" onClick={() => { setDraft(saved); setRemoved(null); }} disabled={saving}>Batalkan</button>
            <button type="button" className="btn primary" onClick={save} disabled={saving}>
              <Icon name="save" size={16} /> {saving ? 'Menyimpan…' : 'Simpan menu'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SectionHead({ title, desc, count, warn }: { title: string; desc: React.ReactNode; count: string; warn?: boolean }) {
  return (
    <div className="row spread" style={{ marginTop: 0, alignItems: 'flex-start' }}>
      <div>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <p className="muted small" style={{ margin: '2px 0 0' }}>{desc}</p>
      </div>
      <span className={warn ? 'mbadge warn' : 'mbadge'}>{count}</span>
    </div>
  );
}

function AutoCard(props: { text: React.ReactNode; items: MenuItem[]; listTitle?: string; action: string; onCustomize: () => void; note: string }) {
  return (
    <div className="auto-card">
      <span className="mbadge ok"><Icon name="sparkles" size={13} /> Mode otomatis</span>
      <p>{props.text}</p>
      {props.listTitle && <div className="pick-group__title">{props.listTitle}</div>}
      <ol className="auto-list">
        {props.items.map((m) => <li key={m.url}><span>{m.label}</span><code>{m.url}</code></li>)}
      </ol>
      <button type="button" className="btn primary" onClick={props.onCustomize}><Icon name="edit" size={16} /> {props.action}</button>
      <p className="muted small">{props.note}</p>
    </div>
  );
}

function ResetAuto({ label, confirm, onReset }: { label: string; confirm: string; onReset: () => void }) {
  return (
    <button type="button" className="btn ghost small" onClick={() => window.confirm(confirm) && onReset()}>
      <Icon name="redirect" size={14} /> {label}
    </button>
  );
}

function UndoBar({ text, onUndo }: { text: string; onUndo: () => void }) {
  return (
    <div className="undo-bar" role="status">
      <span>{text}</span>
      <button type="button" className="link" onClick={onUndo}>Urungkan</button>
    </div>
  );
}

/** Reorderable list of links: drag by the handle, ↑/↓ on the focused handle, or the arrow buttons. */
function LinkList(props: {
  lang: Lang;
  enOf: EnOf;
  rows: Row[];
  onChange: (rows: Row[]) => void;
  onRemoved: (text: string, undo: () => void) => void;
  colorFor?: (url: string) => string;
  empty: string;
}) {
  const { rows, onChange } = props;
  const [dragKey, setDragKey] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const dragArmed = useRef(false);

  if (!rows.length) {
    return (
      <div className="empty-mini">
        <Icon name="menu" size={22} />
        <p>{props.empty}</p>
      </div>
    );
  }

  const urlCount = new Map<string, number>();
  rows.forEach((r) => urlCount.set(normUrl(r.url), (urlCount.get(normUrl(r.url)) ?? 0) + 1));

  const en = props.lang === 'en';
  const update = (key: number, patch: Partial<Row>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  function move(from: number, to: number) {
    if (to < 0 || to >= rows.length || from === to) return;
    const list = [...rows];
    const [r] = list.splice(from, 1);
    list.splice(to, 0, r);
    onChange(list);
  }
  function remove(i: number) {
    const before = rows;
    onChange(rows.filter((_, j) => j !== i));
    props.onRemoved(`“${before[i].label || before[i].url}” dihapus.`, () => onChange(before));
  }
  function onKey(e: KeyboardEvent, i: number) {
    const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : null;
    if (to == null) return;
    e.preventDefault();
    const key = rows[i].key;
    move(i, to);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-handle="${key}"]`)?.focus());
  }
  // Drag starts only from the handle, so text in the inputs stays selectable.
  function onDragStart(e: DragEvent, key: number) {
    if (!dragArmed.current) return e.preventDefault();
    setDragKey(key);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(key));
  }
  function onDragOver(e: DragEvent, i: number) {
    if (dragKey == null) return;
    e.preventDefault();
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setOverIndex(e.clientY < box.top + box.height / 2 ? i : i + 1);
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    if (dragKey != null && overIndex != null) {
      const from = rows.findIndex((r) => r.key === dragKey);
      if (from >= 0) move(from, overIndex > from ? overIndex - 1 : overIndex);
    }
    endDrag();
  }
  function endDrag() {
    setDragKey(null);
    setOverIndex(null);
    dragArmed.current = false;
  }

  return (
    <ol className="menu-list" onDragOver={(e) => dragKey != null && e.preventDefault()} onDrop={onDrop}>
      {rows.map((r, i) => {
        const err = rowError(r);
        const dup = !err && (urlCount.get(normUrl(r.url)) ?? 0) > 1;
        const ext = isExternal(r.url);
        const info = props.enOf(r.url);
        const hiddenEn = en && !info.url;
        return (
          <li
            key={r.key}
            className={[
              'menu-row',
              dragKey === r.key ? 'dragging' : '',
              overIndex === i ? 'drop-before' : '',
              overIndex === rows.length && i === rows.length - 1 ? 'drop-after' : '',
              err ? 'has-error' : '',
              hiddenEn ? 'off-en' : '',
            ].join(' ')}
            draggable
            onDragStart={(e) => onDragStart(e, r.key)}
            onDragOver={(e) => onDragOver(e, i)}
            onDragEnd={endDrag}
          >
            <button
              type="button"
              className="menu-row__handle"
              data-handle={r.key}
              aria-label={`Pindahkan ${r.label || 'tautan'} (panah atas/bawah)`}
              title="Seret untuk memindahkan, atau fokus lalu tekan ↑/↓"
              onMouseDown={() => (dragArmed.current = true)}
              onMouseUp={() => (dragArmed.current = false)}
              onKeyDown={(e) => onKey(e, i)}
            >
              <Icon name="grip" size={16} />
            </button>
            <span className="menu-row__num" style={props.colorFor ? { background: props.colorFor(r.url) } : undefined}>{i + 1}</span>
            {en ? (
              <div className="menu-row__fields">
                <input
                  aria-label="Label English"
                  className="menu-row__label"
                  value={r.label_en}
                  maxLength={100}
                  disabled={hiddenEn}
                  placeholder={hiddenEn ? r.label : `Kosong = “${info.name || r.label}”`}
                  onChange={(e) => update(r.key, { label_en: e.target.value })}
                />
                <div className="menu-row__url">
                  <Icon name={info.url ? (ext ? 'external' : 'redirect') : 'eye'} size={13} />
                  {info.url ? <code className="en-url">{info.url}</code> : <span className="mbadge warn tiny">Tidak tampil di /en</span>}
                  {info.maybe && <span className="mbadge tiny" title="Halaman subkanal English baru ada setelah subkanal ini punya artikel berbahasa Inggris.">jika ada artikel English</span>}
                </div>
                {hiddenEn && <span className="field-hint muted">Belum ada versi bahasa Inggris untuk tujuan ini, jadi tautan ini hanya tampil di versi Indonesia.</span>}
              </div>
            ) : (
            <div className="menu-row__fields">
              <input
                data-focus-key={r.key}
                aria-label="Label"
                className="menu-row__label"
                value={r.label}
                maxLength={100}
                placeholder="Label tautan"
                aria-invalid={!r.label.trim()}
                onChange={(e) => update(r.key, { label: e.target.value })}
              />
              <div className="menu-row__url">
                <Icon name={ext ? 'external' : 'redirect'} size={13} />
                <input
                  aria-label="Tujuan tautan"
                  value={r.url}
                  placeholder="/kanal atau https://…"
                  aria-invalid={!!err && !!r.label.trim()}
                  onChange={(e) => update(r.key, { url: e.target.value })}
                  onBlur={(e) => e.target.value.trim().startsWith('www.') && update(r.key, { url: fixUrl(e.target.value) })}
                />
                {ext && <span className="mbadge tiny">Eksternal</span>}
              </div>
              {err && <span className="field-error">{err}</span>}
              {dup && <span className="field-warn">Tujuan ini muncul lebih dari sekali.</span>}
            </div>
            )}
            <div className="menu-row__actions">
              <button type="button" className="icon-btn sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Naikkan" title="Naikkan">
                <Icon name="arrowUp" size={16} />
              </button>
              <button type="button" className="icon-btn sm" onClick={() => move(i, i + 1)} disabled={i === rows.length - 1} aria-label="Turunkan" title="Turunkan">
                <Icon name="arrowDown" size={16} />
              </button>
              <button type="button" className="icon-btn sm danger" onClick={() => remove(i)} aria-label={`Hapus ${r.label}`} title="Hapus">
                <Icon name="trash" size={16} />
              </button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
