import { useEffect, useRef, useState } from 'react';
import { api, fmtDate } from '../lib/api';
import { navigate } from '../lib/router';
import { useApp } from '../App';

// "Tulis dengan AI": draft an article from a keyword (with web research) or from a reference URL
// (used as a fact source only). The result always lands as a draft for an editor to check.

type Mode = 'keyword' | 'url';
type Length = 'pendek' | 'sedang' | 'panjang';

type Provider = 'workers-ai' | 'claude';

interface ProviderInfo {
  available: boolean;
  model: string;
  free: boolean;
  web_research: boolean;
}

interface Status {
  enabled: boolean;
  limit: number;
  used: number;
  providers: Record<Provider, ProviderInfo>;
}

interface Job {
  id: number;
  mode: Mode | 'translate';
  input: string;
  status: string;
  post_id: number | null;
  input_tokens: number;
  output_tokens: number;
  web_searches: number;
  error: string;
  created_at: string;
  user_name: string;
}

interface DoneEvent {
  type: 'done';
  provider: Provider;
  post_id: number;
  title: string;
  fact_check_notes: string;
  usage: { input_tokens: number; output_tokens: number; web_searches: number };
}

// Estimates only. Claude Opus 5.5: $4 / $20 per 1M tokens + web search $10 per 1,000 searches.
const estimateUsd = (i: number, o: number, s: number) => (i * 4 + o * 20) / 1_000_000 + s * 0.01;
// Workers AI gpt-oss-120b: 31,818 neurons per 1M input tokens, 68,182 per 1M output tokens (free: 10,000/day).
const estimateNeurons = (i: number, o: number) => Math.round((i * 31818 + o * 68182) / 1_000_000);

export function AiWriter() {
  const { categories } = useApp();
  const [status, setStatus] = useState<Status | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [mode, setMode] = useState<Mode>('keyword');
  const [input, setInput] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [length, setLength] = useState<Length>('sedang');
  const [notes, setNotes] = useState('');
  const [webSearch, setWebSearch] = useState(true);
  const [provider, setProvider] = useState<Provider>('workers-ai');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<DoneEvent | null>(null);
  const [error, setError] = useState('');
  const timer = useRef<number | null>(null);

  const load = () => {
    api
      .get<Status>('/ai/status')
      .then((st) => {
        setStatus(st);
        if (!st.providers['workers-ai'].available && st.providers.claude.available) setProvider('claude');
      })
      .catch((e) => setError(e.message));
    api.get<Job[]>('/ai/jobs').then(setJobs).catch(() => {});
  };
  useEffect(load, []);
  useEffect(() => () => {
    if (timer.current) window.clearInterval(timer.current);
  }, []);

  async function generate() {
    setError('');
    setResult(null);
    setProgress([]);
    setRunning(true);
    setElapsed(0);
    const start = Date.now();
    timer.current = window.setInterval(() => setElapsed(Math.round((Date.now() - start) / 1000)), 1000);
    try {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, provider, input, category_id: categoryId ? Number(categoryId) : null, length, notes, web_search: webSearch }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      // NDJSON: one JSON object per line (progress..., then done or error).
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as { type: 'progress' | 'error'; message: string } | DoneEvent;
          if (ev.type === 'progress') {
            const msg = ev.message;
            setProgress((p) => (p[p.length - 1] === msg ? p : [...p, msg]));
          } else if (ev.type === 'error') {
            throw new Error(ev.message);
          } else if (ev.type === 'done') {
            setResult(ev);
          }
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (timer.current) window.clearInterval(timer.current);
      setRunning(false);
      load();
    }
  }

  const activeCats = categories.filter((c) => c.active);
  const left = status ? status.limit - status.used : 0;
  const info = status?.providers[provider];
  const both = !!status?.providers['workers-ai'].available && !!status?.providers.claude.available;
  const canRun = !!info?.available && left > 0 && input.trim().length > 2 && !running;

  return (
    <div className="narrow">
      {status && !status.enabled && (
        <p className="error">
          AI belum tersedia di sini. Versi gratis memakai Cloudflare Workers AI dan aktif otomatis di CMS yang sudah di-deploy. Untuk mencoba di
          komputer lokal, jalankan <code>npx wrangler login</code> lalu <code>npm run dev:api:ai</code>.
        </p>
      )}
      {status?.enabled && (
        <p className="muted small">
          Sisa kuota Anda: {left} dari {status.limit} draf per 24 jam. Hasil selalu disimpan sebagai <strong>draf</strong>.
        </p>
      )}
      {both && (
        <div className="seg">
          <button type="button" className={provider === 'workers-ai' ? 'active' : ''} onClick={() => setProvider('workers-ai')}>Gratis (Workers AI)</button>
          <button type="button" className={provider === 'claude' ? 'active' : ''} onClick={() => setProvider('claude')}>Premium (Claude + riset web)</button>
        </div>
      )}
      {info?.available && (
        <p className="muted small">
          {info.free
            ? `Gratis: Cloudflare Workers AI (${info.model.split('/').pop()}), kuota 10.000 neuron/hari untuk seluruh akun (±15–30 draf), reset 07.00 WIB.`
            : `Berbayar: ${info.model} dengan riset web, ±US$0,10–0,40 per draf.`}
        </p>
      )}

      <div className="box form">
        <div className="seg">
          <button type="button" className={mode === 'keyword' ? 'active' : ''} onClick={() => setMode('keyword')}>Dari kata kunci</button>
          <button type="button" className={mode === 'url' ? 'active' : ''} onClick={() => setMode('url')}>Dari artikel referensi</button>
        </div>

        {mode === 'keyword' && info && !info.web_research && (
          <p className="notice small">
            Versi gratis tidak bisa mencari di internet: AI menulis dari pengetahuannya sendiri. Angka, harga, tarif, dan tanggal <strong>wajib dicek</strong> ke
            sumber resmi (AI mencatatnya di "Perlu dicek editor"). Untuk berita terbaru, lebih aman pakai mode "Dari artikel referensi" dengan URL sumber resmi.
          </p>
        )}
        {mode === 'keyword' ? (
          <label>
            Kata kunci atau topik
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="cara perpanjang SIM online 2026" />
          </label>
        ) : (
          <>
            <label>
              URL artikel referensi
              <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="https://..." />
            </label>
            <p className="notice small">
              AI hanya mengambil <strong>fakta</strong> dari artikel ini, lalu menulis artikel baru dengan struktur dan sudut pandang sendiri,
              dan mencantumkannya di daftar sumber. Menyalin atau memparafrasakan artikel media lain berisiko ditolak AdSense (konten bernilai rendah),
              melanggar kebijakan spam Google, dan hak cipta.
            </p>
          </>
        )}

        <div className="row">
          <label>
            Kanal
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Pilih otomatis</option>
              {activeCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>
            Panjang
            <select value={length} onChange={(e) => setLength(e.target.value as Length)}>
              <option value="pendek">Pendek (±600 kata)</option>
              <option value="sedang">Sedang (±1.000 kata)</option>
              <option value="panjang">Panjang (±1.600 kata)</option>
            </select>
          </label>
        </div>
        <label>
          Arahan tambahan (opsional)
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Fokus untuk pelajar, sertakan tabel biaya, sudut pandang pembaca di daerah…" />
        </label>
        {mode === 'keyword' && info?.web_research && (
          <label className="check">
            <input type="checkbox" checked={webSearch} onChange={(e) => setWebSearch(e.target.checked)} /> Riset web dulu (disarankan: fakta lebih akurat dan ada sumber)
          </label>
        )}
        <div className="row">
          <button className="btn primary" disabled={!canRun} onClick={generate}>
            {running ? `Menulis… ${elapsed} dtk` : '✨ Buat draf'}
          </button>
          <span className="muted small">Biasanya 1–3 menit.</span>
        </div>

        {running && (
          <ul className="ai-progress">
            {progress.map((p, i) => <li key={i}>{p}</li>)}
          </ul>
        )}
        {error && <p className="error">{error}</p>}
        {result && (
          <div className="notice">
            <strong>Draf siap: {result.title}</strong>
            {result.fact_check_notes && (
              <p className="small"><strong>Perlu dicek editor:</strong> {result.fact_check_notes}</p>
            )}
            <p className="small muted">
              {result.usage.input_tokens.toLocaleString('id-ID')} token masuk, {result.usage.output_tokens.toLocaleString('id-ID')} token keluar,{' '}
              {result.provider === 'claude'
                ? `${result.usage.web_searches} pencarian web. Perkiraan biaya ±US$${estimateUsd(result.usage.input_tokens, result.usage.output_tokens, result.usage.web_searches).toFixed(2)}.`
                : `Gratis. Memakai ±${estimateNeurons(result.usage.input_tokens, result.usage.output_tokens)} dari 10.000 neuron harian.`}
            </p>
            <button className="btn primary" onClick={() => navigate(`/posts/${result.post_id}`)}>Buka draf di editor →</button>
          </div>
        )}
      </div>

      <div className="box">
        <h3>Sebelum terbit, editor wajib:</h3>
        <ul className="small">
          <li>Cek setiap angka, tanggal, harga, dan syarat ke sumber resmi (lihat "Perlu dicek editor").</li>
          <li>Tambahkan gambar utama orisinal ≥ 1200px, pengalaman atau sudut pandang redaksi sendiri.</li>
          <li>Pastikan artikel tidak mirip kalimat demi kalimat dengan sumber mana pun.</li>
        </ul>
      </div>

      <h2>Riwayat</h2>
      <table className="table">
        <thead><tr><th>Waktu</th><th>Input</th><th>Oleh</th><th>Status</th><th /></tr></thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.id}>
              <td className="muted small">{fmtDate(j.created_at)}</td>
              <td className="small">{j.mode === 'url' ? '🔗 ' : j.mode === 'translate' ? '🌐 Terjemah ' : '🔑 '}{j.input}</td>
              <td className="small">{j.user_name}</td>
              <td>
                <span className={`badge ${j.status === 'done' ? 'published' : j.status}`}>{j.status === 'done' ? 'selesai' : j.status === 'failed' ? 'gagal' : 'berjalan'}</span>
                {j.error && <div className="small muted">{j.error}</div>}
              </td>
              <td className="right">{j.post_id && <button className="btn small" onClick={() => navigate(`/posts/${j.post_id}`)}>Buka</button>}</td>
            </tr>
          ))}
          {!jobs.length && <tr><td colSpan={5} className="muted">Belum ada.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
