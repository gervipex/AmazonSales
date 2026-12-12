// Ofertix · product-info
// Lee una página de producto u oferta (Amazon, ofertu.co u otra) y devuelve título, foto, precios,
// moneda, código, tienda y envío para llenar el formulario del panel.
// - Solo responde a personas del equipo con sesión iniciada en el panel.
// - Orden: lector rápido de Amazon / ofertu → metadatos estándar (og:, JSON-LD) → Claude (si hay ANTHROPIC_API_KEY).
// - Si la página bloquea la lectura, responde ok:false con error "blocked" y el panel deja los campos a mano.
import Anthropic from 'npm:@anthropic-ai/sdk@1';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const AMZ = /(^|\.)amazon\.[a-z.]+$|(^|\.)amzn\.(to|eu|asia)$|^a\.co$/i;
const OFZ = /(^|\.)ofertu\.co$/i;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const STORES = ['Amazon', 'Mercado Libre', 'Walmart', 'AliExpress', 'SHEIN', 'Temu', 'Falabella', 'Éxito', 'Alkosto', 'eBay'];

export type Info = {
  ok: boolean; source?: string; url?: string; error?: string;
  title?: string; image?: string; price_now?: number | null; price_was?: number | null; currency?: string;
  pct?: number | null; code?: string; code_included?: boolean; store?: string; shipping?: string; asin?: string;
};

const ENT: Record<string, string> = { aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', uuml: 'ü', ordm: 'º', deg: '°', reg: '®', trade: '™', copy: '©' };
export const dec = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENT[n] ?? m).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#x27;/gi, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
// "1,234.56" (USD) o "1.234,56" / "455.104" (pesos) → número
export const num = (s?: string | number | null, cop = false) => {
  if (s === null || s === undefined || s === '') return null;
  if (typeof s === 'number') return Number.isFinite(s) && s > 0 ? s : null;
  const m = String(s).replace(/[^\d.,]/g, '');
  if (!m) return null;
  let n: number;
  if (cop || /^\d{1,3}(\.\d{3})+$/.test(m)) n = Number(m.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'));
  else if (/,\d{1,2}$/.test(m)) n = Number(m.replace(/\./g, '').replace(',', '.'));
  else n = Number(m.replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
};
const meta = (html: string, p: string) => {
  const m = html.match(new RegExp('<meta[^>]+(?:property|name|itemprop)=["\']' + p + '["\'][^>]*content=["\']([^"\']*)', 'i')) ||
    html.match(new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name|itemprop)=["\']' + p + '["\']', 'i'));
  return m ? dec(m[1]) : '';
};
const pageText = (html: string) => dec(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>/gi, ' ').replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '));
const storeName = (s: string) => STORES.find(x => s.toLowerCase().includes(x.toLowerCase())) || '';
const absUrl = (u: string, base: string) => { try { const x = new URL(u, base); return x.protocol === 'https:' ? x.toString() : ''; } catch { return ''; } };

// ---------- ofertu.co ----------
export function parseOfertu(html: string): Info {
  const text = pageText(html);
  const title = meta(html, 'og:title') || dec((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '').replace(/<[^>]+>/g, '');
  const image = meta(html, 'og:image');
  const pm = text.match(/(\d{1,3}(?:[.,]\d+)?)\s*%\s*off/i);
  const at = pm ? text.indexOf(pm[0]) : 0;
  const zone = text.slice(Math.max(0, at - 400), at + 400);
  const prices = [...zone.matchAll(/\$\s?(\d{1,3}(?:\.\d{3})+|\d{4,})/g)].map(m => num(m[1], true)).filter((n): n is number => !!n);
  let was: number | null = null, now: number | null = null;
  if (prices.length >= 2) { was = Math.max(prices[0], prices[1]); now = Math.min(prices[0], prices[1]); } else if (prices.length === 1) now = prices[0];
  const code = (text.match(/\b([A-Z0-9]{4,20})\s+Click para copiar/i) || text.match(/c[óo]digo[:\s]+([A-Z0-9]{4,20})\b/) || [])[1] || '';
  const st = (text.match(/Disponible en\s+([^\n]{2,40})/i) || [])[1] || '';
  return {
    ok: !!(title || now), source: 'ofertu', title: title.slice(0, 200), image: /^https:/.test(image) ? image : '',
    price_now: now, price_was: was && now && was > now ? was : null, currency: 'COP',
    pct: pm ? Number(pm[1].replace(',', '.')) : null, code: code.toUpperCase(), code_included: !!code,
    store: storeName(st) || (st ? 'Amazon' : ''), shipping: /env[íi]o gratis/i.test(zone + ' ' + text.slice(0, 6000)) ? 'gratis' : '',
  };
}

// ---------- Amazon ----------
export function parseAmazon(html: string, finalUrl: string): Info {
  const pick = (re: RegExp) => { const m = html.match(re); return m ? dec(m[1]) : ''; };
  const title = pick(/id="productTitle"[^>]*>([\s\S]*?)<\/span>/) || meta(html, 'title') || pick(/<title>([\s\S]*?)<\/title>/).replace(/^Amazon\.[a-z.]+\s*:\s*/i, '').replace(/\s*:\s*[^:]*$/, '');
  const image = pick(/data-old-hires="(https:[^"]+)"/) || pick(/"hiRes":"(https:[^"]+)"/) || pick(/"large":"(https:[^"]+)"/) || meta(html, 'og:image');
  const area = html.match(/id="(?:corePriceDisplay_desktop_feature_div|corePrice_feature_div|apex_desktop)"[\s\S]{0,20000}/)?.[0] || html;
  const now = num(area.match(/class="a-price[^"]*priceToPay[^"]*"[\s\S]{0,400}?class="a-offscreen">([^<]+)</)?.[1]) ?? num(area.match(/class="a-offscreen">([^<]+)</)?.[1]);
  const was = num(area.match(/class="a-price a-text-price"[^>]*data-a-strike="true"[\s\S]{0,300}?class="a-offscreen">([^<]+)</)?.[1]) ?? num(area.match(/basisPrice[\s\S]{0,400}?class="a-offscreen">([^<]+)</)?.[1]);
  const cur = (area.match(/class="a-offscreen">\s*(COP|US\$|\$)/)?.[1] || '').startsWith('COP') ? 'COP' : 'USD';
  const asin = (finalUrl.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i)?.[1] || pick(/name="ASIN" value="([A-Z0-9]{10})"/)).toUpperCase();
  return { ok: !!(title || image || now), source: 'amazon', title: title.slice(0, 200), image, price_now: now, price_was: was && now && was > now ? was : null, currency: cur, store: 'Amazon', asin };
}

// ---------- Cualquier página: metadatos estándar ----------
export function parseGeneric(html: string, url: string): Info {
  const out: Info = { ok: false, source: 'meta' };
  // JSON-LD Product / Offer
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown; try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const stack: unknown[] = [data];
    while (stack.length) {
      const o = stack.pop() as Record<string, unknown>;
      if (!o || typeof o !== 'object') continue;
      if (Array.isArray(o)) { stack.push(...o); continue; }
      if (o['@graph']) stack.push(o['@graph']);
      const t = String(o['@type'] || '');
      if (/Product/i.test(t)) {
        out.title ||= dec(String(o.name || ''));
        const img = Array.isArray(o.image) ? o.image[0] : (o.image as Record<string, unknown>)?.url || o.image;
        if (!out.image && typeof img === 'string') out.image = absUrl(img, url);
        const br = o.brand as Record<string, unknown> | undefined; void br;
        let offers = o.offers as Record<string, unknown> | Record<string, unknown>[] | undefined;
        if (Array.isArray(offers)) offers = offers[0];
        if (offers) {
          const p = offers.price ?? offers.lowPrice ?? (offers.priceSpecification as Record<string, unknown>)?.price;
          out.price_now ??= num(p as string);
          out.currency ||= String(offers.priceCurrency || (offers.priceSpecification as Record<string, unknown>)?.priceCurrency || '').toUpperCase();
          const seller = offers.seller as Record<string, unknown> | undefined;
          if (seller?.name) out.store ||= storeName(String(seller.name));
        }
      }
    }
  }
  out.title ||= meta(html, 'og:title') || meta(html, 'twitter:title') || dec((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '');
  out.image ||= absUrl(meta(html, 'og:image') || meta(html, 'og:image:secure_url') || meta(html, 'twitter:image'), url);
  out.price_now ??= num(meta(html, 'product:price:amount') || meta(html, 'og:price:amount') || meta(html, 'price'));
  out.currency ||= (meta(html, 'product:price:currency') || meta(html, 'og:price:currency') || meta(html, 'priceCurrency')).toUpperCase();
  out.title = (out.title || '').slice(0, 200);
  out.ok = !!(out.title || out.price_now);
  return out;
}

// ---------- Claude: cuando los metadatos no traen el precio ----------
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'image_url', 'price_now', 'price_was', 'currency', 'discount_code', 'code_included', 'store', 'shipping'],
  properties: {
    title: { type: 'string', description: 'Nombre del producto, sin la tienda ni textos de marketing' },
    image_url: { type: 'string', description: 'URL https de la foto principal del producto, elegida de la lista dada; vacío si no hay' },
    price_now: { type: 'number', description: 'Precio de oferta actual (el que paga el cliente). 0 si no aparece' },
    price_was: { type: 'number', description: 'Precio antes / precio normal tachado. 0 si no aparece' },
    currency: { type: 'string', enum: ['USD', 'COP', 'MXN', 'EUR', 'OTRA', ''] },
    discount_code: { type: 'string', description: 'Código o cupón de descuento; vacío si no hay' },
    code_included: { type: 'boolean', description: 'true si el precio de oferta ya tiene aplicado el código' },
    store: { type: 'string', description: 'Tienda donde se compra (Amazon, Mercado Libre, Walmart...). Vacío si no se sabe' },
    shipping: { type: 'string', enum: ['', 'prime', 'gratis', 'costo'], description: "'prime' envío gratis con Prime, 'gratis' envío gratis, 'costo' con costo, '' no dice" },
  },
};
async function askClaude(html: string, url: string, hint: Info): Promise<Info | null> {
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return null;
  const imgs = [...new Set([hint.image || '', ...[...html.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)].map(m => absUrl(m[1], url))].filter(Boolean))].slice(0, 25);
  const text = pageText(html).slice(0, 14000);
  const client = new Anthropic({ apiKey: key });
  const res = await client.messages.create({
    model: 'claude-haiku-5-5',
    max_tokens: 2000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{
      role: 'user',
      content: 'Extrae los datos de la oferta principal de esta página de producto/ofertas. Ignora productos relacionados o recomendados. ' +
        'Los precios en pesos colombianos usan punto como separador de miles ("$ 96.906" = 96906 COP). Devuelve los números sin separadores.\n\n' +
        'URL: ' + url + '\nTítulo detectado: ' + (hint.title || '') + '\nImágenes candidatas:\n' + imgs.join('\n') + '\n\nTexto de la página:\n' + text,
    }],
  });
  if (res.stop_reason === 'refusal') return null;
  const block = res.content.find(b => b.type === 'text');
  if (!block || block.type !== 'text') return null;
  let d: Record<string, unknown>; try { d = JSON.parse(block.text); } catch { return null; }
  const cur = String(d.currency || '');
  return {
    ok: true, source: 'claude', title: String(d.title || '').slice(0, 200), image: imgs.includes(String(d.image_url)) || /^https:/.test(String(d.image_url)) ? String(d.image_url) : '',
    price_now: Number(d.price_now) > 0 ? Number(d.price_now) : null, price_was: Number(d.price_was) > 0 ? Number(d.price_was) : null,
    currency: cur === 'OTRA' ? '' : cur, code: String(d.discount_code || '').toUpperCase().replace(/\s+/g, '').slice(0, 40), code_included: !!d.code_included,
    store: storeName(String(d.store || '')) || String(d.store || '').slice(0, 40), shipping: ['prime', 'gratis', 'costo'].includes(String(d.shipping)) ? String(d.shipping) : '',
  };
}

// No visitar direcciones internas.
const privateHost = (h: string) => /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|\[.*\])$/i.test(h) || /^(10|127|169\.254|192\.168)\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^\d+$/.test(h);

async function getPage(u: URL) {
  const r = await fetch(u, { redirect: 'follow', headers: { 'User-Agent': UA, 'Accept-Language': 'es-CO,es;q=0.9,en;q=0.8', Accept: 'text/html,application/xhtml+xml' }, signal: AbortSignal.timeout(9000) });
  const html = (await r.text()).slice(0, 2_500_000);
  return { status: r.status, url: r.url || u.toString(), html };
}
const merge = (a: Info, b: Info | null): Info => {
  if (!b) return a;
  const o: Info = { ...a };
  for (const k of Object.keys(b) as (keyof Info)[]) { const v = b[k]; if (v !== undefined && v !== null && v !== '' && (o[k] === undefined || o[k] === null || o[k] === '')) (o as Record<string, unknown>)[k] = v; }
  o.ok = !!(o.title || o.price_now); o.source = [a.source, b.source].filter(Boolean).join('+');
  return o;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);

  // Solo el equipo del panel.
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const base = Deno.env.get('SUPABASE_URL') || '';
  const key = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || '';
  const h = { apikey: key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const who = token ? await fetch(base + '/auth/v1/user', { headers: h }).catch(() => null) : null;
  if (!who || !who.ok) return json({ ok: false, error: 'auth' }, 401);
  const staff = await fetch(base + '/rest/v1/rpc/is_staff', { method: 'POST', headers: h, body: '{}' }).then(r => r.ok ? r.json() : false).catch(() => false);
  if (staff !== true) return json({ ok: false, error: 'auth' }, 403);

  let url = '';
  try { url = String((await req.json()).url || ''); } catch { /* vacío */ }
  let target: URL;
  try { target = new URL(url); } catch { return json({ ok: false, error: 'url' }, 400); }
  if (target.protocol !== 'https:' || privateHost(target.hostname)) return json({ ok: false, error: 'url' }, 400);

  let page;
  try { page = await getPage(target); } catch { return json({ ok: false, error: 'fetch' }); }
  let host = target.hostname; try { host = new URL(page.url).hostname; } catch { /* igual */ }
  if (privateHost(host)) return json({ ok: false, error: 'url' }, 400);
  const blocked = page.status === 403 || page.status === 429 || page.status === 503 || /captcha|robot check|access denied|are you a human|cf-chl|just a moment/i.test(page.html.slice(0, 30000));

  let info: Info;
  if (AMZ.test(host)) info = parseAmazon(page.html, page.url);
  else if (OFZ.test(host)) info = parseOfertu(page.html);
  else info = parseGeneric(page.html, page.url);
  if (blocked && !info.title && !info.price_now) return json({ ok: false, error: 'blocked', url: page.url });

  if (!info.price_now || !info.title) {
    try { info = merge(info, await askClaude(page.html, page.url, info)); } catch (e) { console.error('claude', e); }
  }
  info.url = page.url;
  if (!info.ok) info.error = blocked ? 'blocked' : 'parse';
  return json(info);
});
