/* AKADEMIX · funciones compartidas por el portal y el panel */
'use strict';

/* ---- Plantillas: todo valor se escapa salvo que ya sea Html ---- */
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pinta = v => v instanceof Html ? v.s : Array.isArray(v) ? v.map(pinta).join('') : v === false || v == null ? '' : esc(v);
const h = (s, ...v) => new Html(s.reduce((a, t, i) => a + pinta(v[i - 1]) + t));
const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const pon = (el, html) => { el.innerHTML = pinta(html); };

/** Texto del maestro o del alumno: conserva párrafos y activa los enlaces. */
function parrafos(t) {
  return String(t || '').split(/\n{2,}/).filter(p => p.trim()).map(p => {
    const partes = p.split(/(https?:\/\/[^\s<>"']+)/g);
    return h`<p>${partes.map((x, i) => i % 2 ? h`<a href="${x}" target="_blank" rel="noopener noreferrer">${x}</a>` : x.split('\n').map((l, j) => j ? h`<br>${l}` : h`${l}`))}</p>`;
  });
}

/* ---- Iconos ---- */
const TRAZOS = {
  inicio: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6', libro: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14',
  nota: 'M6 3h9l4 4v14H6zM9 12h7M9 16h5M14 3v5h5', dia: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
  salir: 'M14 4h5v16h-5M4 12h11M11 8l4 4-4 4', candado: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', listo: 'M5 12l5 5 9-10',
  sube: 'M12 16V5M7 10l5-5 5 5M4 19h16', baja: 'M12 4v11M7 11l5 5 5-5M4 20h16', equis: 'M6 6l12 12M18 6L6 18', atras: 'M15 5l-7 7 7 7',
  gente: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-4 2.500-6 6-6s6 2 6 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2 .8 3 2.700 3 5.500',
  ajustes: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', aviso: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4', tablero: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  lista: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', mas: 'M12 5v14M5 12h14', giro: 'M20 11a8 8 0 10-2 6M20 5v6h-6', archivo: 'M7 3h7l5 5v13H7zM14 3v5h5'
};
const icono = n => new Html(`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRAZOS[n]}"/></svg>`);

/* ---- Almacenamiento tolerante (modo privado) ---- */
const guarda = {
  lee(a, k) { try { return a.getItem(k); } catch { return null; } },
  pon(a, k, v) { try { a.setItem(k, v); } catch { /* sin almacenamiento */ } },
  quita(a, k) { try { a.removeItem(k); } catch { /* sin almacenamiento */ } }
};

/* ---- Servidor ---- */
class ErrorServidor extends Error { constructor(m, c) { super(m); this.codigo = c; } }

async function api(accion, datos = {}, espera = 60000) {
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), espera);
  let r;
  try {
    // text/plain evita la verificación previa de CORS, que Apps Script no contesta.
    const res = await fetch(window.AKADEMIX.URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...datos, accion }), signal: corte.signal, redirect: 'follow', referrerPolicy: 'no-referrer'
    });
    r = JSON.parse(await res.text());
  } catch (e) {
    if (e.name === 'AbortError') throw new ErrorServidor('El servidor tardó demasiado. Revise si el cambio se guardó antes de repetirlo.', 'TIEMPO');
    throw new ErrorServidor(navigator.onLine === false ? 'No hay conexión a internet.' : 'No fue posible comunicarse con el servidor. Intente de nuevo.', 'RED');
  } finally { clearTimeout(reloj); }
  if (!r || !r.ok) throw new ErrorServidor((r && r.error) || 'Respuesta no válida del servidor.', r && r.codigo);
  return r.datos;
}

/* ---- Mensajes y espera ---- */
function mensaje(texto, tipo = 'bien') {
  let z = $('#mensajes');
  if (!z) { z = document.createElement('div'); z.id = 'mensajes'; z.setAttribute('role', 'status'); z.setAttribute('aria-live', 'polite'); }
  // Dentro de un diálogo abierto, para que no quede oculto detrás.
  ($('dialog[open]') || document.body).append(z);
  const m = document.createElement('div');
  m.className = 'mensaje ' + tipo; m.textContent = texto;
  z.replaceChildren(m);
  setTimeout(() => m.remove(), tipo === 'mal' ? 7000 : 3500);
}

async function ocupado(boton, texto, tarea) {
  if (boton.disabled) return;
  const antes = boton.innerHTML;
  boton.disabled = true; boton.classList.add('espera'); boton.textContent = texto;
  try { return await tarea(); } finally { boton.disabled = false; boton.classList.remove('espera'); boton.innerHTML = antes; }
}

/* ---- Archivos ---- */
const MAX_MB = 10;
function aBase64(f) {
  return new Promise((ok, no) => {
    const l = new FileReader();
    l.onload = () => ok(String(l.result).split(',')[1] || '');
    l.onerror = () => no(new ErrorServidor('No fue posible leer el archivo.'));
    l.readAsDataURL(f);
  });
}
function revisaArchivo(f, tipos) {
  const ext = f.name.split('.').pop().toLowerCase();
  if (!tipos.includes(ext)) throw new ErrorServidor(`Solo se admiten archivos ${tipos.join(' o ').toUpperCase()}.`);
  if (f.size > MAX_MB * 1048576) throw new ErrorServidor(`El archivo supera el máximo de ${MAX_MB} MB.`);
  if (!f.size) throw new ErrorServidor('El archivo está vacío.');
}
function descargaBlob(blob, nombre) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function descargaBase64(d) {
  const b = atob(d.base64), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  descargaBlob(new Blob([u], { type: d.mime }), d.nombre);
}
const peso = n => !n ? '' : n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

/* ---- Fechas y números ---- */
function fecha(s, hora) {
  if (!s) return '';
  const [d, t] = s.split('T'), [a, m, j] = d.split('-').map(Number);
  if (!a || !m || !j) return s;
  const f = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(a, m - 1, j));
  return hora && t ? `${f}, ${t.slice(0, 5)} h` : f;
}
const nota = n => n == null || n === '' ? '–' : Number(n).toFixed(1);
const conNivel = v => !v ? '' : /^\d+$/.test(v) ? 'Nivel ' + v : v;
const COLORES = ['terracota', 'azul', 'ocre', 'verde'];
const colorModulo = i => COLORES[i % COLORES.length];
