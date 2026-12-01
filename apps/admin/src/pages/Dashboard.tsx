import { useEffect, useState } from 'react';
import { STATUS_LABELS, type PostStatus } from '@gameriz/shared';
import { api, fmtDate, timeAgo } from '../lib/api';
import { navigate } from '../lib/router';
import { useApp } from '../App';
import { Icon, type IconName } from '../components/Icon';

interface MiniPost {
  id: number;
  title: string;
  status: PostStatus;
  published_at: string | null;
  saved_at: string;
  author_name: string;
  category_name: string | null;
  thumb: string | null;
}

interface DashboardData {
  counts: Record<PostStatus, number>;
  published_last_30_days: number;
  review: MiniPost[];
  drafts: MiniPost[];
  scheduled: MiniPost[];
  recent: MiniPost[];
  build: { reason: string; status: string; message: string; created_at: string } | null;
  ads: { publisher_id: string; kill_switch: boolean };
  ai: { available: boolean; used: number; limit: number };
  readiness: { label: string; ok: boolean; link: string }[];
}

function PostRows({ items, empty, when }: { items: MiniPost[]; empty: string; when: (p: MiniPost) => string }) {
  if (!items.length) return <p className="muted small empty-inline">{empty}</p>;
  return (
    <ul className="mini-list">
      {items.map((p) => (
        <li key={p.id}>
          <button type="button" onClick={() => navigate(`/posts/${p.id}`)}>
            {p.thumb ? <img src={p.thumb} alt="" loading="lazy" /> : <span className="mini-thumb">{(p.category_name ?? '?').slice(0, 1)}</span>}
            <span className="mini-body">
              <strong>{p.title || '(tanpa judul)'}</strong>
              <small>{[p.category_name, p.author_name, when(p)].filter(Boolean).join(' · ')}</small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Dashboard() {
  const { me, newPost } = useApp();
  const [d, setD] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get<DashboardData>('/dashboard').then(setD).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!d) {
    return (
      <div className="stats">
        {[0, 1, 2, 3].map((i) => <div key={i} className="stat sk" style={{ height: 96 }} />)}
      </div>
    );
  }
  const isEditor = me.role !== 'writer';
  const stats: { status: PostStatus; icon: IconName }[] = [
    { status: 'published', icon: 'eye' },
    { status: 'review', icon: 'send' },
    { status: 'scheduled', icon: 'clock' },
    { status: 'draft', icon: 'file' },
  ];
  const readyDone = d.readiness.filter((r) => r.ok).length;

  return (
    <div className="dashboard">
      <section className="hello">
        <div>
          <h2>Halo, {me.name.split(' ')[0]} 👋</h2>
          <p className="muted">{d.published_last_30_days} artikel terbit dalam 30 hari terakhir.</p>
        </div>
        <div className="quick">
          <button type="button" className="quick-btn" onClick={newPost}><Icon name="plus" /> Tulis artikel</button>
          <a className="quick-btn" href="#/ai"><Icon name="sparkles" /> Tulis dengan AI{d.ai.available && <small>{d.ai.limit - d.ai.used} tersisa</small>}</a>
          <a className="quick-btn" href="#/media"><Icon name="image" /> Unggah gambar</a>
        </div>
      </section>

      <section className="stats">
        {stats.map((s) => (
          <a key={s.status} href={`#/posts?status=${s.status}`} className={`stat stat--${s.status}`} onClick={() => sessionStorage.setItem('posts-status', s.status)}>
            <Icon name={s.icon} size={20} />
            <strong>{d.counts[s.status] ?? 0}</strong>
            <span>{STATUS_LABELS[s.status]}</span>
          </a>
        ))}
      </section>

      {isEditor && d.ads.kill_switch && (
        <div className="callout callout--warn">
          <Icon name="alert" />
          <span>Mode iklan mati sedang aktif: situs belum menampilkan iklan.{me.role === 'admin' && <> <a href="#/ads">Atur iklan</a></>}</span>
        </div>
      )}

      <div className="dash-grid">
        <section className="card">
          <header className="card-head">
            <h3>{isEditor ? 'Menunggu review' : 'Diajukan ke editor'}</h3>
            {d.counts.review > 0 && <span className="pill pill--review">{d.counts.review}</span>}
          </header>
          <PostRows items={d.review} empty={isEditor ? 'Tidak ada artikel yang menunggu review. 🎉' : 'Belum ada artikel yang diajukan.'} when={(p) => timeAgo(p.saved_at)} />
        </section>

        <section className="card">
          <header className="card-head">
            <h3>Draf terakhir</h3>
            <a href="#/posts" className="small">Semua</a>
          </header>
          <PostRows items={d.drafts} empty="Belum ada draf." when={(p) => `disimpan ${timeAgo(p.saved_at)}`} />
        </section>

        <section className="card">
          <header className="card-head"><h3>Terjadwal</h3></header>
          <PostRows items={d.scheduled} empty="Tidak ada artikel terjadwal." when={(p) => fmtDate(p.published_at)} />
        </section>

        <section className="card">
          <header className="card-head"><h3>Baru terbit</h3></header>
          <PostRows items={d.recent} empty="Belum ada artikel terbit." when={(p) => timeAgo(p.published_at)} />
        </section>

        {isEditor && d.readiness.length > 0 && (
          <section className="card">
            <header className="card-head">
              <h3>Siap ajukan AdSense</h3>
              <span className="pill">{readyDone}/{d.readiness.length}</span>
            </header>
            <div className="progress"><span style={{ width: `${(readyDone / d.readiness.length) * 100}%` }} /></div>
            <ul className="checklist">
              {d.readiness.map((r) => (
                <li key={r.label} className={r.ok ? 'ok' : ''}>
                  <span className="tick">{r.ok ? <Icon name="check" size={14} /> : null}</span>
                  {r.ok ? r.label : <a href={r.link}>{r.label}</a>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {isEditor && (
          <section className="card">
            <header className="card-head">
              <h3>Build situs terakhir</h3>
              <a href="#/builds" className="small">Riwayat</a>
            </header>
            {d.build ? (
              <div className="build-last">
                <span className={`pill pill--${d.build.status}`}>{d.build.status}</span>
                <p>{d.build.reason}</p>
                <small className="muted">{timeAgo(d.build.created_at)}{d.build.message ? ` · ${d.build.message}` : ''}</small>
              </div>
            ) : (
              <p className="muted small empty-inline">Belum ada build.</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
