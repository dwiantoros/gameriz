import { useEffect, useState } from 'react';
import {
  AD_KIND_LABELS, AD_POSITION_LABELS, AD_POSITION_VALUE, DIRECT_SIZES, EMPTY_CREATIVE, directLive, todayWib,
  type AdKind, type AdPage, type AdPosition, type AdSlot, type AdsenseSettings, type AllSettings, type DirectCreative, type SponsorSettings,
} from '@gameriz/shared';
import { api } from '../lib/api';
import { navigate, useRoute } from '../lib/router';
import { useToast } from '../components/Toast';
import { Icon, type IconName } from '../components/Icon';
import { Field, Help, ImageField, Pill, SaveBar, Seg, Switch, ToggleRow, isHttps, type Tone } from '../components/AdKit';
import { AdReport, GameAds, MediaKit, gameStatus, type AdStats } from './SponsorAds';

// ADS-1..ADS-9: AdSense configuration and manual slots (AdSense or direct-sold creatives) without touching code,
// plus direct-sold ads on /game-online, the /pasang-iklan media kit and the view/click report (SponsorAds.tsx).
// Split into tabs (#/ads/<tab>) so each task has one screen instead of one very long page.

type Tab = 'ringkasan' | 'slot' | 'game' | 'pasang-iklan' | 'laporan';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'ringkasan', label: 'Ringkasan', icon: 'home' },
  { id: 'slot', label: 'Slot di situs', icon: 'ad' },
  { id: 'game', label: 'Iklan game', icon: 'gamepad' },
  { id: 'pasang-iklan', label: 'Halaman /pasang-iklan', icon: 'page' },
  { id: 'laporan', label: 'Laporan', icon: 'chart' },
];

const PAGES: { v: AdPage; label: string }[] = [
  { v: 'home', label: 'Beranda' },
  { v: 'article', label: 'Artikel' },
  { v: 'category', label: 'Kategori/tag/penulis' },
];
const POS_SHORT: Record<AdPosition, string> = {
  header: 'Bawah header',
  in_article: 'Dalam artikel',
  article_end: 'Akhir artikel',
  after_related: 'Setelah "Baca juga"',
  sidebar: 'Sidebar sticky',
  list: 'Daftar artikel',
};
const DEVICE_LABEL = { all: 'Semua perangkat', mobile: 'HP saja', desktop: 'Desktop saja' } as const;
const VALUE_ORDER: Record<string, number> = { tinggi: 0, sedang: 1, rendah: 2 };
const VALUE_TONE: Record<string, Tone> = { tinggi: 'ok', sedang: 'warn', rendah: 'off' };

const NEW_ADSENSE: AdSlot = {
  id: 0, name: 'Slot AdSense baru', source: 'adsense', direct: EMPTY_CREATIVE, position: 'in_article', kind: 'in-article', ad_slot: '', layout_key: '',
  min_height: 280, paragraph: 2, repeat_every: 5, max_count: 3, pages: ['article'], devices: 'all', min_words: 300, enabled: false,
};
const NEW_DIRECT: AdSlot = {
  ...NEW_ADSENSE, name: 'Iklan langsung baru', source: 'direct', position: 'sidebar', kind: 'half-page', min_height: 0, repeat_every: 0, max_count: 1,
  pages: ['home', 'article', 'category'], devices: 'all', min_words: 0,
};

const daysUntil = (date: string, today: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);

/** What a slot is doing right now, for the list and the overview. */
function slotStatus(s: AdSlot, adsense: AdsenseSettings, directPositions: Set<AdPosition>): { label: string; tone: Tone } {
  const today = todayWib();
  if (!s.enabled) return { label: 'Nonaktif', tone: 'off' };
  if (s.source === 'direct') {
    const c = s.direct;
    if (c.ends_at && today > c.ends_at) return { label: `Selesai ${c.ends_at}`, tone: 'off' };
    if (c.starts_at && today < c.starts_at) return { label: `Mulai ${c.starts_at}`, tone: 'info' };
    if (!directLive(s, today)) return { label: 'Materi belum lengkap', tone: 'warn' };
    if (c.ends_at && daysUntil(c.ends_at, today) <= 3) return { label: `Berakhir ${c.ends_at}`, tone: 'warn' };
    return { label: c.ends_at ? `Tayang s.d. ${c.ends_at}` : 'Tayang', tone: 'ok' };
  }
  if (adsense.kill_switch) return { label: 'AdSense dimatikan', tone: 'off' };
  if (!adsense.publisher_id) return { label: 'Publisher ID kosong', tone: 'warn' };
  if (!s.ad_slot) return { label: 'Kode unit kosong', tone: 'warn' };
  if (directPositions.has(s.position)) return { label: 'Digantikan iklan langsung', tone: 'info' };
  return { label: 'Tayang', tone: 'ok' };
}

function placementSummary(s: AdSlot): string {
  const parts: string[] = [];
  if (s.position === 'in_article') parts.push(`setelah paragraf ${s.paragraph}`);
  if ((s.position === 'in_article' || s.position === 'list') && s.repeat_every) parts.push(`ulang tiap ${s.repeat_every}, maks ${s.max_count}`);
  parts.push(s.pages.length ? PAGES.filter((p) => s.pages.includes(p.v)).map((p) => p.label).join(', ') : 'tidak di halaman mana pun');
  parts.push(DEVICE_LABEL[s.devices]);
  return `${POS_SHORT[s.position]} · ${parts.join(' · ')}`;
}

export function Ads() {
  const toast = useToast();
  const route = useRoute();
  const tab: Tab = TABS.some((t) => t.id === route[1]) ? (route[1] as Tab) : 'ringkasan';

  const [adsense, setAdsense] = useState<AdsenseSettings | null>(null);
  const [savedAdsense, setSavedAdsense] = useState('');
  const [sponsor, setSponsor] = useState<SponsorSettings | null>(null);
  const [savedSponsor, setSavedSponsor] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [slots, setSlots] = useState<AdSlot[]>([]);
  const [stats, setStats] = useState<AdStats | null | undefined>(undefined);
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);

  const loadSlots = () =>
    api.get<AdSlot[]>('/settings/ad-slots').then((list) =>
      setSlots([...list].sort((a, b) =>
        VALUE_ORDER[AD_POSITION_VALUE[a.position].value] - VALUE_ORDER[AD_POSITION_VALUE[b.position].value] || a.source.localeCompare(b.source) || a.id - b.id)),
    );
  useEffect(() => {
    api.get<AllSettings>('/settings').then((s) => {
      setAdsense(s.adsense);
      setSavedAdsense(JSON.stringify(s.adsense));
      setSponsor(s.sponsor);
      setSavedSponsor(JSON.stringify(s.sponsor));
      setSiteUrl(s.site.url.replace(/\/$/, ''));
    }).catch((e) => toast('error', (e as Error).message));
    loadSlots().catch((e) => toast('error', (e as Error).message));
  }, []);
  useEffect(() => {
    api.get<AdStats>(`/ad-stats?days=${days}`).then(setStats).catch(() => setStats(null));
  }, [days]);

  const adsenseDirty = !!adsense && JSON.stringify(adsense) !== savedAdsense;
  const sponsorDirty = !!sponsor && JSON.stringify(sponsor) !== savedSponsor;
  useEffect(() => {
    if (!adsenseDirty && !sponsorDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [adsenseDirty, sponsorDirty]);

  if (!adsense || !sponsor) {
    return (
      <div className="skeleton-page" aria-busy="true">
        <div className="sk sk--title" />
        <div className="sk sk--block" />
      </div>
    );
  }

  async function saveAdsense() {
    setBusy(true);
    try {
      await api.put('/settings/adsense', adsense);
      setSavedAdsense(JSON.stringify(adsense));
      toast('ok', 'Pengaturan AdSense tersimpan. Situs diperbarui pada build berikutnya.');
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function saveSponsor() {
    setBusy(true);
    try {
      await api.put('/settings/sponsor', sponsor);
      setSavedSponsor(JSON.stringify(sponsor));
      toast('ok', 'Iklan game & /pasang-iklan tersimpan. Situs diperbarui dalam beberapa menit.');
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const today = todayWib();
  const directPositions = new Set(slots.filter((s) => s.source === 'direct' && s.id && s.enabled && directLive(s, today)).map((s) => s.position));

  return (
    <div className="ads-page">
      <nav className="tabs" aria-label="Bagian iklan">
        {TABS.map((t) => {
          const dirty = (t.id === 'ringkasan' && adsenseDirty) || ((t.id === 'game' || t.id === 'pasang-iklan') && sponsorDirty);
          return (
            <button key={t.id} type="button" className={`tab${tab === t.id ? ' active' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => navigate(`/ads/${t.id}`)}>
              <Icon name={t.icon} size={16} /> {t.label}
              {dirty && <span className="tab-dot" title="Belum disimpan" />}
            </button>
          );
        })}
      </nav>

      {tab === 'ringkasan' && (
        <Overview adsense={adsense} setAdsense={setAdsense} sponsor={sponsor} slots={slots} stats={stats} days={days} directPositions={directPositions} />
      )}
      {tab === 'slot' && <Slots slots={slots} adsense={adsense} directPositions={directPositions} reload={loadSlots} setSlots={setSlots} />}
      {tab === 'game' && <GameAds s={sponsor} upd={(p) => setSponsor({ ...sponsor, ...p })} siteUrl={siteUrl} />}
      {tab === 'pasang-iklan' && <MediaKit s={sponsor} upd={(p) => setSponsor({ ...sponsor, ...p })} siteUrl={siteUrl} />}
      {tab === 'laporan' && <AdReport stats={stats} days={days} setDays={setDays} campaign={sponsor.campaign} />}

      <SaveBar
        show={tab === 'ringkasan' && adsenseDirty}
        busy={busy}
        text="Pengaturan AdSense belum disimpan."
        onSave={saveAdsense}
        onReset={() => setAdsense(JSON.parse(savedAdsense))}
      />
      <SaveBar
        show={(tab === 'game' || tab === 'pasang-iklan') && sponsorDirty}
        busy={busy}
        text="Perubahan iklan game / halaman /pasang-iklan belum disimpan."
        onSave={saveSponsor}
        onReset={() => setSponsor(JSON.parse(savedSponsor))}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- Ringkasan */

function Overview({ adsense, setAdsense, sponsor, slots, stats, days, directPositions }: {
  adsense: AdsenseSettings; setAdsense: (a: AdsenseSettings) => void; sponsor: SponsorSettings; slots: AdSlot[];
  stats: AdStats | null | undefined; days: number; directPositions: Set<AdPosition>;
}) {
  const today = todayWib();
  const adsenseSlots = slots.filter((s) => s.source === 'adsense');
  const adsenseLive = adsenseSlots.filter((s) => slotStatus(s, adsense, directPositions).tone === 'ok').length;
  const direct = slots.filter((s) => s.source === 'direct');
  const directLiveCount = direct.filter((s) => s.enabled && directLive(s, today)).length;
  const directScheduled = direct.filter((s) => s.enabled && s.direct.starts_at && today < s.direct.starts_at).length;
  const game = gameStatus(sponsor, today);
  const views = stats?.totals.reduce((n, t) => n + t.views, 0) ?? 0;
  const clicks = stats?.totals.reduce((n, t) => n + t.clicks, 0) ?? 0;
  const pubOk = /^ca-pub-\d{10,20}$/.test(adsense.publisher_id.trim());

  const adsenseCard: { label: string; tone: Tone } = adsense.kill_switch
    ? { label: 'Dimatikan', tone: 'off' }
    : !adsense.publisher_id ? { label: 'Belum diatur', tone: 'warn' } : { label: 'Aktif', tone: 'ok' };

  // Things that need a human, each linking to the tab where it gets fixed.
  const todo: { text: string; tab: Tab }[] = [];
  if (!adsense.publisher_id && !adsense.kill_switch) todo.push({ text: 'Isi Publisher ID AdSense agar skrip dan /ads.txt dibuat.', tab: 'ringkasan' });
  for (const s of adsenseSlots) if (s.enabled && !s.ad_slot && !adsense.kill_switch) todo.push({ text: `Slot "${s.name}" aktif tapi belum punya kode ad unit.`, tab: 'slot' });
  for (const s of direct) {
    const st = slotStatus(s, adsense, directPositions);
    if (s.enabled && st.label === 'Materi belum lengkap') todo.push({ text: `Iklan langsung "${s.name}" aktif tapi materinya belum lengkap.`, tab: 'slot' });
    if (s.enabled && s.direct.ends_at && today > s.direct.ends_at) todo.push({ text: `Iklan langsung "${s.name}" sudah selesai ${s.direct.ends_at}: nonaktifkan atau perpanjang.`, tab: 'slot' });
    else if (s.enabled && s.direct.ends_at && daysUntil(s.direct.ends_at, today) <= 3 && directLive(s, today)) todo.push({ text: `Iklan langsung "${s.name}" berakhir ${s.direct.ends_at}.`, tab: 'slot' });
  }
  for (const g of game.items) if (g.tone === 'warn') todo.push({ text: `Iklan game: ${g.name.toLowerCase()} ${g.label.toLowerCase()}.`, tab: 'game' });
  if (!sponsor.contact_email && !sponsor.contact_whatsapp) todo.push({ text: 'Halaman /pasang-iklan belum punya kontak (email atau WhatsApp).', tab: 'pasang-iklan' });

  return (
    <>
      <div className="ad-cards">
        <button type="button" className="ad-card" onClick={() => document.getElementById('adsense-settings')?.scrollIntoView({ behavior: 'smooth' })}>
          <span className="ad-card__head">Google AdSense <Pill tone={adsenseCard.tone}>{adsenseCard.label}</Pill></span>
          <strong>{adsenseLive}<small> / {adsenseSlots.length} slot tayang</small></strong>
          <span className="muted small">Auto Ads {adsense.auto_ads ? 'aktif' : 'mati'}</span>
        </button>
        <button type="button" className="ad-card" onClick={() => navigate('/ads/slot')}>
          <span className="ad-card__head">Iklan langsung di situs</span>
          <strong>{directLiveCount}<small> tayang</small></strong>
          <span className="muted small">{directScheduled ? `${directScheduled} terjadwal · ` : ''}{direct.length} slot total</span>
        </button>
        <button type="button" className="ad-card" onClick={() => navigate('/ads/game')}>
          <span className="ad-card__head">Iklan game</span>
          <strong>{game.live}<small> / 3 tayang</small></strong>
          <span className="muted small">{sponsor.campaign ? `Kampanye: ${sponsor.campaign}` : 'Belum ada nama kampanye'}</span>
        </button>
        <button type="button" className="ad-card" onClick={() => navigate('/ads/laporan')}>
          <span className="ad-card__head">Iklan langsung, {days} hari</span>
          <strong>{stats ? views.toLocaleString('id-ID') : '–'}<small> tayang</small></strong>
          <span className="muted small">{stats ? `${clicks.toLocaleString('id-ID')} klik · CTR ${views ? ((clicks / views) * 100).toFixed(2) : '0'}%` : 'Laporan belum tersedia'}</span>
        </button>
      </div>

      <section className="box ad-todo">
        <h3>{todo.length ? `Perlu perhatian (${todo.length})` : 'Semua beres'}</h3>
        {todo.length ? (
          <ul>
            {todo.map((t, i) => (
              <li key={i}>
                <Icon name="alert" size={15} />
                <span>{t.text}</span>
                {t.tab !== 'ringkasan' && <button type="button" className="btn small" onClick={() => navigate(`/ads/${t.tab}`)}>Buka</button>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small"><Icon name="check" size={15} /> Tidak ada slot aktif yang kurang kode atau materi, dan tidak ada kampanye yang hampir berakhir.</p>
        )}
      </section>

      <section className="box ad-section" id="adsense-settings">
        <div className="ad-section__head">
          <div>
            <h3>Pengaturan AdSense</h3>
            <p className="muted small">Skrip AdSense dan <code>/ads.txt</code> dibuat otomatis dari Publisher ID.</p>
          </div>
        </div>
        <div className="f-grid">
          <Field
            label="Publisher ID"
            error={adsense.publisher_id && !pubOk ? 'Format: ca-pub- diikuti angka, mis. ca-pub-1234567890123456.' : undefined}
            hint="Ada di AdSense → Akun → Informasi akun."
          >
            <input placeholder="ca-pub-0000000000000000" value={adsense.publisher_id} onChange={(e) => setAdsense({ ...adsense, publisher_id: e.target.value })} />
          </Field>
        </div>
        <ToggleRow
          title="Auto Ads"
          desc="Muat skrip AdSense di semua halaman. Format otomatisnya diatur di dasbor AdSense (lihat rekomendasi di bawah)."
          checked={adsense.auto_ads}
          onChange={(v) => setAdsense({ ...adsense, auto_ads: v })}
        />
        <ToggleRow
          danger
          title="Matikan semua AdSense"
          desc="Tidak ada skrip dan unit AdSense sama sekali: untuk masa pengajuan atau darurat. Iklan langsung tetap tayang."
          checked={adsense.kill_switch}
          onChange={(v) => setAdsense({ ...adsense, kill_switch: v })}
        />
      </section>

      <Help title="Rekomendasi di dasbor AdSense (tidak bisa diatur dari CMS)">
        <ul>
          <li><strong>Auto ads:</strong> aktifkan hanya format <em>Anchor</em> (iklan tempel di bawah layar HP) dan <em>Vignette</em> (layar penuh saat pindah halaman). Keduanya bernilai tinggi di HP dan tidak bentrok dengan slot manual. Matikan iklan in-page otomatis agar penempatan tetap diatur dari sini.</li>
          <li><strong>Pengaturan blokir:</strong> izinkan semua kategori umum dan semua jaringan iklan (lebih banyak pengiklan yang bersaing = harga lebih tinggi).</li>
          <li><strong>Saldo iklan (Ad balance):</strong> setelah 1-2 bulan, uji turunkan ke 80-90%. Sering kali pendapatan hampir sama tapi halaman lebih cepat.</li>
          <li><strong>Optimasi:</strong> pantau laporan "Unit iklan" mingguan: unit dengan RPM paling rendah bisa dinonaktifkan atau dipindah.</li>
        </ul>
      </Help>
    </>
  );
}

/* ---------------------------------------------------------------- Slot di situs */

function Slots({ slots, adsense, directPositions, reload, setSlots }: {
  slots: AdSlot[]; adsense: AdsenseSettings; directPositions: Set<AdPosition>; reload: () => Promise<void>; setSlots: (s: AdSlot[]) => void;
}) {
  const toast = useToast();
  const [filter, setFilter] = useState<'all' | 'adsense' | 'direct'>('all');
  const [editing, setEditing] = useState<AdSlot | null>(null);
  const shown = slots.filter((s) => filter === 'all' || s.source === filter);

  async function toggle(s: AdSlot, enabled: boolean) {
    setSlots(slots.map((x) => (x.id === s.id ? { ...x, enabled } : x)));
    try {
      await api.put(`/settings/ad-slots/${s.id}`, { ...s, enabled });
      toast('ok', `"${s.name}" ${enabled ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (e) {
      setSlots(slots);
      toast('error', (e as Error).message);
    }
  }

  async function applyPreset() {
    if (!window.confirm('Terapkan penempatan rekomendasi untuk slot AdSense? Kode ad unit dan status aktif yang sudah diisi tetap dipertahankan; iklan langsung tidak disentuh.')) return;
    try {
      await api.post('/settings/ad-slots/preset');
      toast('ok', 'Preset diterapkan. Isi kode ad unit tiap slot lalu aktifkan.');
      reload();
    } catch (e) {
      toast('error', (e as Error).message);
    }
  }

  const count = (src: 'adsense' | 'direct') => slots.filter((s) => s.source === src).length;

  return (
    <>
      <div className="toolbar-row">
        <Seg
          label="Saring slot"
          value={filter}
          onChange={setFilter}
          options={[
            { v: 'all', label: `Semua (${slots.length})` },
            { v: 'adsense', label: `AdSense (${count('adsense')})` },
            { v: 'direct', label: `Iklan langsung (${count('direct')})` },
          ]}
        />
        <span className="spacer" />
        <button type="button" className="btn" onClick={() => setEditing({ ...NEW_ADSENSE, direct: { ...EMPTY_CREATIVE } })}><Icon name="plus" size={16} /> Slot AdSense</button>
        <button type="button" className="btn primary" onClick={() => setEditing({ ...NEW_DIRECT, direct: { ...EMPTY_CREATIVE } })}><Icon name="plus" size={16} /> Iklan langsung</button>
      </div>

      {shown.length === 0 ? (
        <div className="empty-state">
          <Icon name="ad" size={28} />
          <h2>Belum ada slot</h2>
          <p>Mulai dari penempatan rekomendasi, lalu isi kode ad unit tiap slot.</p>
          <button type="button" className="btn primary" onClick={applyPreset}><Icon name="sparkles" size={16} /> Pakai penempatan rekomendasi</button>
        </div>
      ) : (
        <div className="slot-list">
          {shown.map((s) => {
            const st = slotStatus(s, adsense, directPositions);
            const value = AD_POSITION_VALUE[s.position].value;
            const thumb = s.source === 'direct' && isHttps(s.direct.image || s.direct.image_mobile) ? s.direct.image || s.direct.image_mobile : '';
            return (
              <div key={s.id} className={`slot-row${s.enabled ? '' : ' is-off'}`} role="button" tabIndex={0} onClick={() => setEditing(s)} onKeyDown={(e) => e.key === 'Enter' && setEditing(s)}>
                <span className={`slot-row__icon slot-row__icon--${s.source}`}>
                  {thumb ? <img src={thumb} alt="" /> : s.source === 'direct' ? <Icon name="image" /> : <span>G</span>}
                </span>
                <span className="slot-row__main">
                  <strong>{s.name}</strong>
                  <small>{placementSummary(s)}</small>
                </span>
                <span className="slot-row__meta">
                  <Pill tone={s.source === 'direct' ? 'info' : 'off'}>{s.source === 'direct' ? (s.direct.brand || 'Iklan langsung') : 'AdSense'}</Pill>
                  {s.source === 'adsense' && <Pill tone={VALUE_TONE[value]}>Nilai {value}</Pill>}
                  <Pill tone={st.tone}>{st.label}</Pill>
                </span>
                <Switch checked={s.enabled} onChange={(v) => toggle(s, v)} label={`Aktifkan ${s.name}`} />
                <Icon name="edit" size={16} className="slot-row__edit" />
              </div>
            );
          })}
        </div>
      )}

      <div className="row">
        <button type="button" className="btn ghost small" onClick={applyPreset}><Icon name="sparkles" size={15} /> Terapkan penempatan rekomendasi AdSense</button>
      </div>

      <Help title="Cara kerja penempatan otomatis">
        <ul>
          <li>Iklan dalam artikel hanya disisipkan di antara paragraf utama, tidak pernah di dalam kutipan, tabel, atau daftar.</li>
          <li>Jarak minimal 3 paragraf antar-iklan, tidak di 2 paragraf terakhir (sudah ada iklan akhir artikel), dan maksimal 1 iklan per ±250 kata (maks 5), agar konten selalu lebih banyak dari iklan sesuai kebijakan AdSense.</li>
          <li>Slot dimuat sekitar satu layar sebelum terlihat (lazy-load) dan ruangnya dicadangkan agar halaman tidak bergeser (CLS).</li>
          <li><strong>Iklan langsung</strong> (materi dari klien: gambar + URL) yang aktif dan dalam jadwal <em>menggantikan</em> AdSense di posisi yang sama. Setelah tanggal selesai, posisi itu kembali ke AdSense otomatis (situs dibangun ulang tengah malam WIB).</li>
          <li>Tayang terlihat dan klik iklan langsung masuk ke tab Laporan.</li>
        </ul>
      </Help>

      {editing && (
        <SlotEditor
          key={editing.id || 'new'}
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}

/* ---------------------------------------------------------------- Slot editor (drawer) */

function SlotEditor({ initial, onClose, onSaved }: { initial: AdSlot; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [s, setS] = useState<AdSlot>(initial);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(s) !== JSON.stringify(initial);
  const upd = (p: Partial<AdSlot>) => setS({ ...s, ...p });
  const updDirect = (p: Partial<DirectCreative>) => setS({ ...s, direct: { ...s.direct, ...p } });
  const direct = s.source === 'direct';
  const size = DIRECT_SIZES[s.position];
  const value = AD_POSITION_VALUE[s.position];
  const repeats = s.position === 'in_article' || s.position === 'list';

  const close = () => {
    if (dirty && !window.confirm('Tutup tanpa menyimpan perubahan?')) return;
    onClose();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // What is still missing before a direct ad can run (mirrors directLive in @gameriz/shared).
  const missing: string[] = [];
  if (direct) {
    if (s.position === 'list') {
      if (!isHttps(s.direct.image)) missing.push('gambar kartu');
      if (!s.direct.title.trim()) missing.push('judul kartu');
    } else if (!isHttps(s.direct.image) && !isHttps(s.direct.image_mobile)) missing.push('gambar');
    if (!isHttps(s.direct.url)) missing.push('URL tujuan (https://)');
  }
  const datesBad = !!(s.direct.starts_at && s.direct.ends_at && s.direct.starts_at > s.direct.ends_at);

  async function save() {
    if (datesBad) return toast('error', 'Tanggal selesai harus setelah tanggal mulai.');
    setBusy(true);
    try {
      if (s.id) await api.put(`/settings/ad-slots/${s.id}`, s);
      else await api.post('/settings/ad-slots', s);
      toast('ok', `Slot "${s.name}" tersimpan.`);
      onSaved();
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!window.confirm(`Hapus slot "${s.name}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    try {
      await api.del(`/settings/ad-slots/${s.id}`);
      toast('ok', `Slot "${s.name}" dihapus.`);
      onSaved();
    } catch (e) {
      toast('error', (e as Error).message);
    }
  }

  return (
    <div className="drawer-backdrop" onClick={close}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Edit slot iklan" onClick={(e) => e.stopPropagation()}>
        <header className="drawer__head">
          <div>
            <small className="muted">{s.id ? 'Edit slot' : 'Slot baru'}</small>
            <input className="drawer__title" value={s.name} onChange={(e) => upd({ name: e.target.value })} aria-label="Nama slot" />
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label="Tutup"><Icon name="close" /></button>
        </header>

        <div className="drawer__body">
          <ToggleRow
            title={s.enabled ? 'Slot aktif' : 'Slot nonaktif'}
            desc={direct ? 'Iklan tayang hanya bila materi lengkap dan tanggal hari ini masuk jadwal.' : 'Unit tayang bila kode ad unit terisi dan AdSense tidak dimatikan.'}
            checked={s.enabled}
            onChange={(v) => upd({ enabled: v })}
          />

          <h4 className="drawer__sec">Sumber iklan</h4>
          <div className="source-pick">
            {([
              { v: 'adsense', title: 'Google AdSense', desc: 'Unit dari akun AdSense. Bayaran per tayang/klik dari Google.' },
              { v: 'direct', title: 'Iklan langsung', desc: 'Gambar + URL dari klien yang Anda jual sendiri. Menggantikan AdSense di posisi yang sama.' },
            ] as const).map((o) => (
              <button key={o.v} type="button" className={s.source === o.v ? 'active' : ''} aria-pressed={s.source === o.v} onClick={() => upd({ source: o.v })}>
                <strong>{o.title}</strong>
                <small>{o.desc}</small>
              </button>
            ))}
          </div>

          <h4 className="drawer__sec">Posisi</h4>
          <div className="f-grid">
            <Field label="Di mana iklan tampil" wide>
              <select value={s.position} onChange={(e) => upd({ position: e.target.value as AdPosition })}>
                {(Object.keys(AD_POSITION_LABELS) as AdPosition[]).map((p) => <option key={p} value={p}>{AD_POSITION_LABELS[p]}</option>)}
              </select>
            </Field>
          </div>
          {direct ? (
            <p className="drawer__note"><Icon name="image" size={15} /> Ukuran materi: {size.note} Kirim gambar 2× untuk layar tajam, maks. 150 KB.</p>
          ) : (
            <p className={`drawer__note drawer__note--${VALUE_TONE[value.value]}`}>
              <strong>Nilai pendapatan {value.value}.</strong> {value.tip}
              {s.kind !== value.kind && <> Format yang disarankan: <button type="button" className="link" onClick={() => upd({ kind: value.kind })}>{AD_KIND_LABELS[value.kind]}</button>.</>}
            </p>
          )}
          <div className="f-grid">
            {s.position === 'in_article' && (
              <Field label={direct ? 'Setelah paragraf' : 'Mulai setelah paragraf'}>
                <input type="number" min={1} value={s.paragraph} onChange={(e) => upd({ paragraph: Number(e.target.value) })} />
              </Field>
            )}
            {repeats && (
              <>
                <Field label={`Ulang tiap … ${s.position === 'list' ? 'item' : 'paragraf'}`} hint="0 = hanya sekali">
                  <input type="number" min={0} value={s.repeat_every} onChange={(e) => upd({ repeat_every: Number(e.target.value) })} />
                </Field>
                <Field label="Maks per halaman">
                  <input type="number" min={1} max={6} value={s.max_count} onChange={(e) => upd({ max_count: Number(e.target.value) })} />
                </Field>
              </>
            )}
            {!direct && (
              <Field label="Min. kata artikel" hint="Artikel lebih pendek tidak diberi iklan ini.">
                <input type="number" min={0} value={s.min_words} onChange={(e) => upd({ min_words: Number(e.target.value) })} />
              </Field>
            )}
          </div>
          <div className="f-stack">
            <span className="field-label">Tampil di halaman</span>
            <div className="chips">
              {PAGES.map((p) => {
                const on = s.pages.includes(p.v);
                return (
                  <button key={p.v} type="button" className={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => upd({ pages: on ? s.pages.filter((x) => x !== p.v) : [...s.pages, p.v] })}>
                    {on && <Icon name="check" size={14} />} {p.label}
                  </button>
                );
              })}
            </div>
            {!s.pages.length && <small className="field-error">Pilih minimal satu jenis halaman.</small>}
          </div>
          <div className="f-stack">
            <span className="field-label">Perangkat</span>
            <Seg label="Perangkat" value={s.devices} onChange={(v) => upd({ devices: v })} options={[{ v: 'all', label: 'Semua' }, { v: 'mobile', label: 'HP saja' }, { v: 'desktop', label: 'Desktop saja' }]} />
          </div>

          {direct ? (
            <>
              <h4 className="drawer__sec">Materi iklan</h4>
              <ImageField
                label={s.position === 'list' ? 'Gambar kartu 16:9' : 'Gambar desktop'}
                w={size.desktop[0]}
                h={size.desktop[1]}
                value={s.direct.image}
                onChange={(v) => updDirect({ image: v })}
              />
              {size.mobile && (
                <ImageField
                  optional
                  label="Gambar HP"
                  w={size.mobile[0]}
                  h={size.mobile[1]}
                  value={s.direct.image_mobile}
                  hint="Kosong = gambar desktop dipakai juga di HP."
                  onChange={(v) => updDirect({ image_mobile: v })}
                />
              )}
              <div className="f-grid">
                {s.position === 'list' && (
                  <Field label="Judul kartu" wide hint={`${s.direct.title.length}/70 karakter`} error={s.direct.title.length > 70 ? `${s.direct.title.length}/70: terlalu panjang, akan terpotong.` : undefined}>
                    <input value={s.direct.title} maxLength={90} onChange={(e) => updDirect({ title: e.target.value })} />
                  </Field>
                )}
                <Field label="URL tujuan" wide error={s.direct.url && !isHttps(s.direct.url) ? 'Harus diawali https://' : undefined} hint="Tambahkan UTM agar klien bisa melacak hasilnya.">
                  <input value={s.direct.url} placeholder="https://merek.com/promo?utm_source=gameriz" onChange={(e) => updDirect({ url: e.target.value })} />
                </Field>
                <Field label="Nama merek" hint='Tampil sebagai label "Iklan · Merek".'>
                  <input value={s.direct.brand} onChange={(e) => updDirect({ brand: e.target.value })} />
                </Field>
                <Field label="Teks alternatif (alt)" hint="Untuk pembaca layar, mis. isi promo.">
                  <input value={s.direct.alt} onChange={(e) => updDirect({ alt: e.target.value })} />
                </Field>
              </div>

              <h4 className="drawer__sec">Jadwal &amp; laporan</h4>
              <div className="f-grid">
                <Field label="Mulai tayang (WIB)" hint="Kosong = langsung">
                  <input type="date" value={s.direct.starts_at} onChange={(e) => updDirect({ starts_at: e.target.value })} />
                </Field>
                <Field label="Selesai tayang (WIB)" hint="Kosong = tanpa batas" error={datesBad ? 'Harus setelah tanggal mulai.' : undefined}>
                  <input type="date" value={s.direct.ends_at} onChange={(e) => updDirect({ ends_at: e.target.value })} />
                </Field>
                <Field label="Nama kampanye" wide hint="Label di tab Laporan. Ganti untuk setiap klien baru.">
                  <input value={s.direct.campaign} placeholder="mis. brandx-desember" onChange={(e) => updDirect({ campaign: e.target.value })} />
                </Field>
              </div>
              {missing.length > 0 && (
                <p className="drawer__note drawer__note--warn"><Icon name="alert" size={15} /> Belum bisa tayang, masih kurang: {missing.join(', ')}.</p>
              )}
            </>
          ) : (
            <>
              <h4 className="drawer__sec">Unit AdSense</h4>
              <div className="f-grid">
                <Field label="Jenis unit">
                  <select value={s.kind} onChange={(e) => upd({ kind: e.target.value as AdKind })}>
                    {(Object.keys(AD_KIND_LABELS) as AdKind[]).map((k) => <option key={k} value={k}>{AD_KIND_LABELS[k]}</option>)}
                  </select>
                </Field>
                <Field
                  label="Kode ad unit (data-ad-slot)"
                  error={s.ad_slot && !/^\d{6,20}$/.test(s.ad_slot.trim()) ? 'Hanya angka, 6-20 digit.' : undefined}
                  hint={!s.ad_slot ? `Buat unit "${AD_KIND_LABELS[s.kind]}" di AdSense → Iklan → Menurut unit iklan, lalu salin angka data-ad-slot.` : undefined}
                >
                  <input value={s.ad_slot} placeholder="1234567890" inputMode="numeric" onChange={(e) => upd({ ad_slot: e.target.value })} />
                </Field>
                {s.kind === 'in-feed' && (
                  <Field label="Layout key (data-ad-layout-key)" wide>
                    <input value={s.layout_key} placeholder="-fb+5w+4e-db+86" onChange={(e) => upd({ layout_key: e.target.value })} />
                  </Field>
                )}
                <Field label="Tinggi dicadangkan (px)" hint="Mencegah halaman bergeser saat iklan dimuat.">
                  <input type="number" min={0} value={s.min_height} onChange={(e) => upd({ min_height: Number(e.target.value) })} />
                </Field>
              </div>
            </>
          )}
        </div>

        <footer className="drawer__foot">
          {s.id ? <button type="button" className="btn danger" onClick={remove}><Icon name="trash" size={16} /> Hapus</button> : null}
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={close}>Batal</button>
          <button type="button" className="btn primary" onClick={save} disabled={busy || !s.pages.length || (!dirty && !!s.id)}>
            <Icon name="save" size={16} /> {busy ? 'Menyimpan…' : s.id ? 'Simpan' : 'Buat slot'}
          </button>
        </footer>
      </aside>
    </div>
  );
}
