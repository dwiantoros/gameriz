import type { ReactNode } from 'react';
import { SPONSOR_SLOT_LABELS, todayWib, type SponsorSettings, type SponsorSlot } from '@gameriz/shared';
import { Icon } from '../components/Icon';
import { Field, Help, ImageField, Pill, Seg, Switch, ToggleRow, isHttps, type Tone } from '../components/AdKit';

// Iklan langsung (dijual sendiri, bukan AdSense): slot di halaman /game-online, paket "Sponsor game", isi halaman
// /pasang-iklan (kontak, angka audiens, rate card) dan laporan tayang/klik. Tayang/klik dihitung oleh Worker situs
// (POST /api/ad-event). State lives in pages/Ads.tsx so switching tabs keeps unsaved edits; it is saved from the save bar there.

// Sama dengan apps/web/src/lib/games.ts (admin tidak mengimpor kode situs). Tambah di sini saat ada game baru.
const GAMES = [
  { slug: 'ular-neon', name: 'Ular Neon' },
  { slug: 'pecah-bata', name: 'Pecah Bata' },
  { slug: 'gabung-angka', name: 'Gabung Angka' },
  { slug: 'kurir-lompat', name: 'Kurir Lompat' },
  { slug: 'ingat-kartu', name: 'Ingat Kartu' },
  { slug: 'hujan-meteor', name: 'Hujan Meteor' },
];

export interface AdStats {
  days: number;
  totals: { campaign: string; slot: SponsorSlot; views: number; clicks: number; first_day: string; last_day: string }[];
  daily: { day: string; views: number; clicks: number }[];
}

type Upd = (patch: Partial<SponsorSettings>) => void;

const ctr = (v: number, c: number) => (v ? `${((c / v) * 100).toFixed(2)}%` : '-');
const num = (n: number) => Number(n || 0).toLocaleString('id-ID');
const cell = (v: string | number) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;

/** Status of the three game placements, for the cards here and the Ringkasan tab. */
export function gameStatus(s: SponsorSettings, today: string) {
  const ended = !!(s.ends_at && today > s.ends_at);
  const one = (name: string, enabled: boolean, ready: boolean): { name: string; label: string; tone: Tone } =>
    !enabled ? { name, label: 'Nonaktif', tone: 'off' }
      : ended ? { name, label: `Kampanye selesai ${s.ends_at}`, tone: 'warn' }
        : !ready ? { name, label: 'Materi belum lengkap', tone: 'warn' }
          : { name, label: s.ends_at ? `Tayang s.d. ${s.ends_at}` : 'Tayang', tone: 'ok' };
  const items = [
    one('Sidebar game', s.game_sidebar_enabled, isHttps(s.game_sidebar_url) && (isHttps(s.game_sidebar_image) || isHttps(s.game_sidebar_image_mobile))),
    one('Popup antar-ronde', s.game_popup_enabled, isHttps(s.game_popup_url) && isHttps(s.game_popup_image)),
    one('Sponsor game', !!s.game_brand_slug, !!s.game_brand_name.trim() && isHttps(s.game_brand_logo)),
  ];
  return { items, live: items.filter((i) => i.tone === 'ok').length };
}

function PlacementCard({ title, desc, enabled, onToggle, status, children }: {
  title: string; desc: string; enabled: boolean; onToggle: (v: boolean) => void; status: { label: string; tone: Tone }; children: ReactNode;
}) {
  return (
    <section className={`box ad-section placement${enabled ? '' : ' is-off'}`}>
      <div className="ad-section__head">
        <div>
          <h3>{title} <Pill tone={status.tone}>{status.label}</Pill></h3>
          <p className="muted small">{desc}</p>
        </div>
        <Switch checked={enabled} onChange={onToggle} label={`Aktifkan ${title}`} />
      </div>
      {enabled ? children : <p className="placement__off muted small">Nonaktif. Nyalakan untuk mengisi materi.</p>}
    </section>
  );
}

/* ---------------------------------------------------------------- Iklan game */

export function GameAds({ s, upd, siteUrl }: { s: SponsorSettings; upd: Upd; siteUrl: string }) {
  const st = gameStatus(s, todayWib());
  return (
    <>
      <p className="page-intro">
        Iklan yang Anda jual sendiri di semua halaman <a href={`${siteUrl}/game-online`} target="_blank" rel="noopener">/game-online</a>.
        AdSense sengaja tidak dipakai di dekat game: kebijakannya melarang iklan Google di popup dan mewajibkan jarak dari area permainan.
      </p>

      <section className="box ad-section">
        <div className="ad-section__head">
          <div>
            <h3>Kampanye yang tayang</h3>
            <p className="muted small">Berlaku untuk ketiga penempatan di bawah. Ganti nama kampanye setiap klien baru agar laporannya terpisah.</p>
          </div>
        </div>
        <div className="f-grid">
          <Field label="Nama kampanye" hint="Label di tab Laporan.">
            <input value={s.campaign} placeholder="mis. brandx-desember" onChange={(e) => upd({ campaign: e.target.value })} />
          </Field>
          <Field label="Tayang sampai (WIB)" hint="Opsional. Lewat tanggal ini, iklan game langsung disembunyikan di browser pengunjung.">
            <input type="date" value={s.ends_at} onChange={(e) => upd({ ends_at: e.target.value })} />
          </Field>
        </div>
      </section>

      <PlacementCard
        title="Sidebar game"
        desc="300×600 di samping pemutar (desktop) dan banner 320×100 di bawah pemutar (HP)."
        enabled={s.game_sidebar_enabled}
        onToggle={(v) => upd({ game_sidebar_enabled: v })}
        status={st.items[0]}
      >
        <ImageField label="Gambar desktop" w={300} h={600} value={s.game_sidebar_image} onChange={(v) => upd({ game_sidebar_image: v })} />
        <ImageField label="Gambar HP" w={320} h={100} value={s.game_sidebar_image_mobile} hint="Tampil di bawah game di layar HP." onChange={(v) => upd({ game_sidebar_image_mobile: v })} />
        <div className="f-grid">
          <Field label="URL tujuan" wide error={s.game_sidebar_url && !isHttps(s.game_sidebar_url) ? 'Harus diawali https://' : undefined}>
            <input value={s.game_sidebar_url} placeholder="https://merek.com/promo?utm_source=gameriz" onChange={(e) => upd({ game_sidebar_url: e.target.value })} />
          </Field>
          <Field label="Teks alternatif (alt)" wide>
            <input value={s.game_sidebar_alt} onChange={(e) => upd({ game_sidebar_alt: e.target.value })} />
          </Field>
        </div>
      </PlacementCard>

      <PlacementCard
        title="Popup antar-ronde"
        desc='Gambar 1:1 yang muncul saat pemain menekan "Main lagi". Minimal 1 menit sejak popup terakhir, dan tidak tepat setelah pemain mengisi email.'
        enabled={s.game_popup_enabled}
        onToggle={(v) => upd({ game_popup_enabled: v })}
        status={st.items[1]}
      >
        <ImageField label="Gambar popup" w={600} h={600} value={s.game_popup_image} onChange={(v) => upd({ game_popup_image: v })} />
        <div className="f-grid">
          <Field label="URL tujuan" wide error={s.game_popup_url && !isHttps(s.game_popup_url) ? 'Harus diawali https://' : undefined}>
            <input value={s.game_popup_url} placeholder="https://merek.com/promo?utm_source=gameriz" onChange={(e) => upd({ game_popup_url: e.target.value })} />
          </Field>
          <Field label="Nama merek" hint='Label "Iklan · Merek".'>
            <input value={s.game_popup_brand} onChange={(e) => upd({ game_popup_brand: e.target.value })} />
          </Field>
          <Field label="Teks alternatif (alt)">
            <input value={s.game_popup_alt} onChange={(e) => upd({ game_popup_alt: e.target.value })} />
          </Field>
          <Field label="Muncul tiap … game over" hint="1-20">
            <input type="number" min={1} max={20} value={s.game_popup_every} onChange={(e) => upd({ game_popup_every: Number(e.target.value) })} />
          </Field>
          <Field label="Bisa dilewati setelah (detik)" hint="3-15">
            <input type="number" min={3} max={15} value={s.game_popup_skip} onChange={(e) => upd({ game_popup_skip: Number(e.target.value) })} />
          </Field>
        </div>
      </PlacementCard>

      <PlacementCard
        title='Paket "Sponsor game"'
        desc='Logo merek di bawah judul satu game dan di layar mulai ("Dipersembahkan oleh"). Untuk eksklusivitas, isi sidebar dan popup dengan materi merek yang sama.'
        enabled={!!s.game_brand_slug}
        onToggle={(v) => upd({ game_brand_slug: v ? s.game_brand_slug || GAMES[0].slug : '' })}
        status={st.items[2]}
      >
        <div className="f-grid">
          <Field label="Game yang disponsori">
            <select value={s.game_brand_slug} onChange={(e) => upd({ game_brand_slug: e.target.value })}>
              {GAMES.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
            </select>
          </Field>
          <Field label="Nama merek">
            <input value={s.game_brand_name} onChange={(e) => upd({ game_brand_name: e.target.value })} />
          </Field>
          <Field label="URL merek" wide hint="Opsional." error={s.game_brand_url && !isHttps(s.game_brand_url) ? 'Harus diawali https://' : undefined}>
            <input value={s.game_brand_url} placeholder="https://merek.com" onChange={(e) => upd({ game_brand_url: e.target.value })} />
          </Field>
        </div>
        <ImageField label="Logo" w={200} h={64} value={s.game_brand_logo} hint="PNG/SVG transparan, tinggi minimal 64 px." onChange={(v) => upd({ game_brand_logo: v })} />
      </PlacementCard>

      <section className="box ad-section">
        <ToggleRow
          title='Tampilkan "Ruang iklan tersedia" saat sidebar kosong'
          desc="Menautkan ke /pasang-iklan (desktop), supaya calon pengiklan tahu slot ini bisa dibeli."
          checked={s.game_house_ad}
          onChange={(v) => upd({ game_house_ad: v })}
        />
      </section>
    </>
  );
}

/* ---------------------------------------------------------------- Halaman /pasang-iklan */

export function MediaKit({ s, upd, siteUrl }: { s: SponsorSettings; upd: Upd; siteUrl: string }) {
  const packages = s.rate_card.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p[0]);
  const wa = s.contact_whatsapp.trim();
  return (
    <>
      <div className="row spread">
        <p className="page-intro" style={{ margin: 0 }}>Isi halaman media kit untuk calon pengiklan: kontak, angka audiens, dan daftar harga.</p>
        <a className="btn" href={`${siteUrl}/pasang-iklan`} target="_blank" rel="noopener"><Icon name="external" size={16} /> Lihat halaman</a>
      </div>

      <section className="box ad-section">
        <h3>Kontak</h3>
        <div className="f-grid">
          <Field label="Email kontak iklan">
            <input type="email" value={s.contact_email} placeholder="iklan@gameriz.com" onChange={(e) => upd({ contact_email: e.target.value })} />
          </Field>
          <Field label="WhatsApp" hint="Format 628…, tanpa + atau spasi." error={wa && !/^628\d{7,12}$/.test(wa) ? 'Gunakan format 628xxxxxxxxxx.' : undefined}>
            <input value={s.contact_whatsapp} placeholder="6281234567890" inputMode="numeric" onChange={(e) => upd({ contact_whatsapp: e.target.value })} />
          </Field>
        </div>
      </section>

      <section className="box ad-section">
        <h3>Angka audiens</h3>
        <p className="muted small">Ambil dari Cloudflare Web Analytics atau Search Console, bulatkan ke bawah. Kosong = kartu tidak ditampilkan. Jangan melebih-lebihkan: pengiklan bisa membandingkan dengan hasil kampanyenya.</p>
        <div className="f-grid">
          <Field label="Tampilan halaman / bulan">
            <input value={s.audience_views} placeholder="mis. 1,2 juta" onChange={(e) => upd({ audience_views: e.target.value })} />
          </Field>
          <Field label="Pengunjung unik / bulan">
            <input value={s.audience_users} placeholder="mis. 450 ribu" onChange={(e) => upd({ audience_users: e.target.value })} />
          </Field>
          <Field label="Catatan audiens" wide hint="Opsional, satu kalimat.">
            <input value={s.audience_note} placeholder="mis. 70% pembaca dari HP, mayoritas usia 18-34" onChange={(e) => upd({ audience_note: e.target.value })} />
          </Field>
        </div>
      </section>

      <section className="box ad-section">
        <h3>Rate card</h3>
        <p className="muted small">Satu paket per baris: <code>Nama paket | Harga | Keterangan</code>. Kosong = halaman menulis "hubungi kami untuk rate card".</p>
        <div className="ratecard">
          <textarea
            rows={6}
            value={s.rate_card}
            placeholder={'Sidebar game 1 minggu | Rp1.500.000 | desktop + banner HP\nPopup antar-ronde 1 minggu | Rp2.000.000 | semua game'}
            onChange={(e) => upd({ rate_card: e.target.value })}
          />
          <div className="ratecard__preview">
            <span className="field-label">Pratinjau</span>
            {packages.length ? (
              packages.map((p, i) => (
                <div key={i} className="ratecard__item">
                  <strong>{p[0]}</strong>
                  <span>{p[1] || <em className="muted">harga kosong</em>}</span>
                  {p[2] && <small>{p[2]}</small>}
                </div>
              ))
            ) : (
              <p className="muted small">"Hubungi kami untuk rate card"</p>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

/* ---------------------------------------------------------------- Laporan */

export function AdReport({ stats, days, setDays, campaign }: { stats: AdStats | null | undefined; days: number; setDays: (d: number) => void; campaign: string }) {
  const views = stats?.totals.reduce((n, t) => n + t.views, 0) ?? 0;
  const clicks = stats?.totals.reduce((n, t) => n + t.clicks, 0) ?? 0;

  function exportCsv() {
    if (!stats) return;
    const rows = [['Kampanye', 'Slot', 'Tayang terlihat', 'Klik', 'CTR', 'Dari', 'Sampai'].map(cell).join(',')];
    for (const t of stats.totals) rows.push([t.campaign || '(tanpa nama)', SPONSOR_SLOT_LABELS[t.slot] ?? t.slot, t.views, t.clicks, ctr(t.views, t.clicks), t.first_day, t.last_day].map(cell).join(','));
    rows.push('');
    rows.push(['Tanggal', 'Tayang terlihat', 'Klik'].map(cell).join(','));
    for (const r of stats.daily) rows.push([r.day, r.views, r.clicks].map(cell).join(','));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `laporan-iklan-${campaign || 'semua'}-${days}hari.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <div className="toolbar-row">
        <Seg label="Periode" value={days} onChange={setDays} options={[{ v: 7, label: '7 hari' }, { v: 30, label: '30 hari' }, { v: 90, label: '90 hari' }]} />
        <span className="spacer" />
        <button type="button" className="btn" onClick={exportCsv} disabled={!stats?.totals.length}><Icon name="save" size={16} /> Unduh CSV</button>
      </div>

      {stats === undefined ? (
        <div className="sk sk--block" />
      ) : stats === null ? (
        <div className="empty-state"><Icon name="alert" size={28} /><h2>Laporan belum tersedia</h2><p>Migrasi 0012_ad_events mungkin belum dijalankan.</p></div>
      ) : (
        <>
          <div className="ad-cards ad-cards--3">
            <div className="ad-card"><span className="ad-card__head">Tayang terlihat</span><strong>{num(views)}</strong></div>
            <div className="ad-card"><span className="ad-card__head">Klik</span><strong>{num(clicks)}</strong></div>
            <div className="ad-card"><span className="ad-card__head">CTR</span><strong>{ctr(views, clicks)}</strong></div>
          </div>
          {stats.totals.length === 0 ? (
            <div className="empty-state"><Icon name="chart" size={28} /><h2>Belum ada tayang</h2><p>Belum ada iklan langsung yang tayang dalam {days} hari terakhir.</p></div>
          ) : (
            <>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Kampanye</th><th>Slot</th><th className="num">Tayang</th><th className="num">Klik</th><th className="num">CTR</th><th>Periode</th></tr></thead>
                  <tbody>
                    {stats.totals.map((t) => (
                      <tr key={t.campaign + t.slot}>
                        <td><strong>{t.campaign || <span className="muted">(tanpa nama)</span>}</strong></td>
                        <td className="muted small">{SPONSOR_SLOT_LABELS[t.slot] ?? t.slot}</td>
                        <td className="num">{num(t.views)}</td>
                        <td className="num">{num(t.clicks)}</td>
                        <td className="num">{ctr(t.views, t.clicks)}</td>
                        <td className="muted small">{t.first_day} – {t.last_day}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <details className="box">
                <summary>Rincian per hari</summary>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Tanggal</th><th className="num">Tayang</th><th className="num">Klik</th><th className="num">CTR</th></tr></thead>
                    <tbody>{stats.daily.map((r) => <tr key={r.day}><td>{r.day}</td><td className="num">{num(r.views)}</td><td className="num">{num(r.clicks)}</td><td className="num">{ctr(r.views, r.clicks)}</td></tr>)}</tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </>
      )}

      <Help title="Cara angka ini dihitung">
        <p>Tayang = minimal separuh iklan terlihat selama 1 detik (sekali per muat halaman). Popup dihitung saat muncul. Mencakup iklan game dan iklan langsung di slot situs. Angka ini estimasi untuk laporan ke klien, bukan dasar tagihan per impresi.</p>
      </Help>
    </>
  );
}
