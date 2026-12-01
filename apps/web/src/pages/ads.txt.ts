import type { APIRoute } from 'astro';
import { getData } from '../lib/data';

// ADS-2: ads.txt generated from the Publisher ID. Kept even in "ads off" mode, since AdSense review checks it.
export const GET: APIRoute = () => {
  const pub = getData().settings.adsense.publisher_id.replace(/^ca-/, '');
  const body = pub ? `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n` : '# Publisher ID AdSense belum diisi di CMS.\n';
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
