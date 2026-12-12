// Ofertix · genera páginas estáticas de cada promoción y el sitemap.xml para Google.
// Lo corre la GitHub Action .github/workflows/seo.yml cada pocas horas (o a mano).
// Lee solo datos públicos con la clave "publishable" que ya está en js/config.js.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const repo = (process.env.GITHUB_REPOSITORY || 'gervipex/ofertix').split('/');
const SITE = (process.env.SITE_URL || `https://${repo[0].toLowerCase()}.github.io/${repo[1]}/`).replace(/\/?$/, '/');

const cfgTxt = fs.readFileSync(path.join(ROOT, 'js/config.js'), 'utf8');
const URL_ = (cfgTxt.match(/supabaseUrl:\s*'([^']+)'/) || [])[1];
const KEY = (cfgTxt.match(/supabaseKey:\s*'([^']+)'/) || [])[1];
if (!URL_ || !KEY || /TU-/.test(URL_ + KEY)) { console.log('Sin Supabase configurado; nada que generar.'); process.exit(0); }

// Mismas categorías que la tienda (js/common.js).
const common = fs.readFileSync(path.join(ROOT, 'js/common.js'), 'utf8');
const CATS = Object.fromEntries([...common.slice(common.indexOf('const CATS'), common.indexOf('];', common.indexOf('const CATS'))).matchAll(/\['(\w+)', '([^']+)'\]/g)].map(m => [m[1], m[2]]));

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = s => String(s || 'oferta').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'oferta';
const money = n => 'US$' + Number(n).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cop = (usd, r) => '$' + (Math.round(Number(usd) * r / 100) * 100).toLocaleString('es-CO');
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
const withTag = (url, tag) => { try { const u = new URL(url); if (tag && /(^|\.)amazon\.[a-z.]+$/i.test(u.hostname) && !u.searchParams.get('tag')) u.searchParams.set('tag', tag); return u.toString(); } catch { return url; } };
const SHIP = { prime: 'Envío gratis con Prime', gratis: 'Envío gratis', costo: 'Con costo de envío' };

async function get(q) {
  const r = await fetch(URL_ + '/rest/v1/' + q, { headers: { apikey: KEY, Accept: 'application/json' } });
  if (!r.ok) throw new Error(q + ' → ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}

const settings = (await get('settings?select=*&id=eq.1').catch(() => [{}]))[0] || {};
let rate = Number(settings.cop_rate) || 4000;
if (settings.cop_auto !== false) { try { const j = await (await fetch('https://open.er-api.com/v6/latest/USD')).json(); const r = Number(j?.rates?.COP); if (r > 1000 && r < 20000) rate = r; } catch { /* tasa fija */ } }
const showCop = settings.currency !== 'usd';

const base = 'id,title,link,code,price_was,price_now,category,expires_on,description,image_url,published_at';
let rows = null;
for (const extra of [',store,shipping,code_off,code_type', ',store,shipping', ',store', '']) {
  try { rows = await get('deals?select=' + base + extra + '&status=eq.pub&order=published_at.desc&limit=2000'); break; } catch (e) { if (!extra) throw e; }
}
const deals = rows.filter(d => !d.expires_on || d.expires_on >= today);

// Precio final si el código tiene descuento (igual que la tienda).
const final = d => {
  const now = d.price_now === null ? null : Number(d.price_now);
  if (now === null || !d.code || !(Number(d.code_off) > 0)) return { now, was: d.price_was > now ? Number(d.price_was) : null, withCode: false };
  const off = Number(d.code_off), fin = Math.max(0, Math.round((d.code_type === 'usd' ? now - off : now * (1 - Math.min(off, 100) / 100)) * 100) / 100);
  return { now: fin, was: d.price_was > now ? Number(d.price_was) : now, withCode: true };
};

const OUT = path.join(ROOT, 'p');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const pages = [];
for (const d of deals) {
  const s = slug(d.title) + '-' + String(d.id).slice(0, 8);
  const url = SITE + 'p/' + s + '/';
  const f = final(d), pct = f.now !== null && f.was > 0 && f.now < f.was ? Math.round((1 - f.now / f.was) * 100) : 0;
  const store = d.store || 'Amazon', cat = CATS[d.category] || 'Otros';
  const img = /^https:\/\//.test(d.image_url || '') ? d.image_url : SITE + 'assets/og.png';
  const priceTxt = f.now !== null ? (showCop ? cop(f.now, rate) + ' COP' : money(f.now)) : '';
  const descr = ((pct ? pct + '% de descuento' : 'Oferta') + (priceTxt ? ' · ' + priceTxt : '') + (d.code ? ' con el código ' + d.code : '') + ' en ' + store + '. ' + (d.description || '')).replace(/\s+/g, ' ').trim().slice(0, 158);
  const go = withTag(d.link, settings.affiliate_tag);
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: d.title, image: [img], description: (d.description || descr).slice(0, 5000), category: cat,
    brand: { '@type': 'Brand', name: store },
    ...(f.now !== null ? { offers: { '@type': 'Offer', url, price: f.now.toFixed(2), priceCurrency: 'USD', availability: 'https://schema.org/InStock', ...(d.expires_on ? { priceValidUntil: d.expires_on } : {}), seller: { '@type': 'Organization', name: store } } } : {}),
  };
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.title)}${pct ? ' -' + pct + '%' : ''} · Ofertix</title>
<meta name="description" content="${esc(descr)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="product"><meta property="og:site_name" content="Ofertix"><meta property="og:locale" content="es_CO">
<meta property="og:title" content="${esc(d.title)}${pct ? ' -' + pct + '%' : ''}"><meta property="og:description" content="${esc(descr)}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../../assets/icon.svg" type="image/svg+xml">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Ofertix', item: SITE }, { '@type': 'ListItem', position: 2, name: cat, item: SITE + '#ofertas' }, { '@type': 'ListItem', position: 3, name: d.title, item: url }] }).replace(/</g, '\\u003c')}</script>
<style>
:root{color-scheme:light dark;--bg:light-dark(#eef0f3,#0f0a16);--card:light-dark(#fff,#1d1428);--ink:light-dark(#151019,#f3edf8);--mute:light-dark(#5d5866,#b4a9c1);--line:light-dark(#dcdde2,#352a43)}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--ink)}
header{background:#241534;padding:12px 20px}header a{color:#fff;text-decoration:none;font:700 22px system-ui;display:inline-flex;gap:8px;align-items:center}
main{max-width:1000px;margin:24px auto;padding:0 16px}
.card{background:var(--card);border-radius:22px;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);box-shadow:0 10px 30px #0002}
.pic{position:relative;display:grid;place-items:center;padding:28px;background:radial-gradient(circle at 30% 20%,#5b2d8c,#241534 70%);min-height:360px}
.pic img{max-width:100%;max-height:380px;border-radius:16px;background:#fff;box-shadow:0 20px 40px #0006}
.off{position:absolute;top:16px;left:16px;background:#e8293f;color:#fff;font-weight:800;padding:6px 12px;border-radius:999px}
.info{padding:24px;display:grid;gap:12px;align-content:start}.cat{color:var(--mute);font-size:14px}
h1{margin:0;font-size:clamp(22px,3vw,30px);line-height:1.15}
.price{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}.now{font-size:30px;font-weight:800}.was{color:var(--mute);text-decoration:line-through}.usd{color:var(--mute);font-size:14px}
.tag{display:inline-block;background:#0a7d431f;color:#0a7d43;font-weight:700;font-size:13px;padding:3px 10px;border-radius:999px}
.code{display:flex;border:2px dashed #e8293f;border-radius:12px;overflow:hidden}.code code{flex:1;padding:12px;font-size:18px;font-weight:700}.code button{border:0;background:#ffe14d;font-weight:700;padding:0 16px;cursor:pointer}
.go{display:block;text-align:center;background:#e8293f;color:#fff;font-weight:800;padding:15px;border-radius:999px;text-decoration:none}
.more{display:block;text-align:center;color:inherit;border:1px solid var(--line);padding:12px;border-radius:999px;text-decoration:none;font-weight:600}
.desc{white-space:pre-line;border-top:1px solid var(--line);padding-top:12px}
small.note{color:var(--mute)}
@media(max-width:760px){.card{grid-template-columns:1fr}.pic{min-height:0;padding:18px}.pic img{max-height:260px}}
</style>
</head>
<body>
<header><a href="../../">🏷️ Ofertix</a></header>
<main>
<article class="card">
<div class="pic"><img src="${esc(img)}" alt="${esc(d.title)}">${pct ? `<span class="off">${pct > 50 ? '🔥 ' : ''}-${pct}%</span>` : ''}</div>
<div class="info">
<span class="cat">${esc(store)} · ${esc(cat)}</span>
<h1>${esc(d.title)}</h1>
${f.now !== null ? `<div class="price"><span class="now">${showCop ? cop(f.now, rate) + ' <small>COP</small>' : money(f.now)}</span>${f.withCode ? '<span class="tag">con el código</span>' : ''}${f.was ? `<span class="was">${showCop ? cop(f.was, rate) : money(f.was)}</span>` : ''}${showCop ? `<span class="usd">≈ ${money(f.now)}</span>` : ''}</div>` : ''}
${SHIP[d.shipping] ? `<span class="tag">🚚 ${SHIP[d.shipping]}</span>` : ''}
${d.code ? `<div class="code"><code>${esc(d.code)}</code><button type="button" onclick="navigator.clipboard&&navigator.clipboard.writeText('${esc(d.code)}');this.textContent='¡Copiado!'">Copiar código</button></div>` : ''}
<a class="go" href="${esc(go)}" target="_blank" rel="noopener sponsored nofollow">Ir a la promoción ↗</a>
<a class="more" href="../../#p-${esc(d.id)}">Ver en Ofertix: me gusta, comentarios y más ofertas</a>
${d.description ? `<div class="desc"><b>Descripción</b>\n${esc(d.description)}</div>` : ''}
<small class="note">Precio sujeto a cambios. Como afiliados podemos recibir una comisión por compras que califiquen.</small>
</div>
</article>
</main>
</body>
</html>
`;
  fs.mkdirSync(path.join(OUT, s), { recursive: true });
  fs.writeFileSync(path.join(OUT, s, 'index.html'), html);
  pages.push({ url, lastmod: (d.updated_at || d.published_at || new Date().toISOString()).slice(0, 10), img });
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
<url><loc>${SITE}</loc><lastmod>${today}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>
${pages.map(p => `<url><loc>${p.url}</loc><lastmod>${p.lastmod}</lastmod><changefreq>daily</changefreq><priority>0.8</priority><image:image><image:loc>${esc(p.img)}</image:loc></image:image></url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml);
console.log('Generadas', pages.length, 'páginas de promociones y sitemap.xml para', SITE);
