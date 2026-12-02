import { useEffect, useState } from 'react';
import { slugify } from '@gameriz/shared';
import { api, streamJob, type Translation } from '../lib/api';
import { RichEditor } from './Editor';
import { Counter } from './SeoPanel';
import { useToast } from './Toast';

/** What the AI translator reads: the Indonesian article as it is in the editor right now (saved or not). */
export interface TranslateSource {
  title: string;
  excerpt: string;
  key_points: string;
  meta_title: string;
  meta_description: string;
  featured_alt: string;
  content_html: string;
}

interface AiStatus {
  enabled: boolean;
  limit: number;
  used: number;
  providers: Record<'workers-ai' | 'claude', { available: boolean; model: string; free: boolean }>;
}

type TranslationOut = Omit<Translation, 'enabled' | 'content_json' | 'source' | 'updated_at'>;

const hasText = (html: string) => html.replace(/<[^>]+>/g, '').trim().length > 0;

/**
 * Optional English version of an article, published at /en/{section}/{slug} together with the Indonesian post.
 * Unchecked = the article stays Indonesian-only. "Terjemahkan dengan AI" fills the fields for the editor to review.
 */
export function EnglishPanel({
  value,
  onChange,
  source,
  readOnly,
  urlPrefix,
  postId,
  postPublished,
}: {
  value: Translation;
  /** Functional update: the editor's callbacks outlive renders, so they must never write a stale copy. */
  onChange: (update: (prev: Translation) => Translation) => void;
  source: TranslateSource;
  readOnly: boolean;
  urlPrefix: string;
  postId: number;
  postPublished: boolean;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(value.enabled || !!value.title || hasText(value.content_html));
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [provider, setProvider] = useState<'workers-ai' | 'claude'>('workers-ai');
  const [busy, setBusy] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState<number | undefined>(undefined);
  const [slugTouched, setSlugTouched] = useState(!!value.slug);

  useEffect(() => {
    if (open && !ai) api.get<AiStatus>('/ai/status').then(setAi).catch(() => {});
  }, [open, ai]);

  const set = <K extends keyof Translation>(k: K, v: Translation[K]) => onChange((prev) => ({ ...prev, [k]: v }));

  async function translate() {
    if (!source.title.trim() || !hasText(source.content_html)) {
      toast('error', 'Tulis judul dan isi artikel bahasa Indonesia dulu.');
      return;
    }
    if ((value.title || hasText(value.content_html)) && !window.confirm('Ganti isi versi Inggris yang sekarang dengan hasil terjemahan AI?')) return;
    setBusy('Memulai…');
    try {
      const done = await streamJob<{ type: 'done'; translation: TranslationOut; model: string }>(
        `/posts/${postId}/translate`,
        { ...source, provider },
        (m) => setBusy(m),
      );
      const t = done.translation;
      onChange((prev) => ({ ...prev, ...t, content_json: {}, source: 'ai' }));
      setSlugTouched(true);
      setResetKey(Date.now());
      setOpen(true);
      toast('ok', 'Terjemahan AI siap. Baca ulang, periksa istilah dan angka, lalu simpan.');
      setAi((s) => (s ? { ...s, used: s.used + 1 } : s));
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const providers = ai?.providers;
  const left = ai ? Math.max(0, ai.limit - ai.used) : null;

  return (
    <div className="box en-box">
      <div className="en-head">
        <h3>🌐 Versi bahasa Inggris</h3>
        <span className={`pill ${value.enabled ? 'pill--published' : 'pill--draft'}`}>{value.enabled ? 'Ikut terbit di /en' : 'Tidak diterbitkan'}</span>
        {value.source === 'ai' && <span className="pill pill--ai">terjemahan AI</span>}
      </div>
      <p className="muted small">
        Opsional per artikel. Jika dicentang, artikel ini juga tampil di edisi bahasa Inggris (<code>/en</code>) saat artikelnya terbit.
        Jika tidak, artikel hanya tampil dalam Bahasa Indonesia.
      </p>
      <label className="check">
        <input
          type="checkbox"
          checked={value.enabled}
          disabled={readOnly}
          onChange={(e) => {
            set('enabled', e.target.checked);
            if (e.target.checked) setOpen(true);
          }}
        />{' '}
        Terbitkan versi bahasa Inggris {postPublished ? '(langsung saat disimpan)' : '(bersama artikel ini)'}
      </label>

      {!open && !readOnly && (
        <div className="en-actions">
          <button type="button" className="btn small" onClick={() => setOpen(true)}>Tulis versi Inggris manual</button>
        </div>
      )}

      {open && (
        <>
          {!readOnly && (
            <div className="en-actions">
              <button type="button" className="btn small primary" disabled={!!busy || ai?.enabled === false} onClick={translate}>
                ✨ {busy ? busy : 'Terjemahkan dengan AI'}
              </button>
              {providers?.claude.available && (
                <select value={provider} onChange={(e) => setProvider(e.target.value as 'workers-ai' | 'claude')} disabled={!!busy} aria-label="Penyedia AI">
                  <option value="workers-ai">Workers AI (gratis)</option>
                  <option value="claude">Claude (berbayar, lebih natural)</option>
                </select>
              )}
              {left !== null && <span className="muted small">Sisa kuota AI hari ini: {left}</span>}
              {ai?.enabled === false && <span className="muted small">AI belum aktif di server ini.</span>}
            </div>
          )}
          <label>
            Judul (English)
            <input
              value={value.title}
              disabled={readOnly}
              placeholder="English headline"
              onChange={(e) => {
                const title = e.target.value;
                onChange((prev) => ({ ...prev, title, slug: slugTouched ? prev.slug : slugify(title) }));
              }}
            />
          </label>
          <div className="slug-row">
            <span className="muted">{urlPrefix}</span>
            <input
              value={value.slug}
              disabled={readOnly}
              onChange={(e) => {
                setSlugTouched(true);
                set('slug', e.target.value);
              }}
              onBlur={() => set('slug', slugify(value.slug))}
            />
          </div>
          <label>
            Ringkasan (English)
            <textarea rows={2} value={value.excerpt} disabled={readOnly} onChange={(e) => set('excerpt', e.target.value)} />
          </label>
          <label>
            Key points (satu per baris)
            <textarea rows={3} value={value.key_points} disabled={readOnly} onChange={(e) => set('key_points', e.target.value)} />
          </label>
          <RichEditor
            initial={value.content_json && Object.keys(value.content_json).length ? value.content_json : value.content_html}
            editable={!readOnly}
            resetKey={resetKey}
            onChange={(v) => onChange((prev) => ({ ...prev, content_json: v.json, content_html: v.html }))}
          />
          <label>
            Meta title (English) <Counter value={value.meta_title || value.title} min={30} max={60} />
            <input value={value.meta_title} disabled={readOnly} placeholder={value.title} onChange={(e) => set('meta_title', e.target.value)} />
          </label>
          <label>
            Meta description (English) <Counter value={value.meta_description} min={70} max={160} />
            <textarea rows={2} value={value.meta_description} disabled={readOnly} onChange={(e) => set('meta_description', e.target.value)} />
          </label>
          <label>
            Alt text gambar utama (English)
            <input value={value.featured_alt} disabled={readOnly} placeholder={source.featured_alt} onChange={(e) => set('featured_alt', e.target.value)} />
          </label>
          {value.source === 'ai' && (
            <p className="ai-banner small">
              Hasil terjemahan AI adalah draf. Periksa nama instansi, angka, harga, dan kutipan sebelum dicentang "Terbitkan".
            </p>
          )}
        </>
      )}
    </div>
  );
}
