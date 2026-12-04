import { useEffect, useMemo, useRef, useState } from 'react';
import { STATUS_LABELS, countWords, slugify, utmUrl, type PostStatus } from '@gameriz/shared';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { api, fmtDate, fromLocalInput, toLocalInput, type MediaItem, type PostFull, type UserRow } from '../lib/api';
import { navigate } from '../lib/router';
import { useApp } from '../App';
import { RichEditor, type EditorValue } from '../components/Editor';
import { MediaPicker } from '../components/MediaLibrary';
import { Counter, GooglePreview, seoChecks } from '../components/SeoPanel';
import { EnglishPanel } from '../components/EnglishPanel';

type Form = Omit<PostFull, 'revisions' | 'can_edit' | 'tags'> & { tagsText: string; mark_updated: boolean };

export function PostEdit({ id }: { id: number }) {
  const { me, categories, topics, site } = useApp();
  const isEditor = me.role !== 'writer';
  const [post, setPost] = useState<PostFull | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [media, setMedia] = useState<Record<number, MediaItem>>({});
  const [picker, setPicker] = useState<null | 'featured' | 'og'>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [resetKey, setResetKey] = useState<number | undefined>(undefined);
  const [slugTouched, setSlugTouched] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const toast = useToast();

  // Ctrl+S saves with the current status; drafts autosave every 30 s. Both read the latest state via refs.
  const saveRef = useRef<(status: PostStatus, opts?: { silent?: boolean; publishedAt?: string }) => Promise<void>>();
  const live = useRef({ form, dirty, saving, canEdit: false });
  live.current = { form, dirty, saving, canEdit: !!post?.can_edit };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const s = live.current;
        if (s.form && s.canEdit && !s.saving) saveRef.current?.(s.form.status);
      }
    };
    window.addEventListener('keydown', onKey);
    const timer = window.setInterval(() => {
      const s = live.current;
      if (s.form && s.canEdit && s.dirty && !s.saving && s.form.status === 'draft') saveRef.current?.('draft', { silent: true });
    }, 30_000);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    api.get<PostFull>(`/posts/${id}`).then((p) => {
      setPost(p);
      setForm({ ...p, tagsText: p.tags.join(', '), mark_updated: false });
      setSlugTouched(p.status === 'published');
      const ids = [p.featured_media_id, p.og_media_id].filter(Boolean) as number[];
      for (const mid of ids) {
        api.get<MediaItem>(`/media/${mid}`).then((m) => setMedia((prev) => ({ ...prev, [m.id]: m }))).catch(() => {});
      }
    }).catch((e) => setMsg({ kind: 'error', text: e.message }));
    api.get<UserRow[]>('/users').then(setUsers).catch(() => {});
  }, [id]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => (f ? { ...f, [k]: v } : f));
    setDirty(true);
  };

  const category = categories.find((c) => c.id === form?.category_id);
  const channelTopics = topics.filter((t) => t.category_id === form?.category_id);
  const topic = channelTopics.find((t) => t.id === form?.topic_id);
  const publicUrl = `${site.url}/${category?.slug ?? 'kanal'}/${form?.slug ?? ''}`;
  const enPrefix = `${site.url}/en/${category ? category.slug_en || category.slug : 'section'}/`;
  const enUrl = form?.en?.slug ? enPrefix + form.en.slug : '';
  const checks = useMemo(
    () =>
      form
        ? seoChecks({
            title: form.title,
            metaTitle: form.meta_title,
            metaDescription: form.meta_description,
            html: form.content_html,
            hasFeatured: !!form.featured_media_id,
            featuredAlt: form.featured_alt,
            focusKeyword: form.focus_keyword,
            keyPoints: form.key_points ?? '',
            siteHost: new URL(site.url).host,
          })
        : [],
    [form, site.url],
  );

  if (!form || !post) {
    return msg ? <p className="error">{msg.text}</p> : (
      <div className="skeleton-page" aria-busy="true"><div className="sk sk--title" /><div className="sk sk--block" /><div className="sk sk--block" /></div>
    );
  }
  const readOnly = !post.can_edit;

  async function save(status: PostStatus, opts: { silent?: boolean; publishedAt?: string } = {}) {
    if (!form) return;
    if (!opts.silent && (status === 'published' || status === 'scheduled') && checks.some((c) => !c.ok)) {
      const failed = checks.filter((c) => !c.ok).map((c) => '• ' + c.text).join('\n');
      if (!window.confirm(`Masih ada catatan SEO:\n${failed}\n\nTetap lanjut?`)) return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const res = await api.put<{ status: PostStatus; slug: string; published_at: string | null; updated_at: string | null; en_slug: string }>(`/posts/${id}`, {
        ...form,
        ...(opts.publishedAt ? { published_at: opts.publishedAt } : {}),
        status,
        tags: form.tagsText.split(',').map((t) => t.trim()).filter(Boolean),
        noindex: !!form.noindex,
        disable_ads: !!form.disable_ads,
        sponsored: !!form.sponsored,
        sponsor_name: form.sponsor_name ?? '',
      });
      setForm((f) => (f ? { ...f, status: res.status, slug: res.slug, published_at: res.published_at, updated_at: res.updated_at, mark_updated: false, en: { ...f.en, slug: res.en_slug || f.en.slug } } : f));
      setPost((p) => (p ? { ...p, status: res.status } : p));
      setDirty(false);
      const label: Record<PostStatus, string> = {
        draft: 'Draf tersimpan.',
        review: 'Diajukan ke Editor untuk review.',
        scheduled: `Terjadwal terbit ${fmtDate(res.published_at)}.`,
        published: 'Terbit. Halaman statis diperbarui dalam beberapa menit; sementara itu artikel sudah bisa dibuka lewat fallback.',
      };
      setLastSaved(new Date());
      if (!opts.silent) toast('ok', label[res.status]);
      // Writers lose edit access once the post leaves draft/review.
      if (!isEditor && res.status !== 'draft' && res.status !== 'review') setPost((p) => (p ? { ...p, can_edit: false } : p));
    } catch (e) {
      toast('error', `${opts.silent ? 'Simpan otomatis gagal: ' : ''}${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }
  saveRef.current = save;

  const words = countWords(form.content_html);
  const futureDate = !!form.published_at && new Date(form.published_at) > new Date();
  const saveState = saving ? 'Menyimpan…' : dirty ? 'Belum disimpan' : lastSaved
    ? `Tersimpan ${lastSaved.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
    : 'Tersimpan';

  async function restore(revId: number) {
    if (!window.confirm('Muat revisi ini ke editor? Perubahan belum tersimpan akan hilang.')) return;
    const r = await api.get<{ title: string; excerpt: string; content_json: Record<string, unknown>; content_html: string }>(`/posts/${id}/revisions/${revId}`);
    setForm((f) => (f ? { ...f, title: r.title, excerpt: r.excerpt, content_json: r.content_json, content_html: r.content_html } : f));
    setResetKey(Date.now());
    setDirty(true);
  }

  async function remove() {
    if (!window.confirm('Hapus artikel ini permanen?')) return;
    await api.del(`/posts/${id}`);
    setDirty(false);
    navigate('/posts');
  }

  function pickMedia(m: MediaItem) {
    setMedia((prev) => ({ ...prev, [m.id]: m }));
    if (picker === 'featured') {
      setForm((f) => (f ? { ...f, featured_media_id: m.id, featured_alt: f.featured_alt || m.alt, featured_credit: f.featured_credit || m.credit } : f));
    } else {
      set('og_media_id', m.id);
    }
    setDirty(true);
    setPicker(null);
  }

  const featured = form.featured_media_id ? media[form.featured_media_id] : null;
  const og = form.og_media_id ? media[form.og_media_id] : null;
  const social = form.social ?? {};

  return (
    <div className="post-edit">
      <div className="post-main">
        <div className="editor-bar">
          <a href="#/posts" className="icon-btn" aria-label="Kembali ke daftar artikel" title="Kembali"><Icon name="arrowLeft" /></a>
          <span className={`pill pill--${form.status}`}>{STATUS_LABELS[form.status]}</span>
          <span className={dirty ? 'save-state dirty' : 'save-state'}>{saveState}</span>
          <span className="word-count hide-mobile">{words.toLocaleString('id-ID')} kata · {Math.max(1, Math.round(words / 200))} mnt baca</span>
          <span className="spacer" />
          {post.status === 'published' && category && (
            <a className="icon-btn hide-mobile" href={publicUrl} target="_blank" rel="noreferrer" title="Lihat di situs"><Icon name="external" /></a>
          )}
          {!readOnly && (
            <>
              {form.status !== 'published' && form.status !== 'scheduled' && (
                <button className="btn" disabled={saving} onClick={() => save('draft')} title="Ctrl+S">
                  <Icon name="save" size={16} /> <span className="hide-mobile">Simpan draf</span>
                </button>
              )}
              {!isEditor ? (
                <button className="btn primary" disabled={saving} onClick={() => save('review')}><Icon name="send" size={16} /> Ajukan review</button>
              ) : form.status === 'published' ? (
                <button className="btn primary" disabled={saving} onClick={() => save('published')} title="Ctrl+S"><Icon name="check" size={16} /> Perbarui</button>
              ) : form.status === 'scheduled' && futureDate ? (
                // Saving a scheduled article keeps it scheduled (no hidden fall-back to draft).
                <button className="btn primary" disabled={saving} onClick={() => save('scheduled')} title="Ctrl+S"><Icon name="clock" size={16} /> Simpan jadwal</button>
              ) : futureDate ? (
                <button className="btn primary" disabled={saving} onClick={() => save('scheduled')}><Icon name="clock" size={16} /> Jadwalkan</button>
              ) : (
                <button className="btn primary" disabled={saving} onClick={() => save('published')}><Icon name="send" size={16} /> Terbitkan</button>
              )}
            </>
          )}
        </div>
        {post.ai_job && (
          <p className="ai-banner">
            ✨ Draf ini ditulis AI dari {post.ai_job.mode === 'url' ? 'artikel referensi' : 'kata kunci'} <em>{post.ai_job.input}</em>. Wajib cek fakta dan sumber, tambahkan gambar orisinal, dan sentuhan redaksi sebelum terbit.
          </p>
        )}
        {readOnly && <p className="notice">Artikel ini sudah diajukan/terbit. Hanya Editor yang bisa mengubahnya.</p>}
        <input
          className="title-input"
          placeholder="Judul artikel"
          value={form.title}
          disabled={readOnly}
          onChange={(e) => {
            set('title', e.target.value);
            if (!slugTouched) set('slug', slugify(e.target.value));
          }}
        />
        <div className="slug-row">
          <span className="muted">{site.url}/{category?.slug ?? 'kanal'}/</span>
          <input
            value={form.slug}
            disabled={readOnly}
            onChange={(e) => {
              setSlugTouched(true);
              set('slug', e.target.value);
            }}
            onBlur={() => set('slug', slugify(form.slug))}
          />
        </div>
        {post.status === 'published' && <p className="muted small">Mengubah slug atau kanal artikel terbit otomatis membuat redirect 301.</p>}
        <label>
          Ringkasan (tampil di daftar artikel dan sebagai deskripsi cadangan)
          <textarea rows={2} value={form.excerpt} disabled={readOnly} onChange={(e) => set('excerpt', e.target.value)} />
        </label>
        <label>
          Poin penting (satu per baris, 2–5 poin). Jawab langsung pertanyaan pembaca: kalimat ringkas seperti ini yang paling mudah dikutip Google dan mesin jawaban AI.
          <textarea
            rows={3}
            value={form.key_points ?? ''}
            disabled={readOnly}
            placeholder={'Biaya pembuatan SIM A baru Rp120.000 (PNBP).\nPendaftaran bisa lewat aplikasi Digital Korlantas.'}
            onChange={(e) => set('key_points', e.target.value)}
          />
        </label>
        <RichEditor
          initial={form.content_json && Object.keys(form.content_json).length ? form.content_json : form.content_html}
          editable={!readOnly}
          resetKey={resetKey}
          onChange={(v: EditorValue) => {
            setForm((f) => (f ? { ...f, content_json: v.json, content_html: v.html } : f));
            setDirty(true);
          }}
        />
        <label>
          Sumber / referensi (satu per baris, format: <code>Nama sumber | https://url</code>). Wajib untuk Finansial & Kebutuhan Publik.
          <textarea rows={3} value={form.sources} disabled={readOnly} onChange={(e) => set('sources', e.target.value)} />
        </label>

        <EnglishPanel
          value={form.en}
          onChange={(update) => {
            setForm((f) => (f ? { ...f, en: update(f.en) } : f));
            setDirty(true);
          }}
          source={{
            title: form.title,
            excerpt: form.excerpt,
            key_points: form.key_points ?? '',
            meta_title: form.meta_title,
            meta_description: form.meta_description,
            featured_alt: form.featured_alt,
            content_html: form.content_html,
          }}
          readOnly={readOnly}
          urlPrefix={enPrefix}
          postId={id}
          postPublished={post.status === 'published'}
        />

        <details className="box">
          <summary>Versi sosial (caption IG, naskah 60 detik, hashtag)</summary>
          <label>
            Caption Instagram
            <textarea rows={3} value={social.instagram_caption ?? ''} onChange={(e) => set('social', { ...social, instagram_caption: e.target.value })} />
          </label>
          <label>
            Naskah video 60 detik (TikTok/Reels/Shorts)
            <textarea rows={4} value={social.video_script ?? ''} onChange={(e) => set('social', { ...social, video_script: e.target.value })} />
          </label>
          <label>
            Hashtag
            <input value={social.hashtags ?? ''} onChange={(e) => set('social', { ...social, hashtags: e.target.value })} />
          </label>
        </details>

        <div className="box">
          <h3>SEO</h3>
          <GooglePreview url={publicUrl} title={form.meta_title || form.title} description={form.meta_description || form.excerpt} />
          <label>
            Meta title <Counter value={form.meta_title || form.title} min={30} max={60} />
            <input value={form.meta_title} placeholder={form.title} onChange={(e) => set('meta_title', e.target.value)} />
          </label>
          <label>
            Meta description <Counter value={form.meta_description} min={70} max={160} />
            <textarea rows={2} value={form.meta_description} onChange={(e) => set('meta_description', e.target.value)} />
          </label>
          <label>
            Kata kunci fokus
            <input value={form.focus_keyword} onChange={(e) => set('focus_keyword', e.target.value)} />
          </label>
          <label>
            Canonical URL (kosongkan untuk otomatis)
            <input value={form.canonical_url} placeholder={publicUrl} onChange={(e) => set('canonical_url', e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={!!form.noindex} onChange={(e) => set('noindex', e.target.checked ? 1 : 0)} /> noindex (sembunyikan dari Google)
          </label>
          <div>
            Gambar OG (kosongkan untuk gambar otomatis berisi judul){' '}
            {og && <img className="og-thumb" src={og.thumb} alt="" />}
            <button type="button" className="btn small" onClick={() => setPicker('og')}>Pilih</button>
            {form.og_media_id && <button type="button" className="btn small" onClick={() => set('og_media_id', null)}>Hapus</button>}
          </div>
          <ul className="checks">
            {checks.map((c) => (
              <li key={c.text} className={c.ok ? 'ok' : 'warn'}>
                {c.ok ? '✓' : '!'} {c.text}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <aside className="post-side">
        <div className="box">
          <h3>Publikasi</h3>
          {!readOnly && (
            <div className="stack">
              {isEditor && (
                <>
                  <label>
                    Tanggal terbit <span className="muted small">(isi tanggal mendatang untuk menjadwalkan)</span>
                    <input type="datetime-local" value={toLocalInput(form.published_at)} onChange={(e) => set('published_at', fromLocalInput(e.target.value))} />
                  </label>
                  {post.status === 'published' && (
                    <label className="check">
                      <input type="checkbox" checked={form.mark_updated} onChange={(e) => set('mark_updated', e.target.checked)} /> Tandai "diperbarui" sekarang
                    </label>
                  )}
                  {post.status === 'published' && <button className="btn" disabled={saving} onClick={() => save('draft')}>Tarik ke draf</button>}
                  {post.status === 'scheduled' && (
                    <>
                      <p className="notice small">Terbit otomatis {fmtDate(form.published_at)}. Ubah tanggal di atas lalu klik Simpan jadwal untuk menggesernya.</p>
                      <button
                        className="btn"
                        disabled={saving}
                        onClick={() => {
                          if (window.confirm('Terbitkan artikel ini sekarang, bukan sesuai jadwal?')) save('published', { publishedAt: new Date(Date.now() - 60_000).toISOString() });
                        }}
                      >
                        Terbitkan sekarang
                      </button>
                      <button
                        className="btn"
                        disabled={saving}
                        onClick={() => {
                          if (window.confirm('Batalkan jadwal? Artikel kembali menjadi draf dan tidak akan terbit otomatis.')) save('draft');
                        }}
                      >
                        Batalkan jadwal
                      </button>
                    </>
                  )}
                </>
              )}
              {(isEditor || form.status === 'draft') && <button className="btn danger" onClick={remove}>Hapus</button>}
            </div>
          )}
          <p className="muted small">
            Terbit: {fmtDate(form.published_at)}
            <br />
            Diperbarui: {fmtDate(form.updated_at)}
          </p>
          {post.status === 'published' && category && (
            <a href={publicUrl} target="_blank" rel="noreferrer">Lihat di situs ↗</a>
          )}
          {post.status === 'published' && category && form.en.enabled && enUrl && (
            <>
              <br />
              <a href={enUrl} target="_blank" rel="noreferrer">Lihat versi Inggris ↗</a>
            </>
          )}
        </div>

        <div className="box">
          <h3>Kanal & tag</h3>
          <label>
            Kategori
            <select
              value={form.category_id ?? ''}
              onChange={(e) => {
                const cat = e.target.value ? Number(e.target.value) : null;
                set('category_id', cat);
                // A subchannel belongs to one channel: drop it when the channel changes.
                if (topics.find((t) => t.id === form.topic_id)?.category_id !== cat) set('topic_id', null);
              }}
            >
              <option value="">— pilih —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.active ? '' : ' (nonaktif)'}
                </option>
              ))}
            </select>
          </label>
          {channelTopics.length > 0 && (
            <label>
              Subkanal <span className="muted small">(opsional)</span>
              <select value={form.topic_id ?? ''} onChange={(e) => set('topic_id', e.target.value ? Number(e.target.value) : null)}>
                <option value="">— tanpa subkanal —</option>
                {channelTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.active ? '' : ' (nonaktif)'}
                  </option>
                ))}
              </select>
              {topic && category && (
                <span className="muted small">
                  Masuk hub {site.url}/{category.slug}/{topic.slug}. URL artikel tetap {site.url}/{category.slug}/{form.slug}.
                </span>
              )}
            </label>
          )}
          <label>
            Tag (pisahkan dengan koma)
            <input value={form.tagsText} onChange={(e) => set('tagsText', e.target.value)} />
          </label>
          {isEditor && (
            <label>
              Penulis
              <select value={form.author_id} onChange={(e) => set('author_id', Number(e.target.value))}>
                {users.filter((u) => u.active).map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="box">
          <h3>Gambar utama</h3>
          {featured ? <img className="featured" src={featured.url} alt={form.featured_alt} /> : form.featured_media_id ? <p className="muted">Gambar #{form.featured_media_id}</p> : null}
          <div className="row">
            <button type="button" className="btn small" onClick={() => setPicker('featured')}>{form.featured_media_id ? 'Ganti' : 'Pilih gambar'}</button>
            {form.featured_media_id && <button type="button" className="btn small" onClick={() => set('featured_media_id', null)}>Hapus</button>}
          </div>
          <label>
            Alt text (wajib)
            <input value={form.featured_alt} onChange={(e) => set('featured_alt', e.target.value)} />
          </label>
          <label>
            Kredit foto
            <input value={form.featured_credit} onChange={(e) => set('featured_credit', e.target.value)} />
          </label>
        </div>

        {isEditor && (
          <div className="box">
            <h3>Iklan</h3>
            <label className="check">
              <input type="checkbox" checked={!!form.disable_ads} onChange={(e) => set('disable_ads', e.target.checked ? 1 : 0)} /> Matikan iklan di artikel ini
            </label>
            <p className="muted small">Untuk berita duka atau konten sensitif.</p>
            <label className="check">
              <input type="checkbox" checked={!!form.sponsored} onChange={(e) => set('sponsored', e.target.checked ? 1 : 0)} /> Konten bersponsor (advertorial)
            </label>
            {!!form.sponsored && (
              <label>
                Nama sponsor (tampil di label)
                <input value={form.sponsor_name ?? ''} maxLength={80} placeholder="mis. Merek X" onChange={(e) => set('sponsor_name', e.target.value)} />
              </label>
            )}
            <p className="muted small">
              Artikel diberi label "Konten bersponsor" di halaman dan kartunya, semua tautan keluar memakai <code>rel="sponsored"</code>, dan
              artikel tidak dikirim ke Google News sitemap. Wajib dicentang untuk artikel berbayar (pedoman Dewan Pers dan Google).
            </p>
          </div>
        )}

        {post.status === 'published' && category && (
          <div className="box">
            <h3>Tautan untuk sosial (UTM)</h3>
            {['tiktok', 'instagram', 'youtube', 'whatsapp'].map((src) => {
              const u = utmUrl(publicUrl, src, form.slug);
              return (
                <div key={src} className="utm">
                  <span>{src}</span>
                  <button type="button" className="btn small" onClick={() => navigator.clipboard.writeText(u)}>Salin</button>
                </div>
              );
            })}
          </div>
        )}

        {post.revisions.length > 0 && (
          <div className="box">
            <h3>Revisi</h3>
            <ul className="revisions">
              {post.revisions.map((r) => (
                <li key={r.id}>
                  {fmtDate(r.created_at)} · {r.saved_by ?? '—'}{' '}
                  {!readOnly && <button type="button" className="link" onClick={() => restore(r.id)}>muat</button>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>

      {picker && <MediaPicker onPick={pickMedia} onClose={() => setPicker(null)} />}
    </div>
  );
}
