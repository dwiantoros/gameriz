// Shared client runtime for /kalkulator pages (bundled by Astro into each calculator page):
// - reads inputs (text, radio groups, switches), −/+ steppers, quick-pick chips
// - keeps the form in the URL so a result can be shared ("?wr=55&total=400"), plus share and reset buttons
// - output helpers: text, meters, markers, stacked bars, with a short highlight when a number changes
// - mobile result dock: mirrors the main result while the result panel is scrolled out of view

export const fmt = (n: number, digits = 0) =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(n);
export const rupiah = (n: number) => 'Rp' + fmt(Math.round(n));
export const pct = (n: number, digits = 2) => fmt(n, digits) + '%';

type Input = HTMLInputElement;
const isGrouped = (el: Input) => 'money' in el.dataset;

/** Number in an input: grouped fields keep digits only ("1.250.000"), decimals accept "55,5" or "55.5". NaN when empty. */
export function readNumber(el: Input): number {
  const raw = el.value.trim();
  if (!raw) return NaN;
  if (isGrouped(el)) return Number(raw.replace(/\D/g, ''));
  return Number(raw.replace(',', '.'));
}

function formatGrouped(el: Input) {
  const before = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/\D/g, '').length;
  const digits = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 15);
  el.value = digits ? fmt(Number(digits)) : '';
  if (document.activeElement !== el) return;
  let pos = 0;
  for (let seen = 0; pos < el.value.length && seen < before; pos++) if (/\d/.test(el.value[pos])) seen++;
  el.setSelectionRange(pos, pos);
}

export interface Segment {
  label: string;
  value: number;
  /** CSS color. */
  color: string;
  /** Text after the label in the legend, e.g. "Rp261.350". */
  note?: string;
}

export interface CalcApi {
  num: (name: string, fallback?: number) => number;
  val: (name: string) => string;
  checked: (name: string) => boolean;
  /** Set the text of every [data-out="name"]. */
  out: (name: string, text: string) => void;
  /** Show or hide every [data-show="name"]. */
  show: (name: string, on: boolean) => void;
  /** Width (0–100) of [data-meter="name"]. */
  meter: (name: string, percent: number) => void;
  /** Left position (0–100) of [data-mark="name"], with an optional label shown above it. */
  mark: (name: string, percent: number, label?: string) => void;
  /** Fill [data-stack="name"] with proportional segments and its [data-legend="name"] with a legend. */
  stack: (name: string, segments: Segment[]) => void;
  /** Set data-state on [data-state-for="name"] (styling hook: "good", "warn", ""). */
  state: (name: string, value: string) => void;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Wire a calculator form. `compute` runs on load and after every change. */
export function calculator(form: HTMLFormElement, compute: (c: CalcApi) => void) {
  const root = (form.closest('.calc') ?? document) as HTMLElement;
  const all = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const controls = Array.from(form.querySelectorAll<Input>('input[name]'));
  const names = [...new Set(controls.map((el) => el.name))];
  const group = (name: string) => controls.filter((el) => el.name === name);
  const read = (name: string): string => {
    const els = group(name);
    const first = els[0];
    if (first.type === 'radio') return els.find((e) => e.checked)?.value ?? '';
    if (first.type === 'checkbox') return first.checked ? '1' : '0';
    return isGrouped(first) ? first.value.replace(/\D/g, '') : first.value.trim();
  };
  const write = (name: string, v: string) => {
    const els = group(name);
    const first = els[0];
    if (first.type === 'radio') els.forEach((e) => (e.checked = e.value === v));
    else if (first.type === 'checkbox') first.checked = v === '1';
    else {
      first.value = v;
      if (isGrouped(first)) formatGrouped(first);
    }
  };

  const defaults = new Map(names.map((n) => [n, read(n)]));
  const params = new URLSearchParams(location.search);
  for (const n of names) if (params.has(n)) write(n, params.get(n)!.slice(0, 40));
  for (const el of controls) if (el.type === 'text' && isGrouped(el)) { formatGrouped(el); el.addEventListener('input', () => formatGrouped(el)); }

  const outs = new Map<HTMLElement, string>();
  const api: CalcApi = {
    num: (name, fallback = 0) => {
      const el = group(name)[0];
      const n = el.type === 'radio' ? Number(read(name)) : readNumber(el);
      return Number.isFinite(n) ? n : fallback;
    },
    val: read,
    checked: (name) => read(name) === '1',
    out: (name, text) =>
      all(`[data-out="${name}"]`).forEach((n) => {
        if (n.textContent === text) return;
        n.textContent = text;
        if (outs.has(n) && !reduceMotion && n.hasAttribute('data-pulse')) {
          n.classList.remove('is-updated');
          void n.offsetWidth; // restart the animation
          n.classList.add('is-updated');
        }
        outs.set(n, text);
      }),
    show: (name, on) => all(`[data-show="${name}"]`).forEach((n) => (n.hidden = !on)),
    meter: (name, p) => all(`[data-meter="${name}"]`).forEach((n) => (n.style.width = `${clamp(p, 0, 100)}%`)),
    mark: (name, p, label) =>
      all(`[data-mark="${name}"]`).forEach((n) => {
        n.style.left = `${clamp(p, 0, 100)}%`;
        if (label !== undefined) n.dataset.label = label;
        // Keep the label inside the bar near either end.
        n.dataset.align = p < 12 ? 'start' : p > 88 ? 'end' : '';
      }),
    stack: (name, segments) => {
      const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
      all(`[data-stack="${name}"]`).forEach((bar) => {
        bar.replaceChildren(
          ...segments.filter((s) => s.value > 0).map((s) => {
            const el = document.createElement('span');
            el.style.width = `${(Math.max(0, s.value) / total) * 100}%`;
            el.style.background = s.color;
            el.title = s.label;
            return el;
          }),
        );
      });
      all(`[data-legend="${name}"]`).forEach((list) => {
        list.replaceChildren(
          ...segments.map((s) => {
            const li = document.createElement('li');
            const dot = document.createElement('i');
            dot.style.background = s.color;
            const label = document.createElement('span');
            label.textContent = s.label;
            const value = document.createElement('b');
            value.textContent = s.note ?? `${fmt((Math.max(0, s.value) / total) * 100, 0)}%`;
            li.append(dot, label, value);
            return li;
          }),
        );
      });
    },
    state: (name, value) => all(`[data-state-for="${name}"]`).forEach((n) => (n.dataset.state = value)),
  };

  // Quick-pick chips and steppers act on the input in the same .field.
  const syncChips = () =>
    all('.chip[data-set]').forEach((chip) => {
      const input = chip.closest('.field')?.querySelector<Input>('input');
      if (input) chip.setAttribute('aria-pressed', String(read(input.name) === String(chip.dataset.set)));
    });
  form.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-step], [data-set]');
    const input = btn?.closest('.field')?.querySelector<Input>('input');
    if (!btn || !input) return;
    if (btn.dataset.set !== undefined) write(input.name, btn.dataset.set);
    else {
      const step = Number(btn.dataset.step);
      const min = input.dataset.min !== undefined ? Number(input.dataset.min) : -Infinity;
      const max = input.dataset.max !== undefined ? Number(input.dataset.max) : Infinity;
      const cur = readNumber(input);
      const next = clamp((Number.isFinite(cur) ? cur : 0) + step, min, max);
      write(input.name, String(Math.round(next * 100) / 100));
    }
    run();
  });

  const dockValue = document.querySelector<HTMLElement>('[data-dock-value]');
  const dockLabel = document.querySelector<HTMLElement>('[data-dock-label]');
  const primary = root.querySelector<HTMLElement>('[data-primary]');
  const primaryLabel = root.querySelector<HTMLElement>('[data-primary-label]');

  function run() {
    compute(api);
    syncChips();
    if (dockValue && primary) dockValue.textContent = primary.textContent;
    if (dockLabel && primaryLabel) dockLabel.textContent = primaryLabel.textContent;
    const q = new URLSearchParams();
    for (const n of names) {
      const v = read(n);
      if (v !== defaults.get(n)) q.set(n, v);
    }
    const qs = q.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }
  form.addEventListener('input', run);
  form.addEventListener('change', run);
  form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
  run();
  root.classList.add('is-ready');

  all('[data-calc-reset]').forEach((btn) =>
    btn.addEventListener('click', () => {
      for (const [n, v] of defaults) write(n, v);
      run();
    }),
  );
  all('[data-calc-share]').forEach((btn) => {
    btn.hidden = false;
    const label = btn.querySelector('span') ?? btn;
    const original = label.textContent;
    btn.addEventListener('click', async () => {
      const url = location.href;
      try {
        if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: document.title, url });
        else {
          await navigator.clipboard.writeText(url);
          label.textContent = 'Link tersalin ✓';
          setTimeout(() => (label.textContent = original), 2000);
        }
      } catch { /* share sheet dismissed */ }
    });
  });

  // Mobile dock: visible while the calculator is on screen but its result panel is not.
  const dock = document.querySelector<HTMLElement>('[data-dock]');
  const panel = root.querySelector<HTMLElement>('.calc__panel');
  if (dock && panel && 'IntersectionObserver' in window) {
    let calcVisible = false;
    let panelVisible = true;
    const update = () => dock.classList.toggle('is-shown', calcVisible && !panelVisible);
    new IntersectionObserver(([e]) => { calcVisible = e.isIntersecting; update(); }).observe(form);
    new IntersectionObserver(([e]) => { panelVisible = e.isIntersecting; update(); }, { threshold: 0.25 }).observe(panel);
    dock.querySelector('a')?.addEventListener('click', (e) => {
      e.preventDefault();
      panel.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
  }
}
