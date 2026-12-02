// Free provider: Cloudflare Workers AI. Included in Workers Free (10,000 Neurons per day, resets 00:00 UTC
// = 07:00 WIB). No API key; uses the `AI` binding. No web search, so keyword mode writes from the model's
// own knowledge and the prompt makes it list everything an editor must verify.
import { isPublicWebUrl } from '../net';
import { editorialRules, parseSections, sectionFormatInstructions, taskLines, type ArticleOutput, type GenerateContext, type Usage } from './common';

export const DEFAULT_WORKERS_AI_MODEL = '@cf/openai/gpt-oss-120b';

const MAX_PAGE_BYTES = 2_000_000;
const MAX_REFERENCE_CHARS = 14_000;

/** Fetches a reference page and keeps only readable text (title, description, headings, paragraphs, list items). */
async function readReference(url: string): Promise<{ title: string; text: string }> {
  // Redirects are followed by hand so every hop is checked against the same public-URL rule (no SSRF via 30x).
  let target = new URL(url);
  let res: Response | null = null;
  for (let hop = 0; hop < 5; hop++) {
    if (!isPublicWebUrl(target)) throw new Error('URL referensi (atau redirect-nya) bukan halaman web publik.');
    res = await fetch(target.toString(), {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GamerizCMS/1.0; +reference-reader)', Accept: 'text/html' },
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!loc) break;
    target = new URL(loc, target);
    res = null;
  }
  if (!res) throw new Error('Terlalu banyak redirect di URL referensi.');
  if (!res.ok) throw new Error(`Halaman referensi tidak bisa dibuka (HTTP ${res.status}).`);
  if (!(res.headers.get('content-type') ?? '').includes('html')) throw new Error('URL referensi bukan halaman HTML.');
  const length = Number(res.headers.get('content-length') ?? 0);
  if (length > MAX_PAGE_BYTES) throw new Error('Halaman referensi terlalu besar.');

  let title = '';
  let description = '';
  const blocks: string[] = [];
  let current = '';
  let skipDepth = 0;
  const flush = () => {
    const t = current.replace(/\s+/g, ' ').trim();
    if (t.length > 30 || /^#/.test(t)) blocks.push(t);
    current = '';
  };
  // HTMLRewriter is a streaming native parser, so this costs very little Worker CPU.
  const rewriter = new HTMLRewriter()
    .on('title', { text: (t) => { title += t.text; } })
    .on('meta[name="description"], meta[property="og:description"]', {
      element: (el) => { description ||= el.getAttribute('content') ?? ''; },
    })
    .on('script, style, nav, footer, header, aside, form, noscript', {
      element: (el) => {
        skipDepth++;
        el.onEndTag(() => { skipDepth--; });
      },
    })
    .on('h1, h2, h3', {
      element: (el) => {
        flush();
        current = '# ';
        el.onEndTag(flush);
      },
      text: (t) => { if (!skipDepth) current += t.text; },
    })
    .on('p, li, td, th, blockquote', {
      element: (el) => { el.onEndTag(flush); },
      text: (t) => { if (!skipDepth) current += t.text; },
    });
  await rewriter.transform(res).arrayBuffer();

  let text = [description && `Deskripsi: ${description}`, ...blocks].filter(Boolean).join('\n');
  if (text.length > MAX_REFERENCE_CHARS) text = text.slice(0, MAX_REFERENCE_CHARS) + '\n[dipotong]';
  if (text.length < 200) throw new Error('Isi halaman referensi tidak terbaca (mungkin butuh JavaScript atau diblokir).');
  return { title: title.replace(/\s+/g, ' ').trim(), text };
}

/** Workers AI text models answer in a few shapes depending on the model family. */
export function extractText(res: unknown): string {
  const r = res as Record<string, unknown>;
  if (typeof r?.response === 'string') return r.response;
  const choices = r?.choices as { message?: { content?: string } }[] | undefined;
  if (choices?.[0]?.message?.content) return choices[0].message.content;
  const output = r?.output as { type?: string; content?: { type?: string; text?: string }[] }[] | undefined;
  if (Array.isArray(output)) {
    return output
      .filter((o) => o.type === 'message')
      .flatMap((o) => o.content ?? [])
      .filter((c) => c.type === 'output_text' && c.text)
      .map((c) => c.text)
      .join('\n');
  }
  return '';
}

export async function generateWithWorkersAi(ctx: GenerateContext): Promise<{ output: ArticleOutput; usage: Usage; model: string }> {
  const { env, body, categories, chosen, siteName, today, send } = ctx;
  if (!env.AI) throw new Error('Binding Workers AI belum diatur (tambahkan "ai": { "binding": "AI" } di wrangler.jsonc).');
  const model = env.WORKERS_AI_MODEL || DEFAULT_WORKERS_AI_MODEL;
  const slugs = chosen ? [chosen.slug] : categories.map((c) => c.slug);

  const user = taskLines(body, chosen?.name ?? null, today);
  if (body.mode === 'url') {
    await send({ type: 'progress', message: 'Membaca artikel referensi…' });
    const ref = await readReference(body.input);
    user.push(
      `Artikel referensi: ${body.input}${ref.title ? ` (judul: ${ref.title})` : ''}`,
      'Ambil FAKTA dari teks referensi di bawah. Jangan menulis ulang artikel itu: buat artikel baru dengan sudut pandang dan struktur sendiri yang lebih bermanfaat bagi pembaca.',
      '<referensi>',
      ref.text,
      '</referensi>',
    );
  } else {
    user.push(
      `Kata kunci/topik: ${body.input.trim()}`,
      'Kamu tidak punya akses internet. Tulis berdasarkan pengetahuan umum yang stabil. Jangan menyebut harga, tarif, tanggal, atau angka yang mungkin sudah berubah kecuali kamu sangat yakin, dan masukkan semuanya ke bagian CHECK.',
    );
  }
  user.push('', sectionFormatInstructions(slugs));

  await send({ type: 'progress', message: `Menulis dengan Workers AI (${model.split('/').pop()})…` });
  let res: unknown;
  try {
    res = await env.AI.run(model as Parameters<Ai['run']>[0], {
      messages: [
        { role: 'system', content: editorialRules(siteName) },
        { role: 'user', content: user.join('\n') },
      ],
      max_tokens: 8192,
      temperature: 0.6,
    } as never);
  } catch (e) {
    const msg = String(e instanceof Error ? e.message : e);
    if (/neuron|daily|allocation|4006|quota|limit/i.test(msg)) {
      throw new Error('Kuota gratis Workers AI hari ini habis (10.000 neuron). Reset otomatis pukul 07:00 WIB.');
    }
    throw new Error(`Workers AI error: ${msg.slice(0, 250)}`);
  }

  const text = extractText(res);
  if (!text) throw new Error('Workers AI tidak mengembalikan teks. Coba lagi.');
  const output = parseSections(text, slugs, body.input);
  const u = (res as { usage?: { prompt_tokens?: number; completion_tokens?: number } }).usage;
  return { output, usage: { input_tokens: u?.prompt_tokens ?? 0, output_tokens: u?.completion_tokens ?? 0, web_searches: 0 }, model };
}
