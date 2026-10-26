/* ============================================================
   Portal RRHH — MOPER · Movimientos de Personal   (PILOTO: sólo Administración)
   ------------------------------------------------------------
   Puerto del prototipo «MOPER — Aplicativo» a un módulo real:
   las rutas de firma y los cambios de estado los calcula la base de datos.
   ============================================================ */
(function () {
  'use strict';
  const { esc, $, $$, toast, fmt, fmtDT, tabla } = window.ZX;
  const API = window.ZX_API, F = window.ZXF;
  const { cab, k, txt, selc, opts, val } = F;

  const sesion = ZX.requiereSesion('moper');
  if (!sesion) return;
  const shell = ZX.montarShell('moper', 'MOPER · Movimientos de Personal', [
    { id: 'nueva', nombre: 'Nueva solicitud', ico: '➕' }, { id: 'mis', nombre: 'Mis solicitudes', ico: '📄' },
    { id: 'bandeja', nombre: 'Bandeja de firmas', ico: '✍️' }, { id: 'panel', nombre: 'Panel de RH', ico: '📊' }, { id: 'firmantes', nombre: 'Firmantes', ico: '👥' }]);
  if (!shell) return;
  const main = shell.main;

  const TIPOS = { A: 'Alta de personal y nueva creación', B: 'Cambio de departamento', C: 'Cambio de puesto', D: 'Cambio de sueldo', E: 'Baja de personal' };
  const MOTIVOS_E = ['Terminación contrato 90D', '4 faltas injustificadas en el mes', 'Renuncia voluntaria', 'Rescisión laboral'];
  const MOTIVOS_D = ['Promoción', 'Méritos', 'Ajuste'];
  const norm = t => String(t || '').trim().toLowerCase();

  let D = { emps: [], depts: [], dirs: [], sols: [], eventos: [], roles: [], firm: [], soloDes: false };
  let vista = 'nueva', fRol = '', fEstado = '', sel = null, empSel = null;
  const empDe = id => D.emps.find(e => e.id === id) || {};
  const nombreDe = id => (id ? (empDe(id).nombre || id) : '—');

  async function recargar() {
    const [emps, depts, dirs, sols, ev, roles, firm, solo] = await Promise.all([API.empleados.lista(), API.colab.departamentos(), API.colab.direcciones(), API.moper.lista(), API.moper.eventos(), API.flujo.roles(), API.flujo.firmantes(), API.flujo.soloDesignados()]);
    D = { emps: emps.filter(e => e.id !== '9999'), depts, dirs, sols, eventos: ev, roles, firm, soloDes: solo };
  }
  const nav = ZX.bindVistas(v => { vista = v; render(); });
  ZX.arranque(async function () { ZX.cargando(main); await recargar(); render(); });
  async function refrescar() { await recargar(); render(); }
  function render() { main.oninput = main.onchange = null; ({ nueva, mis, bandeja, panel, firmantes }[vista] || nueva)(); }
  function firmantes() { F.vistaFirmantes(main, D.emps); }

  /* Espejo de las reglas del servidor, sólo para mostrar la ruta antes de enviar */
  function rutaDe(tipo, promo, dc) {
    if (tipo === 'A') return promo ? ['Jefe directo', 'Gerente de área', 'Dirección General', 'Gerente anterior', 'Dirección de RH'] : ['Jefe directo', 'Gerente de área', 'Dirección General', 'Dirección de RH'];
    if (tipo === 'B') return ['Jefe directo', 'Gerente de área', 'Gerente anterior', 'Dirección de RH'];
    if (tipo === 'C') return dc ? ['Jefe directo', 'Gerente de área', 'Gerente anterior', 'Dirección de RH'] : ['Jefe directo', 'Gerente de área', 'Dirección de RH'];
    return ['Jefe directo', 'Gerente de área', 'Dirección de RH'];
  }
  const badge = e => '<span class="chip ' + ({ 'Pendiente de firma': 'in', Aplicada: 'ok', Rechazada: 'no', Devuelta: 'wa', Cancelada: 'nt' }[e] || 'nt') + '">' + esc(e) + '</span>';
  function resumen(s) {
    const d = s.datos || {};
    const extra = {
      A: 'Puesto: ' + (d.nombrePuesto || '') + ' · Sueldo: $' + (d.sueldo || '') + ' · Fuente: ' + (d.fuente || ''),
      B: 'Hacia: ' + (d.deptoNuevo || '') + ' (CC ' + (d.ccNuevo || '') + ')',
      C: 'Puesto nuevo: ' + (d.puestoNuevo || '') + (s.deptoCambio ? ' · cambia de departamento' : ''),
      D: (d.motivo || '') + ': $' + (d.sueldoActual || '') + ' → $' + (d.sueldoNuevo || ''),
      E: 'Motivo: ' + (d.motivoBaja || '') }[s.tipo];
    return '<b>' + esc(s.folio) + '</b> · ' + esc(TIPOS[s.tipo]) + '<div class="page-sub" style="margin:2px 0 0">' + esc(s.nombre) + ' · ' + esc(s.departamento) + ' · Aplica: ' + esc(s.fechaAplicacion ? fmt(s.fechaAplicacion) : '') + '<br>' + esc(extra) + '</div>';
  }

  /* ---------- Nueva solicitud ---------- */
  function camposTipo(t) {
    const c = (key, label, tipo, extra) => '<div class="field"><label>' + esc(label) + '</label><input data-k="' + key + '" type="' + (tipo || 'text') + '" maxlength="120"' + (extra || '') + '></div>';
    const radios = (key, lista, def) => '<div class="field"><label>' + (key === 'motivo' ? 'Motivo' : 'Motivo de baja') + '</label><div class="radios-linea">' + lista.map((m, i) => '<label class="chk"><input type="radio" name="r_' + key + '" data-k="' + key + '" value="' + esc(m) + '"' + (i === def ? ' checked' : '') + '><span>' + esc(m) + '</span></label>').join('') + '</div></div>';
    if (t === 'A') return '<div class="frow">' + c('nombrePuesto', 'Nombre del puesto a contratar') + c('sueldo', 'Sueldo base mensual ($)', 'number') +
      '<div class="field"><label>Tipo de contrato</label><select data-k="contrato"><option>Nueva creación</option><option>Contrato eventual</option></select></div>' + c('tiempoEventual', 'Tiempo requerido (si es eventual)') + '</div>' +
      '<div class="field"><label>Fuente de reclutamiento</label><div class="radios-linea"><label class="chk"><input type="radio" name="r_fuente" data-k="fuente" value="Promoción interna"><span>Promoción interna</span></label><label class="chk"><input type="radio" name="r_fuente" data-k="fuente" value="Externo" checked><span>Externo</span></label></div></div>';
    if (t === 'B') return '<div class="frow">' + c('ccActual', 'Centro de costo actual') +
      '<div class="field"><label>Departamento nuevo</label><select data-k="deptoNuevo">' + opts([['', '— Elige —']].concat(D.depts.map(x => [x, x])), '') + '</select></div>' + c('ccNuevo', 'Centro de costo nuevo') + '</div>';
    if (t === 'C') return '<div class="frow">' + c('puestoNuevo', 'Puesto nuevo') + '<div class="field"><label>Departamento nuevo (si cambia de área)</label><select data-k="deptoNuevo">' + opts([['', '— Sin cambio de departamento —']].concat(D.depts.map(x => [x, x])), '') + '</select></div></div>' +
      '<p class="page-sub">Si el departamento nuevo es distinto al actual, la ruta incluye al Gerente anterior.</p>';
    if (t === 'D') return radios('motivo', MOTIVOS_D, 0) + '<div class="frow">' + c('sueldoActual', 'Sueldo actual ($)', 'number') + c('sueldoNuevo', 'Sueldo nuevo ($)', 'number') + '</div>';
    if (t === 'E') return radios('motivoBaja', MOTIVOS_E, 0) + c('detalleBaja', 'Detalle de las circunstancias');
    return '';
  }
  function nueva() {
    empSel = null;
    main.innerHTML = cab('Nueva solicitud de movimiento', 'Elige el tipo de movimiento. Los campos y la ruta de firmas se ajustan solos.') +
      '<div class="priv">🧪 <div><b>Piloto sólo para Administración.</b> Las firmas se hacen en nombre de cada rol y quedan registradas con la persona real, su IP y la hora.</div></div>' +
      '<div class="card"><div class="frow">' + selc('m_tipo', 'Tipo de movimiento', Object.keys(TIPOS).map(t => [t, t + ') ' + TIPOS[t]]), 'A') + txt('m_fecha', 'Fecha de aplicación', '', 'date') + '</div>' +
      '<datalist id="dl_emp">' + D.emps.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(e => '<option value="' + esc(e.id + ' · ' + e.nombre) + '">').join('') + '</datalist>' +
      '<div class="field" id="m_pers_f" style="display:none"><label for="m_emp">Persona de la plantilla (escribe nombre o número)</label><input id="m_emp" list="dl_emp" autocomplete="off" placeholder="Ej. 2859 o nombre"></div>' +
      '<div class="frow">' + txt('m_nombre', 'Nombre completo', '') + txt('m_no', 'No. de empleado (vacío en nuevo ingreso)', '', 'text', 20) + txt('m_puesto', 'Puesto actual', '') +
        selc('m_depto', 'Departamento actual', [['', '— Elige —']].concat(D.depts.map(x => [x, x])), '') + selc('m_dir', 'Dirección', [['', '— Elige —']].concat(D.dirs.map(x => [x, x])), '') + txt('m_jefe', 'Jefe al que reporta', '') + '</div>' +
      '<div class="field"><label>Tipo de personal</label><div class="radios-linea"><label class="chk"><input type="radio" name="m_admin" value="Administrativo" checked><span>Administrativo</span></label><label class="chk"><input type="radio" name="m_admin" value="No administrativo"><span>No administrativo</span></label></div></div>' +
      '<hr style="border:none;border-top:1px solid var(--bd,#e2e8f0);margin:14px 0"><div id="camposTipo"></div>' +
      '<div class="field"><label for="m_coment">Comentarios para la autorización</label><textarea id="m_coment" rows="2" maxlength="400" style="width:100%"></textarea></div>' +
      '<div id="m_ruta" class="page-sub"></div><div class="btn-row" style="margin-top:12px"><button class="btn ac" id="m_enviar">Enviar a firma</button><span id="m_msg" class="page-sub"></span></div></div>';
    const pintaTipo = () => {
      const t = $('#m_tipo').value; $('#camposTipo').innerHTML = camposTipo(t); $('#m_pers_f').style.display = t === 'A' ? 'none' : 'block'; if (t === 'A') { $('#m_emp').value = ''; }
      aplicaPersona(); ruta();
    };
    const ruta = () => {
      if (!$('#m_ruta')) return;
      const t = $('#m_tipo').value, fu = $('#camposTipo [data-k="fuente"]:checked'), dn = $('#camposTipo [data-k="deptoNuevo"]');
      const promo = t === 'A' && fu && fu.value === 'Promoción interna', dc = t === 'C' && dn && norm(dn.value) && norm(dn.value) !== norm(val('m_depto'));
      const r = rutaDe(t, promo, dc); $('#m_ruta').innerHTML = '<b>Ruta de firmas:</b> ' + r.map((x, i) => (i + 1) + '. ' + esc(x)).join(' → ');
    };
    const aplicaPersona = () => {
      const t = $('#m_tipo').value, id = val('m_emp').split(' · ')[0]; empSel = t !== 'A' ? (D.emps.find(e => e.id === id) || null) : null;
      const lock = !!empSel;
      if (empSel) { $('#m_nombre').value = empSel.nombre; $('#m_no').value = empSel.id; $('#m_puesto').value = empSel.puesto || ''; $('#m_depto').value = empSel.departamento || ''; $('#m_dir').value = empSel.direccion || ''; $('#m_jefe').value = empSel.jefe ? nombreDe(empSel.jefe) : ''; }
      ['m_nombre', 'm_no', 'm_puesto', 'm_jefe'].forEach(i => { $('#' + i).readOnly = lock; }); ['m_depto', 'm_dir'].forEach(i => { $('#' + i).disabled = lock; });
    };
    $('#m_tipo').addEventListener('change', pintaTipo);
    $('#m_emp').addEventListener('input', () => { aplicaPersona(); ruta(); });
    main.oninput = ruta; main.onchange = ruta;
    $('#m_enviar').addEventListener('click', async () => {
      const tipo = $('#m_tipo').value;
      const d = { empleado: empSel ? empSel.id : '', nombre: val('m_nombre'), noEmpleado: val('m_no'), puesto: val('m_puesto'), departamento: val('m_depto'), direccion: val('m_dir'), jefe: val('m_jefe'),
        admin: ($('input[name="m_admin"]:checked') || {}).value || 'Administrativo', fechaAplicacion: val('m_fecha'), comentarios: val('m_coment') };
      $$('#camposTipo [data-k]').forEach(el => { if (el.type === 'radio') { if (el.checked) d[el.dataset.k] = el.value; } else d[el.dataset.k] = el.value.trim(); });
      const b = $('#m_enviar'); b.disabled = true;
      try { const s = await API.moper.crear(tipo, d); toast('Solicitud ' + s.folio + ' enviada a firma.', 'ok'); await recargar(); nueva(); $('#m_msg').textContent = 'Solicitud ' + s.folio + ' enviada a firma.'; }
      catch (e) { toast(e.message, 'no'); b.disabled = false; }
    });
    pintaTipo();
  }

  /* ---------- Mis solicitudes ---------- */
  function mis() {
    const yo = sesion.id || sesion.nomina, lista = D.sols.filter(s => !yo || s.creadoPor === yo);
    main.innerHTML = cab('Mis solicitudes', 'Estatus y avance de firmas de cada solicitud que enviaste.') +
      (lista.length ? lista.map(s => '<div class="card"><div style="margin-bottom:6px">' + badge(s.estado) + '</div>' + resumen(s) + F.pasos(s.ruta, s.paso, s.estado === 'Pendiente de firma') +
        '<div class="btn-row">' + (s.estado === 'Devuelta' ? '<button class="btn sm" data-act="reenviar" data-folio="' + esc(s.folio) + '">Reenviar</button>' : '') +
        (s.estado === 'Pendiente de firma' && s.paso === 0 ? '<button class="btn gh sm" data-act="cancelar" data-folio="' + esc(s.folio) + '">Cancelar</button>' : '') + '</div></div>').join('')
        : '<div class="empty">Aún no hay solicitudes.</div>');
    acciones();
  }

  /* ---------- Bandeja de firmas ---------- */
  const miRol = (rol, s) => !D.soloDes || D.firm.some(f => f.rol === rol && f.empleado === (sesion.id || sesion.nomina)) || (rol === 'Jefe directo' && s.empleado && empDe(s.empleado).jefe === (sesion.id || sesion.nomina));
  function bandeja() {
    const pend = D.sols.filter(s => s.estado === 'Pendiente de firma' && (!fRol || s.ruta[s.paso] === fRol));
    main.innerHTML = cab('Bandeja de firmas', 'Solicitudes que esperan firma. Firmar avanza la ruta; el último rol cierra y aplica el movimiento.') +
      '<div class="filters"><div class="field"><label>Filtrar por rol que debe firmar</label><select id="b_rol">' + opts([['', 'Todos los roles']].concat(D.roles.map(r => [r.rol, r.rol])), fRol) + '</select></div></div>' +
      (D.soloDes ? '' : '<div class="priv">🧪 <div>Modo piloto: puedes firmar en nombre del rol que corresponda. La firma queda registrada con tu usuario.</div></div>') +
      (pend.length ? pend.map(s => { const rol = s.ruta[s.paso], puedo = miRol(rol, s);
        return '<div class="card">' + resumen(s) + F.pasos(s.ruta, s.paso, true) + '<div class="page-sub" style="margin:0 0 6px">Espera la firma de: <b>' + esc(rol) + '</b></div>' +
          '<div class="field"><label>Comentario o motivo (obligatorio para devolver o rechazar)</label><input id="c-' + esc(s.folio) + '" maxlength="300"></div>' +
          '<div class="btn-row"><button class="btn ac sm" data-act="firmar" data-folio="' + esc(s.folio) + '" data-rol="' + esc(rol) + '"' + (puedo ? '' : ' disabled') + '>Firmar como ' + esc(rol) + '</button>' +
          '<button class="btn gh sm" data-act="devolver" data-folio="' + esc(s.folio) + '" data-rol="' + esc(rol) + '"' + (puedo ? '' : ' disabled') + '>Devolver</button>' +
          '<button class="btn gh sm" data-act="rechazar" data-folio="' + esc(s.folio) + '" data-rol="' + esc(rol) + '"' + (puedo ? '' : ' disabled') + '>Rechazar</button></div>' +
          (puedo ? '' : '<div class="page-sub">No estás designado como «' + esc(rol) + '».</div>') + '</div>'; }).join('')
        : '<div class="empty">No hay solicitudes pendientes de firma.</div>');
    $('#b_rol').addEventListener('change', e => { fRol = e.target.value; bandeja(); }); acciones();
  }

  /* Acciones de las tarjetas (firmar, devolver, rechazar, reenviar, cancelar) */
  function acciones() {
    $$('[data-act]', main).forEach(b => b.addEventListener('click', async () => {
      const act = b.dataset.act, folio = b.dataset.folio, rol = b.dataset.rol, inp = $('#c-' + folio), texto = inp ? inp.value.trim() : '';
      if ((act === 'devolver' || act === 'rechazar') && !texto) { if (inp) { inp.focus(); inp.placeholder = 'Escribe el ' + (act === 'devolver' ? 'comentario' : 'motivo'); } return toast('Escribe el ' + (act === 'devolver' ? 'comentario' : 'motivo') + '.', 'wa'); }
      try {
        if (act === 'firmar') await API.moper.firmar(folio, rol); if (act === 'devolver') await API.moper.devolver(folio, rol, texto); if (act === 'rechazar') await API.moper.rechazar(folio, rol, texto);
        if (act === 'reenviar') await API.moper.reenviar(folio); if (act === 'cancelar') await API.moper.cancelar(folio);
        toast('Listo.', 'ok'); await refrescar();
      } catch (e) { toast(e.message, 'no'); }
    }));
  }

  /* ---------- Panel de RH ---------- */
  function panel() {
    const S = D.sols, c = e => S.filter(s => s.estado === e).length, cerradas = c('Aplicada') + c('Rechazada'), tasa = cerradas ? Math.round(c('Rechazada') / cerradas * 100) : 0;
    const venc = S.filter(s => s.estado === 'Pendiente de firma' && Date.now() - new Date(s.turnada).getTime() > 48 * 3600 * 1000);
    const lista = S.filter(s => !fEstado || s.estado === fEstado), det = S.find(s => s.folio === sel);
    main.innerHTML = cab('Panel de control · Dirección de RH', 'Indicadores y estatus de todas las solicitudes.') +
      '<div class="grid g4" style="margin-bottom:14px">' + k('Total de solicitudes', S.length, 'Todas') + k('Pendientes de firma', c('Pendiente de firma'), 'En ruta') + k('Aplicadas', c('Aplicada'), 'Cerradas', 'gn') +
        k('Rechazadas', c('Rechazada'), 'Tasa de rechazo ' + tasa + '%', c('Rechazada') ? 'dn' : '') + k('Devueltas', c('Devuelta'), 'Esperan al solicitante') + '</div>' +
      '<div class="grid g2"><div class="card"><div class="card-t">Solicitudes por tipo</div>' + F.barras({ labels: Object.keys(TIPOS), series: [{ nombre: 'Solicitudes', color: '#0D18A8', datos: Object.keys(TIPOS).map(t => S.filter(s => s.tipo === t).length) }] }) +
        '<div class="page-sub">' + Object.keys(TIPOS).map(t => t + ') ' + TIPOS[t]).join(' · ') + '</div></div>' +
      '<div class="card"><div class="card-t">Vencidas (más de 48 h sin firma)</div>' + (venc.length ? venc.map(s => '<div style="padding:4px 0"><code>' + esc(s.folio) + '</code> · espera a ' + esc(s.ruta[s.paso]) + '</div>').join('') : '<div class="page-sub">Sin solicitudes vencidas.</div>') + '</div></div>' +
      '<div class="card"><div class="filters" style="margin:0 0 8px"><div class="field"><label>Estatus</label><select id="p_est">' + opts([['', 'Todos los estatus'], ['Pendiente de firma', 'Pendiente de firma'], ['Devuelta', 'Devuelta'], ['Rechazada', 'Rechazada'], ['Aplicada', 'Aplicada'], ['Cancelada', 'Cancelada']], fEstado) + '</select></div></div>' +
      tabla([{ t: 'Folio', html: s => '<code>' + esc(s.folio) + '</code>' }, { t: 'Tipo', v: s => s.tipo + ') ' + TIPOS[s.tipo] }, { t: 'Colaborador', k: 'nombre' }, { t: 'Estatus', html: s => badge(s.estado) }, { t: 'Firmas', v: s => s.paso + '/' + s.ruta.length },
        { t: '', html: s => '<button class="btn gh sm" data-ver="' + esc(s.folio) + '">Ver</button>' }], lista, { vacio: 'Sin solicitudes con ese estatus.' }) + '</div>' +
      (det ? '<div class="card"><div class="card-t">Detalle ' + esc(det.folio) + ' ' + badge(det.estado) + '</div>' + resumen(det) + F.pasos(det.ruta, det.paso, det.estado === 'Pendiente de firma') + F.eventosTabla(D.eventos.filter(e => e.folio === det.folio).slice().reverse(), false) + '</div>' : '') +
      '<div class="card"><div class="card-t">Bitácora de auditoría</div><p class="page-sub">Registro de cada evento, escrito por el servidor con el usuario real y su IP. No se borra ni se edita.</p>' + F.eventosTabla(D.eventos.slice(0, 200), true) + '</div>';
    $('#p_est').addEventListener('change', e => { fEstado = e.target.value; panel(); });
    $$('[data-ver]', main).forEach(b => b.addEventListener('click', () => { sel = b.dataset.ver; panel(); }));
  }
})();
