// Ruang main "party" untuk game multipemain /game-online (mis. Turbo Kart): layar laptop/TV menjadi host, HP pemain
// menjadi gamepad. Satu Durable Object per kode ruang (4 karakter), dipanggil lewat GET /api/party/{KODE} (WebSocket).
//
//  - host: ?role=host&id={idHost}. Hanya satu host per ruang; host lain dengan id berbeda ditolak (kode 4009, klien
//    memilih kode baru). Id yang sama = sambung ulang (koneksi lama ditutup).
//  - pad:  ?role=pad&id={idPad}. Maks. MAX_PADS. Id yang sama = sambung ulang (slot pemain tetap).
//
// Server hanya meneruskan pesan JSON kecil: pad -> host dibungkus {f: idPad, m: pesan}; host -> pad memakai {to: idPad | '*'}.
// Tidak ada yang disimpan: ruang hilang begitu semua koneksi tertutup. Memakai WebSocket Hibernation API, jadi objek
// tidur di antara pesan, dan "ping" dijawab otomatis tanpa membangunkannya.
import { DurableObject } from 'cloudflare:workers';

// 16 HP: game party sosial (Siapa Penyusup, Kuis Cepat, dll.) dimainkan rombongan besar; game 3D membatasi sendiri.
const MAX_PADS = 16;
// Host mengirim tata letak kontrol HP (pilihan kuis, daftar jawaban untuk voting), jadi pesan boleh sampai 4 KB.
const MAX_MSG = 4096;
const ID_RE = /^[a-zA-Z0-9]{6,24}$/;

interface Att {
  role: 'host' | 'pad';
  id: string;
}

export class PartyRoom extends DurableObject {
  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private att(ws: WebSocket): Att | null {
    try {
      return ws.deserializeAttachment() as Att | null;
    } catch {
      return null;
    }
  }

  private host(except?: WebSocket): WebSocket | null {
    return this.ctx.getWebSockets('host').find((w) => w !== except && w.readyState === WebSocket.OPEN) ?? null;
  }

  private pads(except?: WebSocket): WebSocket[] {
    return this.ctx.getWebSockets('pad').filter((w) => w !== except && w.readyState === WebSocket.OPEN);
  }

  private send(ws: WebSocket | null, data: unknown) {
    if (!ws) return;
    try {
      ws.send(typeof data === 'string' ? data : JSON.stringify(data));
    } catch {}
  }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Butuh WebSocket', { status: 426 });
    const url = new URL(req.url);
    const role = url.searchParams.get('role');
    const id = url.searchParams.get('id') ?? '';
    if ((role !== 'host' && role !== 'pad') || !ID_RE.test(id)) return new Response('Permintaan tidak valid', { status: 400 });

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];

    if (role === 'host') {
      for (const h of this.ctx.getWebSockets('host')) {
        const a = this.att(h);
        if (a && a.id !== id && h.readyState === WebSocket.OPEN) {
          // Kode sudah dipakai layar lain: terima lalu tutup dengan kode khusus (browser tidak bisa membaca status HTTP).
          this.ctx.acceptWebSocket(server, ['reject']);
          server.close(4009, 'taken');
          return new Response(null, { status: 101, webSocket: client });
        }
        try { h.close(4000, 'replaced'); } catch {}
      }
      this.ctx.acceptWebSocket(server, ['host']);
      server.serializeAttachment({ role: 'host', id } satisfies Att);
      this.send(server, { t: 'pads', ids: this.pads().map((p) => this.att(p)?.id).filter(Boolean) });
      for (const p of this.pads()) this.send(p, { t: 'host', on: true });
      return new Response(null, { status: 101, webSocket: client });
    }

    // pad
    const others = this.pads().filter((p) => {
      const a = this.att(p);
      if (a?.id === id) {
        try { p.close(4000, 'replaced'); } catch {}
        return false;
      }
      return true;
    });
    this.ctx.acceptWebSocket(server, ['pad', 'p:' + id]);
    server.serializeAttachment({ role: 'pad', id } satisfies Att);
    const host = this.host();
    if (!host) {
      this.send(server, { t: 'err', code: 'nohost' });
      server.close(4004, 'nohost');
    } else if (others.length >= MAX_PADS) {
      this.send(server, { t: 'err', code: 'full' });
      server.close(4003, 'full');
    } else {
      this.send(host, { t: 'join', id });
      this.send(server, { t: 'host', on: true });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer) {
    if (typeof msg !== 'string' || msg.length > MAX_MSG) return;
    const a = this.att(ws);
    if (!a) return;
    let m: unknown;
    try {
      m = JSON.parse(msg);
    } catch {
      return;
    }
    if (!m || typeof m !== 'object' || Array.isArray(m)) return;
    if (a.role === 'pad') {
      this.send(this.host(), { f: a.id, m });
      return;
    }
    const { to, ...rest } = m as { to?: unknown };
    const out = JSON.stringify(rest);
    if (to === '*') for (const p of this.pads()) this.send(p, out);
    else if (typeof to === 'string' && ID_RE.test(to)) for (const p of this.ctx.getWebSockets('p:' + to)) this.send(p, out);
  }

  private gone(ws: WebSocket) {
    const a = this.att(ws);
    if (!a) return;
    if (a.role === 'pad') {
      // Hanya kabari host jika pad ini tidak sedang disambung ulang dengan koneksi baru.
      const still = this.ctx.getWebSockets('p:' + a.id).some((w) => w !== ws && w.readyState === WebSocket.OPEN);
      if (!still) this.send(this.host(ws), { t: 'leave', id: a.id });
    } else if (!this.host(ws)) {
      for (const p of this.pads()) this.send(p, { t: 'host', on: false });
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    this.gone(ws);
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch {}
  }

  async webSocketError(ws: WebSocket) {
    this.gone(ws);
  }
}
