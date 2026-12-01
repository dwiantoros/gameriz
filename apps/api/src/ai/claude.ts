// Optional paid provider: Claude (Anthropic API). Only offered when the ANTHROPIC_API_KEY secret is set.
// Better writing, and real research: web search for keyword mode, web fetch (on Anthropic's servers) for URL mode.
import Anthropic from '@anthropic-ai/sdk';
import { editorialRules, taskLines, type ArticleOutput, type GenerateContext, type Usage } from './common';

export const CLAUDE_MODEL = 'claude-opus-5-5';

function submitTool(categorySlugs: string[]): Anthropic.Beta.BetaTool {
  const str = (description: string) => ({ type: 'string' as const, description });
  return {
    name: 'submit_article',
    description: 'Kirim draf artikel final. Panggil tepat satu kali setelah riset dan penulisan selesai.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: [
        'title', 'slug', 'excerpt', 'key_points', 'meta_title', 'meta_description', 'focus_keyword', 'tags',
        'category_slug', 'content_html', 'sources', 'instagram_caption', 'video_script', 'hashtags', 'fact_check_notes',
      ],
      properties: {
        title: str('Judul artikel, maksimal 70 karakter, jelas dan tidak clickbait.'),
        slug: str('Slug URL huruf kecil dengan tanda minus, 3-8 kata.'),
        excerpt: str('Ringkasan 1-2 kalimat (maks 200 karakter).'),
        key_points: { type: 'array', items: { type: 'string' }, description: '2-5 poin penting: kalimat jawaban langsung yang bisa dikutip apa adanya.' },
        meta_title: str('Judul SEO maksimal 60 karakter, memuat kata kunci fokus.'),
        meta_description: str('Meta description 120-155 karakter.'),
        focus_keyword: str('Kata kunci fokus utama.'),
        tags: { type: 'array', items: { type: 'string' }, description: '3-6 tag pendek huruf kecil.' },
        category_slug: { type: 'string', enum: categorySlugs, description: 'Kanal yang paling cocok.' },
        content_html: str('Isi artikel dalam HTML: hanya <p>, <h2>, <h3>, <ul>, <ol>, <li>, <strong>, <em>, <blockquote>, <table>, <thead>, <tbody>, <tr>, <th>, <td>, <a href>. Tanpa <h1>, tanpa gambar, tanpa style.'),
        sources: {
          type: 'array',
          description: 'Semua sumber yang dipakai, terutama sumber resmi.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['label', 'url'],
            properties: { label: str('Nama sumber/instansi'), url: str('URL lengkap https://') },
          },
        },
        instagram_caption: str('Caption Instagram 2-4 kalimat dengan ajakan baca lengkap di situs.'),
        video_script: str('Naskah video vertikal 45-60 detik (TikTok/Reels/Shorts), bahasa lisan.'),
        hashtags: str('5-8 hashtag dipisah spasi.'),
        fact_check_notes: str('Catatan untuk editor: klaim, angka, atau tanggal yang perlu dicek ulang. Kosongkan jika tidak ada.'),
      },
    },
  } as Anthropic.Beta.BetaTool;
}

export async function generateWithClaude(ctx: GenerateContext): Promise<{ output: ArticleOutput; usage: Usage; model: string }> {
  const { env, body, categories, chosen, siteName, today, send } = ctx;
  if (!env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY belum diatur.');
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2 });

  const tools: Anthropic.Beta.BetaToolUnion[] = [submitTool(chosen ? [chosen.slug] : categories.map((x) => x.slug))];
  if (body.mode === 'url') tools.unshift({ type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 3 } as Anthropic.Beta.BetaToolUnion);
  if (body.mode === 'url' || body.web_search !== false) {
    tools.unshift({
      type: 'web_search_20260209',
      name: 'web_search',
      max_uses: 6,
      user_location: { type: 'approximate', country: 'ID', timezone: 'Asia/Jakarta' },
    } as Anthropic.Beta.BetaToolUnion);
  }

  const lines = taskLines(body, chosen?.name ?? null, today);
  if (body.mode === 'url') {
    lines.push(
      `Artikel referensi: ${body.input.trim()}`,
      'Baca artikel referensi itu dengan web_fetch untuk mengambil faktanya. Jangan menulis ulang artikel tersebut: buat artikel baru dengan sudut pandang dan struktur sendiri. Verifikasi atau lengkapi fakta dengan web_search bila perlu. Cantumkan artikel referensi di sources.',
    );
  } else {
    lines.push(
      `Kata kunci/topik: ${body.input.trim()}`,
      body.web_search === false
        ? 'Tulis berdasarkan pengetahuan umum yang stabil. Jangan menyebut angka, harga, atau tanggal spesifik yang mungkin berubah; catat hal yang perlu dicek di fact_check_notes.'
        : 'Riset dulu dengan web_search (utamakan sumber resmi dan terbaru), lalu tulis artikel yang menjawab maksud pencarian kata kunci tersebut.',
    );
  }
  const system = `${editorialRules(siteName)}\n\nSetelah selesai, panggil tool submit_article tepat satu kali dengan seluruh hasil.`;
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: lines.join('\n') }];

  const usage: Usage = { input_tokens: 0, output_tokens: 0, web_searches: 0 };
  await send({ type: 'progress', message: body.mode === 'url' ? 'Claude membaca referensi…' : 'Claude riset sumber…' });
  try {
    // Server tools can pause a long turn (stop_reason "pause_turn"); continue it a few times at most.
    for (let turn = 0; turn < 4; turn++) {
      const res = await client.beta.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'high' },
        system,
        tools,
        messages,
      });
      usage.input_tokens += res.usage.input_tokens;
      usage.output_tokens += res.usage.output_tokens;
      usage.web_searches += res.usage.server_tool_use?.web_search_requests ?? 0;

      if (res.stop_reason === 'refusal') throw new Error('Model menolak permintaan ini. Coba ubah topik atau arahan.');
      const call = res.content.find((x): x is Anthropic.Beta.BetaToolUseBlock => x.type === 'tool_use' && x.name === 'submit_article');
      if (call) return { output: call.input as ArticleOutput, usage, model: res.model };
      if (res.stop_reason === 'max_tokens') throw new Error('Artikel terlalu panjang dan terpotong. Pilih panjang "pendek" atau "sedang".');
      messages.push({ role: 'assistant', content: res.content });
      if (res.stop_reason === 'pause_turn') {
        await send({ type: 'progress', message: 'Masih riset…' });
      } else {
        messages.push({ role: 'user', content: 'Lanjutkan dan kirim hasil akhirnya dengan tool submit_article.' });
      }
    }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('API key Anthropic tidak valid.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Batas rate Anthropic tercapai. Coba lagi beberapa menit lagi.');
    if (e instanceof Anthropic.APIError) throw new Error(`Anthropic API error ${e.status ?? ''}: ${e.message}`.slice(0, 300));
    throw e;
  }
  throw new Error('AI tidak mengirim hasil artikel. Coba lagi.');
}
