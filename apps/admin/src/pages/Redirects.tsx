import { useEffect, useState } from 'react';
import { api, fmtDate } from '../lib/api';

interface Redirect {
  id: number;
  from_path: string;
  to_path: string;
  status_code: number;
  created_at: string;
}

/** "//game/x/" -> "/game/x": the public site 301s doubled slashes to this form, and the API only accepts it. */
const cleanFrom = (p: string) => {
  const s = p.trim().replace(/\/{2,}/g, '/');
  return s.length > 1 ? s.replace(/\/$/, '') : s;
};

export function Redirects() {
  const [items, setItems] = useState<Redirect[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    api.get<Redirect[]>('/redirects').then(setItems);
  };
  useEffect(load, []);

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
      setMsg({ text: `Redirect ${f} → ${t} ditambahkan, aktif dalam ± 1 menit.` });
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

  return (
    <div>
      {msg && <p className={msg.error ? 'notice error' : 'notice'}>{msg.text}</p>}
      <div className="row box">
        <input placeholder="/path-lama" value={from} onChange={(e) => setFrom(e.target.value)} />
        →
        <input placeholder="/kanal/path-baru atau https://..." value={to} onChange={(e) => setTo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn primary" onClick={add} disabled={saving}>Tambah 301</button>
      </div>

      <h2>Redirect aktif</h2>
      <p className="muted">Dibuat otomatis saat slug/kanal artikel terbit diubah, atau ditambah manual di atas. Redirect baru aktif dalam ± 1 menit; build berikutnya juga menulisnya ke file <code>_redirects</code>.</p>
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
