import { useEffect, useState } from 'react';
import { api, fmtDate } from '../lib/api';
import { navigate } from '../lib/router';
import { RichEditor } from '../components/Editor';

interface PageRow {
  id: number;
  title: string;
  slug: string;
  published: number;
  in_footer: number;
  sort_order: number;
  updated_at: string;
}

interface PageFull extends PageRow {
  content_json: Record<string, unknown>;
  content_html: string;
  meta_description: string;
  title_en: string;
  slug_en: string;
  content_json_en: Record<string, unknown>;
  content_html_en: string;
  meta_description_en: string;
  published_en: number;
}

export function PagesList() {
  const [items, setItems] = useState<PageRow[]>([]);
  useEffect(() => {
    api.get<PageRow[]>('/pages').then(setItems);
  }, []);

  async function create() {
    const title = window.prompt('Judul halaman:');
    if (!title) return;
    const r = await api.post<{ id: number }>('/pages', { title, slug: '', content_html: '', published: false });
    navigate(`/pages/${r.id}`);
  }

  return (
    <div>
      <div className="row spread">
        <button className="btn primary" onClick={create}>+ Halaman</button>
      </div>
      <p className="muted">Wajib sebelum mengajukan AdSense: Tentang, Redaksi, Kontak, Kebijakan Privasi, Disclaimer, Pedoman Media Siber.</p>
      <table className="table">
        <thead><tr><th>Judul</th><th>URL</th><th>Status</th><th>Diperbarui</th></tr></thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id} className="clickable" onClick={() => navigate(`/pages/${p.id}`)}>
              <td>{p.title}</td>
              <td>/{p.slug}</td>
              <td>{p.published ? 'Terbit' : 'Draf'}</td>
              <td className="muted small">{fmtDate(p.updated_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PageEdit({ id }: { id: number }) {
  const [page, setPage] = useState<PageFull | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.get<PageFull>(`/pages/${id}`).then(setPage);
  }, [id]);
  if (!page) return <p>Memuat…</p>;

  async function save() {
    if (!page) return;
    try {
      const r = await api.put<{ slug: string }>(`/pages/${id}`, { ...page, published: !!page.published, in_footer: !!page.in_footer, published_en: !!page.published_en });
      setPage({ ...page, slug: r.slug });
      setMsg('Tersimpan. Situs akan diperbarui dalam beberapa menit.');
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function remove() {
    if (!window.confirm('Hapus halaman ini?')) return;
    await api.del(`/pages/${id}`);
    navigate('/pages');
  }

  return (
    <div className="narrow">
      <a href="#/pages">← Halaman</a>
      {msg && <p className="notice">{msg}</p>}
      <input className="title-input" value={page.title} onChange={(e) => setPage({ ...page, title: e.target.value })} />
      <label>Slug<input value={page.slug} onChange={(e) => setPage({ ...page, slug: e.target.value })} /></label>
      <label>Meta description<textarea rows={2} value={page.meta_description} onChange={(e) => setPage({ ...page, meta_description: e.target.value })} /></label>
      <RichEditor
        initial={page.content_json && Object.keys(page.content_json).length ? page.content_json : page.content_html}
        onChange={(v) => setPage((p) => (p ? { ...p, content_json: v.json, content_html: v.html } : p))}
      />
      <details className="box" open={!!page.published_en || !!page.title_en}>
        <summary>🌐 Versi bahasa Inggris (/en/{page.slug_en || '…'})</summary>
        <p className="muted small">Opsional. Halaman tampil di footer edisi Inggris hanya jika versi ini diterbitkan.</p>
        <label>Judul (English)<input value={page.title_en ?? ''} onChange={(e) => setPage({ ...page, title_en: e.target.value })} /></label>
        <label>Slug (English)<input value={page.slug_en ?? ''} placeholder="about" onChange={(e) => setPage({ ...page, slug_en: e.target.value })} /></label>
        <label>Meta description (English)<textarea rows={2} value={page.meta_description_en ?? ''} onChange={(e) => setPage({ ...page, meta_description_en: e.target.value })} /></label>
        <RichEditor
          initial={page.content_json_en && Object.keys(page.content_json_en).length ? page.content_json_en : page.content_html_en ?? ''}
          onChange={(v) => setPage((p) => (p ? { ...p, content_json_en: v.json, content_html_en: v.html } : p))}
        />
        <label className="check"><input type="checkbox" checked={!!page.published_en} onChange={(e) => setPage({ ...page, published_en: e.target.checked ? 1 : 0 })} /> Terbitkan versi Inggris</label>
      </details>
      <div className="row">
        <label className="check"><input type="checkbox" checked={!!page.published} onChange={(e) => setPage({ ...page, published: e.target.checked ? 1 : 0 })} /> Terbit</label>
        <label className="check"><input type="checkbox" checked={!!page.in_footer} onChange={(e) => setPage({ ...page, in_footer: e.target.checked ? 1 : 0 })} /> Tampil di footer</label>
        <p className="muted small" style={{ margin: '0 0 8px' }}>Berlaku saat footer di <a href="#/menu">Menu situs</a> masih mode otomatis. Jika footer sudah disesuaikan, tambahkan halaman ini langsung di sana.</p>
        <label>Urutan <input type="number" style={{ width: 70 }} value={page.sort_order} onChange={(e) => setPage({ ...page, sort_order: Number(e.target.value) })} /></label>
      </div>
      <div className="row">
        <button className="btn primary" onClick={save}>Simpan</button>
        <button className="btn danger" onClick={remove}>Hapus</button>
      </div>
    </div>
  );
}
