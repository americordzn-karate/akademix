/* AKADEMIX · portal del alumno */
'use strict';
const app = $('#app');
const LLAVE = 'akademix.sesion';
let sesion = guarda.lee(sessionStorage, LLAVE) || guarda.lee(localStorage, LLAVE);
let P = null;

function equipo() {
  let e = guarda.lee(localStorage, 'akademix.equipo');
  if (!e) { e = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()) + Date.now(); guarda.pon(localStorage, 'akademix.equipo', e); }
  return e;
}
const llaveBorrador = id => `akademix.borrador.${P.alumno.id}.${id}`;
function salir(aviso) {
  sesion = null; P = null; examen = null; clearInterval(relojEval);
  guarda.quita(sessionStorage, LLAVE); guarda.quita(localStorage, LLAVE);
  if (!aviso) try { Object.keys(localStorage).filter(k => k.startsWith('akademix.borrador.')).forEach(k => localStorage.removeItem(k)); } catch { /* sin almacenamiento */ }
  history.replaceState(null, '', location.pathname);
  verAcceso(aviso);
}
async function pide(accion, datos, espera) {
  try { return await api(accion, { ...datos, sesion }, espera); }
  catch (e) { if (e.codigo === 'SESION') { salir(e.message); } throw e; }
}

/* ---- Acceso ---- */
function verAcceso(aviso) {
  pon(app, h`<main class="acceso">
    <div class="acceso-marca"><img src="icono.png" alt="" width="72" height="72"><h1>Akademix</h1><p>Sus módulos, actividades y calificaciones en un solo lugar.</p><p>Mtro. Américo Rodríguez N.</p></div>
    <form class="tarjeta acceso-caja" id="f-acceso" novalidate>
      <label for="token">Token de acceso</label>
      <input id="token" class="token" name="token" placeholder="XXXX-XXXX" maxlength="9" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-describedby="error-acceso">
      <p class="error" id="error-acceso" role="alert">${aviso || ''}</p>
      <label class="casilla"><input type="checkbox" name="recordar"> Mantener mi sesión en este teléfono</label>
      <button class="boton principal ancho">Ingresar</button>
      <p class="tenue chico">Su token es personal. Si lo perdió, solicite uno nuevo a su maestro.</p>
    </form></main>`);
  const t = $('#token');
  t.addEventListener('input', () => {
    const fin = t.selectionStart === t.value.length;
    const l = t.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const v = l.length > 4 ? l.slice(0, 4) + '-' + l.slice(4) : l;
    if (fin) t.value = v;
  });
  $('#f-acceso').addEventListener('submit', async ev => {
    ev.preventDefault();
    const err = $('#error-acceso'), f = ev.target;
    err.textContent = '';
    if (t.value.replace(/[^a-z0-9]/gi, '').length < 8) { err.textContent = 'Escriba los 8 caracteres de su token.'; t.focus(); return; }
    await ocupado($('button', f), 'Verificando…', async () => {
      try {
        const recordar = f.recordar.checked;
        const r = await api('entrar', { token: t.value, recordar, equipo: equipo() });
        sesion = r.sesion; P = r.portal;
        guarda.pon(recordar ? localStorage : sessionStorage, LLAVE, sesion);
        ruta();
      } catch (e) { err.textContent = e.message; }
    });
  });
}

/* ---- Estructura ---- */
const PESTANAS = [['inicio', 'Inicio', 'inicio'], ['modulos', 'Módulos', 'libro'], ['calificaciones', 'Notas', 'nota'], ['asistencia', 'Asistencia', 'dia']];
function marco(activa, contenido) {
  pon(app, h`<header class="barra"><a class="marca" href="#/inicio"><img src="icono.png" alt="" width="30" height="30">Akademix</a>
      <button class="boton-icono claro" data-a="salir" aria-label="Cerrar sesión">${icono('salir')}</button></header>
    <main class="hoja" id="hoja" tabindex="-1">${contenido}</main>
    <nav class="pestanas" aria-label="Secciones">${PESTANAS.map(([r, t, i]) => h`<a href="#/${r}" ${r === activa ? h`aria-current="page"` : ''}>${icono(i)}<span>${t}</span></a>`)}</nav>`);
}
const buscaSesion = id => { for (const [i, m] of P.modulos.entries()) { const s = m.sesiones.find(x => x.id === id); if (s) return { m, i, s }; } return null; };
const entregada = s => s.entrega && ['Entregada', 'Calificada'].includes(s.entrega.estado);
const porHacer = s => s.disponible && s.actividad && !entregada(s);
const vencida = s => s.limite && P.hoy > (s.limite.length === 10 ? s.limite + 'T23:59' : s.limite);

function estadoSesion(s) {
  if (!s.disponible) return ['cerrada', 'Aún no disponible'];
  const e = s.entrega;
  if (e && e.estado === 'Calificada') return ['bien', `Calificada: ${nota(e.calificacion)}`];
  if (e && e.estado === 'Entregada') return ['info', e.tardia ? 'Entregada con retraso' : 'Entregada'];
  if (e && e.estado === 'Devuelta') return ['alerta', 'Requiere correcciones'];
  if (!s.actividad) return ['neutro', 'Disponible'];
  if (vencida(s)) return ['mal', 'Fecha vencida'];
  return ['alerta', 'Pendiente'];
}
const etiqueta = ([c, t]) => h`<span class="etiqueta ${c}">${t}</span>`;

function camino(m) {
  return h`<ol class="camino">${m.sesiones.map(s => {
    const c = entregada(s) ? 'hecha' : s.disponible ? 'abierta' : 'cerrada';
    const dentro = h`<span class="punto">${c === 'hecha' ? icono('listo') : c === 'cerrada' ? icono('candado') : s.numero}</span><span class="camino-t">${s.tipo === 'Cierre' ? 'Cierre' : 'Sesión ' + s.numero}</span>`;
    return h`<li class="${c}">${s.disponible ? h`<a href="#/sesion/${s.id}">${dentro}</a>` : h`<span title="Aún no disponible">${dentro}</span>`}</li>`;
  })}</ol>`;
}
const avance = m => { const t = m.sesiones.length, n = m.sesiones.filter(entregada).length; return { t, n, p: m.estado === 'completado' ? 100 : t ? Math.round(n / t * 100) : 0 }; };
const medidor = (p, t) => h`<progress max="100" value="${p}" aria-label="${t}">${p}%</progress>`;

/** Avance en todo el programa: módulos concluidos más la parte entregada del que cursa. */
function progreso() {
  const l = (P.recorrido || P.modulos.map(m => m.nombre)).map(n => P.modulos.find(m => m.nombre === n)).filter(Boolean);
  if (!l.length) return '';
  const hechos = l.filter(m => m.estado === 'completado').length, p = Math.round(l.reduce((a, m) => a + (m.estado === 'proximo' ? 0 : avance(m).p), 0) / l.length);
  const estado = m => m.estado === 'completado' ? 'Concluido' : m.estado === 'actual' ? `En curso, ${avance(m).p}%` : m.inconcluso ? 'No concluido' : 'Por cursar';
  return h`<section class="tarjeta progreso"><div class="fila-t"><h2>Su progreso</h2><b>${p}%</b></div>
    <div class="tramos">${l.map(m => h`<progress class="${colorModulo(P.modulos.indexOf(m))}" max="100" value="${m.estado === 'proximo' ? 0 : avance(m).p}" aria-label="${m.nombre}: ${estado(m)}"></progress>`)}</div>
    <p class="tenue chico">${hechos === l.length ? 'Concluyó todos los módulos.' : `Módulos concluidos: ${hechos} de ${l.length}`}</p>
    <ol class="etapas">${l.map(m => h`<li class="${m.estado} ${colorModulo(P.modulos.indexOf(m))}"><span class="marca-etapa">${m.estado === 'completado' ? icono('listo') : ''}</span><span class="crece">${m.nombre}</span><small>${estado(m)}</small></li>`)}</ol></section>`;
}

/* ---- Vistas ---- */
function verInicio() {
  const i = P.modulos.findIndex(m => m.estado === 'actual'), m = P.modulos[i];
  const pend = P.modulos.flatMap((x, j) => x.sesiones.filter(porHacer).map(s => ({ s, m: x, j })))
    .sort((a, b) => (a.s.limite || '9') < (b.s.limite || '9') ? -1 : 1);
  marco('inicio', h`
    <div class="saludo"><h1>Hola, ${P.alumno.nombre}</h1><p class="tenue">${[conNivel(P.alumno.nivel), P.alumno.grupo && 'Grupo ' + P.alumno.grupo].filter(Boolean).join(' · ')}</p></div>
    ${progreso()}
    ${P.avisos.slice(0, 3).map(a => h`<article class="aviso">${icono('aviso')}<div><h2>${a.titulo}</h2>${parrafos(a.mensaje)}<p class="tenue chico">${fecha(a.fecha)}</p></div></article>`)}
    ${P.evaluacion && h`<section class="tarjeta evaluacion-aviso"><div><h2>Evaluación final en línea</h2><p class="tenue chico">${P.evaluacion.modulo}. ${P.evaluacion.preguntas} preguntas${P.evaluacion.minutos ? `, ${P.evaluacion.minutos} minutos` : ''}.</p></div><a class="boton principal" href="#/evaluacion">${P.evaluacion.iniciada ? 'Continuar' : 'Ver evaluación'}</a></section>`}
    ${m ? h`<section class="tarjeta modulo-actual ${colorModulo(i)}"><p class="sobre">Módulo en curso</p><h2>${m.nombre}</h2>${camino(m)}</section>`
      : h`<section class="tarjeta"><h2>${P.alumno.concluido ? 'Programa concluido' : 'Sin módulo asignado'}</h2><p class="tenue">${P.alumno.concluido ? 'Ha completado todos los módulos. Puede consultar sus calificaciones.' : 'Su maestro le asignará un módulo en breve.'}</p></section>`}
    <h2 class="titulo">Actividades pendientes</h2>
    ${pend.length ? h`<ul class="lista">${pend.map(({ s, m: x, j }) => h`<li><a class="renglon ${colorModulo(j)}" href="#/sesion/${s.id}"><span class="canto"></span><span class="crece"><strong>${s.titulo}</strong><small>${x.nombre}${s.limite ? ' · Entrega: ' + fecha(s.limite, true) : ''}</small></span>${etiqueta(estadoSesion(s))}</a></li>`)}</ul>`
      : h`<p class="vacio">No tiene actividades pendientes.</p>`}
    <h2 class="titulo">Sus resultados</h2>
    <div class="cifras dos-cifras"><a class="tarjeta cifra" href="#/calificaciones"><b>${nota(P.alumno.promedio)}</b><span>Promedio</span></a>
      <a class="tarjeta cifra" href="#/asistencia"><b>${P.asistencia.porcentaje == null ? '–' : P.asistencia.porcentaje + '%'}</b><span>Asistencia</span></a></div>`);
}

function verModulos() {
  marco('modulos', h`<h1>Módulos</h1><div class="pila">${P.modulos.map((m, i) => {
    const a = avance(m);
    return h`<section class="tarjeta modulo ${colorModulo(i)} ${m.estado}"><div class="fila-t"><div><p class="sobre">Módulo ${i + 1}</p><h2>${m.nombre}</h2>${m.asignaturas && m.asignaturas !== m.nombre && h`<p class="tenue chico">${m.asignaturas}</p>`}</div>
      ${etiqueta(m.estado === 'actual' ? ['info', 'En curso'] : m.estado === 'completado' ? ['bien', 'Concluido'] : m.inconcluso ? ['alerta', 'No concluido'] : ['cerrada', 'Por cursar'])}</div>
      ${m.estado === 'proximo' ? h`<p class="tenue chico">${m.inconcluso ? 'Inició este módulo, pero no lo concluyó. Deberá cursarlo de nuevo.' : 'Se habilitará cuando su grupo lo curse.'}</p>` : h`<div class="avance">${medidor(a.p, 'Avance del módulo')}<span class="chico">${m.estado === 'completado' ? '100%' : `${a.n} de ${a.t} entregas`}</span></div>
      <ul class="lista plana">${m.sesiones.map(s => s.disponible
        ? h`<li><a class="renglon" href="#/sesion/${s.id}"><span class="num">${s.numero}</span><span class="crece"><strong>${s.titulo}</strong>${s.asignatura && s.asignatura !== m.nombre && h`<small>${s.asignatura}</small>`}</span>${etiqueta(estadoSesion(s))}</a></li>`
        : h`<li class="renglon apagado"><span class="num">${s.numero}</span><span class="crece"><strong>${s.titulo}</strong></span>${etiqueta(m.estado === 'completado' ? ['neutro', 'Módulo concluido'] : estadoSesion(s))}</li>`)}</ul>`}</section>`;
  })}</div>`);
}

const archivos = (l, tipo, quitar) => h`<ul class="archivos">${l.map(f => h`<li>${f.url ? h`<a class="archivo" href="${/^https?:/i.test(f.url) ? f.url : '#'}" target="_blank" rel="noopener noreferrer">${icono('archivo')}<span class="crece">${f.nombre}</span></a>`
  : h`<button type="button" class="archivo" data-a="bajar" data-tipo="${tipo}" data-id="${f.id}">${icono('archivo')}<span class="crece">${f.nombre}<small>${peso(f.tam)}</small></span>${icono('baja')}</button>`}
  ${quitar && h`<button type="button" class="boton-icono" data-a="quitar" data-id="${f.id}" aria-label="Quitar ${f.nombre}">${icono('equis')}</button>`}</li>`)}</ul>`;

function verSesion(id) {
  const b = buscaSesion(id);
  if (!b || !b.s.disponible) { marco('modulos', h`<h1>Sesión no disponible</h1><p>Su maestro aún no la ha habilitado.</p><a class="boton" href="#/modulos">Volver a módulos</a>`); return; }
  const { m, i, s } = b, e = s.entrega;
  const calificada = e && e.estado === 'Calificada', devuelta = e && e.estado === 'Devuelta';
  const cerrada = calificada || s.soloLectura || (vencida(s) && !P.aceptaTardias && !devuelta);
  const borrador = guarda.lee(localStorage, llaveBorrador(s.id));
  const texto = !cerrada && borrador != null ? borrador : (e ? e.texto : '');
  marco('modulos', h`<div class="${colorModulo(i)}" data-sesion="${s.id}">
    <a class="volver" href="#/modulos">${icono('atras')}Módulos</a>
    <header class="cabeza"><p class="sobre">${m.nombre}, sesión ${s.numero}</p><h1>${s.titulo}</h1>${s.asignatura && s.asignatura !== m.nombre && h`<p class="tenue">${s.asignatura}</p>`}</header>
    ${s.objetivo && h`<section class="objetivo"><h2>Objetivo</h2>${parrafos(s.objetivo)}</section>`}
    ${s.contenido && h`<section class="lectura"><h2>Contenido</h2>${parrafos(s.contenido)}</section>`}
    ${s.materiales.length > 0 && h`<section><h2 class="titulo">Material</h2>${archivos(s.materiales, 'material')}</section>`}
    ${!s.actividad && !e ? h`<p class="vacio">Esta sesión no tiene actividad por entregar.</p>` : h`<section class="tarjeta actividad" id="actividad"><div class="fila-t"><h2>${s.tipo === 'Cierre' ? 'Proyecto integrador' : 'Actividad'}</h2>${etiqueta(estadoSesion(s))}</div>
      ${parrafos(s.actividad)}
      ${s.limite && h`<p class="limite">Fecha límite: <strong>${fecha(s.limite, true)}</strong></p>`}
      ${e && e.retro && h`<div class="retro"><h3>Comentarios de su maestro</h3>${parrafos(e.retro)}</div>`}
      ${cerrada ? h`${e && e.texto && h`<h3>Su respuesta</h3><div class="respuesta">${parrafos(e.texto)}</div>`}${e && e.archivos.length > 0 && archivos(e.archivos, 'entrega')}${!e && h`<p class="vacio">El plazo de entrega concluyó.</p>`}`
      : h`<form id="f-entrega"><label for="texto">Su respuesta</label>
        <textarea id="texto" rows="8" maxlength="20000" placeholder="Redacte aquí su respuesta">${texto}</textarea>
        <p class="tenue chico entre"><span id="estado-borrador">${borrador != null ? 'Borrador recuperado de este teléfono' : ''}</span><span id="palabras"></span></p>
        <h3>Archivos</h3>${e && e.archivos.length > 0 ? archivos(e.archivos, 'entrega', true) : ''}
        ${(!e || e.archivos.length < 3) && h`<label class="boton ancho subir" id="zona-archivo">${icono('sube')}<span>Adjuntar PDF o Word</span><input type="file" id="archivo" class="oculto" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label>`}
        <p class="tenue chico">Hasta 3 archivos PDF o DOCX de ${MAX_MB} MB cada uno.</p>
        ${e && e.estado === 'Borrador' && h`<p class="nota-aviso">Aún no ha entregado. Presione «Entregar actividad» para enviarla a su maestro.</p>`}
        <button class="boton principal ancho">${entregada(s) ? 'Actualizar entrega' : devuelta ? 'Entregar corrección' : 'Entregar actividad'}</button>
        ${e && e.fecha && h`<p class="tenue chico centro">Última entrega: ${fecha(e.fecha, true)}</p>`}</form>`}</section>`}
  </div>`);
  if ($('#f-entrega')) preparaEntrega(s);
}

function preparaEntrega(s) {
  const t = $('#texto'), cuenta = () => { const n = (t.value.trim().match(/\S+/g) || []).length; $('#palabras').textContent = n === 1 ? '1 palabra' : n + ' palabras'; };
  let reloj;
  cuenta();
  t.addEventListener('input', () => {
    cuenta(); clearTimeout(reloj);
    reloj = setTimeout(() => { if (t.isConnected) { guarda.pon(localStorage, llaveBorrador(s.id), t.value); $('#estado-borrador').textContent = 'Borrador guardado en este teléfono'; } }, 400);
  });
  const guardaYa = () => { clearTimeout(reloj); const previo = s.entrega ? s.entrega.texto : ''; if (t.value !== previo) guarda.pon(localStorage, llaveBorrador(s.id), t.value); };
  const inp = $('#archivo');
  if (inp) inp.addEventListener('change', async () => {
    const f = inp.files[0];
    if (!f) return;
    const zona = $('#zona-archivo'), envia = $('#f-entrega .principal');
    try {
      revisaArchivo(f, ['pdf', 'docx']);
      guardaYa();
      zona.classList.add('espera'); inp.disabled = true; envia.disabled = true; $('span', zona).textContent = 'Subiendo ' + f.name + '…';
      s.entrega = await pide('subirArchivo', { idSesion: s.id, nombre: f.name, base64: await aBase64(f) }, 180000);
      // El alumno pudo seguir escribiendo o cambiar de pantalla durante la carga.
      if (t.isConnected) { guardaYa(); verSesion(s.id); $('#actividad').scrollIntoView({ block: 'end' }); }
      mensaje('Archivo adjuntado');
    } catch (e) {
      mensaje(e.message, 'mal');
      if (zona.isConnected) { zona.classList.remove('espera'); inp.disabled = false; inp.value = ''; envia.disabled = false; $('span', zona).textContent = 'Adjuntar PDF o Word'; }
    }
  });
  $('#f-entrega').addEventListener('submit', async ev => {
    ev.preventDefault();
    if (!t.value.trim() && !(s.entrega && s.entrega.archivos.length)) { mensaje('Escriba su respuesta o adjunte un archivo.', 'mal'); t.focus(); return; }
    guardaYa(); t.readOnly = true;
    await ocupado($('.principal', ev.target), 'Entregando…', async () => {
      try {
        s.entrega = await pide('entregar', { idSesion: s.id, texto: t.value });
        clearTimeout(reloj); guarda.quita(localStorage, llaveBorrador(s.id));
        mensaje('Actividad entregada');
        if (t.isConnected) verSesion(s.id);
      } catch (e) { t.readOnly = false; mensaje(e.message, 'mal'); }
    });
  });
}

function verCalificaciones() {
  const comp = [['actividades', 'Actividades'], ['proyecto', 'Proyecto integrador'], ['evaluacion', 'Evaluación final'], ['asistencia', 'Asistencia']].filter(([k]) => P.pesos[k]);
  marco('calificaciones', h`<h1>Calificaciones</h1>
    <section class="tarjeta promedio"><b>${nota(P.alumno.promedio)}</b><div><h2>Promedio general</h2><p class="tenue chico">Se actualiza conforme su maestro califica.</p></div></section>
    <div class="pila">${P.modulos.map((m, i) => {
      const c = m.calificacion;
      return h`<section class="tarjeta ${colorModulo(i)}"><div class="fila-t"><div><p class="sobre">Módulo ${i + 1}</p><h2>${m.nombre}</h2></div><b class="nota-g">${c.inconcluso ? '–' : nota(c.final)}</b></div>
        ${c.inconcluso ? h`<p class="tenue chico">No concluido. Deberá cursarlo de nuevo.</p>` : c.final == null ? h`<p class="tenue chico">Aún sin calificaciones.</p>` : h`${c.parcial && h`<p class="chico tenue">Calificación parcial: aún faltan elementos por evaluar.</p>`}
        <dl class="desglose">${comp.map(([k, t]) => h`<div><dt>${t} <small>${P.pesos[k]}%</small></dt><dd>${nota(c[k])}</dd></div>`)}</dl>`}</section>`;
    })}</div>`);
}

const TONO = { Presente: 'bien', Retardo: 'alerta', Falta: 'mal', Justificada: 'info' };
function verAsistencia() {
  const r = P.asistencia.registros, n = e => r.filter(x => x.estado === e).length;
  marco('asistencia', h`<h1>Asistencia</h1>
    <section class="tarjeta promedio"><b>${P.asistencia.porcentaje == null ? '–' : P.asistencia.porcentaje + '%'}</b><div><h2>Asistencia acumulada</h2><p class="tenue chico">Asistencias: ${n('Presente')} · Retardos: ${n('Retardo')} · Faltas: ${n('Falta')} · Justificadas: ${n('Justificada')}</p></div></section>
    ${r.length ? h`<ul class="lista">${r.map(x => h`<li class="renglon"><span class="crece"><strong>${fecha(x.fecha)}</strong><small>${x.modulo}, ${x.sesion}</small></span>${etiqueta([TONO[x.estado] || 'neutro', x.estado])}</li>`)}</ul>` : h`<p class="vacio">Aún no hay registros de asistencia.</p>`}`);
}

/* ---- Evaluación en línea ---- */
let relojEval = null, examen = null;
const llaveEval = i => `akademix.borrador.${P.alumno.id}.${i}`;
function verEvaluacion() {
  if (examen) return pintaExamen();
  const e = P.evaluacion;
  if (!e) { marco('inicio', h`<h1>Evaluación no disponible</h1><p>Su maestro no la tiene abierta o usted ya la respondió.</p><a class="boton" href="#/calificaciones">Ver calificaciones</a>`); return; }
  marco('inicio', h`<a class="volver" href="#/inicio">${icono('atras')}Inicio</a><h1>Evaluación final</h1><section class="tarjeta"><h2>${e.modulo}</h2>
    <ul class="reglas"><li>Contiene ${e.preguntas} preguntas de opción múltiple.</li><li>${e.minutos ? `Dispone de ${e.minutos} minutos. El tiempo sigue corriendo aunque cierre la página.` : 'No tiene límite de tiempo.'}</li><li>Solo puede enviarla una vez.</li><li>Procure contar con buena conexión a internet.</li></ul>
    <button class="boton principal ancho" data-a="empezar">${e.iniciada ? 'Continuar evaluación' : 'Comenzar evaluación'}</button></section>`);
}
async function empezar(b) {
  await ocupado(b, 'Preparando…', async () => {
    try {
      const d = await pide('evaluacion.iniciar');
      let r = {};
      try { r = JSON.parse(guarda.lee(localStorage, llaveEval(d.intento)) || '{}'); } catch { /* sin respuestas previas */ }
      examen = { ...d, r, fin: d.restante == null ? null : Date.now() + d.restante * 1000 };
      if (location.hash === '#/evaluacion') pintaExamen();
    } catch (e) { mensaje(e.message, 'mal'); }
  });
}
function pintaExamen() {
  const x = examen;
  marco('inicio', h`<h1>Evaluación final</h1><p class="tenue">${x.modulo}</p>
    <div class="cinta-eval"><span id="van"></span><strong id="tiempo" role="timer"></strong></div>
    <form id="f-eval">${x.preguntas.map((q, i) => h`<fieldset class="tarjeta pregunta"><legend>Pregunta ${i + 1}</legend><div class="enunciado">${parrafos(q.texto)}</div>${q.opciones.map(o => h`<label class="opcion"><input type="radio" name="${q.id}" value="${o.k}" ${x.r[q.id] === o.k ? new Html('checked') : ''}><span>${o.t}</span></label>`)}</fieldset>`)}
    <button class="boton principal ancho">Enviar evaluación</button></form>`);
  const van = () => { $('#van').textContent = `Respondidas: ${Object.keys(x.r).length} de ${x.preguntas.length}`; };
  van();
  $('#f-eval').addEventListener('change', ev => { x.r[ev.target.name] = ev.target.value; guarda.pon(localStorage, llaveEval(x.intento), JSON.stringify(x.r)); van(); });
  $('#f-eval').addEventListener('submit', ev => {
    ev.preventDefault();
    const faltan = x.preguntas.length - Object.keys(x.r).length;
    if (confirm(faltan ? `Le faltan ${faltan} por responder. ¿Desea enviar de todos modos?` : '¿Enviar su evaluación? Ya no podrá cambiarla.')) envia();
  });
  clearInterval(relojEval);
  const tic = () => {
    if (!examen || x.fin == null) return;
    const s = Math.max(0, Math.round((x.fin - Date.now()) / 1000)), t = $('#tiempo');
    if (t) { t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; t.classList.toggle('baja', s < 60); }
    if (s === 0) { clearInterval(relojEval); mensaje('El tiempo terminó. Enviando sus respuestas…'); envia(); }
  };
  if (x.fin != null) { relojEval = setInterval(tic, 1000); tic(); }
}
async function envia() {
  const x = examen, b = $('#f-eval .principal');
  if (!x || x.enviando) return;
  x.enviando = true;
  if (b) { b.disabled = true; b.textContent = 'Enviando…'; }
  try {
    const r = await pide('evaluacion.terminar', { intento: x.intento, respuestas: x.r });
    clearInterval(relojEval); guarda.quita(localStorage, llaveEval(x.intento)); examen = null; P = r.portal;
    if (location.hash === '#/evaluacion') marco('inicio', h`<h1>Evaluación enviada</h1><section class="tarjeta promedio"><b>${nota(r.calificacion)}</b><div><h2>${r.aciertos} de ${r.total} aciertos</h2><p class="tenue chico">${r.pendiente ? 'Se recibió fuera de tiempo o ya tenía calificación: su maestro decidirá cuál se registra.' : 'Su calificación quedó registrada.'}</p></div></section><a class="boton" href="#/calificaciones">Ver calificaciones</a>`);
  } catch (e) {
    x.enviando = false;
    if (e.codigo === 'CERRADA') { clearInterval(relojEval); examen = null; try { P = await pide('portal'); } catch { /* se actualiza después */ } if (P) ruta(); }
    if (P) mensaje(e.message + (e.codigo === 'CERRADA' ? '' : ' Sus respuestas siguen guardadas en este teléfono.'), 'mal');
    if (b) { b.disabled = false; b.textContent = 'Enviar evaluación'; }
  }
}

/* ---- Navegación ---- */
function ruta(ev) {
  if (!P) return;
  const [, v, id] = location.hash.split('/');
  ({ modulos: verModulos, calificaciones: verCalificaciones, asistencia: verAsistencia, evaluacion: verEvaluacion }[v] || (v === 'sesion' ? () => verSesion(id) : verInicio))();
  if (ev) { scrollTo(0, 0); $('#hoja').focus({ preventScroll: true }); }
}
addEventListener('hashchange', ruta);

app.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-a]');
  if (!b) return;
  const cont = b.closest('[data-sesion]'), idSesion = cont && cont.dataset.sesion;
  if (b.dataset.a === 'salir') {
    let hay = false;
    try { hay = Object.keys(localStorage).some(k => k.startsWith('akademix.borrador.')); } catch { /* sin almacenamiento */ }
    if (hay && !confirm('Tiene respuestas sin entregar guardadas en este teléfono. Si cierra la sesión se borrarán. ¿Desea continuar?')) return;
    salir();
  } else if (b.dataset.a === 'empezar') {
    empezar(b);
  } else if (b.dataset.a === 'bajar') {
    try { b.disabled = true; b.classList.add('espera'); descargaBase64(await pide('descargar', { tipo: b.dataset.tipo, idSesion, idArchivo: b.dataset.id }, 120000)); }
    catch (e) { mensaje(e.message, 'mal'); } finally { b.disabled = false; b.classList.remove('espera'); }
  } else if (b.dataset.a === 'quitar') {
    if (!confirm('¿Quitar este archivo de su actividad?')) return;
    const { s } = buscaSesion(idSesion), t = $('#texto');
    if (t && t.value !== (s.entrega ? s.entrega.texto : '')) guarda.pon(localStorage, llaveBorrador(s.id), t.value);
    try { b.disabled = true; s.entrega = await pide('quitarArchivo', { idSesion, idArchivo: b.dataset.id }); if (b.isConnected) verSesion(idSesion); }
    catch (e) { b.disabled = false; mensaje(e.message, 'mal'); }
  }
});

// Al volver a la aplicación tras un rato se actualizan los datos, salvo si se está respondiendo.
let ultima = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !P || Date.now() - ultima < 300000 || $('#f-entrega') || examen) return;
  ultima = Date.now();
  try { P = await pide('portal'); if (!$('#f-entrega') && !examen) ruta(); } catch { /* se conserva lo que ya se ve */ }
});

(async () => {
  if (!sesion) return verAcceso();
  try { P = await pide('portal'); ruta(); }
  catch (e) {
    if (e.codigo === 'SESION') return;
    pon(app, h`<main class="acceso"><div class="tarjeta acceso-caja"><h1>Sin conexión con Akademix</h1><p>${e.message}</p><button class="boton principal ancho" id="reintenta">Reintentar</button></div></main>`);
    $('#reintenta').onclick = () => location.reload();
  }
})();
