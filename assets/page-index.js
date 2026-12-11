/* ============================================================
   Portal RRHH — index: acceso y portal de inicio
   ============================================================ */
(function () {
  'use strict';
  const { esc, $, $$, toast, MODULOS, ACCESO_TEXTO, fmtLargo, hoyISO, iniciales } = window.ZX;
  const API = window.ZX_API;
  const root = document.getElementById('root');

  const ses0 = API.sesionActual();
  const exclusivo = ses0 && ZX.moduloExclusivo(ses0);                 // cuenta de un solo uso (Vigilancia): entra directo a su pantalla
  if (ses0 && ses0.cambioObligatorio === true) location.replace('cuenta.html?cambio=1');
  else if (exclusivo) location.replace(exclusivo.url);      // contraseña temporal con el cambio obligatorio activado: primero se cambia
  else if (ses0) portal().then(avisoModoPruebas); else login();

  /* Recordatorio (sólo Administración y servicio médico) mientras haya controles de producción apagados. */
  function avisoModoPruebas() {
    const s = API.sesionActual(); if (!s || ['admin', 'medico'].indexOf(s.perfil) < 0) return;
    Promise.all([API.privacidad.consentimientoObligatorio(), API.cambioClaveObligatorio()]).then(([consent, clave]) => {
      const m = document.getElementById('zx-main');
      const apagados = [!consent && 'el consentimiento del aviso de privacidad', !clave && 'el cambio obligatorio de la contraseña temporal'].filter(Boolean);
      if (!apagados.length || !m || m.querySelector('.priv-pruebas')) return;
      m.insertAdjacentHTML('afterbegin', '<div class="priv priv-pruebas">🧪 <div><b>Modo de pruebas:</b> no se está exigiendo ' + apagados.join(' ni ') + '. ' +
        'Deben activarse antes de que el portal entre a producción (ver «Activar_Controles_de_Produccion.sql»).</div></div>');
    });
  }
  document.addEventListener('zx:datos', () => { if (API.sesionActual()) portal(true); });   // un formulario de la barra superior terminó

  /* ------------------------- LOGIN ------------------------- */
  function login() {
    root.innerHTML =
      '<div class="login">' +
        '<section class="login-art">' +
          '<div class="zx-logo" style="font-size:17px"><span class="zx-mark">ZX</span><span>Zubex Industrial</span></div>' +
          '<div>' +
            '<h2>Un solo portal para tus trámites de personal.</h2>' +
            '<p>Expediente médico ocupacional, análisis clínicos, citas y gestión documental de Recursos Humanos, con los permisos que le corresponden a cada perfil.</p>' +
            '<div class="login-feat">' +
              '<div><i>🧪</i><span>Etapa 1: resultados de análisis clínicos, desviaciones y seguimiento hasta el alta</span></div>' +
              '<div><i>🩺</i><span>Tu historia clínica y tus consultas en un expediente digital</span></div>' +
              '<div><i>📅</i><span>Agenda con el médico de empresa según su disponibilidad real</span></div>' +
              '<div><i>🗂️</i><span>Movimientos de personal RHF-34 con flujo de firmas digital</span></div>' +
            '</div>' +
          '</div>' +
          '<small style="opacity:.7;font-size:11px">Zubex Industrial S.A. de C.V. · Uso interno</small>' +
        '</section>' +
        '<section class="login-form"><div class="login-box">' +
          '<h1>Iniciar sesión</h1><p>Usa tu número de nómina y tu contraseña.</p>' +
          '<div id="err" class="login-err hidden" role="alert"></div>' +
          '<form id="f" autocomplete="off">' +
            '<div class="field"><label for="u">Número de nómina</label>' +
              '<input id="u" name="u" required autocomplete="username" inputmode="numeric" placeholder="Ej. 2859"></div>' +
            '<div class="field"><label for="p">Contraseña</label>' +
              '<input id="p" name="p" type="password" required autocomplete="current-password" placeholder="••••••••"></div>' +
            '<button class="btn" style="width:100%;justify-content:center" id="btn" type="submit">Entrar</button>' +
          '</form>' +
          '<p style="margin-top:14px;font-size:10.5px;color:var(--tx3)">Versión ' + esc(ZX.VERSION) + '</p>' +
        '</div></section>' +
      '</div>';

    if (/[?&]expirada=1/.test(location.search)) { const e0 = $('#err'); e0.textContent = 'Tu sesión se cerró por inactividad. Vuelve a entrar.'; e0.classList.remove('hidden'); }

    /* Segundo paso: código de la aplicación de verificación */
    function pedirCodigo(factorId) {
      $('#f').innerHTML =
        '<div class="field"><label for="cod">Código de verificación (6 dígitos)</label><input id="cod" inputmode="numeric" maxlength="6" autocomplete="one-time-code" autofocus></div>' +
        '<button class="btn" style="width:100%;justify-content:center" id="btn2" type="submit">Verificar</button>';
      $('#err').classList.add('hidden');
      $('#f').onsubmit = async (e2) => {
        e2.preventDefault(); const b = $('#btn2'); b.disabled = true;
        try { await API.verificarMfa(factorId, $('#cod').value); location.reload(); }
        catch (ex) { $('#err').textContent = ex.message; $('#err').classList.remove('hidden'); b.disabled = false; }
      };
    }

    $('#f').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#err'), btn = $('#btn');
      err.classList.add('hidden');
      btn.disabled = true; btn.textContent = 'Verificando…';
      try {
        const r = await API.login($('#u').value, $('#p').value);
        if (r && r.requiereMfa) { pedirCodigo(r.factorId); return; }
        location.reload();
      } catch (ex) {
        err.textContent = ex.message || 'No fue posible iniciar sesión.';
        err.classList.remove('hidden');
        btn.disabled = false; btn.textContent = 'Entrar';
      }
    });
  }

  /* ------------------------- PORTAL (inicio) ------------------------- */
  async function portal(soloContenido) {
    const shell = soloContenido && document.getElementById('zx-main')
      ? { main: document.getElementById('zx-main'), sesion: ZX.sesionEfectiva() }
      : ZX.montarShell('inicio', 'Inicio');
    if (!shell) return;
    const { main, sesion } = shell;
    if (!soloContenido) ZX.cargando(main);

    try {
      /* Sólo se piden datos propios: la ficha (nombre, departamento, correo, saldos),
         las solicitudes y las citas de quien entró. */
      const [yo, citas] = await Promise.all([
        API.empleados.uno(sesion.id),
        API.citas.lista({ empleado: sesion.id })
      ]);
      const ficha = yo || sesion;

      const proxCita = citas.filter(c => c.estado === 'confirmada' && c.fecha >= hoyISO())
        .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))[0];

      let tarjetas = '';
      if (ZX.puede(sesion, 'vacaciones')) {
        const disp = ficha.dias + (ficha.pendActivos ? ficha.diasPend : 0);
        const neto = (+ficha.horas || 0) - (+ficha.horasDeber || 0);          // las horas por reponer se restan del banco
        const notaDias = ficha.pendActivos && ficha.diasPend ? 'Incluye ' + ficha.diasPend + ' pendientes activados'
          : (ficha.diasPend > 0 ? ficha.diasPend + ' pendientes por activar' : 'Disponibles hoy');
        tarjetas +=
          kpi('Días de vacaciones', disp, notaDias, disp < 0 ? 'dn' : '', 'vacaciones.html#solicitar-vacaciones') +
          kpi('Banco de horas', neto + ' h', ficha.horasDeber ? 'Incluye ' + ficha.horasDeber + ' h por reponer' : 'Disponibles hoy', neto < 0 ? 'dn' : '', 'vacaciones.html#solicitar-banco');
      }
      tarjetas += kpi('Próxima cita', proxCita ? ZX.fmt(proxCita.fecha) : '—',
        proxCita ? proxCita.hora + ' h · Servicio médico' : 'Sin citas agendadas');

      const visibles = ZX.modulosVisibles().filter(m => m.id !== 'inicio' && ZX.puede(sesion, m.id)), hechos = {};
      const tarjetaMod = m => '<a class="mod" href="' + esc(m.url) + '">' +
        '<div class="mod-ico">' + m.ico + '</div><b>' + esc(m.nombre) + '</b><p>' + esc(m.desc || '') + '</p><span class="mod-tag">Entrar →</span></a>';
      const mods = visibles.map(m => {
        if (!m.grupo) return tarjetaMod(m);
        if (hechos[m.grupo]) return '';
        hechos[m.grupo] = true;
        const miembros = visibles.filter(x => x.grupo === m.grupo);
        if (miembros.length === 1) return tarjetaMod(miembros[0]);
        const g = ZX.GRUPOS[m.grupo];
        return '<div class="mod mod-grupo"><div class="mod-ico">' + g.ico + '</div><b>' + esc(g.nombre) + '</b><p>' + esc(g.desc) + '</p>' +
          '<div class="mod-sub">' + miembros.map(x => '<a href="' + esc(x.url) + '">' + x.ico + ' ' + esc(x.nombre) + '</a>').join('') + '</div></div>';
      }).join('');

      const linea = [ficha.departamento, ficha.correo].filter(Boolean).join(' · ');
      main.innerHTML =
        '<div class="page-head"><div>' +
          '<h1 class="page-t">' + esc(sesion.id + ' - ' + ficha.nombre) + '</h1>' +
          (linea ? '<div class="home-id">' + esc(linea) + '</div>' : '') +
        '</div></div>' +
        '<div class="grid g4">' + tarjetas + '</div>' +
        '<h2 class="sec-t">Tus secciones</h2>' +
        '<div class="mod-grid">' + mods + '</div>';

      ZX.pie(main, 'Los saldos mostrados provienen del registro de personal y consideran los días pendientes sólo cuando están activados.');
      /* Las tarjetas de saldo abren su formulario en el lugar, sin cambiar de página */
      document.querySelectorAll('a.kpi-link').forEach(a => a.addEventListener('click', ev => {
        const h = (a.getAttribute('href') || '').split('#')[1];
        const abrir = ZX.formularios && ({ 'solicitar-vacaciones': ZX.formularios.vacaciones, 'solicitar-banco': ZX.formularios.banco })[h];
        if (abrir) { ev.preventDefault(); abrir(); }
      }));
    } catch (e) { console.error('[Portal RRHH]', e); ZX.fallo(e); }
  }

  /* Tarjeta de dato. Con `url` funciona como enlace. */
  function kpi(l, v, d, clase, url) {
    const cuerpo = '<div class="kpi-l">' + esc(l) + '</div>' +
      '<div class="kpi-v ' + (clase || '') + '">' + esc(v) + '</div>' +
      '<div class="kpi-d">' + esc(d) + '</div>';
    return url
      ? '<a class="kpi kpi-link" href="' + esc(url) + '">' + cuerpo + '</a>'
      : '<div class="kpi">' + cuerpo + '</div>';
  }
})();
