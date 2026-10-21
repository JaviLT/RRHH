/* ============================================================
   Portal RRHH — Expediente, Perfil del Colaborador y Organigrama
   ------------------------------------------------------------
   Etapa 1: lista de colaboradores, perfil (datos personales y laborales),
   documentos de contratación y lista de documentos requeridos.
   · Recursos Humanos ve y edita todo.
   · Administración ve sólo los datos laborales (nada de datos personales ni documentos).
   Las reglas viven en la base de datos; esta pantalla sólo las refleja.
   ============================================================ */
(function () {
  'use strict';
  const { esc, $, $$, toast, fmt, fmtDT, hoyISO, parse, tabla, modal, cerrarModal, confirmar } = window.ZX;
  const API = window.ZX_API;
  const C = API.colab;

  const sesion = ZX.requiereSesion('expediente');
  if (!sesion) return;
  const esRRHH = sesion.perfil === 'rrhh';

  const vistas = esRRHH
    ? [{ id: 'colaboradores', nombre: 'Colaboradores',         ico: '👥' },
       { id: 'catalogo',      nombre: 'Documentos requeridos', ico: '📋' }]
    : [{ id: 'colaboradores', nombre: 'Colaboradores',         ico: '👥' }];
  const shell = ZX.montarShell('expediente', 'Expediente, perfil y documentos', vistas);
  if (!shell) return;
  const main = shell.main;

  let D = { emps: [], resumen: {}, catalogo: [], turnos: [], departamentos: [], direcciones: [] };
  let P = { datos: null, docs: [], na: [], hist: null };
  let vista = 'colaboradores', perfilSel = null, tabP = 'datos';
  let busca = '', fDepto = '', fDocs = '', fRev = '', verBaja = false;
  const empDe = id => D.emps.find(e => e.id === id) || {};
  const nombreDe = id => (id ? (empDe(id).nombre || id) : '—');

  async function recargar() {
    const [emps, turnos, departamentos, direcciones] = await Promise.all([API.empleados.lista(), C.turnos(), C.departamentos(), C.direcciones()]);
    D.emps = emps.filter(e => e.id !== '9999');
    D.turnos = turnos; D.departamentos = departamentos; D.direcciones = direcciones;
    if (esRRHH) await recargarDocs();
  }
  async function recargarDocs() {
    const [cat, res] = await Promise.all([C.catalogo(), C.resumen()]);
    D.catalogo = cat; D.resumen = {};
    (res || []).forEach(r => { D.resumen[r.empleado] = r; });
  }

  const nav = ZX.bindVistas(v => { vista = v; perfilSel = null; render(); });
  ZX.arranque(async function () { ZX.cargando(main); await recargar(); render(); });
  async function refrescar() { await recargar(); render(); }
  function render() {
    if (perfilSel) return perfil();
    ({ colaboradores, catalogo: catalogoVista }[vista] || colaboradores)();
  }

  const antigTxt = (ing) => {
    const d = ing ? parse(ing) : null; if (!d) return '—';
    const h = new Date(); let m = (h.getFullYear() - d.getFullYear()) * 12 + h.getMonth() - d.getMonth();
    if (h.getDate() < d.getDate()) m--; m = Math.max(0, m);
    const a = Math.floor(m / 12), r = m % 12;
    return (a ? a + (a === 1 ? ' año' : ' años') : '') + (a && r ? ' y ' : '') + ((r || !a) ? r + (r === 1 ? ' mes' : ' meses') : '');
  };

  /* ---------- Colaboradores ---------- */
  function colaboradores() {
    const res = e => D.resumen[e.id] || { entregados: 0, requeridos: 0 };
    const completo = e => res(e).requeridos > 0 && res(e).entregados >= res(e).requeridos;
    const activos = D.emps.filter(e => e.estatus !== 'baja');
    const deptos = Array.from(new Set(D.emps.map(e => e.departamento).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es'));
    const lista = D.emps.filter(e =>
      (!busca || ZX.coincide([e.nombre, e.id, e.departamento, e.puesto, nombreDe(e.jefe)].join(' '), busca)) &&
      (!fDepto || e.departamento === fDepto) &&
      (!fDocs || (fDocs === 'completos' ? completo(e) : !completo(e))) &&
      (!fRev || (fRev === 'sin_jefe' ? !e.jefe : !e.turno)));
    const cols = [
      { t: 'Nº', k: 'id' }, { t: 'Nombre', k: 'nombre' }, { t: 'Departamento', v: e => e.departamento || '—' }, { t: 'Puesto', v: e => e.puesto || '—' },
      { t: 'Jefe', v: e => e.jefe ? nombreDe(e.jefe) : 'Sin jefe' }, { t: 'Ingreso', v: e => e.ingreso ? fmt(e.ingreso) : '—' }
    ];
    if (esRRHH) cols.push({ t: 'Documentos', html: e => {
      const r = res(e); if (!r.requeridos) return '<span class="chip nt">—</span>';
      return '<span class="chip ' + (completo(e) ? 'ok' : r.entregados / r.requeridos < 0.5 ? 'no' : 'wa') + '">' + r.entregados + ' de ' + r.requeridos + '</span>'; } });
    cols.push({ t: '', html: e => '<button class="btn sm" data-perfil="' + esc(e.id) + '">Perfil</button>' });

    main.innerHTML =
      cab('Colaboradores', lista.length + (lista.length === D.emps.length ? '' : ' de ' + D.emps.length) + ' personas') +
      '<div class="grid g4" style="margin-bottom:14px">' +
        k('Colaboradores activos', activos.length, 'En la plantilla') +
        (esRRHH ? k('Documentos completos', activos.filter(completo).length, 'De ' + activos.length + ' activos', 'gn') : '') +
        k('Sin jefe asignado', D.emps.filter(e => !e.jefe).length, 'Falta asignarlo', D.emps.some(e => !e.jefe) ? 'dn' : 'gn') +
        k('Sin turno', D.emps.filter(e => !e.turno).length, 'Falta capturarlo') +
      '</div>' +
      '<div class="filters"><div class="field" style="min-width:290px"><label>Buscar por nombre, número, departamento, puesto o jefe</label>' +
        '<input id="q" value="' + esc(busca) + '" placeholder="Ej. nombre, nómina o puesto"></div>' +
        '<div class="field"><label>Departamento</label><select id="fd">' + opts([['', 'Todos']].concat(deptos.map(d => [d, d])), fDepto) + '</select></div>' +
        (esRRHH ? '<div class="field"><label>Documentos</label><select id="fdoc">' + opts([['', 'Todos'], ['completos', 'Completos'], ['pendientes', 'Con pendientes']], fDocs) + '</select></div>' : '') +
        '<div class="field"><label>Revisar</label><select id="frev">' + opts([['', 'Todos'], ['sin_jefe', 'Sin jefe'], ['sin_turno', 'Sin turno']], fRev) + '</select></div></div>' +
      tabla(cols, lista, { vacio: 'Sin coincidencias.' });
    ZX.pie(main, esRRHH
      ? 'Los datos personales y los documentos son visibles sólo para Recursos Humanos; cada apertura de perfil y de documento queda registrada en la bitácora del servidor. «Documentos» cuenta los requeridos entregados y vigentes.'
      : 'Administración ve sólo los datos laborales. Los datos personales y los documentos de contratación son exclusivos de Recursos Humanos.');
    const q = $('#q');
    q.addEventListener('input', () => { busca = q.value; const p = q.selectionStart; colaboradores(); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); });
    $('#fd').addEventListener('change', e => { fDepto = e.target.value; colaboradores(); });
    $('#frev').addEventListener('change', e => { fRev = e.target.value; colaboradores(); });
    if (esRRHH) $('#fdoc').addEventListener('change', e => { fDocs = e.target.value; colaboradores(); });
    $$('[data-perfil]').forEach(b => b.addEventListener('click', () => abrirPerfil(b.dataset.perfil)));
  }

  /* ---------- Perfil ---------- */
  async function abrirPerfil(id) {
    perfilSel = id; tabP = 'datos'; verBaja = false;
    P = { datos: null, docs: [], na: [], hist: null };
    ZX.cargando(main);
    try {
      if (esRRHH) {
        const [datos, docs, na] = await Promise.all([C.datos(id), C.documentos(id), C.noAplica(id)]);
        P.datos = datos; P.docs = docs; P.na = na;
        C.registrarAcceso('expediente_laboral.consultar', id, 'Perfil del colaborador');
      }
    } catch (e) { toast(e.message, 'no'); perfilSel = null; render(); return; }
    render();
  }

  function perfil() {
    const e = empDe(perfilSel);
    const tabs = [['datos', 'Datos personales y laborales']].concat(esRRHH ? [['docs', 'Documentos'], ['hist', 'Historial de cambios']] : []);
    main.innerHTML =
      cab(e.nombre || perfilSel, [perfilSel, e.puesto, e.departamento].filter(Boolean).join(' · '), '<button class="btn gh" id="volver">← Colaboradores</button>') +
      '<div class="tabs">' + tabs.map(t => '<button class="tab' + (t[0] === tabP ? ' on' : '') + '" data-tabp="' + t[0] + '">' + esc(t[1]) + '</button>').join('') + '</div>' +
      '<div id="tabp"></div>';
    $('#volver').addEventListener('click', () => { perfilSel = null; render(); });
    $$('[data-tabp]').forEach(b => b.addEventListener('click', async () => { tabP = b.dataset.tabp; await pintaTab(); $$('[data-tabp]').forEach(x => x.classList.toggle('on', x.dataset.tabp === tabP)); }));
    pintaTab();
  }
  async function pintaTab() {
    const c = $('#tabp');
    if (tabP === 'hist' && P.hist === null) {
      c.innerHTML = '<div class="empty">Cargando…</div>';
      try { P.hist = await API.auditoria.lista({ afectado: perfilSel }); } catch (e) { P.hist = []; toast(e.message, 'no'); }
    }
    c.innerHTML = ({ datos: tabDatos, docs: tabDocs, hist: tabHist }[tabP] || tabDatos)();
    if (tabP === 'datos') bindDatos(); else if (tabP === 'docs') bindDocs();
  }

  /* Pestaña: datos personales y laborales */
  function tabDatos() {
    const e = empDe(perfilSel), d = P.datos || {};
    const dom = [d.domCalle, d.domColonia, d.domCp, d.domMunicipio, d.domEstado].filter(Boolean).join(', ');
    const laborales =
      '<div class="card"><div class="card-t">Datos laborales</div><div class="frow">' +
        ro('Nómina', e.id) + ro('Nombre', e.nombre) + ro('Dirección', e.direccion) + ro('Departamento', e.departamento) + ro('Puesto', e.puesto) + ro('Turno', e.turno) +
        ro('Jefe', e.jefe ? e.jefe + ' · ' + nombreDe(e.jefe) : 'Sin jefe asignado') + ro('Fecha de ingreso', e.ingreso ? fmt(e.ingreso) : '') + ro('Antigüedad', antigTxt(e.ingreso)) +
        ro('Estatus', e.estatus) + ro('Nivel', e.nivel === 'jefe' ? 'Jefe' : 'Empleado') + ro('Correo institucional', e.correo) +
      '</div>' + (esRRHH ? '<div class="btn-row"><button class="btn ac sm" data-act="editLab">✏️ Editar datos laborales</button></div>'
                         : '<p class="page-sub" style="margin:6px 0 0">Administración consulta estos datos; Recursos Humanos los modifica.</p>') + '</div>';
    if (!esRRHH) return laborales + '<div class="priv">🔒 <div>Los <b>datos personales</b> y los <b>documentos de contratación</b> son exclusivos de Recursos Humanos.</div></div>';
    const personales =
      '<div class="card"><div class="card-t">Datos personales</div>' +
        (P.datos ? '' : '<p class="page-sub" style="margin:0 0 10px">Aún no hay datos personales capturados.</p>') + '<div class="frow">' +
        ro('Fecha de nacimiento', e.nacimiento ? fmt(e.nacimiento) + ' · ' + ZX.edad(e.nacimiento) + ' años' : '') + ro('Género', e.genero === 'F' ? 'Femenino' : e.genero === 'M' ? 'Masculino' : '') +
        ro('CURP', d.curp) + ro('RFC', d.rfc) + ro('NSS (seguridad social)', d.nss) + ro('Estado civil', d.estadoCivil) + ro('Nacionalidad', d.nacionalidad) +
        ro('Teléfono', d.telefono) + ro('Correo personal', d.correoPersonal) + ro('Domicilio', dom) +
        ro('Contacto de emergencia', [d.emergenciaNombre, d.emergenciaParentesco && '(' + d.emergenciaParentesco + ')', d.emergenciaTelefono].filter(Boolean).join(' ')) +
      '</div><div class="btn-row"><button class="btn ac sm" data-act="editPers">✏️ ' + (P.datos ? 'Editar' : 'Capturar') + ' datos personales</button></div>' +
      (d.actualizado ? '<p class="page-sub" style="margin:8px 0 0">Última actualización: ' + esc(fmtDT(d.actualizado)) + ' · ' + esc(nombreDe(d.actualizadoPor)) + '</p>' : '') + '</div>';
    return laborales + personales;
  }
  function bindDatos() {
    const a = $('[data-act="editLab"]'), b = $('[data-act="editPers"]');
    if (a) a.addEventListener('click', popupLaborales);
    if (b) b.addEventListener('click', popupPersonales);
  }

  function popupLaborales() {
    const e = empDe(perfilSel);
    const jefes = D.emps.filter(x => x.id !== e.id).sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')).map(x => [x.id, x.id + ' · ' + x.nombre]);
    modal({
      titulo: 'Editar datos laborales · ' + e.nombre, ancho: 'lg',
      cuerpo:
        '<div class="priv">ℹ️ <div>Nómina, nivel, perfil y estatus no se cambian aquí: la nómina es la llave de la persona y el nivel y el perfil los asigna Administración.</div></div>' +
        '<div class="frow">' + txt('l_nombre', 'Nombre completo', e.nombre) + txt('l_correo', 'Correo institucional', e.correo, 'email') + '</div>' +
        '<div class="frow">' + selc('l_dir', 'Dirección', D.direcciones.map(x => [x, x]), e.direccion || '') + selc('l_dep', 'Departamento', D.departamentos.map(x => [x, x]), e.departamento || '') + '</div>' +
        '<div class="frow">' + txt('l_puesto', 'Puesto', e.puesto) + selc('l_turno', 'Turno', [['', '— Sin turno —']].concat(D.turnos.map(t => [t, t])), e.turno || '') + '</div>' +
        '<div class="frow">' + selc('l_jefe', 'Jefe', [['', '— Sin jefe —']].concat(jefes), e.jefe || '') + txt('l_ingreso', 'Fecha de ingreso', e.ingreso || '', 'date') + '</div>',
      botones: [{ txt: 'Cancelar', clase: 'gh' }, { txt: 'Guardar cambios', accion: async (b) => {
        const nuevo = { nombre: val('l_nombre', b), correo: val('l_correo', b), direccion: val('l_dir', b), departamento: val('l_dep', b), puesto: val('l_puesto', b), turno: val('l_turno', b), jefe: val('l_jefe', b), ingreso: val('l_ingreso', b) };
        if (!nuevo.nombre) return toast('El nombre no puede quedar vacío.', 'wa');
        const cambios = {}; Object.keys(nuevo).forEach(c => { if ((nuevo[c] || '') !== (e[c] || '')) cambios[c] = nuevo[c]; });
        if (!Object.keys(cambios).length) { cerrarModal(); return toast('No hay cambios que guardar.', 'wa'); }
        try { await C.actualizarLaborales(e.id, cambios); cerrarModal(); toast('Datos laborales actualizados.', 'ok'); await recargar(); P.hist = null; render(); }
        catch (ex) { toast(ex.message, 'no'); }
      } }]
    });
  }

  function popupPersonales() {
    const e = empDe(perfilSel), d = P.datos || {};
    modal({
      titulo: 'Datos personales · ' + e.nombre, ancho: 'lg',
      cuerpo:
        '<div class="priv">🔒 <div>Datos exclusivos de Recursos Humanos. No se capturan sueldo ni datos bancarios: eso corresponde al módulo de Nómina.</div></div>' +
        '<div class="frow">' + txt('p_nac', 'Fecha de nacimiento', e.nacimiento || '', 'date') + selc('p_gen', 'Género', [['', '—'], ['M', 'Masculino'], ['F', 'Femenino']], e.genero || '') +
          selc('p_civil', 'Estado civil', [['', '—'], ['Soltero(a)', 'Soltero(a)'], ['Casado(a)', 'Casado(a)'], ['Unión libre', 'Unión libre'], ['Divorciado(a)', 'Divorciado(a)'], ['Viudo(a)', 'Viudo(a)']], d.estadoCivil || '') + '</div>' +
        '<div class="frow">' + txt('p_curp', 'CURP (18 caracteres)', d.curp, 'text', 18) + txt('p_rfc', 'RFC (12 o 13 caracteres)', d.rfc, 'text', 13) + txt('p_nss', 'NSS (11 dígitos)', d.nss, 'text', 11) + '</div>' +
        '<div class="frow">' + txt('p_nacion', 'Nacionalidad', d.nacionalidad) + txt('p_tel', 'Teléfono', d.telefono, 'tel', 20) + txt('p_correo', 'Correo personal', d.correoPersonal, 'email') + '</div>' +
        '<div class="frow">' + txt('p_calle', 'Calle y número', d.domCalle) + txt('p_col', 'Colonia', d.domColonia) + txt('p_cp', 'Código postal', d.domCp, 'text', 5) + '</div>' +
        '<div class="frow">' + txt('p_mun', 'Municipio', d.domMunicipio) + txt('p_edo', 'Estado', d.domEstado) + '</div>' +
        '<div class="frow">' + txt('p_en', 'Contacto de emergencia · nombre', d.emergenciaNombre) + txt('p_ep', 'Parentesco', d.emergenciaParentesco) + txt('p_et', 'Teléfono', d.emergenciaTelefono, 'tel', 20) + '</div>',
      botones: [{ txt: 'Cancelar', clase: 'gh' }, { txt: 'Guardar', accion: async (b) => {
        const n = id => val(id, b) || null;
        const datos = { curp: (n('p_curp') || '').toUpperCase() || null, rfc: (n('p_rfc') || '').toUpperCase() || null, nss: (n('p_nss') || '').replace(/\s+/g, '') || null,
          estadoCivil: n('p_civil'), nacionalidad: n('p_nacion'), telefono: n('p_tel'), correoPersonal: n('p_correo'),
          domCalle: n('p_calle'), domColonia: n('p_col'), domCp: n('p_cp'), domMunicipio: n('p_mun'), domEstado: n('p_edo'),
          emergenciaNombre: n('p_en'), emergenciaParentesco: n('p_ep'), emergenciaTelefono: n('p_et') };
        if (datos.curp && !/^[A-Z0-9]{18}$/.test(datos.curp)) return toast('La CURP debe tener 18 caracteres (letras y números).', 'wa');
        if (datos.rfc && !/^[A-Z&Ñ0-9]{12,13}$/.test(datos.rfc)) return toast('El RFC debe tener 12 o 13 caracteres.', 'wa');
        if (datos.nss && !/^[0-9]{11}$/.test(datos.nss)) return toast('El NSS debe tener 11 dígitos.', 'wa');
        if (datos.domCp && !/^[0-9]{5}$/.test(datos.domCp)) return toast('El código postal debe tener 5 dígitos.', 'wa');
        if (datos.correoPersonal && !/^\S+@\S+\.\S+$/.test(datos.correoPersonal)) return toast('El correo personal no es válido.', 'wa');
        const nac = val('p_nac', b), gen = val('p_gen', b), cambiosLab = {};
        if (nac !== (e.nacimiento || '')) cambiosLab.nacimiento = nac;
        if (gen !== (e.genero || '')) cambiosLab.genero = gen;
        try {
          if (Object.keys(cambiosLab).length) await C.actualizarLaborales(e.id, cambiosLab);
          P.datos = await C.guardarDatos(e.id, datos);
          cerrarModal(); toast('Datos personales guardados.', 'ok'); await recargar(); P.hist = null; render();
        } catch (ex) { toast(ex.message, 'no'); }
      } }]
    });
  }

  /* Pestaña: documentos de contratación */
  function estadoDe(c) {
    const hoy = hoyISO();
    const doc = P.docs.filter(d => d.tipoId === c.id && d.estado === 'vigente').sort((a, b) => String(b.subidoEn || '').localeCompare(String(a.subidoEn || '')))[0];
    const na = P.na.find(n => n.tipoId === c.id);
    if (doc) return { doc, est: doc.vigencia && doc.vigencia < hoy ? 'vencido' : 'entregado' };
    if (na) return { na, est: 'no_aplica' };
    return { est: 'pendiente' };
  }
  function tabDocs() {
    const activos = D.catalogo.filter(c => c.activo);
    const filas = activos.map(c => Object.assign({ c }, estadoDe(c)));
    const req = filas.filter(f => f.c.obligatorio && f.est !== 'no_aplica'), ok = req.filter(f => f.est === 'entregado');
    const pct = req.length ? Math.round(ok.length / req.length * 100) : 0;
    const chipE = f => f.est === 'entregado' ? '<span class="chip ok">Entregado</span>' : f.est === 'vencido' ? '<span class="chip no">Vencido</span>' :
      f.est === 'no_aplica' ? '<span class="chip nt" title="' + esc(f.na.motivo || '') + '">No aplica</span>' : '<span class="chip wa">Pendiente</span>';
    const acciones = f => {
      const b = [];
      if (f.doc) { b.push('<button class="btn sm" data-ver="' + esc(f.doc.ruta) + '" data-nom="' + esc(f.doc.nombre) + '">Ver</button>', '<button class="btn gh sm" data-bajar="' + esc(f.doc.ruta) + '" data-nom="' + esc(f.doc.nombre) + '">Descargar</button>',
        '<button class="btn gh sm" data-repl="' + esc(f.doc.id) + '">Reemplazar</button>', '<button class="btn gh sm" data-elim="' + esc(f.doc.id) + '">Eliminar</button>'); }
      else if (f.est === 'no_aplica') b.push('<button class="btn gh sm" data-quitna="' + esc(f.c.id) + '">Quitar «no aplica»</button>');
      else { b.push('<button class="btn sm" data-subir="' + esc(f.c.id) + '">Subir</button>'); if (!f.c.obligatorio || true) b.push('<button class="btn gh sm" data-na="' + esc(f.c.id) + '">No aplica</button>'); }
      return '<div class="btn-row">' + b.join('') + '</div>';
    };
    const otros = P.docs.filter(d => !d.tipoId && d.estado === 'vigente');
    const baja = P.docs.filter(d => d.estado !== 'vigente');
    const nomTipo = id => (D.catalogo.find(c => c.id === id) || {}).nombre || 'Otro documento';
    return '<div class="card"><div class="card-t">Documentos de contratación</div>' +
        '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px"><b>' + ok.length + ' de ' + req.length + ' requeridos entregados</b>' +
        '<div class="prog" style="flex:1;min-width:160px"><div style="width:' + pct + '%"></div></div><span class="page-sub">' + pct + '%</span></div>' +
        tabla([
          { t: 'Documento', html: f => esc(f.c.nombre) + (f.c.obligatorio ? '' : ' <span class="chip nt">Opcional</span>') }, { t: 'Estado', html: chipE },
          { t: 'Entregado', v: f => f.doc && f.doc.fechaEntrega ? fmt(f.doc.fechaEntrega) : '—' }, { t: 'Vigencia', v: f => f.doc && f.doc.vigencia ? fmt(f.doc.vigencia) : (f.c.conVigencia ? 'Requerida' : '—') },
          { t: '', html: acciones }
        ], filas, { vacio: 'La lista de documentos requeridos está vacía. Agrégalos en «Documentos requeridos».' }) + '</div>' +
      '<div class="card"><div class="card-t">Otros documentos</div><div class="btn-row" style="margin-bottom:10px"><button class="btn sm" data-subir="">⬆ Subir otro documento</button></div>' +
        tabla([{ t: 'Documento', k: 'nombre' }, { t: 'Entregado', v: d => d.fechaEntrega ? fmt(d.fechaEntrega) : '—' }, { t: 'Tamaño', k: 'tam' }, { t: 'Notas', v: d => d.notas || '—' },
          { t: '', html: d => '<div class="btn-row"><button class="btn sm" data-ver="' + esc(d.ruta) + '" data-nom="' + esc(d.nombre) + '">Ver</button><button class="btn gh sm" data-bajar="' + esc(d.ruta) + '" data-nom="' + esc(d.nombre) + '">Descargar</button><button class="btn gh sm" data-elim="' + esc(d.id) + '">Eliminar</button></div>' }],
          otros, { vacio: 'Sin otros documentos.' }) + '</div>' +
      (baja.length ? '<label class="chk chk-linea"><input type="checkbox" id="verBaja"' + (verBaja ? ' checked' : '') + '><span>Mostrar archivos reemplazados y eliminados (' + baja.length + ')</span></label>' : '') +
      (verBaja && baja.length ? '<div class="card"><div class="card-t">Archivos reemplazados o eliminados</div>' + tabla([
          { t: 'Documento', html: d => esc(nomTipo(d.tipoId)) + ' · ' + esc(d.nombre) }, { t: 'Estado', html: d => d.estado === 'eliminado' ? '<span class="chip no">Eliminado</span>' : '<span class="chip nt">Reemplazado</span>' },
          { t: 'Motivo', v: d => d.motivoBaja || '—' }, { t: '', html: d => '<div class="btn-row"><button class="btn gh sm" data-ver="' + esc(d.ruta) + '" data-nom="' + esc(d.nombre) + '">Ver</button></div>' }], baja) + '</div>' : '');
  }
  function bindDocs() {
    const c = $('#tabp');
    const rp = async () => { P.docs = await C.documentos(perfilSel); P.na = await C.noAplica(perfilSel); P.hist = null; await recargarDocs(); await pintaTab(); };
    const vb = $('#verBaja', c); if (vb) vb.addEventListener('change', () => { verBaja = vb.checked; pintaTab(); });
    $$('[data-subir]', c).forEach(b => b.addEventListener('click', () => popupSubir(b.dataset.subir ? D.catalogo.find(x => x.id === b.dataset.subir) : null, null, rp)));
    $$('[data-repl]', c).forEach(b => b.addEventListener('click', () => { const d = P.docs.find(x => x.id === b.dataset.repl); popupSubir(D.catalogo.find(x => x.id === d.tipoId) || null, d, rp); }));
    $$('[data-elim]', c).forEach(b => b.addEventListener('click', () => popupEliminar(P.docs.find(x => x.id === b.dataset.elim), rp)));
    $$('[data-na]', c).forEach(b => b.addEventListener('click', () => popupNoAplica(D.catalogo.find(x => x.id === b.dataset.na), rp)));
    $$('[data-quitna]', c).forEach(b => b.addEventListener('click', () => confirmar('Quitar «no aplica»', 'El documento volverá a contarse como pendiente. ¿Continuar?', async () => {
      try { await C.quitarNoAplica(perfilSel, b.dataset.quitna); toast('Listo.', 'ok'); await rp(); } catch (e) { toast(e.message, 'no'); } })));
    /* «Ver» abre el archivo en otra pestaña y «Descargar» lo baja. El enlace es temporal (10 min). La pestaña se abre ANTES de pedir el enlace para que el navegador no la bloquee. */
    $$('[data-ver],[data-bajar]', c).forEach(b => b.addEventListener('click', async () => {
      const bajar = b.dataset.bajar !== undefined, w = bajar ? null : window.open('', '_blank');
      try {
        C.registrarAcceso('documento_laboral.consultar', perfilSel, (b.dataset.nom || '').slice(0, 120));
        const url = await C.urlDocumento(bajar ? b.dataset.bajar : b.dataset.ver, bajar ? ((b.dataset.nom || 'documento').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'documento') + '.pdf' : undefined);
        if (bajar) { const a = document.createElement('a'); a.href = url; a.download = ''; document.body.appendChild(a); a.click(); a.remove(); }
        else if (w) w.location.href = url; else window.location.href = url;
      } catch (e) { if (w) w.close(); toast(e.message, 'no'); }
    }));
  }

  /* Subir (o reemplazar) un documento: PDF, JPG o PNG de hasta 20 MB. Se valida el contenido real del archivo. */
  function popupSubir(tipo, reemplaza, alTerminar) {
    let archivo = null;
    const conVig = tipo ? tipo.conVigencia : false;
    const m = modal({
      titulo: (reemplaza ? 'Reemplazar · ' : 'Subir · ') + (tipo ? tipo.nombre : 'otro documento'), ancho: 'lg',
      cuerpo:
        (reemplaza ? '<div class="priv">♻️ <div>Se reemplazará <b>' + esc(reemplaza.nombre) + '</b>. El archivo anterior se conserva marcado como «reemplazado».</div></div>' : '') +
        '<div class="drop" id="dz"><b>Arrastra el archivo aquí o haz clic para elegirlo</b><span class="page-sub">PDF, JPG o PNG · máximo 20 MB</span></div>' +
        '<input id="docFile" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" hidden><div id="docSel" class="page-sub" style="margin:-4px 0 12px"></div>' +
        '<div class="frow">' + txt('d_nom', 'Nombre que se mostrará', reemplaza ? reemplaza.nombre : (tipo ? tipo.nombre : '')) + txt('d_fecha', 'Fecha de entrega', hoyISO(), 'date') +
          (conVig || !tipo ? txt('d_vig', conVig ? 'Vigencia (obligatoria)' : 'Vigencia (opcional)', '', 'date') : '') + '</div>' +
        '<div class="field"><label for="d_notas">Notas</label><input id="d_notas" maxlength="200"></div>',
      botones: [{ txt: 'Cancelar', clase: 'gh' }, { txt: reemplaza ? 'Reemplazar' : 'Subir', accion: async (b) => {
        if (!archivo) return toast('Elige un archivo.', 'wa');
        const nombre = val('d_nom', b); if (!nombre) return toast('Escribe el nombre del documento.', 'wa');
        const vig = $('#d_vig', b) ? val('d_vig', b) : '';
        if (conVig && !vig) return toast('Este documento requiere fecha de vigencia.', 'wa');
        const meta = { tipoId: tipo ? tipo.id : null, nombre, fechaEntrega: val('d_fecha', b), vigencia: vig, notas: val('d_notas', b) };
        const btn = b.closest('.modal').querySelector('.mo-foot .btn:last-child'); if (btn) { btn.disabled = true; btn.textContent = 'Subiendo…'; }
        try {
          if (reemplaza) await C.reemplazarDocumento(reemplaza, archivo, meta); else await C.subirDocumento(perfilSel, archivo, meta);
          cerrarModal(); toast(reemplaza ? 'Documento reemplazado.' : 'Documento subido.', 'ok'); await alTerminar();
        } catch (ex) { toast(ex.message, 'no'); if (btn) { btn.disabled = false; btn.textContent = reemplaza ? 'Reemplazar' : 'Subir'; } }
      } }]
    });
    const dz = $('#dz', m), inp = $('#docFile', m);
    const elegir = f => { archivo = f; $('#docSel', m).textContent = f ? f.name + ' · ' + Math.max(1, Math.round(f.size / 1024)) + ' KB' : ''; };
    dz.addEventListener('click', () => inp.click());
    inp.addEventListener('change', () => elegir(inp.files[0] || null));
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('on'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('on'); }));
    dz.addEventListener('drop', e => { if (e.dataTransfer.files[0]) elegir(e.dataTransfer.files[0]); });
  }
  function popupEliminar(doc, alTerminar) {
    if (!doc) return;
    modal({ titulo: 'Eliminar documento',
      cuerpo: '<div class="priv">🗑️ <div>Vas a eliminar <b>' + esc(doc.nombre) + '</b>. El archivo se conserva como evidencia y la baja queda en la bitácora.</div></div>' +
        '<div class="field"><label for="d_mot">Motivo (obligatorio)</label><input id="d_mot" maxlength="160" placeholder="Ej. Documento cargado en el expediente equivocado"></div>',
      botones: [{ txt: 'Cancelar', clase: 'gh' }, { txt: 'Eliminar', accion: async (b) => {
        const mot = val('d_mot', b); if (mot.length < 5) return toast('Escribe el motivo.', 'wa');
        try { await C.eliminarDocumento(doc.id, mot); cerrarModal(); toast('Documento eliminado.', 'ok'); await alTerminar(); } catch (ex) { toast(ex.message, 'no'); } } }] });
  }
  function popupNoAplica(tipo, alTerminar) {
    if (!tipo) return;
    modal({ titulo: 'Marcar «no aplica» · ' + tipo.nombre,
      cuerpo: '<div class="field"><label for="d_na">Motivo (obligatorio)</label><input id="d_na" maxlength="160" placeholder="Ej. Persona extranjera: no aplica CURP"></div>',
      botones: [{ txt: 'Cancelar', clase: 'gh' }, { txt: 'Guardar', accion: async (b) => {
        const mot = val('d_na', b); if (mot.length < 5) return toast('Escribe el motivo.', 'wa');
        try { await C.marcarNoAplica(perfilSel, tipo.id, mot); cerrarModal(); toast('Marcado como «no aplica».', 'ok'); await alTerminar(); } catch (ex) { toast(ex.message, 'no'); } } }] });
  }

  /* Pestaña: historial de cambios (bitácora del módulo) */
  function tabHist() {
    return '<div class="priv">🧾 <div>Bitácora escrita por el servidor: <b>quién</b> hizo <b>qué</b> y <b>cuándo</b> sobre los datos y documentos de esta persona, incluidas las aperturas de su perfil y de sus documentos. Sólo se guardan los <b>nombres de los campos</b> tocados, no su contenido.</div></div>' +
      tabla([{ t: 'Fecha y hora', v: l => fmtDT(l.fecha) }, { t: 'Usuario', v: l => nombreDe(l.usuario) }, { t: 'Acción', v: l => ZX.etiquetaAccion(l.accion) }, { t: 'Detalle', v: l => l.detalle || '' }],
        P.hist || [], { vacio: 'Sin movimientos registrados.' });
  }

  /* ---------- Lista de documentos requeridos (Recursos Humanos) ---------- */
  function catalogoVista() {
    main.innerHTML =
      cab('Documentos requeridos', 'La lista que se pide al contratar', '<button class="btn" id="nuevo">＋ Agregar documento requerido</button>') +
      '<div class="priv">ℹ️ <div>Los cambios a esta lista afectan el avance de documentos de <b>todos</b> los colaboradores. Un documento desactivado deja de pedirse, pero los archivos ya subidos se conservan.</div></div>' +
      tabla([{ t: 'Orden', k: 'orden' }, { t: 'Documento', k: 'nombre' }, { t: 'Obligatorio', html: c => c.obligatorio ? '<span class="chip ok">Sí</span>' : '<span class="chip nt">No</span>' },
        { t: 'Con vigencia', html: c => c.conVigencia ? '<span class="chip in">Sí</span>' : '<span class="chip nt">No</span>' }, { t: 'Estado', html: c => c.activo ? '<span class="chip ok">Activo</span>' : '<span class="chip nt">Inactivo</span>' },
        { t: '', html: c => '<button class="btn gh sm" data-cat="' + esc(c.id) + '">Editar</button>' }], D.catalogo, { vacio: 'Sin documentos. Agrega el primero.' });
    $('#nuevo').addEventListener('click', () => popupCatalogo(null));
    $$('[data-cat]').forEach(b => b.addEventListener('click', () => popupCatalogo(D.catalogo.find(x => x.id === b.dataset.cat))));
  }
  function popupCatalogo(c) {
    modal({ titulo: c ? 'Editar documento requerido' : 'Agregar documento requerido',
      cuerpo: '<div class="frow">' + txt('c_nom', 'Nombre del documento', c ? c.nombre : '', 'text', 100) + txt('c_ord', 'Orden en la lista', c ? c.orden : (D.catalogo.length + 1) * 10, 'number', 4) + '</div>' +
        '<label class="chk"><input type="checkbox" id="c_obl"' + (!c || c.obligatorio ? ' checked' : '') + '><span>Obligatorio (cuenta para el avance)</span></label>' +
        '<label class="chk"><input type="checkbox" id="c_vig"' + (c && c.conVigencia ? ' checked' : '') + '><span>Tiene vigencia (se pide la fecha y puede vencer, por ejemplo la INE)</span></label>' +
        '<label class="chk"><input type="checkbox" id="c_act"' + (!c || c.activo ? ' checked' : '') + '><span>Activo (se pide a los colaboradores)</span></label>',
      botones: [{ txt: 'Cancelar', clase: 'gh' }, { txt: 'Guardar', accion: async (b) => {
        const nombre = val('c_nom', b); if (!nombre) return toast('Escribe el nombre del documento.', 'wa');
        const item = { id: c ? c.id : 'x' + Date.now().toString(36), nombre, orden: parseInt(val('c_ord', b), 10) || 100,
          obligatorio: $('#c_obl', b).checked, conVigencia: $('#c_vig', b).checked, activo: $('#c_act', b).checked };
        try { await C.guardarCatalogo(item); cerrarModal(); toast('Lista actualizada.', 'ok'); await refrescar(); }
        catch (ex) { toast(/duplicate|unique/i.test(ex.message) ? 'Ya existe un documento con ese nombre.' : ex.message, 'no'); } } }] });
  }

  /* ---------- Ayudantes de pantalla ---------- */
  function cab(t, sub, acciones) {
    return '<div class="page-head"><div><h1 class="page-t">' + esc(t) + '</h1><div class="page-sub">' + esc(sub || '') + '</div></div><div class="btn-row">' + (acciones || '') + '</div></div>';
  }
  function k(l, v, d2, clase) {
    return '<div class="kpi"><div class="kpi-l">' + esc(l) + '</div><div class="kpi-v ' + (clase || '') + '">' + esc(v) + '</div><div class="kpi-d">' + esc(d2) + '</div></div>';
  }
  function ro(l, v) {
    return '<div class="field"><label>' + esc(l) + '</label><div style="font-size:13px;font-weight:600;padding:6px 0;word-break:break-word">' + esc(v === 0 ? '0' : (v || '—')) + '</div></div>';
  }
  function txt(id, l, v, tipo, max) {
    return '<div class="field"><label for="' + esc(id) + '">' + esc(l) + '</label><input id="' + esc(id) + '" type="' + (tipo || 'text') + '" maxlength="' + (max || 120) + '" value="' + esc(v == null ? '' : v) + '"></div>';
  }
  function selc(id, l, pares, v) {
    return '<div class="field"><label for="' + esc(id) + '">' + esc(l) + '</label><select id="' + esc(id) + '">' + opts(pares, v) + '</select></div>';
  }
  function opts(pares, selv) {
    return pares.map(p => '<option value="' + esc(p[0]) + '"' + (String(p[0]) === String(selv) ? ' selected' : '') + '>' + esc(p[1]) + '</option>').join('');
  }
  const val = (id, ctx) => { const e = $('#' + id, ctx); return e ? e.value.trim() : ''; };
})();
