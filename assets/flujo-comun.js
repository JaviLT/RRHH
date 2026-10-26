/* ============================================================
   Portal RRHH — Piezas comunes de MOPER y Préstamos (ZXF)
   ------------------------------------------------------------
   · Ayudantes de pantalla, ruta de firmas, tabla de eventos.
   · Gráficas en SVG propio (sin librerías externas: la red de planta puede bloquear CDN).
   · Vista «Firmantes»: quién firma cada rol (catálogo compartido).
   ============================================================ */
(function () {
  'use strict';
  const { esc, $, $$, toast, fmtDT, tabla, modal, cerrarModal } = window.ZX;
  const API = window.ZX_API;

  const dinero = x => '$' + Number(x || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function cab(t, sub, acciones) {
    return '<div class="page-head"><div><h1 class="page-t">' + esc(t) + '</h1><div class="page-sub">' + esc(sub || '') + '</div></div><div class="btn-row">' + (acciones || '') + '</div></div>';
  }
  function k(l, v, d2, clase) {
    return '<div class="kpi"><div class="kpi-l">' + esc(l) + '</div><div class="kpi-v ' + (clase || '') + '">' + esc(v) + '</div><div class="kpi-d">' + esc(d2) + '</div></div>';
  }
  function txt(id, l, v, tipo, max, extra) {
    return '<div class="field"><label for="' + esc(id) + '">' + esc(l) + '</label><input id="' + esc(id) + '" type="' + (tipo || 'text') + '" maxlength="' + (max || 120) + '" value="' + esc(v == null ? '' : v) + '"' + (extra || '') + '></div>';
  }
  function opts(pares, selv) {
    return pares.map(p => '<option value="' + esc(p[0]) + '"' + (String(p[0]) === String(selv) ? ' selected' : '') + '>' + esc(p[1]) + '</option>').join('');
  }
  function selc(id, l, pares, v, extra) {
    return '<div class="field"><label for="' + esc(id) + '">' + esc(l) + '</label><select id="' + esc(id) + '"' + (extra || '') + '>' + opts(pares, v) + '</select></div>';
  }
  const val = (id, ctx) => { const e = $('#' + id, ctx); return e ? e.value.trim() : ''; };

  /* Ruta de firmas en círculos: hechas en verde, la siguiente resaltada */
  function pasos(ruta, paso, activo) {
    ruta = ruta || [];
    return '<div class="flujo-pasos">' + ruta.map((r, i) =>
      '<span class="paso ' + (i < paso ? 'hecho' : (i === paso && activo ? 'actual' : '')) + '" title="' + esc(r) + '">' + (i + 1) + '</span>' + (i < ruta.length - 1 ? '<span class="flecha">›</span>' : '')).join('') +
      '<span class="page-sub" style="margin:0 0 0 8px">' + paso + '/' + ruta.length + ' firmas</span></div>' +
      '<div class="page-sub" style="margin:0 0 4px">' + esc(ruta.join(' → ')) + '</div>';
  }

  /* Tabla de eventos de una solicitud (o de todas) */
  function eventosTabla(eventos, conRef, refTxt) {
    const cols = [{ t: 'Fecha y hora', v: e => fmtDT(e.ts) }];
    if (conRef) cols.push({ t: refTxt || 'Folio', html: e => '<code>' + esc(e.folio || e.solicitud || '') + '</code>' });
    cols.push({ t: 'Usuario', v: e => e.usuario || '—' }, { t: 'IP', html: e => '<code>' + esc(e.ip || '—') + '</code>' }, { t: 'Rol', v: e => e.rol || '—' }, { t: 'Acción', v: e => e.accion }, { t: 'Detalle', v: e => e.detalle || '' });
    return tabla(cols, eventos, { vacio: 'Sin eventos.' });
  }

  /* ---------- Gráficas SVG ---------- */
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1)))); const f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
  function marco(o, max, fmtY) {
    const W = 560, H = 230, mL = 54, mB = 30, mT = 10, mR = 10;
    const iw = W - mL - mR, ih = H - mT - mB; let g = '';
    for (let i = 0; i <= 4; i++) {
      const y = mT + ih - ih * i / 4;
      g += '<line x1="' + mL + '" x2="' + (W - mR) + '" y1="' + y + '" y2="' + y + '" stroke="#e2e8f0"/><text x="' + (mL - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#64748b">' + esc(fmtY(max * i / 4)) + '</text>';
    }
    o.labels.forEach((l, i) => { g += '<text x="' + (mL + iw * (i + .5) / o.labels.length) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="11" fill="#64748b">' + esc(l) + '</text>'; });
    return { W, H, mL, mT, iw, ih, g };
  }
  function leyenda(series) { return '<div class="leyenda">' + series.map(s => '<span><i style="background:' + s.color + '"></i>' + esc(s.nombre) + '</span>').join('') + '</div>'; }
  /* o = { labels, series: [{ nombre, color, datos }], apilado, fmtY } */
  function barras(o) {
    const fmtY = o.fmtY || (v => String(Math.round(v)));
    const n = o.labels.length, ns = o.series.length;
    const tot = o.labels.map((_, i) => o.apilado ? o.series.reduce((s, x) => s + (x.datos[i] || 0), 0) : Math.max.apply(null, o.series.map(x => x.datos[i] || 0)));
    const raw = Math.max.apply(null, tot.concat([1])), max = o.fmtY ? nice(raw) : Math.max(4, Math.ceil(raw / 4) * 4);       // conteos: eje con enteros parejos
    const m = marco(o, max, fmtY); let b = '';
    o.labels.forEach((_, i) => {
      const gw = m.iw / n, x0 = m.mL + gw * i;
      if (o.apilado) {
        let acc = 0; const bw = gw * 0.6;
        o.series.forEach(s => { const v = s.datos[i] || 0; if (!v) return; const h = m.ih * v / max; b += '<rect x="' + (x0 + (gw - bw) / 2) + '" y="' + (m.mT + m.ih - acc - h) + '" width="' + bw + '" height="' + h + '" fill="' + s.color + '"><title>' + esc(s.nombre + ': ' + fmtY(v)) + '</title></rect>'; acc += h; });
      } else {
        const bw = gw * 0.72 / ns;
        o.series.forEach((s, j) => { const v = s.datos[i] || 0, h = m.ih * v / max; b += '<rect x="' + (x0 + gw * 0.14 + bw * j) + '" y="' + (m.mT + m.ih - h) + '" width="' + (bw - 2) + '" height="' + h + '" fill="' + s.color + '"><title>' + esc(s.nombre + ': ' + fmtY(v)) + '</title></rect>'; });
      }
    });
    return '<div class="grafica"><svg viewBox="0 0 ' + m.W + ' ' + m.H + '" role="img">' + m.g + b + '</svg>' + leyenda(o.series) + '</div>';
  }
  function lineas(o) {
    const fmtY = o.fmtY || (v => String(Math.round(v)));
    const raw = Math.max.apply(null, o.series.reduce((a, s) => a.concat(s.datos), []).concat([1])), max = o.fmtY ? nice(raw) : Math.max(4, Math.ceil(raw / 4) * 4);
    const m = marco(o, max, fmtY); let b = '';
    o.series.forEach(s => {
      const pts = s.datos.map((v, i) => [m.mL + m.iw * (i + .5) / o.labels.length, m.mT + m.ih - m.ih * (v || 0) / max]);
      b += '<polyline fill="none" stroke="' + s.color + '" stroke-width="2.5" points="' + pts.map(p => p.join(',')).join(' ') + '"/>' +
        pts.map((p, i) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" fill="' + s.color + '"><title>' + esc(s.nombre + ': ' + fmtY(s.datos[i] || 0)) + '</title></circle>').join('');
    });
    return '<div class="grafica"><svg viewBox="0 0 ' + m.W + ' ' + m.H + '" role="img">' + m.g + b + '</svg>' + leyenda(o.series) + '</div>';
  }

  /* ---------- Vista «Firmantes» ---------- */
  async function vistaFirmantes(main, emps) {
    ZX.cargando(main);
    let roles, firm, solo;
    try { [roles, firm, solo] = await Promise.all([API.flujo.roles(), API.flujo.firmantes(), API.flujo.soloDesignados()]); }
    catch (e) { main.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; return; }
    const nom = id => (emps.find(e => e.id === id) || {}).nombre || id;
    main.innerHTML =
      cab('Firmantes', 'Quién firma cada rol de las rutas de MOPER y de Préstamos') +
      '<div class="priv">' + (solo
        ? '🔒 <div><b>Regla activa:</b> sólo firman las personas designadas en cada rol (y, en «Jefe directo», el jefe que la persona tiene asignado en el portal).</div>'
        : '🧪 <div><b>Modo piloto:</b> Administración puede firmar en nombre de cualquier rol; cada firma queda registrada con la persona real que la hizo. Antes de operar, designa a los firmantes y activa la regla (<code>firma_solo_designados</code> en <code>config_portal</code>).</div>') + '</div>' +
      tabla([
        { t: 'Rol', html: r => '<b>' + esc(r.rol) + '</b>' + (r.descripcion ? '<div class="page-sub" style="margin:2px 0 0">' + esc(r.descripcion) + '</div>' : '') },
        { t: 'Firmantes designados', html: r => {
          const f = firm.filter(x => x.rol === r.rol);
          return f.length ? f.map(x => '<span class="firmante-chip">' + esc(x.empleado + ' · ' + nom(x.empleado)) + '<button data-quitar="' + esc(r.rol) + '|' + esc(x.empleado) + '" title="Quitar" aria-label="Quitar">×</button></span>').join('') : '<span class="page-sub">Sin designar</span>'; } },
        { t: '', html: r => '<button class="btn sm" data-add="' + esc(r.rol) + '">＋ Designar</button>' }], roles, { vacio: 'Sin roles.' });
    $$('[data-quitar]', main).forEach(b => b.addEventListener('click', async () => {
      const [rol, emp] = b.dataset.quitar.split('|');
      try { await API.flujo.quitar(rol, emp); toast('Firmante quitado.', 'ok'); vistaFirmantes(main, emps); } catch (e) { toast(e.message, 'no'); }
    }));
    $$('[data-add]', main).forEach(b => b.addEventListener('click', () => {
      const rol = b.dataset.add;
      modal({
        titulo: 'Designar firmante · ' + rol, ancho: 'md',
        cuerpo: '<datalist id="dl_firm">' + emps.slice().sort((a, c) => a.nombre.localeCompare(c.nombre, 'es')).map(e => '<option value="' + esc(e.id + ' · ' + e.nombre) + '">').join('') + '</datalist>' +
          '<div class="field"><label for="f_emp">Persona (escribe su nombre o número)</label><input id="f_emp" list="dl_firm" autocomplete="off" placeholder="Ej. 2859 o nombre"></div>',
        botones: [{ txt: 'Cancelar', clase: 'gh' }, { txt: 'Designar', accion: async (m) => {
          const id = (val('f_emp', m).split(' · ')[0] || '').trim();
          if (!emps.some(e => e.id === id)) return toast('Elige a una persona de la lista.', 'wa');
          try { await API.flujo.asignar(rol, id); cerrarModal(); toast('Firmante designado.', 'ok'); vistaFirmantes(main, emps); }
          catch (e) { toast(/duplicate|unique/i.test(e.message) ? 'Esa persona ya está designada en ese rol.' : e.message, 'no'); } } }]
      });
    }));
  }

  window.ZXF = { dinero, cab, k, txt, selc, opts, val, pasos, eventosTabla, barras, lineas, vistaFirmantes };
})();
