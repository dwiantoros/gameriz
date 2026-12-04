import { useEffect, useState } from 'react';
import { SPONSOR_SLOT_LABELS, type AllSettings, type SponsorSettings, type SponsorSlot } from '@gameriz/shared';
import { api } from '../lib/api';

// Iklan langsung (dijual sendiri, bukan AdSense): slot di halaman /game-online, paket "Sponsor game", dan isi halaman
// /pasang-iklan (kontak, angka audiens, rate card). Tayang/klik slot game dihitung oleh Worker situs (POST /api/ad-event).

// Sama dengan apps/web/src/lib/games.ts (admin tidak mengimpor kode situs). Tambah di sini saat ada game baru.
const GAMES = [
  { slug: 'ular-neon', name: 'Ular Neon' },
  { slug: 'pecah-bata', name: 'Pecah Bata' },
  { slug: 'gabung-angka', name: 'Gabung Angka' },
  { slug: 'kurir-lompat', name: 'Kurir Lompat' },
  { slug: 'ingat-kartu', name: 'Ingat Kartu' },
  { slug: 'hujan-meteor', name: 'Hujan Meteor' },
];

interface Stats {
  days: number;
  totals: { campaign: string; slot: SponsorSlot; views: number; clicks: number; first_day: string; last_day: string }[];
  daily: { day: string; views: number; clicks: number }[];
}

const ctr = (v: number, c: number) => (v ? `${((c / v) * 100).toFixed(2)}%` : '-');
const num = (n: number) => Number(n || 0).toLocaleString('id-ID');
const cell = (v: string | number) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;

function Preview({ src, w, h }: { src: string; w: number; h: number }) {
  if (!/^https:\/\//.test(src)) return null;
  return <img src={src} alt="" style={{ width: Math.min(w, 150), aspectRatio: `${w} / ${h}`, objectFit: 'cover', borderRadius: 4, border: '1px solid #ddd' }} />;
}

export function SponsorAds() {
  const [s, setS] = useState<SponsorSettings | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [days, setDays] = useState(30);
  const [siteUrl, setSiteUrl] = useState('');
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    api.get<AllSettings>('/settings').then((r) => {
      setS(r.sponsor);
      setSiteUrl(r.site.url.replace(/\/$/, ''));
    });
  }, []);
  useEffect(() => {
    api.get<Stats>(`/ad-stats?days=${days}`).then(setStats).catch(() => setStats(null));
  }, [days]);

  if (!s) return null;
  const upd = (patch: Partial<SponsorSettings>) => setS({ ...s, ...patch });

  async function save() {
    try {
      await api.put('/settings/sponsor', s);
      setMsg({ text: 'Iklan langsung tersimpan. Halaman game dan /pasang-iklan diperbarui pada build berikutnya (beberapa menit).' });
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true });
    }
  }

  function exportCsv() {
    if (!stats) return;
    const rows = [['Kampanye', 'Slot', 'Tayang terlihat', 'Klik', 'CTR', 'Dari', 'Sampai'].map(cell).join(',')];
    for (const t of stats.totals) rows.push([t.campaign || '(tanpa nama)', SPONSOR_SLOT_LABELS[t.slot] ?? t.slot, t.views, t.clicks, ctr(t.views, t.clicks), t.first_day, t.last_day].map(cell).join(','));
    rows.push('');
    rows.push(['Tanggal', 'Tayang terlihat', 'Klik'].map(cell).join(','));
    for (const r of stats.daily) rows.push([r.day, r.views, r.clicks].map(cell).join(','));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `laporan-iklan-${s!.campaign || 'semua'}-${days}hari.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div>
      <div className="row spread">
        <h2>Iklan langsung di game &amp; halaman /pasang-iklan</h2>
        <a className="btn small" href={`${siteUrl}/pasang-iklan`} target="_blank" rel="noopener">Buka /pasang-iklan ↗</a>
      </div>
      <p className="muted small">
        Iklan yang Anda jual sendiri ke merek, tanpa AdSense. Bagian ini mengatur slot di semua halaman game; iklan langsung di
        artikel, beranda, dan kanal diatur di "Slot manual" di atas (pilih sumber "Iklan langsung"). AdSense sengaja tidak dipakai di dekat game:
        kebijakannya melarang iklan Google di popup dan mewajibkan jarak dari area permainan. Unggah gambar di Media lalu salin URL-nya.
      </p>
      {msg && <p className={`notice${msg.error ? ' error' : ''}`}>{msg.text}</p>}

      <section className="box form narrow">
        <h3>Kampanye yang tayang</h3>
        <div className="row">
          <label>Nama kampanye (untuk laporan)<input value={s.campaign} placeholder="mis. brandx-desember" onChange={(e) => upd({ campaign: e.target.value })} /></label>
          <label>Tayang sampai (WIB, opsional)<input type="date" value={s.ends_at} onChange={(e) => upd({ ends_at: e.target.value })} /></label>
        </div>
        <p className="muted small">Lewat dari tanggal ini, slot game otomatis disembunyikan di browser pengunjung walau belum ada build baru. Ganti nama kampanye setiap klien baru, agar laporannya terpisah.</p>

        <h3>Sidebar game</h3>
        <label className="check"><input type="checkbox" checked={s.game_sidebar_enabled} onChange={(e) => upd({ game_sidebar_enabled: e.target.checked })} /> Aktif</label>
        <div className="row">
          <label>Gambar desktop 300×600 (https://)<input value={s.game_sidebar_image} onChange={(e) => upd({ game_sidebar_image: e.target.value })} /></label>
          <Preview src={s.game_sidebar_image} w={300} h={600} />
        </div>
        <div className="row">
          <label>Gambar HP 320×100 (https://, tampil di bawah game)<input value={s.game_sidebar_image_mobile} onChange={(e) => upd({ game_sidebar_image_mobile: e.target.value })} /></label>
          <Preview src={s.game_sidebar_image_mobile} w={320} h={100} />
        </div>
        <label>URL tujuan<input value={s.game_sidebar_url} placeholder="https://merek.com/promo?utm_source=gameriz" onChange={(e) => upd({ game_sidebar_url: e.target.value })} /></label>
        <label>Teks alternatif (alt)<input value={s.game_sidebar_alt} onChange={(e) => upd({ game_sidebar_alt: e.target.value })} /></label>
        <label className="check">
          <input type="checkbox" checked={s.game_house_ad} onChange={(e) => upd({ game_house_ad: e.target.checked })} /> Saat sidebar kosong, tampilkan "Ruang iklan tersedia" (menautkan ke /pasang-iklan, desktop)
        </label>

        <h3>Popup antar-ronde</h3>
        <label className="check"><input type="checkbox" checked={s.game_popup_enabled} onChange={(e) => upd({ game_popup_enabled: e.target.checked })} /> Aktif</label>
        <div className="row">
          <label>Gambar 600×600 (https://)<input value={s.game_popup_image} onChange={(e) => upd({ game_popup_image: e.target.value })} /></label>
          <Preview src={s.game_popup_image} w={600} h={600} />
        </div>
        <label>URL tujuan<input value={s.game_popup_url} onChange={(e) => upd({ game_popup_url: e.target.value })} /></label>
        <div className="row">
          <label>Nama merek (label "Iklan · Merek")<input value={s.game_popup_brand} onChange={(e) => upd({ game_popup_brand: e.target.value })} /></label>
          <label>Teks alternatif (alt)<input value={s.game_popup_alt} onChange={(e) => upd({ game_popup_alt: e.target.value })} /></label>
        </div>
        <div className="row">
          <label>Muncul tiap N kali game over<input type="number" min={1} max={20} value={s.game_popup_every} onChange={(e) => upd({ game_popup_every: Number(e.target.value) })} /></label>
          <label>Bisa dilewati setelah (detik)<input type="number" min={3} max={15} value={s.game_popup_skip} onChange={(e) => upd({ game_popup_skip: Number(e.target.value) })} /></label>
        </div>
        <p className="muted small">Popup hanya muncul saat pemain menekan "Main lagi", minimal 1 menit bermain sejak popup terakhir, dan tidak langsung setelah pemain mengisi email.</p>

        <h3>Paket "Sponsor game"</h3>
        <label>
          Game yang disponsori
          <select value={s.game_brand_slug} onChange={(e) => upd({ game_brand_slug: e.target.value })}>
            <option value="">Tidak ada</option>
            {GAMES.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
          </select>
        </label>
        {s.game_brand_slug && (
          <>
            <div className="row">
              <label>Nama merek<input value={s.game_brand_name} onChange={(e) => upd({ game_brand_name: e.target.value })} /></label>
              <label>URL merek (opsional)<input value={s.game_brand_url} onChange={(e) => upd({ game_brand_url: e.target.value })} /></label>
            </div>
            <div className="row">
              <label>Logo (https://, PNG/SVG transparan, tinggi ≥ 64 px)<input value={s.game_brand_logo} onChange={(e) => upd({ game_brand_logo: e.target.value })} /></label>
              <Preview src={s.game_brand_logo} w={200} h={64} />
            </div>
            <p className="muted small">Logo tampil di bawah judul game dan di layar mulai ("Dipersembahkan oleh"). Untuk eksklusivitas, isi sidebar dan popup dengan materi merek yang sama.</p>
          </>
        )}

        <h3>Halaman /pasang-iklan</h3>
        <div className="row">
          <label>Email kontak iklan<input type="email" value={s.contact_email} onChange={(e) => upd({ contact_email: e.target.value })} /></label>
          <label>WhatsApp (628…)<input value={s.contact_whatsapp} placeholder="6281234567890" onChange={(e) => upd({ contact_whatsapp: e.target.value })} /></label>
        </div>
        <div className="row">
          <label>Tampilan halaman / bulan<input value={s.audience_views} placeholder="mis. 1,2 juta" onChange={(e) => upd({ audience_views: e.target.value })} /></label>
          <label>Pengunjung unik / bulan<input value={s.audience_users} placeholder="mis. 450 ribu" onChange={(e) => upd({ audience_users: e.target.value })} /></label>
        </div>
        <p className="muted small">Isi dari Cloudflare Web Analytics atau Search Console, bulatkan ke bawah. Kosong = kartu tidak ditampilkan. Jangan melebih-lebihkan: pengiklan bisa membandingkan dengan hasil kampanyenya.</p>
        <label>Catatan audiens (opsional, satu kalimat)<input value={s.audience_note} placeholder="mis. 70% pembaca dari HP, mayoritas usia 18-34" onChange={(e) => upd({ audience_note: e.target.value })} /></label>
        <label>
          Rate card (opsional, satu paket per baris: <code>Nama paket | Harga | Keterangan</code>)
          <textarea rows={5} value={s.rate_card} placeholder={'Sidebar game 1 minggu | Rp1.500.000 | desktop + banner HP\nPopup antar-ronde 1 minggu | Rp2.000.000 | semua game'} onChange={(e) => upd({ rate_card: e.target.value })} />
        </label>
        <p className="muted small">Kosong = halaman menulis "hubungi kami untuk rate card".</p>

        <button className="btn primary" onClick={save}>Simpan iklan langsung</button>
      </section>

      <section className="box narrow">
        <div className="row spread">
          <h3>Laporan tayang &amp; klik iklan langsung (game + slot manual)</h3>
          <div className="row">
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={7}>7 hari</option>
              <option value={30}>30 hari</option>
              <option value={90}>90 hari</option>
            </select>
            <button className="btn small" onClick={exportCsv} disabled={!stats?.totals.length}>Unduh CSV</button>
          </div>
        </div>
        <p className="muted small">Tayang = minimal separuh iklan terlihat selama 1 detik (sekali per muat halaman). Popup dihitung saat muncul. Angka ini estimasi untuk laporan ke klien, bukan dasar tagihan per impresi.</p>
        {!stats ? (
          <p className="muted small">Laporan belum tersedia (migrasi 0012_ad_events belum dijalankan?).</p>
        ) : stats.totals.length === 0 ? (
          <p className="muted small">Belum ada tayang dalam {days} hari terakhir.</p>
        ) : (
          <>
            <table className="table">
              <thead><tr><th>Kampanye</th><th>Slot</th><th>Tayang</th><th>Klik</th><th>CTR</th><th>Periode</th></tr></thead>
              <tbody>
                {stats.totals.map((t) => (
                  <tr key={t.campaign + t.slot}>
                    <td>{t.campaign || <span className="muted">(tanpa nama)</span>}</td>
                    <td className="muted small">{SPONSOR_SLOT_LABELS[t.slot] ?? t.slot}</td>
                    <td>{num(t.views)}</td>
                    <td>{num(t.clicks)}</td>
                    <td>{ctr(t.views, t.clicks)}</td>
                    <td className="muted small">{t.first_day} – {t.last_day}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <details>
              <summary className="small">Per hari</summary>
              <table className="table">
                <thead><tr><th>Tanggal</th><th>Tayang</th><th>Klik</th><th>CTR</th></tr></thead>
                <tbody>{stats.daily.map((r) => <tr key={r.day}><td>{r.day}</td><td>{num(r.views)}</td><td>{num(r.clicks)}</td><td>{ctr(r.views, r.clicks)}</td></tr>)}</tbody>
              </table>
            </details>
          </>
        )}
      </section>
    </div>
  );
}
