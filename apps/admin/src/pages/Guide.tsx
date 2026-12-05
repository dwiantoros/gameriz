// "Panduan": an in-CMS explainer of how the site and the CMS work, for the team. Static text only (no API calls);
// keep it in step with README.md when the publishing flow, roles or menus change.
import { useEffect, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../components/Icon';

const SECTIONS = [
  ['arsitektur', 'Cara kerja'],
  ['alur', 'Dari tulis sampai tayang'],
  ['peran', 'Status & peran'],
  ['menu', 'Menu CMS'],
  ['fitur', 'Otomatis di situs'],
  ['masalah', 'Kalau ada masalah'],
  ['teknis', 'Catatan teknis'],
] as const;

const STEPS: { time: string; title: string; text: string }[] = [
  { time: '0 detik', title: 'Klik Terbitkan', text: 'Artikel tersimpan di database dan URL-nya langsung bisa dibuka (versi sementara).' },
  { time: '≤ 5 menit', title: 'Masuk antrean', text: 'Semua perubahan dikumpulkan. 10 artikel dalam 5 menit tetap cuma 1 build.' },
  { time: 'tiap 5 menit', title: 'Build dikirim', text: 'Cron CMS mengirim satu build ke GitHub Actions.' },
  { time: '± 2–3 menit', title: 'Situs dibangun', text: 'Ambil data, buat semua halaman, cek SEO, indeks pencarian, deploy.' },
  { time: '3–8 menit', title: 'Tayang penuh', text: 'Muncul di beranda, kanal, tag, sitemap, RSS, dan dikirim ke IndexNow.' },
];

const STATUSES: { key: string; label: string; text: string }[] = [
  { key: 'draft', label: 'Draf', text: 'Masih ditulis. Tidak tampil di situs.' },
  { key: 'review', label: 'Review', text: 'Diajukan Penulis, menunggu dicek Editor.' },
  { key: 'scheduled', label: 'Terjadwal', text: 'Terbit sendiri pada jam yang diisi.' },
  { key: 'published', label: 'Terbit', text: 'Tampil di situs.' },
];

const ROLES: { name: string; can: string[]; cannot?: string }[] = [
  { name: 'Penulis', can: ['Menulis artikel sendiri', 'Edit selama draf / review', 'Ajukan review', 'Tulis dengan AI & media'], cannot: 'Tidak bisa menerbitkan atau menjadwalkan' },
  { name: 'Editor', can: ['Semua hak Penulis', 'Edit & terbitkan artikel siapa pun', 'Kanal, tag, subkanal', 'Redirect, build & cache'] },
  { name: 'Admin', can: ['Semua hak Editor', 'Halaman statis & pengaturan', 'Iklan & email pemain', 'Kelola pengguna'] },
];

const MENUS: { path: string; icon: IconName; name: string; text: string }[] = [
  { path: 'dashboard', icon: 'home', name: 'Dasbor', text: 'Menunggu review, draf, terjadwal, baru terbit.' },
  { path: 'posts', icon: 'file', name: 'Artikel', text: 'Editor lengkap: Poin penting, SEO, versi Inggris, revisi.' },
  { path: 'ai', icon: 'sparkles', name: 'Tulis dengan AI', text: 'Draf dari kata kunci atau URL. Wajib cek fakta.' },
  { path: 'media', icon: 'image', name: 'Media', text: 'Gambar otomatis dikompres ke WebP.' },
  { path: 'categories', icon: 'tag', name: 'Kanal & tag', text: 'Kanal, subkanal (hub game), dan tag.' },
  { path: 'pages', icon: 'page', name: 'Halaman', text: 'Halaman publik: Tentang, Kontak, Privasi.' },
  { path: 'ads', icon: 'ad', name: 'Iklan', text: 'AdSense, iklan sponsor, dan jadwal iklan.' },
  { path: 'game-emails', icon: 'mail', name: 'Email pemain', text: 'Email dari game online. Ekspor CSV / hapus.' },
  { path: 'settings', icon: 'settings', name: 'Pengaturan', text: 'Identitas situs, menu, beranda, SEO.' },
  { path: 'redirects', icon: 'redirect', name: 'Redirect', text: 'Ganti slug = redirect 301 otomatis.' },
  { path: 'builds', icon: 'build', name: 'Build & cache', text: 'Riwayat build, Rebuild, bersihkan cache.' },
  { path: 'users', icon: 'users', name: 'Pengguna', text: 'Peran tim & profil penulis.' },
];

const FEATURES: { icon: IconName; title: string; items: string[] }[] = [
  {
    icon: 'search',
    title: 'SEO',
    items: [
      'Build gagal jika ada halaman tanpa judul, meta, canonical, OG, atau alt',
      'Schema artikel, breadcrumb, penulis otomatis',
      'Sitemap, News sitemap, RSS, llms.txt, IndexNow',
      'Gambar share (OG) berisi judul dibuat sendiri',
    ],
  },
  {
    icon: 'external',
    title: 'Edisi Inggris',
    items: [
      'Opsional per artikel: centang di kotak Versi bahasa Inggris',
      'Tombol Terjemahkan dengan AI, lalu baca ulang',
      'Tayang di /en dengan tombol EN/ID & hreflang',
    ],
  },
  {
    icon: 'ad',
    title: 'Iklan',
    items: [
      'Preset pendapatan memasang slot rekomendasi',
      'Jarak antar-iklan dijaga sesuai aturan AdSense',
      'Iklan sponsor langsung + label bersponsor',
      'Iklan bisa dimatikan per artikel',
    ],
  },
];

const ISSUES: { q: string; a: ReactNode }[] = [
  { q: 'Artikel sudah terbit tapi belum ada di beranda', a: <>Tunggu sampai ±8 menit. Kalau di <a href="#/builds">Build &amp; cache</a> masih <em>queued</em>, klik <strong>Rebuild sekarang</strong>.</> },
  { q: 'Gambar sudah diganti tapi yang lama masih tampil', a: <>Buka <a href="#/builds">Build &amp; cache</a> → <strong>Bersihkan cache Cloudflare</strong>.</> },
  { q: 'Status build failed', a: <>Klik <strong>Rebuild sekarang</strong>. Biasanya gangguan sesaat di Cloudflare/GitHub. Kalau gagal terus, minta developer cek log GitHub Actions.</> },
  { q: 'Tulis dengan AI: kuota habis', a: <>Kuota gratis harian dipakai bersama seluruh akun. Reset tiap pukul 07.00 WIB.</> },
  { q: 'Tidak bisa masuk CMS / token ditolak', a: <>Logout (ikon kiri bawah), lalu login lagi. Pastikan email terdaftar di Cloudflare Access <strong>dan</strong> di menu Pengguna.</> },
  { q: 'Penulis tidak bisa klik Terbitkan', a: <>Memang aturannya. Penulis mengajukan review, Editor/Admin yang menerbitkan.</> },
  { q: 'URL lama jadi 404', a: <>Ganti slug di CMS sudah otomatis membuat redirect. URL dari luar (misalnya situs lama) ditambahkan manual di <a href="#/redirects">Redirect</a>.</> },
];

function Section({ id, icon, title, lead, children }: { id: string; icon: IconName; title: string; lead?: string; children: ReactNode }) {
  return (
    <section id={id} className="g-sec">
      <header className="g-sec-head">
        <span className="g-sec-icon"><Icon name={icon} size={18} /></span>
        <div>
          <h2>{title}</h2>
          {lead && <p>{lead}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

export function Guide() {
  const [active, setActive] = useState<string>(SECTIONS[0][0]);
  useEffect(() => {
    const els = SECTIONS.map(([id]) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: '-80px 0px -60% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="g-wrap">
      <div className="g-main">
        <div className="g-hero">
          <div className="g-hero-tag">Panduan internal · hanya untuk tim</div>
          <h2 className="g-hero-title">Cara kerja <span>gameriz.com</span></h2>
          <p>Semua yang perlu kamu tahu tentang situs dan CMS ini: dari klik Terbitkan sampai artikel tayang, siapa bisa apa, dan apa yang dilakukan kalau ada masalah.</p>
          <div className="g-stats">
            <div><strong>3–8 mnt</strong><span>terbit → tayang penuh</span></div>
            <div><strong>5 mnt</strong><span>antrean build</span></div>
            <div><strong>5 kanal</strong><span>+ subkanal game</span></div>
            <div><strong>ID · EN</strong><span>dua bahasa</span></div>
          </div>
        </div>

        <Section id="arsitektur" icon="home" title="Cara kerja" lead="Dua bagian terpisah: tempat menulis dan situs yang dibaca orang.">
          <div className="g-arch">
            <div className="g-node">
              <small>admin.gameriz.com</small>
              <strong>CMS</strong>
              <p>Menulis & mengatur konten. Login lewat Cloudflare Access.</p>
            </div>
            <div className="g-arrow" aria-hidden>→</div>
            <div className="g-node">
              <small>Cloudflare D1 + R2</small>
              <strong>Data & gambar</strong>
              <p>Artikel di database D1, gambar di R2 (media.gameriz.com).</p>
            </div>
            <div className="g-arrow" aria-hidden>→</div>
            <div className="g-node">
              <small>GitHub Actions</small>
              <strong>Build</strong>
              <p>Mengubah data jadi halaman HTML statis.</p>
            </div>
            <div className="g-arrow" aria-hidden>→</div>
            <div className="g-node g-node--hot">
              <small>www.gameriz.com</small>
              <strong>Situs publik</strong>
              <p>File statis: sangat cepat & hemat kuota.</p>
            </div>
          </div>
        </Section>

        <Section id="alur" icon="send" title="Dari tulis sampai tayang" lead="Build tidak langsung jalan: perubahan dikumpulkan dulu supaya hemat jatah GitHub Actions.">
          <ol className="g-steps">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="g-num">{i + 1}</span>
                <small>{s.time}</small>
                <strong>{s.title}</strong>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
          <div className="g-tip">
            <Icon name="clock" size={18} />
            <div>
              <strong>Butuh tayang lebih cepat?</strong> Buka <a href="#/builds">Build &amp; cache</a> → <strong>Rebuild sekarang</strong>.
              <span className="muted"> Selain artikel, build juga terpicu oleh perubahan halaman, menu, pengaturan, slot iklan, dan profil penulis. Menyimpan draf tidak memicu build.</span>
            </div>
          </div>
        </Section>

        <Section id="peran" icon="users" title="Status & peran" lead="Penulis menulis, Editor menerbitkan, Admin mengatur semuanya.">
          <div className="g-status">
            {STATUSES.map((s) => (
              <div key={s.key} className={`g-status-card is-${s.key}`}>
                <span className={`badge ${s.key}`}>{s.label}</span>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
          <div className="g-roles">
            {ROLES.map((r) => (
              <div key={r.name} className="g-role">
                <h3>{r.name}</h3>
                <ul>
                  {r.can.map((c) => <li key={c}><Icon name="check" size={15} />{c}</li>)}
                  {r.cannot && <li className="no"><Icon name="close" size={15} />{r.cannot}</li>}
                </ul>
              </div>
            ))}
          </div>
          <p className="muted small">Menambah anggota tim: daftarkan email di menu Pengguna <strong>dan</strong> di kebijakan Cloudflare Access. Saat keluar, hapus dari keduanya.</p>
        </Section>

        <Section id="menu" icon="menu" title="Menu CMS" lead="Klik kartu untuk membuka menunya.">
          <div className="g-menus">
            {MENUS.map((m) => (
              <a key={m.path} href={`#/${m.path}`} className="g-menu">
                <span className="g-menu-icon"><Icon name={m.icon} size={18} /></span>
                <span>
                  <strong>{m.name}</strong>
                  <small>{m.text}</small>
                </span>
              </a>
            ))}
          </div>
        </Section>

        <Section id="fitur" icon="sparkles" title="Otomatis di situs" lead="Yang sudah diurus kode, jadi penulis cukup fokus ke isi.">
          <div className="g-features">
            {FEATURES.map((f) => (
              <div key={f.title} className="g-feature">
                <h3><Icon name={f.icon} size={16} /> {f.title}</h3>
                <ul>{f.items.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
            ))}
          </div>
          <div className="g-tip">
            <Icon name="eye" size={18} />
            <div><strong>Tetap tugas penulis:</strong> judul jelas, Poin penting 2–5 kalimat, sumber yang bisa dicek, meta description ±160 karakter.</div>
          </div>
        </Section>

        <Section id="masalah" icon="alert" title="Kalau ada masalah" lead="Klik gejalanya untuk melihat solusi.">
          <div className="g-faq">
            {ISSUES.map((it, i) => (
              <details key={it.q} open={i === 0}>
                <summary>{it.q}</summary>
                <p>{it.a}</p>
              </details>
            ))}
          </div>
        </Section>

        <Section id="teknis" icon="build" title="Catatan teknis" lead="Untuk developer atau saat ada yang perlu diperbaiki.">
          <dl className="g-tech">
            <dt>Kode</dt>
            <dd>Repo GitHub <code>dwiantoros/gameriz</code> (private). Push ke <code>main</code> otomatis men-deploy CMS dan/atau situs, tergantung folder yang berubah.</dd>
            <dt>Teknologi</dt>
            <dd>Cloudflare Workers, D1, R2 · Astro (situs) · React + TipTap (CMS) · GitHub Actions (build).</dd>
            <dt>Jadwal</dt>
            <dd>Cron CMS tiap 5 menit (terbitkan terjadwal + kirim build). Backup database mingguan ke GitHub (90 hari). Gambar R2 belum dibackup otomatis.</dd>
            <dt>Kunci rahasia</dt>
            <dd><code>CLOUDFLARE_API_TOKEN</code> (deploy), <code>GITHUB_TOKEN</code> (memicu build), <code>CLOUDFLARE_PURGE_TOKEN</code> (bersihkan cache). Kalau kedaluwarsa, pesannya muncul di Build &amp; cache.</dd>
            <dt>Dokumentasi</dt>
            <dd><code>README.md</code> di repo.</dd>
          </dl>
        </Section>
      </div>

      <aside className="g-toc" aria-label="Daftar isi">
        <div className="g-toc-title">Di halaman ini</div>
        {SECTIONS.map(([id, label]) => (
          <button key={id} type="button" className={active === id ? 'active' : ''} onClick={() => jump(id)}>
            {label}
          </button>
        ))}
      </aside>
    </div>
  );
}
