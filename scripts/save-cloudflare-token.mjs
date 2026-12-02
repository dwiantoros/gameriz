// Paste a Cloudflare API token once (input is hidden) and store it in two places:
//  1. GitHub Actions secret CLOUDFLARE_API_TOKEN (deploys after publishing)
//  2. ./.cloudflare-token (git-ignored), for local setup scripts (Access, DNS) that the wrangler login cannot do
// Usage: npm run save-token
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'dwiantoros/gameriz';

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    let value = '';
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode?.(false);
        stdin.pause();
        stdin.off('data', onData);
        process.stdout.write('\n');
        resolve(value.trim());
      } else if (ch === '\u0003') {
        process.exit(1);
      } else if (ch === '\u0008' || ch === '\u007f') {
        value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

const token = await askHidden('Tempel Cloudflare API token (tidak akan terlihat), lalu Enter: ');
if (!/^[A-Za-z0-9_-]{30,}$/.test(token)) {
  console.error('Token tidak terlihat valid. Tidak ada yang disimpan.');
  process.exit(1);
}

const check = await fetch('https://api.cloudflare.com/client/v4/user/tokens/verify', { headers: { Authorization: `Bearer ${token}` } })
  .then((r) => r.json())
  .catch(() => null);
if (!check?.success || check.result?.status !== 'active') {
  console.error('Cloudflare menolak token ini (tidak aktif atau salah salin). Tidak ada yang disimpan.');
  process.exit(1);
}

writeFileSync(join(root, '.cloudflare-token'), token, { mode: 0o600 });
execFileSync('gh', ['secret', 'set', 'CLOUDFLARE_API_TOKEN', '-R', REPO], { input: token, stdio: ['pipe', 'inherit', 'inherit'] });
console.log('✓ Token valid. Disimpan sebagai GitHub secret CLOUDFLARE_API_TOKEN dan di .cloudflare-token (diabaikan git).');
