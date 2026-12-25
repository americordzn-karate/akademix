/* AKADEMIX · panel de administración */
'use strict';
const app = $('#app');
const LLAVE = 'akademix.admin';
let sesion = guarda.lee(sessionStorage, LLAVE);
let D = null;
const CONCLUIDO = 'Concluido';
const VERSION = '5.0';
const F = { alumnos: { q: '', grupo: '', modulo: '', nivel: '', situacion: 'inscritos', sel: new Set() }, sesiones: { grupo: '' }, evaluaciones: { modulo: '' }, entregas: { estado: 'Entregada', grupo: '', modulo: '' }, asistencia: { sesion: '', grupo: '', fecha: '', marcas: null }, notas: { modulo: '', grupo: '' } };

function salir(aviso) { sesion = null; D = null; guarda.quita(sessionStorage, LLAVE); $$('dialog').forEach(d => d.remove()); verAcceso(aviso); }
async function pide(accion, datos, espera) {
  try { return await api(accion, { ...datos, sesion }, espera); }
  catch (e) { if (e.codigo === 'SESION') salir(e.message); throw e; }
}
/** Ejecuta un cambio: el servidor responde con los datos ya actualizados. */
async function cambia(accion, datos, texto, espera) { D = await pide(accion, datos, espera); mensaje(texto); dibuja(); }

/* ---- Acceso ---- */
function verAcceso(aviso) {
  pon(app, h`<main class="acceso"><div class="acceso-marca"><img src="icono.png" alt="" width="72" height="72"><h1>Akademix</h1><p>Panel de administración</p></div>
    <form class="tarjeta acceso-caja" id="f-acceso"><label for="usuario">Usuario</label><input id="usuario" name="usuario" autocomplete="username" autocapitalize="none" required>
      <label for="clave">Contraseña</label><input id="clave" name="clave" type="password" autocomplete="current-password" required>
      <p class="error" role="alert" id="error-acceso">${aviso || ''}</p><button class="boton principal ancho">Ingresar</button></form></main>`);
  $('#f-acceso').addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = ev.target;
    await ocupado($('button', f), 'Verificando…', async () => {
      try {
        const r = await api('entrarAdmin', { usuario: f.usuario.value, clave: f.clave.value });
        sesion = r.sesion; D = r.datos; guarda.pon(sessionStorage, LLAVE, sesion); dibuja();
      } catch (e) { $('#error-acceso').textContent = e.message; }
    });
  });
}

/* ---- Apoyos ---- */
const nombre = a => [a.Nombre, a.Apellido_Paterno, a.Apellido_Materno].filter(Boolean).join(' ');
const porApellido = (a, b) => [a.Apellido_Paterno, a.Apellido_Materno, a.Nombre].join(' ').localeCompare([b.Apellido_Paterno, b.Apellido_Materno, b.Nombre].join(' '), 'es');
const activo = a => a.Activo === '' || /^(si|sí|true|verdadero|1)$/i.test(a.Activo);
const si = v => /^(si|sí|true|verdadero|1|x)$/i.test(v);
const alumno = id => D.alumnos.find(a => a.ID_Alumno === id);
const sesionDe = id => D.sesiones.find(s => s.ID_Sesion === id);
const sesionesDe = m => D.sesiones.filter(s => s.Modulo === m).sort((a, b) => a.Numero - b.Numero);
const entregaDe = (a, s) => D.entregas.find(e => e.ID_Alumno === a && e.ID_Sesion === s);
const cursados = a => a.Modulos_Cursados.split('|').map(x => x.trim()).filter(Boolean);
/* Nivel = módulos cursados + 1; el orden de los módulos es fijo y cíclico (misma regla que el servidor). */
const nivelNum = v => { const s = String(v || '').toLowerCase(), d = s.match(/\d+/); if (d) return Number(d[0]) || null; const m = { i: 1, ii: 2, iii: 3, iv: 4, primero: 1, primer: 1, segundo: 2, tercero: 3, tercer: 3, cuarto: 4 }; return s.split(/\s+/).map(x => m[x]).find(Boolean) || null; };
const niveles = () => modulos().map((_, i) => { const c = D.niveles.find(x => nivelNum(x.Nivel) === i + 1); return c ? c.Nivel : String(i + 1); });
const anteriores = (m, n) => { const l = modulos(), i = l.indexOf(m), r = []; if (i >= 0) for (let k = Math.min(n, l.length) - 1; k > 0; k--) r.push(l[(i - k + l.length) % l.length]); return r; };
const nivelValido = a => { const n = nivelNum(a.Nivel); return n !== null && n <= modulos().length; };
const inconclusos = a => a.Modulos_Inconclusos.split('|').map(x => x.trim()).filter(Boolean);
const repite = a => activo(a) && inconclusos(a).includes(a.Modulo_Actual);
/** Registros del módulo que cursa, en orden de sesión. */
const asistenciaActual = a => D.asistencias.filter(x => { const s = sesionDe(x.ID_Sesion); return x.ID_Alumno === a.ID_Alumno && s && s.Modulo === a.Modulo_Actual; }).sort((x, y) => sesionDe(x.ID_Sesion).Numero - sesionDe(y.ID_Sesion).Numero);
/** Dejó de asistir: sus dos últimos registros del módulo son faltas. */
const ausente = a => { const l = asistenciaActual(a).slice(-2); return l.length === 2 && l.every(x => x.Estado === 'Falta'); };
const minima = () => Number(D.config.Minima_Aprobatoria);
const opciones = (l, v, vacio) => h`${vacio != null && h`<option value="">${vacio}</option>`}${l.map(x => { const [k, t] = Array.isArray(x) ? x : [x, x]; return h`<option value="${k}" ${k === v ? new Html('selected') : ''}>${t}</option>`; })}`;
const grupos = () => D.grupos.map(g => g.Grupo), modulos = () => D.modulos.map(m => m.Modulo);
const filtro = (vista, campo, etiq, l, vacio) => h`<label class="filtro">${etiq}<select data-f="${vista}.${campo}">${opciones(l, F[vista][campo], vacio)}</select></label>`;
const etiqueta = (c, t) => h`<span class="etiqueta ${c}">${t}</span>`;
const TONO = { Entregada: 'info', Calificada: 'bien', Devuelta: 'alerta', Borrador: 'neutro' };
const ESTADO = { Entregada: 'Por calificar', Calificada: 'Calificada', Devuelta: 'Devuelta', Borrador: 'En borrador' };
const barra = (t, v, max, txt) => h`<div class="barra-dato"><span>${t}</span><progress max="${max}" value="${v || 0}" aria-label="${t}">${txt}</progress><b>${txt}</b></div>`;

/* ---- Estructura ---- */
const SECCIONES = [['resumen', 'Resumen', 'tablero'], ['alumnos', 'Alumnos', 'gente'], ['grupos', 'Grupos', 'lista'], ['sesiones', 'Sesiones', 'libro'], ['entregas', 'Entregas', 'nota'], ['asistencia', 'Asistencia', 'dia'], ['notas', 'Calificaciones', 'listo'], ['evaluaciones', 'Evaluación en línea', 'archivo'], ['avisos', 'Avisos', 'aviso'], ['catalogos', 'Catálogos', 'tablero'], ['ajustes', 'Ajustes', 'ajustes']];
const VISTAS = {};
const actual = () => { const v = location.hash.replace('#/', ''); return VISTAS[v] ? v : 'resumen'; };

/** La página y el servidor se publican por separado: si no coinciden, se explica qué falta en lugar de fallar. */
function verDesfase() {
  pon(app, h`<main class="acceso"><div class="tarjeta acceso-caja aviso-version"><h1>Falta publicar el servidor</h1><p>Esta página es la versión ${VERSION}, pero el enlace de Apps Script responde con ${D.version ? 'la versión ' + D.version : 'una versión anterior'}. Sus datos están a salvo.</p>
    <ol><li>En Apps Script, confirme que pegó y guardó el nuevo Codigo.gs, y ejecute <strong>instalar</strong>.</li><li>Abra <strong>Implementar &gt; Administrar implementaciones</strong>.</li><li>Seleccione la implementación cuyo enlace coincide con el de abajo y presione el lápiz.</li><li>En Versión elija <strong>Nueva versión</strong> y presione <strong>Implementar</strong>.</li></ol>
    <p class="chico tenue">Enlace que usa esta página:<br>${window.AKADEMIX.URL}</p><button class="boton principal ancho" data-a="recargar">Volver a comprobar</button><button class="boton ancho" data-a="salir">Cerrar sesión</button></div></main>`);
}
function dibuja() {
  if (!D) return;
  if (D.version !== VERSION) return verDesfase();
  const v = actual(), pend = D.entregas.filter(e => e.Estado === 'Entregada').length;
  const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.f : null;
  const menu = $('.lateral nav'), corrida = menu ? menu.scrollLeft : 0;
  pon(app, h`<div class="panel"><aside class="lateral"><a class="marca" href="#/resumen"><img src="icono.png" alt="" width="30" height="30">Akademix</a>
      <nav aria-label="Secciones">${SECCIONES.map(([r, t, i]) => h`<a href="#/${r}" ${r === v ? new Html('aria-current="page"') : ''}>${icono(i)}<span>${t}</span>${r === 'entregas' && pend > 0 && h`<em>${pend}</em>`}</a>`)}</nav>
      <div class="lateral-pie"><button class="boton-icono claro" data-a="actualizar" aria-label="Actualizar datos">${icono('giro')}</button><button class="boton-icono claro" data-a="salir" aria-label="Cerrar sesión">${icono('salir')}</button></div></aside>
    <main class="contenido" id="hoja" tabindex="-1">${VISTAS[v]()}</main></div>`);
  if (menu) $('.lateral nav').scrollLeft = corrida;
  const act = $('.lateral [aria-current]');
  if (act) act.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (foco) { const e = $(`[data-f="${foco}"]`); if (e) { e.focus(); if (e.type === 'search') e.setSelectionRange(e.value.length, e.value.length); } }
}
const cabeza = (t, botones) => h`<header class="cabeza-panel"><h1>${t}</h1><div class="botones">${botones}</div></header>`;

/* ---- Resumen ---- */
VISTAS.resumen = () => {
  const al = D.alumnos.filter(activo), cal = al.map(a => ({ a, c: D.calificaciones[a.ID_Alumno] }));
  const prom = cal.map(x => x.c.promedio).filter(x => x != null), asi = cal.map(x => x.c.asistencia).filter(x => x != null);
  const media = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
  const pend = D.entregas.filter(e => e.Estado === 'Entregada').sort((a, b) => a.Fecha_Entrega < b.Fecha_Entrega ? -1 : 1);
  const riesgo = cal.map(x => ({ ...x, m: [ausente(x.a) && 'dos faltas seguidas en el módulo', x.c.promedio != null && x.c.promedio < minima() && `promedio ${nota(x.c.promedio)}`, x.c.asistencia != null && x.c.asistencia < 80 && `asistencia ${x.c.asistencia}%`].filter(Boolean) })).filter(x => x.m.length);
  const cortes = [['Menos de 6', 0, 6], ['6 a 6.9', 6, 7], ['7 a 7.9', 7, 8], ['8 a 8.9', 8, 9], ['9 a 10', 9, 11]].map(([t, a, b]) => [t, prom.filter(x => x >= a && x < b).length]);
  const sinGrupo = al.filter(a => !grupoDe(a.Grupo) && a.Modulo_Actual !== CONCLUIDO);
  const sinNivel = al.filter(a => !nivelValido(a));
  const mp = media(prom), ma = media(asi);
  const pasos = [[D.alumnos.length, 'Importe su lista de alumnos: los grupos se crean solos', 'alumnos'], [D.grupos.length && D.grupos.every(g => g.Modulo_Actual), 'Asigne a cada grupo el módulo que cursa', 'grupos'], [D.sesiones.some(s => s.Actividad), 'Escriba el contenido y la actividad de la primera sesión', 'sesiones'], [D.sesiones.some(s => si(s.Activa)), 'Active la sesión en cada grupo que la cursa', 'sesiones']];
  return h`${cabeza('Resumen')}
    ${pasos.some(p => !p[0]) && h`<section class="tarjeta"><h2>Primeros pasos</h2><ol class="pasos">${pasos.map(([ok, t, r]) => h`<li class="${ok ? 'ok' : ''}">${ok ? icono('listo') : ''}<a href="#/${r}">${t}</a></li>`)}</ol></section>`}
    ${sinGrupo.length > 0 && h`<p class="nota-aviso">Alumnos sin grupo: ${sinGrupo.length}. No verán sesiones hasta que les asigne uno en <a href="#/alumnos">Alumnos</a>.</p>`}
    ${sinNivel.length > 0 && h`<p class="nota-aviso">Alumnos con nivel por definir: ${sinNivel.length}. Asígnelo en <a href="#/alumnos">Alumnos</a> para registrar los módulos que ya cursaron.</p>`}
    <div class="cifras cuatro"><div class="tarjeta cifra"><b>${al.length}</b><span>Alumnos activos</span></div><a class="tarjeta cifra" href="#/entregas"><b>${pend.length}</b><span>Entregas por calificar</span></a>
      <div class="tarjeta cifra"><b>${nota(mp)}</b><span>Promedio general</span></div><div class="tarjeta cifra"><b>${ma == null ? '–' : Math.round(ma) + '%'}</b><span>Asistencia</span></div></div>
    <div class="rejilla">
      <section class="tarjeta"><h2>Promedio por módulo</h2>${D.modulos.map(m => { const p = media(cal.map(x => x.c.modulos[m.Modulo] && x.c.modulos[m.Modulo].final).filter(x => x != null)); return barra(m.Modulo, p, 10, nota(p)); })}</section>
      <section class="tarjeta"><h2>Distribución de promedios</h2>${cortes.map(([t, n]) => barra(t, n, Math.max(1, prom.length), n === 1 ? '1 alumno' : n + ' alumnos'))}</section>
      <section class="tarjeta"><h2>Alumnos por nivel</h2>${[...niveles().map((t, k) => [conNivel(t), al.filter(a => a.Modulo_Actual !== CONCLUIDO && nivelNum(a.Nivel) === k + 1).length]), ['Concluidos', al.filter(a => a.Modulo_Actual === CONCLUIDO).length]].map(([t, n]) => barra(t, n, Math.max(1, al.length), n === 1 ? '1 alumno' : n + ' alumnos'))}</section>
      <section class="tarjeta"><h2>Avance por grupo</h2><p class="tenue chico">Alumnos que ya entregaron, por sesión abierta.</p>${D.grupos.map(g => {
        const les = al.filter(a => a.Grupo === g.Grupo && a.Modulo_Actual === g.Modulo_Actual), ab = sesionesDe(g.Modulo_Actual).filter(s => abierta(g.Grupo, s.ID_Sesion));
        return h`<h3>Grupo ${g.Grupo}: ${g.Modulo_Actual || 'sin módulo'}</h3>${ab.length ? ab.map(s => { const n = les.filter(a => { const e = entregaDe(a.ID_Alumno, s.ID_Sesion); return e && (e.Estado === 'Entregada' || e.Estado === 'Calificada'); }).length; return barra(`Sesión ${s.Numero}`, n, Math.max(1, les.length), `${n} de ${les.length}`); }) : h`<p class="tenue chico">Sin sesiones abiertas.</p>`}`;
      })}${!D.grupos.length && h`<p class="vacio">Sin grupos registrados.</p>`}</section>
      <section class="tarjeta"><h2>Alumnos que requieren atención</h2><p class="tenue chico">Dos faltas seguidas, asistencia menor a 80% o promedio menor a ${nota(minima())}. Es solo una señal: no impide avanzar.</p>${riesgo.length ? h`<ul class="lista plana">${riesgo.map(x => h`<li><button class="renglon" data-a="ficha" data-id="${x.a.ID_Alumno}"><span class="crece"><strong>${nombre(x.a)}</strong><small>${x.m.join(', ')}</small></span></button></li>`)}</ul>` : h`<p class="vacio">Ninguno por ahora.</p>`}</section>
      ${D.alumnos.some(a => !activo(a)) && h`<section class="tarjeta"><h2>Alumnos en baja</h2><ul class="lista plana">${D.alumnos.filter(a => !activo(a)).sort(porApellido).map(a => h`<li><button class="renglon" data-a="ficha" data-id="${a.ID_Alumno}"><span class="crece"><strong>${nombre(a)}</strong><small>${inconclusos(a).length ? 'No concluyó: ' + inconclusos(a).join(', ') : 'Sin módulo inconcluso'}</small></span></button></li>`)}</ul></section>`}
    </div>`;
};

/* ---- Alumnos ---- */
const alumnosFiltrados = () => { const f = F.alumnos, q = f.q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return D.alumnos.filter(a => (!f.situacion || (f.situacion === 'baja') !== activo(a)) && (!f.grupo || a.Grupo === f.grupo) && (!f.modulo || a.Modulo_Actual === f.modulo) && (!f.nivel || (f.nivel === '-' ? !nivelValido(a) : nivelNum(a.Nivel) === Number(f.nivel))) && (!q || nombre(a).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q))).sort(porApellido); };
VISTAS.alumnos = () => {
  const l = alumnosFiltrados(), sel = F.alumnos.sel;
  return h`${cabeza('Alumnos', h`<button class="boton" data-a="credenciales">Imprimir accesos</button><button class="boton" data-a="importar">Importar lista</button><button class="boton principal" data-a="editar" data-t="Alumnos">${icono('mas')}Agregar alumno</button>`)}
    <div class="filtros"><label class="filtro crece">Buscar<input type="search" data-f="alumnos.q" value="${F.alumnos.q}" placeholder="Nombre o apellido"></label>${filtro('alumnos', 'grupo', 'Grupo', grupos(), 'Todos')}${filtro('alumnos', 'nivel', 'Nivel', [...niveles().map((t, i) => [String(i + 1), t]), ['-', 'Por definir']], 'Todos')}${filtro('alumnos', 'situacion', 'Situación', [['inscritos', 'Inscritos'], ['baja', 'En baja']], 'Todas')}${filtro('alumnos', 'modulo', 'Módulo', [...modulos(), CONCLUIDO], 'Todos')}</div>
    ${sel.size > 0 && h`<div class="seleccion"><strong>Seleccionados: ${sel.size}</strong><button class="boton principal" data-a="avanzar">Cambiar de módulo</button><button class="boton" data-a="limpiar">Quitar selección</button></div>`}
    ${l.length ? h`<div class="tabla-caja"><table><thead><tr><th><input type="checkbox" data-a="todos" aria-label="Seleccionar todos" ${l.every(a => sel.has(a.ID_Alumno)) ? new Html('checked') : ''}></th><th>Alumno</th><th>Grupo</th><th>Nivel</th><th>Módulo actual</th><th>Token</th><th class="der">Promedio</th><th class="der">Asistencia</th><th>Último acceso</th><th><span class="solo-lector">Acciones</span></th></tr></thead>
    <tbody>${l.map(a => { const c = D.calificaciones[a.ID_Alumno]; return h`<tr class="${activo(a) ? '' : 'apagado'}"><td><input type="checkbox" data-a="marca" data-id="${a.ID_Alumno}" aria-label="Seleccionar a ${nombre(a)}" ${sel.has(a.ID_Alumno) ? new Html('checked') : ''}></td>
      <td><button class="enlace" data-a="ficha" data-id="${a.ID_Alumno}">${[a.Apellido_Paterno, a.Apellido_Materno].filter(Boolean).join(' ')}, ${a.Nombre}</button>${!activo(a) && etiqueta('neutro', 'Baja')}${repite(a) && etiqueta('alerta', 'Repite módulo')}</td><td>${a.Grupo || '–'}</td><td>${nivelValido(a) ? a.Nivel : etiqueta('alerta', 'Por definir')}<progress class="mini" max="${modulos().length}" value="${a.Modulo_Actual === CONCLUIDO ? modulos().length : cursados(a).length}" aria-label="Módulos cursados" title="Módulos cursados: ${cursados(a).join(', ') || 'ninguno'}"></progress></td><td>${a.Modulo_Actual || '–'}${!repite(a) && inconclusos(a).length > 0 && h`<small class="tenue bloque">No concluyó: ${inconclusos(a).join(', ')}</small>`}</td>
      <td class="nowrap"><code>${a.Token || 'Sin token'}</code> <button class="enlace chico" data-a="copiar" data-id="${a.ID_Alumno}">Copiar acceso</button></td><td class="der">${nota(c.promedio)}</td><td class="der">${c.asistencia == null ? '–' : c.asistencia + '%'}</td><td class="nowrap">${fecha(a.Ultimo_Acceso, true) || 'Nunca'}</td>
      <td class="nowrap"><button class="enlace" data-a="editar" data-t="Alumnos" data-id="${a.ID_Alumno}">Editar</button></td></tr>`; })}</tbody></table></div>` : h`<p class="vacio">${D.alumnos.length ? 'Ningún alumno coincide con los filtros.' : 'Aún no hay alumnos. Agregue uno o importe su lista.'}</p>`}`;
};

/* ---- Grupos ---- */
VISTAS.grupos = () => h`${cabeza('Grupos', h`<button class="boton principal" data-a="editar" data-t="Grupos">${icono('mas')}Agregar grupo</button>`)}
  <p class="tenue">Cada grupo lleva su propio módulo, sesiones y fechas. Al cambiar de módulo, sus alumnos avanzan con él; cada uno sube de nivel y quien complete los ${D.modulos.length} módulos quedará como concluido.</p>
  ${D.grupos.length ? h`<div class="rejilla">${D.grupos.map(g => {
    const al = D.alumnos.filter(a => a.Grupo === g.Grupo && activo(a)), i = modulos().indexOf(g.Modulo_Actual), ses = sesionesDe(g.Modulo_Actual);
    return h`<section class="tarjeta ${i >= 0 ? colorModulo(i) : ''}"><div class="fila-t"><div><h2>Grupo ${g.Grupo}</h2><p class="sobre">${g.Modulo_Actual || 'Sin módulo asignado'}</p></div><button class="enlace" data-a="editar" data-t="Grupos" data-id="${g.ID_Grupo}">Editar</button></div>
      <p class="tenue chico">Alumnos: ${al.length}${al.some(a => a.Modulo_Actual === CONCLUIDO) ? ` · Concluidos: ${al.filter(a => a.Modulo_Actual === CONCLUIDO).length}` : ''}${g.Modulo_Actual ? ` · Sesiones abiertas: ${ses.filter(s => abierta(g.Grupo, s.ID_Sesion)).length} de ${ses.length}` : ''}${si(g.Evaluacion_Linea) ? ' · Evaluación en línea abierta' : ''}</p>
      ${al.length > 0 && h`<p class="chico">${[...niveles().map((t, k) => [conNivel(t), al.filter(a => a.Modulo_Actual !== CONCLUIDO && nivelNum(a.Nivel) === k + 1).length]), ['Nivel por definir', al.filter(a => !nivelValido(a)).length]].filter(x => x[1]).map(([t, n]) => `${t}: ${n}`).join(' · ')}</p>`}
      <div class="botones"><button class="boton ${g.Modulo_Actual ? '' : 'principal'}" data-a="cambiarModulo" data-id="${g.ID_Grupo}">${g.Modulo_Actual ? 'Cambiar de módulo' : 'Asignar módulo'}</button>${g.Modulo_Actual && h`<button class="boton" data-a="irSesiones" data-g="${g.Grupo}">Ver sesiones</button>`}</div></section>`;
  })}</div>` : h`<p class="vacio">Aún no hay grupos. Agregue el primero para asignarle un módulo.</p>`}`;

/* ---- Sesiones ---- */
const programa = (g, s) => D.programacion.find(x => x.Grupo === g && x.ID_Sesion === s);
const abierta = (g, s) => { const p = programa(g, s), x = sesionDe(s); return !!p && si(p.Activa) && !!x && si(x.Activa); };
const grupoDe = n => D.grupos.find(g => g.Grupo === n);
VISTAS.sesiones = () => {
  const f = F.sesiones;
  if (!grupoDe(f.grupo)) f.grupo = grupos()[0] || '';
  const g = grupoDe(f.grupo), orden = D.modulos.map((m, i) => ({ m, i })).sort((a, b) => (g && b.m.Modulo === g.Modulo_Actual) - (g && a.m.Modulo === g.Modulo_Actual));
  return h`${cabeza('Sesiones', h`<button class="boton principal" data-a="editar" data-t="Sesiones">${icono('mas')}Agregar sesión</button>`)}
  ${g ? h`<div class="filtros">${filtro('sesiones', 'grupo', 'Grupo', grupos())}</div><p class="tenue">El contenido es el mismo para todos. La apertura y la fecha límite son propias del grupo ${g.Grupo}.</p>` : h`<p class="nota-aviso">Registre un grupo para poder abrir sesiones. <a href="#/grupos">Ir a Grupos</a></p>`}
  ${orden.map(({ m, i }) => h`<section class="tarjeta ${colorModulo(i)} bloque-modulo"><div class="fila-t"><div><p class="sobre">Módulo ${i + 1}</p><h2>${m.Modulo}</h2></div>${g && g.Modulo_Actual === m.Modulo && etiqueta('info', 'En curso')}</div><ul class="lista plana">${sesionesDe(m.Modulo).map(s => { const p = g && programa(g.Grupo, s.ID_Sesion), ab = g && abierta(g.Grupo, s.ID_Sesion); return h`<li class="renglon sesion-admin"><span class="num">${s.Numero}</span>
    <button class="crece enlace-bloque" data-a="editar" data-t="Sesiones" data-id="${s.ID_Sesion}"><strong>${s.Titulo}</strong><small>${[s.Asignatura !== m.Modulo && s.Asignatura, s.Actividad ? 'Con actividad' : 'Sin actividad', s.Material.length ? s.Material.length + ' PDF' : ''].filter(Boolean).join(' · ')}</small></button>
    ${g && h`<button class="enlace chico" data-a="limite" data-id="${s.ID_Sesion}">${p && p.Fecha_Limite ? 'Límite: ' + fecha(p.Fecha_Limite, true) : 'Fijar fecha límite'}</button><label class="interruptor"><input type="checkbox" data-a="activar" data-id="${s.ID_Sesion}" ${ab ? new Html('checked') : ''}><span>${ab ? 'Activa' : 'Inactiva'}</span></label>`}</li>`; })}</ul></section>`)}`;
};
const programar = (idSesion, activa, limite, texto) => cambia('adm.programar', { idGrupo: grupoDe(F.sesiones.grupo).ID_Grupo, idSesion, activa, limite }, texto);

/* ---- Evaluaciones en línea ---- */
VISTAS.evaluaciones = () => {
  const f = F.evaluaciones;
  if (!modulos().includes(f.modulo)) f.modulo = modulos()[0] || '';
  const m = D.modulos.find(x => x.Modulo === f.modulo), l = D.preguntas.filter(q => q.Modulo === f.modulo), gs = D.grupos.filter(g => g.Modulo_Actual === f.modulo);
  const it = D.intentos.filter(x => x.Modulo === f.modulo);
  return h`${cabeza('Evaluación en línea', h`<button class="boton principal" data-a="editar" data-t="Preguntas">${icono('mas')}Agregar pregunta</button>`)}
    <p class="tenue">Es opcional. Si aplica la evaluación en papel, capture la nota en <a href="#/notas">Calificaciones</a>. En línea se califica sola y usted puede corregir la nota después.</p>
    <div class="filtros">${filtro('evaluaciones', 'modulo', 'Módulo', modulos())}</div>
    <div class="rejilla"><section class="tarjeta"><h2>Apertura por grupo</h2>${gs.length ? h`<ul class="lista plana">${gs.map(g => h`<li class="renglon"><span class="crece"><strong>Grupo ${g.Grupo}</strong></span><label class="interruptor"><input type="checkbox" data-a="abrirEvaluacion" data-id="${g.ID_Grupo}" ${si(g.Evaluacion_Linea) ? new Html('checked') : ''}><span>${si(g.Evaluacion_Linea) ? 'Abierta' : 'Cerrada'}</span></label></li>`)}</ul>` : h`<p class="vacio">Ningún grupo cursa este módulo.</p>`}
      <p class="tenue chico">Tiempo: ${m && Number(m.Minutos_Evaluacion) ? m.Minutos_Evaluacion + ' minutos' : 'sin límite'}. ${m && h`<button class="enlace chico" data-a="editar" data-t="Modulos" data-id="${m.ID_Modulo}">Cambiar</button>`}</p></section>
    <section class="tarjeta"><h2>Intentos</h2>${it.length ? h`<ul class="lista plana">${it.map(x => h`<li><button class="renglon" data-a="evaluacion" data-m="${x.Modulo}" data-id="${x.ID_Alumno}"><span class="crece"><strong>${x.Alumno}</strong><small>${fecha(x.Fin || x.Inicio, true)}</small></span>${etiqueta(x.Estado === 'Terminado' ? 'bien' : x.Estado === 'Fuera de tiempo' ? 'alerta' : 'neutro', x.Estado === 'Terminado' ? nota(x.Calificacion) : x.Estado)}</button></li>`)}</ul>` : h`<p class="vacio">Aún nadie la ha respondido.</p>`}</section></div>
    <h2 class="titulo">Preguntas (${l.length})</h2>${l.length ? h`<ol class="lista">${l.map((q, i) => h`<li><button class="renglon" data-a="editar" data-t="Preguntas" data-id="${q.ID_Pregunta}"><span class="num">${i + 1}</span><span class="crece"><strong>${q.Pregunta}</strong><small>Correcta: ${q.Correcta}) ${q['Opcion_' + q.Correcta]}</small></span></button></li>`)}</ol>` : h`<p class="vacio">Este módulo aún no tiene preguntas.</p>`}`;
};

/* ---- Entregas ---- */
VISTAS.entregas = () => {
  const f = F.entregas;
  const l = D.entregas.filter(e => { const s = sesionDe(e.ID_Sesion), a = alumno(e.ID_Alumno); return s && a && (!f.estado || e.Estado === f.estado) && (!f.grupo || a.Grupo === f.grupo) && (!f.modulo || s.Modulo === f.modulo); }).sort((a, b) => a.Fecha_Entrega < b.Fecha_Entrega ? -1 : 1);
  return h`${cabeza('Entregas', h`<a class="boton" href="${D.carpeta}" target="_blank" rel="noopener">Abrir carpeta de Drive</a>`)}
    <div class="filtros">${filtro('entregas', 'estado', 'Estado', Object.entries(ESTADO), 'Todos')}${filtro('entregas', 'grupo', 'Grupo', grupos(), 'Todos')}${filtro('entregas', 'modulo', 'Módulo', modulos(), 'Todos')}</div>
    ${l.length ? h`<ul class="lista">${l.map(e => { const s = sesionDe(e.ID_Sesion); return h`<li><button class="renglon" data-a="calificar" data-id="${e.ID_Alumno}" data-s="${e.ID_Sesion}"><span class="crece"><strong>${e.Alumno}</strong><small>${s.Modulo}, ${s.Titulo}${e.Fecha_Entrega ? ' · ' + fecha(e.Fecha_Entrega, true) : ''}${e.Archivos ? ` · ${e.Archivos} archivo${e.Archivos > 1 ? 's' : ''}` : ''}</small></span>${si(e.Tardia) && etiqueta('alerta', 'Tardía')}${etiqueta(TONO[e.Estado], e.Estado === 'Calificada' ? nota(e.Calificacion) : ESTADO[e.Estado])}</button></li>`; })}</ul>` : h`<p class="vacio">${f.estado === 'Entregada' ? 'No hay entregas por calificar.' : 'No hay entregas con estos filtros.'}</p>`}`;
};

/* ---- Asistencia ---- */
const ESTADOS = [['Presente', 'P'], ['Retardo', 'R'], ['Falta', 'F'], ['Justificada', 'J']];
/** Alumnos del grupo que cursan el módulo de la sesión, y quienes ya tienen registro en ella. */
function listaAsistencia() {
  const f = F.asistencia, s = sesionDe(f.sesion);
  return s ? D.alumnos.filter(a => activo(a) && a.Grupo === f.grupo && (a.Modulo_Actual === s.Modulo || D.asistencias.some(x => x.ID_Alumno === a.ID_Alumno && x.ID_Sesion === f.sesion))).sort(porApellido) : [];
}
function cargaMarcas() {
  const f = F.asistencia, s = sesionDe(f.sesion);
  f.marcas = {}; f.antes = {};
  const deGrupo = D.asistencias.filter(x => { const a = alumno(x.ID_Alumno); return x.ID_Sesion === f.sesion && a && a.Grupo === f.grupo; });
  deGrupo.forEach(x => { f.marcas[x.ID_Alumno] = f.antes[x.ID_Alumno] = x.Estado; });
  const actuales = deGrupo.filter(x => alumno(x.ID_Alumno).Modulo_Actual === s.Modulo), base = actuales.length ? actuales : grupoDe(f.grupo) && grupoDe(f.grupo).Modulo_Actual === s.Modulo ? [] : deGrupo;
  f.fecha = f.fechaAntes = base.map(x => x.Fecha.slice(0, 10)).sort().pop() || D.hoy.slice(0, 10);
  f.sucio = false;
}
/** Solo se envía lo que cambió: así no se alteran registros de una vuelta anterior del módulo. */
function cambiosAsistencia() {
  const f = F.asistencia, s = sesionDe(f.sesion);
  return listaAsistencia().filter(a => (f.marcas[a.ID_Alumno] || '') !== (f.antes[a.ID_Alumno] || '') || (f.fecha !== f.fechaAntes && f.marcas[a.ID_Alumno] && a.Modulo_Actual === s.Modulo)).map(a => ({ idAlumno: a.ID_Alumno, estado: f.marcas[a.ID_Alumno] || '' }));
}
VISTAS.asistencia = () => {
  const f = F.asistencia;
  if (!grupoDe(f.grupo)) { f.grupo = grupos()[0] || ''; f.sesion = ''; }
  if (!f.grupo) return h`${cabeza('Asistencia')}<p class="vacio">Registre un grupo para pasar lista. <a href="#/grupos">Ir a Grupos</a></p>`;
  if (!sesionDe(f.sesion)) {
    const l = sesionesDe(grupoDe(f.grupo).Modulo_Actual), s = [...l].reverse().find(x => abierta(f.grupo, x.ID_Sesion)) || l[0] || D.sesiones[0];
    f.sesion = s ? s.ID_Sesion : ''; f.marcas = null;
  }
  if (!f.sesion) return h`${cabeza('Asistencia')}<p class="vacio">Aún no hay sesiones registradas.</p>`;
  if (!f.marcas) cargaMarcas();
  const l = listaAsistencia();
  return h`${cabeza('Asistencia', h`<button class="boton" data-a="todosPresentes">Todos presentes</button><button class="boton principal" data-a="guardarAsistencia">Guardar lista</button>`)}
    <div class="filtros">${filtro('asistencia', 'grupo', 'Grupo', grupos())}<label class="filtro crece">Sesión<select data-f="asistencia.sesion">${D.modulos.map(m => h`<optgroup label="${m.Modulo}">${opciones(sesionesDe(m.Modulo).map(s => [s.ID_Sesion, `${s.Numero}. ${s.Titulo}`]), f.sesion)}</optgroup>`)}</select></label><label class="filtro">Fecha<input type="date" data-f="asistencia.fecha" value="${f.fecha}"></label></div>
    ${l.length ? h`<ul class="lista">${l.map(a => h`<li class="renglon"><span class="crece"><strong>${a.Apellido_Paterno} ${a.Apellido_Materno}, ${a.Nombre}</strong><small>${nivelValido(a) ? conNivel(a.Nivel) : 'Nivel por definir'}</small></span><span class="marcas" role="group" aria-label="Asistencia de ${nombre(a)}">${ESTADOS.map(([e, c]) => h`<button data-a="marcar" data-id="${a.ID_Alumno}" data-e="${e}" aria-pressed="${f.marcas[a.ID_Alumno] === e}" aria-label="${e}" title="${e}">${c}</button>`)}</span></li>`)}</ul><p class="tenue chico">P: presente. R: retardo. F: falta. J: justificada. Presione de nuevo una marca para retirarla.</p>` : h`<p class="vacio">Ningún alumno de este grupo cursa el módulo de esta sesión.</p>`}`;
};

/* ---- Calificaciones ---- */
/** Quienes cursan o ya cursaron el módulo, o tienen alguna nota en él. */
const conModulo = (l, m) => l.filter(a => a.Modulo_Actual === m || a.Modulo_Actual === CONCLUIDO || cursados(a).includes(m) || (D.calificaciones[a.ID_Alumno].modulos[m] || {}).final != null);
VISTAS.notas = () => {
  const f = F.notas;
  if (!modulos().includes(f.modulo)) f.modulo = modulos()[0] || '';
  const ses = sesionesDe(f.modulo), todos = D.alumnos.filter(a => activo(a) && (!f.grupo || a.Grupo === f.grupo)), l = conModulo(todos, f.modulo).sort(porApellido);
  return h`${cabeza('Calificaciones', h`<button class="boton" data-a="exportar">Exportar a CSV</button>`)}
    <div class="filtros">${filtro('notas', 'modulo', 'Módulo', modulos())}${filtro('notas', 'grupo', 'Grupo', grupos(), 'Todos')}</div>
    <p class="tenue chico">Presione una casilla para calificar, aunque el alumno haya entregado en papel. Final = actividades ${D.config.Peso_Actividades}%, proyecto ${D.config.Peso_Proyecto}%, evaluación ${D.config.Peso_Evaluacion}%, asistencia ${D.config.Peso_Asistencia}%.</p>
    ${l.length ? h`<div class="tabla-caja"><table class="notas"><thead><tr><th>Alumno</th>${ses.map(s => h`<th>${s.Tipo === 'Cierre' ? 'Proyecto' : 'Sesión ' + s.Numero}</th>`)}<th>Evaluación</th><th>Asistencia</th><th>Final</th></tr></thead><tbody>${l.map(a => {
      const c = D.calificaciones[a.ID_Alumno].modulos[f.modulo];
      return h`<tr><td>${a.Apellido_Paterno} ${a.Apellido_Materno}, ${a.Nombre}</td>${ses.map(s => { const e = entregaDe(a.ID_Alumno, s.ID_Sesion); return h`<td><button class="celda ${e && e.Estado === 'Entregada' ? 'espera-nota' : ''}" data-a="calificar" data-id="${a.ID_Alumno}" data-s="${s.ID_Sesion}" aria-label="Calificar ${s.Titulo} de ${nombre(a)}">${e && e.Estado === 'Calificada' ? nota(e.Calificacion) : e && e.Estado !== 'Borrador' ? ESTADO[e.Estado] : '–'}</button></td>`; })}
        <td><button class="celda" data-a="evaluacion" data-m="${f.modulo}" data-id="${a.ID_Alumno}" aria-label="Evaluación final de ${nombre(a)}">${nota(c.evaluacion)}</button></td><td>${nota(c.asistencia)}</td><td><b class="${c.final != null && c.final < minima() ? 'baja' : ''}">${nota(c.final)}</b>${c.final != null && c.parcial && h` <small class="tenue">parcial</small>`}</td></tr>`;
    })}</tbody></table></div>` : h`<p class="vacio">Ningún alumno cursa o ha cursado este módulo.</p>`}${todos.length > l.length && h`<p class="tenue chico">No se muestran ${todos.length - l.length} alumnos que aún no cursan este módulo.</p>`}`;
};

/* ---- Avisos, catálogos y ajustes ---- */
VISTAS.avisos = () => h`${cabeza('Avisos', h`<button class="boton principal" data-a="editar" data-t="Avisos">${icono('mas')}Publicar aviso</button>`)}
  ${D.avisos.length ? h`<ul class="lista">${[...D.avisos].reverse().map(a => h`<li><button class="renglon" data-a="editar" data-t="Avisos" data-id="${a.ID_Aviso}"><span class="crece"><strong>${a.Titulo}</strong><small>${a.Grupo ? 'Grupo ' + a.Grupo : 'Todos los grupos'} · ${fecha(a.Fecha)}</small></span>${si(a.Activo) ? etiqueta('bien', 'Visible') : etiqueta('neutro', 'Oculto')}</button></li>`)}</ul>` : h`<p class="vacio">Aún no hay avisos. Los que publique aparecerán en el inicio de sus alumnos.</p>`}`;

VISTAS.catalogos = () => h`${cabeza('Catálogos')}<div class="rejilla">${[['Modulos', 'Módulos', 'Modulo', 'ID_Modulo', D.modulos], ['Niveles', 'Niveles', 'Nivel', 'ID_Nivel', D.niveles]].map(([t, n, c, id, l]) => h`<section class="tarjeta"><div class="fila-t"><h2>${n}</h2><button class="boton" data-a="editar" data-t="${t}">Agregar</button></div>
  ${l.length ? h`<ul class="lista plana">${l.map(r => h`<li><button class="renglon" data-a="editar" data-t="${t}" data-id="${r[id]}"><span class="crece"><strong>${r[c]}</strong>${r.Asignaturas && r.Asignaturas !== r[c] && h`<small>${r.Asignaturas}</small>`}</span></button></li>`)}</ul>` : h`<p class="vacio">Sin registros.</p>`}</section>`)}</div>`;

VISTAS.ajustes = () => {
  const c = D.config, num = (k, t, ayuda, paso = 1) => h`<label>${t}<input type="number" name="${k}" value="${c[k]}" min="0" step="${paso}" required>${ayuda && h`<small class="tenue">${ayuda}</small>`}</label>`;
  return h`${cabeza('Ajustes', h`<span class="tenue chico version">Akademix ${VERSION}</span><a class="boton" href="${D.hoja}" target="_blank" rel="noopener">Abrir hoja de cálculo</a>`)}<div class="rejilla">
    <form class="tarjeta formulario" id="f-config"><h2>Criterios de evaluación</h2><div class="dos">${num('Peso_Actividades', 'Actividades (%)')}${num('Peso_Proyecto', 'Proyecto integrador (%)')}${num('Peso_Evaluacion', 'Evaluación final (%)')}${num('Peso_Asistencia', 'Asistencia (%)')}${num('Minima_Aprobatoria', 'Calificación de alerta', 'Solo señala a quién apoyar', 0.1)}${num('Valor_Retardo', 'Valor de un retardo', 'De 0 a 1 asistencia', 0.1)}</div>
      <label class="casilla"><input type="checkbox" name="Acepta_Tardias" ${si(c.Acepta_Tardias) ? new Html('checked') : ''}> Aceptar entregas después de la fecha límite</label><button class="boton principal">Guardar criterios</button></form>
    <form class="tarjeta formulario" id="f-clave"><h2>Acceso de administrador</h2><label>Usuario<input name="usuario" value="${D.usuario}" autocomplete="username" required></label><label>Contraseña actual<input type="password" name="actual" autocomplete="current-password" required></label><label>Contraseña nueva<input type="password" name="nueva" autocomplete="new-password" minlength="10" required><small class="tenue">Al menos 10 caracteres</small></label><label>Repita la contraseña nueva<input type="password" name="otra" autocomplete="new-password" required></label><button class="boton principal">Cambiar acceso</button></form>
    <section class="tarjeta ancho-total"><div class="fila-t"><h2>Bitácora</h2><button class="boton" data-a="bitacora">Consultar</button></div><div id="bitacora"><p class="tenue chico">Últimos 150 movimientos: accesos, cambios y calificaciones.</p></div></section></div>`;
};

/* ---- Diálogos ---- */
function dialogo(contenido, clase = '') {
  const d = document.createElement('dialog');
  d.className = clase; pon(d, contenido); document.body.append(d);
  d.addEventListener('close', () => { const z = $('#mensajes', d); if (z) document.body.append(z); d.remove(); });
  d.addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) d.close(); });
  d.showModal();
  return d;
}
const pieDialogo = (texto, extra) => h`<footer>${extra}<span class="crece"></span><button type="button" class="boton" data-cerrar>Cancelar</button><button class="boton principal">${texto}</button></footer>`;
const tituloDialogo = t => h`<header><h2>${t}</h2><button type="button" class="boton-icono" data-cerrar aria-label="Cerrar">${icono('equis')}</button></header>`;

const enBaja = r => !!r && 'Activo' in r && 'ID_Alumno' in r && !activo(r);
const FORMAS = {
  Alumnos: { id: 'ID_Alumno', uno: 'alumno', nom: nombre, campos: r => [['Nombre', 'Nombre(s)', 'texto', 1], ['Apellido_Paterno', 'Apellido paterno', 'texto', 1], ['Apellido_Materno', 'Apellido materno', 'texto'], ...(enBaja(r) ? [] : [['Grupo', 'Grupo', grupos()]]), ['Nivel', 'Nivel', niveles(), 0, 'Módulos ya cursados más uno.', 'Por definir'], ...(enBaja(r) ? [] : [['Modulo_Actual', 'Módulo actual', [...modulos(), CONCLUIDO], 0, 'Al elegir el grupo se propone el módulo que este cursa.']]), ['Modulos_Cursados', 'Módulos ya cursados (se marcan según el nivel)', 'varios']], borra: 'También se eliminarán sus entregas, archivos, asistencias y evaluaciones.' },
  Sesiones: { id: 'ID_Sesion', uno: 'sesión', fem: 1, clase: 'grande', nom: s => s.Titulo, campos: () => [['Modulo', 'Módulo', modulos(), 1], ['Numero', 'Número de sesión', 'numero', 1], ['Titulo', 'Título', 'texto', 1], ['Asignatura', 'Asignatura', 'texto'], ['Tipo', 'Tipo', [['Contenido', 'Contenido'], ['Cierre', 'Cierre: evaluación y proyecto integrador']], 1], ['Objetivo', 'Objetivo', 'area'], ['Contenido', 'Contenido a estudiar', 'areaG', 0, 'Los enlaces que pegue aquí se podrán abrir.'], ['Actividad', 'Actividad por entregar', 'area', 0, 'Si la deja vacía, la sesión no pedirá entrega.']], borra: 'También se eliminarán las entregas y asistencias de esta sesión.' },
  Modulos: { id: 'ID_Modulo', uno: 'módulo', nom: m => m.Modulo, campos: () => [['Modulo', 'Nombre', 'texto', 1], ['Asignaturas', 'Asignaturas, separadas por coma', 'texto'], ['Minutos_Evaluacion', 'Minutos para la evaluación en línea', 'minutos', 0, 'Vacío: sin límite de tiempo.']] },
  Preguntas: { id: 'ID_Pregunta', uno: 'pregunta', fem: 1, clase: 'grande', nom: q => q.Pregunta, campos: () => [['Modulo', 'Módulo', modulos(), 1], ['Correcta', 'Respuesta correcta', ['A', 'B', 'C', 'D'], 1], ['Pregunta', 'Pregunta', 'area', 1], ['Opcion_A', 'Opción A', 'texto', 1], ['Opcion_B', 'Opción B', 'texto', 1], ['Opcion_C', 'Opción C', 'texto'], ['Opcion_D', 'Opción D', 'texto']] },
  Niveles: { id: 'ID_Nivel', uno: 'nivel', nom: n => n.Nivel, campos: () => [['Nivel', 'Nivel', 'texto', 1]] },
  Grupos: { id: 'ID_Grupo', uno: 'grupo', nom: g => g.Grupo, campos: () => [['Grupo', 'Grupo', 'texto', 1]] },
  Avisos: { id: 'ID_Aviso', uno: 'aviso', nom: a => a.Titulo, campos: () => [['Titulo', 'Título', 'texto', 1], ['Mensaje', 'Mensaje', 'area'], ['Grupo', 'Dirigido a', grupos(), 0, '', 'Todos los grupos'], ['Activo', 'Visible para los alumnos', 'si']] }
};
const filasDe = t => D[t.toLowerCase()];

function campo([k, t, tipo, req, ayuda, vacio], v) {
  const r = req ? new Html('required') : '';
  if (tipo === 'si') return h`<label class="casilla"><input type="checkbox" name="${k}" ${si(v) ? new Html('checked') : ''}> ${t}</label>`;
  if (tipo === 'varios') return h`<fieldset class="ancho-total varios"><legend>${t}</legend>${modulos().map(m => h`<label class="casilla"><input type="checkbox" name="${k}" value="${m}" ${v.split('|').map(x => x.trim()).includes(m) ? new Html('checked') : ''}> ${m}</label>`)}</fieldset>`;
  const c = Array.isArray(tipo) ? h`<select name="${k}" ${r}>${opciones(tipo, v, req ? null : vacio || 'Sin asignar')}</select>`
    : tipo === 'area' || tipo === 'areaG' ? h`<textarea name="${k}" rows="${tipo === 'area' ? 4 : 10}" ${r}>${v}</textarea>`
      : h`<input name="${k}" value="${v}" type="${{ numero: 'number', minutos: 'number' }[tipo] || 'text'}" ${tipo === 'numero' ? new Html('min="1" max="99"') : tipo === 'minutos' ? new Html('min="0" max="300"') : ''} ${r}>`;
  return h`<label class="${/^area/.test(tipo) ? 'ancho-total' : ''}">${t}${c}${ayuda && h`<small class="tenue">${ayuda}</small>`}</label>`;
}

function editar(t, id) {
  const f = FORMAS[t], r = id ? filasDe(t).find(x => x[f.id] === id) : null;
  const def = { Activo: 'SI', Tipo: 'Contenido', Numero: 1, Modulo: t === 'Preguntas' ? F.evaluaciones.modulo : '' };
  const val = k => { let v = r ? r[k] : def[k] || ''; if (t === 'Alumnos' && k === 'Nivel') v = r && nivelValido(r) ? niveles()[nivelNum(r.Nivel) - 1] : ''; if (r && k === 'Activo' && v === '') v = 'SI'; return v; };
  const d = dialogo(h`<form class="formulario">${tituloDialogo(r ? `Editar ${f.uno}` : `${f.fem ? 'Nueva' : 'Nuevo'} ${f.uno}`)}<div class="cuerpo dos">${f.campos(r).map(c => campo(c, val(c[0])))}
    ${t === 'Modulos' && !r && h`<label class="casilla ancho-total"><input type="checkbox" name="conSesiones" checked> Crear sus 4 sesiones</label>`}
    ${t === 'Sesiones' && r && h`<div class="ancho-total" id="materiales"></div>`}</div>
    ${pieDialogo('Guardar', r && h`<button type="button" class="boton peligro" id="borrar">Eliminar</button>`)}</form>`, f.clase);
  const form = $('form', d);
  if (t === 'Sesiones' && r) materiales(d, id);
  const casillas = () => $$('input[name="Modulos_Cursados"]', form);
  // Con un módulo inconcluso o en baja, el recorrido no sigue el orden: mandan las casillas.
  const fijo = t === 'Alumnos' && !!r && (enBaja(r) || inconclusos(r).length > 0);
  if (fijo) form.Nivel.disabled = true;
  const deduce = ev => {
    const m = form.Modulo_Actual.value, n = nivelNum(form.Nivel.value), fin = m === CONCLUIDO;
    if (fin) form.Nivel.value = niveles()[modulos().length - 1];
    const marcados = casillas().filter(x => x.checked).map(x => x.value);
    // Al cambiar de grupo o módulo se respeta lo ya cursado; al cambiar el nivel se deduce de nuevo.
    const conserva = fijo || (r && marcados.length > 0 && !marcados.includes(m) && !(ev && ev.target === form.Nivel));
    if (fin || (n && !conserva)) { const l = fin ? modulos() : anteriores(m, n); casillas().forEach(x => { x.checked = l.includes(x.value); }); }
  };
  if (t === 'Alumnos') {
    form.Nivel.addEventListener('change', deduce); if (form.Modulo_Actual) form.Modulo_Actual.addEventListener('change', deduce);
    casillas().forEach(x => x.addEventListener('change', () => {
      if (form.Modulo_Actual && x.value === form.Modulo_Actual.value) x.checked = false;
      form.Nivel.value = niveles()[Math.min(casillas().filter(y => y.checked).length, modulos().length - 1)];
    }));
  }
  if (t === 'Alumnos' && form.Grupo) form.Grupo.addEventListener('change', () => { const g = grupoDe(form.Grupo.value); if (g && form.Modulo_Actual.value !== CONCLUIDO) form.Modulo_Actual.value = g.Modulo_Actual; deduce(); });
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const reg = {};
    f.campos(r).forEach(([k, , tipo]) => { reg[k] = tipo === 'si' ? (form[k].checked ? 'SI' : 'NO') : tipo === 'varios' ? $$(`input[name="${k}"]:checked`, form).map(x => x.value).join(' | ') : form[k].value; });
    await ocupado($('footer .principal', form), 'Guardando…', async () => {
      try { await cambia('adm.guardar', { tabla: t, id: id || '', registro: reg, conSesiones: !!(form.conSesiones && form.conSesiones.checked) }, 'Cambios guardados'); d.close(); } catch (e) { mensaje(e.message, 'mal'); }
    });
  });
  if (r) $('#borrar', d).addEventListener('click', async ev => {
    if (!confirm(`¿Eliminar "${f.nom(r)}"? ${f.borra || ''} Esta acción no se puede deshacer.`)) return;
    await ocupado(ev.target, 'Eliminando…', async () => { try { await cambia('adm.eliminar', { tabla: t, id }, 'Registro eliminado'); F.alumnos.sel.delete(id); d.close(); } catch (e) { mensaje(e.message, 'mal'); } });
  });
}

function materiales(d, id) {
  const z = $('#materiales', d), l = sesionDe(id).Material;
  pon(z, h`<h3>Material en PDF</h3>${l.length > 0 && h`<ul class="archivos">${l.map((m, i) => h`<li><button type="button" class="archivo" data-ver="${i}">${icono('archivo')}<span class="crece">${m.nombre}<small>${peso(m.tam)}</small></span></button><button type="button" class="boton-icono" data-quita="${i}" aria-label="Quitar ${m.nombre}">${icono('equis')}</button></li>`)}</ul>`}
    ${l.length < 5 && h`<label class="boton subir">${icono('sube')}<span>Subir PDF</span><input type="file" class="oculto" accept=".pdf,application/pdf"></label>`}<p class="tenue chico">El material se guarda en cuanto se sube.</p>`);
  const inp = $('input', z);
  if (inp) inp.onchange = async () => {
    const a = inp.files[0]; if (!a) return;
    try { revisaArchivo(a, ['pdf']); inp.disabled = true; $('.subir', z).classList.add('espera'); $('.subir span', z).textContent = 'Subiendo…'; await cambia('adm.subirMaterial', { idSesion: id, nombre: a.name, base64: await aBase64(a) }, 'Material agregado', 180000); }
    catch (e) { mensaje(e.message, 'mal'); }
    if (D && d.isConnected) materiales(d, id);
  };
  $$('[data-ver]', z).forEach(b => b.onclick = () => { const m = l[b.dataset.ver]; if (m.url) { if (/^https?:/i.test(m.url)) open(m.url, '_blank', 'noopener'); } else bajar(b, { tipo: 'material', idSesion: id, idArchivo: m.id }); });
  $$('[data-quita]', z).forEach(b => b.onclick = async () => {
    if (!confirm('¿Quitar este material?')) return;
    b.disabled = true;
    try { await cambia('adm.quitarMaterial', { idSesion: id, indice: +b.dataset.quita, idArchivo: l[b.dataset.quita].id }, 'Material retirado'); } catch (e) { mensaje(e.message, 'mal'); }
    if (D && d.isConnected) materiales(d, id);
  });
}
async function bajar(b, datos) { b.disabled = true; b.classList.add('espera'); try { descargaBase64(await pide('adm.descargar', datos, 120000)); } catch (e) { mensaje(e.message, 'mal'); } b.disabled = false; b.classList.remove('espera'); }

async function calificar(idAlumno, idSesion, boton) {
  let e = null;
  if (entregaDe(idAlumno, idSesion)) {
    boton.classList.add('espera');
    try { e = await pide('adm.entrega', { idAlumno, idSesion }); } catch (x) { mensaje(x.message, 'mal'); return; } finally { boton.classList.remove('espera'); }
  }
  const a = alumno(idAlumno), s = sesionDe(idSesion);
  const d = dialogo(h`<form class="formulario">${tituloDialogo(nombre(a))}<div class="cuerpo"><p class="tenue">${s.Modulo}, ${s.Titulo}${e && e.Fecha_Entrega ? ` · Entregada: ${fecha(e.Fecha_Entrega, true)}` : ''} ${e && si(e.Tardia) && etiqueta('alerta', 'Tardía')}</p>
    ${s.Actividad && h`<details><summary>Ver la actividad solicitada</summary>${parrafos(s.Actividad)}</details>`}
    ${e && e.Texto ? h`<div class="respuesta">${parrafos(e.Texto)}</div>` : ''}${e && e.Archivos.length > 0 && h`<ul class="archivos">${e.Archivos.map(f => h`<li><button type="button" class="archivo" data-ver="${f.id}">${icono('archivo')}<span class="crece">${f.nombre}<small>${peso(f.tam)}</small></span>${icono('baja')}</button></li>`)}</ul>`}
    ${(!e || (!e.Texto && !e.Archivos.length)) && h`<p class="vacio">Sin entrega en la plataforma. Puede calificar de todos modos.</p>`}${e && e.Estado === 'Borrador' && h`<p class="nota-aviso">El alumno aún no presiona «Entregar»; este archivo es un borrador.</p>`}
    <label>Calificación (0 a 10)<input type="number" name="cal" min="0" max="10" step="0.1" inputmode="decimal" value="${e ? e.Calificacion : ''}"></label><label>Comentarios para el alumno<textarea name="retro" rows="4">${e ? e.Retroalimentacion : ''}</textarea></label></div>
    ${pieDialogo('Guardar calificación', e && h`<button type="button" class="boton" id="devolver">Devolver para corregir</button>`)}</form>`, 'grande');
  const f = $('form', d);
  const envia = (b, devolver) => ocupado(b, 'Guardando…', async () => { try { await cambia('adm.calificar', { idAlumno, idSesion, calificacion: f.cal.value, retro: f.retro.value, devolver }, devolver ? 'Actividad devuelta' : 'Calificación guardada'); d.close(); } catch (x) { mensaje(x.message, 'mal'); } });
  f.addEventListener('submit', ev => { ev.preventDefault(); envia($('footer .principal', f), false); });
  if ($('#devolver', d)) $('#devolver', d).onclick = ev => { if (!f.retro.value.trim()) { mensaje('Escriba en los comentarios qué debe corregir.', 'mal'); f.retro.focus(); return; } envia(ev.target, true); };
  $$('[data-ver]', d).forEach(b => b.onclick = () => bajar(b, { tipo: 'entrega', idAlumno, idSesion, idArchivo: b.dataset.ver }));
}

function evaluacion(id, m) {
  const e = D.evaluaciones.find(x => x.ID_Alumno === id && x.Modulo === m), it = D.intentos.find(x => x.ID_Alumno === id && x.Modulo === m);
  const d = dialogo(h`<form class="formulario">${tituloDialogo(nombre(alumno(id)))}<div class="cuerpo"><p class="tenue">Evaluación final, ${m}</p>${it && h`<p class="nota-aviso">${it.Estado === 'En curso' ? `Inició la evaluación en línea el ${fecha(it.Inicio, true)} y aún no la envía.` : `En línea: ${it.Aciertos} de ${it.Total} aciertos, calificación ${nota(it.Calificacion)}.${it.Estado === 'Fuera de tiempo' ? ' La envió fuera de tiempo: si decide aceptarla, capture la nota aquí.' : ''}`}</p>`}<label>Calificación (0 a 10)<input type="number" name="cal" min="0" max="10" step="0.1" value="${e ? e.Calificacion : ''}"><small class="tenue">Déjela vacía para retirarla.</small></label><label>Observaciones<textarea name="obs" rows="3">${e ? e.Observaciones : ''}</textarea><small class="tenue">Solo usted puede verlas.</small></label></div>${pieDialogo('Guardar', it && h`<button type="button" class="boton" id="reintento">Permitir otro intento</button>`)}</form>`);
  const f = $('form', d);
  if (it) $('#reintento', d).onclick = async ev => {
    if (!confirm('Se borrarán el intento y la calificación de esta evaluación. ¿Desea continuar?')) return;
    await ocupado(ev.target, 'Borrando…', async () => { try { await cambia('adm.reintento', { idAlumno: id, modulo: m }, 'El alumno puede responder de nuevo'); d.close(); } catch (x) { mensaje(x.message, 'mal'); } });
  };
  f.addEventListener('submit', async ev => { ev.preventDefault(); await ocupado($('footer .principal', f), 'Guardando…', async () => { try { await cambia('adm.evaluacion', { idAlumno: id, modulo: m, calificacion: f.cal.value, observaciones: f.obs.value }, 'Evaluación guardada'); d.close(); } catch (x) { mensaje(x.message, 'mal'); } }); });
}

function ficha(id) {
  const a = alumno(id), c = D.calificaciones[id], asi = D.asistencias.filter(x => x.ID_Alumno === id);
  const d = dialogo(h`<div>${tituloDialogo(nombre(a))}<div class="cuerpo"><p class="tenue">${[nivelValido(a) ? conNivel(a.Nivel) : 'Nivel por definir', a.Grupo && 'Grupo ' + a.Grupo, a.Modulo_Actual].filter(Boolean).join(' · ')}</p><p>Módulos cursados: ${cursados(a).join(', ') || 'ninguno todavía'}.</p>${inconclusos(a).length > 0 && h`<p class="nota-aviso">${!activo(a) ? 'En baja. ' : ''}${repite(a) ? `Cursa de nuevo ${a.Modulo_Actual}, que antes no concluyó.` : `Inició y no concluyó: ${inconclusos(a).join(', ')}. Deberá cursarlo de nuevo.`}</p>`}${!activo(a) && !inconclusos(a).length && h`<p class="nota-aviso">En baja.</p>`}
    <div class="cifras"><div class="cifra"><b>${nota(c.promedio)}</b><span>Promedio</span></div><div class="cifra"><b>${c.asistencia == null ? '–' : c.asistencia + '%'}</b><span>Asistencia</span></div><div class="cifra"><b>${D.entregas.filter(e => e.ID_Alumno === id && ['Entregada', 'Calificada'].includes(e.Estado)).length}</b><span>Entregas</span></div></div>
    <h3>Por módulo</h3>${D.modulos.map(m => barra(m.Modulo, c.modulos[m.Modulo].final, 10, c.modulos[m.Modulo].inconcluso ? 'No concluido' : nota(c.modulos[m.Modulo].final)))}
    ${D.historial.some(x => x.ID_Alumno === id) && h`<h3>Historial</h3><ul class="lista plana">${D.historial.filter(x => x.ID_Alumno === id).reverse().map(x => h`<li class="renglon"><span class="crece"><strong>${x.Evento}${x.Modulo ? ': ' + x.Modulo : ''}</strong><small>${[fecha(x.Fecha), x.Grupo && 'Grupo ' + x.Grupo, x.Detalle].filter(Boolean).join(' · ')}</small></span></li>`)}</ul>`}
    <h3>Asistencia</h3>${asi.length ? h`<ul class="lista plana">${asi.map(x => { const s = sesionDe(x.ID_Sesion); return h`<li class="renglon"><span class="crece">${fecha(x.Fecha)}<small>${s ? s.Modulo + ', ' + s.Titulo : ''}</small></span>${x.Estado}</li>`; })}</ul>` : h`<p class="vacio">Sin registros.</p>`}
    <h3>Acceso</h3><p>Token: <code>${a.Token}</code></p></div><footer><button class="boton" id="renovar">Generar token nuevo</button>${a.Modulo_Actual !== CONCLUIDO && h`<button class="boton ${activo(a) ? 'peligro' : ''}" id="situacion">${activo(a) ? 'Registrar baja' : 'Reincorporar'}</button>`}<span class="crece"></span><button class="boton principal" data-cerrar>Cerrar</button></footer></div>`, 'grande');
  if ($('#situacion', d)) $('#situacion', d).onclick = () => { d.close(); (activo(a) ? baja : reingreso)(a); };
  $('#renovar', d).onclick = async ev => {
    if (!confirm('El token actual dejará de funcionar y se cerrará la sesión del alumno. ¿Desea continuar?')) return;
    await ocupado(ev.target, 'Generando…', async () => { try { await cambia('adm.token', { id }, 'Token renovado'); d.close(); ficha(id); } catch (x) { mensaje(x.message, 'mal'); } });
  };
}

function baja(a) {
  const m = modulos().includes(a.Modulo_Actual) ? a.Modulo_Actual : '', l = asistenciaActual(a);
  const d = dialogo(h`<form class="formulario">${tituloDialogo('Registrar baja')}<div class="cuerpo"><p><strong>${nombre(a)}</strong>${m && h`<br><span class="tenue">${m}. Asistencia registrada: ${l.filter(x => x.Estado === 'Presente' || x.Estado === 'Retardo').length} de ${l.length} sesiones.</span>`}</p>
    ${m && h`<fieldset class="varios"><legend>¿Concluyó el módulo que cursaba?</legend><label class="casilla"><input type="radio" name="fin" value="" checked> No. Deberá cursarlo de nuevo si regresa</label><label class="casilla"><input type="radio" name="fin" value="1"> Sí. Se registra como cursado</label></fieldset>`}
    <label>Motivo o nota (opcional)<textarea name="motivo" rows="2" maxlength="500"></textarea></label><p class="tenue chico">El alumno no podrá ingresar, dejará de aparecer en las listas y conservará su nivel. Su información no se borra y podrá reincorporarlo.</p></div>${pieDialogo('Registrar baja')}</form>`);
  const f = $('form', d);
  f.addEventListener('submit', async ev => { ev.preventDefault(); await ocupado($('footer .principal', f), 'Guardando…', async () => { try { await cambia('adm.baja', { id: a.ID_Alumno, concluyo: !!f.fin && f.fin.value === '1', motivo: f.motivo.value }, 'Baja registrada'); F.alumnos.sel.delete(a.ID_Alumno); d.close(); } catch (x) { mensaje(x.message, 'mal'); } }); });
}

function reingreso(a) {
  const pend = [...inconclusos(a), ...(modulos().includes(a.Modulo_Actual) && !cursados(a).includes(a.Modulo_Actual) ? [a.Modulo_Actual] : [])];
  const que = g => pend.includes(g.Modulo_Actual) ? 'no lo concluyó, lo repetirá' : cursados(a).includes(g.Modulo_Actual) ? 'ya lo cursó' : 'le falta cursarlo';
  const orden = g => pend.includes(g.Modulo_Actual) ? 0 : cursados(a).includes(g.Modulo_Actual) ? 2 : 1;
  const l = D.grupos.filter(g => g.Modulo_Actual).sort((x, y) => orden(x) - orden(y));
  if (!l.length) return mensaje('Asigne primero un módulo a algún grupo.', 'mal');
  const d = dialogo(h`<form class="formulario">${tituloDialogo('Reincorporar alumno')}<div class="cuerpo"><p><strong>${nombre(a)}</strong><br><span class="tenue">Módulos cursados: ${cursados(a).join(', ') || 'ninguno'}.${pend.length > 0 && ` No concluyó: ${pend.join(', ')}.`}</span></p>
    <label>Grupo al que ingresa<select name="grupo">${opciones(l.map(g => [g.ID_Grupo, `${g.Grupo}: ${g.Modulo_Actual} (${que(g)})`]))}</select></label>
    <label class="casilla" id="anular"><input type="checkbox" name="anular"> La baja fue un error: continuar donde se quedó</label>
    <p class="tenue chico" id="nota-reingreso">El módulo que no concluyó lo repetirá desde cero cuando su grupo lo curse. Las entregas, asistencias y notas de ese intento se guardan en la hoja Archivo.</p></div>${pieDialogo('Reincorporar')}</form>`);
  const f = $('form', d);
  const revisa = () => { const g = D.grupos.find(x => x.ID_Grupo === f.grupo.value), ok = g.Grupo === a.Grupo && pend.includes(g.Modulo_Actual); $('#anular', d).hidden = !ok; if (!ok) f.anular.checked = false; $('#nota-reingreso', d).hidden = f.anular.checked || !pend.length; };
  f.addEventListener('change', revisa); revisa();
  f.addEventListener('submit', async ev => { ev.preventDefault(); await ocupado($('footer .principal', f), 'Guardando…', async () => { try { await cambia('adm.reingreso', { id: a.ID_Alumno, idGrupo: f.grupo.value, anular: f.anular.checked }, 'Alumno reincorporado'); d.close(); } catch (x) { mensaje(x.message, 'mal'); } }); });
}

/** Cambio de módulo de un grupo completo (g) o de los alumnos seleccionados (ids). */
function cambiarModulo(g, ids) {
  const quienes = g ? D.alumnos.filter(a => a.Grupo === g.Grupo && activo(a) && a.Modulo_Actual !== CONCLUIDO) : ids.map(alumno).filter(activo);
  const lista = g ? modulos().filter(m => m !== g.Modulo_Actual) : [...modulos(), CONCLUIDO], hayActual = g ? !!g.Modulo_Actual : quienes.some(a => modulos().includes(a.Modulo_Actual));
  const i = g ? modulos().indexOf(g.Modulo_Actual) : -1;
  const d = dialogo(h`<form class="formulario">${tituloDialogo(g ? `Módulo del grupo ${g.Grupo}` : 'Cambiar de módulo')}<div class="cuerpo">
    <label>Módulo que inicia<select name="modulo">${opciones(lista, i >= 0 ? modulos()[(i + 1) % modulos().length] : '', g && g.Modulo_Actual ? 'Ninguno, por ahora' : null)}</select></label>
    ${hayActual && h`<label class="casilla"><input type="checkbox" name="marcar" checked> Registrar ${g ? `"${g.Modulo_Actual}"` : 'su módulo actual'} como cursado y subir de nivel</label><p class="tenue chico">Quite la marca solo si está corrigiendo un error.</p>`}
    ${g && g.Modulo_Actual && quienes.length > 0 && h`<fieldset class="varios" id="fuera"><legend>¿Alguien no concluyó el módulo?</legend><p class="tenue chico">Quien marque quedará en baja, sin subir de nivel, y deberá cursarlo de nuevo si regresa.</p><div class="lista-corta">${quienes.filter(a => a.Modulo_Actual === g.Modulo_Actual).sort((x, y) => ausente(y) - ausente(x) || porApellido(x, y)).map(a => { const l = asistenciaActual(a), n = l.filter(x => x.Estado === 'Falta').length; return h`<label class="casilla"><input type="checkbox" name="fuera" value="${a.ID_Alumno}"> <span class="crece">${nombre(a)}</span>${n > 0 && etiqueta(ausente(a) ? 'mal' : 'neutro', `Faltas: ${n} de ${l.length}`)}</label>`; })}</div></fieldset>`}
    <p id="efecto" role="status"></p>${g && h`<p class="tenue chico">Las sesiones del módulo que inicia comenzarán inactivas para este grupo.</p>`}</div>${pieDialogo('Cambiar módulo')}</form>`);
  const f = $('form', d);
  const efecto = () => {
    const nuevo = f.modulo.value, marcar = !!(f.marcar && f.marcar.checked);
    const base = a => { const l = cursados(a), n = nivelNum(a.Nivel); return !l.length && n ? anteriores(a.Modulo_Actual, n) : l; };
    const sube = a => marcar && modulos().includes(a.Modulo_Actual) && a.Modulo_Actual !== nuevo && (!g || a.Modulo_Actual === g.Modulo_Actual);
    const zona = $('#fuera', d), fuera = marcar && zona ? $$('input:checked', zona).map(x => x.value) : [];
    if (zona) zona.hidden = !marcar;
    const fin = quienes.filter(a => { if (fuera.includes(a.ID_Alumno)) return false; const l = new Set(base(a)); if (sube(a)) l.add(a.Modulo_Actual); return a.Modulo_Actual !== CONCLUIDO && modulos().every(m => l.has(m)); });
    const rep = quienes.filter(a => !fin.includes(a) && !fuera.includes(a.ID_Alumno) && sube(a) && base(a).includes(nuevo));
    pon($('#efecto', d), h`Alumnos que cambian: <strong>${quienes.length - fuera.length}</strong>.${fuera.length > 0 && h` No concluyeron: <strong>${fuera.length}</strong>.`}${fin.length > 0 && h` Completan el programa: <strong>${fin.map(nombre).join(', ')}</strong>.`}${rep.length > 0 && h` Ya habían cursado ese módulo: <strong>${rep.map(nombre).join(', ')}</strong>.`}`);
  };
  f.addEventListener('change', efecto); efecto();
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    const datos = { modulo: f.modulo.value, marcar: !!(f.marcar && f.marcar.checked) };
    await ocupado($('footer .principal', f), 'Cambiando…', async () => { try { await cambia(g ? 'adm.grupoModulo' : 'adm.avanzar', g ? { ...datos, id: g.ID_Grupo, inconclusos: datos.marcar ? $$('#fuera input:checked', d).map(x => x.value) : [] } : { ...datos, ids }, 'Módulo actualizado'); d.close(); if (!g) { F.alumnos.sel.clear(); dibuja(); } } catch (x) { mensaje(x.message, 'mal'); } });
  });
}

function limite(id) {
  const g = F.sesiones.grupo, p = programa(g, id), s = sesionDe(id);
  let v = p ? p.Fecha_Limite : ''; if (v.length === 10) v += 'T23:59';
  const d = dialogo(h`<form class="formulario">${tituloDialogo('Fecha límite')}<div class="cuerpo"><p class="tenue">Grupo ${g}. ${s.Modulo}, ${s.Titulo}</p><label>Fecha y hora<input type="datetime-local" name="limite" value="${v}"><small class="tenue">Déjela vacía para no fijar un límite.</small></label></div>${pieDialogo('Guardar')}</form>`);
  const f = $('form', d);
  f.addEventListener('submit', async ev => { ev.preventDefault(); await ocupado($('footer .principal', f), 'Guardando…', async () => { try { await programar(id, abierta(g, id), f.limite.value, 'Fecha guardada'); d.close(); } catch (x) { mensaje(x.message, 'mal'); } }); });
}

const COLUMNAS = ['Nombre', 'Apellido_Paterno', 'Apellido_Materno', 'Nivel', 'Grupo'];
function importar() {
  const d = dialogo(h`<form class="formulario">${tituloDialogo('Importar lista')}<div class="cuerpo"><p>Copie las celdas desde Excel o Google Sheets y péguelas aquí, con las columnas en este orden: <strong>Nombre, Apellido paterno, Apellido materno, Nivel, Grupo</strong>.</p><p class="tenue chico">Se generará un token para cada alumno. El nivel es un número del 1 al 4 (módulos ya cursados más uno). Los grupos que no existan se crearán, y cada alumno iniciará en el módulo que curse su grupo.</p><label>Lista<textarea name="lista" rows="9" required></textarea></label><p id="previa" class="tenue" role="status"></p></div>${pieDialogo('Importar')}</form>`, 'grande');
  const f = $('form', d);
  const lee = () => f.lista.value.split('\n').filter(l => l.trim()).map(l => { const c = l.split(l.includes('\t') ? '\t' : ','); return Object.fromEntries(COLUMNAS.map((k, i) => [k, (c[i] || '').trim()])); }).filter(r => !/^nombre/i.test(r.Nombre) || !/apellido/i.test(r.Apellido_Paterno));
  f.lista.oninput = () => { const l = lee(); $('#previa', d).textContent = l.length ? `${l.length} alumnos. Primero: ${nombre(l[0])}${l[0].Grupo ? ', grupo ' + l[0].Grupo : ''}.` : ''; };
  f.addEventListener('submit', async ev => { ev.preventDefault(); const filas = lee(); await ocupado($('footer .principal', f), 'Importando…', async () => { try { await cambia('adm.importar', { filas }, `${filas.length} alumnos importados`, 180000); d.close(); } catch (x) { mensaje(x.message, 'mal'); } }); });
}

const direccion = () => new URL('./', location.href).href;
function credenciales() {
  const l = alumnosFiltrados().filter(a => activo(a) && (!F.alumnos.sel.size || F.alumnos.sel.has(a.ID_Alumno)));
  if (!l.length) return mensaje('No hay alumnos para imprimir.', 'mal');
  let z = $('#impresion'); if (!z) { z = document.createElement('div'); z.id = 'impresion'; document.body.append(z); }
  pon(z, l.map(a => h`<article><h2>Akademix</h2><p><strong>${nombre(a)}</strong><br>${a.Grupo && 'Grupo ' + a.Grupo}</p><p>${direccion()}</p><p class="token">${a.Token}</p><p>Token personal. No lo comparta.</p></article>`));
  print();
}
function exportar() {
  const m = F.notas.modulo, ses = sesionesDe(m);
  const seguro = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const filas = [['Alumno', 'Grupo', ...ses.map(s => s.Tipo === 'Cierre' ? 'Proyecto' : 'Sesión ' + s.Numero), 'Evaluación', 'Asistencia', 'Final', 'Estado'],
    ...conModulo(D.alumnos.filter(a => activo(a) && (!F.notas.grupo || a.Grupo === F.notas.grupo)), m).sort(porApellido).map(a => { const c = D.calificaciones[a.ID_Alumno].modulos[m]; return [nombre(a), a.Grupo, ...ses.map(s => { const e = entregaDe(a.ID_Alumno, s.ID_Sesion); return e && e.Estado === 'Calificada' ? e.Calificacion : ''; }), c.evaluacion, c.asistencia, c.final, c.final == null ? '' : c.parcial ? 'Parcial' : 'Completa']; })];
  descargaBlob(new Blob(['\ufeff' + filas.map(f => f.map(seguro).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `Calificaciones ${m}.csv`);
}

/* ---- Eventos ---- */
const sinGuardar = () => !F.asistencia.sucio || confirm('Hay cambios de asistencia sin guardar. ¿Desea descartarlos?');
const ACCIONES = {
  recargar: () => location.reload(),
  salir: () => { if (sinGuardar()) { F.asistencia.sucio = false; salir(); } },
  actualizar: async b => { if (!sinGuardar()) return; b.classList.add('espera'); try { D = await pide('adm.datos'); F.asistencia.marcas = null; mensaje('Datos actualizados'); dibuja(); } catch (e) { mensaje(e.message, 'mal'); b.classList.remove('espera'); } },
  editar: b => editar(b.dataset.t, b.dataset.id), ficha: b => ficha(b.dataset.id), importar, credenciales, exportar,
  calificar: b => calificar(b.dataset.id, b.dataset.s, b), evaluacion: b => evaluacion(b.dataset.id, b.dataset.m),
  copiar: async b => { const a = alumno(b.dataset.id); try { await navigator.clipboard.writeText(`Hola, ${a.Nombre}. Este es su acceso a Akademix:\n${direccion()}\nToken: ${a.Token}\nEs personal, no lo comparta.`); mensaje('Acceso copiado, listo para enviar'); } catch { mensaje('No fue posible copiar. Seleccione el token manualmente.', 'mal'); } },
  marca: b => { b.checked ? F.alumnos.sel.add(b.dataset.id) : F.alumnos.sel.delete(b.dataset.id); dibuja(); },
  todos: b => { alumnosFiltrados().forEach(a => b.checked ? F.alumnos.sel.add(a.ID_Alumno) : F.alumnos.sel.delete(a.ID_Alumno)); dibuja(); },
  limpiar: () => { F.alumnos.sel.clear(); dibuja(); },
  avanzar: () => cambiarModulo(null, [...F.alumnos.sel].filter(alumno)),
  cambiarModulo: b => cambiarModulo(D.grupos.find(g => g.ID_Grupo === b.dataset.id)),
  irSesiones: b => { F.sesiones.grupo = b.dataset.g; location.hash = '#/sesiones'; }, limite: b => limite(b.dataset.id),
  activar: async b => { b.disabled = true; const p = programa(F.sesiones.grupo, b.dataset.id); try { await programar(b.dataset.id, b.checked, p ? p.Fecha_Limite : '', b.checked ? 'Sesión activada' : 'Sesión desactivada'); } catch (e) { mensaje(e.message, 'mal'); if (D) dibuja(); } },
  abrirEvaluacion: async b => { b.disabled = true; try { await cambia('adm.evaluacionLinea', { idGrupo: b.dataset.id, abierta: b.checked }, b.checked ? 'Evaluación abierta' : 'Evaluación cerrada'); } catch (e) { mensaje(e.message, 'mal'); if (D) dibuja(); } },
  marcar: b => { const m = F.asistencia.marcas, id = b.dataset.id; m[id] = m[id] === b.dataset.e ? '' : b.dataset.e; F.asistencia.sucio = true; $$('button', b.parentElement).forEach(x => x.setAttribute('aria-pressed', x.dataset.e === m[id])); },
  todosPresentes: () => { listaAsistencia().forEach(a => { if (!F.asistencia.marcas[a.ID_Alumno]) F.asistencia.marcas[a.ID_Alumno] = 'Presente'; }); F.asistencia.sucio = true; dibuja(); },
  guardarAsistencia: b => ocupado(b, 'Guardando…', async () => { const f = F.asistencia, registros = cambiosAsistencia(); if (!registros.length) { f.sucio = false; return mensaje('No hay cambios por guardar'); } try { D = await pide('adm.asistencia', { idSesion: f.sesion, fecha: f.fecha, registros }); f.marcas = null; f.sucio = false; mensaje('Asistencia guardada'); dibuja(); } catch (e) { mensaje(e.message, 'mal'); } }),
  bitacora: b => ocupado(b, 'Consultando…', async () => { try { const l = await pide('adm.bitacora'); pon($('#bitacora'), h`<div class="tabla-caja"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr></thead><tbody>${l.map(f => h`<tr><td class="nowrap">${fecha(f[0], true)}</td><td>${f[1]}</td><td>${f[2]}</td><td>${f[3]}</td></tr>`)}</tbody></table></div>`); } catch (e) { mensaje(e.message, 'mal'); } })
};
app.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (b) ACCIONES[b.dataset.a](b); });
function cambioFiltro(ev) {
  const k = ev.target.dataset.f; if (!k) return;
  const [v, c] = k.split('.');
  if (v === 'asistencia' && c === 'fecha') { F.asistencia.fecha = ev.target.value; F.asistencia.sucio = true; return; }
  if (v === 'asistencia' && !sinGuardar()) { dibuja(); return; }
  F[v][c] = ev.target.value;
  if (v === 'asistencia') { F.asistencia.marcas = null; F.asistencia.sucio = false; if (c === 'grupo') F.asistencia.sesion = ''; }
  dibuja();
}
app.addEventListener('change', ev => { if (ev.target.type !== 'search') cambioFiltro(ev); });
app.addEventListener('input', ev => { if (ev.target.type === 'search') cambioFiltro(ev); });
app.addEventListener('submit', async ev => {
  const f = ev.target;
  if (f.id === 'f-config') {
    ev.preventDefault();
    const v = Object.fromEntries(new FormData(f)); v.Acepta_Tardias = f.Acepta_Tardias.checked ? 'SI' : 'NO';
    await ocupado($('button', f), 'Guardando…', async () => { try { await cambia('adm.config', { valores: v }, 'Criterios guardados'); } catch (e) { mensaje(e.message, 'mal'); } });
  } else if (f.id === 'f-clave') {
    ev.preventDefault();
    if (f.nueva.value !== f.otra.value) return mensaje('Las contraseñas nuevas no coinciden.', 'mal');
    await ocupado($('button', f), 'Guardando…', async () => { try { const r = await pide('adm.clave', { usuario: f.usuario.value, actual: f.actual.value, nueva: f.nueva.value }); sesion = r.sesion; guarda.pon(sessionStorage, LLAVE, sesion); D.usuario = f.usuario.value; f.reset(); mensaje('Acceso actualizado'); dibuja(); } catch (e) { mensaje(e.message, 'mal'); } });
  }
});
addEventListener('hashchange', () => { if (D) { dibuja(); scrollTo(0, 0); $('#hoja').focus({ preventScroll: true }); } });
addEventListener('beforeunload', e => { if (D && F.asistencia.sucio) e.preventDefault(); });

(async () => {
  if (!sesion) return verAcceso();
  try { D = await pide('adm.datos'); dibuja(); } catch (e) { if (e.codigo !== 'SESION') verAcceso(e.message); }
})();
