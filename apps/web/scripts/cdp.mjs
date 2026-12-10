// Alat kecil Chrome DevTools Protocol (tanpa dependensi): menjalankan Chrome headless, membuka halaman, menunggu
// ekspresi JS bernilai benar, lalu mengambil screenshot. Dipakai scripts/party-covers.mjs untuk merender sampul
// game Party Kit dari adegan 3D-nya, dan untuk uji cepat halaman game.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export async function launch({ width = 1024, height = 1024 } = {}) {
  const bin = CANDIDATES.find((p) => existsSync(p));
  if (!bin) throw new Error('Chrome tidak ditemukan. Set CHROME_PATH.');
  const dir = mkdtempSync(join(tmpdir(), 'gz-cdp-'));
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = spawn(bin, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check', `--window-size=${width},${height}`, 'about:blank',
  ], { stdio: 'ignore' });
  let ver;
  for (let i = 0; i < 80; i++) {
    try {
      ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  if (!ver) throw new Error('Chrome tidak merespons');
  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let seq = 0;
  const wait = new Map();
  const listeners = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) {
      const { res, rej } = wait.get(m.id);
      wait.delete(m.id);
      m.error ? rej(new Error(m.error.message)) : res(m.result);
    } else if (m.method) for (const l of listeners) l(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = ++seq;
    wait.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  async function page() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId);
    await s('Page.enable');
    await s('Runtime.enable');
    await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const logs = [];
    listeners.push((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.consoleAPICalled') logs.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
      if (m.method === 'Runtime.exceptionThrown') logs.push(`EXC: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
    });
    return {
      logs,
      size: (w, h, mobile = false) => s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }),
      goto: (url) => s('Page.navigate', { url }),
      eval: async (expr) => (await s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.value,
      async until(expr, ms = 60000) {
        const t0 = Date.now();
        while (Date.now() - t0 < ms) {
          try {
            if (await this.eval(expr)) return true;
          } catch {}
          await new Promise((r) => setTimeout(r, 250));
        }
        return false;
      },
      async shot(file, fmt = 'png') {
        const { data } = await s('Page.captureScreenshot', { format: fmt });
        const { writeFileSync } = await import('node:fs');
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
      tap: async (x, y) => {
        await s('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
        await s('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
      },
      key: async (code, key = code, down = true, up = true) => {
        if (down) await s('Input.dispatchKeyEvent', { type: 'keyDown', code, key });
        if (up) await s('Input.dispatchKeyEvent', { type: 'keyUp', code, key });
      },
      close: () => send('Target.closeTarget', { targetId }),
    };
  }

  return {
    page,
    async close() {
      try { ws.close(); } catch {}
      proc.kill();
      await new Promise((r) => setTimeout(r, 400));
      try { rmSync(dir, { recursive: true, force: true }); } catch {}
    },
  };
}
