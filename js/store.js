// Tienda pública: muestra las promociones publicadas y recibe envíos de visitantes.
{
const { db, ready, CATS, catName, esc, safeUrl, money, pct, live, expTxt, pic, withTag, toast, $, formHTML, readForm, humanError } = window.CZ;
let deals = [], settings = { site: 'Ofertix', tagline: '', require_review: true, show_prices: false, affiliate_tag: '' };
let cat = 'all';

// Sin Supabase conectado, la página muestra estas promociones de ejemplo para ver el diseño.
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const DEMO = [
  { id: 'd1', title: 'Audífonos inalámbricos con cancelación de ruido', link: 'https://www.amazon.com/', code: 'SONIDO15', price_was: 89.99, price_now: 54.99, category: 'tec', expires_on: day(2), description: 'Hasta 30 horas de batería.', image_url: '', published_at: '6' },
  { id: 'd2', title: 'Cafetera de goteo programable 12 tazas', link: 'https://www.amazon.com/', code: '', price_was: 59.99, price_now: 39.99, category: 'hogar', expires_on: day(9), description: '', image_url: '', published_at: '5' },
  { id: 'd3', title: 'Set de mancuernas ajustables 2 a 10 kg', link: 'https://www.amazon.com/', code: 'FIT20', price_was: 120, price_now: 96, category: 'dep', expires_on: null, description: 'Aplica el código al pagar.', image_url: '', published_at: '4' },
  { id: 'd4', title: 'Bloques de construcción 500 piezas', link: 'https://www.amazon.com/', code: '', price_was: 34.99, price_now: 24.49, category: 'jug', expires_on: day(1), description: '', image_url: '', published_at: '3' },
  { id: 'd5', title: 'Kit de cuidado facial con sérum y crema', link: 'https://www.amazon.com/', code: 'PIEL10', price_was: 42, price_now: 29.9, category: 'belleza', expires_on: day(14), description: '', image_url: '', published_at: '2' },
  { id: 'd6', title: 'Chaqueta impermeable unisex', link: 'https://www.amazon.com/', code: '', price_was: 75, price_now: 45, category: 'moda', expires_on: null, description: 'Varias tallas.', image_url: '', published_at: '1' }
];
if (!ready) {
  deals = DEMO;
  settings.show_prices = true;
  const n = document.createElement('div');
  n.className = 'demo';
  n.innerHTML = '<div class="wrap">Modo demostración: estas promociones son ejemplos. Conecta Supabase en <b>js/config.js</b> (ver README) para publicar las tuyas.</div>';
  document.body.prepend(n);
}

const allCats = [['all', 'Todas']].concat(CATS);
$('chips').innerHTML = allCats.map(c => '<button class="chip" type="button" data-c="' + c[0] + '" aria-pressed="' + (c[0] === 'all') + '">' + c[1] + '</button>').join('');
$('scat').innerHTML = allCats.map(c => '<option value="' + c[0] + '">' + c[1] + '</option>').join('');
const toStore = () => { if (location.hash === '#enviar') history.pushState(null, '', location.pathname); route(); };
const setCat = c => { cat = c; $('scat').value = c; for (const x of $('chips').children) x.setAttribute('aria-pressed', x.dataset.c === c); toStore(); render(); };
$('chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) setCat(b.dataset.c); });
$('scat').addEventListener('change', e => setCat(e.target.value));
$('q').addEventListener('input', () => { toStore(); render(); });
$('sort').addEventListener('change', render);

function applySettings() {
  for (const el of document.querySelectorAll('.site-name')) el.textContent = settings.site;
  if (settings.tagline) $('hero-h').textContent = settings.tagline;
  document.title = settings.site;
}

function render() {
  const q = $('q').value.trim().toLowerCase();
  const v = deals.filter(d => live(d) && (cat === 'all' || d.category === cat) && (!q || (d.title + ' ' + d.description + ' ' + catName(d.category)).toLowerCase().includes(q)));
  const s = $('sort').value;
  v.sort(s === 'off' ? (a, b) => pct(b) - pct(a) : s === 'exp' ? (a, b) => (a.expires_on || '9999') .localeCompare(b.expires_on || '9999') : (a, b) => (b.published_at || '').localeCompare(a.published_at || ''));
  $('count').textContent = v.length === 1 ? '1 promoción' : v.length + ' promociones';
  const showP = settings.show_prices;
  $('grid').innerHTML = v.length ? v.map(d => {
    const p = pct(d), [et, ec] = expTxt(d.expires_on);
    return '<article class="deal">' +
      '<div class="pic">' + pic(d) + (p ? '<span class="off">-' + p + '%</span>' : '') + '</div>' +
      '<div class="body"><span class="cat">' + catName(d.category) + '</span><h3>' + esc(d.title) + '</h3>' + (d.description ? '<p class="desc">' + esc(d.description) + '</p>' : '') +
      (showP && d.price_now !== null ? '<div class="price"><span class="now">' + money(d.price_now) + '</span>' + (p ? '<span class="was">' + money(d.price_was) + '</span>' : '') + '</div>' : '') +
      '<span class="exp ' + ec + '">' + et + '</span>' +
      (d.code ? '<div class="codebox"><code>' + esc(d.code) + '</code><button type="button" data-copy="' + esc(d.code) + '">Copiar código</button></div>' : '<p class="nocode">✓ Sin código: el descuento ya está aplicado</p>') +
      '<a class="go" href="' + esc(safeUrl(withTag(d.link, settings.affiliate_tag))) + '" target="_blank" rel="noopener sponsored nofollow">Ir a la promoción</a></div></article>';
  }).join('') : '<div class="empty">' + (deals.length ? 'No hay promociones con ese filtro.' : 'Pronto habrá promociones aquí.') + '</div>';
}

$('grid').addEventListener('click', async e => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  const t = b.dataset.copy; let ok = false;
  try { await navigator.clipboard.writeText(t); ok = true; } catch (err) {
    const r = document.createRange(); r.selectNodeContents(b.previousElementSibling); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    try { ok = document.execCommand('copy'); } catch (x) {}
  }
  if (ok) { b.textContent = '¡Copiado!'; toast('Código ' + t + ' copiado. Pégalo al pagar.'); setTimeout(() => b.textContent = 'Copiar código', 1800); }
  else toast('Mantén presionado el código para copiarlo');
});

async function load() {
  if (!db) return render();
  const [s, d] = await Promise.all([
    db.from('settings').select('site,tagline,require_review,show_prices,affiliate_tag').eq('id', 1).maybeSingle(),
    db.from('deals').select('id,title,link,code,price_was,price_now,category,expires_on,description,image_url,published_at').eq('status', 'pub').order('published_at', { ascending: false }).limit(500)
  ]);
  if (s.data) { settings = s.data; if (!settings.site || settings.site === 'Codigazo') settings.site = 'Ofertix'; applySettings(); }
  if (d.error) { $('count').textContent = 'No se pudieron cargar las promociones'; $('grid').innerHTML = '<div class="empty">' + esc(humanError(d.error)) + '</div>'; return; }
  deals = d.data || [];
  render();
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
  const { error } = await db.from('deals').insert(d);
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
  db.channel('tienda').on('postgres_changes', { event: '*', schema: 'public', table: 'deals' }, () => { clearTimeout(t); t = setTimeout(load, 800); }).subscribe();
}
}
