import { useEffect, useState } from 'react';
import {
  AD_KIND_LABELS, AD_POSITION_LABELS, AD_POSITION_VALUE,
  type AdKind, type AdPage, type AdPosition, type AdSlot, type AdsenseSettings, type AllSettings,
} from '@gameriz/shared';
import { api } from '../lib/api';
import { SponsorAds } from './SponsorAds';

// ADS-1..ADS-9: all AdSense configuration without touching code, with revenue guidance per position.
// Below it: direct-sold sponsor ads on /game-online and the /pasang-iklan media kit (SponsorAds).

const PAGES: { v: AdPage; label: string }[] = [
  { v: 'home', label: 'Beranda' },
  { v: 'article', label: 'Artikel' },
  { v: 'category', label: 'Kategori/tag/penulis' },
];

const VALUE_ORDER: Record<string, number> = { tinggi: 0, sedang: 1, rendah: 2 };

export function Ads() {
  const [adsense, setAdsense] = useState<AdsenseSettings | null>(null);
  const [slots, setSlots] = useState<AdSlot[]>([]);
  const [msg, setMsg] = useState('');

  const loadSlots = () =>
    api.get<AdSlot[]>('/settings/ad-slots').then((list) =>
      setSlots([...list].sort((a, b) => VALUE_ORDER[AD_POSITION_VALUE[a.position].value] - VALUE_ORDER[AD_POSITION_VALUE[b.position].value])),
    );
  useEffect(() => {
    api.get<AllSettings>('/settings').then((s) => setAdsense(s.adsense));
    loadSlots();
  }, []);

  if (!adsense) return <p>Memuat…</p>;

  async function saveAdsense(next: AdsenseSettings) {
    try {
      await api.put('/settings/adsense', next);
      setAdsense(next);
      setMsg('Pengaturan AdSense tersimpan. ads.txt dan skrip diperbarui pada build berikutnya.');
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function saveSlot(slot: AdSlot) {
    try {
      if (slot.id) await api.put(`/settings/ad-slots/${slot.id}`, slot);
      else await api.post('/settings/ad-slots', slot);
      setMsg(`Slot "${slot.name}" tersimpan.`);
      loadSlots();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function removeSlot(slot: AdSlot) {
    if (!window.confirm(`Hapus slot ${slot.name}?`)) return;
    await api.del(`/settings/ad-slots/${slot.id}`);
    loadSlots();
  }

  async function applyPreset() {
    if (!window.confirm('Terapkan penempatan rekomendasi? Kode ad unit dan status aktif yang sudah diisi tetap dipertahankan.')) return;
    try {
      await api.post('/settings/ad-slots/preset');
      setMsg('Preset pendapatan diterapkan. Isi kode ad unit tiap slot lalu aktifkan.');
      loadSlots();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  const updSlot = (i: number, patch: Partial<AdSlot>) => setSlots(slots.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  return (
    <div>
      {msg && <p className="notice">{msg}</p>}

      <section className="box form narrow">
        <label>
          Publisher ID
          <input placeholder="ca-pub-0000000000000000" value={adsense.publisher_id} onChange={(e) => setAdsense({ ...adsense, publisher_id: e.target.value })} />
        </label>
        <p className="muted small">Skrip AdSense dan <code>/ads.txt</code> dibuat otomatis dari ID ini.</p>
        <label className="check">
          <input type="checkbox" checked={adsense.auto_ads} onChange={(e) => setAdsense({ ...adsense, auto_ads: e.target.checked })} /> Auto Ads (muat skrip AdSense di semua halaman; atur formatnya di dasbor AdSense, lihat rekomendasi di bawah)
        </label>
        <label className="check kill">
          <input type="checkbox" checked={adsense.kill_switch} onChange={(e) => setAdsense({ ...adsense, kill_switch: e.target.checked })} /> <strong>Mode iklan mati</strong> (global: tidak ada skrip dan slot iklan sama sekali, untuk masa pengajuan atau darurat)
        </label>
        <button className="btn primary" onClick={() => saveAdsense(adsense)}>Simpan</button>
      </section>

      <div className="row spread">
        <h2>Slot manual</h2>
        <button className="btn" onClick={applyPreset}>⚡ Terapkan preset pendapatan</button>
      </div>
      <div className="box small ads-guide">
        <strong>Cara kerja penempatan otomatis</strong>
        <ul>
          <li>Iklan dalam artikel hanya disisipkan di antara paragraf utama, tidak pernah di dalam kutipan, tabel, atau daftar.</li>
          <li>Jarak minimal 3 paragraf antar-iklan, tidak di 2 paragraf terakhir (sudah ada iklan akhir artikel), dan maksimal 1 iklan per ±250 kata (maks 5), agar konten selalu lebih banyak dari iklan sesuai kebijakan AdSense.</li>
          <li>Slot dimuat sekitar satu layar sebelum terlihat (lazy-load) dan ruangnya dicadangkan agar halaman tidak bergeser (CLS).</li>
        </ul>
      </div>

      <div className="slots">
        {slots.map((s, i) => {
          const value = AD_POSITION_VALUE[s.position];
          return (
            <div key={s.id || `new-${i}`} className="box form slot">
              <div className="row spread">
                <input className="slot-name" value={s.name} onChange={(e) => updSlot(i, { name: e.target.value })} />
                <label className="check"><input type="checkbox" checked={s.enabled} onChange={(e) => updSlot(i, { enabled: e.target.checked })} /> Aktif</label>
              </div>
              <p className={`value value--${value.value}`}>
                Nilai pendapatan: <strong>{value.value}</strong>. {value.tip}
                {s.kind !== value.kind && <> Format yang disarankan: <em>{AD_KIND_LABELS[value.kind]}</em>.</>}
              </p>
              {!s.ad_slot && <p className="muted small">Belum ada kode ad unit: buat unit "{AD_KIND_LABELS[s.kind]}" di AdSense → Iklan → Menurut unit iklan, lalu salin angka data-ad-slot.</p>}
              <div className="row">
                <label>
                  Posisi
                  <select value={s.position} onChange={(e) => updSlot(i, { position: e.target.value as AdPosition })}>
                    {(Object.keys(AD_POSITION_LABELS) as AdPosition[]).map((p) => <option key={p} value={p}>{AD_POSITION_LABELS[p]}</option>)}
                  </select>
                </label>
                <label>
                  Jenis unit
                  <select value={s.kind} onChange={(e) => updSlot(i, { kind: e.target.value as AdKind })}>
                    {(Object.keys(AD_KIND_LABELS) as AdKind[]).map((k) => <option key={k} value={k}>{AD_KIND_LABELS[k]}</option>)}
                  </select>
                </label>
              </div>
              <div className="row">
                <label>Kode ad unit (data-ad-slot)<input value={s.ad_slot} placeholder="1234567890" onChange={(e) => updSlot(i, { ad_slot: e.target.value })} /></label>
                {s.kind === 'in-feed' && (
                  <label>Layout key (data-ad-layout-key)<input value={s.layout_key} placeholder="-fb+5w+4e-db+86" onChange={(e) => updSlot(i, { layout_key: e.target.value })} /></label>
                )}
              </div>
              <div className="row">
                {s.position === 'in_article' && (
                  <label>Mulai setelah paragraf<input type="number" min={1} value={s.paragraph} onChange={(e) => updSlot(i, { paragraph: Number(e.target.value) })} /></label>
                )}
                {(s.position === 'in_article' || s.position === 'list') && (
                  <>
                    <label>Ulang tiap {s.position === 'list' ? 'item' : 'paragraf'}<input type="number" min={0} value={s.repeat_every} onChange={(e) => updSlot(i, { repeat_every: Number(e.target.value) })} /></label>
                    <label>Maks per halaman<input type="number" min={1} max={6} value={s.max_count} onChange={(e) => updSlot(i, { max_count: Number(e.target.value) })} /></label>
                  </>
                )}
                <label>Tinggi dicadangkan (px)<input type="number" value={s.min_height} onChange={(e) => updSlot(i, { min_height: Number(e.target.value) })} /></label>
              </div>
              <div className="row">
                <label>
                  Perangkat
                  <select value={s.devices} onChange={(e) => updSlot(i, { devices: e.target.value as AdSlot['devices'] })}>
                    <option value="all">Semua</option>
                    <option value="mobile">Mobile saja</option>
                    <option value="desktop">Desktop saja</option>
                  </select>
                </label>
                <label>Min. kata artikel<input type="number" min={0} value={s.min_words} onChange={(e) => updSlot(i, { min_words: Number(e.target.value) })} /></label>
              </div>
              <div className="row">
                Tampil di:
                {PAGES.map((p) => (
                  <label key={p.v} className="check">
                    <input
                      type="checkbox"
                      checked={s.pages.includes(p.v)}
                      onChange={(e) => updSlot(i, { pages: e.target.checked ? [...s.pages, p.v] : s.pages.filter((x) => x !== p.v) })}
                    />{' '}
                    {p.label}
                  </label>
                ))}
              </div>
              <div className="row">
                <button className="btn primary small" onClick={() => saveSlot(s)}>Simpan slot</button>
                {s.id ? <button className="btn danger small" onClick={() => removeSlot(s)}>Hapus</button> : null}
              </div>
            </div>
          );
        })}
      </div>
      <button
        className="btn"
        onClick={() =>
          setSlots([
            ...slots,
            { id: 0, name: 'Slot baru', position: 'in_article', kind: 'in-article', ad_slot: '', layout_key: '', min_height: 280, paragraph: 2, repeat_every: 5, max_count: 3, pages: ['article'], devices: 'all', min_words: 300, enabled: false },
          ])
        }
      >
        + Slot
      </button>

      <div className="box small ads-guide">
        <strong>Rekomendasi di dasbor AdSense (tidak bisa diatur dari kode)</strong>
        <ul>
          <li><strong>Auto ads:</strong> aktifkan hanya format <em>Anchor</em> (iklan tempel di bawah layar mobile) dan <em>Vignette</em> (layar penuh saat pindah halaman). Keduanya bernilai tinggi di mobile dan tidak bentrok dengan slot manual. Matikan iklan in-page otomatis agar penempatan tetap diatur dari sini.</li>
          <li><strong>Pengaturan blokir:</strong> izinkan semua kategori umum dan semua jaringan iklan (lebih banyak pengiklan yang bersaing = harga lebih tinggi).</li>
          <li><strong>Saldo iklan (Ad balance):</strong> setelah 1-2 bulan, uji turunkan ke 80-90%. Sering kali pendapatan hampir sama tapi halaman lebih cepat.</li>
          <li><strong>Optimasi:</strong> pantau laporan "Unit iklan" mingguan: unit dengan RPM paling rendah bisa dinonaktifkan atau dipindah.</li>
        </ul>
      </div>

      <SponsorAds />
    </div>
  );
}
