import { useEffect, useState } from 'react';
import { api, fmtDate } from '../lib/api';

interface Row {
  id: number;
  email: string;
  game: string;
  play_seconds: number;
  consent_at: string;
  created_at: string;
}

interface Result {
  items: Row[];
  total: number;
  day: number;
  week: number;
}

const minutes = (s: number) => `${Math.round(s / 60)} mnt`;
/** CSV cell: quoted, and a leading = + - @ is neutralised so a spreadsheet never runs it as a formula. */
const cell = (v: string | number) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;

// Emails players give after 5 minutes on /game-online (stored by the public site's Worker). Admins only.
export function GameEmails() {
  const [data, setData] = useState<Result | null>(null);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = (query = q) => {
    api.get<Result>(`/game-emails${query ? `?q=${encodeURIComponent(query)}` : ''}`)
      .then(setData)
      .catch((e) => setMsg({ text: (e as Error).message, error: true }));
  };
  useEffect(() => {
    const t = setTimeout(() => load(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  async function exportCsv() {
    setBusy(true);
    try {
      const all = await api.get<Result>('/game-emails?all=1');
      const lines = [['email', 'game', 'menit_main', 'persetujuan', 'terdaftar'].join(',')].concat(
        all.items.map((r) => [cell(r.email), cell(r.game), Math.round(r.play_seconds / 60), cell(r.consent_at), cell(r.created_at)].join(',')),
      );
      const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `email-pemain-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  async function remove(r: Row) {
    if (!confirm(`Hapus ${r.email} dari daftar? Tindakan ini tidak bisa dibatalkan.`)) return;
    try {
      await api.del(`/game-emails/${r.id}`);
      setMsg({ text: `${r.email} dihapus.` });
      load();
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true });
    }
  }

  return (
    <div>
      <p className="muted">
        Email dari pemain <a href="/game-online" target="_blank" rel="noreferrer">game online</a> yang sudah bermain 5 menit dan setuju
        dihubungi soal game baru dan berita gaming. Ini data pribadi: unduh hanya untuk kirim newsletter, dan hapus email yang pemiliknya minta dihapus.
      </p>
      {msg && <p className={msg.error ? 'notice error' : 'notice'}>{msg.text}</p>}
      {data && (
        <div className="row box">
          <strong>{data.total.toLocaleString('id-ID')}</strong>&nbsp;email · {data.day} dalam 24 jam · {data.week} dalam 7 hari
        </div>
      )}
      <div className="row">
        <input type="search" placeholder="Cari email…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari email" />
        <button className="btn primary" onClick={exportCsv} disabled={busy || !data?.total}>{busy ? 'Menyiapkan…' : 'Unduh CSV'}</button>
      </div>
      <table className="table">
        <thead>
          <tr><th>Email</th><th>Game</th><th>Main</th><th>Terdaftar</th><th /></tr>
        </thead>
        <tbody>
          {data?.items.map((r) => (
            <tr key={r.id}>
              <td>{r.email}</td>
              <td className="muted small">{r.game || '-'}</td>
              <td className="muted small">{minutes(r.play_seconds)}</td>
              <td className="muted small">{fmtDate(r.created_at)}</td>
              <td className="right"><button className="btn small" onClick={() => remove(r)}>Hapus</button></td>
            </tr>
          ))}
          {data && !data.items.length && <tr><td colSpan={5} className="muted">{q ? 'Tidak ada email yang cocok.' : 'Belum ada.'}</td></tr>}
        </tbody>
      </table>
      {data && data.total > data.items.length && !q && <p className="muted small">Menampilkan 200 terbaru. Unduh CSV untuk daftar lengkap.</p>}
    </div>
  );
}
