/* Ofertix: generador de imágenes para Instagram (solo panel de administración). */
(() => {
  'use strict';
  const CZ = window.CZ;
  const $ = id => document.getElementById(id);
  const FH = '"Space Grotesk", "Inter", system-ui, sans-serif';
  const FB = '"Inter", system-ui, sans-serif';

  const THEMES = {
    morado: { name: 'Morado', bg: ['#5b2d8c', '#2a1640', '#160b24'], glow: ['#c13dff55', '#ff3d8b44'], ink: '#ffffff', mute: '#d9c8ee', price: '#ffe14d', badge: '#e8293f', badgeInk: '#ffffff', cta: '#ffb020', ctaInk: '#241534', chip: '#ffffff22', dots: '#ffffff14' },
    fuego: { name: 'Fuego', bg: ['#ff7a1a', '#e8293f', '#8e0f2a'], glow: ['#ffe14d66', '#ff3d8b55'], ink: '#ffffff', mute: '#ffe3d1', price: '#fff3a0', badge: '#ffe14d', badgeInk: '#a3112b', cta: '#ffffff', ctaInk: '#c2122f', chip: '#00000026', dots: '#ffffff1c' },
    noche: { name: 'Noche', bg: ['#1b2a6b', '#0e1538', '#070a1c'], glow: ['#3dd6ff44', '#7b5cff55'], ink: '#ffffff', mute: '#b9c4ee', price: '#5ef2c2', badge: '#5ef2c2', badgeInk: '#08122e', cta: '#5ef2c2', ctaInk: '#08122e', chip: '#ffffff1f', dots: '#ffffff12' },
    claro: { name: 'Claro', bg: ['#fffaf2', '#ffe9d2', '#ffd9b8'], glow: ['#ffb02055', '#ff3d8b33'], ink: '#241534', mute: '#6b5a73', price: '#e8293f', badge: '#241534', badgeInk: '#ffe14d', cta: '#e8293f', ctaInk: '#ffffff', chip: '#2415340f', dots: '#2415340d' }
  };
  const CTAS = { enlace: 'Toca el enlace 👇', bio: 'Link en la bio 🔗', desliza: 'Desliza hacia arriba ⬆️', dm: 'Escríbenos "QUIERO" 💬' };
  const FORMATS = { story: { w: 1080, h: 1920, name: 'Historia 9:16' }, post: { w: 1080, h: 1350, name: 'Publicación 4:5' } };

  let deal = null, sets = {}, rate = null, img = null, imgSrc = '', st = { theme: 'morado', cta: 'enlace', fmt: 'story', link: 'store' }, imgKey = '', ready = null;
  try { const o = JSON.parse(localStorage.getItem('ofx-ig') || '{}'); for (const k of Object.keys(st)) if (typeof o[k] === 'string') st[k] = o[k]; if (o.v !== 2) st.link = 'store'; } catch (e) {}
  if (!THEMES[st.theme]) st.theme = 'morado'; if (!CTAS[st.cta]) st.cta = 'enlace'; if (!FORMATS[st.fmt]) st.fmt = 'story';
  const saveSt = () => { try { localStorage.setItem('ofx-ig', JSON.stringify(Object.assign({ v: 2 }, st))); } catch (e) {} };

  /* ---------- utilidades de dibujo ---------- */
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : (c.moveTo(x + r, y), c.arcTo(x + w, y, x + w, y + h, r), c.arcTo(x + w, y + h, x, y + h, r), c.arcTo(x, y + h, x, y, r), c.arcTo(x, y, x + w, y, r)); c.closePath(); };
  const font = (c, w, s, f) => { c.font = w + ' ' + s + 'px ' + (f || FH); };
  const wrap = (c, text, maxW, maxLines) => {
    const words = String(text || '').replace(/\s+/g, ' ').trim().split(' '); const lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (c.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; } }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { const keep = lines.slice(0, maxLines); let l = keep[maxLines - 1]; while (l && c.measureText(l + '…').width > maxW) l = l.slice(0, -1); keep[maxLines - 1] = l.replace(/[\s,.;:-]+$/, '') + '…'; return keep; }
    return lines;
  };
  const star = (c, x, y, rOut, rIn, n, rot) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? rIn : rOut, a = rot + i * Math.PI / n; c[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a)); } c.closePath(); };
  const pill = (c, x, y, text, size, bg, ink, padX, align) => {
    font(c, '700', size, FB); const w = c.measureText(text).width + padX * 2, h = size * 1.9; const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    c.fillStyle = bg; rr(c, left, y, w, h, h / 2); c.fill(); c.fillStyle = ink; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(text, left + padX, y + h / 2 + 1); c.textBaseline = 'alphabetic'; return { w, h, left };
  };

  const loadImg = src => new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; const t = setTimeout(() => ok(null), 9000); i.onload = () => { clearTimeout(t); ok(i.naturalWidth ? i : null); }; i.onerror = () => { clearTimeout(t); ok(null); }; i.src = src; });
  const iconImg = d => { const svg = (CZ.ICON[d.category] || CZ.ICON.otros).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" '); return loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)); };
  async function getImage(d) {
    const u = d.image_url && /^https:\/\//.test(d.image_url) ? d.image_url : '';
    if (u) {
      let i = await loadImg(u); if (i) return { i, real: true };
      i = await loadImg('https://wsrv.nl/?url=' + encodeURIComponent(u) + '&w=1200&output=png'); if (i) return { i, real: true };
    }
    return { i: await iconImg(d), real: false };
  }

  const priceTxt = v => v === null || v === undefined || v === '' ? '' : rate ? CZ.cop(v, rate) : CZ.money(v);
  const siteUrl = d => { const p = location.pathname.replace(/admin(\.html)?\/?$/, ''); return location.origin + p + '#p-' + d.id; };
  const storeUrl = d => CZ.withTag(d.link, sets.affiliate_tag);
  const theLink = d => st.link === 'store' ? storeUrl(d) : siteUrl(d);

  /* ---------- dibujo principal ---------- */
  function draw(cv) {
    const d = deal, T = THEMES[st.theme], F = FORMATS[st.fmt], W = F.w, H = F.h, story = st.fmt === 'story';
    cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const off = CZ.pct(d), hot = off > 50, M = 70;

    // Fondo
    const g = c.createLinearGradient(0, 0, W * .4, H); g.addColorStop(0, T.bg[0]); g.addColorStop(.55, T.bg[1]); g.addColorStop(1, T.bg[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    [[W * .9, H * .12, 520, T.glow[0]], [W * .05, H * .55, 600, T.glow[1]], [W * .8, H * .92, 460, T.glow[0]]].forEach(([x, y, r, col]) => { const rg = c.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, col.slice(0, 7) + '00'); c.fillStyle = rg; c.fillRect(0, 0, W, H); });
    c.save(); c.strokeStyle = T.dots; c.lineWidth = 26; for (let x = -H; x < W; x += 110) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + H * .6, 0); c.stroke(); } c.restore();
    c.fillStyle = T.dots; for (let i = 0; i < 40; i++) { const x = (i * 271) % W, y = (i * 467) % H; c.beginPath(); c.arc(x, y, 4 + (i % 4) * 3, 0, 7); c.fill(); }

    // Cabecera: marca + tienda
    let y = story ? 96 : 60;
    c.fillStyle = T.price; star(c, M + 26, y + 26, 30, 21, 8, 0); c.fill();
    c.fillStyle = T.badgeInk === '#ffffff' ? T.bg[2] : T.badgeInk; font(c, '700', 30); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('%', M + 26, y + 28); c.textBaseline = 'alphabetic';
    c.textAlign = 'left'; c.fillStyle = T.ink; font(c, '700', 50); c.fillText('Ofertix', M + 70, y + 44);
    const store = d.store || 'Amazon'; pill(c, W - M, y + 2, '🛒 ' + store, 30, T.chip, T.ink, 26, 'right');
    y += story ? 110 : 90;

    // Cinta de urgencia
    const dl = CZ.daysLeft(d.expires_on);
    const tag = hot ? '🔥 OFERTA RELÁMPAGO' : off >= 30 ? '⚡ SÚPER DESCUENTO' : '✨ OFERTA DEL DÍA';
    const t1 = pill(c, M, y, tag, story ? 36 : 32, hot ? T.badge : T.ink, hot ? T.badgeInk : T.bg[1], 30);
    y += t1.h + (story ? 40 : 30);

    // Medir bloque inferior para saber cuánto espacio le queda a la foto
    const reserve = story ? 250 : 40; // espacio libre para el sticker de enlace de Instagram
    font(c, '700', story ? 62 : 52); const tl = wrap(c, d.title, W - M * 2, story ? 3 : 2); const tlh = (story ? 72 : 60);
    const hasPrice = d.price_now !== null && d.price_now !== undefined && d.price_now !== '';
    const ship = CZ.shipTxt(d.shipping);
    const bottomH = 34 + tl.length * tlh + (hasPrice ? (story ? 230 : 190) : 20) + (d.code ? 120 : 0) + (story ? 150 : 128);
    const photoH = Math.max(380, H - reserve - y - bottomH - 40);

    // Tarjeta de foto
    const px = M, pw = W - M * 2;
    c.save(); c.shadowColor = '#0006'; c.shadowBlur = 50; c.shadowOffsetY = 24; c.fillStyle = '#fff'; rr(c, px, y, pw, photoH, 44); c.fill(); c.restore();
    if (img) { c.save(); rr(c, px, y, pw, photoH, 44); c.clip(); const pad = 50, bw = pw - pad * 2, bh = photoH - pad * 2, s = Math.min(bw / img.width, bh / img.height); const iw = img.width * s, ih = img.height * s; c.drawImage(img, px + (pw - iw) / 2, y + (photoH - ih) / 2, iw, ih); c.restore(); }
    if (ship) { const sp = pill(c, px + 28, y + photoH - 28 - 60, (d.shipping === 'costo' ? '📦 ' : '🚚 ') + ship, 30, d.shipping === 'costo' ? '#5d5866' : '#0a7d43', '#fff', 26); void sp; }
    if (dl !== null && dl >= 0 && dl <= 7) pill(c, px + pw - 28, y + photoH - 28 - 60, dl === 0 ? '⏰ ¡Último día!' : '⏰ Vence en ' + dl + (dl === 1 ? ' día' : ' días'), 30, '#e8293f', '#fff', 26, 'right');
    if (off > 0) {
      const bx = px + pw - 120, by = y + 70, r = story ? 150 : 128;
      c.save(); c.translate(bx, by); c.rotate(-.18); c.shadowColor = '#0007'; c.shadowBlur = 30; c.shadowOffsetY = 12; c.fillStyle = T.badge; star(c, 0, 0, r, r * .82, 18, 0); c.fill(); c.shadowColor = 'transparent';
      c.strokeStyle = T.badgeInk + '55'; c.lineWidth = 5; c.setLineDash([10, 10]); c.beginPath(); c.arc(0, 0, r * .68, 0, 7); c.stroke(); c.setLineDash([]);
      c.fillStyle = T.badgeInk; c.textAlign = 'center'; font(c, '700', r * .55); c.fillText('-' + off + '%', 0, r * .14); font(c, '700', r * .2, FB); c.fillText(hot ? '🔥 OFF' : 'OFF', 0, r * .42); c.restore();
    }
    y += photoH + 46;

    // Título
    c.textAlign = 'left'; c.fillStyle = T.ink; font(c, '700', story ? 62 : 52);
    tl.forEach((l, i) => c.fillText(l, M, y + tlh * (i + 1) - 14)); y += tl.length * tlh + 20;

    // Precios
    if (hasPrice) {
      const was = d.price_was > Number(d.price_now) ? priceTxt(d.price_was) : '';
      if (was) { font(c, '500', story ? 42 : 36, FB); c.fillStyle = T.mute; const lab = 'Antes '; c.fillText(lab + was, M, y + 44); const lw = c.measureText(lab).width, ww = c.measureText(was).width; c.strokeStyle = T.badge === T.price ? T.mute : '#e8293f'; c.lineWidth = 6; c.beginPath(); c.moveTo(M + lw - 6, y + 30); c.lineTo(M + lw + ww + 6, y + 30); c.stroke();
        const save = rate ? CZ.cop(d.price_was - d.price_now, rate) : CZ.money(d.price_was - d.price_now); pill(c, W - M, y - 2, '💸 Ahorras ' + save, 30, '#0a7d43', '#fff', 24, 'right'); }
      y += was ? 60 : 10;
      font(c, '700', story ? 132 : 112); const now = priceTxt(d.price_now); c.fillStyle = T.price; c.save(); c.shadowColor = '#0005'; c.shadowBlur = 18; c.shadowOffsetY = 6; c.fillText(now, M, y + (story ? 124 : 104)); c.restore();
      const nw = c.measureText(now).width; font(c, '700', 34, FB); c.fillStyle = T.mute; c.fillText(rate ? 'COP' : '', M + nw + 16, y + (story ? 120 : 100)); if (d._code) { font(c, '700', 30, FB); c.fillStyle = T.price; c.fillText('con el código', M + nw + 16, y + (story ? 78 : 62)); }
      y += story ? 160 : 140;
    }

    // Código
    if (d.code) {
      const h = 96; c.save(); c.fillStyle = '#ffe14d'; rr(c, M, y, W - M * 2, h, 22); c.fill(); c.strokeStyle = '#241534'; c.lineWidth = 4; c.setLineDash([16, 12]); rr(c, M + 10, y + 10, W - M * 2 - 20, h - 20, 16); c.stroke(); c.restore();
      c.fillStyle = '#241534'; c.textBaseline = 'middle'; font(c, '600', 32, FB); c.textAlign = 'left'; c.fillText('✂️ Usa el código', M + 40, y + h / 2 + 2); font(c, '700', 50); c.textAlign = 'right'; c.fillText(d.code, W - M - 40, y + h / 2 + 2); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; y += h + 26;
    }

    // Llamado a la acción
    const ctaY = story ? H - reserve - 130 : H - 150;
    c.save(); c.shadowColor = T.cta; c.shadowBlur = 40; pill(c, W / 2, ctaY, CTAS[st.cta], story ? 50 : 44, T.cta, T.ctaInk, 54, 'center'); c.restore();
    pill(c, W / 2, ctaY, CTAS[st.cta], story ? 50 : 44, T.cta, T.ctaInk, 54, 'center');

    // Pie
    c.textAlign = 'center'; c.fillStyle = T.mute; font(c, '500', 26, FB);
    c.fillText('Precio sujeto a cambios · Ofertix', W / 2, H - (story ? 60 : 36));
    c.textAlign = 'left';
  }

  /* ---------- texto para la publicación ---------- */
  function caption(d) {
    const off = CZ.pct(d), ship = CZ.shipTxt(d.shipping), now = priceTxt(d.price_now), was = d.price_was > Number(d.price_now) ? priceTxt(d.price_was) : '';
    const L = [];
    L.push((off > 50 ? '🔥 ' : '✨ ') + d.title);
    if (off > 0) L.push('💥 ' + off + '% de descuento');
    if (now) L.push('💰 ' + (was ? 'Antes ' + was + (rate ? ' COP' : '') + ' → ' : '') + 'Ahora ' + now + (rate ? ' COP' : '') + (d._code ? ' con el código' : ''));
    if (d.code) L.push('🎟️ Código: ' + d.code);
    if (ship) L.push('🚚 ' + ship);
    const dl = CZ.daysLeft(d.expires_on); if (dl !== null && dl >= 0 && dl <= 7) L.push('⏰ ' + (dl === 0 ? '¡Termina hoy!' : 'Termina en ' + dl + (dl === 1 ? ' día' : ' días')));
    L.push(''); L.push('👉 ' + theLink(d)); L.push('');
    L.push('Precio sujeto a cambios. Como afiliados podemos recibir una comisión por compras que califiquen.');
    L.push('#ofertix #ofertas #descuentos #' + String(d.store || 'Amazon').toLowerCase().replace(/[^a-z0-9]/g, '') + ' #promociones #colombia');
    return L.join('\n');
  }

  /* ---------- diálogo ---------- */
  function ui() {
    if ($('dlg-ig')) return $('dlg-ig');
    const dl = document.createElement('dialog'); dl.id = 'dlg-ig'; dl.className = 'igdlg';
    dl.innerHTML = '<div class="ig-wrap"><div class="ig-prev"><div class="ig-frame"><canvas id="ig-cv" width="1080" height="1920"></canvas><div class="ig-sticker" id="ig-st" title="Aquí va el sticker de enlace (no sale en la imagen)">Zona para el sticker de enlace</div></div><p class="meta" id="ig-note"></p></div>' +
      '<div class="ig-side"><h2 style="font-size:20px">📸 Imagen para Instagram</h2><p class="meta">Solo tú la ves. Descárgala y publícala desde tu Instagram.</p>' +
      '<fieldset class="ig-opt"><legend>Diseño</legend><div class="ig-chips" id="ig-th">' + Object.entries(THEMES).map(([k, t]) => '<button type="button" data-th="' + k + '" style="--a:' + t.bg[0] + ';--b:' + t.bg[2] + '"><i></i>' + t.name + '</button>').join('') + '</div></fieldset>' +
      '<label>Formato<select id="ig-fmt">' + Object.entries(FORMATS).map(([k, f]) => '<option value="' + k + '">' + f.name + '</option>').join('') + '</select></label>' +
      '<label>Mensaje del botón<select id="ig-cta">' + Object.entries(CTAS).map(([k, t]) => '<option value="' + k + '">' + t + '</option>').join('') + '</select></label>' +
      '<label>Enlace a compartir<select id="ig-link"><option value="store">Directo a la oferta (con tu ID de afiliado)</option><option value="site">Página de la promo en Ofertix</option></select></label>' +
      '<button type="button" class="btn ig-share" id="ig-sh">📤 Compartir en Instagram</button><p class="meta" style="margin-top:-6px">Copia el link y abre el menú para compartir con la imagen lista. En computador la descarga.</p>' +
      '<div class="ig-acts"><button type="button" class="btn alt" id="ig-dl">⬇️ Descargar PNG</button><button type="button" class="btn alt" id="ig-cl">🔗 Copiar enlace</button><button type="button" class="btn alt" id="ig-cp">📝 Copiar texto</button></div>' +
      '<details class="ig-help"><summary>¿Cómo la publico?</summary><ol><li>Toca <b>Compartir en Instagram</b> y elige Instagram → Historia. El link ya queda copiado.</li><li>Toca el ícono de stickers → <b>Enlace</b>, pega el link y ponlo en la zona libre de abajo.</li><li>Para una publicación normal usa el formato 4:5, pega el texto copiado y deja el link en tu bio.</li></ol></details>' +
      '<form method="dialog"><button class="btn alt" style="width:100%">Cerrar</button></form></div></div>';
    document.body.appendChild(dl);
    const re = () => { saveSt(); render(); };
    $('ig-th').addEventListener('click', e => { const b = e.target.closest('[data-th]'); if (b) { st.theme = b.dataset.th; re(); } });
    $('ig-fmt').addEventListener('change', e => { st.fmt = e.target.value; re(); });
    $('ig-cta').addEventListener('change', e => { st.cta = e.target.value; re(); });
    $('ig-link').addEventListener('change', e => { st.link = e.target.value; saveSt(); });
    $('ig-sh').addEventListener('click', () => shareCanvas($('ig-cv')));
    $('ig-dl').addEventListener('click', download);
    $('ig-cp').addEventListener('click', () => copy(caption(deal), 'Texto copiado'));
    $('ig-cl').addEventListener('click', () => copy(theLink(deal), 'Enlace copiado'));
    return dl;
  }
  // Los avisos deben verse encima de la ventana abierta.
  const host = () => document.querySelector('dialog[open]') || document.body;
  const toast = m => { const t = $('toast'); if (t && t.parentNode !== host()) host().appendChild(t); CZ.toast(m); };
  const clip = async t => {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
    try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch (e) { return false; }
  };
  const copy = async (t, msg) => { if (await clip(t)) toast(msg); else window.prompt('Copia el texto:', t); };
  function render() {
    const cv = $('ig-cv'); draw(cv);
    const story = st.fmt === 'story'; $('ig-st').hidden = !story; cv.parentNode.style.aspectRatio = story ? '9 / 16' : '4 / 5';
    $('ig-th').querySelectorAll('[data-th]').forEach(b => b.setAttribute('aria-pressed', b.dataset.th === st.theme));
    ready = null; toBlob(cv).then(b => { ready = b; }).catch(() => {});
  }
  const fileName = () => 'ofertix-' + String(deal.title || 'oferta').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-' + st.fmt + '.png';
  const toBlob = cv => new Promise((ok, no) => { try { cv.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/png'); } catch (e) { no(e); } });
  const saveBlob = (b, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  async function download() {
    try { saveBlob(ready || await toBlob($('ig-cv')), fileName()); toast('Imagen descargada'); }
    catch (e) { toast('La foto no permite descargar. Cambia el link de la imagen o súbela como archivo.'); }
  }

  /* ---------- compartir con un toque ---------- */
  const MSG = 'Link copiado ✅ En Instagram agrega el sticker de Enlace y pega';
  async function sendFile(blob, name, onOk) {
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); toast(MSG); if (onOk) onOk(); return 'shared'; }
      catch (e) {
        if (e && e.name === 'AbortError') return 'cancel';
        if (e && e.name === 'NotAllowedError') { retryBar(blob, name, onOk); return 'retry'; }
      }
    }
    saveBlob(blob, name); toast('Imagen descargada y link copiado ✅ Súbela a Instagram y pega el link en el sticker'); if (onOk) onOk(); return 'download';
  }
  function retryBar(blob, name, onOk) {
    let o = $('ig-retry'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'ig-retry'; o.className = 'igoffer';
    o.innerHTML = '<span>La imagen está lista.</span><button class="btn" type="button">📤 Compartir ahora</button><button class="x" type="button" aria-label="Cerrar">✕</button>';
    o.querySelector('.btn').onclick = () => { o.remove(); sendFile(blob, name, onOk); };
    o.querySelector('.x').onclick = () => o.remove();
    host().appendChild(o);
  }
  async function shareCanvas(cv) {
    const copied = clip(theLink(deal));
    let b; try { b = ready || await toBlob(cv); } catch (e) { return toast('La foto no permite compartir. Súbela como archivo en Editar.'); }
    const id = deal.id; await copied; return sendFile(b, fileName(), () => markDone(id));
  }
  async function prepare(d, settings) {
    deal = CZ.withCode(d); sets = settings || {};
    try { await Promise.all([document.fonts.load('700 60px "Space Grotesk"'), document.fonts.load('500 30px "Inter"'), document.fonts.load('700 30px "Inter"')]); } catch (e) {}
    const key = (d.image_url || '') + '|' + d.category;
    const [r, im] = await Promise.all([CZ.copRate(sets).catch(() => null), imgKey === key && img ? Promise.resolve({ i: img, real: !!d.image_url }) : getImage(d)]);
    rate = r; img = im.i; imgKey = key; return im.real;
  }
  // Un toque desde la lista: usa las últimas opciones elegidas.
  async function quick(d, settings) {
    toast('Preparando la imagen…');
    deal = CZ.withCode(d); sets = settings || {};
    const copied = clip(theLink(d));
    await prepare(d, settings); const cv = document.createElement('canvas'); draw(cv);
    let b; try { b = await toBlob(cv); } catch (e) { return toast('La foto no permite compartir. Súbela como archivo en Editar.'); }
    await copied; return sendFile(b, fileName(), () => markDone(d.id));
  }

  async function open(d, settings) {
    const dl = ui(); $('ig-note').textContent = 'Preparando la imagen…';
    $('ig-fmt').value = st.fmt; $('ig-cta').value = st.cta; $('ig-link').value = st.link;
    if (!dl.open) dl.showModal();
    const real = await prepare(d, settings);
    render();
    $('ig-note').textContent = real ? 'Vista previa. La imagen final mide ' + FORMATS[st.fmt].w + '×' + FORMATS[st.fmt].h + ' px.' : 'No se pudo cargar la foto del producto; se usa un ícono. Puedes cambiar el link de la imagen en Editar.';
  }

  /* ---------- historias en lote ---------- */
  const DONE_KEY = 'ofx-ig-done';
  const localDone = () => { try { return new Set(JSON.parse(localStorage.getItem(DONE_KEY) || '[]')); } catch (e) { return new Set(); } };
  const doneSet = () => { const s = new Set(localDone()); if (B.opts && B.opts.shared) for (const id of B.opts.shared) s.add(id); return s; };
  const markDone = id => { if (B.opts && B.opts.mark) B.opts.mark(id); if (!(B.opts && B.opts.ok)) { const s = localDone(); s.add(id); try { localStorage.setItem(DONE_KEY, JSON.stringify([...s])); } catch (e) {} } };
  const unmark = id => { if (B.opts && B.opts.unmark) B.opts.unmark(id); const s = localDone(); s.delete(id); try { localStorage.setItem(DONE_KEY, JSON.stringify([...s])); } catch (e) {} };
  let B = { list: [], all: [], i: 0, sets: {}, blob: null, real: true, opts: null, showAll: false };
  function batchUI() {
    if ($('dlg-igb')) return $('dlg-igb');
    const dl = document.createElement('dialog'); dl.id = 'dlg-igb'; dl.className = 'igb';
    dl.innerHTML = '<div class="igb-in"><div class="igb-top"><h2 id="igb-h">📚 Historias en lote</h2><form method="dialog"><button class="x" aria-label="Cerrar">✕</button></form></div><div id="igb-body"></div></div>';
    document.body.appendChild(dl);
    dl.addEventListener('click', e => {
      const b = e.target.closest('[data-b]'); if (!b) return; const a = b.dataset.b;
      if (a === 'all' || a === 'none') dl.querySelectorAll('.igb-pick input').forEach(x => { x.checked = a === 'all'; });
      if (a === 'start') { const ids = [...dl.querySelectorAll('.igb-pick input:checked')].map(x => x.value); B.list = B.all.filter(d => ids.includes(d.id)); if (!B.list.length) return toast('Elige al menos una promoción'); B.i = 0; step(); }
      if (a === 'share') bShare();
      if (a === 'copy') copy(CZ.withTag(B.list[B.i].link, B.sets.affiliate_tag), 'Link copiado ✅');
      if (a === 'done1') { markDone(B.list[B.i].id); const ok = dl.querySelector('.igb-side'); toast('Marcada como ya subida ✓'); if (ok) b.remove(); }
      if (a === 'markpick') { const ids = [...dl.querySelectorAll('.igb-pick input:checked')].map(x => x.value); if (!ids.length) return toast('Elige al menos una'); ids.forEach(markDone); toast(ids.length + (ids.length === 1 ? ' marcada' : ' marcadas') + ' como ya subidas ✓'); pickList(); }
      if (a === 'next') { if (B.tapped === B.list[B.i].id) markDone(B.tapped); B.tapped = null; if (B.i < B.list.length - 1) { B.i++; step(); } else finish(); }
      if (a === 'prev' && B.i > 0) { B.i--; step(); }
      if (a === 'pick') pickList();
      if (a === 'toggle') { B.showAll = !B.showAll; pickList(); }
      if (a === 'unmark') { unmark(b.dataset.id); pickList(); }
    });
    return dl;
  }
  function pickList() {
    const done = doneSet(); $('igb-h').textContent = '📚 Historias en lote';
    const nDone = B.all.filter(d => done.has(d.id)).length;
    const rows = B.showAll ? B.all : B.all.filter(d => !done.has(d.id));
    $('igb-body').innerHTML = '<p class="meta">' + (B.showAll ? 'Todas las promociones activas.' : 'Solo las que <b>todavía no has compartido</b>.') + ' Vas una por una: tocas <b>Compartir</b>, eliges Instagram → Historia, pegas el link en el sticker de Enlace y vuelves para la siguiente.</p>' +
      '<div class="igb-tools"><button type="button" class="btn alt" data-b="all">Marcar todas</button><button type="button" class="btn alt" data-b="none">Ninguna</button>' + (nDone ? '<button type="button" class="btn alt" data-b="toggle">' + (B.showAll ? 'Ocultar las ya compartidas' : 'Ver también las ya compartidas (' + nDone + ')') + '</button>' : '') + '</div>' +
      (rows.length ? '<div class="igb-pick">' + rows.map(d => '<label><input type="checkbox" value="' + CZ.esc(d.id) + '"' + (done.has(d.id) ? '' : ' checked') + '><span class="thumb">' + CZ.pic(d) + '</span><span><b>' + CZ.esc(d.title) + '</b><small>' + (CZ.pct(CZ.withCode(d)) ? '-' + CZ.pct(CZ.withCode(d)) + '% · ' : '') + CZ.esc(d.store || 'Amazon') + (done.has(d.id) ? ' · <span class="igb-ok">✓ Ya compartida</span> <button type="button" class="linkbtn" data-b="unmark" data-id="' + CZ.esc(d.id) + '">Desmarcar</button>' : '') + '</small></span></label>').join('') + '</div>' +
        '<button type="button" class="btn igb-big" data-b="start">Empezar ▶</button><button type="button" class="btn alt" data-b="markpick" style="width:100%">✓ Marcar las elegidas como ya subidas</button>'
        : '<div class="igb-end"><div style="font-size:56px">🎉</div><p>' + (B.all.length ? 'Ya compartiste todas las promociones activas. Cuando publiques nuevas aparecerán aquí.' : 'No hay promociones publicadas y vigentes.') + '</p></div>');
  }
  async function step() {
    const d = B.list[B.i], n = B.list.length, link = CZ.withTag(d.link, B.sets.affiliate_tag), done = doneSet().has(d.id);
    $('igb-h').textContent = 'Historia ' + (B.i + 1) + ' de ' + n;
    $('igb-body').innerHTML = '<div class="igb-bar"><i style="width:' + Math.round(B.i / n * 100) + '%"></i></div><div class="igb-step"><div class="igb-cv"><canvas id="igb-cv"></canvas></div><div class="igb-side">' +
      '<b class="igb-t">' + CZ.esc(d.title) + '</b>' + (done ? '<span class="igb-ok">✓ Ya la compartiste</span>' : '') +
      '<div class="igb-link"><small>Link de la oferta</small><code>' + CZ.esc(link) + '</code></div>' +
      '<button type="button" class="btn igb-big ig-share" data-b="share" id="igb-sh" disabled>Preparando…</button>' +
      '<button type="button" class="btn alt" data-b="copy">🔗 Copiar link otra vez</button>' + (done ? '' : '<button type="button" class="linkbtn" data-b="done1">✓ Ya la subí, no mostrarla más</button>') +
      '<ol class="igb-how"><li>Toca <b>Compartir</b> y elige <b>Instagram → Historia</b>.</li><li>Toca el sticker de <b>Enlace</b> y pega (el link ya está copiado).</li><li>Publica y vuelve aquí para la siguiente.</li></ol>' +
      '<div class="igb-nav"><button type="button" class="btn alt" data-b="prev"' + (B.i ? '' : ' disabled') + '>◀ Anterior</button><button type="button" class="btn" data-b="next" id="igb-next">' + (B.i < n - 1 ? 'Siguiente ▶' : 'Terminar ✓') + '</button></div>' +
      '<button type="button" class="linkbtn" data-b="pick">Cambiar selección</button></div></div>';
    B.blob = null;
    const saved = st.link; st.link = 'store';
    B.real = await prepare(d, B.sets); st.link = saved;
    if (B.list[B.i] !== d) return;
    const cv = $('igb-cv'); draw(cv);
    try { B.blob = await toBlob(cv); } catch (e) { B.blob = null; }
    const sh = $('igb-sh'); if (sh) { sh.disabled = !B.blob; sh.textContent = B.blob ? '📤 Compartir' : 'La foto no permite compartir'; }
  }
  async function bShare() {
    const d = B.list[B.i]; if (!B.blob) return;
    const copied = clip(CZ.withTag(d.link, B.sets.affiliate_tag)); B.tapped = d.id;
    await copied; await sendFile(B.blob, fileName(), () => { markDone(d.id); const nx = $('igb-next'); if (nx) nx.classList.add('pulse'); });
  }
  function finish() {
    const done = doneSet(), k = B.list.filter(d => done.has(d.id)).length;
    $('igb-h').textContent = '¡Listo!';
    $('igb-body').innerHTML = '<div class="igb-end"><div style="font-size:64px">🎉</div><p>Compartiste <b>' + k + ' de ' + B.list.length + '</b> historias.</p><button type="button" class="btn igb-big" data-b="pick">Volver a la lista</button></div>';
  }
  function config(opts) { B.opts = Object.assign({}, B.opts || {}, opts); }
  function batch(all, settings, opts) {
    B.all = all || []; B.sets = settings || {}; B.opts = Object.assign({}, B.opts || {}, opts || {}); B.showAll = false;
    const dl = batchUI(); pickList(); if (!dl.open) dl.showModal();
  }

  window.IG = { open, quick, caption, batch, config, localDone };
})();
