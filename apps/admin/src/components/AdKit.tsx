import { useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { MediaPicker } from './MediaLibrary';

// Small form pieces shared by the Iklan screens (pages/Ads.tsx, pages/SponsorAds.tsx).

export type Tone = 'ok' | 'warn' | 'off' | 'info';

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`ad-pill ad-pill--${tone}`}>{children}</span>;
}

/** On/off switch (a real button with role="switch", so it works with keyboard and screen readers). */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      className={`switch${checked ? ' on' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
    >
      <span />
    </button>
  );
}

/** A row with a title, explanation and a switch on the right: for settings that are just on/off. */
export function ToggleRow({ title, desc, checked, onChange, danger }: { title: string; desc?: ReactNode; checked: boolean; onChange: (v: boolean) => void; danger?: boolean }) {
  return (
    <div className={`toggle-row${checked && danger ? ' toggle-row--danger' : ''}`}>
      <div>
        <strong>{title}</strong>
        {desc && <p>{desc}</p>}
      </div>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="ad-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} type="button" role="radio" aria-checked={value === o.v} className={value === o.v ? 'active' : ''} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Label + control + optional hint/error, laid out by .f-grid. */
export function Field({ label, hint, error, wide, children }: { label: ReactNode; hint?: ReactNode; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`field${wide ? ' field--wide' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <small className="field-error">{error}</small> : hint ? <small className="field-hint">{hint}</small> : null}
    </label>
  );
}

export const isHttps = (v: string) => /^https:\/\/\S+$/.test(v.trim());

/**
 * Image URL for an ad creative: pick from the Media library (no more copying URLs by hand) or paste a URL.
 * Shows a preview at the slot's aspect ratio and warns when the picked image has a different shape.
 */
export function ImageField({ label, w, h, value, onChange, hint, optional }: {
  label: string; w: number; h: number; value: string; onChange: (url: string) => void; hint?: string; optional?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  const [warn, setWarn] = useState('');
  const ok = isHttps(value);
  const scale = Math.min(168 / w, 132 / h);
  const box = { width: Math.max(40, Math.round(w * scale)), height: Math.max(24, Math.round(h * scale)) };

  return (
    <div className="img-field">
      <button type="button" className={`img-field__preview${ok ? '' : ' empty'}`} style={box} onClick={() => setPicking(true)} title="Pilih dari Media">
        {ok ? <img src={value} alt="" /> : <span><Icon name="image" size={18} />{w}×{h}</span>}
      </button>
      <div className="img-field__body">
        <span className="field-label">
          {label} <span className="muted">{w}×{h}{optional ? ' · opsional' : ''}</span>
        </span>
        <div className="img-field__actions">
          <button type="button" className="btn small" onClick={() => setPicking(true)}><Icon name="image" size={15} /> {value ? 'Ganti gambar' : 'Pilih dari Media'}</button>
          {value && <button type="button" className="btn ghost small" onClick={() => { onChange(''); setWarn(''); }}>Kosongkan</button>}
        </div>
        <input value={value} placeholder="atau tempel URL gambar https://…" onChange={(e) => { onChange(e.target.value); setWarn(''); }} />
        {value && !ok ? <small className="field-error">URL harus diawali https://</small> : warn ? <small className="field-warn">{warn}</small> : hint ? <small className="field-hint">{hint}</small> : null}
      </div>
      {picking && (
        <MediaPicker
          onClose={() => setPicking(false)}
          onPick={(m) => {
            // Media stores 400/800/1600 px variants; take the one that covers the slot at 2x for sharp screens.
            onChange(w * 2 > 800 ? m.large : m.url);
            const want = w / h;
            const got = m.width / m.height;
            setWarn(Math.abs(got - want) / want > 0.08 ? `Rasio gambar ${m.width}×${m.height} berbeda dari slot ${w}×${h}: gambar akan terpotong.` : '');
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}

/** Sticky bar at the bottom of the screen while there are unsaved changes. */
export function SaveBar({ show, busy, onSave, onReset, text = 'Ada perubahan yang belum disimpan.' }: { show: boolean; busy?: boolean; onSave: () => void; onReset: () => void; text?: string }) {
  if (!show) return null;
  return (
    <div className="savebar" role="region" aria-label="Simpan perubahan">
      <span><Icon name="alert" size={16} /> {text}</span>
      <button type="button" className="btn ghost" onClick={onReset} disabled={busy}>Batalkan</button>
      <button type="button" className="btn primary" onClick={onSave} disabled={busy}><Icon name="save" size={16} /> {busy ? 'Menyimpan…' : 'Simpan'}</button>
    </div>
  );
}

/** Collapsible help text, closed by default so the form stays the focus. */
export function Help({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="ad-help" open={open}>
      <summary><Icon name="help" size={16} /> {title}</summary>
      <div>{children}</div>
    </details>
  );
}
