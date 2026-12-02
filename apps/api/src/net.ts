// Network guards for URLs the Worker fetches on a user's behalf.

/** Reference URLs must be public web pages: no IP literals, localhost, internal names, or odd ports (SSRF). */
export function isPublicWebUrl(u: URL): boolean {
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return false;
  if (u.port && !['80', '443'].includes(u.port)) return false;
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || host.startsWith('[') || /^[\d.]+$/.test(host) || /^0x/i.test(host)) return false;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|invalid|example)$/.test(host)) return false;
  if (/(^|\.)gameriz\.com$/.test(host) || host.endsWith('.cloudflareaccess.com')) return false;
  return true;
}
