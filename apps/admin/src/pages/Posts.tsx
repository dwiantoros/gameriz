import { useEffect, useState } from 'react';
import { STATUS_LABELS, type PostStatus } from '@gameriz/shared';
import { api, fmtDate, timeAgo, type PostListItem } from '../lib/api';
import { navigate } from '../lib/router';
import { useApp } from '../App';
import { Icon } from '../components/Icon';

const TABS: ('' | PostStatus)[] = ['', 'draft', 'review', 'scheduled', 'published'];

export function Posts() {
  const { me, categories, newPost } = useApp();
  const [items, setItems] = useState<PostListItem[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<PostStatus, number>>>({});
  // The dashboard stat cards open this page on a given tab.
  const [status, setStatus] = useState<'' | PostStatus>(() => {
    const s = sessionStorage.getItem('posts-status') as PostStatus | null;
    sessionStorage.removeItem('posts-status');
    return s ?? '';
  });
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ status, category, q, page: String(page) });
      api
        .get<{ items: PostListItem[]; hasMore: boolean; counts: Partial<Record<PostStatus, number>> }>(`/posts?${qs}`)
        .then((r) => {
          setItems(r.items);
          setHasMore(r.hasMore);
          setCounts(r.counts);
        })
        .catch((e) => setError(e.message));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [status, category, q, page]);

  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const filtered = !!(q || category);

  return (
    <div>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t || 'all'}
            role="tab"
            aria-selected={status === t}
            className={status === t ? 'tab active' : 'tab'}
            onClick={() => {
              setStatus(t);
              setPage(1);
            }}
          >
            {t ? STATUS_LABELS[t] : me.role === 'writer' ? 'Artikel saya' : 'Semua'}
            <span className="tab-count">{t ? counts[t] ?? 0 : total}</span>
          </button>
        ))}
      </div>

      <div className="toolbar-row">
        <label className="search">
          <Icon name="search" size={16} />
          <input placeholder="Cari judul artikel…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </label>
        <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
          <option value="">Semua kanal</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <a className="btn" href="#/ai"><Icon name="sparkles" size={16} /> Tulis dengan AI</a>
      </div>

      {error && <p className="error">{error}</p>}
      {items === null ? (
        <div className="post-rows">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="post-row sk" style={{ height: 72 }} />)}</div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <Icon name="file" size={32} />
          <h2>{filtered ? 'Tidak ada artikel yang cocok' : status ? `Belum ada artikel ${STATUS_LABELS[status].toLowerCase()}` : 'Belum ada artikel'}</h2>
          <p className="muted">{filtered ? 'Coba kata kunci atau kanal lain.' : 'Mulai tulis sendiri, atau buat draf pertama dengan bantuan AI.'}</p>
          {!filtered && (
            <div className="row center">
              <button className="btn primary" onClick={newPost}><Icon name="plus" size={16} /> Tulis artikel</button>
              <a className="btn" href="#/ai"><Icon name="sparkles" size={16} /> Tulis dengan AI</a>
            </div>
          )}
        </div>
      ) : (
        <div className="post-rows">
          {items.map((p) => (
            <button type="button" key={p.id} className="post-row" onClick={() => navigate(`/posts/${p.id}`)}>
              {p.thumb ? <img src={p.thumb} alt="" loading="lazy" /> : <span className="row-thumb"><Icon name="image" /></span>}
              <span className="row-main">
                <strong>{p.title || <em className="muted">(tanpa judul)</em>}</strong>
                <small>
                  {p.category_name ?? 'Tanpa kanal'} · {p.author_name}
                  {p.ai && <span className="pill pill--ai">AI</span>}
                  {p.en && <span className="pill pill--en" title="Punya versi bahasa Inggris (/en)">EN</span>}
                </small>
              </span>
              <span className={`pill pill--${p.status}`}>{STATUS_LABELS[p.status]}</span>
              <span className="row-date" title={fmtDate(p.published_at ?? p.saved_at)}>
                {p.status === 'scheduled' ? fmtDate(p.published_at) : timeAgo(p.status === 'published' ? p.published_at : p.saved_at)}
              </span>
            </button>
          ))}
        </div>
      )}
      {(page > 1 || hasMore) && (
        <div className="row center pager">
          <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Sebelumnya</button>
          <span className="muted small">Halaman {page}</span>
          <button className="btn" disabled={!hasMore} onClick={() => setPage(page + 1)}>Berikutnya →</button>
        </div>
      )}
    </div>
  );
}
