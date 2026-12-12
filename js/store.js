// Tienda pública: muestra las promociones publicadas y recibe envíos de visitantes.
{
const { getSettings, copRate, cop } = window.CZ;
const { db, ready, CATS, catName, esc, safeUrl, money, pct, live, expTxt, pic, withTag, toast, $, formHTML, readForm, humanError } = window.CZ;
let deals = [], settings = { site: 'Ofertix', tagline: '', require_review: true, show_prices: false, affiliate_tag: '' };
let cat = 'all', RATE = null;
// Filtros del menú lateral.
let fStore = '', fOff = 0, fCode = '', fExp = '', fShip = '';
const shipTxt = window.CZ.shipTxt;
const shipBadge = d => d.shipping && d.shipping !== 'costo' ? '<span class="ship">🚚 ' + shipTxt(d.shipping) + '</span>' : (d.shipping === 'costo' ? '<span class="ship cost">📦 Con costo de envío</span>' : '');
const STORES = { amazon: 'Amazon', amzn: 'Amazon', 'a.co': 'Amazon', mercadolibre: 'Mercado Libre', walmart: 'Walmart', ebay: 'eBay', aliexpress: 'AliExpress', shein: 'SHEIN', temu: 'Temu', falabella: 'Falabella', exito: 'Éxito', alkosto: 'Alkosto', ktronix: 'Ktronix', linio: 'Linio', bestbuy: 'Best Buy', target: 'Target', nike: 'Nike', adidas: 'Adidas', homecenter: 'Homecenter', rappi: 'Rappi' };
const storeOf = d => {
  if (d.store && d.store.trim()) return d.store.trim();
  let h = ''; try { h = new URL(d.link).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { return 'Amazon'; }
  if (h === 'a.co' || h === 'amzn.to') return 'Amazon';
  const k = Object.keys(STORES).find(k => h === k || h.startsWith(k + '.') || h.includes('.' + k + '.'));
  if (k) return STORES[k];
  const parts = h.split('.'); const base = parts.length > 2 && parts[parts.length - 2].length <= 3 ? parts[parts.length - 3] : parts[parts.length - 2] || h;
  return 'Amazon'; // la página es de ofertas de Amazon: si el link no es de otra tienda conocida, se toma como Amazon
};
let stats = {}, mine = new Set(), recent = [], openId = null;
const st = id => stats[id] || (stats[id] = { likes: 0, ok: 0, ko: 0, clicks: 0, comments: 0 });
// Cada navegador tiene un identificador al azar para recordar sus "me gusta" (no es una cuenta).
const CID = (() => {
  let c = ''; try { c = localStorage.getItem('ofx-cid') || ''; } catch (e) {}
  if (!/^[0-9a-f-]{36}$/.test(c)) {
    c = crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, x => { const r = Math.random() * 16 | 0; return (x === 'x' ? r : (r & 3 | 8)).toString(16); });
    try { localStorage.setItem('ofx-cid', c); } catch (e) {}
  }
  return c;
})();
const has = (id, k) => mine.has(id + ':' + k);
const ago = t => {
  const m = Math.max(0, Math.round((Date.now() - new Date(t)) / 6e4));
  if (m < 1) return 'ahora'; if (m < 60) return 'hace ' + m + ' min';
  const h = Math.round(m / 60); if (h < 24) return 'hace ' + h + ' h';
  const d = Math.round(h / 24); return d < 30 ? 'hace ' + d + (d === 1 ? ' día' : ' días') : new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
};
const score = d => { const x = st(d.id); return x.likes * 3 + x.comments * 4 + x.ok * 2 + x.clicks; };
const IC = {
  heart: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.7 4.5c2.1 0 3.6 1.1 5.3 3 1.7-1.9 3.2-3 5.3-3 3.7 0 5.8 3.8 4.3 7.2C19.5 16.4 12 21 12 21z"/></svg>',
  chat: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  share: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.6 6.8-4M8.6 13.4l6.8 4"/></svg>'
};

// Sin Supabase conectado, la página muestra estas promociones de ejemplo para ver el diseño.
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const DEMO = [
  { id: 'd1', title: 'Audífonos inalámbricos con cancelación de ruido', link: 'https://www.amazon.com/', code: 'SONIDO15', price_was: 89.99, price_now: 54.99, category: 'tec', expires_on: day(2), description: 'Hasta 30 horas de batería.', image_url: '', shipping: 'prime', published_at: '6' },
  { id: 'd2', title: 'Cafetera de goteo programable 12 tazas', link: 'https://www.amazon.com/', code: '', price_was: 59.99, price_now: 39.99, category: 'hogar', expires_on: day(9), description: '', image_url: '', shipping: 'gratis', published_at: '5' },
  { id: 'd3', title: 'Set de mancuernas ajustables 2 a 10 kg', link: 'https://www.amazon.com/', code: 'FIT20', code_off: 20, code_type: 'pct', price_was: 120, price_now: 96, category: 'dep', expires_on: null, description: 'Aplica el código al pagar.', image_url: '', published_at: '4' },
  { id: 'd4', title: 'Bloques de construcción 500 piezas', link: 'https://www.amazon.com/', code: '', price_was: 34.99, price_now: 15.99, category: 'jug', expires_on: day(1), description: '', image_url: '', published_at: '3' },
  { id: 'd5', title: 'Kit de cuidado facial con sérum y crema', link: 'https://www.amazon.com/', code: 'PIEL10', price_was: 42, price_now: 29.9, category: 'belleza', expires_on: day(14), description: '', image_url: '', published_at: '2' },
  { id: 'd6', title: 'Chaqueta impermeable unisex', link: 'https://www.amazon.com/', code: '', price_was: 75, price_now: 45, category: 'moda', expires_on: null, description: 'Varias tallas.', image_url: '', published_at: '1' }
];
if (!ready) {
  deals = DEMO.map(window.CZ.withCode);
  settings.show_prices = true; settings.currency = 'cop'; settings.cop_auto = true; settings.cop_rate = 4000;
  const n = document.createElement('div');
  n.className = 'demo';
  n.innerHTML = '<div class="wrap">Modo demostración: estas promociones son ejemplos. Conecta Supabase en <b>js/config.js</b> (ver README) para publicar las tuyas.</div>';
  document.body.prepend(n);
  [[23, 9, 1, 140, 2], [8, 0, 0, 61, 1], [15, 6, 0, 98, 1], [4, 0, 0, 30, 0], [11, 4, 2, 72, 0], [6, 0, 0, 25, 0]].forEach((a, i) => { stats['d' + (i + 1)] = { likes: a[0], ok: a[1], ko: a[2], clicks: a[3], comments: a[4] }; });
  recent = [
    { id: 'c1', deal_id: 'd1', name: 'Laura', body: '¡Me funcionó el código! Llegaron en 3 días.', created_at: new Date(Date.now() - 18e5).toISOString() },
    { id: 'c2', deal_id: 'd3', name: 'Andrés', body: 'Buen precio, las compré para la casa.', created_at: new Date(Date.now() - 72e5).toISOString() },
    { id: 'c3', deal_id: 'd1', name: '', body: 'Confirmo, aplica al pagar.', created_at: new Date(Date.now() - 3e7).toISOString() },
    { id: 'c4', deal_id: 'd2', name: 'Caro', body: 'La tengo y hace muy buen café.', created_at: new Date(Date.now() - 9e7).toISOString() }
  ];
}

// Menú por grupos: 'all', 'g:<grupo>' o la categoría exacta guardada en la promoción.
const GROUPS = window.CZ.GROUPS, ICO = window.CZ.ICON;
const grp = c => c && c.startsWith('g:') ? GROUPS.find(g => g[0] === c.slice(2)) || null : null;
const curGroup = () => cat === 'all' ? null : grp(cat) || window.CZ.groupOf(cat);
const inCat = (d, c = cat) => c === 'all' || (grp(c) ? grp(c)[3].includes(d.category) : d.category === c);
const label = c => c === 'all' ? 'Todas' : grp(c) ? grp(c)[1] : catName(c);
const icoOf = c => ICO[grp(c) ? grp(c)[2] : c] || ICO.otros;
const normCat = c => { if (c === 'all' || grp(c)) return c; if (!CATS.some(x => x[0] === c)) return 'all'; const g = window.CZ.groupOf(c); return g[3].length === 1 ? 'g:' + g[0] : c; };
$('scat').innerHTML = '<option value="all">Todas</option>' + GROUPS.map(g => g[3].length === 1 ? '<option value="g:' + g[0] + '">' + g[1] + '</option>' : '<optgroup label="' + g[1] + '"><option value="g:' + g[0] + '">Todo en ' + g[1] + '</option>' + g[3].map(k => '<option value="' + k + '">' + catName(k) + '</option>').join('') + '</optgroup>').join('');
const toStore = () => { if (location.hash === '#enviar') history.pushState(null, '', location.pathname); route(); };
const setCat = (c, quiet) => {
  c = normCat(c);
  const changed = c !== cat; cat = c; $('scat').value = c;
  toStore(); render();
  if (!quiet && changed) {
    for (const row of [$('chips'), $('subchips')]) { const a = row.querySelector('[aria-pressed=true]'); if (a) centerIn(row, a); }
    scrollTo({ top: 0, behavior: 'smooth' });
  }
};
const passes = d => {
  if (fStore && storeOf(d) !== fStore) return false;
  if (fOff && pct(d) < fOff) return false;
  if (fCode === 'si' && !d.code) return false;
  if (fCode === 'no' && d.code) return false;
  if (fShip === 'free' && !['prime', 'gratis'].includes(d.shipping)) return false;
  if (fShip === 'prime' && d.shipping !== 'prime') return false;
  if (fExp) { const n = window.CZ.daysLeft(d.expires_on); if (n === null || n > (fExp === 'hoy' ? 1 : 7)) return false; }
  return true;
};
// Solo las categorías que tienen promociones (y la elegida), de la más usada a la menos.
const chipIco = k => k === 'all' ? '<span class="ci">🏷️</span>' : '<span class="ci">' + icoOf(k) + '</span>';
const centerIn = (row, el) => row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
function renderChips() {
  const box = $('chips'), G = curGroup(), L = deals.filter(live);
  if (!box.dataset.k) { box.dataset.k = '1'; box.innerHTML = '<button class="chip" type="button" data-c="all">' + chipIco('all') + 'Todas</button>' + GROUPS.map(g => '<button class="chip" type="button" data-c="g:' + g[0] + '">' + chipIco('g:' + g[0]) + g[1] + (g[3].length > 1 ? '<i class="caret" aria-hidden="true"></i>' : '') + '</button>').join(''); }
  for (const x of box.children) x.setAttribute('aria-pressed', x.dataset.c === cat || (!!G && x.dataset.c === 'g:' + G[0]));
  // Segunda fila: las subcategorías del grupo elegido, con cuántas promociones tiene cada una.
  const row = $('subrow'), sub = $('subchips');
  if (!G || G[3].length < 2) { row.hidden = true; sub.dataset.k = ''; return; }
  const n = k => L.filter(d => d.category === k).length;
  const sig = G[0] + ':' + G[3].map(n).join(',');
  if (sub.dataset.k !== sig) {
    sub.dataset.k = sig; sub.scrollLeft = 0;
    sub.innerHTML = '<button class="chip" type="button" data-c="g:' + G[0] + '">Todo en ' + G[1] + '<small>' + G[3].reduce((a, k) => a + n(k), 0) + '</small></button>' + G[3].map(k => { const c = n(k); return '<button class="chip' + (c ? '' : ' none') + '" type="button" data-c="' + k + '">' + chipIco(k) + catName(k) + '<small>' + c + '</small></button>'; }).join('');
  }
  for (const x of sub.children) x.setAttribute('aria-pressed', x.dataset.c === cat);
  row.hidden = false;
}
// Flechas, arrastre con el mouse y rueda para mover las filas del menú en computador.
function scroller(chips) {
  const nav = chips.parentElement, l = nav.querySelector('.nar.l'), r = nav.querySelector('.nar.r');
  const upd = () => { const m = chips.scrollWidth - chips.clientWidth; l.hidden = chips.scrollLeft < 4; r.hidden = m - chips.scrollLeft < 4; };
  l.addEventListener('click', () => chips.scrollBy({ left: -chips.clientWidth * .7, behavior: 'smooth' }));
  r.addEventListener('click', () => chips.scrollBy({ left: chips.clientWidth * .7, behavior: 'smooth' }));
  chips.addEventListener('scroll', upd, { passive: true });
  addEventListener('resize', upd);
  if (window.ResizeObserver) new ResizeObserver(upd).observe(chips);
  new MutationObserver(upd).observe(chips, { childList: true });
  chips.addEventListener('wheel', e => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || chips.scrollWidth <= chips.clientWidth) return;
    e.preventDefault(); chips.scrollLeft += e.deltaY;
  }, { passive: false });
  let sx = 0, sl = 0, down = false, moved = false;
  chips.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; down = true; moved = false; sx = e.clientX; sl = chips.scrollLeft; });
  addEventListener('pointermove', e => {
    if (!down) return; const dx = e.clientX - sx;
    if (!moved && Math.abs(dx) > 6) { moved = true; chips.classList.add('drag'); }
    if (moved) chips.scrollLeft = sl - dx;
  });
  addEventListener('pointerup', () => { if (!down) return; down = false; chips.classList.remove('drag'); if (moved) setTimeout(() => { moved = false; }, 0); });
  chips.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
  upd();
}
scroller($('chips')); scroller($('subchips'));
function renderFilters() {
  const L = deals.filter(live);
  renderChips();
  const count = f => L.filter(f).length;
  const stores = {}; for (const d of L) { const s = storeOf(d); stores[s] = (stores[s] || 0) + 1; }
  const opt = (group, val, label, n, on) => '<button type="button" class="fopt" data-g="' + group + '" data-v="' + esc(val) + '" aria-pressed="' + on + '"><span>' + label + '</span>' + (n !== null ? '<small>' + n + '</small>' : '') + '</button>';
  const sec = (t, body) => '<div class="fsec"><h3>' + t + '</h3>' + body + '</div>';
  const active = (fStore ? 1 : 0) + (fOff ? 1 : 0) + (fCode ? 1 : 0) + (fExp ? 1 : 0) + (fShip ? 1 : 0) + (cat !== 'all' ? 1 : 0);
  $('fcount').hidden = !active; $('fcount').textContent = active;
  $('fbody').innerHTML =
    (active ? '<button type="button" class="fclear" data-g="clear">✕ Quitar filtros (' + active + ')</button>' : '') +
    sec('🏬 Tiendas', opt('store', '', 'Todas las tiendas', L.length, !fStore) + Object.keys(stores).sort((a, b) => stores[b] - stores[a]).map(s => opt('store', s, esc(s), stores[s], fStore === s)).join('')) +
    sec('🗂️ Categorías', opt('cat', 'all', 'Todas', L.length, cat === 'all') + GROUPS.map(g => {
      const gk = 'g:' + g[0], n = count(d => inCat(d, gk)), open = curGroup() === g;
      if (!n && !open) return '';
      return opt('cat', gk, g[1], n, cat === gk) + (open && g[3].length > 1 ? '<div class="fsub">' + g[3].map(k => { const m = count(d => d.category === k); return m || k === cat ? opt('cat', k, catName(k), m, cat === k) : ''; }).join('') + '</div>' : '');
    }).join('') + (GROUPS.some(g => !count(d => inCat(d, 'g:' + g[0]))) ? '<small class="fnote">Las categorías sin promociones están arriba, en el menú.</small>' : '')) +
    sec('💸 Descuento', [[0, 'Cualquiera'], [20, '20% o más'], [40, '40% o más'], [60, '60% o más']].map(o => opt('off', o[0], o[1], o[0] ? count(d => pct(d) >= o[0]) : null, fOff === o[0])).join('')) +
    sec('🏷️ Código', [['', 'Todas'], ['si', 'Con código'], ['no', 'Sin código']].map(o => opt('code', o[0], o[1], o[0] === 'si' ? count(d => d.code) : o[0] === 'no' ? count(d => !d.code) : null, fCode === o[0])).join('')) +
    sec('⏰ Vence', [['', 'Cuando sea'], ['hoy', 'Hoy o mañana'], ['sem', 'Esta semana']].map(o => opt('exp', o[0], o[1], o[0] ? count(d => { const n = window.CZ.daysLeft(d.expires_on); return n !== null && n <= (o[0] === 'hoy' ? 1 : 7); }) : null, fExp === o[0])).join('')) +
    (L.some(d => d.shipping) ? sec('🚚 Envío', [['', 'Cualquiera'], ['free', 'Envío gratis'], ['prime', 'Gratis con Prime']].map(o => opt('ship', o[0], o[1], o[0] === 'free' ? count(d => ['prime', 'gratis'].includes(d.shipping)) : o[0] === 'prime' ? count(d => d.shipping === 'prime') : null, fShip === o[0])).join('')) : '') +
    '<a class="fsend" href="#enviar">📣 ¿Viste una oferta?<b>Envíala aquí</b></a>';
}
$('fbody').addEventListener('click', e => {
  const b = e.target.closest('[data-g]'); if (!b) return;
  const g = b.dataset.g, v = b.dataset.v;
  if (g === 'clear') { fStore = ''; fOff = 0; fCode = ''; fExp = ''; fShip = ''; return setCat('all'); }
  if (g === 'store') fStore = v; if (g === 'off') fOff = +v; if (g === 'code') fCode = v; if (g === 'exp') fExp = v; if (g === 'ship') fShip = v;
  if (g === 'cat') return setCat(v);
  toStore(); render();
});
// El menú lateral se queda justo debajo del encabezado, mida lo que mida.
const setHdr = () => document.documentElement.style.setProperty('--hdr', document.querySelector('header').offsetHeight + 'px');
setHdr(); addEventListener('resize', setHdr);
$('ftoggle').addEventListener('click', () => { const o = $('filters').classList.toggle('open'); $('ftoggle').setAttribute('aria-expanded', o); });
$('chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) setCat(b.dataset.c); });
$('subchips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) setCat(b.dataset.c); });
$('scat').addEventListener('change', e => setCat(e.target.value));
$('q').addEventListener('input', () => { toStore(); render(); });
$('sort').addEventListener('change', render);

function applySettings() {
  for (const el of document.querySelectorAll('.site-name')) el.textContent = settings.site;
  if (usingDefaults) { flyers = defaultFlyers(); renderFlyers(); }
  document.title = (settings.site || 'Ofertix') + ' · Ofertas y códigos de descuento de Amazon en Colombia';
}

// ---------- Flyers de la portada ----------
const FLY = window.FLY;
let usingDefaults = true;
const defaultFlyers = () => FLY.DEFAULTS.map((f, i) => i === 0 && settings.tagline ? { ...f, title: settings.tagline } : f);
let flyers = defaultFlyers(), fi = 0, ftimer = null, fpaused = false;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Flyers automáticos con promociones reales: lo más nuevo, lo más votado y los mejores descuentos.
let slides = [];
function dealFlyers() {
  const L = deals.filter(live); if (!L.length) return [];
  const pub = d => d.published_at && /^\d{4}-/.test(d.published_at) ? new Date(d.published_at) : 0;
  const week = Date.now() - 7 * 864e5;
  let fresh = L.filter(d => pub(d) > week).sort((a, b) => pub(b) - pub(a));
  if (!fresh.length) fresh = L.slice().sort((a, b) => (b.published_at || '').localeCompare(a.published_at || ''));
  const top = L.filter(d => score(d) > 0).sort((a, b) => score(b) - score(a));
  const off = L.filter(d => pct(d) >= 15).sort((a, b) => pct(b) - pct(a));
  const out = [];
  out.push({ deal: 1, theme: 'azul', kicker: '✨ Recién llegadas', tab: '✨ Nuevas', title: 'Lo más nuevo', body: 'Las últimas promociones que publicamos.', cta: 'Ver todas', link: '#ofertas', items: fresh.slice(0, 12) });
  if (top.length) out.push({ deal: 1, theme: 'rojo', kicker: '🔥 La comunidad las ama', tab: '🔥 Más votadas', title: 'Las más votadas', body: 'Con más me gusta, comentarios y códigos que funcionan.', cta: 'Ver populares', link: '#top', items: top.slice(0, 12) });
  if (off.length) out.push({ deal: 1, theme: 'verde', kicker: '💸 Descuentazos', tab: '💸 Descuentos', title: 'Los mejores descuentos', body: 'Las rebajas más grandes del momento.', cta: 'Ver por descuento', link: '#off', items: off.slice(0, 12) });
  return out;
}
function mini(d) {
  const p = pct(d), x = st(d.id), heat = score(d);
  const price = d.price_now !== null && d.price_now !== undefined ? (RATE ? cop(d.price_now, RATE) : money(d.price_now)) : '';
  return '<article class="mdeal" data-id="' + esc(d.id) + '">' +
    '<div class="mpic">' + pic(d) +
      '<button type="button" class="heat like" data-act="like" aria-pressed="' + has(d.id, 'like') + '" aria-label="Me gusta" title="Me gusta">' + IC.heart + '<span>' + (x.likes || heat || '') + '</span></button></div>' +
    '<div class="mbody"><button type="button" class="mt" data-act="det" title="' + esc(d.title) + '">' + esc(d.title) + '</button>' +
      (d.code ? '<button type="button" class="mcode" data-copy="' + esc(d.code) + '" title="Copiar código">' + esc(d.code) + '</button>' : '') +
      '<div class="mfoot"><span class="mprice">' + (price || '&nbsp;') + (price && p ? '<s class="mwas">' + (RATE ? cop(d.price_was, RATE) : money(d.price_was)) + '</s>' : '') + '</span>' + (p ? '<span class="mpct">' + (p > 50 ? '<i class="flame" aria-hidden="true">🔥</i>' : '') + p + '%</span>' : '') +
      '<a class="mgo" data-go href="' + esc(safeUrl(withTag(d.link, settings.affiliate_tag))) + '" target="_blank" rel="noopener sponsored nofollow">Ver oferta</a></div></div></article>';
}
function renderFlyers() {
  slides = flyers.slice();
  $('ftrack').innerHTML = slides.map((f, i) => FLY.slide(f, i)).join('');
  $('fdots').innerHTML = slides.length > 1 ? slides.map((f, i) => '<button type="button" data-fi="' + i + '" aria-label="Ver destacado ' + (i + 1) + '"></button>').join('') : '';
  $('fprev').hidden = $('fnext').hidden = slides.length < 2;
  goFly(Math.min(fi, slides.length - 1));
  renderRails();
}
// Tiras de productos debajo de los flyers: lo más nuevo, lo más votado y los mejores descuentos.
let rails = [], ri = 0;
function renderRails() {
  rails = dealFlyers();
  $('rails').hidden = !rails.length;
  if (!rails.length) return;
  ri = Math.min(ri, rails.length - 1);
  const r = rails[ri];
  $('rails').className = 'rails r-' + r.theme;
  $('rtabs').innerHTML = rails.map((x, i) => '<button type="button" role="tab" data-ri="' + i + '" aria-selected="' + (i === ri) + '"' + (i === ri ? ' class="t-' + x.theme + '"' : '') + '>' + esc(x.tab) + '</button>').join('');
  $('rall').dataset.flink = r.link; $('rall').textContent = 'Ver todas →';
  $('rstrip').innerHTML = r.items.map(mini).join('');
}
$('rtabs').addEventListener('click', e => { const t = e.target.closest('[data-ri]'); if (!t) return; ri = +t.dataset.ri; renderRails(); $('rstrip').scrollLeft = 0; });
$('rails').addEventListener('click', e => {
  const n = e.target.closest('[data-mnav]');
  if (n) { const st = $('rstrip'); st.scrollBy({ left: +n.dataset.mnav * st.clientWidth * 0.9, behavior: still ? 'auto' : 'smooth' }); return; }
  if (e.target.closest('#rall')) { const l = $('rall').dataset.flink; $('sort').value = l === '#top' ? 'top' : l === '#off' ? 'off' : 'new'; if (cat !== 'all') setCat('all'); render(); $('count').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' }); return; }
  dealClick(e);
});
function goFly(n) {
  const len = slides.length; if (!len) return;
  fi = (n + len) % len;
  $('ftrack').style.transform = 'translateX(' + (-fi * 100) + '%)';
  [...$('ftrack').children].forEach((el, i) => { el.toggleAttribute('inert', i !== fi); el.setAttribute('aria-hidden', i !== fi); });
  [...$('fdots').children].forEach((d, i) => d.setAttribute('aria-current', i === fi));
  restart();
}
function restart() {
  clearInterval(ftimer);
  if (!still && slides.length > 1) ftimer = setInterval(() => { if (!fpaused && document.visibilityState === 'visible') goFly(fi + 1); }, 6000);
}
$('fprev').addEventListener('click', () => goFly(fi - 1));
$('fnext').addEventListener('click', () => goFly(fi + 1));
$('fdots').addEventListener('click', e => { const d = e.target.closest('[data-fi]'); if (d) goFly(+d.dataset.fi); });
$('flyers').addEventListener('mouseenter', () => { fpaused = true; });
$('flyers').addEventListener('mouseleave', () => { fpaused = false; });
$('flyers').addEventListener('focusin', () => { fpaused = true; });
$('flyers').addEventListener('focusout', () => { fpaused = false; });
let tx = null, ty = null;
$('flyers').addEventListener('touchstart', e => { if (e.target.closest('.mstrip')) { tx = null; fpaused = true; return; } tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });

$('flyers').addEventListener('touchend', e => {
  if (tx === null) return; const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) goFly(fi + (dx < 0 ? 1 : -1));
});
$('flyers').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') goFly(fi - 1); if (e.key === 'ArrowRight') goFly(fi + 1); });
// Botones de los flyers que llevan a una parte de la página.
$('ftrack').addEventListener('click', e => {
  const a = e.target.closest('[data-flink]'); if (!a) return;
  const l = a.dataset.flink; if (l === '#enviar') return;
  e.preventDefault();
  if (l === '#top' || l === '#exp' || l === '#off') { $('sort').value = l.slice(1); if (cat !== 'all') setCat('all'); render(); }
  else if (l.startsWith('#cat-')) setCat(l.slice(5));
  $('v-pub').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
});
async function loadFlyers() {
  if (!db) return;
  const { data, error } = await db.from('flyers').select('kicker,title,body,cta,link,image_url,theme,art').eq('active', true).order('position').order('created_at').limit(12);
  usingDefaults = !!error || !data || !data.length;
  flyers = usingDefaults ? defaultFlyers() : data;
  renderFlyers();
}
renderFlyers();

// Encabezado de la categoría elegida.
function catHead(n) {
  let h = $('cathead');
  if (!h) { h = document.createElement('div'); h.id = 'cathead'; h.className = 'cathead'; document.querySelector('.shop-main').prepend(h); }
  if (cat === 'all') { h.hidden = true; return; }
  h.hidden = false;
  const G = curGroup(), top = grp(cat) || G[3].length === 1;
  h.innerHTML = '<span class="ch-ico">' + icoOf(cat) + '</span><div><small>' + (top ? 'Categoría' : '<button type="button" class="ch-up" data-c="g:' + G[0] + '">' + esc(G[1]) + '</button> ›') + '</small><h2>' + esc(label(cat)) + '</h2><span>' + (n === 1 ? '1 promoción' : n + ' promociones') + '</span></div><button type="button" class="btn alt" data-allcats>← Todas las ofertas</button>';
}
document.addEventListener('click', e => { if (e.target.closest('[data-allcats]')) setCat('all'); const u = e.target.closest('.ch-up'); if (u) setCat(u.dataset.c); });
function render() {
  const q = $('q').value.trim().toLowerCase();
  const v = deals.filter(d => live(d) && inCat(d) && (!q || (d.title + ' ' + d.description + ' ' + catName(d.category) + ' ' + storeOf(d)).toLowerCase().includes(q)) && passes(d));
  const s = $('sort').value;
  v.sort(s === 'off' ? (a, b) => pct(b) - pct(a) : s === 'exp' ? (a, b) => (a.expires_on || '9999') .localeCompare(b.expires_on || '9999') : s === 'top' ? (a, b) => score(b) - score(a) : (a, b) => (b.published_at || '').localeCompare(a.published_at || ''));
  $('count').textContent = v.length === 1 ? '1 promoción' : v.length + ' promociones';
  document.body.classList.toggle('catmode', cat !== 'all');
  catHead(v.length);
  renderFilters();
  const hot = new Set(deals.filter(live).filter(d => score(d) >= 10).sort((a, b) => score(b) - score(a)).slice(0, 3).map(d => d.id));
  $('grid').innerHTML = v.length ? v.map(d => card(d, hot.has(d.id))).join('') : cat !== 'all' && !deals.some(d => live(d) && inCat(d))
    ? '<div class="empty catempty"><span class="ce-ico">' + icoOf(cat) + '</span><b>Todavía no hay promociones de ' + esc(label(cat)) + '</b><span>Estamos buscando las mejores. Mientras tanto, mira las demás ofertas.</span><button type="button" class="btn" data-allcats>Ver todas las ofertas</button></div>'
    : '<div class="empty">' + (deals.length ? 'No hay promociones con ese filtro.' : 'Pronto habrá promociones aquí.') + '</div>';
  renderRecent();
}

function priceHTML(d, p) {
  const cc = d._code ? '<span class="withcode">con el código</span>' : '';
  if (!RATE) return '<div class="price"><span class="now">' + money(d.price_now) + '</span>' + cc + (p ? '<span class="was">' + money(d.price_was) + '</span>' : '') + '</div>';
  return '<div class="price"><span class="now">' + cop(d.price_now, RATE) + '</span><span class="cur">COP</span>' + cc + (p ? '<span class="was">' + cop(d.price_was, RATE) + '</span>' : '') +
    '<span class="usd" title="Convertido con 1 USD = ' + '$' + Math.round(RATE).toLocaleString('es-CO') + ' COP aprox.">≈ ' + money(d.price_now) + '</span></div>';
}

// "Nuevo" solo el mismo día de publicada, según la hora de Colombia.
const bogDay = t => { try { return new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); } catch (e) { return new Date(t).toDateString(); } };
function card(d, isHot) {
  const p = pct(d), [et, ec] = expTxt(d.expires_on), x = st(d.id), showP = true;
  const isNew = d.published_at && /^\d{4}-/.test(d.published_at) && bogDay(d.published_at) === bogDay(Date.now());
  const votes = x.ok + x.ko, okPct = votes ? Math.round(x.ok / votes * 100) : 0;
  return '<article class="deal" id="p-' + esc(d.id) + '" data-id="' + esc(d.id) + '">' +
    '<div class="pic">' + pic(d) + (p ? '<span class="off' + (p > 50 ? ' fire' : '') + '">' + (p > 50 ? '<i class="flame" aria-hidden="true">🔥</i>' : '') + '-' + p + '%</span>' : '') +
    '<span class="flags">' + (isHot ? '<span class="flag hot">🔥 Popular</span>' : '') + (isNew ? '<span class="flag new">Nuevo</span>' : '') + '</span></div>' +
    '<div class="body"><span class="cat"><b class="store">' + esc(storeOf(d)) + '</b> · ' + catName(d.category) + (x.clicks ? ' · <span class="seen">' + x.clicks + (x.clicks === 1 ? ' persona la abrió' : ' personas la abrieron') + '</span>' : '') + '</span><h3><button type="button" class="ttl" data-act="det">' + esc(d.title) + '</button></h3>' +
    (showP && d.price_now !== null && d.price_now !== undefined ? priceHTML(d, p) : '') +
    '<span class="exp ' + ec + '">' + et + '</span>' + shipBadge(d) +
    (d.code ? '<div class="codebox"><code>' + esc(d.code) + '</code><button type="button" data-copy="' + esc(d.code) + '">Copiar código</button></div>' +
      '<div class="works"><span>' + (votes ? '<b class="' + (okPct >= 50 ? 'good' : 'bad') + '">' + okPct + '%</b> dice que funciona' : '¿Te funcionó el código?') + '</span>' +
      '<button type="button" class="vote" data-act="ok" aria-pressed="' + has(d.id, 'ok') + '" title="Sí funcionó">👍 ' + x.ok + '</button>' +
      '<button type="button" class="vote" data-act="ko" aria-pressed="' + has(d.id, 'ko') + '" title="No funcionó">👎 ' + x.ko + '</button></div>'
      : '<div class="spacer"></div>') +
    '<a class="go" data-go href="' + esc(safeUrl(withTag(d.link, settings.affiliate_tag))) + '" target="_blank" rel="noopener sponsored nofollow">Ir a la promoción</a>' +
    '<div class="social">' +
      '<button type="button" class="soc like" data-act="like" aria-pressed="' + has(d.id, 'like') + '" aria-label="Me gusta" title="Me gusta">' + IC.heart + '<span>' + (x.likes || '') + '</span></button>' +
      '<button type="button" class="soc" data-act="com" aria-label="Comentar" title="Comentar">' + IC.chat + '<span>' + (x.comments || '') + '</span></button>' +
      '<button type="button" class="soc" data-act="share" aria-label="Compartir" title="Compartir">' + IC.share + '</button>' +
    '</div></div></article>';
}

function renderRecent() {
  const r = recent.filter(c => deals.some(d => d.id === c.deal_id && live(d))).slice(0, 6);
  $('recent').hidden = !r.length || location.hash === '#enviar';
  $('recent-list').innerHTML = r.map(c => {
    const d = deals.find(x => x.id === c.deal_id);
    return '<button type="button" class="rc" data-open="' + esc(c.deal_id) + '"><span class="av">' + esc((c.name || 'A').trim().charAt(0).toUpperCase()) + '</span><span><b>' + esc(c.name || 'Anónimo') + '</b> <span class="meta" style="display:inline">· ' + ago(c.created_at) + '</span><span class="rc-body">“' + esc(c.body) + '”</span><span class="meta">en ' + esc(d.title) + '</span></span></button>';
  }).join('');
}

// Botones de cada tarjeta: copiar, me gusta, funcionó, comentar, compartir e ir a la promoción.
async function dealClick(e) {
  const art = e.target.closest('.deal,.mdeal,.pd'); if (!art) return;
  const id = art.dataset.id, d = deals.find(x => x.id === id);
  if (e.target.closest('[data-go]')) { st(id).clicks++; if (db) db.rpc('add_click', { did: id }).then(() => {}); return; }
  const b = e.target.closest('[data-copy],[data-act]');
  // Tocar la tarjeta (fuera de los botones) abre el detalle.
  if (!b) { if (!art.classList.contains('pd') && !e.target.closest('a,button,code')) openDetail(id); return; }
  if (b.dataset.copy) return copyCode(b);
  const act = b.dataset.act;
  if (act === 'det') return openDetail(id);
  if (act === 'com') { if ($('pdlg').open) closeDetail(true); return openComments(id); }
  if (act === 'share') return share(d);
  react(id, act, b);
}
$('grid').addEventListener('click', dealClick);

async function copyCode(b) {
  const t = b.dataset.copy, label = b.textContent; let ok = false;
  try { await navigator.clipboard.writeText(t); ok = true; } catch (err) {
    const r = document.createRange(); r.selectNodeContents(b.previousElementSibling); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    try { ok = document.execCommand('copy'); } catch (x) {}
  }
  if (ok) { b.textContent = '¡Copiado!'; toast('Código ' + t + ' copiado. Pégalo al pagar.'); setTimeout(() => b.textContent = label, 1800); }
  else toast('Mantén presionado el código para copiarlo');
}

let busy = false;
async function react(id, k, btn) {
  if (busy) return; busy = true;
  const x = st(id), on = !has(id, k);
  const apply = turnOn => {
    if (turnOn) {
      if (k !== 'like') { const o = k === 'ok' ? 'ko' : 'ok'; if (has(id, o)) { mine.delete(id + ':' + o); x[o]--; } }
      mine.add(id + ':' + k); x[k === 'like' ? 'likes' : k]++;
    } else { mine.delete(id + ':' + k); x[k === 'like' ? 'likes' : k]--; }
  };
  const snap = { ...x }, snapMine = new Set(mine);
  apply(on); redraw(id, k === 'like' && on);
  if (on && k === 'ok') toast('¡Gracias! Así otros saben que el código sirve.');
  if (on && k === 'ko') toast('Gracias por avisar. El equipo lo revisará.');
  if (db) {
    const { error } = await db.rpc('toggle_reaction', { did: id, cid: CID, k });
    if (error) { stats[id] = snap; mine = snapMine; redraw(id); toast(humanError(error)); }
  }
  busy = false;
}

function redraw(id, pop) {
  const d = deals.find(x => x.id === id); if (!d) return;
  const el = document.getElementById('p-' + id);
  if (el) el.outerHTML = card(d, !!el.querySelector('.flag.hot'));
  for (const m of document.querySelectorAll('.mdeal[data-id="' + CSS.escape(id) + '"]')) m.outerHTML = mini(d);
  if (detId === id && $('pdlg').open) { const wasOpen = $('pd-desc') && !$('pd-desc').classList.contains('clamp'); $('pd-body').innerHTML = detail(d); descClamp(); if (wasOpen) $('pd-more').click(); }
  if (pop) for (const l of document.querySelectorAll('#p-' + CSS.escape(id) + ' .like, .mdeal[data-id="' + CSS.escape(id) + '"] .like, #pd-body .like')) { l.classList.add('pop'); burst(l); }
}
function burst(el) {
  for (let i = 0; i < 6; i++) {
    const h = document.createElement('i'); h.className = 'heart-fly'; h.textContent = '♥';
    h.style.setProperty('--dx', (Math.random() * 60 - 30) + 'px'); h.style.animationDelay = (i * 40) + 'ms';
    el.appendChild(h); setTimeout(() => h.remove(), 900);
  }
}

const dealUrl = id => location.origin + location.pathname + '#p-' + id;
async function share(d) {
  const url = dealUrl(d.id), text = d.title + (d.code ? ' · Código: ' + d.code : '');
  if (navigator.share) { try { await navigator.share({ title: d.title, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  $('sh-title').textContent = d.title;
  $('sh-wa').href = 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + url);
  $('sh-fb').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url);
  $('sh-x').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url);
  $('sh-copy').dataset.url = url;
  $('shdlg').showModal();
}
$('sh-copy').addEventListener('click', async e => {
  try { await navigator.clipboard.writeText(e.currentTarget.dataset.url); toast('Link copiado'); } catch (x) { toast(e.currentTarget.dataset.url); }
  $('shdlg').close();
});

// Detalle de la promoción: una capa que sube sobre el fondo difuminado.
let detId = null;
const bgUrl = d => d.image_url && /^https:\/\/[^\s'"()\\]+$/.test(d.image_url) ? d.image_url : '';
function detail(d) {
  const p = pct(d), [et, ec] = expTxt(d.expires_on), x = st(d.id), votes = x.ok + x.ko, okPct = votes ? Math.round(x.ok / votes * 100) : 0;
  const price = d.price_now !== null && d.price_now !== undefined ? priceHTML(d, p) : '';
  return '<div class="pd" data-id="' + esc(d.id) + '">' +
    '<div class="pd-pic' + (bgUrl(d) ? '' : ' noimg') + '">' + (bgUrl(d) ? '<div class="pd-bg" aria-hidden="true" style="background-image:url(\'' + esc(bgUrl(d)) + '\')"></div>' : '') +
      '<div class="pd-card">' + pic(d) + '</div>' +
      (p ? '<span class="off' + (p > 50 ? ' fire' : '') + '">' + (p > 50 ? '<i class="flame" aria-hidden="true">🔥</i>' : '') + '-' + p + '%</span>' : '') +
      '<span class="pd-store">🛒 ' + esc(storeOf(d)) + '</span></div>' +
    '<div class="pd-info"><span class="cat">' + catName(d.category) + (x.clicks ? ' · ' + x.clicks + (x.clicks === 1 ? ' persona la abrió' : ' personas la abrieron') : '') + '</span>' +
    '<h2 id="pd-title">' + esc(d.title) + '</h2>' + price +
    '<span class="exp ' + ec + '">' + et + '</span>' + shipBadge(d) +
    (d.code ? '<div class="codebox"><code>' + esc(d.code) + '</code><button type="button" data-copy="' + esc(d.code) + '">Copiar código</button></div>' +
      '<div class="works"><span>' + (votes ? '<b class="' + (okPct >= 50 ? 'good' : 'bad') + '">' + okPct + '%</b> dice que funciona' : '¿Te funcionó el código?') + '</span>' +
      '<button type="button" class="vote" data-act="ok" aria-pressed="' + has(d.id, 'ok') + '">👍 ' + x.ok + '</button><button type="button" class="vote" data-act="ko" aria-pressed="' + has(d.id, 'ko') + '">👎 ' + x.ko + '</button></div>'
      : '<div class="spacer"></div>') +
    '<a class="go big" data-go href="' + esc(safeUrl(withTag(d.link, settings.affiliate_tag))) + '" target="_blank" rel="noopener sponsored nofollow">Ir a la promoción ↗</a>' +
    '<div class="social pd-social">' +
      '<button type="button" class="soc like" data-act="like" aria-pressed="' + has(d.id, 'like') + '">' + IC.heart + '<span>' + (x.likes ? x.likes + ' me gusta' : 'Me gusta') + '</span></button>' +
      '<button type="button" class="soc" data-act="com">' + IC.chat + '<span>' + (x.comments ? x.comments + ' comentarios' : 'Comentar') + '</span></button>' +
      '<button type="button" class="soc" data-act="share">' + IC.share + '<span>Compartir</span></button>' +
    '</div>' +
    (d.description ? '<section class="pd-dsec"><h3>Descripción</h3><p class="pd-desc clamp" id="pd-desc">' + esc(d.description) + '</p><button type="button" class="pd-more" id="pd-more" aria-expanded="false" aria-controls="pd-desc" hidden>Ver más ▾</button></section>' : '') +
    '</div></div>';
}
// Descripción: 5 líneas y "Ver más".
// La tarjeta toma la forma de la foto y la foto la llena (sin bordes, sin deformarse).
function fitPic() {
  const im = document.querySelector('.pd-card img'); if (!im) return;
  const set = () => { if (im.naturalWidth && im.naturalHeight) { const c = im.closest('.pd-card'); c.style.setProperty('--ar', (im.naturalWidth / im.naturalHeight).toFixed(4)); c.classList.add('fit'); } };
  if (im.complete) set(); else im.addEventListener('load', set, { once: true });
}
function descClamp() {
  fitPic();
  const p = $('pd-desc'), b = $('pd-more'); if (!p || !b) return;
  b.hidden = !(p.scrollHeight > p.clientHeight + 2);
}
document.addEventListener('click', e => {
  const b = e.target.closest('#pd-more'); if (!b) return;
  const p = $('pd-desc'), open = p.classList.toggle('clamp') === false;
  b.setAttribute('aria-expanded', open); b.textContent = open ? 'Ver menos ▴' : 'Ver más ▾';
  if (!open) p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});
function openDetail(id) {
  const d = deals.find(x => x.id === id); if (!d) return;
  detId = id; $('pd-body').innerHTML = detail(d);
  requestAnimationFrame(descClamp);
  if (!baseTitle) baseTitle = document.title; document.title = d.title + ' · ' + (settings.site || 'Ofertix');
  const dl = $('pdlg'); dl.classList.remove('closing');
  if (!dl.open) dl.showModal();
  $('pd-body').scrollTop = 0;
}
let baseTitle = '';
function closeDetail(now) {
  const dl = $('pdlg'); if (!dl.open) return;
  if (baseTitle) document.title = baseTitle;
  if (now || still) { dl.close(); return; }
  dl.classList.add('closing'); setTimeout(() => { dl.classList.remove('closing'); dl.close(); }, 220);
}
$('pd-body').addEventListener('click', dealClick);
$('pdlg').addEventListener('click', e => { if (e.target === $('pdlg') || e.target.closest('[data-close]')) closeDetail(); });
$('pdlg').addEventListener('cancel', e => { e.preventDefault(); closeDetail(); });
$('pdlg').addEventListener('close', () => { detId = null; });

// Comentarios
async function openComments(id) {
  const d = deals.find(x => x.id === id); if (!d) return;
  openId = id;
  $('cm-title').textContent = d.title;
  $('cm-pic').innerHTML = pic(d);
  $('cm-err').textContent = '';
  try { $('cm-name').value = localStorage.getItem('ofx-name') || ''; } catch (e) {}
  $('cm-list').innerHTML = '<p class="meta">Cargando comentarios…</p>';
  if (!$('cmdlg').open) $('cmdlg').showModal();
  await loadComments();
}
async function loadComments() {
  const id = openId; if (!id) return;
  let list;
  if (db) {
    const { data, error } = await db.from('comments').select('id,name,body,created_at').eq('deal_id', id).eq('hidden', false).order('created_at', { ascending: true }).limit(200);
    if (error) { $('cm-list').innerHTML = '<p class="err">' + esc(humanError(error)) + '</p>'; return; }
    list = data || [];
    st(id).comments = list.length;
  } else list = recent.filter(c => c.deal_id === id).slice().reverse();
  if (id !== openId) return;
  $('cm-count').textContent = list.length === 1 ? '1 comentario' : list.length + ' comentarios';
  $('cm-list').innerHTML = list.length ? list.map(c => '<div class="cm"><span class="av">' + esc((c.name || 'A').trim().charAt(0).toUpperCase()) + '</span><div><b>' + esc(c.name || 'Anónimo') + '</b> <span class="meta" style="display:inline">· ' + ago(c.created_at) + '</span><p>' + esc(c.body) + '</p></div></div>').join('')
    : '<div class="cm-empty">Nadie ha comentado todavía. ¿La compraste? ¿Te funcionó el código? Cuéntale a los demás.</div>';
  const l = $('cm-list'); l.scrollTop = l.scrollHeight;
  redraw(id);
}
$('cm-form').addEventListener('submit', async e => {
  e.preventDefault();
  if ($('cm-hp').value) return;
  const name = $('cm-name').value.trim(), body = $('cm-body').value.trim();
  if (body.length < 2) { $('cm-err').textContent = 'Escribe tu comentario.'; $('cm-body').focus(); return; }
  try { localStorage.setItem('ofx-name', name); } catch (x) {}
  $('cm-send').disabled = true;
  if (db) {
    const { error } = await db.rpc('add_comment', { did: openId, cid: CID, nm: name, txt: body });
    $('cm-send').disabled = false;
    if (error) { $('cm-err').textContent = humanError(error); return; }
  } else {
    $('cm-send').disabled = false;
    recent.unshift({ id: 'c' + Date.now(), deal_id: openId, name, body, created_at: new Date().toISOString() });
    st(openId).comments++;
  }
  $('cm-body').value = ''; $('cm-err').textContent = '';
  toast('¡Comentario publicado!');
  await loadComments(); loadRecent();
});
$('cmdlg').addEventListener('close', () => { openId = null; });
for (const dl of [$('cmdlg'), $('shdlg')]) dl.addEventListener('click', e => { if (e.target === dl || e.target.closest('[data-close]')) dl.close(); });
$('recent-list').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) openComments(b.dataset.open); });

async function loadStats() {
  if (!db) return;
  const [a, m] = await Promise.all([db.rpc('deal_stats'), db.rpc('my_reactions', { cid: CID })]);
  if (a.data) { stats = {}; for (const r of a.data) stats[r.deal_id] = { likes: +r.likes, ok: +r.ok, ko: +r.ko, clicks: +r.clicks, comments: +r.comments }; }
  if (m.data) mine = new Set(m.data.map(r => r.deal_id + ':' + r.kind));
}
async function loadRecent() {
  if (!db) return renderRecent();
  const { data } = await db.from('comments').select('id,deal_id,name,body,created_at').eq('hidden', false).order('created_at', { ascending: false }).limit(20);
  recent = data || [];
  renderRecent();
}

async function load() {
  if (!db) { RATE = await copRate(settings); render(); renderFlyers(); return focusHash(); }
  const [s, d] = await Promise.all([
    getSettings(),
    (async () => {
      const q = cols => db.from('deals').select(cols).eq('status', 'pub').order('published_at', { ascending: false }).limit(500);
      const base = 'id,title,link,code,price_was,price_now,category,expires_on,description,image_url,published_at';
      for (const extra of [',store,shipping,code_off,code_type', ',store,shipping', ',store', '']) { const r = await q(base + extra); if (!(r.error && window.CZ.noStoreCol(r.error)) || !extra) return r; }
    })()
  ]);
  if (s.data) { settings = s.data; if (!settings.site || settings.site === 'Codigazo') settings.site = 'Ofertix'; applySettings(); }
  RATE = await copRate(settings); window.CZ.CALC.rate = RATE;
  loadFlyers();
  if (d.error) { $('count').textContent = 'No se pudieron cargar las promociones'; $('grid').innerHTML = '<div class="empty">' + esc(humanError(d.error)) + '</div>'; return; }
  deals = (d.data || []).map(window.CZ.withCode);
  await Promise.all([loadStats(), loadRecent().catch(() => {})]);
  render(); renderFlyers();
  focusHash();
}

// Link compartido (#p-...): baja hasta la promoción y la resalta.
let focused = false;
function focusHash() {
  const m = location.hash.match(/^#p-(.+)$/); if (!m || focused) return;
  const el = document.getElementById('p-' + m[1]); if (!el) return;
  focused = true;
  el.scrollIntoView({ block: 'center' }); el.classList.add('glow'); setTimeout(() => el.classList.remove('glow'), 2600);
  openDetail(m[1]);
}

// Enviar promoción
const envForm = () => { $('envbox').innerHTML = '<form id="fe" novalidate></form>'; $('fe').innerHTML = formHTML('e', 'Enviar una promoción', 'Enviar a revisión', '<label>Tu nombre <small>opcional</small><input id="e-by" maxlength="60"></label>'); };
envForm();
$('envbox').addEventListener('submit', async e => {
  e.preventDefault();
  if ($('e-hp').value) return; // trampa para robots
  const d = readForm('e'); if (!d) return;
  if (!db) { $('e-err').textContent = 'Modo demostración: el envío no se guarda hasta conectar Supabase.'; return; }
  d.submitted_by = $('e-by').value.trim();
  $('e-save').disabled = true;
  const { error } = await window.CZ.saveDeal(x => db.from('deals').insert(x), d);
  $('e-save').disabled = false;
  if (error) { $('e-err').textContent = humanError(error); return; }
  const auto = !settings.require_review;
  $('envbox').innerHTML = '<div class="done"><svg width="56" height="56" viewBox="0 0 56 56"><circle cx="28" cy="28" r="26" fill="#0a7d43"/><path d="m17 29 7 7 15-16" stroke="#fff" stroke-width="5" fill="none"/></svg><h2>' + (auto ? '¡Gracias! Tu promoción ya está publicada' : '¡Gracias! Tu promoción está en revisión') + '</h2><p class="meta">' + (auto ? 'Ya aparece en la página.' : 'El equipo la revisará antes de publicarla.') + '</p><div class="acts" style="justify-content:center;margin-top:14px"><button class="btn" type="button" id="again">Enviar otra</button><a class="btn alt" href="./" style="display:flex;align-items:center;text-decoration:none">Ver ofertas</a></div></div>';
  if (auto) load();
});
$('envbox').addEventListener('click', e => { if (e.target.id === 'again') envForm(); });

function route() {
  const env = location.hash === '#enviar';
  $('v-pub').hidden = env; $('v-env').hidden = !env; $('hero').hidden = env;
  if (!env && /^#p-/.test(location.hash)) { focused = false; focusHash(); return; }
  $('n-env').toggleAttribute('aria-current', env);
  if (env && !$('fe')) envForm();
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();
load();

// Sincronización en vivo: si el equipo publica o retira algo, la página se actualiza sola.
if (db) {
  let t;
  db.channel('tienda')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'deals' }, () => { clearTimeout(t); t = setTimeout(load, 800); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'flyers' }, () => loadFlyers())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, () => { clearTimeout(t); t = setTimeout(async () => { await loadStats(); if (openId) await loadComments(); await loadRecent(); render(); }, 600); })
    .subscribe();
  // Los "me gusta" y votos de otras personas se actualizan cada minuto.
  setInterval(() => { if (document.visibilityState === 'visible' && !openId) loadStats().then(render); }, 60000);
}
}
// Mientras haya una ventana abierta (detalle, comentarios o compartir), la página de atrás no se mueve.
{
  const dls = ['pdlg', 'cmdlg', 'shdlg'].map(id => document.getElementById(id)).filter(Boolean);
  let locked = false, y = 0;
  const sync = () => {
    const any = dls.some(d => d.open);
    if (any && !locked) {
      locked = true; y = scrollY;
      Object.assign(document.body.style, { position: 'fixed', top: -y + 'px', left: '0', right: '0', width: '100%' });
    } else if (!any && locked) {
      locked = false;
      Object.assign(document.body.style, { position: '', top: '', left: '', right: '', width: '' });
      scrollTo(0, y);
    }
  };
  const mo = new MutationObserver(sync);
  for (const d of dls) { mo.observe(d, { attributes: true, attributeFilter: ['open'] }); d.addEventListener('close', sync); }
}
