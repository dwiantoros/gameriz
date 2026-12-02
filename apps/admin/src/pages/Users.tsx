import { useEffect, useState } from 'react';
import { ROLE_LABELS, type Role } from '@gameriz/shared';
import { api, type UserRow } from '../lib/api';
import { useApp } from '../App';

type Edit = Omit<UserRow, 'social_json' | 'active' | 'id'> & { id?: number; active: boolean; social: Record<string, string> };

function toEdit(u: UserRow): Edit {
  let social: Record<string, string> = {};
  try {
    social = JSON.parse(u.social_json || '{}');
  } catch {
    /* ignore */
  }
  return { ...u, active: !!u.active, social };
}

export function Users() {
  const { me } = useApp();
  const isAdmin = me.role === 'admin';
  const [users, setUsers] = useState<UserRow[]>([]);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [msg, setMsg] = useState('');

  const load = () =>
    api.get<UserRow[]>('/users').then((list) => {
      setUsers(list);
      if (!isAdmin) {
        const self = list.find((u) => u.id === me.id);
        if (self) setEdit(toEdit(self));
      }
    });
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    if (!edit) return;
    try {
      if (edit.id) await api.put(`/users/${edit.id}`, edit);
      else await api.post('/users', edit);
      setMsg('Tersimpan.');
      if (isAdmin) setEdit(null);
      load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <div>
      <div className="row spread">
        {isAdmin && (
          <button className="btn primary" onClick={() => setEdit({ email: '', name: '', slug: '', role: 'writer', bio: '', expertise: '', bio_en: '', expertise_en: '', avatar_url: '', active: true, social: {} })}>
            + Pengguna
          </button>
        )}
      </div>
      <p className="muted">
        Login memakai Cloudflare Access. Email di sini harus sama dengan email yang diizinkan di kebijakan Access (aktifkan 2FA/passkey di sana).
        Profil penulis tampil di <code>/penulis/slug</code> (dan <code>/en/author/slug</code> bila punya artikel berbahasa Inggris) sebagai sinyal kepercayaan (E-E-A-T).
      </p>
      {msg && <p className="notice">{msg}</p>}

      {isAdmin && (
        <table className="table">
          <thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th /></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{ROLE_LABELS[u.role]}</td>
                <td>{u.active ? 'Aktif' : 'Nonaktif'}</td>
                <td className="right"><button className="btn small" onClick={() => setEdit(toEdit(u))}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {edit && (
        <div className="box form narrow">
          <label>Email<input value={edit.email} disabled={!!edit.id} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></label>
          <label>Nama tampil<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <label>Slug profil<input value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} /></label>
          {isAdmin && (
            <label>
              Peran
              <select value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as Role })}>
                {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </label>
          )}
          <label>Keahlian (mis. "Editor teknologi, 6 tahun meliput gadget")<input value={edit.expertise} onChange={(e) => setEdit({ ...edit, expertise: e.target.value })} /></label>
          <label>Bio<textarea rows={4} value={edit.bio} onChange={(e) => setEdit({ ...edit, bio: e.target.value })} /></label>
          <label>Keahlian (English, untuk /en/author)<input value={edit.expertise_en ?? ''} placeholder={edit.expertise} onChange={(e) => setEdit({ ...edit, expertise_en: e.target.value })} /></label>
          <label>Bio (English)<textarea rows={3} value={edit.bio_en ?? ''} placeholder="Kosongkan untuk memakai bio bahasa Indonesia" onChange={(e) => setEdit({ ...edit, bio_en: e.target.value })} /></label>
          <label>URL foto profil (https://)<input value={edit.avatar_url} placeholder="https://" onChange={(e) => setEdit({ ...edit, avatar_url: e.target.value })} /></label>
          {['instagram', 'x', 'linkedin'].map((k) => (
            <label key={k}>{k}<input value={edit.social[k] ?? ''} placeholder="https://" onChange={(e) => setEdit({ ...edit, social: { ...edit.social, [k]: e.target.value } })} /></label>
          ))}
          {isAdmin && <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Aktif</label>}
          <div className="row">
            <button className="btn primary" onClick={save}>Simpan</button>
            {isAdmin && <button className="btn" onClick={() => setEdit(null)}>Batal</button>}
          </div>
        </div>
      )}
    </div>
  );
}
