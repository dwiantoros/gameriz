import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, ROLE_LABELS, type AllSettings, type Role } from '@gameriz/shared';
import { api, type Category, type Me, type Topic } from './lib/api';
import { navigate, useRoute } from './lib/router';
import { Icon, type IconName } from './components/Icon';
import { ToastProvider, useToast } from './components/Toast';

// Every screen is lazy-loaded: the first load only downloads the shell + dashboard, and the TipTap editor
// (the heaviest part) is fetched only when an article or page is opened.
const named = <K extends string>(loader: () => Promise<Record<K, React.ComponentType<never>>>, name: K) =>
  lazy(() => loader().then((m) => ({ default: m[name] as React.ComponentType<Record<string, unknown>> })));

const Dashboard = named(() => import('./pages/Dashboard'), 'Dashboard');
const Posts = named(() => import('./pages/Posts'), 'Posts');
const PostEdit = named(() => import('./pages/PostEdit'), 'PostEdit');
const AiWriter = named(() => import('./pages/AiWriter'), 'AiWriter');
const MediaPage = named(() => import('./pages/MediaPage'), 'MediaPage');
const Taxonomies = named(() => import('./pages/Taxonomies'), 'Taxonomies');
const PagesList = named(() => import('./pages/Pages'), 'PagesList');
const PageEdit = named(() => import('./pages/Pages'), 'PageEdit');
const Settings = named(() => import('./pages/Settings'), 'Settings');
const Menus = named(() => import('./pages/Menus'), 'Menus');
const Ads = named(() => import('./pages/Ads'), 'Ads');
const Users = named(() => import('./pages/Users'), 'Users');
const Redirects = named(() => import('./pages/Redirects'), 'Redirects');
const Builds = named(() => import('./pages/Builds'), 'Builds');
const GameEmails = named(() => import('./pages/GameEmails'), 'GameEmails');
const Guide = named(() => import('./pages/Guide'), 'Guide');

interface AppCtx {
  me: Me;
  categories: Category[];
  /** Subchannels (hubs inside a channel). */
  topics: Topic[];
  site: AllSettings['site'];
  reloadCategories: () => void;
  reloadTopics: () => void;
  reloadSettings: () => void;
  newPost: () => void;
}

const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => useContext(Ctx)!;

interface NavItem {
  path: string;
  label: string;
  icon: IconName;
  min: Role;
}

const NAV: { title?: string; items: NavItem[] }[] = [
  {
    items: [
      { path: 'dashboard', label: 'Dasbor', icon: 'home', min: 'writer' },
      { path: 'guide', label: 'Panduan', icon: 'help', min: 'writer' },
    ],
  },
  {
    title: 'Konten',
    items: [
      { path: 'posts', label: 'Artikel', icon: 'file', min: 'writer' },
      { path: 'ai', label: 'Tulis dengan AI', icon: 'sparkles', min: 'writer' },
      { path: 'media', label: 'Media', icon: 'image', min: 'writer' },
      { path: 'categories', label: 'Kanal & tag', icon: 'tag', min: 'editor' },
      { path: 'pages', label: 'Halaman', icon: 'page', min: 'admin' },
    ],
  },
  {
    title: 'Situs & iklan',
    items: [
      { path: 'menu', label: 'Menu situs', icon: 'menu', min: 'admin' },
      { path: 'ads', label: 'Iklan', icon: 'ad', min: 'admin' },
      { path: 'game-emails', label: 'Email pemain', icon: 'mail', min: 'admin' },
      { path: 'settings', label: 'Pengaturan', icon: 'settings', min: 'admin' },
    ],
  },
  {
    title: 'Sistem',
    items: [
      { path: 'redirects', label: 'Redirect', icon: 'redirect', min: 'editor' },
      { path: 'builds', label: 'Build & cache', icon: 'build', min: 'editor' },
      { path: 'users', label: 'Pengguna', icon: 'users', min: 'writer' },
    ],
  },
];
const RANK: Record<Role, number> = { writer: 1, editor: 2, admin: 3 };

function Loading() {
  return (
    <div className="skeleton-page" aria-busy="true">
      <div className="sk sk--title" />
      <div className="sk sk--block" />
      <div className="sk sk--block" />
    </div>
  );
}

function Shell() {
  const toast = useToast();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [site, setSite] = useState(DEFAULT_SETTINGS.site);
  const [menuOpen, setMenuOpen] = useState(false);
  const route = useRoute();

  const reloadCategories = useCallback(() => {
    api.get<Category[]>('/categories').then(setCategories);
  }, []);
  const reloadTopics = useCallback(() => {
    api.get<Topic[]>('/topics').then(setTopics).catch(() => setTopics([]));
  }, []);
  const reloadSettings = useCallback(() => {
    api.get<AllSettings>('/settings').then((s) => setSite(s.site));
  }, []);
  const newPost = useCallback(async () => {
    try {
      const r = await api.post<{ id: number }>('/posts', { title: '' });
      navigate(`/posts/${r.id}`);
    } catch (e) {
      toast('error', (e as Error).message);
    }
  }, [toast]);

  useEffect(() => {
    api.get<Me>('/me').then(setMe).catch((e) => setError(e.message));
    reloadCategories();
    reloadTopics();
    reloadSettings();
  }, [reloadCategories, reloadTopics, reloadSettings]);
  useEffect(() => setMenuOpen(false), [route.join('/')]);

  if (error) {
    return (
      <div className="center-card">
        <div className="brand-mark">{site.name}<span /></div>
        <p className="error">{error}</p>
      </div>
    );
  }
  if (!me) return <div className="center-card"><Loading /></div>;

  const [section = 'dashboard', sub] = route;
  const allowed = (min: Role) => RANK[me.role] >= RANK[min];
  const item = NAV.flatMap((g) => g.items).find((n) => n.path === section);
  const label = item ? (item.path === 'users' && me.role !== 'admin' ? 'Profil saya' : item.label) : '';

  let view: ReactNode;
  switch (section) {
    case 'dashboard': view = <Dashboard />; break;
    case 'posts': view = sub ? <PostEdit key={sub} id={Number(sub)} /> : <Posts />; break;
    case 'ai': view = <AiWriter />; break;
    case 'media': view = <MediaPage />; break;
    case 'categories': view = <Taxonomies />; break;
    case 'pages': view = sub ? <PageEdit key={sub} id={Number(sub)} /> : <PagesList />; break;
    case 'redirects': view = <Redirects />; break;
    case 'builds': view = <Builds />; break;
    case 'ads': view = <Ads />; break;
    case 'game-emails': view = <GameEmails />; break;
    case 'settings': view = <Settings />; break;
    case 'menu': view = <Menus />; break;
    case 'guide': view = <Guide />; break;
    case 'users': view = <Users />; break;
    default: view = <div className="empty-state"><h2>Halaman tidak ditemukan</h2><a href="#/dashboard">Kembali ke dasbor</a></div>;
  }
  if (item && !allowed(item.min)) view = <div className="empty-state"><Icon name="alert" size={28} /><h2>Tidak ada akses</h2><p>Peran Anda tidak punya akses ke halaman ini.</p></div>;
  const inEditor = (section === 'posts' || section === 'pages') && !!sub;

  return (
    <Ctx.Provider value={{ me, categories, topics, site, reloadCategories, reloadTopics, reloadSettings, newPost }}>
      <div className={menuOpen ? 'layout menu-open' : 'layout'}>
        <nav className="sidebar" aria-label="Menu CMS">
          <a href="#/dashboard" className="brand-mark">{site.name}<span /><small>CMS</small></a>
          {NAV.map((g, gi) => {
            const items = g.items.filter((n) => allowed(n.min));
            if (!items.length) return null;
            return (
              <div key={gi} className="nav-group">
                {g.title && <div className="nav-title">{g.title}</div>}
                {items.map((n) => (
                  <a key={n.path} href={`#/${n.path}`} className={section === n.path ? 'nav-link active' : 'nav-link'} aria-current={section === n.path ? 'page' : undefined}>
                    <Icon name={n.icon} />
                    <span>{n.path === 'users' && me.role !== 'admin' ? 'Profil saya' : n.label}</span>
                  </a>
                ))}
              </div>
            );
          })}
          <div className="me">
            <span className="avatar">{me.name.slice(0, 2).toUpperCase()}</span>
            <div>
              <strong>{me.name}</strong>
              <small>{ROLE_LABELS[me.role]}</small>
            </div>
            <a href="/cdn-cgi/access/logout" title="Keluar" aria-label="Keluar"><Icon name="logout" /></a>
          </div>
        </nav>
        <div className="backdrop" onClick={() => setMenuOpen(false)} />

        <div className="main">
          <header className="topbar">
            <button type="button" className="icon-btn only-mobile" onClick={() => setMenuOpen(true)} aria-label="Buka menu"><Icon name="menu" /></button>
            <h1 className="topbar-title">{inEditor ? (section === 'posts' ? 'Edit artikel' : 'Edit halaman') : label}</h1>
            <div className="topbar-actions">
              <a className="btn ghost hide-mobile" href={site.url} target="_blank" rel="noreferrer"><Icon name="external" size={16} /> Lihat situs</a>
              {!inEditor && section !== 'dashboard' && (
                <button type="button" className="btn primary" onClick={newPost}><Icon name="plus" size={16} /> <span className="hide-mobile">Tulis artikel</span></button>
              )}
            </div>
          </header>
          <main className="content">
            <Suspense fallback={<Loading />}>{view}</Suspense>
          </main>
        </div>
      </div>
    </Ctx.Provider>
  );
}

export function App() {
  return (
    <ToastProvider>
      <Shell />
    </ToastProvider>
  );
}
