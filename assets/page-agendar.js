/* ============================================================
   Portal RRHH — Agendar cita médica (cuenta de Vigilancia)
   Quien tenga el módulo 'agendar_citas' agenda CONSULTAS a nombre de cualquier colaborador activo.
   La cita la crea la base de datos (agendar_cita_vigilancia): esta cuenta no puede leer, cambiar ni
   cancelar citas. Sólo ve qué horarios están ocupados (citas_ocupadas), sin saber de quién son.
   ============================================================ */
(function () {
  'use strict';
  const { esc, $, $$, toast, fmt, fmtLargo, hoyISO, parse, sumaDias, calendario, coincide } = window.ZX;
  const API = window.ZX_API;
  const sesion = ZX.requiereSesion('agendar_citas');
  if (!sesion) return;
  const shell = ZX.montarShell('agendar_citas', 'Agendar cita médica', []);
  if (!shell) return;
  const main = shell.main;

  const SISTEMA = ['9998', '9999'];            // cuentas de servicio (Vigilancia, Doctor): no son pacientes
  const NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MAX_RES = 8;

  let ag = null, emps = [], elegido = null, fecha = null, hora = null, token = 0;
  const hechas = [];                           // sólo en memoria: lo que se agendó en esta sesión (no se lee de la base)

  const ahoraHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const lista = (a) => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : (a[0] || '');
  const habil = (f) => ag.diasHabiles.indexOf(parse(f).getDay()) >= 0 && !(ag.bloqueos || []).some(b => b.fecha === f);
  function proximoHabil(f) {
    let x = f;
    for (let i = 0; i < 45; i++) { if (habil(x)) return x; x = sumaDias(x, 1); }
    return f;
  }

  ZX.arranque(async () => {
    ZX.cargando(main);
    const [agenda, dir] = await Promise.all([API.citas.agenda(), API.empleados.directorio()]);
    ag = agenda;
    emps = dir.filter(e => e.id !== sesion.id && SISTEMA.indexOf(String(e.id)) < 0);
    pinta();
  });

  /* ---------------- Pantalla ---------------- */
  function pinta() {
    const diasTxt = lista(ag.diasHabiles.slice().sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7)).map(d => NOMBRES_DIA[d]));
    main.innerHTML =
      '<div class="page-head"><div><h1 class="page-t">Agendar cita médica</h1>' +
        '<div class="page-sub">Servicio médico de empresa · consultas de ' + esc(ag.duracionMin) + ' min · ' +
        esc(diasTxt) + ', de ' + esc(ag.horarios[0] || '') + ' a ' + esc(ag.finServicio || '') + ' h</div></div></div>' +
      '<div class="dos-cols">' +
        '<div class="card"><div class="card-t"><span><span class="ag-n">1</span>Colaborador</span></div><div id="colab"></div></div>' +
        '<div class="card"><div class="card-t"><span><span class="ag-n">2</span>Día y hora</span></div>' +
          '<div class="ag-dh"><div id="cal"></div><div>' +
            '<div class="fm-nota" id="dia" style="margin-top:0"></div>' +
            '<div class="slots" id="slots"></div>' +
            '<div class="fm-nota" id="libres"></div>' +
            '<div class="field" style="margin-top:14px"><label for="motivo">Motivo <span style="color:var(--tx3);font-weight:400">(opcional)</span></label>' +
              '<input id="motivo" maxlength="150" autocomplete="off" placeholder="Ej. malestar, revisión, seguimiento"></div>' +
            '<div id="resumen" class="ag-resumen"></div>' +
            '<div class="btn-row" style="margin-top:12px"><button class="btn" id="agendar" disabled>Agendar cita</button></div>' +
            '<div id="hecho"></div>' +
          '</div></div>' +
        '</div>' +
      '</div>' +
      '<div id="sesion"></div>';

    pintaColab();
    fecha = proximoHabil(hoyISO());
    calendario($('#cal'), {
      valor: fecha, min: hoyISO(),
      deshabilitado: f => !habil(f),
      onPick: f => { fecha = f; hora = null; pintaHoras(); }
    });
    pintaHoras();
    $('#agendar').addEventListener('click', agendar);
    ZX.pie(main, 'Esta cuenta sólo agenda consultas; no puede ver, cambiar ni cancelar citas. Cada cita queda registrada en la bitácora del portal. ' +
      'Para cambiarla o cancelarla, el colaborador lo hace desde su propio acceso o con el servicio médico.');
  }

  /* ---------------- 1. Colaborador ---------------- */
  function pintaColab() {
    const cont = $('#colab');
    if (elegido) {
      cont.innerHTML =
        '<div class="ag-elegido"><div><b>' + esc(elegido.nombre) + '</b>' +
          '<small>Nº ' + esc(elegido.id) + (elegido.departamento ? ' · ' + esc(elegido.departamento) : '') + (elegido.puesto ? ' · ' + esc(elegido.puesto) : '') + '</small></div>' +
          '<button class="btn gh sm" id="cambiar">Cambiar</button></div>';
      $('#cambiar').addEventListener('click', () => { elegido = null; pintaColab(); actualiza(); $('#buscar').focus(); });
      return;
    }
    cont.innerHTML =
      '<div class="field"><label for="buscar">Número de nómina o nombre</label>' +
        '<input id="buscar" type="search" autocomplete="off" placeholder="Ej. 2859 o García López"></div>' +
      '<div id="res"></div>';
    const inp = $('#buscar'), res = $('#res');
    const busca = () => {
      const q = inp.value.trim();
      if (!q) { res.innerHTML = '<div class="fm-nota">Escribe al menos el número de nómina o parte del nombre.</div>'; return []; }
      let r;
      if (/^\d+$/.test(q)) {
        const exacto = emps.filter(e => String(e.id) === q);
        r = exacto.concat(emps.filter(e => String(e.id) !== q && String(e.id).indexOf(q) === 0));
      } else r = emps.filter(e => coincide(e.nombre, q));
      if (!r.length) { res.innerHTML = '<div class="fm-nota">Nadie coincide con «' + esc(q) + '». Revisa el número de nómina.</div>'; return r; }
      res.innerHTML = r.slice(0, MAX_RES).map((e, i) =>
        '<button type="button" class="ag-op' + (i === 0 ? ' prim' : '') + '" data-id="' + esc(e.id) + '"><b>' + esc(e.nombre) + '</b>' +
        '<small>Nº ' + esc(e.id) + (e.departamento ? ' · ' + esc(e.departamento) : '') + '</small></button>').join('') +
        (r.length > MAX_RES ? '<div class="fm-nota">Hay ' + r.length + ' coincidencias; escribe más para acotar.</div>' : '');
      $$('.ag-op', res).forEach(b => b.addEventListener('click', () => elige(b.dataset.id)));
      return r;
    };
    inp.addEventListener('input', busca);
    inp.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      const r = busca();
      if (r.length) elige(r[0].id);
    });
    busca();
  }
  function elige(id) {
    elegido = emps.find(e => String(e.id) === String(id)) || null;
    $('#hecho').innerHTML = '';
    pintaColab(); actualiza();
  }

  /* ---------------- 2. Día y hora ---------------- */
  async function pintaHoras() {
    const yo = ++token, cont = $('#slots'), nota = $('#libres');
    $('#dia').innerHTML = '<b>' + esc(fmtLargo(fecha)) + '</b>';
    cont.innerHTML = ''; nota.textContent = 'Consultando horarios…'; actualiza();
    let d;
    try { d = await API.citas.disponibilidad(fecha, 'consulta'); }
    catch (e) { if (yo === token) { nota.textContent = ''; toast(e.message, 'no'); } return; }
    if (yo !== token) return;                                          // se eligió otro día mientras tanto
    if (!d.habil) { nota.textContent = 'El servicio médico no atiende ese día.'; return; }
    if (d.bloqueo) { nota.textContent = 'Sin servicio: ' + d.bloqueo; return; }
    const pasada = h => fecha === hoyISO() && h <= ahoraHM();
    cont.innerHTML = d.slots.map(s => {
      const ok = s.libre && !pasada(s.hora);
      return '<button type="button" class="slot' + (s.hora === hora && ok ? ' sel' : '') + '" data-h="' + esc(s.hora) + '"' + (ok ? '' : ' disabled') +
        ' title="' + (ok ? 'Libre' : pasada(s.hora) ? 'Ya pasó' : 'Ocupado') + '">' + esc(s.hora) + '</button>';
    }).join('');
    const libres = d.slots.filter(s => s.libre && !pasada(s.hora)).length;
    if (hora && !d.slots.some(s => s.hora === hora && s.libre && !pasada(s.hora))) hora = null;
    nota.textContent = libres ? libres + ' de ' + d.slots.length + ' horarios libres. Los tachados ya están ocupados.' : 'No quedan horarios libres este día. Elige otro.';
    $$('.slot', cont).forEach(b => b.addEventListener('click', () => {
      hora = b.dataset.h;
      $$('.slot', cont).forEach(x => x.classList.toggle('sel', x === b));
      actualiza();
    }));
    actualiza();
  }

  function actualiza() {
    const listo = !!(elegido && fecha && hora);
    const btn = $('#agendar'), r = $('#resumen');
    if (!btn) return;
    btn.disabled = !listo;
    r.innerHTML = listo
      ? '📅 <b>' + esc(elegido.nombre) + '</b> · ' + esc(fmtLargo(fecha)) + ' · <b>' + esc(hora) + ' h</b>'
      : '<span style="color:var(--tx3)">' + esc(!elegido ? 'Elige al colaborador.' : !hora ? 'Elige un horario libre.' : '') + '</span>';
  }

  async function agendar() {
    if (!(elegido && fecha && hora)) return;
    const btn = $('#agendar');
    btn.disabled = true; btn.textContent = 'Agendando…';
    const datos = { empleado: elegido.id, fecha, hora, motivo: $('#motivo').value.trim() };
    try {
      const folio = await API.citas.agendarVigilancia(datos);
      hechas.unshift({ folio, id: elegido.id, nombre: elegido.nombre, fecha, hora });
      $('#hecho').innerHTML =
        '<div class="res-box ok" role="status">✓ <b>Cita agendada.</b> ' + esc(elegido.nombre) + ' · ' + esc(fmtLargo(fecha)) + ' · ' +
        '<b>' + esc(hora) + ' h</b> · Folio ' + esc(folio) + '.<br>Avísale que se presente a tiempo en el servicio médico.</div>';
      toast('Cita agendada para ' + elegido.nombre + ' el ' + fmt(fecha) + ' a las ' + hora + '.', 'ok');
      elegido = null; hora = null;
      $('#motivo').value = '';
      pintaColab();
      pintaSesion();
      await pintaHoras();
      const b = $('#buscar'); if (b) b.focus();
    } catch (e) {
      toast(e.message, 'no');
      await pintaHoras();                                             // el horario pudo ocuparse mientras tanto
    } finally {
      btn.textContent = 'Agendar cita';
      actualiza();
    }
  }

  /* Lo agendado desde esta pantalla en esta sesión (se borra al salir). */
  function pintaSesion() {
    const cont = $('#sesion');
    if (!hechas.length) { cont.innerHTML = ''; return; }
    cont.innerHTML = '<h2 class="sec-t">Agendadas en esta sesión</h2>' + ZX.tabla([
      { t: 'Fecha', v: f => fmt(f.fecha) }, { t: 'Hora', v: f => f.hora + ' h' },
      { t: 'Nº', k: 'id' }, { t: 'Colaborador', k: 'nombre' }, { t: 'Folio', k: 'folio' }
    ], hechas);
  }
})();
