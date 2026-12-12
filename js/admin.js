// Panel de administración: inicio de sesión, revisión, promociones, equipo, actividad y ajustes.
// Los permisos reales los aplica la base de datos (ver supabase/schema.sql); aquí solo se ocultan opciones.
{
const { db, ready, esc, safeUrl, money, live, expTxt, pic, toast, $, formHTML, readForm, fillForm, humanError, daysLeft } = window.CZ;
const ROLE = { owner: 'Dueño', admin: 'Administrador', editor: 'Editor' };
const strong = p => p.length >= 10 && /\d/.test(p) && /[a-záéíóúñ]/i.test(p);
const ADMIN_URL = location.origin + location.pathname;
let igOk = true, igShared = new Set();
let me = null, role = null, deals = [], profiles = [], invites = [], logs = [], settings = {}, comments = [], dstats = {}, socialOk = true, flys = [], flyOk = true, sec = 'res', undo = null, editing = null, booted = false;

if (!ready) { $('boot').hidden = true; $('login').hidden = true; $('setup').hidden = false; $('setup-url').textContent = ADMIN_URL; }

/* ---------- Inicio de sesión ---------- */
let mode = 'in';
const MODES = {
  in: ['Entrar al panel', 'Acceso solo para el equipo.', 'Entrar'],
  up: ['Crear tu cuenta', 'Usa el mismo correo con el que te invitaron.', 'Crear cuenta'],
  forgot: ['Recuperar contraseña', 'Te enviaremos un enlace a tu correo para elegir una nueva.', 'Enviar enlace'],
  recover: ['Elige una nueva contraseña', 'Mínimo 10 caracteres, con letras y números.', 'Guardar contraseña'],
  mfa: ['Verificación en dos pasos', 'Abre tu app autenticadora y escribe el código.', 'Verificar'],
  noaccess: ['Tu cuenta no tiene acceso', 'Esta cuenta no está en el equipo. Pide al dueño que te invite con este correo.', '']
};
function setMode(m, msg) {
  mode = m; const [t, h, b] = MODES[m];
  $('ltitle').textContent = t; $('lhelp').textContent = h; $('lbtn').textContent = b; $('lbtn').hidden = !b;
  $('lerr').textContent = msg || '';
  for (const el of document.querySelectorAll('#fl [data-m]')) el.hidden = !el.dataset.m.split(' ').includes(m);
  $('l-pass').autocomplete = m === 'in' ? 'current-password' : 'new-password';
  $('boot').hidden = true; $('login').hidden = false; $('app').hidden = true;
  const f = document.querySelector('#fl label:not([hidden]) input'); if (f) f.focus();
}
document.querySelectorAll('[data-to]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.to)));
$('l-out').addEventListener('click', () => logout());

$('fl').addEventListener('submit', async e => {
  e.preventDefault(); if (!db) return;
  const err = m => { $('lerr').textContent = m; };
  const email = $('l-email').value.trim().toLowerCase(), p = $('l-pass').value;
  $('lbtn').disabled = true;
  try {
    if (mode === 'in') {
      const { error } = await db.auth.signInWithPassword({ email, password: p });
      if (error) return err(humanError(error));
      await afterSignIn();
    } else if (mode === 'up') {
      if (!email) return err('Escribe tu correo.');
      if (!strong(p)) return err('Usa al menos 10 caracteres, con letras y números.');
      if (p !== $('l-pass2').value) return err('Las contraseñas no coinciden.');
      const { data, error } = await db.auth.signUp({ email, password: p, options: { data: { name: $('l-name').value.trim() }, emailRedirectTo: ADMIN_URL } });
      if (error) return err(humanError(error));
      if (data.session) await afterSignIn();
      else setMode('in', 'Te enviamos un correo para confirmar tu cuenta. Ábrelo y luego entra aquí.');
    } else if (mode === 'forgot') {
      const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: ADMIN_URL });
      if (error) return err(humanError(error));
      setMode('in', 'Si ese correo está registrado, te llegará un enlace para cambiar la contraseña.');
    } else if (mode === 'recover') {
      if (!strong(p)) return err('Usa al menos 10 caracteres, con letras y números.');
      if (p !== $('l-pass2').value) return err('Las contraseñas no coinciden.');
      const { error } = await db.auth.updateUser({ password: p });
      if (error) return err(humanError(error));
      toast('Contraseña actualizada'); await afterSignIn();
    } else if (mode === 'mfa') {
      const { data: f } = await db.auth.mfa.listFactors();
      const factor = f && f.totp && f.totp[0];
      if (!factor) return err('No encontramos tu verificación en dos pasos.');
      const { error } = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code: $('l-code').value.trim() });
      if (error) return err('Código incorrecto o vencido. Intenta con el siguiente.');
      $('l-code').value = ''; await afterSignIn();
    }
  } finally { $('lbtn').disabled = false; $('l-pass').value = ''; $('l-pass2').value = ''; }
});

async function afterSignIn() {
  const { data: aal } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') return setMode('mfa');
  const { data: r, error } = await db.rpc('touch_login');
  if (error) return setMode('in', humanError(error));
  if (!r) return setMode('noaccess');
  role = r;
  const { data: u } = await db.auth.getUser(); me = u.user;
  try { await loadAll(); boot(); } catch (e) { setMode('in', humanError(e)); }
}
async function logout(msg) {
  try { sessionStorage.removeItem('ofx-last'); } catch (e) {}
  await db.auth.signOut(); me = null; role = null; booted = false; clearTimeout(idle);
  setMode('in', msg || '');
}
let idle;
const IDLE = 30 * 60000;
const bump = () => { if (!role) return; try { sessionStorage.setItem('ofx-last', Date.now()); } catch (e) {} clearTimeout(idle); idle = setTimeout(() => logout('Sesión cerrada por inactividad'), IDLE); };
for (const ev of ['click', 'keydown', 'scroll', 'touchstart']) addEventListener(ev, bump, { passive: true });
// Si el computador estuvo suspendido o la pestaña en segundo plano más de 30 minutos, cerrar al volver.
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !role) return; const last = Number(sessionStorage.getItem('ofx-last') || 0); if (last && Date.now() - last > IDLE) logout('Sesión cerrada por inactividad'); });
$('a-out').addEventListener('click', () => logout('Sesión cerrada'));

/* ---------- Datos ---------- */
const isAdmin = () => role === 'owner' || role === 'admin';
async function loadAll() {
  const q = [
    db.from('deals').select('*').order('created_at', { ascending: false }).limit(1000),
    db.from('activity').select('*').order('at', { ascending: false }).limit(150),
    window.CZ.getSettings(),
    db.from('profiles').select('*').order('created_at')
  ];
  if (isAdmin()) q.push(db.from('invitations').select('*').order('created_at', { ascending: false }));
  const soc = Promise.all([
    db.from('comments').select('id,deal_id,name,body,hidden,created_at').order('created_at', { ascending: false }).limit(300),
    db.rpc('deal_stats')
  ]).catch(e => [{ error: e }, { error: e }]);
  const igq = db.from('ig_shares').select('deal_id,shared_at').then(r => r, e => ({ error: e }));
  const flq = db.from('flyers').select('*').order('position').order('created_at').then(r => r, e => ({ error: e }));
  const [[d, a, s, p, i], [c, st], fl, ig] = await Promise.all([Promise.all(q), soc, flq, igq]);
  igOk = !ig.error; igShared = new Set((ig.data || []).map(r => r.deal_id));
  flyOk = !fl.error; flys = fl.data || [];
  socialOk = !c.error;
  comments = c.data || [];
  dstats = {}; for (const r of (st.data || [])) dstats[r.deal_id] = r;
  if (d.error) toast(humanError(d.error));
  deals = d.data || []; logs = a.data || []; settings = s.data || {}; profiles = p.data || []; invites = (i && i.data) || [];
  if (settings.site === 'Codigazo' && (role === 'owner' || role === 'admin')) { const u = await db.from('settings').update({ site: 'Ofertix' }).eq('id', 1); if (!u.error) settings.site = 'Ofertix'; }
  if (!settings.site || settings.site === 'Codigazo') settings.site = 'Ofertix';
  for (const el of document.querySelectorAll('.site-name')) el.textContent = settings.site || 'Ofertix';
  document.title = 'Panel · ' + (settings.site || 'Ofertix');
}
let reloadT;
const reloadSoon = () => { clearTimeout(reloadT); reloadT = setTimeout(async () => { await loadAll(); renderAdmin(); }, 600); };

/* ---------- Navegación ---------- */
const IC = { res: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>', rev: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>', pro: '<path d="M20 12l-8 8-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1.5"/>', new: '<path d="M12 5v14M5 12h14"/>', usr: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-4-5.6"/>', act: '<path d="M3 12h4l3 8 4-16 3 8h4"/>', com: '<path d="M4 5h16v11H9l-5 4z"/>', fly: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>', me: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>', cfg: '<circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M4.2 4.2l2.8 2.8M17 17l2.8 2.8M1 12h4M19 12h4M4.2 19.8 7 17M17 7l2.8-2.8"/>' };
const SECS = [['res', 'Resumen', 'Cómo va todo hoy'], ['rev', 'Por revisar', 'Envíos de visitantes esperando aprobación'], ['pro', 'Promociones', 'Todas las promociones, en cualquier estado'], ['new', 'Publicar', 'Monta una promoción sin pasar por revisión'], ['usr', 'Equipo', 'Quién puede entrar al panel y qué puede hacer', 1], ['fly', 'Banners', 'Los anuncios que rotan arriba en la página'], ['com', 'Comentarios', 'Lo que escriben los visitantes. Oculta o borra lo que no sirva'], ['act', 'Actividad', 'Quién hizo qué, y cuándo'], ['me', 'Mi cuenta', 'Tu contraseña y la verificación en dos pasos'], ['cfg', 'Ajustes', 'Página pública y respaldo', 1]];
function go(s) {
  let d = SECS.find(x => x[0] === s); if (!d || (d[3] && !isAdmin())) d = SECS[0];
  sec = d[0]; $('a-h').textContent = d[1]; $('a-sub').textContent = d[2];
  for (const x of SECS) $('s-' + x[0]).hidden = x[0] !== sec;
  for (const b of $('anav').children) b.setAttribute('aria-current', b.dataset.s === sec);
  mobileNavSync();
  if (sec !== 'new' && editing) resetA();
  renderAdmin(); scrollTo(0, 0);
}
$('anav').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) go(b.dataset.s); });

/* ---------- Menú en celular: barra inferior + cajón "Más" ---------- */
const MAIN = ['res', 'pro', 'new', 'rev'];
function mobileNav() {
  if ($('mnav')) return;
  const ico = k => '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>';
  const lab = k => SECS.find(x => x[0] === k)[1];
  const nav = document.createElement('nav'); nav.id = 'mnav'; nav.setAttribute('aria-label', 'Menú');
  nav.innerHTML = MAIN.map(k => '<button type="button" data-ms="' + k + '"' + (k === 'new' ? ' class="fab"' : '') + '><span class="mi">' + ico(k) + (k === 'rev' ? '<b class="mbadge" id="nb2" hidden>0</b>' : '') + '</span><span class="ml">' + (k === 'new' ? 'Publicar' : lab(k)) + '</span></button>').join('') +
    '<button type="button" data-ms="more" aria-haspopup="dialog"><span class="mi"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></span><span class="ml">Más</span></button>';
  document.body.appendChild(nav);
  const dr = document.createElement('div'); dr.id = 'mdrawer'; dr.hidden = true;
  dr.innerHTML = '<div class="mback" data-mclose></div><div class="msheet" role="dialog" aria-modal="true" aria-label="Más opciones"><span class="mgrip" aria-hidden="true"></span>' +
    '<div class="mwho"><span class="mav" id="m-av"></span><div><b id="m-name"></b><small id="m-role"></small></div><a class="btn alt" href="./" target="_blank" rel="noopener">Ver tienda ↗</a></div>' +
    '<div class="mgrid" id="m-grid"></div><button type="button" class="btn alt mout" id="m-out">Cerrar sesión</button></div>';
  document.body.appendChild(dr);
  nav.addEventListener('click', e => {
    const b = e.target.closest('[data-ms]'); if (!b) return;
    if (navigator.vibrate) navigator.vibrate(8);
    if (b.dataset.ms === 'more') return openDrawer();
    go(b.dataset.ms);
  });
  dr.addEventListener('click', e => {
    if (e.target.closest('[data-mclose]')) return closeDrawer();
    const b = e.target.closest('[data-s]'); if (b) { closeDrawer(); go(b.dataset.s); }
  });
  $('m-out').addEventListener('click', () => { closeDrawer(); logout('Sesión cerrada'); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !dr.hidden) closeDrawer(); });
  // Deslizar hacia abajo para cerrar
  let y0 = null; const sh = dr.querySelector('.msheet');
  sh.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
  sh.addEventListener('touchmove', e => { if (y0 === null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) sh.style.transform = 'translateY(' + dy + 'px)'; }, { passive: true });
  sh.addEventListener('touchend', e => { const dy = (e.changedTouches[0].clientY - (y0 || 0)); sh.style.transform = ''; y0 = null; if (dy > 90) closeDrawer(); });
}
function openDrawer() {
  const dr = $('mdrawer');
  $('m-grid').innerHTML = SECS.filter(x => !MAIN.includes(x[0]) && (!x[3] || isAdmin())).map(x => '<button type="button" data-s="' + x[0] + '"' + (x[0] === sec ? ' aria-current="true"' : '') + '><span class="mi">' + '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[x[0]] + '</svg></span><b>' + x[1] + '</b><small>' + x[2] + '</small></button>').join('');
  $('m-name').textContent = $('me-name').textContent; $('m-role').textContent = $('me-role').textContent;
  $('m-av').textContent = ($('me-name').textContent || '?').trim().charAt(0).toUpperCase();
  dr.hidden = false; requestAnimationFrame(() => dr.classList.add('on')); document.body.classList.add('mlock');
}
function closeDrawer() {
  const dr = $('mdrawer'); if (!dr || dr.hidden) return;
  dr.classList.remove('on'); document.body.classList.remove('mlock'); setTimeout(() => { if (!dr.classList.contains('on')) dr.hidden = true; }, 260);
}
function mobileNavSync() {
  const nav = $('mnav'); if (!nav) return;
  for (const b of nav.querySelectorAll('[data-ms]')) b.setAttribute('aria-current', b.dataset.ms === sec || (b.dataset.ms === 'more' && !MAIN.includes(sec)));
}

function boot() {
  $('boot').hidden = true; $('login').hidden = true; $('app').hidden = false;
  if (location.hash === '#crear') history.replaceState(null, '', location.pathname);
  $('anav').innerHTML = SECS.filter(x => !x[3] || isAdmin()).map(x => '<button type="button" data-s="' + x[0] + '"><svg viewBox="0 0 24 24">' + IC[x[0]] + '</svg>' + x[1] + (x[0] === 'rev' ? '<span class="badge" id="nb">0</span>' : '') + '</button>').join('');
  $('adm-url').textContent = ADMIN_URL + '#crear';
  mobileNav();
  bump(); go(sec);
  if (!booted) {
    booted = true;
    db.channel('panel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deals' }, reloadSoon)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity' }, reloadSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, reloadSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'flyers' }, reloadSoon)
      .subscribe();
  }
}

/* ---------- Publicar / editar ---------- */
$('fa').innerHTML = formHTML('a', 'Nueva promoción', 'Publicar ahora', '', true);
/* ---------- Importar una oferta desde un enlace (ofertu, Amazon u otra página) ---------- */
$('fa').querySelector('h2').insertAdjacentHTML('afterend', '<div class="imp" id="imp"><div class="imp-h"><span class="imp-bolt" aria-hidden="true">⚡</span><div><b>Importar desde un enlace</b><small>Pega el link de compartir de ofertu u otra página de ofertas y llenamos el formulario.</small></div></div>' +
  '<div class="imp-row"><input id="imp-url" type="url" inputmode="url" placeholder="https://www.ofertu.co/ofertas/..." aria-label="Enlace de la oferta"><button type="button" class="btn" id="imp-go">Traer datos</button><button type="button" class="btn alt" id="imp-clr" title="Vaciar el link y el formulario">🧹 Limpiar</button></div><div id="imp-out" aria-live="polite"></div></div>');
const IMP_STEPS = ['Abriendo la página…', 'Buscando título y foto…', 'Leyendo precios y código…', 'Convirtiendo pesos a dólares…'];
let impT = null, impBusy = false;
const flash = id => { const el = $(id); if (!el) return; el.classList.remove('filled'); void el.offsetWidth; el.classList.add('filled'); };
async function importLink() {
  const url = $('imp-url').value.trim(), out = $('imp-out');
  if (!/^https:\/\/\S+\.\S+/i.test(url)) { out.innerHTML = '<p class="imp-msg bad">Pega un link completo que empiece por https://</p>'; $('imp-url').focus(); return; }
  if (impBusy) return; impBusy = true; $('imp-go').disabled = true; $('imp').classList.add('busy');
  let i = 0; out.innerHTML = '<div class="imp-load"><span class="imp-spin"></span><span id="imp-step">' + IMP_STEPS[0] + '</span></div><div class="imp-skel"><i></i><div><i></i><i></i><i></i></div></div>';
  clearInterval(impT); impT = setInterval(() => { i = Math.min(i + 1, IMP_STEPS.length - 1); const st = $('imp-step'); if (st) st.textContent = IMP_STEPS[i]; }, 1400);
  let r = null, err = '';
  try {
    const res = await Promise.race([db.functions.invoke('product-info', { body: { url } }), new Promise(ok => setTimeout(() => ok({ error: { message: 'timeout' } }), 30000))]);
    if (res.error) {
      let code = ''; const ctx = res.error.context;
      if (ctx && ctx.status === 404) code = 'nofn';
      else { try { const j = ctx && await ctx.json(); code = j && j.error; } catch (e) {} }
      err = code || (/timeout/.test(res.error.message) ? 'timeout' : /Failed to send|fetch|404|not found/i.test(res.error.message + ' ' + (res.error.name || '')) ? 'nofn' : 'fail');
    } else r = res.data;
  } catch (e) { err = 'nofn'; }
  clearInterval(impT); impBusy = false; $('imp-go').disabled = false; $('imp').classList.remove('busy');
  if (!err && (!r || !r.ok)) err = (r && r.error) || 'parse';
  if (err) {
    const M = {
      nofn: 'Falta activar el lector en Supabase (se hace una sola vez). <a href="https://github.com/gervipex/amazonsales/blob/main/supabase/functions/product-info/LEEME.md" target="_blank" rel="noopener">Ver los pasos</a>.',
      blocked: 'Esa página no deja leer sus datos desde un servidor. Llena los campos a mano.',
      fetch: 'No se pudo abrir esa página. Revisa el link o intenta de nuevo.',
      timeout: 'La página tardó demasiado. Intenta de nuevo.',
      auth: 'Tu sesión venció. Recarga el panel e inicia sesión.',
      url: 'Ese link no es válido.',
      parse: 'No encontramos los datos del producto en esa página. Llena los campos a mano.'
    };
    out.innerHTML = '<p class="imp-msg bad">⚠️ ' + (M[err] || 'No se pudieron traer los datos. Llena los campos a mano.') + '</p>'; return;
  }
  // Moneda: pesos → dólares con la misma tasa que usa la tienda.
  const cur = (r.currency || '').toUpperCase();
  let rate = adminRate || await window.CZ.copRate(settings).catch(() => null);
  if (!rate && cur === 'COP') rate = (await window.CZ.fetchRate().catch(() => null)) || Number(settings.cop_rate) || 4000;
  adminRate = adminRate || rate;
  const toUsd = v => v === null || v === undefined ? null : cur === 'COP' ? Math.round(v / rate * 100) / 100 : v;
  const now = cur === 'COP' || cur === 'USD' || !cur ? toUsd(r.price_now) : null, was = cur === 'COP' || cur === 'USD' || !cur ? toUsd(r.price_was) : null;
  const put = (id, v) => { if (v === null || v === undefined || v === '') return false; $(id).value = v; flash(id); return true; };
  const filled = [];
  if (put('a-title', (r.title || '').slice(0, 120))) filled.push('título');
  if (r.image && put('a-imgurl', r.image)) { window.CZ.imgPreview('a'); flash('a-prev'); filled.push('foto'); }
  if (put('a-was', was)) filled.push('precio antes');
  if (put('a-now', now)) filled.push('precio ahora');
  if (r.code) { put('a-code', r.code); filled.push('código'); if (r.code_included) { $('a-coff').value = ''; } }
  if (r.store) { const known = window.CZ.STORES.includes(r.store); $('a-store').value = known ? r.store : 'Otra tienda'; $('a-store2').value = known ? '' : r.store; $('a-store2-l').hidden = known; flash('a-store'); filled.push('tienda'); }
  if (r.shipping) { $('a-ship').value = r.shipping; flash('a-ship'); filled.push('envío'); }
  const isAmz = /(^|\.)amazon\./i.test((() => { try { return new URL(r.url || url).hostname; } catch (e) { return ''; } })());
  if (isAmz) { const c = window.CZ.amazonParse(r.url || url); put('a-link', c && c.asin ? c.clean : (r.url || url)); }
  copHint(); window.CZ.calcBox('a');
  const pct = r.price_was && r.price_now ? Math.round((1 - r.price_now / r.price_was) * 100) : (r.pct ? Math.round(r.pct) : 0);
  const fmtCop = v => '$' + Math.round(v).toLocaleString('es-CO');
  const line = (lab, orig, usd) => orig ? '<div><span>' + lab + '</span><b>' + (cur === 'COP' ? fmtCop(orig) + ' COP <i>→</i> ' + window.CZ.money(usd) : window.CZ.money(usd || orig) + (rate ? ' <i>≈</i> ' + window.CZ.cop(usd || orig, rate) + ' COP' : '')) + '</b></div>' : '';
  out.innerHTML = '<div class="imp-card">' + (r.image ? '<img src="' + esc(r.image) + '" alt="">' : '<span class="imp-noimg">📦</span>') +
    '<div class="imp-info"><b class="imp-t">' + esc(r.title || 'Sin título') + '</b>' +
    '<div class="imp-chips">' + (pct ? '<span class="c-off' + (pct > 50 ? ' fire' : '') + '">' + (pct > 50 ? '🔥 ' : '') + '-' + pct + '%</span>' : '') + (r.code ? '<span class="c-code">🎟️ ' + esc(r.code) + '</span>' : '') + (r.store ? '<span>🛒 ' + esc(r.store) + '</span>' : '') + (r.shipping ? '<span class="c-ship">🚚 ' + esc(window.CZ.shipTxt(r.shipping)) + '</span>' : '') + '</div>' +
    '<div class="imp-prices">' + line('Antes', r.price_was, was) + line('Oferta', r.price_now, now) + '</div>' +
    (r.code && r.code_included ? '<p class="imp-note">El precio de oferta ya incluye el código, por eso no hace falta poner el % del código.</p>' : '') +
    (cur && cur !== 'COP' && cur !== 'USD' ? '<p class="imp-note bad">Los precios vienen en ' + esc(cur) + '; escríbelos en dólares a mano.</p>' : '') +
    (cur === 'COP' ? '<p class="imp-note">Tasa usada: 1 USD = ' + fmtCop(rate) + ' COP (la misma de la tienda).</p>' : '') + '</div></div>' +
    '<p class="imp-msg ok">✅ Llenamos: ' + (filled.join(', ') || 'nada') + '. Revisa y ajusta lo que quieras.</p>' +
    (isAmz ? '' : '<p class="imp-msg warn">👉 Ahora pega en <b>Link de la promoción</b> tu link de Amazon con tu ID de afiliado.</p>');
  if (!isAmz) { flash('a-link'); $('a-link').classList.add('need'); }
}
// Limpiar: vacía el link y lo que se llenó, para meter otra oferta sin recargar.
function clearImport(keepFocus) {
  impBusy = false; clearInterval(impT);
  if (!editing) resetA();
  else {
    for (const id of ['a-title', 'a-link', 'a-code', 'a-coff', 'a-was', 'a-now', 'a-imgurl', 'a-desc']) if ($(id)) $(id).value = '';
    $('a-ship').value = ''; $('a-store').value = 'Amazon'; $('a-store2').value = ''; $('a-store2-l').hidden = true;
    window.CZ.imgPreview('a'); $('a-calc').hidden = true; $('a-cop').textContent = ''; $('a-link').classList.remove('need');
  }
  $('imp-url').value = ''; $('imp-out').innerHTML = ''; $('imp').classList.remove('busy'); $('imp-go').disabled = false;
  if ($('a-desc-n')) $('a-desc-n').textContent = '0 / 2000';
  if (keepFocus) $('imp-url').focus();
}
$('imp-clr').addEventListener('click', () => { clearImport(true); toast('Formulario limpio'); });
$('imp-url').addEventListener('input', () => { if (!$('imp-url').value.trim() && $('imp-out').innerHTML) clearImport(true); });
$('imp-go').addEventListener('click', importLink);
$('imp-url').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); importLink(); } });
$('imp-url').addEventListener('paste', () => setTimeout(importLink, 60));
$('a-link').addEventListener('input', () => $('a-link').classList.remove('need'));
let adminRate = null;
const copHint = async () => {
  const w = $('a-was').value, n = $('a-now').value; if (w === '' && n === '') { $('a-cop').textContent = ''; return; }
  if (settings.currency === 'usd' || settings.noCurrency) { $('a-cop').textContent = ''; return; }
  adminRate = adminRate || await window.CZ.copRate(settings);
  if (!adminRate) return;
  window.CZ.CALC.rate = adminRate; window.CZ.calcBox('a');
  $('a-cop').textContent = 'En la tienda se verá aprox.: ' + (w !== '' ? 'antes ' + window.CZ.cop(w, adminRate) + ' · ' : '') + (n !== '' ? 'ahora ' + window.CZ.cop(n, adminRate) : '') + ' COP';
};
$('fa').addEventListener('input', e => { if (e.target.id === 'a-was' || e.target.id === 'a-now') copHint(); });
const resetA = () => { $('fa').reset(); editing = null; $('a-save').textContent = 'Publicar ahora'; $('fa').querySelector('h2').textContent = 'Nueva promoción'; $('a-cancel').hidden = true; $('a-err').textContent = ''; $('a-cop').textContent = ''; $('a-calc').hidden = true; $('a-auto').hidden = true; $('imp-url').value = ''; $('imp-out').innerHTML = ''; $('a-link').classList.remove('need'); window.CZ.imgPreview('a'); };
$('a-cancel').addEventListener('click', () => { const back = editing && deals.find(x => x.id === editing); resetA(); go(back && back.status === 'pend' ? 'rev' : 'pro'); });

async function uploadImage(file) {
  const img = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = r.result; }; r.onerror = no; r.readAsDataURL(file); });
  const k = Math.min(1, 900 / img.width), cv = document.createElement('canvas');
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.82));
  const path = crypto.randomUUID() + '.jpg';
  const { error } = await db.storage.from('deal-images').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return db.storage.from('deal-images').getPublicUrl(path).data.publicUrl;
}

$('fa').addEventListener('submit', async e => {
  e.preventDefault(); const d = readForm('a'); if (!d) return;
  $('a-save').disabled = true;
  try {
    const f = $('a-img').files[0];
    if (f) d.image_url = await uploadImage(f);
    let r;
    if (editing) { const o = deals.find(x => x.id === editing); const wasPend = o && o.status === 'pend'; d.status = 'pub'; r = await window.CZ.saveDeal(x => db.from('deals').update(x).eq('id', editing), d); if (!r.error) toast(wasPend ? 'Revisada y publicada' : 'Cambios guardados'); }
    else { d.status = 'pub'; r = await window.CZ.saveDeal(x => db.from('deals').insert(x).select('id'), d); if (!r.error) toast('Promoción publicada'); }
    if (r.error) { $('a-err').textContent = humanError(r.error); return; }
    const newId = !editing && r.data && r.data[0] && r.data[0].id;
    resetA(); await loadAll(); go('pro');
    if (newId) igOffer(newId);
  } catch (er) { $('a-err').textContent = humanError(er); }
  finally { $('a-save').disabled = false; }
});

/* ---------- Listas ---------- */
const stOf = d => d.status === 'pub' && !live(d) ? 'exp' : d.status;
const PILL = { pub: 'Publicada', pend: 'Por revisar', rej: 'Rechazada', exp: 'Vencida' };
const actions = d => {
  const id = esc(d.id), s = stOf(d);
  if (s === 'pend') return '<button class="ap" data-a="ok" data-id="' + id + '">Aprobar</button><button data-a="ed" data-id="' + id + '">Revisar y editar</button><button class="rj" data-a="rj" data-id="' + id + '">Rechazar</button>';
  if (s === 'rej') return '<button data-a="back" data-id="' + id + '">Volver a revisar</button><button class="rj" data-a="del" data-id="' + id + '">Borrar</button>';
  return '<button data-a="igq" data-id="' + id + '" title="Copia el link y abre compartir con la imagen lista">📤 Compartir en IG</button><button data-a="ig" data-id="' + id + '" title="Elegir diseño de la imagen">📸 Diseño</button><button data-a="ed" data-id="' + id + '">Editar</button>' + (s === 'pub' ? '<button data-a="hide" data-id="' + id + '">Retirar</button>' : '') + '<button class="rj" data-a="del" data-id="' + id + '">Borrar</button>';
};
const item = (d, pill) => {
  const [et] = expTxt(d.expires_on), s = stOf(d);
  return '<div class="item"><div class="thumb">' + pic(d) + '</div><div><b>' + esc(d.title) + '</b><span class="meta">' + (pill ? '<span class="pill ' + s + '">' + PILL[s] + '</span>' : '') + (d.store ? esc(d.store) + ' · ' : '') + (d.code ? 'Código <b style="display:inline">' + esc(d.code) + '</b>' : 'Sin código') + ' · ' + (d.price_now !== null ? money(d.price_now) + ' · ' : '') + et + '</span><span class="meta">' + (d.submitted_by ? 'Enviada por ' + esc(d.submitted_by) + ' · ' : '') + '<a href="' + esc(safeUrl(d.link)) + '" target="_blank" rel="noopener">Abrir link para verificar</a>' + (d.reject_reason ? ' · Motivo: ' + esc(d.reject_reason) : '') + '</span>' + socLine(d) + '</div><div class="mini">' + actions(d) + '</div></div>';
};
const socLine = d => { const x = dstats[d.id]; return x && (+x.likes || +x.comments || +x.clicks || +x.ok || +x.ko) ? '<span class="meta">♥ ' + x.likes + ' · 💬 ' + x.comments + ' · ' + x.clicks + ' clics' + (+x.ok || +x.ko ? ' · Código: 👍 ' + x.ok + ' 👎 ' + x.ko : '') + '</span>' : ''; };
const emptyBox = t => '<div class="empty">' + t + '</div>';
const ago = t => { if (!t) return 'Nunca'; const m = Math.round((Date.now() - new Date(t)) / 60000); if (m < 1) return 'Ahora'; if (m < 60) return 'Hace ' + m + ' min'; const h = Math.round(m / 60); if (h < 24) return 'Hace ' + h + ' h'; return new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }); };
const logRows = a => a.length ? a.map(l => '<li><span><b>' + esc(l.actor_name) + '</b> ' + esc(l.action) + '</span><time>' + ago(l.at) + '</time></li>').join('') : '<li><span class="meta">Todavía no hay actividad.</span></li>';

const sum = k => Object.values(dstats).reduce((n, r) => n + Number(r[k] || 0), 0);
function renderAdmin() {
  if (!role) return;
  const pend = deals.filter(d => d.status === 'pend'), pub = deals.filter(d => d.status === 'pub' && live(d));
  const nb = $('nb'); if (nb) { nb.textContent = pend.length; nb.hidden = !pend.length; }
  const nb2 = $('nb2'); if (nb2) { nb2.textContent = pend.length; nb2.hidden = !pend.length; }
  const mine = profiles.find(p => p.id === me.id);
  $('me-name').textContent = (mine && mine.name) || me.email; $('me-role').textContent = ROLE[role] + ' · ' + me.email;
  $('undo').hidden = !undo;
  if (sec === 'res') {
    // Avisa qué archivos SQL faltan por correr en Supabase.
    const miss = [];
    if (settings.noCurrency) miss.push(['precios.sql', 'precios en pesos']);
    if (deals.length && !('store' in deals[0])) miss.push(['tiendas.sql', 'tienda de cada promoción']);
    if (deals.length && !('shipping' in deals[0])) miss.push(['envio.sql', 'tipo de envío']);
    if (!socialOk) miss.push(['social.sql', 'me gusta y comentarios']);
    if (!flyOk) miss.push(['flyers.sql', 'banners de la portada']);
    if (!igOk || (deals.length && !('code_off' in deals[0]))) miss.push(['codigo-historias.sql', 'descuento del código e historias compartidas']);
    $('migr').hidden = !miss.length;
    $('migr').innerHTML = miss.length ? '<b>Falta activar algo en la base de datos.</b> Abre cada archivo, toca <b>Raw</b>, copia todo, pégalo en Supabase › SQL Editor y dale <b>Run</b>:<ul>' + miss.map(m => '<li><a href="https://github.com/gervipex/amazonsales/blob/main/supabase/' + m[0] + '" target="_blank" rel="noopener">' + m[0] + '</a> · ' + m[1] + '</li>').join('') + '</ul>' : '';
    $('kpis').innerHTML = [[pend.length, 'Por revisar', 'hot'], [pub.length, 'Publicadas activas', ''], [pub.filter(d => d.code).length, 'Con código', ''], [sum('likes'), 'Me gusta', ''], [sum('clicks'), 'Clics a promociones', ''], [comments.filter(c => !c.hidden).length, 'Comentarios', '']].map(k => '<div class="kpi ' + k[2] + '"><span>' + k[1] + '</span><b>' + k[0] + '</b></div>').join('');
    $('res-pend').innerHTML = pend.length ? pend.slice(0, 3).map(d => item(d)).join('') : emptyBox('Nada pendiente.');
    const soon = pub.filter(d => d.expires_on).sort((a, b) => daysLeft(a.expires_on) - daysLeft(b.expires_on)).slice(0, 4);
    $('res-exp').innerHTML = soon.length ? soon.map(d => '<li><span>' + esc(d.title) + '</span><time>' + expTxt(d.expires_on)[0] + '</time></li>').join('') : '<li><span class="meta">Ninguna promoción con fecha de vencimiento.</span></li>';
    $('res-log').innerHTML = logRows(logs.slice(0, 6));
  }
  if (sec === 'rev') $('rev-list').innerHTML = pend.length ? pend.map(d => item(d)).join('') : emptyBox('No hay envíos por revisar. Cuando un visitante envíe una promoción, aparecerá aquí.');
  if (sec === 'pro') { const q = $('pq').value.trim().toLowerCase(), f = $('pst').value; const v = deals.filter(d => (f === 'all' || stOf(d) === f) && (!q || (d.title + ' ' + d.code).toLowerCase().includes(q))); $('pro-list').innerHTML = v.length ? v.map(d => item(d, 1)).join('') : emptyBox(deals.length ? 'No hay promociones con ese filtro.' : 'Aún no hay promociones. Usa "Publicar" para montar la primera.'); }
  if (sec === 'fly') renderFlyAdmin();
  if (sec === 'com') {
    const f = $('cst').value;
    const v = comments.filter(c => f === 'all' || (f === 'hid' ? c.hidden : !c.hidden));
    const t = id => { const d = deals.find(x => x.id === id); return d ? d.title : 'Promoción borrada'; };
    $('com-list').innerHTML = !socialOk ? emptyBox('Falta activar los comentarios en la base de datos: corre el archivo <b>supabase/social.sql</b> en Supabase › SQL Editor.')
      : v.length ? v.map(c => '<div class="item"><div class="thumb" style="font-weight:700;font-size:20px">' + esc((c.name || 'A').charAt(0).toUpperCase()) + '</div><div><b>' + esc(c.name || 'Anónimo') + (c.hidden ? ' <span class="pill rej">Oculto</span>' : '') + '</b><span class="meta" style="white-space:pre-line;color:var(--ink)">' + esc(c.body) + '</span><span class="meta">' + ago(c.created_at) + ' · en ' + esc(t(c.deal_id)) + '</span></div><div class="mini">' + (c.hidden ? '<button data-ch="0" data-cid="' + esc(c.id) + '">Mostrar</button>' : '<button data-ch="1" data-cid="' + esc(c.id) + '">Ocultar</button>') + '<button class="rj" data-cdel="' + esc(c.id) + '">Borrar</button></div></div>').join('')
      : emptyBox('No hay comentarios todavía.');
  }
  if (sec === 'act') $('act-log').innerHTML = logRows(logs);
  if (sec === 'usr') {
    $('u-body').innerHTML = profiles.map(u => { const self = u.id === me.id, own = u.role === 'owner'; return '<tr><td><b>' + esc(u.name || '(sin nombre)') + '</b>' + (self ? ' <span class="pill pub">Tú</span>' : '') + '<br><span class="meta">' + esc(u.email) + '</span></td><td>' + (own || self ? ROLE[u.role] : '<select data-role="' + esc(u.id) + '" aria-label="Rol"><option value="admin"' + (u.role === 'admin' ? ' selected' : '') + '>Administrador</option><option value="editor"' + (u.role === 'editor' ? ' selected' : '') + '>Editor</option></select>') + '</td><td>' + ago(u.last_seen) + '</td><td><div class="mini">' + (own && !self ? '' : '<button data-pw="' + esc(u.id) + '">Cambiar contraseña</button>') + (own || self ? '' : '<button class="rj" data-rm="' + esc(u.id) + '">Quitar</button>') + '</div></td></tr>'; }).join('');
    $('inv-wrap').hidden = !invites.length;
    $('inv-list').innerHTML = invites.length ? invites.map(i => '<li><span><b>' + esc(i.name || i.email) + '</b> ' + esc(i.email) + ' · ' + ROLE[i.role] + '</span><button class="linkbtn" data-uninv="' + esc(i.email) + '">Cancelar</button></li>').join('') : '<li><span class="meta">No hay invitaciones pendientes.</span></li>';
  }
  if (sec === 'cfg') { $('c-site').value = settings.site || ''; $('c-tag').value = settings.tagline || ''; $('c-aff').value = settings.affiliate_tag || ''; $('c-rev').checked = !!settings.require_review; $('c-price').checked = !!settings.show_prices;
    $('c-cur').value = settings.currency || 'cop'; $('c-auto').checked = settings.cop_auto !== false; $('c-rate').value = Math.round(settings.cop_rate || 4000);
    for (const id of ['c-cur', 'c-auto', 'c-rate']) $(id).disabled = !!settings.noCurrency;
    $('c-rate-hint').textContent = settings.noCurrency ? 'falta activar: corre supabase/precios.sql en Supabase › SQL Editor' : 'se usa si apagas la automática o si no se puede consultar';
    window.CZ.fetchRate().then(r => { if (r && !settings.noCurrency) $('c-rate-hint').textContent = 'tasa de hoy: 1 USD = $' + Math.round(r).toLocaleString('es-CO') + ' COP. La fija se usa si apagas la automática'; });
  }
  if (sec === 'me') renderMfa();
}
$('pq').addEventListener('input', renderAdmin); $('pst').addEventListener('change', renderAdmin);
$('cst').addEventListener('change', renderAdmin);
$('com-list').addEventListener('click', async e => {
  const h = e.target.closest('[data-ch]'), x = e.target.closest('[data-cdel]');
  if (h) {
    const hide = h.dataset.ch === '1';
    const { error } = await db.from('comments').update({ hidden: hide }).eq('id', h.dataset.cid);
    if (error) return toast(humanError(error));
    toast(hide ? 'Comentario oculto' : 'Comentario visible otra vez');
    db.rpc('log_action', { msg: (hide ? 'Ocultó' : 'Mostró') + ' un comentario' });
    await loadAll(); renderAdmin();
  }
  if (x) {
    if (!(await confirmBox('¿Borrar este comentario?', 'Se borra para siempre y deja de verse en la página.'))) return;
    const { error } = await db.from('comments').delete().eq('id', x.dataset.cdel);
    if (error) return toast(humanError(error));
    toast('Comentario borrado'); db.rpc('log_action', { msg: 'Borró un comentario' });
    await loadAll(); renderAdmin();
  }
});

const igMarks = {
  mark: async id => { igShared.add(id); if (!igOk) return; const r = await db.from('ig_shares').upsert({ deal_id: id, shared_at: new Date().toISOString() }); if (r.error) toast(humanError(r.error)); },
  unmark: async id => { igShared.delete(id); if (igOk) await db.from('ig_shares').delete().eq('deal_id', id); }
};
if (window.IG) window.IG.config(igMarks);
// Las marcas que quedaron guardadas solo en este navegador pasan a la base de datos.
let igMigrated = false;
async function igMigrate() {
  if (igMigrated || !igOk || !window.IG) return; igMigrated = true;
  const ids = [...window.IG.localDone()].filter(id => !igShared.has(id) && deals.some(d => d.id === id));
  if (!ids.length) return;
  const r = await db.from('ig_shares').upsert(ids.map(id => ({ deal_id: id }))); if (!r.error) { ids.forEach(id => igShared.add(id)); try { localStorage.removeItem('ofx-ig-done'); } catch (e) {} }
}
$('ig-batch').addEventListener('click', async () => { if (!window.IG) return; await igMigrate(); window.IG.batch(deals.filter(d => d.status === 'pub' && live(d)), settings, Object.assign({ shared: igShared, ok: igOk }, igMarks)); });
const igOffer = id => {
  const d = deals.find(x => x.id === id); if (!d || !window.IG) return;
  let o = $('igoffer'); if (o) o.remove();
  o = document.createElement('div'); o.id = 'igoffer'; o.className = 'igoffer'; o.setAttribute('role', 'status');
  o.innerHTML = '<span>✅ Publicada. ¿La compartes en Instagram?</span><button class="btn" type="button">📤 Compartir en Instagram</button><button class="btn alt" type="button">📸 Diseño</button><button class="x" type="button" aria-label="Cerrar">✕</button>';
  const bs = o.querySelectorAll('.btn');
  bs[0].onclick = () => { o.remove(); window.IG.quick(d, settings); };
  bs[1].onclick = () => { o.remove(); window.IG.open(d, settings); };
  o.querySelector('.x').onclick = () => o.remove();
  document.body.appendChild(o); setTimeout(() => o.isConnected && o.remove(), 15000);
};
const confirmBox = (t, m) => new Promise(ok => { const d = $('dlg-del'); $('del-t').textContent = t; $('del-m').textContent = m; d.returnValue = ''; d.onclose = () => ok(d.returnValue === 'ok'); d.showModal(); });
const run = async (p, okMsg) => { const { error } = await p; if (error) { toast(humanError(error)); return false; } if (okMsg) toast(okMsg); await loadAll(); renderAdmin(); return true; };
const pick = d => { const o = Object.assign({}, d); delete o.created_by; return o; };

$('app').addEventListener('click', async e => {
  const g = e.target.closest('[data-go]'); if (g) return go(g.dataset.go);
  const b = e.target.closest('[data-a]'); if (!b) return;
  const d = deals.find(x => x.id === b.dataset.id); if (!d) return; const a = b.dataset.a;
  if (a === 'igq') return window.IG && window.IG.quick(d, settings);
  if (a === 'ig') return window.IG && window.IG.open(d, settings);
  if (a === 'ed') { go('new'); editing = d.id; fillForm('a', d); copHint(); $('a-save').textContent = d.status === 'pend' ? 'Aprobar y publicar' : 'Guardar cambios'; $('fa').querySelector('h2').textContent = d.status === 'pend' ? 'Revisar promoción enviada' : 'Editar promoción'; $('a-cancel').hidden = false; $('a-title').focus(); return; }
  if (a === 'rj') { const dl = $('dlg'); $('r-why').value = ''; dl.returnValue = ''; dl.onclose = async () => { if (dl.returnValue !== 'ok') return; undo = { kind: 'upd', row: pick(d) }; await run(db.from('deals').update({ status: 'rej', reject_reason: $('r-why').value.trim() }).eq('id', d.id), 'Promoción rechazada'); }; dl.showModal(); return; }
  if (a === 'del' && !await confirmBox('¿Borrar esta promoción?', d.title + '. Podrás deshacerlo mientras sigas en esta pantalla.')) return;
  undo = { kind: a === 'del' ? 'del' : 'upd', row: pick(d) };
  if (a === 'ok') await run(db.from('deals').update({ status: 'pub' }).eq('id', d.id), 'Aprobada y publicada');
  if (a === 'hide') await run(db.from('deals').update({ status: 'pend' }).eq('id', d.id), 'Retirada: volvió a "Por revisar"');
  if (a === 'back') await run(db.from('deals').update({ status: 'pend', reject_reason: '' }).eq('id', d.id), 'Devuelta a revisión');
  if (a === 'del') await run(db.from('deals').delete().eq('id', d.id), 'Promoción borrada');
});
$('undo').addEventListener('click', async () => {
  if (!undo) return; const u = undo; undo = null;
  if (u.kind === 'del') await run(db.from('deals').insert(u.row), 'Promoción restaurada');
  else { const r = Object.assign({}, u.row); const id = r.id; delete r.id; await run(db.from('deals').update(r).eq('id', id), 'Cambio deshecho'); }
});

/* ---------- Equipo ---------- */
// Crear usuario: la cuenta queda lista para entrar, con el rol elegido.
const genPass = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; const a = crypto.getRandomValues(new Uint32Array(12)); return Array.from(a, n => c[n % c.length]).join(''); };
$('u-gen').addEventListener('click', () => { $('u-pass').value = genPass(); });
const accessText = (name, email, pass, r) => 'Hola ' + name + ', ya tienes acceso al panel de ' + (settings.site || 'Ofertix') + ' como ' + ROLE[r] + '.\n\n' +
  'Entra aquí: ' + ADMIN_URL + '\nCorreo: ' + email + '\nContraseña: ' + pass + '\n\nCuando entres, cámbiala en "Mi cuenta".';
$('fu').addEventListener('submit', async e => {
  e.preventDefault(); const err = m => { $('u-err').textContent = m; };
  const name = $('u-name').value.trim(), email = $('u-email').value.trim().toLowerCase(), pass = $('u-pass').value, r = $('u-role').value;
  if (!name) return err('Escribe el nombre.');
  if (!/^\S+@\S+\.\S+$/.test(email)) return err('Escribe un correo válido.');
  if (pass.length < 10) return err('La contraseña debe tener al menos 10 caracteres. Usa "Generar" si quieres una al azar.');
  if (profiles.some(p => p.email.toLowerCase() === email)) return err('Esa persona ya está en el equipo.');
  $('u-save').disabled = true;
  const { error } = await db.rpc('admin_create_user', { p_email: email, p_password: pass, p_name: name, p_role: r });
  $('u-save').disabled = false;
  if (error) return err(/admin_create_user/.test(error.message || '') ? 'Falta activar esta función: corre el archivo supabase/usuarios.sql en Supabase › SQL Editor.' : humanError(error));
  $('fu').reset(); err(''); toast('Usuario creado: ya puede entrar');
  const msg = accessText(name, email, pass, r);
  $('inv-share').hidden = false;
  $('inv-share').innerHTML = '<b>' + esc(name) + ' ya puede entrar.</b><span>Correo: <b style="display:inline">' + esc(email) + '</b> · Contraseña: <b style="display:inline">' + esc(pass) + '</b></span><span class="meta">Pásale estos datos. Esta contraseña no se vuelve a mostrar.</span>' +
    '<span class="mini"><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(msg) + '">WhatsApp</a>' +
    '<a class="btn alt" href="mailto:' + encodeURIComponent(email) + '?subject=' + encodeURIComponent('Tu acceso al panel de ' + (settings.site || 'Ofertix')) + '&body=' + encodeURIComponent(msg) + '">Correo</a>' +
    '<button type="button" class="btn alt" id="u-copy">Copiar datos</button></span>';
  $('u-copy').onclick = async () => { try { await navigator.clipboard.writeText(msg); toast('Datos copiados'); } catch (x) { toast('No se pudo copiar'); } };
  await loadAll(); renderAdmin();
});
$('pw-gen').addEventListener('click', () => { $('pw-new').value = genPass(); });
const askPassword = name => new Promise(ok => {
  const d = $('dlg-pw'); $('pw-t').textContent = 'Nueva contraseña para ' + name; $('pw-new').value = ''; $('pw-err').textContent = ''; d.returnValue = '';
  $('pw-ok').onclick = ev => { if ($('pw-new').value.length < 10) { ev.preventDefault(); $('pw-err').textContent = 'Mínimo 10 caracteres.'; } };
  d.onclose = () => ok(d.returnValue === 'ok' ? $('pw-new').value : null); d.showModal();
});
$('s-usr').addEventListener('change', async e => {
  const s = e.target.closest('[data-role]'); if (!s) return;
  await run(db.from('profiles').update({ role: s.value }).eq('id', s.dataset.role), 'Rol actualizado');
});
$('s-usr').addEventListener('click', async e => {
  const pw = e.target.closest('[data-pw]');
  if (pw) {
    const p = profiles.find(x => x.id === pw.dataset.pw); if (!p) return;
    const np = await askPassword(p.name || p.email); if (!np) return;
    const { error } = await db.rpc('admin_set_password', { p_user: p.id, p_password: np });
    if (error) return toast(humanError(error));
    try { await navigator.clipboard.writeText(np); } catch (x) {}
    toast('Contraseña cambiada (copiada). Pásasela a ' + (p.name || p.email)); return;
  }
  const rm = e.target.closest('[data-rm]'), rs = e.target.closest('[data-reset]'), ui = e.target.closest('[data-uninv]');
  if (rm) { const p = profiles.find(x => x.id === rm.dataset.rm); if (p && await confirmBox('¿Quitar a ' + (p.name || p.email) + ' del equipo?', 'Se borra su cuenta y ya no podrá entrar al panel.')) { const { error } = await db.rpc('admin_delete_user', { p_user: p.id }); if (error) toast(humanError(error)); else { toast('Quitado del equipo'); await loadAll(); renderAdmin(); } } }
  if (rs) { const { error } = await db.auth.resetPasswordForEmail(rs.dataset.reset, { redirectTo: ADMIN_URL }); toast(error ? humanError(error) : 'Le enviamos un correo para cambiar su contraseña'); }
  if (ui) await run(db.from('invitations').delete().eq('email', ui.dataset.uninv), 'Invitación cancelada');
});

/* ---------- Mi cuenta ---------- */
$('fp').addEventListener('submit', async e => {
  e.preventDefault(); const err = m => { $('p-err').textContent = m; };
  const p = $('p-new').value;
  if (!strong(p)) return err('Usa al menos 10 caracteres, con letras y números.');
  if (p !== $('p-new2').value) return err('Las contraseñas no coinciden.');
  const { error } = await db.auth.updateUser({ password: p });
  if (error) return err(humanError(error));
  $('fp').reset(); err(''); await db.rpc('log_action', { msg: 'Cambió su contraseña' }); toast('Contraseña cambiada');
});
let enrolling = null;
async function renderMfa() {
  const box = $('mfa-box');
  if (enrolling) return;
  const { data } = await db.auth.mfa.listFactors();
  const f = data && data.totp && data.totp.find(x => x.status === 'verified');
  if (f) {
    box.innerHTML = '<p style="margin:0"><span class="pill pub">Activada</span> Te pedimos un código de tu app cada vez que entras.</p><div class="acts"><button class="btn alt" type="button" id="mfa-off">Desactivar</button></div>';
    $('mfa-off').onclick = async () => { if (role !== 'editor' && !await confirmBox('¿Desactivar la verificación en dos pasos?', 'Tu cuenta quedará protegida solo con la contraseña.')) return; const { error } = await db.auth.mfa.unenroll({ factorId: f.id }); if (error) return toast(humanError(error)); await db.rpc('log_action', { msg: 'Desactivó la verificación en dos pasos' }); toast('Verificación desactivada'); renderMfa(); };
  } else {
    box.innerHTML = '<p class="meta" style="margin:0">Además de la contraseña, se pedirá un código de 6 dígitos de una app como Google Authenticator o Microsoft Authenticator. Recomendado para el dueño y los administradores.</p><div class="acts"><button class="btn" type="button" id="mfa-on">Activar</button></div>';
    $('mfa-on').onclick = async () => {
      if (data && data.totp) for (const x of data.totp.filter(x => x.status !== 'verified')) await db.auth.mfa.unenroll({ factorId: x.id });
      const { data: en, error } = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Panel ' + Date.now() });
      if (error) return toast(humanError(error));
      enrolling = en.id;
      box.innerHTML = '<p style="margin:0">1. Escanea este código con tu app autenticadora.</p><img class="qr" alt="Código QR para la app autenticadora" src="' + esc(en.totp.qr_code) + '"><p class="meta" style="margin:0">¿No puedes escanear? Escribe esta clave en la app: <code>' + esc(en.totp.secret) + '</code></p><label>2. Escribe el código de 6 dígitos que muestra la app<input id="mfa-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></label><p class="err" id="mfa-err"></p><div class="acts"><button class="btn" type="button" id="mfa-ok">Confirmar</button><button class="btn alt" type="button" id="mfa-x">Cancelar</button></div>';
      $('mfa-ok').onclick = async () => { const { error: er } = await db.auth.mfa.challengeAndVerify({ factorId: enrolling, code: $('mfa-code').value.trim() }); if (er) { $('mfa-err').textContent = 'Código incorrecto. Intenta con el siguiente que muestre la app.'; return; } enrolling = null; await db.rpc('log_action', { msg: 'Activó la verificación en dos pasos' }); toast('Verificación en dos pasos activada'); renderMfa(); };
      $('mfa-x').onclick = async () => { await db.auth.mfa.unenroll({ factorId: enrolling }); enrolling = null; renderMfa(); };
    };
  }
}

/* ---------- Ajustes ---------- */
$('fc').addEventListener('submit', async e => {
  e.preventDefault();
  const v = { site: $('c-site').value.trim() || 'Ofertix', tagline: $('c-tag').value.trim(), affiliate_tag: $('c-aff').value.trim(), require_review: $('c-rev').checked, show_prices: true, updated_at: new Date().toISOString() };
  if (!settings.noCurrency) { const r = Number($('c-rate').value); if (!(r >= 1000 && r <= 20000)) return toast('Escribe una tasa fija entre 1.000 y 20.000 pesos'); Object.assign(v, { currency: $('c-cur').value, cop_auto: $('c-auto').checked, cop_rate: r }); }
  if (await run(db.from('settings').update(v).eq('id', 1), 'Ajustes guardados')) await db.rpc('log_action', { msg: 'Actualizó los ajustes' });
});
$('b-copy').addEventListener('click', async () => {
  const t = JSON.stringify({ app: 'ofertix', v: 2, deals: deals.map(pick) });
  try { await navigator.clipboard.writeText(t); toast('Respaldo copiado: ' + deals.length + ' promociones'); }
  catch (e) { $('b-in').value = t; $('b-in').select(); toast('Selecciona el texto y cópialo'); }
});
$('b-load').addEventListener('click', async () => {
  let o; try { o = JSON.parse($('b-in').value); } catch (e) { return toast('Ese texto no es un respaldo válido'); }
  if (!o || !Array.isArray(o.deals)) return toast('Ese texto no es un respaldo válido');
  const keys = ['id', 'status', 'title', 'link', 'code', 'price_was', 'price_now', 'category', 'expires_on', 'description', 'image_url', 'submitted_by', 'reject_reason'];
  const rows = o.deals.filter(d => d && d.title && d.link).map(d => Object.fromEntries(keys.filter(k => d[k] !== undefined).map(k => [k, d[k]])));
  const { error } = await db.from('deals').upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
  if (error) return toast(humanError(error));
  await db.rpc('log_action', { msg: 'Cargó un respaldo de ' + rows.length + ' promociones' });
  $('b-in').value = ''; toast('Respaldo cargado'); await loadAll(); renderAdmin();
});

/* ---------- Arranque ---------- */
if (db) {
  db.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') setTimeout(() => setMode('recover'), 0); });
  db.auth.getSession().then(async ({ data }) => {
    if (/type=recovery/.test(location.hash)) return setMode('recover');
    if (data.session) await afterSignIn();
    else setMode(location.hash === '#crear' ? 'up' : 'in');
  });
}

/* ---------- Flyers ---------- */
{
  const F = window.FLY;
  const DEST = [['#ofertas', 'Todas las ofertas'], ['#top', 'Las más populares'], ['#exp', 'Las que vencen pronto'], ['#enviar', 'Enviar promoción']].concat(window.CZ.CATS.map(c => ['#cat-' + c[0], 'Categoría: ' + c[1]])).concat([['url', 'Otro link (https://...)'], ['', 'Sin botón']]);
  $('ff-dest').innerHTML = DEST.map(d => '<option value="' + d[0] + '">' + d[1] + '</option>').join('');
  $('ff-theme').innerHTML = F.THEMES.map(t => '<option value="' + t[0] + '">' + t[1] + '</option>').join('');
  $('ff-art').innerHTML = F.ARTS.map(t => '<option value="' + t[0] + '">' + t[1] + '</option>').join('');
  let fEdit = null, fImg = '';
  const formVal = () => {
    const dest = $('ff-dest').value;
    return { kicker: $('ff-kick').value.trim(), title: $('ff-title').value.trim(), body: $('ff-body').value.trim(), cta: $('ff-cta').value.trim(),
      link: dest === 'url' ? $('ff-url').value.trim() : dest, theme: $('ff-theme').value, art: $('ff-art').value, active: $('ff-active').checked };
  };
  const preview = () => {
    $('ff-url-l').hidden = $('ff-dest').value !== 'url';
    const v = formVal(); const fu = $('ff-imgurl').value.trim(); v.image_url = $('ff-rmimg').checked ? '' : (/^https:\/\//i.test(fu) ? fu : fImg);
    if (!v.title) v.title = 'Título del banner';
    $('ff-prev').innerHTML = F.slide(v, 1, 'h3');
  };
  const fill = f => {
    fEdit = f ? f.id : null; fImg = (f && f.image_url) || '';
    $('ff-h').textContent = f ? 'Editar banner' : 'Nuevo banner';
    $('ff-kick').value = f ? f.kicker : ''; $('ff-title').value = f ? f.title : ''; $('ff-body').value = f ? f.body : ''; $('ff-cta').value = f ? f.cta : 'Ver ofertas';
    const l = f ? f.link : '#ofertas', known = DEST.some(d => d[0] === l && d[0] !== 'url');
    $('ff-dest').value = known ? l : 'url'; $('ff-url').value = known ? '' : l;
    $('ff-theme').value = f ? f.theme : 'morado'; $('ff-art').value = f ? f.art : 'regalo';
    $('ff-active').checked = f ? f.active : true; $('ff-img').value = ''; $('ff-imgurl').value = ''; $('ff-rmimg').checked = false; $('ff-rmimg-l').hidden = !fImg; $('ff-err').textContent = '';
    preview();
  };
  $('ff').addEventListener('input', preview); $('ff').addEventListener('change', preview);
  $('fly-new').addEventListener('click', () => { fill(null); $('ff-title').focus(); });
  $('ff-cancel').addEventListener('click', () => fill(null));
  $('ff').addEventListener('submit', async e => {
    e.preventDefault();
    if (!flyOk) return ($('ff-err').textContent = 'Primero corre supabase/flyers.sql en Supabase › SQL Editor.');
    const v = formVal();
    if (v.title.length < 2) return ($('ff-err').textContent = 'Escribe el título.');
    if ($('ff-dest').value === 'url' && !/^https:\/\/\S+\.\S+/i.test(v.link)) return ($('ff-err').textContent = 'El link debe empezar por https://');
    $('ff-save').disabled = true;
    try {
      const file = $('ff-img').files[0];
      const fu = $('ff-imgurl').value.trim();
      if (fu && !/^https:\/\/\S+$/i.test(fu)) { $('ff-err').textContent = 'El link de la imagen debe empezar por https://'; return; }
      v.image_url = file ? await uploadImage(file) : ($('ff-rmimg').checked ? '' : (fu || fImg));
      if (!fEdit) v.position = flys.length ? Math.max(...flys.map(f => f.position)) + 1 : 0;
      const r = fEdit ? await db.from('flyers').update(v).eq('id', fEdit) : await db.from('flyers').insert(v);
      if (r.error) { $('ff-err').textContent = humanError(r.error); return; }
      db.rpc('log_action', { msg: (fEdit ? 'Editó el banner “' : 'Creó el banner “') + v.title + '”' });
      toast(fEdit ? 'Banner actualizado' : 'Banner creado'); fill(null); await loadAll(); renderAdmin();
    } catch (er) { $('ff-err').textContent = humanError(er); }
    finally { $('ff-save').disabled = false; }
  });
  window.renderFlyAdmin = () => {
    if (!flyOk) { $('fly-note').innerHTML = 'Para manejar los banners desde aquí, corre el archivo <b>supabase/flyers.sql</b> en Supabase › SQL Editor. Mientras tanto la página muestra los banners de ejemplo.'; $('fly-list').innerHTML = ''; return; }
    const on = flys.filter(f => f.active).length;
    $('fly-note').textContent = on ? on + (on === 1 ? ' banner visible' : ' banners visibles') + '. Rotan solos cada 6 segundos, en este orden.' : 'No hay banners visibles, así que la página muestra los 6 de ejemplo.';
    $('fly-list').innerHTML = (flys.length ? flys.map((f, i) => '<div class="item fitem' + (f.active ? '' : ' off') + '"><div class="thumb"><div class="fthumb t-' + esc(f.theme) + '">' + (F.ART[f.art] || '') + '</div></div><div><b>' + esc(f.title) + '</b><span class="meta">' + (f.active ? 'Visible' : 'Oculto') + (f.link ? ' · botón: ' + esc(f.cta) : '') + '</span></div><div class="mini">' +
      '<button data-fup="' + i + '" aria-label="Subir"' + (i ? '' : ' disabled') + '>↑</button><button data-fdown="' + i + '" aria-label="Bajar"' + (i < flys.length - 1 ? '' : ' disabled') + '>↓</button>' +
      '<button data-fed="' + esc(f.id) + '">Editar</button><button data-ftog="' + esc(f.id) + '">' + (f.active ? 'Ocultar' : 'Mostrar') + '</button><button class="rj" data-fdel="' + esc(f.id) + '">Borrar</button></div></div>').join('') : '') +
      (flys.length ? '' : '<div class="empty">Aún no tienes banners propios.<br><button class="btn" type="button" id="fly-seed" style="margin-top:12px">Copiar los 6 de ejemplo para editarlos</button></div>');
    if (!$('ff-prev').innerHTML) fill(null);
  };
  $('fly-list').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'fly-seed') { await run(db.from('flyers').insert(F.DEFAULTS.map((f, i) => ({ ...f, position: i }))), 'Listo: ahora puedes editarlos'); return; }
    if (b.dataset.fed) { fill(flys.find(f => f.id === b.dataset.fed)); $('ff').scrollIntoView({ behavior: 'smooth' }); return; }
    if (b.dataset.ftog) { const f = flys.find(x => x.id === b.dataset.ftog); await run(db.from('flyers').update({ active: !f.active }).eq('id', f.id), f.active ? 'Banner oculto' : 'Banner visible'); return; }
    if (b.dataset.fdel) { const f = flys.find(x => x.id === b.dataset.fdel); if (await confirmBox('¿Borrar el banner “' + f.title + '”?', 'Deja de verse en la página.')) { await run(db.from('flyers').delete().eq('id', f.id), 'Banner borrado'); if (fEdit === f.id) fill(null); } return; }
    const up = b.dataset.fup, dn = b.dataset.fdown;
    if (up !== undefined || dn !== undefined) {
      const i = +(up ?? dn), j = up !== undefined ? i - 1 : i + 1; if (j < 0 || j >= flys.length) return;
      const order = flys.slice(); [order[i], order[j]] = [order[j], order[i]];
      const res = await Promise.all(order.map((f, k) => f.position === k ? null : db.from('flyers').update({ position: k }).eq('id', f.id)).filter(Boolean));
      const bad = res.find(r => r.error); if (bad) toast(humanError(bad.error));
      await loadAll(); renderAdmin();
    }
  });
}
}
