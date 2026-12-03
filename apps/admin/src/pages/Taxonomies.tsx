import { useEffect, useState } from 'react';
import { api, type Category, type PostListItem, type Tag, type Topic } from '../lib/api';
import { useApp } from '../App';

const EMPTY: Partial<Category> = {
  name: '', slug: '', description: '', disclaimer: '', schema_type: 'Article', sort_order: 0, active: 1, meta_title: '', meta_description: '',
  name_en: '', slug_en: '', description_en: '', disclaimer_en: '', meta_title_en: '', meta_description_en: '',
};

const EMPTY_TOPIC: Partial<Topic> = {
  name: '', slug: '', intro: '', featured_post_ids: [], meta_title: '', meta_description: '', sort_order: 0, active: 1,
  name_en: '', slug_en: '', intro_en: '', meta_title_en: '', meta_description_en: '',
};
const MAX_FEATURED = 6;

export function Taxonomies() {
  const { me, categories, topics, reloadCategories, reloadTopics, site } = useApp();
  const [edit, setEdit] = useState<Partial<Category> | null>(null);
  const [editTopic, setEditTopic] = useState<Partial<Topic> | null>(null);
  /** Published articles of the subchannel being edited: candidates for "Panduan pilihan". */
  const [topicPosts, setTopicPosts] = useState<PostListItem[]>([]);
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

  useEffect(() => {
    setTopicPosts([]);
    if (!editTopic?.id) return;
    api.get<{ items: PostListItem[] }>(`/posts?topic=${editTopic.id}&status=published`).then((r) => setTopicPosts(r.items)).catch(() => {});
  }, [editTopic?.id]);

  async function saveTopic() {
    if (!editTopic) return;
    try {
      const body = { ...editTopic, active: !!editTopic.active };
      if (editTopic.id) await api.put(`/topics/${editTopic.id}`, body);
      else await api.post('/topics', body);
      setEditTopic(null);
      setMsg('Subkanal tersimpan.');
      reloadTopics();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function removeTopic(t: Topic) {
    if (!window.confirm(`Hapus subkanal ${t.name}? Artikelnya tetap ada (URL tidak berubah), hanya dilepas dari hub ini.`)) return;
    try {
      await api.del(`/topics/${t.id}`);
      reloadTopics();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  function toggleFeatured(postId: number, on: boolean) {
    if (!editTopic) return;
    const cur = editTopic.featured_post_ids ?? [];
    if (on && cur.length >= MAX_FEATURED) {
      setMsg(`Maksimal ${MAX_FEATURED} panduan pilihan.`);
      return;
    }
    setEditTopic({ ...editTopic, featured_post_ids: on ? [...cur, postId] : cur.filter((id) => id !== postId) });
  }

  const catOf = (id: number | undefined) => categories.find((c) => c.id === id);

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

      <h2>Subkanal</h2>
      <p className="muted">
        Hub di dalam kanal, misalnya Gaming › Mobile Legends di <code>/gaming/mobile-legends</code>. URL artikel tidak berubah
        (tetap <code>/kanal/judul-artikel</code>); subkanal muncul di breadcrumb, halaman hub, dan artikel terkait. Hub tanpa artikel
        otomatis <em>noindex</em>.
      </p>
      <div className="row spread">
        <button className="btn" onClick={() => setEditTopic({ ...EMPTY_TOPIC, category_id: categories[0]?.id })}>+ Subkanal</button>
      </div>
      <table className="table">
        <thead><tr><th>Nama</th><th>URL hub</th><th>Artikel</th><th>Intro</th><th>Status</th><th /></tr></thead>
        <tbody>
          {topics.map((t) => (
            <tr key={t.id}>
              <td>{t.name}</td>
              <td className="muted">/{catOf(t.category_id)?.slug ?? '?'}/{t.slug}</td>
              <td>{t.post_count}</td>
              <td>{t.intro.trim() ? '✓' : <span className="muted">belum ditulis</span>}</td>
              <td>{t.active ? 'Aktif' : 'Nonaktif'}</td>
              <td className="right">
                <button className="btn small" onClick={() => setEditTopic(t)}>Edit</button>
                {me.role === 'admin' && <button className="btn small danger" onClick={() => removeTopic(t)}>Hapus</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {editTopic && (
        <div className="box form">
          <h3>{editTopic.id ? `Edit ${editTopic.name}` : 'Subkanal baru'}</h3>
          <label>
            Kanal induk
            <select value={editTopic.category_id ?? ''} onChange={(e) => setEditTopic({ ...editTopic, category_id: Number(e.target.value) })}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>Nama<input value={editTopic.name} placeholder="Mobile Legends" onChange={(e) => setEditTopic({ ...editTopic, name: e.target.value })} /></label>
          <label>
            Slug (URL) <span className="muted small">{site.url}/{catOf(editTopic.category_id)?.slug ?? 'kanal'}/{editTopic.slug || '…'}</span>
            <input value={editTopic.slug} onChange={(e) => setEditTopic({ ...editTopic, slug: e.target.value })} />
          </label>
          <label>
            Intro hub <span className="muted small">(pisahkan paragraf dengan baris kosong)</span>
            <textarea
              rows={6}
              value={editTopic.intro}
              placeholder="Siapa yang menulis panduan ini, pengalaman tim dengan game-nya, cara kami menguji tips, dan kapan panduan diperbarui setelah patch."
              onChange={(e) => setEditTopic({ ...editTopic, intro: e.target.value })}
            />
            <span className="muted small">
              Ini yang membuat hub layak tampil di Google: tulis dari pengalaman langsung, bukan ringkasan umum. Paragraf pertama juga
              dipakai sebagai meta description bila field di bawah kosong.
            </span>
          </label>
          {editTopic.id ? (
            <fieldset className="box">
              <legend>Panduan pilihan (maks. {MAX_FEATURED}, tampil paling atas di hub)</legend>
              {topicPosts.length === 0 && <p className="muted small">Belum ada artikel terbit di subkanal ini. Pilih subkanal di editor artikel.</p>}
              {topicPosts.map((p) => {
                const order = (editTopic.featured_post_ids ?? []).indexOf(p.id);
                return (
                  <label key={p.id} className="check">
                    <input type="checkbox" checked={order >= 0} onChange={(e) => toggleFeatured(p.id, e.target.checked)} />
                    {order >= 0 && <strong>{order + 1}. </strong>}
                    {p.title}
                  </label>
                );
              })}
              {topicPosts.length >= 30 && <p className="muted small">Menampilkan 30 artikel terbaru.</p>}
            </fieldset>
          ) : (
            <p className="muted small">Panduan pilihan bisa diatur setelah subkanal disimpan dan punya artikel.</p>
          )}
          <label>Urutan<input type="number" value={editTopic.sort_order} onChange={(e) => setEditTopic({ ...editTopic, sort_order: Number(e.target.value) })} /></label>
          <label>Meta title<input value={editTopic.meta_title} placeholder={`${editTopic.name || 'Nama'}: panduan, tips, dan berita terbaru`} onChange={(e) => setEditTopic({ ...editTopic, meta_title: e.target.value })} /></label>
          <label>Meta description<textarea rows={2} value={editTopic.meta_description} onChange={(e) => setEditTopic({ ...editTopic, meta_description: e.target.value })} /></label>
          <fieldset className="box">
            <legend>Edisi bahasa Inggris (/en)</legend>
            <p className="muted small">Hub Inggris hanya terbit bila ada artikel Inggris di subkanal ini.</p>
            <label>Nama (English)<input value={editTopic.name_en ?? ''} placeholder={editTopic.name} onChange={(e) => setEditTopic({ ...editTopic, name_en: e.target.value })} /></label>
            <label>Slug (English)<input value={editTopic.slug_en ?? ''} placeholder={editTopic.slug} onChange={(e) => setEditTopic({ ...editTopic, slug_en: e.target.value })} /></label>
            <label>Intro (English)<textarea rows={4} value={editTopic.intro_en ?? ''} onChange={(e) => setEditTopic({ ...editTopic, intro_en: e.target.value })} /></label>
            <label>Meta title (English)<input value={editTopic.meta_title_en ?? ''} onChange={(e) => setEditTopic({ ...editTopic, meta_title_en: e.target.value })} /></label>
            <label>Meta description (English)<textarea rows={2} value={editTopic.meta_description_en ?? ''} onChange={(e) => setEditTopic({ ...editTopic, meta_description_en: e.target.value })} /></label>
          </fieldset>
          <label className="check"><input type="checkbox" checked={!!editTopic.active} onChange={(e) => setEditTopic({ ...editTopic, active: e.target.checked ? 1 : 0 })} /> Aktif</label>
          <p className="muted small">Mengganti slug membuat redirect 301 otomatis dari alamat hub lama.</p>
          <div className="row">
            <button className="btn primary" onClick={saveTopic}>Simpan</button>
            <button className="btn" onClick={() => setEditTopic(null)}>Batal</button>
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
