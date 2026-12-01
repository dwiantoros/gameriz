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
  const load = () => api.get<Job[]>('/builds').then(setJobs);
  useEffect(() => {
    load();
  }, []);

  return (
    <div>
      <div className="row spread">
        <button className="btn primary" onClick={() => api.post('/builds').then(load)}>Rebuild sekarang</button>
      </div>
      <p className="muted">
        Setiap perubahan konten publik memicu GitHub Actions. Workflow menunggu 2 menit untuk mengumpulkan perubahan lain, lalu build + deploy
        (target &lt; 5 menit dari klik Terbitkan). Selama itu artikel baru dilayani oleh fallback Worker.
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
