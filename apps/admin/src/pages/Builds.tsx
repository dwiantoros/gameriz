import { useEffect, useState } from 'react';
import { api, fmtDate } from '../lib/api';

interface Job {
  id: number;
  reason: string;
  status: string;
  message: string;
  created_at: string;
}

export function Builds() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const load = () => api.get<Job[]>('/builds').then(setJobs);
  useEffect(() => {
    load();
  }, []);

  const run = async (key: string, action: () => Promise<string>) => {
    setBusy(key);
    setMsg(null);
    try {
      setMsg({ text: await action(), error: false });
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true });
    } finally {
      setBusy('');
      load();
    }
  };
  const rebuild = () => run('rebuild', () => api.post('/builds').then(() => 'Rebuild dijadwalkan. Situs diperbarui dalam ± 5 menit.'));
  const purge = (withRebuild: boolean) =>
    run(withRebuild ? 'both' : 'purge', () =>
      api.post<{ message: string }>('/cache/purge', { rebuild: withRebuild }).then((r) => r.message),
    );

  return (
    <div>
      <div className="row">
        <button className="btn primary" disabled={!!busy} onClick={rebuild}>
          {busy === 'rebuild' ? 'Memproses…' : 'Rebuild sekarang'}
        </button>
        <button className="btn" disabled={!!busy} onClick={() => purge(false)}>
          {busy === 'purge' ? 'Membersihkan…' : 'Bersihkan cache Cloudflare'}
        </button>
        <button className="btn" disabled={!!busy} onClick={() => purge(true)}>
          {busy === 'both' ? 'Memproses…' : 'Bersihkan cache + rebuild'}
        </button>
      </div>
      {msg && <p className={msg.error ? 'error' : 'notice'}>{msg.text}</p>}
      <p className="muted">
        Setiap perubahan konten publik memicu GitHub Actions. Workflow menunggu 2 menit untuk mengumpulkan perubahan lain, lalu build + deploy
        (target &lt; 5 menit dari klik Terbitkan). Selama itu artikel baru dilayani oleh fallback Worker.
      </p>
      <p className="muted">
        <strong>Bersihkan cache Cloudflare</strong> menghapus semua salinan halaman dan gambar yang tersimpan di server Cloudflare
        (www, media, admin), sehingga pembaca langsung mendapat versi terbaru. Gunakan setelah mengganti gambar atau jika perubahan
        belum terlihat setelah build selesai. Halaman pertama setelah dibersihkan bisa sedikit lebih lambat dimuat.
      </p>
      <table className="table">
        <thead><tr><th>Waktu</th><th>Alasan</th><th>Status</th><th>Pesan</th></tr></thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.id}>
              <td className="muted small">{fmtDate(j.created_at)}</td>
              <td>{j.reason}</td>
              <td><span className={`badge ${j.status}`}>{j.status}</span></td>
              <td className="small">{j.message}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
