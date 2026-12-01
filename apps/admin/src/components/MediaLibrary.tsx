import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type MediaItem } from '../lib/api';
import { buildUploadForm, prepareImage } from '../lib/image';

// CMS-4: media library — upload, search, reuse.

export function MediaLibrary({ onPick, canDelete }: { onPick?: (m: MediaItem) => void; canDelete?: boolean }) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (p: number, query: string) => {
    const res = await api.get<{ items: MediaItem[]; hasMore: boolean }>(`/media?page=${p}&q=${encodeURIComponent(query)}`);
    setItems((prev) => (p === 1 ? res.items : [...prev, ...res.items]));
    setHasMore(res.hasMore);
    setPage(p);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(1, q).catch((e) => setError(String(e.message))), 250);
    return () => clearTimeout(t);
  }, [q, load]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError('');
    for (const file of Array.from(files)) {
      try {
        setBusy(`Mengompres ${file.name}…`);
        const img = await prepareImage(file);
        if (img.width < 1200) setError(`Catatan: ${file.name} lebarnya ${img.width}px. Untuk gambar utama, Google Discover menyarankan ≥ 1200px.`);
        setBusy(`Mengunggah ${file.name}…`);
        const created = await api.post<MediaItem>('/media', buildUploadForm(file, img, '', ''));
        setItems((prev) => [created, ...prev]);
        setSelected(created);
      } catch (e) {
        setError(`${file.name}: ${(e as Error).message}`);
      }
    }
    setBusy('');
    if (fileRef.current) fileRef.current.value = '';
  }

  async function saveMeta(m: MediaItem) {
    await api.put(`/media/${m.id}`, { alt: m.alt, credit: m.credit });
    setItems((prev) => prev.map((x) => (x.id === m.id ? m : x)));
  }

  async function remove(m: MediaItem) {
    if (!window.confirm('Hapus gambar ini dari media library?')) return;
    try {
      await api.del(`/media/${m.id}`);
      setItems((prev) => prev.filter((x) => x.id !== m.id));
      setSelected(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="media-lib">
      <div className="row">
        <input placeholder="Cari nama file, alt, kredit…" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="btn primary">
          Unggah gambar
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
        </label>
      </div>
      {busy && <p className="muted">{busy}</p>}
      {error && <p className="error">{error}</p>}
      <div className="media-body">
        <div className="media-grid">
          {items.map((m) => (
            <button key={m.id} type="button" className={selected?.id === m.id ? 'thumb sel' : 'thumb'} onClick={() => setSelected(m)}>
              <img src={m.thumb} alt={m.alt} loading="lazy" />
            </button>
          ))}
          {hasMore && (
            <button type="button" className="btn" onClick={() => load(page + 1, q)}>
              Muat lagi
            </button>
          )}
        </div>
        {selected && (
          <aside className="media-detail">
            <img src={selected.url} alt={selected.alt} />
            <p className="muted small">
              {selected.filename} · {selected.width}×{selected.height} · {Math.round(selected.bytes / 1024)} KB (3 ukuran WebP)
            </p>
            <label>
              Alt text (wajib untuk gambar utama)
              <input value={selected.alt} onChange={(e) => setSelected({ ...selected, alt: e.target.value })} onBlur={() => saveMeta(selected)} />
            </label>
            <label>
              Kredit
              <input value={selected.credit} onChange={(e) => setSelected({ ...selected, credit: e.target.value })} onBlur={() => saveMeta(selected)} />
            </label>
            <div className="row">
              {onPick && (
                <button
                  type="button"
                  className="btn primary"
                  onClick={async () => {
                    await saveMeta(selected);
                    onPick(selected);
                  }}
                >
                  Pakai gambar ini
                </button>
              )}
              <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(selected.large)}>
                Salin URL
              </button>
              {canDelete && (
                <button type="button" className="btn danger" onClick={() => remove(selected)}>
                  Hapus
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export function MediaPicker({ onPick, onClose }: { onPick: (m: MediaItem) => void; onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row spread">
          <h2>Media library</h2>
          <button type="button" className="btn" onClick={onClose}>
            Tutup
          </button>
        </div>
        <MediaLibrary onPick={onPick} />
      </div>
    </div>
  );
}
