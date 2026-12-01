import { useEffect, useState } from 'react';
import { api, fmtDate } from '../lib/api';

interface Redirect {
  id: number;
  from_path: string;
  to_path: string;
  status_code: number;
  created_at: string;
}

interface NotFound {
  path: string;
  hits: number;
  last_seen: string;
}

export function Redirects() {
  const [items, setItems] = useState<Redirect[]>([]);
  const [log, setLog] = useState<NotFound[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => {
    api.get<Redirect[]>('/redirects').then(setItems);
    api.get<NotFound[]>('/not-found').then(setLog);
  };
  useEffect(load, []);

  async function add() {
    try {
      await api.post('/redirects', { from_path: from, to_path: to });
      setFrom('');
      setTo('');
      setMsg('Redirect ditambahkan.');
      load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <div>
      {msg && <p className="notice">{msg}</p>}
      <div className="row box">
        <input placeholder="/path-lama" value={from} onChange={(e) => setFrom(e.target.value)} />
        →
        <input placeholder="/kanal/path-baru" value={to} onChange={(e) => setTo(e.target.value)} />
        <button className="btn primary" onClick={add}>Tambah 301</button>
      </div>

      <h2>Halaman tidak ditemukan (404)</h2>
      <p className="muted">Dicatat oleh Worker situs publik. Klik "buat redirect" untuk mengarahkan ke halaman yang benar.</p>
      <table className="table">
        <thead><tr><th>Path</th><th>Hit</th><th>Terakhir</th><th /></tr></thead>
        <tbody>
          {log.map((l) => (
            <tr key={l.path}>
              <td>{l.path}</td>
              <td>{l.hits}</td>
              <td className="muted small">{fmtDate(l.last_seen)}</td>
              <td className="right"><button className="btn small" onClick={() => setFrom(l.path)}>buat redirect</button></td>
            </tr>
          ))}
          {!log.length && <tr><td colSpan={4} className="muted">Belum ada.</td></tr>}
        </tbody>
      </table>
      {log.length > 0 && <button className="btn small" onClick={() => api.del('/not-found').then(load)}>Kosongkan log</button>}

      <h2>Redirect aktif</h2>
      <p className="muted">Dibuat otomatis saat slug/kanal artikel terbit diubah. Ditulis ke file <code>_redirects</code> saat build.</p>
      <table className="table">
        <thead><tr><th>Dari</th><th>Ke</th><th>Dibuat</th><th /></tr></thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id}>
              <td>{r.from_path}</td>
              <td>{r.to_path}</td>
              <td className="muted small">{fmtDate(r.created_at)}</td>
              <td className="right"><button className="btn small danger" onClick={() => api.del(`/redirects/${r.id}`).then(load)}>Hapus</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
