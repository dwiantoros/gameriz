import { useEffect, useRef, useState } from 'react';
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

/** "//game/x/" -> "/game/x": the public site 301s doubled slashes to this form, and the API only accepts it. */
const cleanFrom = (p: string) => {
  const s = p.trim().replace(/\/{2,}/g, '/');
  return s.length > 1 ? s.replace(/\/$/, '') : s;
};

export function Redirects() {
  const [items, setItems] = useState<Redirect[]>([]);
  const [log, setLog] = useState<NotFound[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  // Inline "buat redirect" form on a 404 row.
  const [editing, setEditing] = useState<string | null>(null);
  const [rowTo, setRowTo] = useState('');
  const [saving, setSaving] = useState(false);
  const rowInput = useRef<HTMLInputElement>(null);

  const load = () => {
    api.get<Redirect[]>('/redirects').then(setItems);
    api.get<NotFound[]>('/not-found').then(setLog);
  };
  useEffect(load, []);
  useEffect(() => {
    if (editing) rowInput.current?.focus();
  }, [editing]);

  async function save(fromPath: string, toPath: string): Promise<boolean> {
    const f = cleanFrom(fromPath);
    const t = toPath.trim();
    if (!f || !t) {
      setMsg({ text: 'Isi path lama dan tujuan redirect.', error: true });
      return false;
    }
    setSaving(true);
    try {
      await api.post('/redirects', { from_path: f, to_path: t });
      setMsg({ text: `Redirect ${f} → ${t} ditambahkan. Situs akan dibangun ulang dalam beberapa menit.` });
      load();
      return true;
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function add() {
    if (await save(from, to)) {
      setFrom('');
      setTo('');
    }
  }

  async function saveRow(path: string) {
    if (await save(path, rowTo)) {
      setEditing(null);
      setRowTo('');
    }
  }

  return (
    <div>
      {msg && <p className={msg.error ? 'notice error' : 'notice'}>{msg.text}</p>}
      <div className="row box">
        <input placeholder="/path-lama" value={from} onChange={(e) => setFrom(e.target.value)} />
        →
        <input placeholder="/kanal/path-baru atau https://..." value={to} onChange={(e) => setTo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn primary" onClick={add} disabled={saving}>Tambah 301</button>
      </div>

      <h2>Halaman tidak ditemukan (404)</h2>
      <p className="muted">Dicatat oleh Worker situs publik. Klik "buat redirect", isi tujuan, lalu Simpan. Path dengan garis miring dobel (//) otomatis dirapikan.</p>
      <table className="table">
        <thead><tr><th>Path</th><th>Hit</th><th>Terakhir</th><th /></tr></thead>
        <tbody>
          {log.map((l) => (
            <tr key={l.path}>
              <td>
                {l.path}
                {editing === l.path && (
                  <div className="row" style={{ marginBottom: 0 }}>
                    <span className="muted small">{cleanFrom(l.path)} →</span>
                    <input
                      ref={rowInput}
                      placeholder="/kanal/path-baru atau https://..."
                      value={rowTo}
                      onChange={(e) => setRowTo(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveRow(l.path);
                        if (e.key === 'Escape') setEditing(null);
                      }}
                    />
                    <button className="btn small primary" onClick={() => saveRow(l.path)} disabled={saving}>Simpan</button>
                    <button className="btn small" onClick={() => setEditing(null)}>Batal</button>
                  </div>
                )}
              </td>
              <td>{l.hits}</td>
              <td className="muted small">{fmtDate(l.last_seen)}</td>
              <td className="right">
                {editing !== l.path && (
                  <button className="btn small" onClick={() => { setEditing(l.path); setRowTo(''); setMsg(null); }}>buat redirect</button>
                )}
              </td>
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
