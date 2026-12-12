// Ofertix · product-info
// Lee título, foto y precios de un link de Amazon para llenar el formulario del panel.
// Solo responde a usuarios con sesión iniciada en el panel. Solo visita dominios de Amazon.
// Amazon a veces muestra un captcha a los servidores; en ese caso responde ok:false y el panel deja los campos para llenar a mano.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const AMZ = /(^|\.)amazon\.[a-z.]+$|(^|\.)amzn\.(to|eu|asia)$|^a\.co$/i;

const dec = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const num = (s?: string | null) => {
  if (!s) return null;
  const m = s.replace(/[^\d.,]/g, '');
  if (!m) return null;
  // 1,234.56 o 1.234,56
  const n = /,\d{2}$/.test(m) ? Number(m.replace(/\./g, '').replace(',', '.')) : Number(m.replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);

  // Solo el equipo del panel.
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || '', { global: { headers: { Authorization: 'Bearer ' + token } } });
  const { data: u } = await sb.auth.getUser(token);
  if (!u?.user) return json({ ok: false, error: 'auth' }, 401);
  const { data: staff } = await sb.rpc('is_staff');
  if (!staff) return json({ ok: false, error: 'auth' }, 403);

  let url = '';
  try { url = String((await req.json()).url || ''); } catch { /* vacío */ }
  let target: URL;
  try { target = new URL(url); } catch { return json({ ok: false, error: 'url' }, 400); }
  if (target.protocol !== 'https:' || !AMZ.test(target.hostname)) return json({ ok: false, error: 'host' }, 400);

  let html = '', finalUrl = url;
  try {
    const r = await fetch(target, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
        'Accept-Language': 'es-CO,es;q=0.9,en;q=0.8',
        'Accept': 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(8000),
    });
    finalUrl = r.url;
    if (!AMZ.test(new URL(finalUrl).hostname)) return json({ ok: false, error: 'host' });
    html = (await r.text()).slice(0, 2_500_000);
  } catch { return json({ ok: false, error: 'fetch' }); }

  if (/captcha|robot check|api-services-support@amazon/i.test(html.slice(0, 20000)) && !/id="productTitle"/.test(html)) return json({ ok: false, error: 'captcha', url: finalUrl });

  const pick = (re: RegExp) => { const m = html.match(re); return m ? dec(m[1]) : ''; };
  const title = pick(/id="productTitle"[^>]*>([\s\S]*?)<\/span>/) || pick(/<meta[^>]+name="title"[^>]+content="([^"]+)"/) || pick(/<title>([\s\S]*?)<\/title>/).replace(/^Amazon\.[a-z.]+\s*:\s*/i, '').replace(/\s*:\s*[^:]*$/, '');
  const image = pick(/data-old-hires="(https:[^"]+)"/) || pick(/"hiRes":"(https:[^"]+)"/) || pick(/"large":"(https:[^"]+)"/) || pick(/<meta[^>]+property="og:image"[^>]+content="(https:[^"]+)"/);
  const area = html.match(/id="(?:corePriceDisplay_desktop_feature_div|corePrice_feature_div|apex_desktop)"[\s\S]{0,20000}/)?.[0] || html;
  const now = num(area.match(/class="a-price[^"]*priceToPay[^"]*"[\s\S]{0,400}?class="a-offscreen">([^<]+)</)?.[1]) ?? num(area.match(/class="a-offscreen">([^<]+)</)?.[1]);
  const was = num(area.match(/class="a-price a-text-price"[^>]*data-a-strike="true"[\s\S]{0,300}?class="a-offscreen">([^<]+)</)?.[1]) ?? num(area.match(/basisPrice[\s\S]{0,400}?class="a-offscreen">([^<]+)</)?.[1]);
  const asin = (finalUrl.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i)?.[1] || pick(/name="ASIN" value="([A-Z0-9]{10})"/)).toUpperCase();

  if (!title && !image && !now) return json({ ok: false, error: 'parse', url: finalUrl });
  return json({ ok: true, url: finalUrl, asin, title: title.slice(0, 200), image, price_now: now, price_was: was && now && was > now ? was : null });
});
