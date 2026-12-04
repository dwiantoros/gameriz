import { useEffect, useState } from 'react';
import {
  AD_KIND_LABELS, AD_POSITION_LABELS, AD_POSITION_VALUE, DIRECT_SIZES, EMPTY_CREATIVE, directLive, todayWib,
  type AdKind, type AdPage, type AdPosition, type AdSlot, type AdsenseSettings, type AllSettings, type DirectCreative,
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

/** Status iklan langsung untuk badge di kartu slot. */
function directStatus(s: AdSlot): { label: string; tone: 'ok' | 'warn' | 'off' } {
  const c = s.direct;
  const today = todayWib();
  if (!s.enabled) return { label: 'Nonaktif', tone: 'off' };
  if (c.ends_at && today > c.ends_at) return { label: `Selesai ${c.ends_at}`, tone: 'off' };
  if (c.starts_at && today < c.starts_at) return { label: `Terjadwal mulai ${c.starts_at}`, tone: 'warn' };
  if (!directLive(s, today)) return { label: 'Materi belum lengkap', tone: 'warn' };
  return { label: c.ends_at ? `Tayang s.d. ${c.ends_at}` : 'Tayang', tone: 'ok' };
}

function Thumb({ src, w, h }: { src: string; w: number; h: number }) {
  if (!/^https:\/\//.test(src)) return null;
  const scale = Math.min(1, 220 / w, 160 / h);
  return <img src={src} alt="" style={{ width: Math.round(w * scale), height: Math.round(h * scale), objectFit: 'cover', borderRadius: 4, border: '1px solid #ddd', flex: 'none' }} />;
}

const NEW_ADSENSE: AdSlot = {
  id: 0, name: 'Slot baru', source: 'adsense', direct: EMPTY_CREATIVE, position: 'in_article', kind: 'in-article', ad_slot: '', layout_key: '',
  min_height: 280, paragraph: 2, repeat_every: 5, max_count: 3, pages: ['article'], devices: 'all', min_words: 300, enabled: false,
};
const NEW_DIRECT: AdSlot = {
  ...NEW_ADSENSE, name: 'Iklan langsung baru', source: 'direct', position: 'sidebar', kind: 'half-page', min_height: 0, repeat_every: 0, max_count: 1,
  pages: ['home', 'article', 'category'], devices: 'all', min_words: 0,
};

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
  const updDirect = (i: number, patch: Partial<DirectCreative>) => setSlots(slots.map((s, j) => (j === i ? { ...s, direct: { ...s.direct, ...patch } } : s)));
  const directPositions = new Set(slots.filter((s) => s.source === 'direct' && s.id && directLive(s, todayWib()) && s.enabled).map((s) => s.position));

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
          <input type="checkbox" checked={adsense.kill_switch} onChange={(e) => setAdsense({ ...adsense, kill_switch: e.target.checked })} /> <strong>Mode AdSense mati</strong> (tidak ada skrip dan unit AdSense sama sekali, untuk masa pengajuan atau darurat). Iklan langsung tetap tayang; matikan per slot.
        </label>
        <button className="btn primary" onClick={() => saveAdsense(adsense)}>Simpan</button>
      </section>

      <div className="row spread">
        <h2>Slot manual</h2>
        <div className="row">
          <button className="btn" onClick={() => setSlots([...slots, { ...NEW_DIRECT, direct: { ...EMPTY_CREATIVE } }])}>+ Iklan langsung</button>
          <button className="btn" onClick={applyPreset}>⚡ Terapkan preset pendapatan</button>
        </div>
      </div>
      <div className="box small ads-guide">
        <strong>Cara kerja penempatan otomatis</strong>
        <ul>
          <li>Iklan dalam artikel hanya disisipkan di antara paragraf utama, tidak pernah di dalam kutipan, tabel, atau daftar.</li>
          <li>Jarak minimal 3 paragraf antar-iklan, tidak di 2 paragraf terakhir (sudah ada iklan akhir artikel), dan maksimal 1 iklan per ±250 kata (maks 5), agar konten selalu lebih banyak dari iklan sesuai kebijakan AdSense.</li>
          <li>Slot dimuat sekitar satu layar sebelum terlihat (lazy-load) dan ruangnya dicadangkan agar halaman tidak bergeser (CLS).</li>
          <li><strong>Iklan langsung</strong> (materi dari klien: gambar + URL) yang aktif dan dalam jadwal <em>menggantikan</em> AdSense di posisi yang sama. Setelah tanggal selesai, posisi itu kembali ke AdSense otomatis (situs dibangun ulang tengah malam WIB).</li>
          <li>Tayang terlihat dan klik iklan langsung masuk laporan di bagian bawah halaman ini.</li>
        </ul>
      </div>

      <div className="slots">
        {slots.map((s, i) => {
          const value = AD_POSITION_VALUE[s.position];
          const direct = s.source === 'direct';
          const size = DIRECT_SIZES[s.position];
          const st = direct ? directStatus(s) : null;
          const replaced = !direct && s.enabled && directPositions.has(s.position);
          return (
            <div key={s.id || `new-${i}`} className={`box form slot${direct ? ' slot--direct' : ''}`}>
              <div className="row spread">
                <input className="slot-name" value={s.name} onChange={(e) => updSlot(i, { name: e.target.value })} />
                <label className="check"><input type="checkbox" checked={s.enabled} onChange={(e) => updSlot(i, { enabled: e.target.checked })} /> Aktif</label>
              </div>
              <div className="row">
                <label>
                  Sumber iklan
                  <select value={s.source} onChange={(e) => updSlot(i, { source: e.target.value as AdSlot['source'] })}>
                    <option value="adsense">Google AdSense</option>
                    <option value="direct">Iklan langsung (gambar + URL dari klien)</option>
                  </select>
                </label>
                {st && <span className={`badge badge--${st.tone}`}>{st.label}</span>}
                {replaced && <span className="badge badge--warn">Sedang digantikan iklan langsung</span>}
              </div>
              {direct ? (
                <>
                  <p className="muted small">Ukuran materi: {size.note} Kirim gambar 2× untuk layar tajam, maks. 150 KB. Unggah di Media lalu salin URL-nya.</p>
                  <div className="row">
                    <label>
                      {s.position === 'list' ? 'Gambar kartu 16:9 (https://)' : `Gambar desktop ${size.desktop.join('×')} (https://)`}
                      <input value={s.direct.image} onChange={(e) => updDirect(i, { image: e.target.value })} />
                    </label>
                    <Thumb src={s.direct.image} w={size.desktop[0]} h={size.desktop[1]} />
                  </div>
                  {size.mobile && (
                    <div className="row">
                      <label>
                        Gambar HP {size.mobile.join('×')} (opsional, kosong = pakai gambar desktop)
                        <input value={s.direct.image_mobile} onChange={(e) => updDirect(i, { image_mobile: e.target.value })} />
                      </label>
                      <Thumb src={s.direct.image_mobile} w={size.mobile[0]} h={size.mobile[1]} />
                    </div>
                  )}
                  {s.position === 'list' && (
                    <label>Judul kartu (≤ 70 karakter)<input value={s.direct.title} maxLength={90} onChange={(e) => updDirect(i, { title: e.target.value })} /></label>
                  )}
                  <label>URL tujuan<input value={s.direct.url} placeholder="https://merek.com/promo?utm_source=gameriz" onChange={(e) => updDirect(i, { url: e.target.value })} /></label>
                  <div className="row">
                    <label>Nama merek (label "Iklan · Merek")<input value={s.direct.brand} onChange={(e) => updDirect(i, { brand: e.target.value })} /></label>
                    <label>Teks alternatif (alt)<input value={s.direct.alt} onChange={(e) => updDirect(i, { alt: e.target.value })} /></label>
                  </div>
                  <div className="row">
                    <label>Nama kampanye (laporan)<input value={s.direct.campaign} placeholder="mis. brandx-desember" onChange={(e) => updDirect(i, { campaign: e.target.value })} /></label>
                    <label>Mulai tayang (WIB)<input type="date" value={s.direct.starts_at} onChange={(e) => updDirect(i, { starts_at: e.target.value })} /></label>
                    <label>Selesai tayang (WIB)<input type="date" value={s.direct.ends_at} onChange={(e) => updDirect(i, { ends_at: e.target.value })} /></label>
                  </div>
                  <div className="row">
                    <label>
                      Posisi
                      <select value={s.position} onChange={(e) => updSlot(i, { position: e.target.value as AdPosition })}>
                        {(Object.keys(AD_POSITION_LABELS) as AdPosition[]).map((p) => <option key={p} value={p}>{AD_POSITION_LABELS[p]}</option>)}
                      </select>
                    </label>
                    {s.position === 'in_article' && (
                      <label>Setelah paragraf<input type="number" min={1} value={s.paragraph} onChange={(e) => updSlot(i, { paragraph: Number(e.target.value) })} /></label>
                    )}
                    {(s.position === 'in_article' || s.position === 'list') && (
                      <>
                        <label>Ulang tiap {s.position === 'list' ? 'item' : 'paragraf'} (0 = sekali)<input type="number" min={0} value={s.repeat_every} onChange={(e) => updSlot(i, { repeat_every: Number(e.target.value) })} /></label>
                        <label>Maks per halaman<input type="number" min={1} max={6} value={s.max_count} onChange={(e) => updSlot(i, { max_count: Number(e.target.value) })} /></label>
                      </>
                    )}
                    <label>
                      Perangkat
                      <select value={s.devices} onChange={(e) => updSlot(i, { devices: e.target.value as AdSlot['devices'] })}>
                        <option value="all">Semua</option>
                        <option value="mobile">Mobile saja</option>
                        <option value="desktop">Desktop saja</option>
                      </select>
                    </label>
                  </div>
                </>
              ) : (
              <>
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
              </>
              )}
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
            { ...NEW_ADSENSE, direct: { ...EMPTY_CREATIVE } },
          ])
        }
      >
        + Slot AdSense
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
