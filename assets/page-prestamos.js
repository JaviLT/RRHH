/* ============================================================
   Portal RRHH — Préstamos y Adelantos de Nómina   (PILOTO: sólo Administración)
   ------------------------------------------------------------
   Puerto del prototipo «Solicitud de préstamos personales y adelantos de nómina».
   El motor de reglas, las rutas de firma y los estados viven en la base de datos;
   esta pantalla sólo captura, muestra el resultado y pide las firmas.
   ============================================================ */
(function () {
  'use strict';
  const { esc, $, $$, toast, fmt, fmtDT, hoyISO, tabla, modal, cerrarModal } = window.ZX;
  const API = window.ZX_API, F = window.ZXF;
  const { cab, k, txt, selc, opts, val, dinero } = F;

  const sesion = ZX.requiereSesion('prestamos');
  if (!sesion) return;
  const shell = ZX.montarShell('prestamos', 'Préstamos y Adelantos de Nómina', [
    { id: 'nueva', nombre: 'Nueva solicitud', ico: '➕' }, { id: 'bandeja', nombre: 'Bandeja y firmas', ico: '✍️' }, { id: 'kpi', nombre: 'Indicadores', ico: '📊' },
    { id: 'parametros', nombre: 'Parámetros', ico: '⚙️' }, { id: 'firmantes', nombre: 'Firmantes', ico: '👥' }]);
  if (!shell) return;
  const main = shell.main;
  const yo = sesion.id || sesion.nomina;

  let D = { emps: [], sols: [], eventos: [], params: {}, paramsFilas: [], firm: [], soloDes: false };
  let vista = 'nueva', sel = null, fEstado = '', fTipo = '', empSel = null;
  const empDe = id => D.emps.find(e => e.id === id) || {};
  const P = c => D.params[c];
  const COLORES = ['#0D18A8', '#227EF6', '#0e7490', '#94a3b8', '#64748b', '#cbd5e1'];

  async function recargar() {
    const [emps, sols, ev, par, firm, solo] = await Promise.all([API.empleados.lista(), API.prestamos.lista(), API.prestamos.eventos(), API.prestamos.parametros(), API.flujo.firmantes(), API.flujo.soloDesignados()]);
    D.emps = emps.filter(e => e.id !== '9999'); D.sols = sols; D.eventos = ev; D.paramsFilas = par; D.params = {}; par.forEach(r => { D.params[r.clave] = r.valor; }); D.firm = firm; D.soloDes = solo;
  }
  ZX.bindVistas(v => { vista = v; render(); });
  ZX.arranque(async function () { ZX.cargando(main); await recargar(); render(); });
  async function refrescar() { await recargar(); render(); }
  function render() { main.oninput = main.onchange = null; ({ nueva, bandeja, kpi, parametros, firmantes: () => F.vistaFirmantes(main, D.emps) }[vista] || nueva)(); }

  const fechaLarga = f => new Date(f + 'T12:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const pagoTxt = (via, f) => via === 'transferencia' ? 'Transferencia: inmediata o al día siguiente' : via === 'nomina' ? 'Nómina: ' + fechaLarga(f) : 'Entrega inmediata por Relaciones Laborales';
  const esTransfer = m => (P('motivos_transferencia') || []).indexOf(m) >= 0;
  const badge = e => '<span class="chip ' + ({ 'En firma': 'in', Aprobado: 'ok', Rechazado: 'no', Devuelto: 'wa' }[e] || 'nt') + '">' + esc(e) + '</span>';
  function antigTxt(a, f) {
    const A = new Date(a + 'T00:00:00'), Fd = new Date(f + 'T00:00:00'); let y = Fd.getFullYear() - A.getFullYear(), m = Fd.getMonth() - A.getMonth();
    if (Fd.getDate() < A.getDate()) m--; if (m < 0) { y--; m += 12; } if (y < 0) { y = 0; m = 0; }
    return y + (y === 1 ? ' año' : ' años') + ' y ' + m + (m === 1 ? ' mes' : ' meses');
  }
  const radio = n => { const e = $('input[name="' + n + '"]:checked'); return e ? e.value : ''; };
  const chk = id => !!($('#' + id) && $('#' + id).checked);
  const num = id => parseFloat(val(id)) || 0;

  /* ---------- Nueva solicitud ---------- */
  function nueva() {
    empSel = null;
    const motivos = P('motivos') || [], cuotas = P('cuotas_semanales') || [100, 200];
    main.innerHTML = cab('Solicitud de préstamos personales y adelantos de nómina', 'Captura la solicitud: el motor de reglas de la base de datos la evalúa y define la ruta de firmas.') +
      '<div class="priv">🧪 <div><b>Piloto sólo para Administración.</b> Los topes, ventanas y montos son parámetros editables en la pestaña «Parámetros»; deben ser confirmados por quien dueña la política.</div></div>' +
      '<div class="card"><div class="card-t">1. ¿Qué tipo de solicitud necesitas?</div><div class="radios-linea">' +
        '<label class="chk"><input type="radio" name="p_tipo" value="PPU" checked><span><b>Préstamo personal</b> · hasta ' + esc(P('ppu_tope_dias')) + ' días de sueldo, ' + esc(P('ppu_max_por_anio')) + ' vez al año, con plan de pagos.</span></label>' +
        '<label class="chk"><input type="radio" name="p_tipo" value="FAS"><span><b>Adelanto de nómina</b> · hasta $' + esc(P('fas_tope_monto')) + ', ' + esc(P('fas_max_por_anio')) + ' veces al año, en dos descuentos.</span></label></div>' +
      '<div id="bq_motivo"><div class="card-t" style="margin-top:14px">Motivo</div><div class="radios-linea">' + motivos.map((m, i) => '<label class="chk"><input type="radio" name="p_motivo" value="' + esc(m) + '"' + (i === 0 ? ' checked' : '') + '><span>' + esc(m) + '</span></label>').join('') + '</div>' +
      '<div class="page-sub" id="p_via"></div><div class="field"><label for="p_expl">Explica el motivo (obligatorio si eliges «Otros»)</label><textarea id="p_expl" rows="2" maxlength="300" style="width:100%"></textarea></div></div></div>' +
      '<div class="card"><div class="card-t">2. Datos de la solicitud</div><datalist id="dl_pe">' + D.emps.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(e => '<option value="' + esc(e.id + ' · ' + e.nombre) + '">').join('') + '</datalist>' +
      '<div class="frow"><div class="field"><label for="p_emp">Persona (escribe nombre o número de nómina)</label><input id="p_emp" list="dl_pe" autocomplete="off" placeholder="Ej. 2859 o nombre"></div>' + txt('p_depto', 'Departamento', '', 'text', 60, ' readonly') + '</div>' +
      '<div class="frow">' + txt('p_fecha', 'Fecha de solicitud', hoyISO(), 'date') + txt('p_hora', 'Hora', new Date().toTimeString().slice(0, 5), 'time') + '</div>' +
      '<div class="frow">' + txt('p_diario', 'Sueldo diario ($)', '', 'number', 12, ' min="0" step="0.01"') + txt('p_semanal', 'Sueldo semanal ($) · calculado (7 días)', '', 'number', 12, ' readonly') + '</div>' +
      '<div class="frow">' + txt('p_alta', 'Fecha de alta', '', 'date') + txt('p_monto', 'Monto solicitado ($)', '', 'number', 12, ' min="0" step="0.01"') + '</div>' +
      '<div class="page-sub" id="p_antig"></div><div class="page-sub" id="p_valmonto" style="font-weight:600"></div>' +
      '<div id="campoPPU"><div class="frow">' + selc('p_cuota', 'Cuota semanal del plan de pagos ($)', cuotas.map(c => [c, '$' + c]), cuotas[0]) + selc('p_vac', 'Anticipo vacacional previo (abril o agosto)', [['no', 'No'], ['si', 'Sí']], 'no') + '</div>' +
        '<div class="frow">' + txt('p_faltas', 'Faltas injustificadas (últimos 60 días)', '0', 'number', 3, ' min="0"') + txt('p_sanc', 'Amonestaciones (últimos 6 meses)', '0', 'number', 3, ' min="0"') + txt('p_prest', 'Préstamos urgentes previos en el año (el sistema también cuenta los suyos)', '0', 'number', 3, ' min="0"') + '</div>' +
        '<label class="chk"><input type="checkbox" id="p_planta"><span>Cuenta con planta</span></label></div>' +
      '<div id="campoFAS" style="display:none"><div class="frow">' + txt('p_faltas30', 'Faltas o retardos (30 días)', '0', 'number', 3, ' min="0"') + txt('p_antic', 'Anticipos previos en el año (el sistema también cuenta los suyos)', '0', 'number', 3, ' min="0"') + selc('p_saldo', 'Saldo pendiente de anticipo anterior', [['no', 'No'], ['si', 'Sí']], 'no') + '</div></div>' +
      '<div id="filaEvid"><label class="chk"><input type="checkbox" id="p_evid"><span>Adjunta evidencia documental</span></label></div>' +
      '<div id="bloqueArchivo" class="priv" style="display:none">📎 <div><b>Evidencia obligatoria para pagos por transferencia.</b> Sin archivo, la solicitud queda devuelta y no entra a firma.<div class="field" style="margin-top:8px"><input id="p_archivo" type="file" accept=".pdf,.jpg,.jpeg,.png"></div></div></div>' +
      '<label class="chk"><input type="checkbox" id="p_fuerza"><span>Caso de fuerza mayor justificable</span></label><label class="chk" id="f_urg"><input type="checkbox" id="p_urg"><span>Extrema urgencia (meses restringidos)</span></label>' +
      '<div class="btn-row" style="margin-top:14px"><button class="btn ac" id="p_eval">Evaluar</button><button class="btn gh" id="p_limpiar">Limpiar</button></div></div><div id="p_res"></div>';
    const porTipo = () => {
      const ppu = radio('p_tipo') === 'PPU';
      $('#bq_motivo').style.display = ppu ? 'block' : 'none'; $('#campoPPU').style.display = ppu ? 'block' : 'none'; $('#campoFAS').style.display = ppu ? 'none' : 'block'; $('#f_urg').style.display = ppu ? 'flex' : 'none';
      via(); monto(); $('#p_res').innerHTML = '';
    };
    const via = () => {
      const ppu = radio('p_tipo') === 'PPU', m = radio('p_motivo'), t = ppu && esTransfer(m);
      $('#bloqueArchivo').style.display = t ? 'flex' : 'none'; $('#filaEvid').style.display = (!ppu || t) ? 'none' : 'block';
      $('#p_via').textContent = !ppu ? '' : (m === 'Otros' ? 'Otros requiere excepción de Dirección de área y se paga por nómina. ' : 'Este motivo se paga por ' + (t ? 'transferencia bancaria (aprueban Dirección de área, Dirección de RH y Dirección Administrativa)' : 'nómina (jueves de pago según corte del martes 12:00)') + '. ') + 'El pagaré es obligatorio a partir de $' + P('pagare_desde') + '.';
    };
    const monto = () => {
      const caja = $('#p_valmonto'), m = num('p_monto'), diario = num('p_diario'), a = val('p_alta');
      $('#p_antig').textContent = a ? 'Antigüedad al día de la solicitud: ' + antigTxt(a, val('p_fecha') || hoyISO()) : '';
      if (!m) { caja.textContent = ''; return; }
      if (radio('p_tipo') === 'FAS') caja.textContent = m <= P('fas_tope_monto') ? 'Dentro de política: el adelanto es de hasta $' + P('fas_tope_monto') + '.' : 'Excede $' + P('fas_tope_monto') + ': el adelanto de nómina no admite este monto.';
      else { const tope = P('ppu_tope_dias') * diario; caja.textContent = !diario ? 'Captura el sueldo diario para validar el monto.' : m <= tope ? 'Dentro de política: hasta ' + P('ppu_tope_dias') + ' días de sueldo (' + dinero(tope) + ').' : 'Excepción: el monto supera ' + P('ppu_tope_dias') + ' días de sueldo (' + dinero(tope) + '). Requiere Dirección de área y pagaré.'; }
    };
    $$('input[name="p_tipo"]').forEach(r => r.addEventListener('change', porTipo)); $$('input[name="p_motivo"]').forEach(r => r.addEventListener('change', () => { via(); $('#p_res').innerHTML = ''; }));
    main.oninput = main.onchange = (e) => {
      if (e.target.id === 'p_emp') { const id = val('p_emp').split(' · ')[0]; empSel = D.emps.find(x => x.id === id) || null; $('#p_depto').value = empSel ? (empSel.departamento || '') : ''; if (empSel && empSel.ingreso) $('#p_alta').value = empSel.ingreso; }
      if (e.target.id === 'p_diario') $('#p_semanal').value = (num('p_diario') * 7).toFixed(2);
      if (/^p_(monto|diario|alta|fecha)$/.test(e.target.id) || e.target.id === 'p_emp') monto();
    };
    $('#p_limpiar').addEventListener('click', nueva); $('#p_eval').addEventListener('click', evaluar);
    porTipo();
  }
  function reunir() {
    const tipo = radio('p_tipo'), ppu = tipo === 'PPU';
    return { tipo, motivo: ppu ? radio('p_motivo') : null, empleado: empSel ? empSel.id : '', depto: val('p_depto'), fecha: val('p_fecha'), hora: val('p_hora') || '09:00', diario: num('p_diario'), alta: val('p_alta'), monto: num('p_monto'),
      cuota: val('p_cuota'), vacacional: val('p_vac') === 'si', faltas: num('p_faltas'), sanciones: num('p_sanc'), prestamos: num('p_prest'), planta: chk('p_planta'), faltas30: num('p_faltas30'), anticipos: num('p_antic'),
      saldo: val('p_saldo') === 'si', explicacion: val('p_expl'), evidencia: chk('p_evid'), fuerza: chk('p_fuerza'), urgencia: chk('p_urg') };
  }
  function validar(d) {
    if (!d.empleado) return 'Elige a la persona de la plantilla.';
    if (!d.fecha) return 'Captura la fecha de solicitud.'; if (!d.alta) return 'Captura la fecha de alta del colaborador.'; if (!(d.monto > 0)) return 'Captura un monto mayor a cero.';
    if (d.tipo === 'PPU' && d.motivo === 'Otros' && !d.explicacion) return 'Explica el motivo del préstamo.';
    return '';
  }
  async function evaluar() {
    const d = reunir(), err = validar(d); if (err) return toast(err, 'wa');
    const archivo = $('#p_archivo') && $('#p_archivo').files[0], transfer = d.tipo === 'PPU' && esTransfer(d.motivo);
    if (transfer && archivo) d.archivo = { pendiente: true, nombre: archivo.name };
    let ev; try { ev = await API.prestamos.simular(d); } catch (e) { return toast(e.message, 'no'); }
    const clase = ev.estado === 'En firma' ? (ev.excepcion ? 'ex' : 'ok') : ev.estado === 'Devuelto' ? 'dev' : 'no';
    const titulo = ev.estado === 'En firma' ? (ev.excepcion ? 'Se enviará con excepción: requiere Dirección de área.' : 'Cumple: se enviará por la ruta ordinaria.') : ev.estado === 'Devuelto' ? 'Se devolverá para corrección.' : 'No cumple: se rechazará.';
    const falta = transfer && !archivo ? 'Falta el archivo de evidencia para el pago por transferencia.' : '';
    $('#p_res').innerHTML = '<div class="card"><div class="card-t">Resultado de la evaluación</div><div class="res-box ' + clase + '"><b>' + esc(titulo) + '</b>' + (ev.motivoEstado || falta ? '<br>' + esc(falta || ev.motivoEstado) : '') + '</div>' +
      (ev.fallas.length ? '<div class="dato-linea"><span>Validaciones</span><span>' + esc(ev.fallas.join('; ')) + '</span></div>' : '') +
      '<div class="dato-linea"><span>Pago</span><span>' + esc(pagoTxt(ev.pagoVia, ev.pagoFecha)) + '</span></div><div class="dato-linea"><span>Descuento</span><span>' + esc(ev.descuentoTxt) + '</span></div>' +
      (ev.ruta.length ? '<div style="margin-top:8px"><b>Ruta de firmas:</b> ' + esc(ev.ruta.join(' → ')) + '</div>' : '') +
      (ev.pagare ? '<div class="priv" style="margin-top:10px">📝 <div><b>Pagaré y plan especial de pagos</b>: se activan en excepciones y en montos de $' + esc(P('pagare_desde')) + ' o más.' +
        '<div class="frow" style="margin-top:8px">' + txt('p_semanas', 'Semanas del plan de pagos', '10', 'number', 3, ' min="1"') + '</div><div id="p_plan" class="page-sub"></div>' +
        '<label class="chk"><input type="checkbox" id="p_acepta"><span>Acepto que debo y pagaré estos montos de manera voluntaria mediante los descuentos aplicados en nómina.</span></label></div></div>' : '') +
      '<div class="btn-row" style="margin-top:12px"><button class="btn ac" id="p_enviar">' + (ev.estado === 'En firma' ? 'Enviar a firma' : 'Registrar (queda ' + esc(ev.estado.toLowerCase()) + ')') + '</button></div></div>';
    const plan = () => {
      const el = $('#p_plan'); if (!el) return; const cuota = parseFloat(d.cuota) || 100, pago = Math.min(cuota, P('tope_descuento_semanal') * d.diario * 7), semanas = Math.max(1, num('p_semanas') || 10);
      const enPlan = pago * semanas, saldo = Math.max(0, d.monto - enPlan), f = new Date(d.fecha + 'T00:00:00'), mes = (f.getMonth() <= 4 ? 'Junio ' : 'Diciembre ') + f.getFullYear();
      el.textContent = 'Descuento semanal: ' + dinero(pago) + ' durante ' + semanas + ' semanas (' + dinero(enPlan) + '). Saldo que se liga al fondo de ahorro de ' + mes + ': ' + dinero(saldo) + '.';
    };
    if (ev.pagare) { $('#p_semanas').addEventListener('input', plan); plan(); }
    $('#p_enviar').addEventListener('click', async () => {
      if (ev.pagare && !chk('p_acepta')) return toast('Acepta el pagaré para continuar.', 'wa');
      const b = $('#p_enviar'); b.disabled = true; b.textContent = 'Guardando…';
      try {
        const carga = Object.assign({}, d, { aceptaPagare: ev.pagare ? chk('p_acepta') : false, semanasPlan: ev.pagare ? num('p_semanas') : null });
        delete carga.archivo; if (transfer && archivo) carga.archivo = await API.prestamos.subirEvidencia(d.empleado, archivo);
        const r = await API.prestamos.crear(carga); await recargar();
        const s = r.solicitud, c2 = s.estado === 'En firma' ? (s.excepcion ? 'ex' : 'ok') : s.estado === 'Devuelto' ? 'dev' : 'no';
        main.oninput = main.onchange = null;
        $('#p_res').innerHTML = '<div class="card"><div class="res-box ' + c2 + '"><b>' + (s.estado === 'En firma' ? (s.excepcion ? 'Enviada con excepción: requiere Dirección de área.' : 'Enviada: ruta ordinaria.') : s.estado === 'Devuelto' ? 'Devuelta para corrección.' : 'Rechazada.') + '</b><br>' + esc(s.motivoEstado || '') + '</div>' +
          '<p>Folio de la solicitud: <b>' + esc(s.id) + '</b>. Puedes seguir la firma en «Bandeja y firmas».</p><div class="btn-row"><button class="btn gh" id="p_otra">Capturar otra solicitud</button></div></div>';
        $('#p_otra').addEventListener('click', nueva); toast('Solicitud ' + s.id + ' registrada.', 'ok');
      } catch (e) { toast(e.message, 'no'); b.disabled = false; b.textContent = 'Enviar a firma'; }
    });
    $('#p_res').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ---------- Bandeja y firmas ---------- */
  const miRol = (rol, s) => !D.soloDes || D.firm.some(f => f.rol === rol && f.empleado === yo) || (rol === 'Jefe directo' && empDe(s.empleado).jefe === yo);
  function bandeja() {
    const lista = D.sols.filter(r => (!fEstado || r.estado === fEstado) && (!fTipo || r.tipo === fTipo));
    main.innerHTML = cab('Bandeja y firmas', 'Solicitudes de préstamo y adelanto con su ruta de firmas.') + '<div class="dos-cols"><div>' +
      '<div class="filters"><div class="field"><label>Estado</label><select id="b_est">' + opts([['', 'Todos'], ['En firma', 'En firma'], ['Aprobado', 'Aprobado'], ['Rechazado', 'Rechazado'], ['Devuelto', 'Devuelto']], fEstado) + '</select></div>' +
      '<div class="field"><label>Tipo</label><select id="b_tipo">' + opts([['', 'Todos'], ['PPU', 'Préstamo personal'], ['FAS', 'Adelanto de nómina']], fTipo) + '</select></div></div>' +
      (lista.length ? lista.map(r => '<button class="lista-sel' + (sel === r.id ? ' sel' : '') + '" data-sel="' + esc(r.id) + '"><b>' + (r.tipo === 'PPU' ? 'Préstamo personal' : 'Adelanto de nómina') + '</b>' + (r.motivo ? ' · ' + esc(r.motivo) : '') + '<br>' + badge(r.estado) + ' ' + dinero(r.monto) + '<small>' + esc(r.empleado) + ' · ' + esc(empDe(r.empleado).nombre || '') + ' · ' + esc(fmt(r.fecha)) + '</small></button>').join('') : '<div class="empty">No hay solicitudes con este filtro.</div>') +
      '</div><div id="detalle" class="card"></div></div>';
    $('#b_est').addEventListener('change', e => { fEstado = e.target.value; bandeja(); }); $('#b_tipo').addEventListener('change', e => { fTipo = e.target.value; bandeja(); });
    $$('[data-sel]', main).forEach(b => b.addEventListener('click', () => { sel = b.dataset.sel; bandeja(); })); detalle();
  }
  function detalle() {
    const c = $('#detalle'), r = D.sols.find(x => x.id === sel);
    if (!r) { c.innerHTML = '<div class="page-sub">Selecciona una solicitud de la lista.</div>'; return; }
    const ev = D.eventos.filter(e => e.solicitud === r.id).slice().reverse(), pendiente = r.estado === 'En firma' ? r.ruta[r.paso] : null;
    const linea = (a, b) => b ? '<div class="dato-linea"><span>' + esc(a) + '</span><span>' + b + '</span></div>' : '';
    let h = '<div class="card-t">' + (r.tipo === 'PPU' ? 'Préstamo personal' : 'Adelanto de nómina') + (r.motivo ? ' · ' + esc(r.motivo) : '') + ' <span style="font-weight:400">' + badge(r.estado) + (r.excepcion ? ' <span class="chip wa">Excepción</span>' : '') + '</span></div>' +
      linea('Folio', '<code>' + esc(r.id) + '</code>') + linea('Colaborador', esc(r.empleado + ' · ' + (empDe(r.empleado).nombre || ''))) + linea('Departamento', esc(r.depto || '')) + linea('Monto', dinero(r.monto)) + linea('Fecha y hora', esc(fmt(r.fecha) + ' ' + (r.hora || ''))) +
      linea('Pago', esc(pagoTxt(r.pagoVia, r.pagoFecha))) + linea('Descuento', esc(r.descuentoTxt || '')) +
      (r.tipo === 'PPU' ? linea('Pagaré', r.pagare ? (r.pagareAceptado ? 'Aceptado el ' + esc(r.pagareAceptado.fecha) + ' a las ' + esc(r.pagareAceptado.hora) + ' (voluntario, vía descuento en nómina)' : 'Pendiente de aceptación') : 'No aplica') : '') +
      linea('Antigüedad', r.alta ? esc(antigTxt(r.alta, r.fecha)) : '') + linea('Explicación', esc(r.explicacion || '')) + linea('Validaciones', esc((r.fallas || []).join('; '))) + linea('Motivo', esc(r.motivoEstado || '')) +
      (r.archivo ? linea('Evidencia', '<button class="btn gh sm" id="d_evid">Ver ' + esc(r.archivo.nombre) + '</button>') : '');
    h += '<div class="card-t" style="margin-top:14px">Ruta de firmas electrónicas</div><ul class="ruta-v">' +
      '<li><div class="punto ok">✓</div><div><b>Solicitante</b><div class="page-sub" style="margin:0">Registró la solicitud · ' + esc(fmtDT(r.creada)) + '</div></div></li>' +
      (r.ruta || []).map((rol, i) => { const e = ev.find(x => x.rol === rol && /^Firmó/.test(x.accion)), rech = r.estado === 'Rechazado' && i === r.paso && !e;
        return '<li><div class="punto ' + (e ? 'ok' : rech ? 'no' : i === r.paso && r.estado === 'En firma' ? 'sig' : '') + '">' + (e ? '✓' : rech ? '✕' : '') + '</div><div><b>' + esc(rol) + '</b><div class="page-sub" style="margin:0">' + (e ? 'Firmado ' + esc(fmtDT(e.ts)) + ' · ' + esc(e.usuario || '') + ' · IP ' + esc(e.ip || '—') : rech ? 'Rechazado' : 'Pendiente') + '</div></div></li>'; }).join('') + '</ul>';
    if (r.estado === 'Devuelto' && r.tipo === 'PPU' && esTransfer(r.motivo) && !r.archivo)
      h += '<div class="priv">📎 <div><b>Falta la evidencia.</b> La solicitud no entra a firma hasta que se adjunte el archivo.<div class="field" style="margin-top:8px"><input id="d_arch" type="file" accept=".pdf,.jpg,.jpeg,.png"></div><div class="btn-row"><button class="btn ac sm" id="d_adj">Adjuntar y enviar a firma</button></div></div></div>';
    if (pendiente) { const puedo = miRol(pendiente, r);
      h += '<div class="priv">✍️ <div>Siguiente firma: <b>' + esc(pendiente) + '</b>.</div></div><div class="field"><label>Comentario o motivo (obligatorio para rechazar o devolver)</label><input id="d_com" maxlength="300"></div>' +
        '<div class="btn-row"><button class="btn ac sm" data-f="firmar"' + (puedo ? '' : ' disabled') + '>Firmar como ' + esc(pendiente) + '</button><button class="btn gh sm" data-f="rechazar"' + (puedo ? '' : ' disabled') + '>Rechazar</button><button class="btn gh sm" data-f="devolver"' + (puedo ? '' : ' disabled') + '>Devolver para corrección</button></div>' +
        '<p class="page-sub">La firma registra usuario, fecha, hora, folio y dirección IP (la escribe el servidor).</p>'; }
    h += '<div class="card-t" style="margin-top:14px">Historial</div>' + F.eventosTabla(ev, false);
    c.innerHTML = h;
    const dEv = $('#d_evid'); if (dEv) dEv.addEventListener('click', async () => { const w = window.open('', '_blank'); try { const u = await API.prestamos.urlEvidencia(r.archivo.ruta); if (w) w.location.href = u; } catch (e) { if (w) w.close(); toast(e.message, 'no'); } });
    const adj = $('#d_adj'); if (adj) adj.addEventListener('click', async () => { const f = $('#d_arch').files[0]; if (!f) return toast('Selecciona el archivo de evidencia.', 'wa');
      try { const a = await API.prestamos.subirEvidencia(r.empleado, f); await API.prestamos.adjuntar(r.id, a); toast('Evidencia adjunta; la solicitud pasó a firma.', 'ok'); await refrescar(); } catch (e) { toast(e.message, 'no'); } });
    $$('[data-f]', c).forEach(b => b.addEventListener('click', async () => {
      const act = b.dataset.f, texto = val('d_com');
      if (act !== 'firmar' && !texto) { $('#d_com').focus(); return toast('Escribe el ' + (act === 'rechazar' ? 'motivo' : 'comentario') + '.', 'wa'); }
      try { if (act === 'firmar') await API.prestamos.firmar(r.id, pendiente); else if (act === 'rechazar') await API.prestamos.rechazar(r.id, pendiente, texto); else await API.prestamos.devolver(r.id, pendiente, texto); toast('Listo.', 'ok'); await refrescar(); }
      catch (e) { toast(e.message, 'no'); }
    }));
  }

  /* ---------- Indicadores ---------- */
  function kpi() {
    const S = D.sols, total = S.length, apr = S.filter(r => r.estado === 'Aprobado'), exc = S.filter(r => r.excepcion).length, rech = S.filter(r => r.estado === 'Rechazado').length;
    const montoApr = apr.reduce((s, r) => s + Number(r.monto || 0), 0), fondoIni = P('fondo_inicial') || 0, saldo = fondoIni - apr.filter(r => r.tipo === 'FAS').reduce((s, r) => s + Number(r.monto || 0), 0), pct = fondoIni ? saldo / fondoIni : 0;
    const ppu = S.filter(r => r.tipo === 'PPU'), pctEv = ppu.length ? Math.round(ppu.filter(r => r.evidencia).length / ppu.length * 100) : 0, tras = S.filter(r => r.traslado).length;
    const meses = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); meses.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); }
    const etq = meses.map(m => { const [y, mm] = m.split('-'); return new Date(+y, +mm - 1, 1).toLocaleDateString('es-MX', { month: 'short', year: '2-digit' }); });
    const serie = t => meses.map(m => S.filter(r => r.tipo === t && String(r.fecha).slice(0, 7) === m).length);
    const motivos = P('motivos') || [];
    const estados = ['En firma', 'Aprobado', 'Excepción', 'Rechazado', 'Devuelto'], contar = (t, e) => S.filter(r => r.tipo === t && (e === 'Excepción' ? r.excepcion : (r.estado === e && !(e === 'En firma' && r.excepcion)))).length;
    main.innerHTML = cab('Indicadores', 'Resumen de las solicitudes registradas en el piloto.') +
      '<div class="grid g4" style="margin-bottom:14px">' + k('Solicitudes registradas', total, 'Préstamo personal y adelanto') + k('Aprobadas', apr.length, (total ? Math.round(apr.length / total * 100) : 0) + '% del total', 'gn') +
        k('Excepciones', exc, (total ? Math.round(exc / total * 100) : 0) + '% del total · requieren Dirección de área') + k('Rechazadas', rech, 'No cumplen y no aplican excepción', rech ? 'dn' : '') +
        k('Monto aprobado', dinero(montoApr), 'Préstamos y adelantos aprobados') + k('Saldo del fondo de adelantos', dinero(saldo), Math.round(pct * 100) + '% de ' + dinero(fondoIni) + ' disponible', pct < 0.2 ? 'dn' : pct < 0.5 ? '' : 'gn') +
        k('Expediente completo', pctEv + '%', 'Préstamos con evidencia', pctEv < 100 && ppu.length ? 'dn' : 'gn') + k('Topes LFT aplicados', tras, 'Descuento limitado al ' + Math.round((P('tope_descuento_semanal') || 0) * 100) + '%') + '</div>' +
      '<div class="grid g2"><div class="card"><div class="card-t">Tendencia de solicitudes por mes</div>' + F.lineas({ labels: etq, series: [{ nombre: 'Préstamo personal', color: '#0D18A8', datos: serie('PPU') }, { nombre: 'Adelanto de nómina', color: '#227EF6', datos: serie('FAS') }] }) + '</div>' +
      '<div class="card"><div class="card-t">Monto solicitado por motivo</div>' + F.barras({ labels: etq, apilado: true, fmtY: v => '$' + Math.round(v).toLocaleString('es-MX'), series: motivos.map((m, i) => ({ nombre: m, color: COLORES[i % COLORES.length], datos: meses.map(mes => S.filter(r => r.tipo === 'PPU' && r.motivo === m && String(r.fecha).slice(0, 7) === mes).reduce((s, r) => s + Number(r.monto || 0), 0)) })) }) + '</div></div>' +
      '<div class="card"><div class="card-t">Resultado de solicitudes por tipo</div>' + F.barras({ labels: estados, series: [{ nombre: 'Préstamo personal', color: '#0D18A8', datos: estados.map(e => contar('PPU', e)) }, { nombre: 'Adelanto de nómina', color: '#227EF6', datos: estados.map(e => contar('FAS', e)) }] }) + '</div>' +
      '<div class="card"><div class="card-t">Nota metodológica</div><p class="page-sub">Incluye todas las solicitudes registradas en el piloto. El saldo del fondo supone que los adelantos aprobados aún no se han recuperado, porque el sistema todavía no captura cobranza. Los casos con tope LFT son solicitudes donde el descuento semanal se limitó a la fracción permitida del ingreso y el saldo pasó a la siguiente semana o al ahorro de junio y diciembre. La tasa de recuperación requiere datos de cobranza que el piloto no captura.</p><p class="page-sub">Generado el ' + esc(new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })) + '.</p></div>';
  }

  /* ---------- Parámetros ---------- */
  function parametros() {
    const lista = ['motivos', 'motivos_transferencia', 'meses_restringidos', 'ppu_dias_semana', 'fas_dias_semana', 'cuotas_semanales'];
    main.innerHTML = cab('Parámetros de la política', 'Topes, ventanas y listas que usa el motor de reglas. Cada cambio queda en la bitácora.') +
      '<div class="priv">⚠️ <div>Un cambio aplica a las solicitudes que se evalúen <b>desde ese momento</b>; las ya registradas conservan su resultado. Los valores deben ser confirmados por quien dueña la política (y el tope de descuento, por Jurídico).</div></div>' +
      tabla([{ t: 'Parámetro', html: r => '<code>' + esc(r.clave) + '</code><div class="page-sub" style="margin:2px 0 0">' + esc(r.nota || '') + '</div>' }, { t: 'Valor', v: r => Array.isArray(r.valor) ? r.valor.join(', ') : String(r.valor) },
        { t: 'Última actualización', v: r => r.actualizadoPor ? fmtDT(r.actualizado) + ' · ' + r.actualizadoPor : '—' }, { t: '', html: r => '<button class="btn gh sm" data-p="' + esc(r.clave) + '">Editar</button>' }], D.paramsFilas, { vacio: 'Sin parámetros.' });
    $$('[data-p]', main).forEach(b => b.addEventListener('click', () => {
      const r = D.paramsFilas.find(x => x.clave === b.dataset.p), arr = lista.indexOf(r.clave) >= 0;
      modal({ titulo: 'Editar · ' + r.clave, ancho: 'md',
        cuerpo: '<p class="page-sub">' + esc(r.nota || '') + '</p>' + (arr ? '<div class="field"><label for="v_val">Valores separados por coma</label><input id="v_val" value="' + esc((r.valor || []).join(', ')) + '"></div>' : '<div class="field"><label for="v_val">Valor</label><input id="v_val" type="number" step="any" value="' + esc(r.valor) + '"></div>'),
        botones: [{ txt: 'Cancelar', clase: 'gh' }, { txt: 'Guardar', accion: async (m) => {
          const t = val('v_val', m); let v;
          if (arr) { const num = ['meses_restringidos', 'ppu_dias_semana', 'fas_dias_semana', 'cuotas_semanales'].indexOf(r.clave) >= 0; v = t.split(',').map(x => x.trim()).filter(Boolean); if (num) { v = v.map(Number); if (v.some(isNaN)) return toast('Todos los valores deben ser números.', 'wa'); } if (!v.length) return toast('La lista no puede quedar vacía.', 'wa'); }
          else { v = parseFloat(t); if (isNaN(v)) return toast('Escribe un número.', 'wa'); }
          try { await API.prestamos.guardarParametro(r.clave, v); cerrarModal(); toast('Parámetro actualizado.', 'ok'); await refrescar(); } catch (e) { toast(e.message, 'no'); } } }] });
    }));
  }
})();
