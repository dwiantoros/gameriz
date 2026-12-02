import { useEffect, useState } from 'react';
import { api, type Category, type Tag } from '../lib/api';
import { useApp } from '../App';

const EMPTY: Partial<Category> = {
  name: '', slug: '', description: '', disclaimer: '', schema_type: 'Article', sort_order: 0, active: 1, meta_title: '', meta_description: '',
  name_en: '', slug_en: '', description_en: '', disclaimer_en: '', meta_title_en: '', meta_description_en: '',
};

export function Taxonomies() {
  const { me, categories, reloadCategories } = useApp();
  const [edit, setEdit] = useState<Partial<Category> | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [msg, setMsg] = useState('');

  const loadTags = () => api.get<Tag[]>('/tags').then(setTags);
  useEffect(() => {
    loadTags();
  }, []);

  async function saveCategory() {
    if (!edit) return;
    try {
      const body = { ...edit, active: !!edit.active };
      if (edit.id) await api.put(`/categories/${edit.id}`, body);
      else await api.post('/categories', body);
      setEdit(null);
      setMsg('Kategori tersimpan.');
      reloadCategories();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function removeCategory(c: Category) {
    if (!window.confirm(`Hapus kategori ${c.name}?`)) return;
    try {
      await api.del(`/categories/${c.id}`);
      reloadCategories();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function renameTag(t: Tag) {
    const name = window.prompt('Nama tag:', t.name);
    if (!name) return;
    await api.put(`/tags/${t.id}`, { name, slug: '' });
    loadTags();
  }

  async function removeTag(t: Tag) {
    if (!window.confirm(`Hapus tag ${t.name}?`)) return;
    await api.del(`/tags/${t.id}`);
    loadTags();
  }

  return (
    <div>
      <div className="row spread">
        <button className="btn primary" onClick={() => setEdit({ ...EMPTY })}>+ Kategori</button>
      </div>
      {msg && <p className="notice">{msg}</p>}
      <p className="muted">PRD menyarankan meluncur dengan 2 kanal inti. Kanal nonaktif tidak tampil di situs.</p>
      <table className="table">
        <thead><tr><th>Nama</th><th>Slug</th><th>English</th><th>Artikel</th><th>Status</th><th /></tr></thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td>/{c.slug}</td>
              <td className="muted">{c.name_en || c.name} · /en/{c.slug_en || c.slug}</td>
              <td>{c.post_count}</td>
              <td>{c.active ? 'Aktif' : 'Nonaktif'}</td>
              <td className="right">
                <button className="btn small" onClick={() => setEdit(c)}>Edit</button>
                {me.role === 'admin' && <button className="btn small danger" onClick={() => removeCategory(c)}>Hapus</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {edit && (
        <div className="box form">
          <h3>{edit.id ? `Edit ${edit.name}` : 'Kategori baru'}</h3>
          <label>Nama<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <label>Slug (URL)<input value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} /></label>
          <label>Deskripsi<textarea rows={2} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></label>
          <label>Disclaimer di akhir artikel (untuk Finansial / Kebutuhan Publik)<textarea rows={2} value={edit.disclaimer} onChange={(e) => setEdit({ ...edit, disclaimer: e.target.value })} /></label>
          <label>
            Tipe schema
            <select value={edit.schema_type} onChange={(e) => setEdit({ ...edit, schema_type: e.target.value })}>
              <option value="Article">Article</option>
              <option value="NewsArticle">NewsArticle (berita)</option>
            </select>
          </label>
          <label>Urutan<input type="number" value={edit.sort_order} onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value) })} /></label>
          <label>Meta title<input value={edit.meta_title} onChange={(e) => setEdit({ ...edit, meta_title: e.target.value })} /></label>
          <label>Meta description<textarea rows={2} value={edit.meta_description} onChange={(e) => setEdit({ ...edit, meta_description: e.target.value })} /></label>
          <fieldset className="box">
            <legend>Edisi bahasa Inggris (/en)</legend>
            <label>Nama (English)<input value={edit.name_en ?? ''} placeholder={edit.name} onChange={(e) => setEdit({ ...edit, name_en: e.target.value })} /></label>
            <label>Slug (English) <span className="muted small">/en/…</span><input value={edit.slug_en ?? ''} placeholder={edit.slug} onChange={(e) => setEdit({ ...edit, slug_en: e.target.value })} /></label>
            <label>Deskripsi (English)<textarea rows={2} value={edit.description_en ?? ''} onChange={(e) => setEdit({ ...edit, description_en: e.target.value })} /></label>
            <label>Disclaimer (English)<textarea rows={2} value={edit.disclaimer_en ?? ''} onChange={(e) => setEdit({ ...edit, disclaimer_en: e.target.value })} /></label>
            <label>Meta title (English)<input value={edit.meta_title_en ?? ''} onChange={(e) => setEdit({ ...edit, meta_title_en: e.target.value })} /></label>
            <label>Meta description (English)<textarea rows={2} value={edit.meta_description_en ?? ''} onChange={(e) => setEdit({ ...edit, meta_description_en: e.target.value })} /></label>
            <p className="muted small">Mengubah slug English membuat redirect 301 otomatis untuk kanal dan artikel Inggris di dalamnya.</p>
          </fieldset>
          <label className="check"><input type="checkbox" checked={!!edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked ? 1 : 0 })} /> Aktif</label>
          <div className="row">
            <button className="btn primary" onClick={saveCategory}>Simpan</button>
            <button className="btn" onClick={() => setEdit(null)}>Batal</button>
          </div>
        </div>
      )}

      <h2>Tag</h2>
      <p className="muted">Tag dibuat otomatis dari field tag di artikel.</p>
      <div className="tag-list">
        {tags.map((t) => (
          <span key={t.id} className="tag">
            {t.name} <small className="muted">({t.post_count})</small>
            <button className="link" onClick={() => renameTag(t)}>ubah</button>
            <button className="link danger" onClick={() => removeTag(t)}>hapus</button>
          </span>
        ))}
      </div>
    </div>
  );
}
