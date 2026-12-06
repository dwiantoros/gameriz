// Koneksi ke ruang party (worker/party.ts) untuk host (layar game) dan pad (HP). Menyambung ulang otomatis dengan jeda
// bertahap, mengirim "ping" tiap 20 detik agar koneksi seluler tidak diputus, dan berhenti mencoba jika ruang ditolak.

export const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^[A-HJKMNP-Z2-9]{4}$/;

export function randomId(n = 12): string {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
}

export function randomCode(): string {
  const a = new Uint8Array(4);
  crypto.getRandomValues(a);
  return [...a].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

export type NetStatus = 'connecting' | 'open' | 'closed';

export interface PartyOpts {
  role: 'host' | 'pad';
  code: string;
  id: string;
  onMessage: (m: any) => void;
  onStatus?: (s: NetStatus) => void;
  /** Ruang ditolak (kode dipakai host lain, ruang penuh, atau host tidak ada). Tidak ada sambung ulang. */
  onReject?: (reason: 'taken' | 'full' | 'nohost') => void;
}

export class Party {
  ws: WebSocket | null = null;
  status: NetStatus = 'closed';
  private tries = 0;
  private stopped = false;
  private ping = 0;
  private retry = 0;

  constructor(private o: PartyOpts) {
    this.open();
    document.addEventListener('visibilitychange', () => {
      // HP mengunci layar = koneksi sering mati diam-diam; sambung lagi begitu layar menyala.
      if (!document.hidden && !this.stopped && this.status !== 'open') {
        clearTimeout(this.retry);
        this.open();
      }
    });
  }

  private set(s: NetStatus) {
    this.status = s;
    this.o.onStatus?.(s);
  }

  private open() {
    if (this.stopped) return;
    try { this.ws?.close(); } catch {}
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/api/party/${this.o.code}?role=${this.o.role}&id=${this.o.id}`);
    this.ws = ws;
    this.set('connecting');
    ws.onopen = () => {
      this.tries = 0;
      this.set('open');
      clearInterval(this.ping);
      this.ping = window.setInterval(() => ws.readyState === 1 && ws.send('ping'), 20000);
    };
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      let m: any;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m && m.t === 'err') {
        this.stop();
        this.o.onReject?.(m.code);
        return;
      }
      this.o.onMessage(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      clearInterval(this.ping);
      this.set('closed');
      if (e.code === 4009) {
        this.stop();
        this.o.onReject?.('taken');
        return;
      }
      if (e.code === 4003 || e.code === 4004 || e.code === 4000) {
        if (e.code !== 4000) this.stop();
        return;
      }
      if (this.stopped) return;
      const wait = Math.min(8000, 500 * 2 ** this.tries++);
      this.retry = window.setTimeout(() => this.open(), wait);
    };
  }

  send(m: unknown) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m));
  }

  stop() {
    this.stopped = true;
    clearInterval(this.ping);
    clearTimeout(this.retry);
    try { this.ws?.close(1000); } catch {}
  }
}

/** Tombol di pesan input pad: bit gas, rem, drift, item. */
export const BTN = { gas: 1, brake: 2, drift: 4, item: 8 } as const;
