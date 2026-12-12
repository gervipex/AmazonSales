// Utilidades compartidas por la tienda y el panel.
(function () {
  const cfg = window.OFERTIX_CONFIG || {};
  const ready = cfg.supabaseUrl && !cfg.supabaseUrl.includes('TU-PROYECTO') && cfg.supabaseKey && !cfg.supabaseKey.includes('TU-CLAVE');
  // La sesión vive solo mientras la pestaña esté abierta: al cerrarla hay que volver a iniciar sesión.
  const IDLE_MS = 30 * 60000;
  try {
    Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k));
    const last = Number(sessionStorage.getItem('ofx-last') || 0);
    if (last && Date.now() - last > IDLE_MS) { Object.keys(sessionStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => sessionStorage.removeItem(k)); sessionStorage.removeItem('ofx-last'); }
  } catch (e) {}
  const store = (() => { try { sessionStorage.setItem('ofx-t', '1'); sessionStorage.removeItem('ofx-t'); return sessionStorage; } catch (e) { return undefined; } })();
  const db = ready && window.supabase ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { storage: store, persistSession: true, autoRefreshToken: true } }) : null;

  const CATS = [
    ['tec', 'Tecnología'], ['cel', 'Celulares y accesorios'], ['compu', 'Computación'], ['audio', 'Audio y audífonos'], ['gamer', 'Videojuegos y gaming'],
    ['hogar', 'Hogar y cocina'], ['electro', 'Electrodomésticos'], ['herram', 'Herramientas'], ['jardin', 'Jardín y exteriores'],
    ['belleza', 'Belleza'], ['maquillaje', 'Maquillaje'], ['facial', 'Cuidado facial'], ['capilar', 'Cuidado capilar'], ['manos', 'Cuidado de manos y uñas'], ['personal', 'Cuidado personal'], ['perfumes', 'Perfumes'],
    ['moda', 'Ropa y calzado'], ['bolsos', 'Bolsos y accesorios'], ['joyas', 'Joyería y relojes'],
    ['salud', 'Salud y suplementos'], ['dep', 'Deportes y fitness'], ['bebes', 'Bebés'], ['jug', 'Juguetes'], ['mascotas', 'Mascotas'],
    ['libros', 'Libros'], ['oficina', 'Oficina y papelería'], ['auto', 'Automotriz'], ['viajes', 'Viajes y maletas'],
    ['otros', 'Otros']
  ];
  // Grupos del menú de la tienda: las promociones guardan la categoría de siempre, el grupo solo las junta.
  const GROUPS = [
    ['tecno', 'Tecnología', 'tec', ['tec', 'cel', 'compu', 'audio', 'gamer']],
    ['bcuid', 'Belleza y cuidado', 'belleza', ['belleza', 'maquillaje', 'facial', 'capilar', 'manos', 'personal', 'perfumes']],
    ['casa', 'Hogar', 'hogar', ['hogar', 'electro', 'herram', 'jardin']],
    ['vestir', 'Moda', 'moda', ['moda', 'bolsos', 'joyas']],
    ['vida', 'Salud y deporte', 'salud', ['salud', 'dep']],
    ['peques', 'Bebés y juguetes', 'jug', ['bebes', 'jug']],
    ['pets', 'Mascotas', 'mascotas', ['mascotas']],
    ['mas', 'Más', 'otros', ['libros', 'oficina', 'auto', 'viajes', 'otros']]
  ];
  const groupOf = k => GROUPS.find(g => g[3].includes(k)) || GROUPS[GROUPS.length - 1];
  const STORES = ['Amazon', 'Mercado Libre', 'Walmart', 'AliExpress', 'SHEIN', 'Temu', 'Falabella', 'Éxito', 'Alkosto', 'eBay', 'Otra tienda'];
  const SHIP = [['', 'No especificado'], ['prime', 'Envío gratis con Prime'], ['gratis', 'Envío gratis (ej. compras desde US$35)'], ['costo', 'Con costo de envío']];
  const shipTxt = k => ({ prime: 'Envío gratis con Prime', gratis: 'Envío gratis', costo: 'Con costo de envío' }[k] || '');
  const catName = k => (CATS.find(c => c[0] === k) || CATS[CATS.length - 1])[1];
  const ICON = {
    tec: '<svg viewBox="0 0 64 64"><rect x="10" y="12" width="44" height="30" rx="4" fill="#33204a"/><rect x="14" y="16" width="36" height="22" rx="2" fill="#7fb2ff"/><path d="M4 46h56l-4 6H8z" fill="#33204a"/></svg>',
    hogar: '<svg viewBox="0 0 64 64"><rect x="16" y="18" width="30" height="36" rx="5" fill="#33204a"/><path d="M46 26h6a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-6" stroke="#33204a" stroke-width="4" fill="none"/><rect x="20" y="26" width="22" height="20" rx="3" fill="#ff9a62"/><path d="M24 6q4 5 0 9M32 6q4 5 0 9" stroke="#b4a9c1" stroke-width="3" fill="none"/></svg>',
    moda: '<svg viewBox="0 0 64 64"><path d="M22 8 8 18l6 12 6-4v30h24V26l6 4 6-12L42 8c-2 6-6 8-10 8s-8-2-10-8z" fill="#c13dff"/></svg>',
    belleza: '<svg viewBox="0 0 64 64"><rect x="24" y="26" width="16" height="30" rx="3" fill="#ff3d8b"/><rect x="26" y="12" width="12" height="14" rx="2" fill="#33204a"/></svg>',
    jug: '<svg viewBox="0 0 64 64"><rect x="8" y="34" width="20" height="20" rx="2" fill="#00a3a3"/><rect x="28" y="34" width="20" height="20" rx="2" fill="#ffb020"/><rect x="18" y="14" width="20" height="20" rx="2" fill="#e8293f"/><circle cx="14" cy="34" r="3" fill="#00a3a3"/><circle cx="34" cy="34" r="3" fill="#ffb020"/></svg>',
    dep: '<svg viewBox="0 0 64 64"><rect x="4" y="27" width="8" height="10" rx="2" fill="#33204a"/><rect x="52" y="27" width="8" height="10" rx="2" fill="#33204a"/><rect x="12" y="18" width="9" height="28" rx="2" fill="#3d9a00"/><rect x="43" y="18" width="9" height="28" rx="2" fill="#3d9a00"/><rect x="21" y="29" width="22" height="6" fill="#33204a"/></svg>',
    cel: '<svg viewBox="0 0 64 64"><rect x="18" y="6" width="28" height="52" rx="6" fill="#33204a"/><rect x="22" y="12" width="20" height="36" rx="2" fill="#7fb2ff"/><circle cx="32" cy="53" r="2.5" fill="#fff"/></svg>',
    compu: '<svg viewBox="0 0 64 64"><rect x="8" y="10" width="48" height="32" rx="4" fill="#33204a"/><rect x="12" y="14" width="40" height="24" rx="2" fill="#5ef2c2"/><rect x="26" y="42" width="12" height="8" fill="#33204a"/><rect x="18" y="50" width="28" height="5" rx="2" fill="#33204a"/></svg>',
    audio: '<svg viewBox="0 0 64 64"><path d="M12 38V32a20 20 0 0 1 40 0v6" stroke="#33204a" stroke-width="6" fill="none"/><rect x="8" y="34" width="12" height="20" rx="5" fill="#e8293f"/><rect x="44" y="34" width="12" height="20" rx="5" fill="#e8293f"/></svg>',
    gamer: '<svg viewBox="0 0 64 64"><path d="M14 22h36a10 10 0 0 1 10 11l-2 12a6 6 0 0 1-10 3l-6-6H22l-6 6a6 6 0 0 1-10-3L4 33a10 10 0 0 1 10-11z" fill="#7b2ff7"/><path d="M18 30v10M13 35h10" stroke="#fff" stroke-width="4"/><circle cx="44" cy="31" r="3" fill="#ffe14d"/><circle cx="50" cy="37" r="3" fill="#5ef2c2"/></svg>',
    electro: '<svg viewBox="0 0 64 64"><rect x="14" y="6" width="36" height="52" rx="5" fill="#33204a"/><circle cx="32" cy="36" r="13" fill="#7fb2ff"/><circle cx="32" cy="36" r="7" fill="#cfe2ff"/><circle cx="21" cy="14" r="2.5" fill="#ffe14d"/><circle cx="29" cy="14" r="2.5" fill="#5ef2c2"/></svg>',
    herram: '<svg viewBox="0 0 64 64"><path d="M40 8a12 12 0 0 0-11 16L8 45l11 11 21-21a12 12 0 0 0 16-11l-7 7-8-2-2-8z" fill="#ff7a1a"/></svg>',
    jardin: '<svg viewBox="0 0 64 64"><path d="M32 30C18 30 12 18 14 8c12 0 20 8 18 22zM32 30c14 0 20-12 18-22-12 0-20 8-18 22z" fill="#3d9a00"/><path d="M32 22v20" stroke="#3d9a00" stroke-width="4"/><path d="M18 40h28l-4 18H22z" fill="#c0612b"/></svg>',
    maquillaje: '<svg viewBox="0 0 64 64"><rect x="24" y="30" width="16" height="28" rx="3" fill="#33204a"/><path d="M26 30V14l12-8v24z" fill="#e8293f"/></svg>',
    facial: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#ffd2b3"/><circle cx="24" cy="28" r="3" fill="#33204a"/><circle cx="40" cy="28" r="3" fill="#33204a"/><path d="M24 40q8 7 16 0" stroke="#e8293f" stroke-width="3" fill="none"/><circle cx="18" cy="38" r="4" fill="#ff9ab5"/><circle cx="46" cy="38" r="4" fill="#ff9ab5"/></svg>',
    capilar: '<svg viewBox="0 0 64 64"><rect x="22" y="22" width="20" height="36" rx="6" fill="#00a3a3"/><rect x="26" y="10" width="12" height="12" rx="2" fill="#33204a"/><path d="M38 14h10" stroke="#33204a" stroke-width="4"/><rect x="26" y="32" width="12" height="14" rx="2" fill="#fff"/></svg>',
    manos: '<svg viewBox="0 0 64 64"><rect x="26" y="26" width="12" height="32" rx="3" fill="#ff3d8b"/><rect x="28" y="12" width="8" height="14" rx="2" fill="#33204a"/><path d="M30 6h4v6h-4z" fill="#33204a"/></svg>',
    personal: '<svg viewBox="0 0 64 64"><rect x="10" y="26" width="30" height="20" rx="10" fill="#7fb2ff"/><circle cx="46" cy="18" r="6" fill="#cfe2ff"/><circle cx="52" cy="30" r="4" fill="#cfe2ff"/><circle cx="42" cy="8" r="3" fill="#cfe2ff"/></svg>',
    perfumes: '<svg viewBox="0 0 64 64"><rect x="16" y="24" width="32" height="34" rx="8" fill="#c13dff"/><rect x="26" y="12" width="12" height="12" rx="2" fill="#33204a"/><rect x="22" y="34" width="20" height="12" rx="3" fill="#ffffff88"/></svg>',
    bolsos: '<svg viewBox="0 0 64 64"><path d="M22 24a10 10 0 0 1 20 0" stroke="#33204a" stroke-width="4" fill="none"/><path d="M10 24h44l-4 32H14z" fill="#ff7a1a"/><rect x="28" y="32" width="8" height="6" rx="1" fill="#ffe14d"/></svg>',
    joyas: '<svg viewBox="0 0 64 64"><path d="M14 22l10-12h16l10 12-18 32z" fill="#5ef2c2"/><path d="M14 22h36M24 10l8 12 8-12M32 22v32" stroke="#00a3a3" stroke-width="2" fill="none"/></svg>',
    salud: '<svg viewBox="0 0 64 64"><rect x="10" y="22" width="44" height="20" rx="10" fill="#fff" stroke="#33204a" stroke-width="3"/><path d="M32 22v20" stroke="#33204a" stroke-width="3"/><path d="M12 32a10 10 0 0 1 10-10h10v20H22a10 10 0 0 1-10-10z" fill="#e8293f"/></svg>',
    bebes: '<svg viewBox="0 0 64 64"><rect x="22" y="22" width="20" height="34" rx="8" fill="#7fb2ff"/><rect x="24" y="14" width="16" height="8" rx="2" fill="#ffe14d"/><path d="M28 14q4-10 8 0" fill="#ff9ab5"/><path d="M26 34h12M26 42h12" stroke="#fff" stroke-width="2"/></svg>',
    mascotas: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="42" rx="13" ry="11" fill="#c0612b"/><circle cx="16" cy="28" r="6" fill="#c0612b"/><circle cx="48" cy="28" r="6" fill="#c0612b"/><circle cx="25" cy="16" r="6" fill="#c0612b"/><circle cx="39" cy="16" r="6" fill="#c0612b"/></svg>',
    libros: '<svg viewBox="0 0 64 64"><path d="M8 12h20a4 4 0 0 1 4 4v38a4 4 0 0 0-4-4H8z" fill="#e8293f"/><path d="M56 12H36a4 4 0 0 0-4 4v38a4 4 0 0 1 4-4h20z" fill="#7b2ff7"/></svg>',
    oficina: '<svg viewBox="0 0 64 64"><path d="M12 52l6-18 26-26 12 12-26 26z" fill="#ffb020"/><path d="M12 52l6-18 12 12z" fill="#ffd2b3"/><path d="M12 52l3-9 6 6z" fill="#33204a"/></svg>',
    auto: '<svg viewBox="0 0 64 64"><path d="M8 38l6-14h36l6 14v10H8z" fill="#e8293f"/><path d="M18 26h28l4 10H14z" fill="#7fb2ff"/><circle cx="18" cy="48" r="6" fill="#33204a"/><circle cx="46" cy="48" r="6" fill="#33204a"/></svg>',
    viajes: '<svg viewBox="0 0 64 64"><rect x="14" y="18" width="36" height="38" rx="5" fill="#00a3a3"/><path d="M24 18v-6h16v6" stroke="#33204a" stroke-width="4" fill="none"/><path d="M24 26v24M40 26v24" stroke="#ffffff99" stroke-width="3"/></svg>',
    otros: '<svg viewBox="0 0 64 64"><path d="M8 10h22l26 26-20 20L8 30z" fill="#e8293f"/><circle cx="20" cy="22" r="5" fill="#fff"/></svg>'
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '#';
  const money = n => n === null || n === undefined || n === '' ? '' : 'US$' + Number(n).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = d => d.price_was > 0 && d.price_now !== null && d.price_now >= 0 && Number(d.price_now) < Number(d.price_was) ? Math.round((1 - d.price_now / d.price_was) * 100) : 0;
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const daysLeft = e => { if (!e) return null; const [a, b, c] = e.split('-').map(Number); const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((new Date(a, b - 1, c) - t) / 864e5); };
  const live = d => daysLeft(d.expires_on) === null || daysLeft(d.expires_on) >= 0;
  const expTxt = e => {
    const n = daysLeft(e);
    if (n === null) return ['Sin fecha de vencimiento', ''];
    if (n < 0) return ['Vencida', 'soon'];
    if (n === 0) return ['Vence hoy', 'soon'];
    if (n === 1) return ['Vence mañana', 'soon'];
    if (n <= 3) return ['Vence en ' + n + ' días', 'soon'];
    const [a, b, c] = e.split('-').map(Number);
    return ['Vence el ' + new Date(a, b - 1, c).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' }), ''];
  };
  const pic = d => d.image_url && /^https:\/\//.test(d.image_url) ? '<img src="' + esc(d.image_url) + '" alt="" loading="lazy">' : (ICON[d.category] || ICON.otros);
  // Agrega tu ID de afiliado a los links de Amazon que no lo traigan ya (si pegas un link de afiliado, se respeta tal cual).
  const withTag = (url, tag) => {
    try {
      const u = new URL(url);
      if (tag && /(^|\.)amazon\.[a-z.]+$/i.test(u.hostname) && !u.searchParams.get('tag')) u.searchParams.set('tag', tag);
      return u.toString();
    } catch (e) { return url; }
  };
  let tt;
  const toast = m => { const t = document.getElementById('toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); };
  const $ = id => document.getElementById(id);

  // Formulario de promoción, compartido por "Enviar promo" y el panel.
  const formHTML = (p, title, btn, extra, withImage) => '<h2>' + title + '</h2>' +
    '<div class="hp" aria-hidden="true"><label>No llenar<input id="' + p + '-hp" tabindex="-1" autocomplete="off"></label></div>' +
    '<label>Título del producto<input id="' + p + '-title" maxlength="120" required placeholder="Ej. Audífonos inalámbricos"></label>' +
    '<label>Link de la promoción <small>pega el link de Amazon y llenamos lo que se pueda</small><input id="' + p + '-link" type="url" required placeholder="https://www.amazon.com/..."></label><p class="meta autofill" id="' + p + '-auto" aria-live="polite" hidden></p>' +
    '<div class="row"><label>Tienda<select id="' + p + '-store">' + STORES.map(s => '<option>' + s + '</option>').join('') + '</select></label><label id="' + p + '-store2-l" hidden>Nombre de la tienda<input id="' + p + '-store2" maxlength="40" placeholder="Ej. Tienda Pepe"></label></div>' +
    '<label>Envío<select id="' + p + '-ship">' + SHIP.map(x => '<option value="' + x[0] + '">' + x[1] + '</option>').join('') + '</select></label>' +
    '<div class="row"><label>Código de descuento <small>opcional</small><input id="' + p + '-code" maxlength="40" placeholder="Ej. AHORRA20" autocapitalize="characters"></label><label>Cuánto descuenta el código <small>opcional</small><span class="pwrow"><input id="' + p + '-coff" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Ej. 20"><select id="' + p + '-ctype" aria-label="Tipo de descuento"><option value="pct">%</option><option value="usd">US$</option></select></span></label></div>' +
    '<div class="row"><label>Precio antes <small>en dólares (USD), opcional</small><input id="' + p + '-was" type="number" min="0" step="0.01" inputmode="decimal" placeholder="US$"></label><label>Precio ahora <small>en dólares (USD), opcional</small><input id="' + p + '-now" type="number" min="0" step="0.01" inputmode="decimal" placeholder="US$"></label></div><p class="meta cop-hint" id="' + p + '-cop" aria-live="polite"></p><div class="calc" id="' + p + '-calc" aria-live="polite" hidden></div>' +
    '<div class="row"><label>Categoría<select id="' + p + '-cat">' + CATS.map(c => '<option value="' + c[0] + '">' + c[1] + '</option>').join('') + '</select></label><label>Vence el <small>opcional</small><input id="' + p + '-exp" type="date"></label></div>' +
    '<label>Descripción <small>opcional, hasta 2000 caracteres. Puedes usar varias líneas</small><textarea id="' + p + '-desc" maxlength="2000" rows="7" class="desc-in"></textarea><span class="meta counter" id="' + p + '-desc-n">0 / 2000</span></label>' +
    '<fieldset class="imgpick"><legend>Imagen <small>opcional</small></legend>' +
      (withImage ? '<div class="imgtabs" role="tablist"><button type="button" role="tab" data-imgtab="url" aria-selected="true">Pegar link</button><button type="button" role="tab" data-imgtab="file" aria-selected="false">Subir archivo</button></div>' : '') +
      '<div class="imgrow"><div class="imgprev" id="' + p + '-prev" aria-live="polite"><span>Sin imagen</span></div><div class="imgin">' +
        '<label data-imgpane="url">Link de la imagen <small>clic derecho en la foto › "Copiar dirección de la imagen"</small><input id="' + p + '-imgurl" type="url" inputmode="url" placeholder="https://m.media-amazon.com/images/..."></label>' +
        (withImage ? '<label data-imgpane="file" hidden>Archivo <small>JPG, PNG o WEBP</small><input id="' + p + '-img" type="file" accept="image/*"></label>' : '') +
      '</div></div></fieldset>' + (extra || '') +
    '<p class="err" id="' + p + '-err" role="alert"></p><div class="acts"><button class="btn" type="submit" id="' + p + '-save">' + btn + '</button><button class="btn alt" type="button" id="' + p + '-cancel" hidden>Cancelar</button></div>';

  const readForm = p => {
    const err = m => { $(p + '-err').textContent = m; return null; };
    const title = $(p + '-title').value.trim(), link = $(p + '-link').value.trim();
    if (title.length < 3) { $(p + '-title').focus(); return err('Escribe el título del producto.'); }
    if (!/^https?:\/\/\S+\.\S+/i.test(link)) { $(p + '-link').focus(); return err('Pega un link completo que empiece por https://'); }
    const iu = $(p + '-imgurl').value.trim();
    if (iu && !/^https:\/\/\S+$/i.test(iu)) { $(p + '-imgurl').focus(); return err('El link de la imagen debe empezar por https://'); }
    const num = id => $(p + '-' + id).value === '' ? null : Number($(p + '-' + id).value);
    $(p + '-err').textContent = '';
    return {
      title, link,
      code: $(p + '-code').value.trim().toUpperCase().replace(/\s+/g, ''),
      code_off: $(p + '-code').value.trim() && $(p + '-coff').value !== '' && Number($(p + '-coff').value) > 0 ? Math.min(Number($(p + '-coff').value), $(p + '-ctype').value === 'pct' ? 100 : 1e7) : null,
      code_type: $(p + '-ctype').value === 'usd' ? 'usd' : 'pct',
      price_was: num('was'), price_now: num('now'),
      category: $(p + '-cat').value,
      expires_on: $(p + '-exp').value || null,
      description: $(p + '-desc').value.trim(),
      shipping: $(p + '-ship').value,
      image_url: (/^https:\/\/\S+$/i.test($(p + '-imgurl').value.trim()) ? $(p + '-imgurl').value.trim() : ''),
      store: $(p + '-store').value === 'Otra tienda' ? ($(p + '-store2').value.trim() || 'Otra tienda') : $(p + '-store').value
    };
  };
  const fillForm = (p, d) => {
    const map = { title: 'title', link: 'link', code: 'code', was: 'price_was', now: 'price_now', cat: 'category', exp: 'expires_on', desc: 'description' };
    for (const k in map) $(p + '-' + k).value = d[map[k]] ?? '';
    if ($(p + '-img')) $(p + '-img').value = '';
    $(p + '-imgurl').value = d.image_url || ''; imgPreview(p);
    if ($(p + '-desc-n')) $(p + '-desc-n').textContent = ($(p + '-desc').value || '').length + ' / 2000';
    $(p + '-ship').value = d.shipping || '';
    $(p + '-coff').value = d.code_off ?? ''; $(p + '-ctype').value = d.code_type === 'usd' ? 'usd' : 'pct'; calcBox(p);
    if ($(p + '-auto')) $(p + '-auto').hidden = true;
    const s = d.store || 'Amazon', known = STORES.includes(s);
    $(p + '-store').value = known ? s : 'Otra tienda'; $(p + '-store2').value = known ? '' : s; $(p + '-store2-l').hidden = known;
  };
  // Vista previa de la imagen (por link o por archivo).
  const imgPreview = p => {
    const box = $(p + '-prev'); if (!box) return;
    const f = $(p + '-img') && $(p + '-img').files[0];
    const u = f ? URL.createObjectURL(f) : $(p + '-imgurl').value.trim();
    if (!u || (!f && !/^https:\/\//i.test(u))) { box.innerHTML = '<span>' + (u ? 'El link debe empezar por https://' : 'Sin imagen') + '</span>'; return; }
    const im = new Image(); im.alt = 'Vista previa';
    im.onerror = () => { box.innerHTML = '<span class="bad">No se pudo cargar esa imagen. Revisa el link.</span>'; };
    im.src = u; box.innerHTML = ''; box.appendChild(im);
  };
  document.addEventListener('input', e => { const m = e.target.id && e.target.id.match(/^(\w+)-imgurl$/); if (m) imgPreview(m[1]); });
  document.addEventListener('change', e => { const m = e.target.id && e.target.id.match(/^(\w+)-img$/); if (m) imgPreview(m[1]); });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-imgtab]'); if (!t) return;
    const fs = t.closest('.imgpick'), k = t.dataset.imgtab;
    for (const b of fs.querySelectorAll('[data-imgtab]')) b.setAttribute('aria-selected', b === t);
    for (const pn of fs.querySelectorAll('[data-imgpane]')) pn.hidden = pn.dataset.imgpane !== k;
  });
  // Contador de caracteres de la descripción.
  document.addEventListener('input', e => { if (e.target.id && e.target.id.endsWith('-desc')) { const n = document.getElementById(e.target.id + '-n'); if (n) n.textContent = e.target.value.length + ' / 2000'; } });
  // Muestra el campo de nombre cuando eligen "Otra tienda".
  document.addEventListener('change', e => { if (e.target.id && e.target.id.endsWith('-store')) { const l = document.getElementById(e.target.id + '2-l'); if (l) l.hidden = e.target.value !== 'Otra tienda'; } });
  // Si la base todavía no tiene la columna "store", guarda sin ella.
  // Si la base todavía no tiene las columnas "store" o "shipping", guarda sin ellas.
  const noStoreCol = e => e && /store|shipping|code_off|code_type/i.test(e.message || '') && /column|schema/i.test(e.message || '');
  const saveDeal = async (fn, d) => {
    let r = await fn(d), x = Object.assign({}, d);
    for (const k of ['code_off', 'code_type', 'shipping', 'store']) { if (!(r.error && noStoreCol(r.error))) break; delete x[k]; r = await fn(x); }
    return r;
  };
  const humanError = e => {
    const m = (e && (e.message || e.error_description)) || String(e);
    if (/deals_category_check/i.test(m)) return 'Esa categoría todavía no está activada en la base de datos. Corre supabase/categorias.sql en Supabase › SQL Editor.';
    if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
    if (/Email not confirmed/i.test(m)) return 'Primero confirma tu correo con el enlace que te llegó.';
    if (/User already registered/i.test(m)) return 'Ese correo ya tiene cuenta. Usa "Entrar".';
    if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Espera unos minutos.';
    if (/Password should/i.test(m)) return 'La contraseña es muy débil: usa al menos 10 caracteres con letras y números.';
    if (/deals_description_check/i.test(m)) return 'La descripción es más larga de lo que acepta la base. Corre supabase/descripcion.sql en Supabase › SQL Editor (permite hasta 2000 caracteres).';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Sin conexión. Revisa tu internet.';
    return m;
  };

  // Ajustes de la página. Si la base todavía no tiene las columnas de moneda, usa las básicas.
  const BASE_COLS = 'site,tagline,require_review,show_prices,affiliate_tag';
  const getSettings = async () => {
    let r = await db.from('settings').select(BASE_COLS + ',currency,cop_auto,cop_rate').eq('id', 1).maybeSingle();
    if (r.error) { r = await db.from('settings').select(BASE_COLS).eq('id', 1).maybeSingle(); if (r.data) r.data.noCurrency = true; }
    return r;
  };
  // Tasa de dólar a peso: la del día (se guarda 6 horas en el navegador) o la fija de Ajustes.
  const fetchRate = async () => {
    try { const c = JSON.parse(localStorage.getItem('ofx-rate') || 'null'); if (c && c.rate > 1000 && Date.now() - c.t < 216e5) return c.rate; } catch (e) {}
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 5000);
      const j = await (await fetch('https://open.er-api.com/v6/latest/USD', { signal: ctl.signal })).json(); clearTimeout(tm);
      const r = j && j.rates && Number(j.rates.COP);
      if (r > 1000 && r < 20000) { try { localStorage.setItem('ofx-rate', JSON.stringify({ rate: r, t: Date.now() })); } catch (e) {} return r; }
    } catch (e) {}
    return null;
  };
  const copRate = async s => {
    if (!s || s.currency === 'usd' || s.noCurrency) return null;
    const fixed = Number(s.cop_rate) || 4000;
    if (s.cop_auto === false) return fixed;
    return (await fetchRate()) || fixed;
  };
  const cop = (usd, rate) => '$' + (Math.round(Number(usd) * rate / 100) * 100).toLocaleString('es-CO', { maximumFractionDigits: 0 });

  /* ---------- Descuento del código ---------- */
  // Devuelve la promoción con el precio final (ya aplicado el código) para mostrarla.
  const withCode = d => {
    if (!d || !d.code || !(Number(d.code_off) > 0) || d.price_now === null || d.price_now === undefined || d.price_now === '') return d;
    const now = Number(d.price_now), off = Number(d.code_off);
    const fin = Math.max(0, Math.round((d.code_type === 'usd' ? now - off : now * (1 - Math.min(off, 100) / 100)) * 100) / 100);
    if (!(fin < now)) return d;
    return Object.assign({}, d, { price_now: fin, price_was: Number(d.price_was) > now ? Number(d.price_was) : now, _code: true, _pre: now });
  };
  const CALC = { rate: null };
  const both = v => money(v) + (CALC.rate ? ' (≈ ' + cop(v, CALC.rate) + ')' : '');
  const calcBox = p => {
    const box = $(p + '-calc'); if (!box) return;
    const v = id => $(p + '-' + id) ? $(p + '-' + id).value : '';
    const now = v('now') === '' ? null : Number(v('now')), was = v('was') === '' ? null : Number(v('was'));
    if (now === null) { box.hidden = true; return; }
    const d = withCode({ code: v('code').trim(), code_off: v('coff'), code_type: v('ctype'), price_now: now, price_was: was });
    const L = ['<div><span>Precio actual</span><b>' + both(now) + '</b></div>'];
    if (d._code) L.push('<div><span>Código ' + esc(d.code.toUpperCase()) + '</span><b class="minus">− ' + (d.code_type === 'usd' ? money(d.code_off) : Number(d.code_off) + '% (' + money(now - d.price_now) + ')') + '</b></div>', '<div class="fin"><span>Precio final con código</span><b>' + both(d.price_now) + '</b></div>');
    else if (v('code').trim() && v('coff') === '') L.push('<div class="tip">Si el precio ahora todavía no tiene el código aplicado, escribe cuánto descuenta para ver el precio final.</div>');
    const p2 = pct(d); if (p2) L.push('<div class="tot"><span>Descuento total</span><b>' + p2 + '%' + (p2 > 50 ? ' 🔥' : '') + '</b></div>');
    box.innerHTML = L.join(''); box.hidden = false;
  };
  document.addEventListener('input', e => { const m = e.target.id && e.target.id.match(/^(\w+)-(was|now|code|coff|ctype)$/); if (m) calcBox(m[1]); });
  document.addEventListener('change', e => { const m = e.target.id && e.target.id.match(/^(\w+)-ctype$/); if (m) calcBox(m[1]); });

  /* ---------- Datos desde el link de Amazon ---------- */
  const amazonParse = link => {
    let u; try { u = new URL(link); } catch (e) { return null; }
    const host = u.hostname.toLowerCase();
    if (!/(^|\.)amazon\.[a-z.]+$|(^|\.)amzn\.(to|eu|asia)$|^a\.co$/.test(host)) return null;
    const short = !/amazon\./.test(host);
    const m = u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/asin|o\/asin)\/([A-Z0-9]{10})(?=[/?]|$)/i);
    const asin = m ? m[1].toUpperCase() : '';
    let title = '';
    const seg = u.pathname.split('/').filter(Boolean);
    const di = seg.findIndex(x => /^(dp|gp)$/i.test(x));
    if (di > 0 && /-/.test(seg[di - 1])) { try { title = decodeURIComponent(seg[di - 1]).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim(); } catch (e) {} }
    if (title) title = title.charAt(0).toUpperCase() + title.slice(1);
    let clean = link;
    if (asin && !short) { const c = new URL('https://' + host + '/dp/' + asin); const tag = u.searchParams.get('tag'); if (tag) c.searchParams.set('tag', tag); clean = c.toString(); }
    return { asin, title: title.slice(0, 120), clean, short };
  };
  const tryImg = src => new Promise(ok => { const i = new Image(); const t = setTimeout(() => ok(false), 6000); i.onload = () => { clearTimeout(t); ok(i.naturalWidth > 20); }; i.onerror = () => { clearTimeout(t); ok(false); }; i.src = src; });
  let autoSeq = 0;
  const autofill = async p => {
    const li = $(p + '-link'), note = $(p + '-auto'); if (!li || !note) return;
    const link = li.value.trim(), info = amazonParse(link); const seq = ++autoSeq;
    if (!info) { note.hidden = true; return; }
    const got = [], set = (id, v) => { const el = $(p + '-' + id); if (el && v !== undefined && v !== null && v !== '' && el.value === '') { el.value = v; got.push(id); return true; } return false; };
    if ($(p + '-store') && $(p + '-store').value !== 'Amazon') { $(p + '-store').value = 'Amazon'; $(p + '-store2-l').hidden = true; }
    if (info.clean !== link) li.value = info.clean;
    set('title', info.title);
    note.hidden = false; note.textContent = '🔎 Buscando datos del producto…';
    // 1) Función opcional en Supabase (lee título, foto y precios de la página de Amazon).
    let srv = null;
    if (db && db.functions && (await db.auth.getSession()).data.session) {
      try {
        const r = await Promise.race([db.functions.invoke('product-info', { body: { url: link } }), new Promise(ok => setTimeout(() => ok(null), 9000))]);
        if (r && !r.error && r.data && r.data.ok) srv = r.data;
      } catch (e) {}
    }
    if (seq !== autoSeq) return;
    if (srv) {
      if (srv.title && (got.includes('title') || $(p + '-title').value === '')) { $(p + '-title').value = srv.title.slice(0, 120); if (!got.includes('title')) got.push('title'); }
      if (srv.price_now) set('now', srv.price_now); if (srv.price_was) set('was', srv.price_was);
      if (srv.image) set('imgurl', srv.image);
      if (srv.url && srv.url !== link) { const c = amazonParse(srv.url); if (c && c.asin) li.value = c.clean; }
    }
    // 2) Sin la función: intentar la foto por el código del producto (ASIN).
    const asin = info.asin || (srv && srv.asin);
    if (!$(p + '-imgurl').value && asin) { const src = 'https://images-na.ssl-images-amazon.com/images/P/' + asin + '.01._SCLZZZZZZZ_.jpg'; if (await tryImg(src) && seq === autoSeq) set('imgurl', src); }
    if (seq !== autoSeq) return;
    if (got.includes('imgurl')) imgPreview(p);
    calcBox(p);
    const N = { title: 'título', now: 'precio ahora', was: 'precio antes', imgurl: 'foto' };
    const miss = ['title', 'now', 'imgurl'].filter(k => !$(p + '-' + k).value).map(k => N[k]);
    note.textContent = (got.length ? '✅ Llenamos: ' + got.map(k => N[k]).join(', ') + '. Revísalo. ' : (info.short && !srv ? 'Es un link corto; ' : '')) + (miss.length ? 'Completa a mano: ' + miss.join(', ') + '.' : '');
  };
  let autoT;
  document.addEventListener('input', e => { const m = e.target.id && e.target.id.match(/^(\w+)-link$/); if (m) { clearTimeout(autoT); autoT = setTimeout(() => autofill(m[1]), 500); } });

  window.CZ = { db, ready, CATS, GROUPS, groupOf, catName, ICON, esc, safeUrl, money, pct, todayStr, daysLeft, live, expTxt, pic, withTag, toast, $, formHTML, readForm, fillForm, humanError, saveDeal, imgPreview, noStoreCol, STORES, SHIP, shipTxt, getSettings, copRate, fetchRate, cop, withCode, calcBox, CALC, amazonParse };
})();
