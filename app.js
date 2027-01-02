'use strict';
/* ALOTAR Inventario — diseño v2. Cinco verbos (Vender, Recibir, Producir, Trasladar, Contar), todo desde el producto,
 * nada que configurar al empezar. Usa el mismo servidor (Apps Script + Google Sheets) y las acciones «v2.*». */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
/** Todo texto que viene de los datos del usuario pasa por esc(): lo anotamos para que el vocabulario nunca lo reescriba. */
const DATOS = new Set();
const esc = t => { const v = String(t == null ? '' : t); if (v.length > 1 && v.length < 160) { if (DATOS.size > 6000) DATOS.clear(); DATOS.add(v); } return v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); };
const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }, del: k => { try { localStorage.removeItem(k); } catch (e) { /* idem */ } } };
const S = { api: LS.get('api'), token: LS.get('token'), usuario: JSON.parse(LS.get('usuario') || 'null'), emp: JSON.parse(LS.get('emp') || 'null'), empresas: [], modo: 'login',
  tab: 'hoy', perm: [], cfg: {}, bod: [], hoy: null, inv: null, docs: null, sheet: null, fl: null, q: '', filtro: 'todos', pdfs: {} };
const adm = () => !!S.emp && S.emp.rol === 'ADMIN', can = p => adm() || S.perm.includes(p);
const fmt = n => Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 }), money = n => '$' + fmt(n);
const num = v => { const n = Number(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; };
const vibra = () => { try { navigator.vibrate && navigator.vibrate(12); } catch (e) { /* sin vibración */ } };
function toast(t, err) { const e = $('#toast'); e.textContent = t; e.className = err ? 'err' : ''; e.style.display = 'block'; clearTimeout(e._t); e._t = setTimeout(() => { e.style.display = 'none'; }, Math.max(3500, t.length * 55)); }
async function run(fn) { try { await fn(); } catch (e) { toast(e.message || String(e), true); } }

/* ===== Servidor ===== */
/* Caché de lecturas: repetir una pantalla en menos de 45 s no vuelve al servidor; cualquier cambio (escritura) la vacía. */
const RC = new Map(), RC_TTL = 45000, esLectura = a => /\.(listar|obtener)$/.test(a) || a === 'v2.empacables' || a === 'plan.estado';
const rcClave = (a, d) => a + '|' + (S.emp && S.emp.id) + '|' + JSON.stringify(d);
function rcSembrar(a, d, v) { if (v !== undefined && v !== null) RC.set(rcClave(a, d), { t: Date.now(), v: JSON.stringify(v) }); }
let CARGANDO = 0, TCARGA = null;
function cargaIni() { CARGANDO++; $('#ld').style.display = 'block'; if (!TCARGA) TCARGA = setTimeout(() => { if (CARGANDO > 0) $('#ld2').style.display = 'block'; }, 350); }
function cargaFin() { CARGANDO = Math.max(0, CARGANDO - 1); if (!CARGANDO) { $('#ld').style.display = 'none'; $('#ld2').style.display = 'none'; clearTimeout(TCARGA); TCARGA = null; } }
async function api(accion, datos = {}) {
  const lee = esLectura(accion), k = lee ? rcClave(accion, datos) : '', c = lee && RC.get(k);
  if (c && Date.now() - c.t < RC_TTL) return JSON.parse(c.v);
  if (!lee && accion !== 'v2.refresco') RC.clear();
  cargaIni();
  try {
    const r = await fetch(S.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion, token: S.token, empresaId: S.emp && S.emp.id, datos }) });
    const j = await r.json();
    if (!j.ok) {
      if (j.error === 'SESION') { salir(); throw new Error('Tu sesión expiró. Entra de nuevo.'); }
      if (j.error === 'FIRMA' && !datos._firma) { cargaFin(); CARGANDO++; datos._firma = await pedirFirma(); return api(accion, datos); }
      throw new Error(j.error);
    }
    if (j.refresco) S.refPre = { t: Date.now(), R: j.refresco };
    if (lee) RC.set(k, { t: Date.now(), v: JSON.stringify(j.datos === undefined ? null : j.datos) });
    return j.datos;
  } catch (e) { throw e instanceof TypeError ? new Error('Sin conexión con el servidor. Revisa tu internet.') : e; }
  finally { cargaFin(); }
}
function pedirFirma() {
  return new Promise((ok, no) => {
    abrir(`<h1>Confirma con tu contraseña</h1><p class="s">Tu empresa pide firmar este documento.</p><label>Contraseña</label><input id="firma" type="password" autocomplete="current-password">
      <button class="btn" id="firma_ok">Firmar</button><button class="link c" id="firma_no">Cancelar</button>`);
    $('#firma').focus(); $('#firma_ok').onclick = () => { const v = $('#firma').value; if (!v) return; cerrar(); ok(v); }; $('#firma_no').onclick = () => { cerrar(); no(new Error('Firma cancelada.')); };
  });
}

/* ===== Sesión y empresa ===== */
async function iniciar(r) { S.token = r.token; S.usuario = r.usuario; LS.set('token', r.token); LS.set('usuario', JSON.stringify(r.usuario)); await cargarEmpresas(); }
async function cargarEmpresas() { S.empresas = await api('empresas.mis'); S.emp = null; LS.del('emp'); render(); }
function salir() { S.sup = undefined; S.plan = null; S.voc = null; S.vocEmp = null; S.campos = null; S.platPl = null; S.modo = 'login'; S.token = ''; S.usuario = null; S.emp = null; ['token', 'usuario', 'emp'].forEach(k => LS.del(k)); render(); }
async function entrar(emp) {
  S.emp = emp; LS.set('emp', JSON.stringify(emp)); S.tab = 'hoy'; S.hoy = S.inv = S.docs = null;
  S.perm = adm() ? [] : await api('permisos.mios').catch(() => []);
  if (!adm()) { const rm = await api('roles.mio').catch(() => null); if (rm) S.emp.rol_nombre = rm.nombre; }
  await refrescar(true);
}
/** Trae lo que las pantallas necesitan; cada dato respeta los permisos de la persona. */
/** Camino anterior (varias llamadas): solo se usa si el servidor aún no tiene la acción v2.refresco. */
async function refrescarViejo() {
  const seguro = p => p.catch(e => { S.aviso = e.message; return null; });
  S.aviso = null;
  const [cfg, bod, hoy, inv] = await Promise.all([seguro(api('config.listar')), seguro(api('bodegas.listar')), seguro(api('v2.hoy')), can('inv_ver') ? seguro(api('v2.inventario')) : null]);
  await cargarVoc().catch(() => { }); if (S.token && S.emp) S.plan = await api('plan.estado').catch(() => S.plan || null); if (S.token && S.emp) S.notifN = await api('notif.listar', { empresa_id: S.emp.id }).catch(() => S.notifN || null); if (S.sup === undefined && S.token) S.sup = !!((await api('plataforma.es').catch(() => ({}))).super);
  S.cfg = cfg || S.cfg || {}; S.bod = bod || []; S.hoy = hoy; S.inv = inv; S.docs = null; await cargarPend().catch(() => { });
}
async function refrescar(primera) {
  S.aviso = null;
  try { // una sola llamada trae todo (antes eran 8 o 9 seguidas)
    const pre = S.refPre && Date.now() - S.refPre.t < 15000 ? S.refPre.R : null; S.refPre = null;
    const R = pre || await api('v2.refresco', { voc: S.vocEmp !== (S.emp && S.emp.id) });
    if (R.voc) { S.voc = R.voc; S.vocEmp = S.emp && S.emp.id; S.campos = null; } armarVoc();
    if (R.plan) S.plan = R.plan; if (R.notif) S.notifN = R.notif;
    if (S.sup === undefined && S.token) S.sup = !!((await api('plataforma.es').catch(() => ({}))).super);
    S.cfg = R.cfg || S.cfg || {}; S.bod = R.bod || []; S.hoy = R.hoy; S.inv = R.inv; S.docs = null; S.pend = R.pend || { compras: [], recibir: [], ajustes: [] }; S.refT = Date.now();
    ['categorias', 'unidades', 'proveedores', 'clientes'].forEach(en => rcSembrar('maestro.listar', { entidad: en }, R[en])); rcSembrar('campos.listar', {}, R.campos); rcSembrar('bodegas.listar', {}, R.bod);
    if (R.errores && R.errores.length) S.aviso = R.errores[0];
  } catch (e) { if (/desconoc|no existe|acci[oó]n/i.test(e.message || '')) await refrescarViejo(); else { S.aviso = e.message; S.bod = S.bod || []; } }
  if (primera) { try { LS.set('emp', JSON.stringify(S.emp)); } catch (e) { /* nada */ } }
  render();
  if (S.aviso && S.token) toast(S.aviso, true);
}
const usaProd = () => S.cfg.usa_produccion === 'true', usaLotes = () => S.cfg.usa_lotes === 'true' || S.cfg.usa_vencimientos === 'true', usaVenc = () => S.cfg.usa_vencimientos === 'true';
/** Cierre del inventario inicial POR BODEGA (el cierre general antiguo cierra todas). */
const iniAbierta = id => S.cfg.inv_inicial_cerrado !== 'true' && !String(S.cfg.inv_inicial_bodegas_cerradas || '').split(',').includes(id);
const bodsIni = () => realBods().filter(b => iniAbierta(b.id));
const realBods = () => S.bod.filter(b => b.activa !== false && !['EN_TERCEROS', 'TRANSITO'].includes(b.finalidad));
const FINAL_TIPO = { MATERIA_PRIMA: 'MATERIA_PRIMA', PRODUCTO_TERMINADO: 'PRODUCTO_TERMINADO', REVENTA: 'MERCANCIA', INSUMO: 'MATERIA_PRIMA' };
const items = () => (S.inv && S.inv.items) || [];
const prod = id => items().find(p => p.id === id);
const VERBOS = {
  vender:  { t: 'Vender', ic: '🛒', d: 'Toca los productos y listo', perm: 'ventas_crear', vale: p => ['PRODUCTO_TERMINADO', 'REVENTA'].includes(p.tipo) && !p.granel && !p.no_vender, verbo: 'Vendes', doc: 'Comprobante de venta' },
  recibir: { t: 'Recibir', ic: '📥', d: 'Llegó mercancía', perm: 'compras_crear', vale: p => !(usaProd() && p.tipo === 'PRODUCTO_TERMINADO'), verbo: 'Recibes', doc: 'Nota de recepción' },
  producir:{ t: 'Producir', ic: '🍞', d: 'Fabricar y descontar materiales', perm: 'prod_crear', vale: p => p.tipo === 'PRODUCTO_TERMINADO' && !p.empaca, verbo: 'Produces', doc: 'Orden de producción cerrada' },
  mover:   { t: 'Trasladar', ic: '🔁', d: 'De una bodega a otra', perm: 'tras_crear', vale: p => p.stock > 0, verbo: 'Trasladas', doc: 'Orden de traslado' },
  inicial: { t: 'Stock inicial', ic: '📋', d: 'Lo que ya tienes, por bodega', perm: 'inv_inicial', vale: () => true, verbo: 'Cargas', doc: 'Acta de inventario inicial' },
  contar:  { t: 'Contar', ic: '🧮', d: 'Corregir lo que hay', perm: 'aj_crear', vale: () => true, verbo: 'Cuentas', doc: 'Acta de ajuste' }
};
const verbosDisponibles = () => Object.keys(VERBOS).filter(k => can(VERBOS[k].perm) && modOk(MOD_VERBO[k]) && (k !== 'producir' || usaProd()) && (k !== 'inicial' || bodsIni().length > 0));

/* ===== Pantalla base ===== */
function render() {
  const a = $('#app');
  if (!S.api) { a.innerHTML = vSetup(); return; }
  if (!S.token) { a.innerHTML = vAuth(); return; }
  if (!S.emp) { a.innerHTML = vEmpresas(); return; }
  const nav = [['hoy', '🏠', 'Hoy'], ['inv', '📦', 'Inventario'], ['hacer', '＋', 'Hacer', 'plus'], ['doc', '🧾', 'Documentos'], ['mas', '☰', 'Más']];
  a.innerHTML = `<header><div class="t"><b>${S.hoy && S.hoy.logo ? `<img src="${esc(S.hoy.logo)}" alt="" style="height:22px;width:auto;vertical-align:-5px;margin-right:8px;border-radius:4px;background:#fff">` : ''}${esc(S.emp.nombre)}</b><small>${esc(S.usuario ? S.usuario.nombre : '')}${adm() ? '' : ' · ' + esc(S.emp.rol_nombre || 'Miembro')}</small></div><button class="av" data-a="tab" data-p="mas" aria-label="Más">${esc((S.usuario && S.usuario.nombre || 'A')[0].toUpperCase())}</button></header>
    <main id="m"></main><nav>${nav.map(x => `<button class="${S.tab === x[0] ? 'on' : ''} ${x[3] || ''}" data-a="${x[0] === 'hacer' ? 'hacer' : 'tab'}" data-p="${x[0]}"><i>${x[1]}</i>${x[2]}</button>`).join('')}</nav><div id="sh"></div>`;
  $('#app').classList.toggle('enflujo', !!S.fl);
  if (S.fl) return pintaFlujo();
  $('#m').innerHTML = ({ hoy: vHoy, inv: vInv, doc: vDoc, mas: vMas }[S.tab] || vHoy)();
  if (S.tab === 'doc' && !S.docs) cargarDocs();
}
function abrir(h) { S.sheet = h; let sh = $('#sh'); if (!sh) { sh = document.createElement('div'); sh.id = 'sh'; $('#app').appendChild(sh); } sh.innerHTML = `<div class="sheet" data-a="fondo"><div>${h}</div></div>`; const f = sh.querySelector('input:not([type=checkbox]):not([type=hidden]),select'); if (f && !/Mobi|Android/i.test(navigator.userAgent)) f.focus(); }
function cerrar() { S.sheet = null; const sh = $('#sh'); if (sh) sh.innerHTML = ''; }
const vSetup = () => `<main class="center"><img src="alotar-marca.png" alt=""><h1>Conecta tu servidor</h1><p class="s">Pega la dirección (URL) de tu servidor de Apps Script.</p><input id="url" placeholder="https://script.google.com/macros/s/…/exec" inputmode="url" autocapitalize="none"><button class="btn" data-a="url">Guardar</button></main>`;
const vAuth = () => `<main class="center"><img src="alotar-marca.png" alt=""><h1>${S.modo === 'login' ? 'Entra a tu negocio' : 'Crea tu cuenta'}</h1><p class="s">${S.modo === 'login' ? 'Con tu correo y contraseña.' : 'Solo te toma un minuto.'}</p>
  ${S.modo === 'login' ? '' : '<label>Tu nombre</label><input id="a_nombre" autocomplete="name">'}<label>Correo</label><input id="a_email" type="email" autocomplete="email" autocapitalize="none"><label>Contraseña</label><input id="a_clave" type="password" autocomplete="${S.modo === 'login' ? 'current-password' : 'new-password'}" placeholder="${S.modo === 'login' ? '' : 'Mínimo 8 caracteres'}">
  <button class="btn" data-a="${S.modo === 'login' ? 'login' : 'registro'}">${S.modo === 'login' ? 'Entrar' : 'Crear cuenta'}</button><button class="link c" data-a="modo">${S.modo === 'login' ? 'No tengo cuenta' : 'Ya tengo cuenta'}</button>${S.modo === 'login' ? '<button class="link c" data-a="olvide">Olvidé mi contraseña</button>' : ''}<button class="link c" data-a="cambiarurl">Cambiar servidor</button></main>`;
function vEmpresas() {
  return `<main class="center"><img src="alotar-marca.png" alt=""><h1>Tus negocios</h1><p class="s">Hola, ${esc(S.usuario.nombre)}</p>
  ${S.empresas.map(e => `<button class="opt" data-a="empresa" data-p="${esc(e.id)}"><b>${esc(e.nombre)}</b><span>${esc(e.rol === 'ADMIN' ? 'Administrador' : e.rol_nombre || 'Miembro')}</span></button>`).join('')}
  <button class="btn" data-a="empnueva">＋ Crear un negocio nuevo</button><button class="link c" data-a="salir">Cerrar sesión</button></main>`;
}
const TIPOS_NEG = [['🍞', 'Alimentos', 'alimentos'], ['🏭', 'Manufactura', 'manufactura'], ['💊', 'Farmacia', 'farmacia'], ['🛒', 'Tienda', 'comercio'], ['🍽️', 'Restaurante', 'restaurante'], ['🩺', 'Consultorio', 'consultorio'], ['🧩', 'Otro', 'otro']];
function formEmpresaNueva() {
  abrir(`<h1>¿Qué tipo de negocio tienes?</h1><p class="s">Toca uno. Con eso dejamos todo listo para que empieces hoy.</p><div class="ty">${TIPOS_NEG.map(t => `<button data-a="emptipo" data-p="${t[2]}"><i>${t[0]}</i>${t[1]}</button>`).join('')}</div><button class="link c" data-a="x">Cancelar</button>`);
}

/* ===== Hoy ===== */
function vHoy() {
  const h = S.hoy || {}, bajo = h.bajo || [], vence = h.vence || [], ver = verbosDisponibles();
  const kp = [can('ventas_ver') ? `<div class="card kpi"><span>Vendido hoy</span><b>${money(h.vendido_hoy)}</b></div>` : '', can('inv_ver') ? `<div class="card kpi"><span>Productos</span><b>${fmt(h.productos)}</b></div>` : ''].join('');
  const vacio = can('inv_ver') && !(h.productos > 0);
  const sinCosto = can('costos_ver') ? items().filter(p => p.stock > 0 && !(p.costo > 0) && !(p.tipo === 'PRODUCTO_TERMINADO' && p.tiene_receta)).slice(0, 3) : [];
  return `<h1>Buen día, ${esc((S.usuario.nombre || '').split(' ')[0])}</h1><p class="s">Esto es lo que importa hoy.</p>${avisoPlan()}${S.aviso ? `<div class="note bad">${esc(S.aviso)}</div>` : ''}
  ${kp ? `<div class="row">${kp}</div>` : ''}
  ${vacio ? `<div class="card"><b>Empieza por tus productos</b><p class="sub" style="margin-top:4px">Crea el primero y desde ahí cargas lo que ya tienes. Todo lo demás se arma solo.</p>${can('productos_editar') ? '<button class="btn" data-a="nuevoprod">＋ Crear mi primer producto</button>' : ''}</div>` : ''}
  ${!vacio && can('inv_inicial') && bodsIni().length && items().length && items().every(p => p.stock <= 0) ? '<div class="card"><b>Carga lo que ya tienes</b><p class="sub" style="margin-top:4px">Tus productos están en cero. Registra el stock inicial de cada bodega.</p><button class="btn" data-a="verbo" data-p="inicial">📋 Cargar stock inicial</button></div>' : ''}
  ${hayPend() ? `<div class="card"><b>Tienes ${hayPend()} ${hayPend() === 1 ? 'pendiente' : 'pendientes'}</b><p class="sub" style="margin-top:4px">Compras o ajustes que esperan tu decisión.</p><button class="btn" data-a="pendientes">Ver pendientes</button></div>` : ''}
  ${bajo.length || vence.length || sinCosto.length ? `<h2>Necesita tu atención</h2><div class="card">${sinCosto.map(p => `<div class="li" data-a="detalle" data-p="${p.id}"><div class="t"><b>${esc(p.nombre)}</b><span>Tiene existencias pero costo $0</span></div><span class="tag warn">Sin costo</span></div>`).join('')}${bajo.map(p => `<div class="li" data-a="detalle" data-p="${p.id}"><div class="t"><b>${esc(p.nombre)}</b><span>Quedan ${fmt(p.stock)} ${esc(p.unidad)} · mínimo ${fmt(p.minimo)}</span></div><span class="tag bad">Reponer</span></div>`).join('')}${vence.map(p => `<div class="li" data-a="detalle" data-p="${p.id}"><div class="t"><b>${esc(p.nombre)}</b><span>${p.estado === 'vencido' ? 'Venció' : 'Vence'} ${esc(p.vence)}</span></div><span class="tag warn">${p.estado === 'vencido' ? 'Vencido' : 'Vence'}</span></div>`).join('')}</div>` : ''}
  ${ver.length ? `<h2>¿Qué vas a hacer?</h2><div class="acts">${ver.map((k, i) => `<button class="act ${i === 0 ? 'main' : ''}" data-a="verbo" data-p="${k}"><i>${VERBOS[k].ic}</i><b>${VERBOS[k].t}</b><span>${VERBOS[k].d}</span></button>`).join('')}</div>` : ''}
  ${(h.ultimos || []).length ? `<h2>Lo último</h2><div class="card">${h.ultimos.map(u => `<div class="li" data-a="docver" data-p="${esc(u.id)}"><div class="t"><b>${esc(u.etiqueta)} ${esc(u.numero)}</b><span>${esc(u.usuario)}</span></div><span class="tag">${esc(String(u.fecha).slice(11, 16) || '')}</span></div>`).join('')}</div>` : ''}`;
}

/* ===== Inventario ===== */
const ESTADO = { ok: ['Bien', 'ok'], bajo: ['Por reponer', 'bad'], vence: ['Vence pronto', 'warn'], vencido: ['Vencido', 'bad'] };
/** Saldo por bodega bajo cada producto (solo si el negocio tiene más de una bodega). */
function saldosBodega(p) {
  if (realBods().length < 2) return '';
  const mb = p.minb || {}, L = realBods().map(b => [b.nombre, (p.por_bodega && p.por_bodega[b.id]) || 0, b.id]).filter(x => x[1] !== 0 || mb[x[2]]);
  return L.length ? `<div class="chips" style="margin:6px 0 2px">${L.map(x => `<span class="tag ${(p.bajo_en || []).includes(x[2]) ? 'bad' : ''}">${esc(x[0])} <b>${fmt(x[1])}</b>${mb[x[2]] ? ` <small style="opacity:.8">· mín ${fmt(mb[x[2]])}</small>` : ''}</span>`).join('')}</div>` : '';
}
/* ===== Inventario: buscar, filtrar y ordenar ===== */
const ORDENES = [['nombre', 'Nombre A–Z'], ['nombre_d', 'Nombre Z–A'], ['sku', 'Código (SKU)'], ['cat', 'Categoría'], ['stock_a', 'Existencias: menos primero'], ['stock_d', 'Existencias: más primero']];
const TIPO_CORTO = { MATERIA_PRIMA: 'ingrediente', PRODUCTO_TERMINADO: 'terminado', INSUMO: 'insumo', REVENTA: 'reventa' };
const TIPO_TXT = { MATERIA_PRIMA: 'Ingredientes', PRODUCTO_TERMINADO: 'Producto terminado', INSUMO: 'Insumos', REVENTA: 'Reventa' };
const sinTil = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cmpTxt = (a, b) => String(a || '').localeCompare(String(b || ''), 'es', { numeric: true, sensitivity: 'base' });
S.orden = LS.get('orden') || 'nombre'; S.fcat = ''; S.fsub = ''; S.ftipo = ''; S.pmax = 80;
const hayFiltros = () => !!(S.q.trim() || S.filtro !== 'todos' || S.fcat || S.fsub || S.ftipo);
/** Productos que cumplen la búsqueda y los filtros, ya ordenados. */
function invFiltrada() {
  const ws = sinTil(S.q).split(/\s+/).filter(Boolean);
  const L = items().filter(p => (S.filtro === 'todos' || (S.filtro === 'bajo' && p.estado === 'bajo') || (S.filtro === 'vence' && (p.estado === 'vence' || p.estado === 'vencido')) || (S.filtro === 'sin' && !(p.stock > 0)))
    && (!S.fcat || p.categoria === S.fcat) && (!S.fsub || p.subcategoria === S.fsub) && (!S.ftipo || p.tipo === S.ftipo)
    && (!ws.length || ws.every(w => sinTil([p.nombre, p.sku, p.codigo_barras, p.categoria, p.subcategoria].join(' ')).includes(w))));
  const o = S.orden, por = { nombre: (a, b) => cmpTxt(a.nombre, b.nombre), nombre_d: (a, b) => cmpTxt(b.nombre, a.nombre), sku: (a, b) => cmpTxt(a.sku, b.sku) || cmpTxt(a.nombre, b.nombre),
    cat: (a, b) => cmpTxt(a.categoria, b.categoria) || cmpTxt(a.nombre, b.nombre), stock_a: (a, b) => (a.stock - b.stock) || cmpTxt(a.nombre, b.nombre), stock_d: (a, b) => (b.stock - a.stock) || cmpTxt(a.nombre, b.nombre) };
  return L.sort(por[o] || por.nombre);
}
function filaInv(p) {
  const e = ESTADO[p.estado], pc = Math.min(100, p.minimo > 0 ? p.stock / (p.minimo * 3) * 100 : (p.stock > 0 ? 100 : 0));
  return `<div class="li" data-a="detalle" data-p="${p.id}"><div class="t"><b>${p.sku ? `<span class="skuc">${esc(p.sku)}</span>` : ''}${esc(p.nombre)}</b><span>${esc(p.categoria)}${p.subcategoria ? ' › ' + esc(p.subcategoria) : ''}${p.vence ? ' · vence ' + esc(p.vence) : ''}${p.no_vender ? ' · no se vende' : ''} · tipo: ${esc(TIPO_CORTO[p.tipo] || '')}</span>${saldosBodega(p)}<div class="bar"><i class="${e[1] === 'ok' ? '' : e[1]}" style="width:${pc}%"></i></div></div><div style="text-align:right"><b>${fmt(p.stock)}</b> <span class="sub">${esc(p.unidad)}</span><br><span class="tag ${e[1]}">${e[0]}</span></div></div>`;
}
function listaInv() {
  const L = invFiltrada(), V = L.slice(0, S.pmax); let h = '', ult = null;
  V.forEach(p => { if (S.orden === 'cat' && p.categoria !== ult) { ult = p.categoria; h += `<div class="grp">${esc(p.categoria || 'Sin categoría')} <span>${L.filter(x => x.categoria === p.categoria).length}</span></div>`; } h += filaInv(p); });
  if (!L.length) return `<p class="sub" style="padding:14px;text-align:center">No hay productos con esa búsqueda o filtros.${hayFiltros() ? '<br><button class="link" data-a="invlimpiar">Quitar filtros</button>' : ''}</p>`;
  return h + (L.length > V.length ? `<button class="link" style="width:100%;padding:12px" data-a="invmas">Ver más (${L.length - V.length} restantes)</button>` : '');
}
/** Línea «N de M productos» con el acceso a quitar los filtros. */
function cuentaInv() { const n = invFiltrada().length, m = items().length; return `${n === m ? m + ' productos' : n + ' de ' + m + ' productos'}${hayFiltros() ? ' · <button class="link" style="display:inline;padding:0" data-a="invlimpiar">Quitar filtros</button>' : ''}`; }
function repintaInv() { const l = $('#lst'); if (!l) return; l.innerHTML = listaInv(); const c = $('#cnt'); if (c) c.innerHTML = cuentaInv(); }
function vInv() {
  if (!can('inv_ver')) return '<h1>Inventario</h1><p class="s">Tu rol no ve existencias.</p>';
  const cats = Array.from(new Set(items().map(p => p.categoria).filter(Boolean))).sort(cmpTxt), tipos = Array.from(new Set(items().map(p => p.tipo)));
  if (S.fcat && !cats.includes(S.fcat)) S.fcat = '';
  const subs = Array.from(new Set(items().filter(p => p.subcategoria && (!S.fcat || p.categoria === S.fcat)).map(p => p.subcategoria))).sort(cmpTxt);
  if (S.fsub && !subs.includes(S.fsub)) S.fsub = '';
  const sel = (id, ops, v) => `<select id="${id}" style="margin:0">${ops.map(o => `<option value="${esc(o[0])}" ${o[0] === v ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  return `<h1>Inventario</h1><div class="codbox"><input id="iq" type="search" placeholder="🔍 Buscar por nombre, código o categoría" value="${esc(S.q)}" autocomplete="off"><button class="btn mini" data-a="escbuscar" aria-label="Escanear">📷</button></div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">${sel('i_ord', ORDENES, S.orden)}${sel('i_cat', [['', 'Todas las categorías']].concat(cats.map(c => [c, c])), S.fcat)}${subs.length ? sel('i_sub', [['', 'Todas las subcategorías']].concat(subs.map(c => [c, c])), S.fsub) : ''}${tipos.length > 1 ? sel('i_tipo', [['', 'Todos los tipos']].concat(tipos.map(t => [t, TIPO_TXT[t] || t])), S.ftipo) : ''}</div>
  <div class="chips">${[['todos', 'Todos'], ['bajo', 'Por reponer'], ['vence', 'Por vencer'], ['sin', 'Sin existencias']].map(f => `<button class="tag ${S.filtro === f[0] ? 'ok' : ''}" style="padding:8px 14px;font-size:13px;cursor:pointer" data-a="filtro" data-p="${f[0]}">${f[1]}</button>`).join('')}</div>
  <div class="sub" id="cnt" style="margin:0 0 6px">${cuentaInv()}</div>
  <div class="card" id="lst">${listaInv()}</div>${can('productos_editar') ? '<div style="height:64px"></div><div class="fabbar fabd"><div><button class="fab" data-a="nuevoprod" aria-label="Nuevo producto">＋ Nuevo producto</button></div></div>' : ''}`;
}

/* ===== Producto: todo desde aquí ===== */
async function detalle(id) {
  const r = await api('v2.producto', { id }), p = r.producto, verb = k => can(VERBOS[k].perm) && VERBOS[k].vale(p) && (k !== 'producir' || usaProd());
  abrir(`<h1>${esc(p.nombre)}</h1><p class="s">Categoría: ${esc(p.categoria)}${p.subcategoria ? ' › ' + esc(p.subcategoria) : ''} · <b>${fmt(p.stock)} ${esc(p.unidad)}</b>${p.precio ? ' · precio ' + money(p.precio) : ''}${can('costos_ver') ? ' · costo ' + money(p.costo) : ''}</p>
    ${can('costos_ver') && p.stock > 0 && !(p.costo > 0) && !(p.tipo === 'PRODUCTO_TERMINADO' && p.tiene_receta) ? `<div class="note bad">Este producto tiene existencias pero <b>costo $0</b>: el valor del inventario y el margen salen en cero. ${can('productos_editar') ? '<button class="link" data-a="editarprod" data-p="' + p.id + '">Escribir el costo</button>' : ''}</div>` : ''}
    <p class="sub" style="margin:4px 0">${[p.sku ? 'Código ' + esc(p.sku) : '', p.codigo_barras ? 'Barras ' + esc(p.codigo_barras) : '', 'Tipo de inventario: ' + (TIPO_TXT[p.tipo] || ''), p.minimo > 0 ? 'Avisar bajo ' + fmt(p.minimo) : ''].filter(Boolean).join(' · ')}</p>
    <span class="tag ${ESTADO[p.estado][1]}">${ESTADO[p.estado][0]}</span>${p.vence ? ` <span class="tag">vence ${esc(p.vence)}</span>` : ''}
    <div class="row" style="margin-top:6px">${['recibir', 'vender'].filter(verb).map(k => `<button class="btn" data-a="verbo" data-p="${k}|${p.id}">${VERBOS[k].ic} ${VERBOS[k].t}</button>`).join('')}</div>
    <div class="row">${['contar', 'mover'].filter(verb).map(k => `<button class="btn g" data-a="verbo" data-p="${k}|${p.id}">${VERBOS[k].ic} ${VERBOS[k].t}</button>`).join('')}</div>
    ${can('inv_inicial') && bodsIni().length ? `<button class="btn g" data-a="iniprod" data-p="${p.id}">📋 Cargar existencias iniciales por bodega</button>` : ''}
    ${verb('producir') ? `<button class="btn g" data-a="verbo" data-p="producir|${p.id}">🍞 Producir este producto</button>` : ''}
    ${r.bodegas.length ? `<h2>Dónde está</h2><div class="card">${r.bodegas.map(b => `<div class="li"><div class="t"><b>${esc(b.nombre)}</b></div><b>${fmt(b.cantidad)}</b></div>`).join('')}</div>` : ''}
    ${p.tipo === 'PRODUCTO_TERMINADO' ? `<h2>Receta</h2><div class="card">${r.receta.length ? r.receta.map(c => `<div class="li"><div class="t"><b>${esc(c.nombre)}</b><span>hay ${fmt(c.stock)}</span></div><span>${fmt(c.cantidad)}${c.merma_pct ? ' +' + c.merma_pct + '%' : ''}</span></div>`).join('') + `<div class="sub" style="margin-top:6px">por cada ${fmt(r.rendimiento)} ${esc(p.unidad)}</div>` : '<p class="sub">Aún no tiene receta: sin ella no se puede producir ni conocer su costo.</p>'}${can('productos_editar') && usaProd() ? `<button class="btn g" data-a="receta" data-p="${p.id}">${r.receta.length ? 'Editar receta' : 'Definir de qué está hecho'}</button>` : ''}</div>` : ''}
    ${(p.codigo_barras || p.sku) ? `<h2>Código</h2><div class="card"><div class="bcprev">${svgBarras(p.codigo_barras || p.sku, 48)}</div><button class="link" data-a="etq" data-p="${p.id}">🖨 Imprimir etiquetas</button></div>` : ''}
    ${(() => { const K = kardexLista(r.kardex); return K.length ? `<h2>Últimos movimientos</h2><div class="card">${K.map(k => `<div class="li" style="cursor:default"><div class="t"><b>${esc(k.titulo)}</b><span>${esc(k.sub)}</span></div><b style="color:var(--${k.signo > 0 ? 'ok' : k.signo < 0 ? 'bad' : 'mut'})">${k.signo > 0 ? '+' : k.signo < 0 ? '−' : ''}${fmt(k.cantidad)}</b></div>`).join('')}</div>` : ''; })()}
    ${can('productos_editar') ? `<button class="btn g" data-a="editarprod" data-p="${p.id}">✏️ Editar producto</button><button class="btn g" data-a="dupprod" data-p="${p.id}">📄 Duplicar producto</button><button class="link c" data-a="prodestado" data-p="${p.id}|0">Desactivar este producto</button>` : ''}${can('productos_eliminar') ? btnElim('productos', p.id, p.nombre) : ''}<button class="link c" data-a="x">Cerrar</button>`);
}
const TIPO_MOV = { ENTRADA_INICIAL: 'Stock inicial', ENTRADA_COMPRA: 'Compra recibida', SALIDA_VENTA: 'Venta', ENTRADA_DEVOLUCION: 'Devolución', ENTRADA_PRODUCCION: 'Producción', SALIDA_PRODUCCION: 'Se usó en producción', AJUSTE_POSITIVO: 'Ajuste (sobra)', AJUSTE_NEGATIVO: 'Ajuste (falta)', AJUSTE: 'Ajuste', CONTEO: 'Conteo', ANULACION: 'Anulación', ENTRADA_TRASLADO: 'Traslado: llega', SALIDA_TRASLADO: 'Traslado: sale', ENVIO_MAQUILA: 'Envío a maquila', DEVOLUCION_MAQUILA: 'Regreso de maquila' };
/** Ordena el kardex para leerlo: oculta el paso «En tránsito» y junta cada traslado en una sola línea («Guamo → Bogotá»). */
function kardexLista(rows) {
  const trans = id => (S.bod.find(b => b.id === id) || {}).finalidad === 'TRANSITO';
  const R = rows.filter(k => !trans(k.bodega_id)), out = [], usado = new Set();
  R.forEach((k, i) => {
    if (usado.has(i)) return;
    const dia = String(k.fecha).slice(0, 10);
    if (k.tipo === 'ENTRADA_TRASLADO') {
      const j = R.findIndex((x, n) => n > i && !usado.has(n) && x.tipo === 'SALIDA_TRASLADO' && x.cantidad === k.cantidad);
      if (j >= 0) { usado.add(j); out.push({ titulo: 'Traslado ' + R[j].bodega + ' → ' + k.bodega, sub: dia + ' · ' + (k.numero || ''), signo: 0, cantidad: k.cantidad }); return; }
    }
    out.push({ titulo: TIPO_MOV[k.tipo] || String(k.tipo || '').replace(/_/g, ' ').toLowerCase(), sub: dia + ' · ' + k.bodega + (k.numero ? ' · ' + k.numero : ''), signo: k.signo, cantidad: k.cantidad });
  });
  return out.slice(0, 10);
}
/** Abre la versión clásica (equipo, roles, permisos, campos propios…). Busca en las carpetas donde puede estar publicada. */
async function abrirClasica() {
  for (const ruta of ['clasica/', '../clasica/', '../pwa/']) {
    try { const r = await fetch(ruta + 'index.html', { cache: 'no-store' }); if (r.ok && /ALOTAR|Inventario/i.test((await r.text()).slice(0, 4000))) { location.href = ruta; return; } } catch (e) { /* sigue con la siguiente ruta */ }
  }
  abrir(`<h1>Falta publicar la versión clásica</h1><p class="s">Las opciones avanzadas (equipo, roles, permisos, campos propios) viven en la versión clásica, que aún no está publicada junto a esta app.</p>
    <p class="sub">En tu repositorio de GitHub crea la carpeta <b>clasica</b> y sube dentro el contenido de la carpeta <b>pwa</b> del zip (o sube la carpeta <b>sitio_github</b> completa, que ya trae todo en su lugar). Luego vuelve a tocar «Opciones avanzadas».</p><button class="btn" data-a="x">Entendido</button>`);
}
const OPC_NEG = [['usa_produccion', '🍞 Fabrico lo que vendo', 'Activa recetas y la acción «Producir».'], ['usa_lotes', '🏷️ Control por lote', 'Sabes de qué lote salió cada producto.'], ['usa_vencimientos', '⏳ Fechas de vencimiento', 'Avisos de lo que vence pronto (incluye lotes).'], ['usa_formulas', '💊 Fórmulas médicas', 'Fórmulas para pacientes y dispensación por ventas contra la fórmula.']];
function abrirNeg() { negocioPantalla(); }
function negocioPantalla() {
  const C = S.cfg || {};
  abrir(`<h1>${esc(S.emp.nombre)}</h1><p class="s">Tipo de negocio: ${esc((TIPOS_NEG.find(t => t[2] === S.emp.tipo_negocio) || ['', S.emp.tipo_negocio || ''])[1])} · Tu rol: ${adm() ? 'Administrador' : esc(S.emp.rol_nombre || 'Miembro')}</p>
    ${adm() ? `<h2>¿Cómo trabajas?</h2><div class="card">${OPC_NEG.map(o => `<div class="chk" style="margin:8px 0;align-items:flex-start"><input type="checkbox" class="on_" data-o="${o[0]}" id="o_${o[0]}" ${C[o[0]] === 'true' ? 'checked' : ''}><label for="o_${o[0]}" style="margin:0;color:var(--tx)">${o[1]}<br><span class="sub">${o[2]}</span></label></div>`).join('')}</div>${adm() && C.usa_formulas === 'true' ? formCfgHtml() : ''}` : ''}
    ${logoHtml()}
    <button class="link c" data-a="x">Cerrar</button>`);
}
function cierreIni() {
  abrir(`<h1>Cerrar inventario inicial</h1><p class="s">Cierra cada bodega cuando termines de cargar lo que tiene. Desde ese momento su stock solo cambia por compras, traslados, ventas, producción y ajustes. Las demás bodegas pueden seguir cargando.</p>
    <div class="card">${realBods().map(b => `<div class="li" style="cursor:default"><div class="t"><b>${esc(b.nombre)}</b><span>${iniAbierta(b.id) ? 'Abierta: puedes cargar stock inicial' : 'Cerrada'}</span></div>${iniAbierta(b.id) ? `<button class="btn mini" data-a="cerrarini1" data-p="${esc(b.id)}">Cerrar</button>` : '<span class="tag ok">🔒 Cerrada</span>'}</div>`).join('')}</div><button class="link c" data-a="x">Listo</button>`);
}
/* ===== Pendientes, devoluciones, anulaciones, equipo y roles (antes solo en la versión clásica) ===== */
const nomProd = id => (prod(id) || {}).nombre || id;
const nomBod = id => (S.bod.find(b => b.id === id) || {}).nombre || '';
const hayPend = () => S.pend ? S.pend.compras.length + S.pend.recibir.length + S.pend.ajustes.length : 0;
/** Lo que espera una decisión o una recepción. Cada lista respeta los permisos de la persona. */
async function cargarPend() {
  const P = { compras: [], recibir: [], ajustes: [] }, pr = [];
  if (can('compras_aprobar') || can('compras_recibir')) pr.push(api('compras.listar').then(L => { if (can('compras_aprobar')) P.compras = L.filter(o => o.estado === 'SOLICITADA'); if (can('compras_recibir')) P.recibir = L.filter(o => ['APROBADA', 'RECIBIDA_PARCIAL'].includes(o.estado)); }).catch(() => { }));
  if (can('aj_aprobar')) pr.push(api('ajustes.listar').then(L => { P.ajustes = L.filter(a => a.estado === 'PENDIENTE'); }).catch(() => { }));
  await Promise.all(pr); S.pend = P;
}
function pendientes() {
  const P = S.pend || { compras: [], recibir: [], ajustes: [] };
  const fila = (t, s, btns) => `<div class="li" style="cursor:default;align-items:flex-start"><div class="t"><b>${esc(t)}</b><span>${esc(s)}</span></div><div style="display:flex;gap:6px">${btns}</div></div>`;
  const lineas = d => d.map(l => nomProd(l.producto_id) + ' × ' + fmt(l.cantidad)).join(', ');
  abrir(`<h1>Pendientes</h1><p class="s">Lo que espera tu decisión.</p>
    ${hayPend() ? '' : '<div class="card"><p class="sub">No hay nada pendiente. 🎉</p></div>'}
    ${P.compras.length ? `<h2>Compras por aprobar</h2><div class="card">${P.compras.map(o => fila('Compra ' + o.numero, lineas(o.detalle) + ' · ' + money(o.total), `<button class="btn mini" data-a="pendok" data-p="compra|${esc(o.id)}">Aprobar</button><button class="btn mini g" data-a="pendno" data-p="compra|${esc(o.id)}">No</button>`)).join('')}</div>` : ''}
    ${P.recibir.length ? `<h2>Compras por recibir</h2><div class="card">${P.recibir.map(o => fila('Compra ' + o.numero, nomBod(o.bodega_destino_id) + ' · ' + lineas(o.detalle.filter(l => l.cantidad - l.recibido > 1e-9)), `<button class="btn mini" data-a="pendrec" data-p="${esc(o.id)}">Recibir</button>`)).join('')}</div>` : ''}
    ${P.ajustes.length ? `<h2>Ajustes por aprobar</h2><div class="card">${P.ajustes.map(a => fila('Ajuste ' + a.numero, nomBod(a.bodega_id) + ' · ' + a.tipo.toLowerCase() + ' · ' + esc(a.motivo), `<button class="btn mini" data-a="pendok" data-p="ajuste|${esc(a.id)}">Aprobar</button><button class="btn mini g" data-a="pendno" data-p="ajuste|${esc(a.id)}">No</button>`)).join('')}</div>` : ''}
    <button class="link c" data-a="x">Cerrar</button>`);
}
async function pendRecibir(id) {
  const o = S.pend.recibir.find(x => x.id === id), L = o.detalle.filter(l => l.cantidad - l.recibido > 1e-9);
  S.pr = { id, lineas: L };
  abrir(`<h1>Recibir compra ${esc(o.numero)}</h1><p class="s">Llega a ${esc(nomBod(o.bodega_destino_id))}. Confirma lo que llegó.</p>
    ${L.map((l, i) => { const p = prod(l.producto_id) || {}; return `<div class="card"><b>${esc(nomProd(l.producto_id))}</b><div class="row"><div><label>Cantidad recibida</label><input data-pr="${i}|cantidad" type="number" inputmode="decimal" value="${l.cantidad - l.recibido}"></div>${p.maneja_lote || p.maneja_vencimiento ? `<div><label>Lote</label><input data-pr="${i}|lote" placeholder="Automático"></div>` : ''}</div>${p.maneja_vencimiento ? `<label>Vence</label><input data-pr="${i}|vencimiento" type="date">` : ''}</div>`; }).join('')}
    <button class="btn" data-a="pendrec2">Confirmar recepción</button><button class="link c" data-a="pendientes">Volver</button>`);
  S.pr.vals = L.map(l => ({ producto_id: l.producto_id, cantidad: l.cantidad - l.recibido, lote: '', vencimiento: '' }));
}
async function devolverLista() {
  const L = (await api('ventas.listar')).filter(v => ['CONFIRMADA', 'DEVUELTA_PARCIAL'].includes(v.estado)).slice(0, 30);
  abrir(`<h1>Devolver una venta</h1><p class="s">Elige la venta que se devuelve.</p><div class="card">${L.map(v => `<div class="li" data-a="devsel" data-p="${esc(v.id)}"><div class="t"><b>Venta ${esc(v.numero)}</b><span>${esc(String(v.fecha).slice(0, 16).replace('T', ' '))} · ${v.detalle.map(l => nomProd(l.producto_id)).join(', ')}</span></div><b>${money(v.total)}</b></div>`).join('') || '<p class="sub">No hay ventas para devolver.</p>'}</div><button class="link c" data-a="x">Cerrar</button>`);
  S.vtas = L;
}
function devolverVenta(id) {
  const v = S.vtas.find(x => x.id === id); S.dv = { id, vals: {} };
  abrir(`<h1>Venta ${esc(v.numero)}</h1><p class="s">Escribe cuánto devuelve el cliente de cada producto.</p>
    ${v.detalle.filter(l => l.cantidad - (l.devuelto || 0) > 1e-9).map(l => `<div class="li" style="cursor:default"><div class="t"><b>${esc(nomProd(l.producto_id))}</b><span>vendidos ${fmt(l.cantidad)}${l.devuelto ? ' · ya devueltos ' + fmt(l.devuelto) : ''}</span></div><input data-dv="${esc(l.producto_id)}" type="number" inputmode="decimal" min="0" placeholder="0" style="width:90px"></div>`).join('')}
    <label>Motivo</label><input id="dv_m" placeholder="Ej.: El cliente se arrepintió"><button class="btn" data-a="devok">Registrar devolución</button><button class="link c" data-a="dev">Volver</button>`);
}
async function equipoPantalla() {
  const [E, R, pv] = await Promise.all([api('equipo.listar'), api('roles.listar'), api('maestro.listar', { entidad: 'puntos_venta' })]);
  S.eq = { E, R, pv: pv.filter(x => x.activo !== false) };
  const nr = id => id === 'ADMIN' ? 'Administrador' : ((R.roles.find(r => r.id === id) || {}).nombre || id);
  abrir(`<h1>Equipo</h1><p class="s">Quién puede entrar y qué hace cada uno.</p><div class="card">${E.map(m => `<div class="li" data-a="miembro" data-p="${esc(m.id)}"><div class="t"><b>${esc(m.nombre || m.email)}</b><span>${esc(m.email || '')} · ${esc(nr(m.rol))}</span></div><span class="tag ${m.activo ? 'ok' : 'bad'}">${m.activo ? 'Activo' : 'Inactivo'}</span></div>`).join('')}</div>
    <button class="btn" data-a="miembronuevo">＋ Agregar persona</button><button class="link c" data-a="x">Cerrar</button>`);
}
const opcionesRol = sel => ['<option value="ADMIN"' + (sel === 'ADMIN' ? ' selected' : '') + '>Administrador</option>'].concat(S.eq.R.roles.map(r => `<option value="${esc(r.id)}" ${r.id === sel ? 'selected' : ''}>${esc(r.nombre)}</option>`)).join('');
function miembroForm(id) {
  const m = id ? S.eq.E.find(x => x.id === id) : null; S.eq.cur = id;
  abrir(`<h1>${m ? esc(m.nombre || m.email) : 'Agregar persona'}</h1>${m ? `<p class="s">${esc(m.email || '')}</p>` : '<p class="s">Si ya tiene cuenta, entra con su correo. Si no, se le crea con la contraseña temporal que escribas: dásela y que la cambie.</p><label>Nombre</label><input id="mb_n" autocomplete="off"><label>Correo</label><input id="mb_e" type="email" autocapitalize="none"><label>Contraseña temporal (mínimo 8)</label><input id="mb_c" type="text" autocomplete="off">'}
    <label>Rol</label><select id="mb_r">${opcionesRol(m ? m.rol : 'ADMIN' === '' ? '' : (S.eq.R.roles[0] || {}).id)}</select>
    ${S.eq.pv.length ? `<label>Punto de venta (opcional)</label><select id="mb_p"><option value="">Ninguno</option>${S.eq.pv.map(p => `<option value="${esc(p.id)}" ${m && m.punto_venta_id === p.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select>` : ''}
    <button class="btn" data-a="miembroguardar">${m ? 'Guardar cambios' : 'Agregar'}</button>
    ${m ? `<button class="btn g" data-a="miembroestado">${m.activo ? 'Desactivar (ya no puede entrar)' : 'Activar de nuevo'}</button><button class="link" data-a="miembroborrar" style="color:var(--bad)">Quitar del equipo</button>` : ''}<button class="link c" data-a="equipo">Volver</button>`);
}
async function rolesPantalla() {
  const R = await api('roles.listar'); S.rl = R;
  abrir(`<h1>Roles y permisos</h1><p class="s">Un rol decide qué puede hacer cada persona. El administrador siempre puede todo.</p><div class="card">${R.roles.map(r => `<div class="li" data-a="rol" data-p="${esc(r.id)}"><div class="t"><b>${esc(r.nombre)}</b><span>${r.miembros} ${r.miembros === 1 ? 'persona' : 'personas'} · ${r.permisos.length} permisos</span></div><span class="tag">›</span></div>`).join('') || '<p class="sub">Aún no hay roles.</p>'}</div>
    ${R.plantillas.length ? `<h2>Crear desde una sugerencia</h2>${R.plantillas.map(p => `<button class="opt" data-a="rolplantilla" data-p="${esc(p.id)}"><b>${esc(p.nombre)}</b><span>${esc(p.descripcion)}</span></button>`).join('')}` : ''}
    <button class="btn g" data-a="rolnuevo">＋ Crear un rol desde cero</button><button class="link c" data-a="x">Cerrar</button>`);
}
function rolForm(id) {
  const r = id ? S.rl.roles.find(x => x.id === id) : { nombre: '', descripcion: '', permisos: [], miembros: 0 }; S.rl.cur = id || '';
  const grupos = {}; S.rl.catalogo.forEach(c => { (grupos[c.grupo] = grupos[c.grupo] || []).push(c); });
  abrir(`<h1>${id ? esc(r.nombre) : 'Nuevo rol'}</h1><label>Nombre</label><input id="rl_n" value="${esc(r.nombre)}" placeholder="Ej.: Bodeguero"><label>Descripción (opcional)</label><input id="rl_d" value="${esc(r.descripcion || '')}">
    ${Object.keys(grupos).map(g => `<h2>${esc(g)}</h2><div class="card">${grupos[g].map(c => `<div class="chk" style="margin:6px 0"><input type="checkbox" class="rp" id="rp_${esc(c.id)}" value="${esc(c.id)}" ${r.permisos.includes(c.id) ? 'checked' : ''}><label for="rp_${esc(c.id)}" style="margin:0;color:var(--tx)">${esc(c.etiqueta)}${c.ayuda ? `<br><span class="sub">${esc(c.ayuda)}</span>` : ''}</label></div>`).join('')}</div>`).join('')}
    <button class="btn" data-a="rolguardar">Guardar rol</button>${id ? '<button class="link" data-a="roleliminar" style="color:var(--bad)">Eliminar este rol</button>' : ''}<button class="link c" data-a="roles">Volver</button>`);
}
const ACC_ADMIN = {
  pendientes: async () => { await cargarPend(); pendientes(); },
  pendok: async p => { const [t, id] = p.split('|'); if (t === 'compra') await api('compras.aprobar', { id, aprobar: true }); else await api('ajustes.aprobar', { id, aprobar: true }); await cargarPend(); await refrescar(); pendientes(); toast('Aprobado'); },
  pendno: p => { const [t, id] = p.split('|'); abrir(`<h1>¿Por qué no?</h1><p class="s">Se le avisa a quien lo pidió.</p><label>Motivo</label><input id="pn_m" placeholder="Ej.: Hay que volver a contar"><button class="btn" data-a="pendno2" data-p="${p}">Rechazar</button><button class="link c" data-a="pendientes">Volver</button>`); },
  pendno2: async p => { const [t, id] = p.split('|'), motivo = $('#pn_m').value.trim(); if (!motivo) throw new Error('Escribe el motivo.'); await api(t === 'compra' ? 'compras.aprobar' : 'ajustes.aprobar', { id, aprobar: false, motivo }); await cargarPend(); await refrescar(); pendientes(); toast('Rechazado'); },
  pendrec: p => pendRecibir(p),
  pendrec2: async () => { const lineas = S.pr.vals.filter(v => v.cantidad > 0); await api('compras.recibir', { id: S.pr.id, lineas }); await cargarPend(); await refrescar(); pendientes(); toast('Compra recibida'); },
  dev: () => devolverLista(), devsel: p => devolverVenta(p),
  devok: async () => { const L = $$('[data-dv]').map(i => ({ producto_id: i.dataset.dv, cantidad: num(i.value) })).filter(l => l.cantidad > 0); if (!L.length) throw new Error('Escribe cuánto devuelve el cliente de al menos un producto.'); const m = $('#dv_m').value.trim(); if (!m) throw new Error('Escribe el motivo de la devolución.'); await api('ventas.devolver', { id: S.dv.id, motivo: m, lineas: L }); await refrescar(); cerrar(); toast('Devolución registrada'); },
  anular: p => abrir(`<h1>Anular documento</h1><p class="s">No se borra: se crea un movimiento contrario y el documento queda marcado como anulado.</p><label>Motivo</label><input id="an_m" placeholder="Ej.: Cantidad mal digitada"><button class="btn" data-a="anular2" data-p="${esc(p)}">Anular</button><button class="link c" data-a="x">Cancelar</button>`),
  anular2: async p => { const m = $('#an_m').value.trim(); if (!m) throw new Error('Escribe el motivo de la anulación.'); await api('inventario.anular', { id: p, motivo: m }); S.docs = null; await refrescar(); cerrar(); toast('Documento anulado'); },
  equipo: () => equipoPantalla(), miembro: p => miembroForm(p), miembronuevo: () => miembroForm(''),
  miembroguardar: async () => {
    const id = S.eq.cur, rol = $('#mb_r').value, pvid = $('#mb_p') ? $('#mb_p').value : '';
    if (id) await api('equipo.actualizar', { id, rol, punto_venta_id: pvid });
    else { const n = $('#mb_n').value.trim(), e = $('#mb_e').value.trim(), c = $('#mb_c').value; if (!n || !e) throw new Error('Escribe el nombre y el correo.'); await api('equipo.agregar', { nombre: n, email: e, clave: c, rol, punto_venta_id: pvid }); }
    await equipoPantalla(); toast(id ? 'Cambios guardados' : 'Persona agregada');
  },
  miembroestado: async () => { const m = S.eq.E.find(x => x.id === S.eq.cur); await api('equipo.actualizar', { id: m.id, activo: !m.activo }); await equipoPantalla(); toast(m.activo ? 'Desactivado' : 'Activado'); },
  miembroborrar: p => abrir(`<h1>¿Quitar del equipo?</h1><p class="s">Ya no podrá entrar a este negocio. Si ya hizo movimientos, mejor desactívalo.</p><button class="btn" data-a="miembroborrar2" style="background:var(--bad);color:#fff">Sí, quitar</button><button class="link c" data-a="equipo">Cancelar</button>`),
  miembroborrar2: async () => { await api('equipo.eliminar', { id: S.eq.cur }); await equipoPantalla(); toast('Quitado del equipo'); },
  roles: () => rolesPantalla(), rol: p => rolForm(p), rolnuevo: () => rolForm(''),
  rolplantilla: async p => { await api('roles.guardar', { plantilla: p }); await rolesPantalla(); toast('Rol creado: revisa sus permisos'); },
  rolguardar: async () => { const perms = $$('.rp').filter(c => c.checked).map(c => c.value), n = $('#rl_n').value.trim(); await api('roles.guardar', { id: S.rl.cur || undefined, nombre: n, descripcion: $('#rl_d').value.trim(), permisos: perms }); await rolesPantalla(); toast('Rol guardado'); },
  roleliminar: async () => { await api('roles.eliminar', { id: S.rl.cur }); await rolesPantalla(); toast('Rol eliminado'); }
};
const QUE_ES = [['REVENTA', '🛒', 'Lo compro y lo vendo', 'Mercancía de reventa'], ['PRODUCTO_TERMINADO', '🍞', 'Lo fabrico yo', 'Producto terminado, listo para vender'], ['GRANEL', '🥣', 'Lo fabrico a granel', 'Se envasa o empaca después (ej.: litros por empacar)'], ['MATERIA_PRIMA', '🧂', 'Es un ingrediente', 'Entra en lo que fabrico'], ['INSUMO', '📦', 'Es un insumo', 'Material de empaque, limpieza, herramientas']];
const NOMCAT = { INSUMO: 'Insumos', MATERIA_PRIMA: 'Ingredientes', PRODUCTO_TERMINADO: 'Producto terminado', REVENTA: 'Mercancía' };
function queEs() {
  const op = QUE_ES.filter(x => usaProd() || x[0] === 'REVENTA' || x[0] === 'INSUMO');
  abrir(`<h1>Nuevo producto</h1><p class="s">¿Qué es?</p>${op.map(x => `<button class="opt" data-a="nuevoprod2" data-p="${x[0]}"><b>${x[1]} ${x[2]}</b><span>${x[3]}</span></button>`).join('')}${usaProd() ? '' : `<div class="note" style="margin-top:10px"><b>¿También fabricas lo que vendes?</b><br>${adm() ? 'Actívalo y te mostramos ingredientes, productos fabricados y a granel.' : 'Pídele al administrador que active «Fabrico lo que vendo» en Más → Mi negocio.'}</div>${adm() ? '<button class="btn g" data-a="actprod">Sí, activar producción</button>' : ''}`}<button class="link c" data-a="x">Cancelar</button>`);
}
async function unidades() { if (!S.unid) S.unid = await api('maestro.listar', { entidad: 'unidades' }); return S.unid.filter(u => u.activa !== false); }

/** Elige la categoría automática de un producto nuevo según lo que es. Nunca mete una reventa en «Producto terminado», ni al revés. */
const CAT_PALABRAS = { REVENTA: /reventa|mercanc/i, PRODUCTO_TERMINADO: /terminado|granel|preparacion|platos|dietario/i, MATERIA_PRIMA: /ingred|materia/i, INSUMO: /empaque|insumo|desechable/i };
function catParaTipo(cats, tipo, granel) {
  const acepta = c => c.activa !== false && !c.padre_id && (!c.tipos || String(c.tipos).split(',').includes(tipo));
  const choca = c => Object.keys(CAT_PALABRAS).some(t => t !== tipo && CAT_PALABRAS[t].test(c.nombre) && !CAT_PALABRAS[tipo].test(c.nombre));
  let L = cats.filter(acepta).filter(c => !choca(c));
  if (tipo === 'PRODUCTO_TERMINADO') L = L.filter(c => /granel/i.test(c.nombre) === granel);
  const exacta = c => String(c.tipos || '') === tipo ? 0 : 1, nombre = c => CAT_PALABRAS[tipo].test(c.nombre) ? 0 : 1;
  return L.sort((a, b) => nombre(a) - nombre(b) || exacta(a) - exacta(b))[0] || null;
}
async function formProd(tipo, id, copia) {
  let p = {};
  if (copia) { p = Object.assign({}, copia, { nombre: copia.nombre + ' (copia)', sku: '', codigo_barras: '' }); tipo = p.tipo; }
  if (id) { p = prodCompleto(id) || (await api('maestro.listar', { entidad: 'productos' })).find(x => x.id === id) || {}; tipo = p.tipo; }
  S.pf = { tipo, id: id || '' };
  const [und, exH, todasCats] = await Promise.all([unidades(), extraHtml('productos', p.extra), api('maestro.listar', { entidad: 'categorias' })]); // en paralelo: una sola espera
  const catsP = todasCats.filter(c => c.activa !== false && !c.padre_id && (!c.tipos || String(c.tipos).split(',').includes(tipo)) || c.id === p.categoria_id), catAuto = id || copia ? p.categoria_id : (catParaTipo(catsP, tipo, false) || {}).id || '';
  S.pfCats = catsP; S.pfTodas = todasCats;
  abrir(`<h1>${id ? 'Editar' : 'Nuevo'} producto</h1><p class="s">${id ? esc(p.nombre) + ' · <b>Tipo de inventario: ' + (['REVENTA', 'PRODUCTO_TERMINADO'].includes(p.tipo) ? '</b><select id="pf_tp" style="margin:4px 0"><option value="REVENTA" ' + (p.tipo === 'REVENTA' ? 'selected' : '') + '>Reventa: lo compro y lo vendo tal cual</option><option value="PRODUCTO_TERMINADO" ' + (p.tipo === 'PRODUCTO_TERMINADO' ? 'selected' : '') + '>Producto terminado: lo fabrico yo (tiene fórmula)</option></select> El <b>tipo</b> dice cómo se maneja; la <b>categoría de producto</b> dice qué es (más abajo).' : esc(TIPO_TXT[p.tipo] || p.tipo) + '</b> (no se puede cambiar; la <b>categoría de producto</b> sí, más abajo)') : copia ? 'Copia de «' + esc(copia.nombre) + '»: cambia lo que haga falta.' : 'Solo lo básico: el resto lo completas después.'}</p>
    <label>Nombre</label><input id="pf_n" value="${esc(p.nombre || '')}" placeholder="Ej.: Pan tajado" autocomplete="off" maxlength="120" data-v="1">
    <label>Código interno (SKU)</label><input id="pf_s" value="${esc(p.sku || '')}" placeholder="Escríbelo tú, ej.: ALF-001" autocomplete="off" autocapitalize="characters" maxlength="30" data-v="1">
    <div class="row"><div><label>Unidad</label><select id="pf_u">${und.map(u => `<option value="${esc(u.id)}" ${u.id === p.unidad_id || (!p.unidad_id && u.codigo === 'und') ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}</select></div>
    ${['REVENTA', 'PRODUCTO_TERMINADO'].includes(tipo) ? `<div><label>Precio de venta</label><input id="pf_p" type="number" inputmode="decimal" min="0" step="any" data-v="1" value="${esc(p.precio || '')}" placeholder="0"></div>` : ''}</div>
    <label>Categoría de producto</label><p class="sub">Dice <b>qué es</b> (Lociones, Bebidas, Medicamentos…). La bodega donde lo guardes debe tener esta categoría marcada.</p><select id="pf_k">${catsP.map(c => `<option value="${esc(c.id)}" ${c.id === catAuto ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}${id ? '' : `<option value="" ${catAuto ? '' : 'selected'}>Nueva: ${esc(NOMCAT[tipo])}</option>`}</select><div id="pf_sw">${subSelHtml(catAuto, p.subcategoria_id)}</div>
    ${can('costos_ver') ? `<label>Costo por unidad (opcional)</label><input id="pf_c" type="number" inputmode="decimal" min="0" step="any" data-v="1" value="${esc(p.costo_promedio || '')}" placeholder="0">` : ''}
    <label>${realBods().length > 1 ? 'Mínimo general: avísame cuando en total queden menos de (opcional)' : 'Avísame cuando queden menos de (opcional)'}</label><input id="pf_m" type="number" inputmode="decimal" min="0" step="any" data-v="1" value="${esc(p.stock_minimo || '')}" placeholder="Ej.: 10">
    ${realBods().length > 1 ? `<label>Mínimo por bodega (opcional)</label><p class="sub">Te avisa cuando en <b>esa bodega</b> queden menos de esta cantidad, aunque en total haya suficiente. Déjalo vacío donde no lo necesites.</p><div class="ibs">${realBods().map(b => `<div><label class="ibc"><span>${esc(b.nombre)}</span><input class="mb" data-b="${esc(b.id)}" type="number" inputmode="decimal" min="0" step="any" placeholder="—" value="${esc((p.minb || {})[b.id] || '')}"></label><small class="sg" data-b="${esc(b.id)}" style="display:block;min-height:16px;margin-top:3px"></small></div>`).join('')}</div>` : ''}
    <label>Código de barras</label><div class="codbox"><input id="pf_b" value="${esc(p.codigo_barras || '')}" placeholder="Si lo dejas vacío, se genera solo al guardar" autocomplete="off" maxlength="40" data-v="1"><button class="btn mini" data-a="escbar" aria-label="Escanear">📷</button></div><button class="link" data-a="genbar">✨ Generar ahora</button><p class="sub" style="margin:2px 0 8px">Si el producto ya trae código de barras, escanéalo con 📷. Si no, déjalo vacío: el sistema crea uno para imprimir tus etiquetas.</p>
    ${usaLotes() ? `<div class="chk"><input type="checkbox" id="pf_l" ${p.maneja_lote !== false && (id ? p.maneja_lote : true) ? 'checked' : ''}><label for="pf_l" style="margin:0;color:var(--tx)">Llevar control por lote</label></div>` : ''}
    ${usaVenc() ? `<div class="chk"><input type="checkbox" id="pf_v" ${id ? (p.maneja_vencimiento ? 'checked' : '') : 'checked'}><label for="pf_v" style="margin:0;color:var(--tx)">Tiene fecha de vencimiento</label></div>` : ''}
    ${['PRODUCTO_TERMINADO', 'REVENTA'].includes(tipo) ? `<div class="chk"><input type="checkbox" id="pf_nv" ${p.no_vender ? 'checked' : ''}><label for="pf_nv" style="margin:0;color:var(--tx)">No se vende (es un componente de otros productos: no aparece en Vender)</label></div>` : ''}
    ${tipo === 'PRODUCTO_TERMINADO' && usaProd() ? `<div class="chk"><input type="checkbox" id="pf_g" ${p.granel || p.es_granel ? 'checked' : ''}><label for="pf_g" style="margin:0;color:var(--tx)">Es un producto a granel (se envasa o empaca antes de venderse)</label></div>` : ''}
    ${!id && can('inv_inicial') && (bodsIni().length || (!realBods().length && adm())) ? `<h3 class="sec">¿Ya tienes de este producto?</h3><p class="sub">Escribe cuánto hay hoy en cada bodega. Deja en blanco donde no haya.</p>
      ${filasBodegas()}${usaVenc() ? '<div id="pf_sv" style="display:block"><label>Fecha de vencimiento de lo que hay</label><input id="pf_sd" type="date" data-v="1"></div>' : ''}` : ''}
    ${usaForm() && ['REVENTA', 'PRODUCTO_TERMINADO'].includes(tipo) ? posHtml(p) : ''}${exH}
    <button class="btn" data-a="guardarprod">Guardar producto</button><button class="link c" data-a="x">Cancelar</button>`);
  // Sugerencias de mínimo por bodega (según lo que ha salido): se piden aparte para no demorar la apertura
  if (id && realBods().length > 1) api('minimos.sugeridos', { producto_id: id }).then(r => (r.items || []).forEach(q => { const el = $$('.sg').find(z => z.dataset.b === q.bodega_id); if (el) el.innerHTML = `Sugerido <b>${fmt(q.sugerido)}</b> <button class="link" style="display:inline;padding:0 4px" data-a="usasug" data-p="${esc(q.bodega_id)}|${q.sugerido}">Usar</button>`; })).catch(() => {});
}
/** Datos del producto para el formulario, tomados de la lista que ya está en pantalla (evita pedir toda la tabla al servidor). Null si no alcanza. */
/** Subcategorías (un nivel) de una categoría principal, para el formulario de producto. */
const subSelHtml = (catId, sel) => { const L = (S.pfTodas || []).filter(c => c.activa !== false && c.padre_id && c.padre_id === catId);
  return L.length ? `<label>Subcategoría (opcional)</label><select id="pf_sk"><option value="">Sin subcategoría</option>${L.map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>` : ''; };
function prodCompleto(id) {
  const it = items().find(x => x.id === id); if (!it || !it.unidad_id || !it.categoria_id) return null;
  return { id: it.id, nombre: it.nombre, sku: it.sku, codigo_barras: it.codigo_barras, tipo: it.tipo, categoria_id: it.categoria_id, minb: it.minb || {}, subcategoria_id: it.subcategoria_id || '', unidad_id: it.unidad_id, precio: it.precio, costo_promedio: it.costo, stock_minimo: it.minimo,
    maneja_lote: it.maneja_lote, maneja_vencimiento: it.maneja_vencimiento, es_granel: it.granel, no_vender: it.no_vender, extra: it.extra, posologia: it.posologia };
}
/** Reglas de cada campo del formulario de producto. Devuelven el mensaje de error, o '' si el campo está bien. */
const EAN_OK = c => { if (!/^(\d{8}|\d{12}|\d{13})$/.test(c)) return true; let t = 0; c.slice(0, -1).split('').reverse().forEach((x, i) => { t += Number(x) * (i % 2 === 0 ? 3 : 1); }); return String((10 - t % 10) % 10) === c.slice(-1); };
const nrmP = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const esUnd = () => { const u = (S.unid || []).find(x => x.id === ($('#pf_u') || {}).value); return !!u && /^(und|unidad|unidades|u|par|pares|doc)$/i.test(String(u.codigo || '')); };
const PF_REGLAS = {
  pf_n: v => { v = v.replace(/\s+/g, ' ').trim(); if (!v) return 'Escribe el nombre del producto.'; if (v.length < 2) return 'El nombre es muy corto (mínimo 2 letras).'; if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]/.test(v)) return 'El nombre debe tener letras o números.';
    const o = items().find(x => x.id !== S.pf.id && nrmP(x.nombre) === nrmP(v)); return o ? `Ya existe «${o.nombre}» (código ${o.sku}).` : ''; },
  pf_s: v => { v = v.trim(); if (!v) return 'Escribe el código interno (SKU).'; if (/\s/.test(v)) return 'El SKU no puede tener espacios. Usa guion: ALF-001.'; if (!/^[A-Za-z0-9][A-Za-z0-9._\-\/]*$/.test(v)) return 'Solo letras, números y los signos - _ . /';
    const o = items().find(x => x.id !== S.pf.id && (nrmP(x.sku) === nrmP(v) || (x.codigo_barras && nrmP(x.codigo_barras) === nrmP(v)))); return o ? `Ese código ya lo usa «${o.nombre}».` : ''; },
  pf_p: v => { if (v === '') return ''; const n = Number(v); return !isFinite(n) ? 'Escribe un número.' : n < 0 ? 'El precio no puede ser negativo.' : n > 999999999999 ? 'El precio es demasiado grande.' : ''; },
  pf_c: v => { if (v === '') return ''; const n = Number(v); return !isFinite(n) ? 'Escribe un número.' : n < 0 ? 'El costo no puede ser negativo.' : n > 999999999999 ? 'El costo es demasiado grande.' : ''; },
  pf_m: v => { if (v === '') return ''; const n = Number(v); return !isFinite(n) ? 'Escribe un número.' : n < 0 ? 'No puede ser negativo.' : n > 999999999999 ? 'Es demasiado grande.' : (esUnd() && !Number.isInteger(n)) ? 'Esta unidad se cuenta en enteros (sin decimales).' : ''; },
  pf_b: v => { v = v.replace(/\s+/g, ''); if (!v) return ''; if (!/^[A-Za-z0-9.\-\/]{1,40}$/.test(v)) return 'Solo letras, números y los signos - . /'; if (!EAN_OK(v)) return 'El último dígito no coincide: revisa el código o escanéalo de nuevo.';
    const o = items().find(x => x.id !== S.pf.id && (nrmP(x.codigo_barras) === nrmP(v) || nrmP(x.sku) === nrmP(v))); return o ? `Ese código ya lo usa «${o.nombre}».` : ''; },
  pf_sd: v => { const filas = $$('.sib').some(i => num(i.value) > 0); return filas && $('#pf_v') && $('#pf_v').checked && !v ? 'Escribe la fecha de vencimiento de lo que ya tienes.' : ''; }
};
/** Muestra u oculta el mensaje de error debajo de un campo. */
function pfMarca(el, msg) {
  el.classList.toggle('bad', !!msg); el.setAttribute('aria-invalid', msg ? 'true' : 'false');
  const host = el.closest('.codbox') || el; let fe = host.nextElementSibling; if (!fe || !fe.classList.contains('fe')) { fe = document.createElement('div'); fe.className = 'fe'; fe.setAttribute('role', 'alert'); host.after(fe); }
  fe.textContent = msg || '';
}
/** Revisa todos los campos; marca los que fallan y lleva el cursor al primero. Devuelve true si todo está bien. */
function pfValidar() {
  let primero = null;
  Object.keys(PF_REGLAS).forEach(id => { const el = $('#' + id); if (!el) return; const m = PF_REGLAS[id](el.value); pfMarca(el, m); if (m && !primero) primero = el; });
  $$('.sib').forEach(i => { const n = i.value === '' ? 0 : Number(i.value), m = !isFinite(n) || n < 0 ? 'No puede ser negativo.' : (esUnd() && !Number.isInteger(n)) ? 'Esta unidad se cuenta en enteros.' : ''; pfMarca(i, m); if (m && !primero) primero = i; });
  if (primero) { primero.scrollIntoView({ block: 'center' }); primero.focus(); toast(((primero.closest('.codbox') || primero).nextElementSibling || {}).textContent || 'Revisa los campos marcados en rojo.', true); return false; }
  return true;
}
document.addEventListener('focusout', e => { const t = e.target; if (S.pf && t && t.dataset && t.dataset.v && PF_REGLAS[t.id]) pfMarca(t, PF_REGLAS[t.id](t.value)); });
document.addEventListener('input', e => { const t = e.target; if (S.pf && t && t.classList && t.classList.contains('bad') && PF_REGLAS[t.id]) pfMarca(t, PF_REGLAS[t.id](t.value)); });
/* ---- Validaciones de clientes, proveedores, unidades, categorías, puntos de venta, bodegas ---- */
const vNombre = (v, max) => { v = v.replace(/\s+/g, ' ').trim(); return !v ? 'Escribe el nombre.' : v.length < 2 ? 'El nombre es muy corto (mínimo 2 letras).' : v.length > max ? `Máximo ${max} caracteres.` : !/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]/.test(v) ? 'El nombre debe tener letras o números.' : ''; };
const vTel = v => { v = v.trim(); if (!v) return ''; const d = v.replace(/\D/g, ''); return !/^[0-9+\-\s().]+$/.test(v) ? 'Solo números y los signos + - ( ).' : d.length < 7 || d.length > 15 ? 'Debe tener entre 7 y 15 números.' : ''; };
const vMail = v => { v = v.trim(); return !v ? '' : v.length > 100 ? 'Es demasiado largo.' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Correo no válido (ej.: nombre@empresa.com).'; };
const vNit = (v, ent) => { v = v.trim().toUpperCase(); if (!v) return ''; if (!/^[A-Z0-9][A-Z0-9.\-]{3,19}$/.test(v)) return 'De 4 a 20 caracteres: letras, números, punto o guion (sin espacios).';
  const o = (S.cfL || []).find(x => x.id !== (S.cfId || '') && x.activo !== false && String(x.nit || '').toUpperCase() === v); return o ? `Ya está registrado para «${o.nombre}».` : ''; };
const vMax = (v, max) => v.trim().length > max ? `Máximo ${max} caracteres.` : '';
/** Regla de cada campo `cf_*` según el catálogo que se edita. */
function reglaCat(ent, campo, v) {
  const rep = (k, f) => { const o = (S.cfL || []).find(x => x.id !== (S.cfId || '') && sinTilde(x[k]) === sinTilde(f) && x.activo !== false && x.activa !== false); return o ? `Ya existe «${o[k]}».` : ''; };
  if (campo === 'nombre') { const m = vNombre(v, ent === 'unidades' ? 40 : ent === 'proveedores' || ent === 'clientes' ? 120 : 60); return m || rep('nombre', v); }
  if (campo === 'codigo') return !v.trim() ? 'Escribe el código.' : !/^[A-Za-z0-9._\-\/]{1,10}$/.test(v.trim()) ? 'Hasta 10 letras o números, sin espacios.' : rep('codigo', v);
  if (campo === 'nit') return vNit(v, ent);
  if (campo === 'telefono') return vTel(v);
  if (campo === 'email') return vMail(v);
  if (campo === 'contacto') return vMax(v, 80);
  if (campo === 'direccion') return vMax(v, 200);
  if (campo === 'descripcion') return vMax(v, 200);
  if (campo === 'prefijo_doc') return v.trim() && !/^[A-Za-z0-9]{1,5}$/.test(v.trim()) ? 'Hasta 5 letras o números, sin espacios.' : '';
  return '';
}
/** Revisa una lista de [id, mensaje]; marca los campos con error y lleva el cursor al primero. */
function marcarErrores(L) {
  let primero = null; L.forEach(([id, m]) => { const el = $('#' + id); if (!el) return; pfMarca(el, m); if (m && !primero) primero = el; });
  if (primero) { primero.scrollIntoView({ block: 'center' }); primero.focus(); toast(((primero.closest('.codbox') || primero).nextElementSibling || {}).textContent || 'Revisa los campos marcados en rojo.', true); return false; }
  return true;
}
const reglaDe = id => { if (id.startsWith('cf_') && S.cfEnt) return v => reglaCat(S.cfEnt, id.slice(3), v); if (id === 'bf_n') return v => vNombre(v, 60) || ((S.bod || []).find(b => b.id !== (S.bfId || '') && sinTilde(b.nombre) === sinTilde(v)) ? 'Ya existe una bodega con ese nombre.' : ''); if (id === 'bf_d') return v => vMax(v, 200); if (id === 'tn') return v => vNombre(v, 120); if (id === 'tt') return vTel; return null; };
document.addEventListener('focusout', e => { const t = e.target, r = t && t.id && t.dataset && t.dataset.w ? reglaDe(t.id) : null; if (r) pfMarca(t, r(t.value)); });
document.addEventListener('input', e => { const t = e.target, r = t && t.classList && t.classList.contains('bad') && t.id ? reglaDe(t.id) : null; if (r) pfMarca(t, r(t.value)); });
/** Guarda el producto con todo lo que antes había que decidir: categoría (se crea si falta), SKU (se sugiere). */
async function guardarProd() {
  if (!pfValidar()) return;
  const n = $('#pf_n').value.replace(/\s+/g, ' ').trim();
  const { tipo, id } = S.pf, bar = $('#pf_b').value.trim();
  let reg = {};
  if (id) reg = { id }; // al editar basta con el id y lo que cambió: el servidor completa el resto con lo guardado
  else {
    let cats = S.pfCats || await api('maestro.listar', { entidad: 'categorias' }), cat = $('#pf_k') && $('#pf_k').value ? { id: $('#pf_k').value } : ($('#pf_k') ? null : catParaTipo(cats, tipo, !!($('#pf_g') && $('#pf_g').checked)));
    if (!cat) { const r = await api('maestro.guardar', { entidad: 'categorias', registro: { nombre: NOMCAT[tipo], tipos: tipo, padre_id: '', descripcion: '', extra: {} } }); cat = { id: r.id }; }
    reg = { tipo, categoria_id: cat.id, sku: $('#pf_s').value.trim().toUpperCase() };
  }
  const filas = $('.sib') ? leerFilas() : [], venc = $('#pf_sd') ? $('#pf_sd').value : '', si = filas.length;
  if (si && $('#pf_v') && $('#pf_v').checked && !venc) throw new Error('Escribe la fecha de vencimiento de lo que ya tienes.');
  if (id && $('#pf_k') && $('#pf_k').value) reg.categoria_id = $('#pf_k').value;
  if (id && $('#pf_tp') && $('#pf_tp').value !== tipo) reg.tipo = $('#pf_tp').value;
  reg.subcategoria_id = $('#pf_sk') ? $('#pf_sk').value : '';
  if (id && $('#pf_s') && $('#pf_s').value.trim()) reg.sku = $('#pf_s').value.trim().toUpperCase();
  Object.assign(reg, { nombre: n, unidad_id: $('#pf_u').value, codigo_barras: bar.replace(/\s+/g, ''), stock_minimo: num($('#pf_m').value) });
  if ($('#pf_p')) reg.precio = num($('#pf_p').value); if ($('#pf_c')) reg.costo_promedio = num($('#pf_c').value);
  reg.es_granel = !!($('#pf_g') && $('#pf_g').checked); reg.no_vender = !!($('#pf_nv') && $('#pf_nv').checked); if ($('#pf_l')) reg.maneja_lote = $('#pf_l').checked; if ($('#pf_v')) { reg.maneja_vencimiento = $('#pf_v').checked; if (reg.maneja_vencimiento) reg.maneja_lote = true; }
  reg.extra = await extraLeer('productos'); if ($('[data-ps]')) reg.posologia = posLeer();
  const r = await api('maestro.guardar', { entidad: 'productos', registro: reg, _ref: si ? 0 : 1 });
  S.unid = null; let aviso = '', avMin = '';
  // Mínimos por bodega: solo se envían si cambiaron
  if ($$('.mb').length) { const nuevo = {}, prev = (id && prod(id) && prod(id).minb) || {}; let dif = false;
    $$('.mb').forEach(i => { const v = num(i.value) || 0; nuevo[i.dataset.b] = v; if ((prev[i.dataset.b] || 0) !== v) dif = true; });
    if (dif) { try { await api('minimos.guardar', { producto_id: r.id || id, minimos: nuevo, _ref: 0 }); } catch (e) { avMin = 'Producto guardado, pero no se pudieron guardar los mínimos por bodega: ' + e.message; } } }
  if (si) { try { await cargarInicial(r.id, filas, reg.costo_promedio || 0, venc); } catch (e) { aviso = e.message; } }
  await refrescar(); cerrar();
  if (aviso) { toast('Producto creado, pero no se pudo cargar el stock: ' + aviso + ' Hazlo desde su ficha.', true); return; }
  if (avMin) toast(avMin, true);
  if (id) return avMin ? undefined : toast('Producto actualizado');
  if (S.fl && S.fl.paso === 1 && prod(r.id) && VERBOS[S.fl.k].vale(prod(r.id))) { S.fl.c[r.id] = S.fl.k === 'contar' ? '' : 1; if (S.fl.k === 'contar') delete S.fl.c[r.id]; pintaFlujo(); return toast('Producto creado y agregado'); }
  abrir(`<div class="big">✅</div><h1 style="text-align:center">«${esc(n)}» creado</h1><p class="s" style="text-align:center">¿Qué sigue?</p>
    ${can('compras_crear') && tipo !== 'PRODUCTO_TERMINADO' ? `<button class="btn" data-a="verbo" data-p="recibir|${r.id}">📥 Cargar lo que ya tengo</button>` : can('aj_crear') ? `<button class="btn" data-a="verbo" data-p="contar|${r.id}">🧮 Cargar lo que ya tengo</button>` : ''}
    ${tipo === 'PRODUCTO_TERMINADO' && usaProd() && can('productos_editar') ? `<button class="btn" data-a="receta" data-p="${r.id}">🍞 Definir de qué está hecho</button>` : ''}
    <button class="btn g" data-a="nuevoprod2" data-p="${tipo}">Crear otro</button><button class="link c" data-a="x">Listo</button>`);
}
/** Una fila por bodega para escribir cuánto hay hoy; `hay` muestra lo que ya tiene el producto. */
function filasBodegas(hay) {
  if (!realBods().length) return `<div class="card"><div class="li" style="cursor:default"><div class="t"><b>Bodega principal</b><span>se crea sola al guardar</span></div><input class="sib" data-b="__nueva__" type="number" inputmode="decimal" min="0" placeholder="0" style="width:100px"></div></div>`;
  return `<div class="card">${bodsIni().map(b => `<div class="li" style="cursor:default"><div class="t"><b>${esc(b.nombre)}</b>${hay && hay[b.id] ? `<span>ya hay ${fmt(hay[b.id])}</span>` : ''}</div><input class="sib" data-b="${esc(b.id)}" type="number" inputmode="decimal" min="0" placeholder="0" style="width:100px"></div>`).join('')}</div>`;
}
const leerFilas = () => $$('.sib').map(i => ({ bodega_id: i.dataset.b, cantidad: num(i.value) })).filter(f => f.cantidad > 0);
/** Carga el stock inicial de un producto en varias bodegas (una acta por bodega). Agrega la categoría a la bodega si falta. */
async function cargarInicial(pid, filas, costo, venc, lote) {
  const cat = (await api('maestro.listar', { entidad: 'productos' })).find(x => x.id === pid);
  for (const f of filas) {
    if (f.bodega_id === '__nueva__') { // el negocio aún no tiene bodegas: se crea la principal con todas las categorías
      if (!adm()) throw new Error('Aún no hay bodegas. Pídele al administrador que cree la primera.');
      const cats = (await api('maestro.listar', { entidad: 'categorias' })).filter(c => c.activa !== false && !c.padre_id).map(c => c.id);
      const nb = await api('bodegas.guardar', { nombre: 'Bodega principal', finalidad: 'MERCANCIA', descripcion: '', categorias: cats });
      S.bod = await api('bodegas.listar'); f.bodega_id = nb.id || (S.bod.find(b => b.nombre === 'Bodega principal') || {}).id;
    }
    let bo = S.bod.find(b => b.id === f.bodega_id);
    if (bo && !(bo.categorias || []).includes(cat.categoria_id)) {
      if (!adm()) throw new Error('La bodega «' + bo.nombre + '» no guarda este tipo de producto. Pídele al administrador que la habilite.');
      await api('bodegas.guardar', { id: bo.id, nombre: bo.nombre, finalidad: bo.finalidad, descripcion: bo.descripcion || '', categorias: (bo.categorias || []).concat(cat.categoria_id) });
      S.bod = await api('bodegas.listar');
    }
    await api('inventario.inicial', { bodega_id: f.bodega_id, motivo: 'Inventario inicial', lineas: [{ producto_id: pid, cantidad: f.cantidad, costo: costo || 0, lote: lote || '', vencimiento: venc || '' }] });
  }
}
function skuNuevo(nombre) {
  const pre = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
  const n = Math.max(0, ...items().map(p => String(p.sku).toUpperCase()).filter(s => s.startsWith(pre + '-')).map(s => parseInt(s.split('-')[1], 10) || 0)) + 1;
  return pre + '-' + String(n).padStart(3, '0');
}
function codigoPropio() {
  let n = 0; items().forEach(p => { const c = String(p.codigo_barras || ''); if (/^20\d{11}$/.test(c)) n = Math.max(n, Number(c.slice(2, 12))); });
  const b = '20' + String(n + 1).padStart(10, '0'); return b + eanDig(b);
}
async function formReceta(id) {
  const p = prod(id), r = await api('v2.producto', { id }), comp = items().filter(x => x.id !== id && x.tipo !== 'REVENTA');
  S.rc = { id, filas: r.receta.length ? r.receta.map(c => ({ componente_id: c.componente_id, cantidad: c.cantidad, merma_pct: c.merma_pct })) : [{}], rend: r.rendimiento || 1 };
  pintaReceta(p, comp);
}
function pintaReceta(p, comp) {
  const R = S.rc; comp = comp || items().filter(x => x.id !== R.id && x.tipo !== 'REVENTA');
  // etapas de manufactura: el granel solo lleva ingredientes; si se arma desde un granel, solo ese granel + insumos
  const idG = R.filas.map(f => prod(f.componente_id)).find(x => x && x.granel);
  const permitido = (c, f) => p.granel ? c.tipo === 'MATERIA_PRIMA' : (idG && !(f.componente_id === idG.id) ? c.tipo === 'INSUMO' : true);
  const ayuda = p.granel ? 'Un producto a granel se hace solo con <b>ingredientes</b>. Los insumos de empaque van en el producto terminado.' : idG ? 'Se empaca desde «' + esc(idG.nombre) + '»: agrega solo los <b>insumos</b> (frasco, tapa, etiqueta…).' : '';
  abrir(`<h1>¿De qué está hecho?</h1><p class="s">${esc(p.nombre)}: lo que se gasta para hacer <b>${fmt(R.rend)} ${esc(p.unidad)}</b>.</p>
    ${R.filas.map((f, i) => `<div class="card"><label style="margin-top:0">${p.granel ? 'Ingrediente' : 'Granel, ingrediente o insumo'}</label><select data-rc="${i}|componente_id"><option value="">— elige —</option>${comp.filter(c => permitido(c, f)).map(c => `<option value="${esc(c.id)}" ${c.id === f.componente_id ? 'selected' : ''}>${esc(c.nombre)} (${esc(c.unidad)})</option>`).join('')}</select>
      <div class="row"><div><label>Cantidad</label><input data-rc="${i}|cantidad" type="number" inputmode="decimal" min="0" value="${esc(f.cantidad || '')}"></div><div><label>Merma % (opcional)</label><input data-rc="${i}|merma_pct" type="number" inputmode="decimal" min="0" value="${esc(f.merma_pct || '')}"></div></div>
      ${R.filas.length > 1 ? `<button class="link" data-a="rcquitar" data-p="${i}">Quitar</button>` : ''}</div>`).join('')}
    ${ayuda ? `<p class="sub">${ayuda}</p>` : ''}<button class="btn g" data-a="rcmas">＋ Agregar otro</button><button class="btn" data-a="rcguardar">Guardar receta</button><button class="link c" data-a="x">Cancelar</button>`);
}
async function guardarReceta() {
  const R = S.rc, comps = R.filas.filter(f => f.componente_id); if (!comps.length) throw new Error('Agrega al menos un ingrediente.');
  comps.forEach(c => { if (!(num(c.cantidad) > 0)) throw new Error('Escribe la cantidad de cada ingrediente.'); });
  const full = (await api('maestro.listar', { entidad: 'productos' })).find(x => x.id === R.id);
  await api('maestro.guardar', { entidad: 'productos', registro: Object.assign({}, full, { receta: { rendimiento: R.rend || 1, componentes: comps.map(c => ({ componente_id: c.componente_id, cantidad: num(c.cantidad), merma_pct: num(c.merma_pct) })) } }) });
  await refrescar(); cerrar(); toast('Receta guardada');
}

/* ===== Hacer: una pregunta por pantalla, siempre tres pasos ===== */
function hacer() {
  const ver = verbosDisponibles(); if (!ver.length) return toast('Tu rol solo consulta: no tiene acciones para hacer.', true);
  abrir(`<h1>¿Qué quieres hacer?</h1><p class="s">Elige y te guiamos paso a paso.</p><div class="acts">${ver.map(k => `<button class="act" data-a="verbo" data-p="${k}"><i>${VERBOS[k].ic}</i><b>${VERBOS[k].t}</b></button>`).join('')}</div><button class="link c" data-a="x">Cerrar</button>`);
}
function flujo(k, pre) {
  cerrar();
  if (!S.inv) return toast('Primero crea un producto.', true);
  S.fl = { k, paso: 1, c: {}, x: {}, q: '' }; if (pre) S.fl.c[pre] = 1; S.tab = 'hoy'; render();
}
/** Texto de existencias de un producto: total y, si hay varias bodegas, cuánto hay en cada una. En «Stock inicial» resalta la bodega elegida. */
/** Stock inicial: cantidades que se van escribiendo por bodega para cada producto ({bodega_id: cantidad}); el total queda en F.c. */
/** Bodegas que se muestran al cargar el stock inicial: todas, o solo la que se eligió arriba. */
function bodsFil() { const f = S.fl && S.fl.x.bfil, bs = bodsIni(); return f && f !== 'all' && bs.some(b => b.id === f) ? bs.filter(b => b.id === f) : bs; }
function ibDe(p) {
  const F = S.fl; F.ib = F.ib || {};
  if (!F.ib[p.id]) { F.ib[p.id] = {}; if (F.c[p.id] > 0) { const b0 = bodsIni().find(b => !(p.ini || {})[b.id]); if (b0) F.ib[p.id][b0.id] = F.c[p.id]; } } // producto elegido antes de escribir cantidades
  return F.ib[p.id];
}
function hayTxt(p, F) {
  const bs = realBods(), pb = p.por_bodega || {}, u = esc(p.unidad);
  if (bs.length < 2) return `Hay ${fmt(p.stock)} ${u}`;
  const con = bs.filter(x => (pb[x.id] || 0) > 0);
  return `Hay ${fmt(p.stock)} ${u}${con.length === 1 ? ' en ' + esc(con[0].nombre) : con.length ? ' · ' + con.map(x => `${esc(x.nombre)} ${fmt(pb[x.id])}`).join(' · ') : ''}`;
}
/** Orden de la lista de Stock inicial: nombre, código, categoría, pendientes primero o con más existencias. */
function ordenIni(a, b, o) {
  const cmp = (x, y) => String(x || '').localeCompare(String(y || ''), 'es', { sensitivity: 'base', numeric: true });
  if (o === 'nombre_d') return cmp(b.nombre, a.nombre);
  if (o === 'sku') return cmp(a.sku, b.sku) || cmp(a.nombre, b.nombre);
  if (o === 'cat') return cmp(a.categoria, b.categoria) || cmp(a.nombre, b.nombre);
  if (o === 'pend') { const pe = p => bodsFil().some(bo => !(p.ini || {})[bo.id]) ? 0 : 1; return pe(a) - pe(b) || cmp(a.nombre, b.nombre); }
  if (o === 'stock') return (b.stock || 0) - (a.stock || 0) || cmp(a.nombre, b.nombre);
  return cmp(a.nombre, b.nombre);
}
function listaFl() {
  const F = S.fl, V = VERBOS[F.k], q = F.q.trim().toLowerCase();
  const L = items().filter(p => V.vale(p) && (!q || [p.nombre, p.sku, p.codigo_barras].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (F.k === 'vender' ? (b.stock > 0) - (a.stock > 0) : 0) || (F.k === 'inicial' ? ordenIni(a, b, F.x.ord || 'nombre') : 0) || (a.nombre < b.nombre ? -1 : 1));
  if (!L.length) return `<p class="sub">${items().length ? (F.k === 'producir' ? 'Ningún producto tiene receta todavía. Abre un producto terminado y define «¿De qué está hecho?».' : 'No hay productos para esto.') : 'Aún no hay productos.'}</p>`;
  return L.map(p => {
    const c = F.c[p.id];
    if (F.k === 'contar') return `<div class="li" style="cursor:default"><div class="t"><b>${esc(p.nombre)}</b><span>El sistema dice ${fmt(stockEn(p))} ${esc(p.unidad)}</span></div><input class="qn" data-id="${esc(p.id)}" inputmode="decimal" placeholder="¿Cuánto hay?" value="${c === undefined ? '' : esc(c)}" style="width:110px"></div>`;
    if (F.k === 'inicial') { const ib = ibDe(p); return `<div class="li ini" style="cursor:default"><div class="t"><b>${p.sku ? `<span class="skuc">${esc(p.sku)}</span>` : ''}${esc(p.nombre)}</b><span>${hayTxt(p, F)}</span></div><div class="ibs">${bodsFil().map(b => (p.ini || {})[b.id] ? `<div class="ibc"><span>${esc(b.nombre)}</span><div class="tag ok yc">✔ Ya cargado</div></div>` : `<label class="ibc"><span>${esc(b.nombre)}</span><input class="qb" data-id="${esc(p.id)}" data-b="${esc(b.id)}" inputmode="decimal" placeholder="0" value="${ib[b.id] ? esc(ib[b.id]) : ''}"></label>`).join('')}</div></div>`; }
    const sin = F.k === 'vender' && p.stock <= 0;
    return `<div class="li" style="cursor:default;${sin ? 'opacity:.55' : ''}"><div class="t"><b>${esc(p.nombre)}</b><span>${hayTxt(p, F)}${F.k === 'vender' ? ' · ' + (p.precio ? money(p.precio) : 'sin precio') : ''}</span></div>
      <div class="qty"><button data-a="q" data-p="${esc(p.id)}|-1" aria-label="Quitar uno">−</button><input class="qn" data-id="${esc(p.id)}" inputmode="decimal" value="${c || 0}"><button data-a="q" data-p="${esc(p.id)}|1" aria-label="Agregar uno">+</button></div></div>`; }).join('');
}
/** Contar se hace bodega por bodega: lo que dice el sistema es lo de ESA bodega. */
const bodContar = () => { const F = S.fl; if (realBods().length < 2) return ''; if (!F.x.bodega) { const tot = b => items().reduce((t, p) => t + ((p.por_bodega && p.por_bodega[b.id]) || 0), 0); F.x.bodega = realBods().slice().sort((a, b) => tot(b) - tot(a))[0].id; } return F.x.bodega; };
const stockEn = p => { const b = S.fl && S.fl.k === 'contar' ? bodContar() : ''; return b ? ((p.por_bodega && p.por_bodega[b]) || 0) : p.stock; };
const nSel = () => Object.keys(S.fl.c).filter(id => S.fl.c[id] !== '' && S.fl.c[id] !== undefined && (S.fl.k === 'contar' ? true : num(S.fl.c[id]) > 0)).length;
function pintaFlujo() {
  $('#app').classList.toggle('enflujo', !!S.fl);
  const F = S.fl, V = VERBOS[F.k], m = $('#m'); if (!m) return;
  const barra = `<div class="step">${[1, 2, 3].map(i => `<i class="${i <= F.paso ? 'on' : ''}"></i>`).join('')}</div>`;
  if (F.paso === 1) {
    m.innerHTML = `${barra}<h1>${V.ic} ${V.t}</h1><p class="s">${F.k === 'contar' ? 'Escribe cuánto hay de verdad en los productos que contaste.' : F.k === 'inicial' ? 'Escribe cuánto hay hoy en cada bodega. Déjalo en blanco donde no haya.' : 'Toca los productos. Con + y − eliges la cantidad; también puedes escribirla.'}</p>
    ${F.k === 'inicial' && bodsIni().length > 1 ? `<label>¿En qué bodega cargas el stock?</label><select data-x="bfil"><option value="all" ${bodsFil().length === bodsIni().length ? 'selected' : ''}>Todas las bodegas</option>${bodsIni().map(b => `<option value="${esc(b.id)}" ${bodsFil().length === 1 && bodsFil()[0].id === b.id ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select>` : ''}
    ${F.k === 'contar' && realBods().length > 1 ? `<label>¿En qué bodega cuentas?</label><select data-x="bodega_contar">${realBods().map(b => `<option value="${esc(b.id)}" ${bodContar() === b.id ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select>` : ''}
    ${F.k === 'inicial' ? `<label>Ordenar por</label><select data-x="ord">${[['nombre', 'Nombre (A → Z)'], ['nombre_d', 'Nombre (Z → A)'], ['sku', 'Código interno (SKU)'], ['cat', 'Categoría'], ['pend', 'Pendientes de cargar primero'], ['stock', 'Con más existencias primero']].map(([v, t]) => `<option value="${v}" ${(F.x.ord || 'nombre') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}
    <div class="codbox"><input id="fq" type="search" placeholder="🔍 Buscar o escanear código" value="${esc(F.q)}" autocomplete="off" enterkeyhint="search"><button class="btn mini" data-a="escfl" aria-label="Escanear">📷</button></div><div id="fmsg" class="sub"></div>
    <div class="card" id="fl">${listaFl()}</div>${can('productos_editar') && F.k !== 'producir' ? '<button class="link" data-a="nuevoprod">¿No está? Créalo aquí mismo</button>' : ''}
    <div class="fabbar"><div><button class="btn" id="fcont" data-a="paso2" ${nSel() ? '' : 'disabled'}>Continuar (${nSel()})</button></div></div><button class="link c" data-a="cancelarfl">Cancelar</button>`;
  } else if (F.paso === 2) paso2();
}
const lineasSel = () => { const F = S.fl; return items().filter(p => p.id in F.c && (F.k === 'contar' ? F.c[p.id] !== '' : num(F.c[p.id]) > 0)); };
async function paso2() {
  const F = S.fl, V = VERBOS[F.k], sel = lineasSel(), m = $('#m'), barra = `<div class="step">${[1, 2, 3].map(i => `<i class="${i <= 2 ? 'on' : ''}"></i>`).join('')}</div>`;
  const cant = p => num(F.c[p.id]);
  let extra = '', tot = '';
  if (F.k === 'vender') {
    const total = sel.reduce((s, p) => s + cant(p) * num(F.x['pr_' + p.id] ?? p.precio), 0);
    const sinStock = sel.filter(p => cant(p) > p.stock);
    extra = `<div class="card">${sel.map(p => `<div class="li" style="cursor:default"><div class="t"><b>${esc(p.nombre)}</b><span>${fmt(cant(p))} ${esc(p.unidad)} × · hay ${fmt(p.stock)} → <b style="color:var(--${cant(p) > p.stock ? 'bad' : 'ok'})">quedarán ${fmt(Math.round((p.stock - cant(p)) * 1e4) / 1e4)}</b></span></div><input data-x="pr_${esc(p.id)}" inputmode="decimal" value="${esc(F.x['pr_' + p.id] ?? p.precio)}" style="width:110px"></div>`).join('')}<div class="li" style="cursor:default"><div class="t"><b>Total</b></div><b id="ftot">${money(total)}</b></div></div>
      ${sinStock.length ? `<div class="note bad">No alcanza el stock de: ${sinStock.map(p => esc(p.nombre) + ' (hay ' + fmt(p.stock) + ')').join(', ')}.</div>` : ''}
      <label>¿Cómo pagó?</label><select data-x="medio">${[['EFECTIVO', 'Efectivo'], ['TRANSFERENCIA', 'Transferencia'], ['TARJETA', 'Tarjeta'], ['CREDITO', 'Crédito'], ['OTRO', 'Otro']].map(x => `<option value="${x[0]}">${x[1]}</option>`).join('')}</select>
      <div id="fpvbox"></div>
      <label>Cliente (opcional)</label><select id="fcli" data-x="cliente"><option value="">Sin cliente (mostrador)</option></select>`;
    api('maestro.listar', { entidad: 'puntos_venta' }).then(L => { L = L.filter(x => x.activo !== false); const bx = $('#fpvbox'); if (bx && L.length > 1) { bx.innerHTML = `<label>¿En qué punto de venta?</label><select data-x="pv">${L.map(x => `<option value="${esc(x.id)}">${esc(x.nombre)}</option>`).join('')}</select>`; if (!F.x.pv) F.x.pv = L[0].id; bx.querySelector('select').value = F.x.pv; } }).catch(() => { });
    api('maestro.listar', { entidad: 'clientes' }).then(L => { const s = $('#fcli'); if (s) s.innerHTML = '<option value="">Sin cliente (mostrador)</option>' + L.filter(c => c.activo !== false).map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('') + '<option value="__nuevo__">＋ Crear cliente nuevo…</option>'; s.value = F.x.cliente || ''; }).catch(() => { });
  } else if (F.k === 'recibir' || F.k === 'inicial') {
    const ini = F.k === 'inicial';
    extra = `${ini ? `<div class="note">Se genera un acta de inventario inicial por cada bodega donde cargaste cantidades. Puedes cargar la bodega por partes, pero cada producto se carga una sola vez por bodega; revisa bien antes de confirmar.</div>` : ''}<div class="card">${sel.map(p => `<div style="padding:8px 0;border-bottom:1px solid #23262d"><b>${esc(p.nombre)}</b> <span class="sub">${fmt(cant(p))} ${esc(p.unidad)}${ini ? ' · ' + bodsIni().filter(b => (ibDe(p)[b.id] || 0) > 0).map(b => esc(b.nombre) + ' ' + fmt(ibDe(p)[b.id])).join(' · ') : ` · hay ${fmt(p.stock)} → <b style="color:var(--ok)">quedarán ${fmt(Math.round((p.stock + cant(p)) * 1e4) / 1e4)}</b>`}</span><div class="row">
      ${can('costos_ver') ? `<div><label>Costo por unidad</label><input data-x="co_${esc(p.id)}" inputmode="decimal" value="${esc(F.x['co_' + p.id] ?? (p.costo || ''))}"></div>` : ''}
      ${p.maneja_lote || p.maneja_vencimiento ? `<div><label>Lote</label><input data-x="lo_${esc(p.id)}" value="${esc(F.x['lo_' + p.id] ?? '')}" placeholder="Automático"></div>` : ''}</div>
      ${p.maneja_vencimiento ? `<label>Vence</label><input data-x="ve_${esc(p.id)}" type="date" value="${esc(F.x['ve_' + p.id] ?? '')}">` : ''}</div>`).join('')}</div>
      ${!ini && realBods().length > 1 ? `<label>¿A qué bodega llega?</label><select data-x="bodega"><option value="">Automática según el producto</option>${realBods().map(b => `<option value="${esc(b.id)}" ${F.x.bodega === b.id ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select>` : ''}
      ${ini ? '' : '<label>Proveedor (opcional)</label><select id="fprov" data-x="proveedor"><option value="">Proveedor general</option></select>'}`;
    if (!ini) api('maestro.listar', { entidad: 'proveedores' }).then(L => { const s = $('#fprov'); if (s) s.innerHTML = '<option value="">Proveedor general</option>' + L.filter(c => c.activo !== false).map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('') + '<option value="__nuevo__">＋ Crear proveedor nuevo…</option>'; s.value = F.x.proveedor || ''; }).catch(() => { });
  } else if (F.k === 'producir') {
    const p = sel[0]; if (sel.length > 1) { extra = '<div class="note bad">Produce un producto a la vez. Quita los demás o termina este y haz otro.</div>'; }
    const r = await api('v2.producto', { id: p.id }), n = cant(p), fac = n / (r.rendimiento || 1);
    const falta = r.receta.filter(c => c.stock < c.cantidad * fac * (1 + c.merma_pct / 100) - 1e-9);
    const un = id => ((prod(id) || {}).unidad || '').toLowerCase();
    extra += `<div class="card"><b>Se producirá:</b><div class="li" style="cursor:default"><div class="t"><b>${esc(p.nombre)}</b><span>hay ${fmt(p.stock)} ${esc(un(p.id))} → <b style="color:var(--ok)">quedarán ${fmt(Math.round((p.stock + n) * 1e4) / 1e4)} ${esc(un(p.id))}</b></span></div><b style="color:var(--ok)">+${fmt(n)} ${esc(un(p.id))}</b></div></div>
    <div class="card"><b>Se descontará automáticamente:</b>${r.receta.map(c => { const q = c.cantidad * fac * (1 + c.merma_pct / 100); return `<div class="li" style="cursor:default"><div class="t"><b>${esc(c.nombre)}</b><span>hay ${fmt(c.stock)} ${esc(un(c.componente_id))} → <b style="color:var(--${q > c.stock + 1e-9 ? 'bad' : 'ok'})">quedarán ${fmt(Math.round((c.stock - q) * 1e4) / 1e4)} ${esc(un(c.componente_id))}</b></span></div><b style="color:var(--${q > c.stock ? 'bad' : 'tx'})">−${fmt(Math.round(q * 1e4) / 1e4)} ${esc(un(c.componente_id))}</b></div>`; }).join('') || '<p class="sub">Este producto no tiene receta.</p>'}</div>
      ${falta.length ? `<div class="note bad">Falta material: ${falta.map(c => esc(c.nombre)).join(', ')}. Recíbelo primero o baja la cantidad.</div>` : ''}
      ${p.maneja_lote || p.maneja_vencimiento ? `<label>Lote</label><input data-x="lote" placeholder="Automático">` : ''}${p.maneja_vencimiento ? '<label>Vence</label><input data-x="venc" type="date">' : ''}`;
  } else if (F.k === 'mover') {
    const bs = realBods(), hay = (p, id) => (p.por_bodega && p.por_bodega[id]) || 0;
    const ori = bs.filter(b => sel.some(p => hay(p, b.id) > 0)).sort((x, y) => sel.reduce((t, p) => t + hay(p, y.id), 0) - sel.reduce((t, p) => t + hay(p, x.id), 0));
    if (!F.x.origen || !ori.some(b => b.id === F.x.origen)) F.x.origen = ori.length ? ori[0].id : '';
    const dest = bs.filter(b => b.id !== F.x.origen);
    if (F.x.destino === F.x.origen) F.x.destino = '';
    extra = `<div class="card">${sel.map(p => `<div class="li" style="cursor:default"><div class="t"><b>${esc(p.nombre)}</b><span>en origen hay ${fmt(hay(p, F.x.origen))} → <b style="color:var(--${cant(p) > hay(p, F.x.origen) ? 'bad' : 'ok'})">quedarán ${fmt(Math.round((hay(p, F.x.origen) - cant(p)) * 1e4) / 1e4)}</b>${F.x.destino && F.x.destino !== '__nuevo__' ? ` · en destino pasará de ${fmt(hay(p, F.x.destino))} a ${fmt(Math.round((hay(p, F.x.destino) + cant(p)) * 1e4) / 1e4)}` : ''}</span></div><b>${fmt(cant(p))} ${esc(p.unidad)}</b></div>`).join('')}</div>
      ${ori.length ? '' : '<div class="note bad">Ninguno de estos productos tiene existencias en una bodega.</div>'}
      <label>De la bodega</label><select data-x="origen">${ori.map(b => `<option value="${esc(b.id)}" ${F.x.origen === b.id ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select>
      <label>A la bodega</label><select data-x="destino"><option value="">— elige —</option>${dest.map(b => `<option value="${esc(b.id)}" ${F.x.destino === b.id ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}${adm() ? '<option value="__nuevo__">＋ Crear bodega nueva…</option>' : ''}</select>`;
  } else if (F.k === 'contar') {
    const bn = realBods().length > 1 ? nomBod(bodContar()) : '';
    extra = `${bn ? `<div class="note">Conteo en <b>${esc(bn)}</b>.</div>` : ''}<div class="card">${sel.map(p => { const d = cant(p) - stockEn(p); return `<div class="li" style="cursor:default;flex-wrap:wrap"><div class="t"><b>${esc(p.nombre)}</b><span>Sistema ${fmt(stockEn(p))} → contaste ${fmt(cant(p))} ${esc(p.unidad)} · quedará en ${fmt(cant(p))}</span></div><b style="color:var(--${d === 0 ? 'mut' : d > 0 ? 'ok' : 'bad'})">${d === 0 ? 'Sin diferencia' : d > 0 ? 'Sobran ' + fmt(d) : 'Faltan ' + fmt(Math.abs(d))} ${esc(p.unidad)}</b>${d > 0 && p.maneja_vencimiento ? `<div style="width:100%"><label>Vence lo que sobra</label><input data-x="ve_${esc(p.id)}" type="date" value="${esc(F.x['ve_' + p.id] ?? '')}"></div>` : ''}</div>`; }).join('')}</div>
      ${(() => { const fa = sel.filter(p => cant(p) < stockEn(p)).length, so = sel.filter(p => cant(p) > stockEn(p)).length, ig = sel.length - fa - so; return `<div class="note">${fa} con faltante · ${so} con sobrante · ${ig} sin diferencia. Al confirmar, el sistema genera el ajuste y deja el saldo igual a lo que contaste.</div>`; })()}
      <label>Motivo (opcional)</label><input data-x="motivo" value="${esc(F.x.motivo || '')}" placeholder="Conteo físico">`;
  }
  m.innerHTML = `${barra}<h1>Revisa</h1><p class="s">${V.verbo}:</p>${extra}
    <button class="btn" id="fok" data-a="confirmarfl">Confirmar ${V.t.toLowerCase()}</button><button class="link c" data-a="paso1">← Volver</button>`;
}
async function confirmarFl() {
  const F = S.fl, V = VERBOS[F.k], sel = lineasSel(), cant = p => num(F.c[p.id]);
  let r;
  if (F.k === 'vender') {
    if (F.x.cliente === '__nuevo__') throw new Error('Elige un cliente o deja «Sin cliente».');
    r = await api('v2.vender', { _ref: 1, lineas: sel.map(p => ({ producto_id: p.id, cantidad: cant(p), precio: num(F.x['pr_' + p.id] ?? p.precio) })), medio_pago: F.x.medio || 'EFECTIVO', cliente_id: F.x.cliente || '', punto_venta_id: F.x.pv || '' });
  } else if (F.k === 'recibir') {
    sel.filter(p => p.maneja_vencimiento).forEach(p => { if (!F.x['ve_' + p.id]) throw new Error('Escribe cuándo vence «' + p.nombre + '».'); });
    if (F.x.proveedor === '__nuevo__') throw new Error('Elige un proveedor o deja «Proveedor general».');
    r = await api('v2.recibir', { _ref: 1, lineas: sel.map(p => ({ producto_id: p.id, cantidad: cant(p), costo: F.x['co_' + p.id] === undefined ? '' : num(F.x['co_' + p.id]), lote: F.x['lo_' + p.id] || '', vencimiento: F.x['ve_' + p.id] || '' })), proveedor_id: F.x.proveedor || '', bodega_id: F.x.bodega || '' });
  } else if (F.k === 'inicial') {
    sel.filter(p => p.maneja_vencimiento).forEach(p => { if (!F.x['ve_' + p.id]) throw new Error('Escribe cuándo vence «' + p.nombre + '».'); });
    const cat = await api('maestro.listar', { entidad: 'productos' }), porB = {};
    sel.forEach(p => Object.entries(ibDe(p)).forEach(([bid, q]) => { if (q > 0 && !(p.ini || {})[bid]) (porB[bid] = porB[bid] || []).push({ p, q }); }));
    const bids = Object.keys(porB); if (!bids.length) throw new Error('Escribe cuánto hay en alguna bodega.');
    const docsI = []; let totI = 0; S.iniCargadas = [];
    for (let i = 0; i < bids.length; i++) {
      const bid = bids[i]; let bo = S.bod.find(b => b.id === bid);
      const faltan = Array.from(new Set(porB[bid].map(({ p }) => (cat.find(x => x.id === p.id) || {}).categoria_id).filter(c => c && !(bo.categorias || []).includes(c))));
      if (faltan.length) { // la bodega todavía no guarda esa categoría: se agrega
        if (!adm()) throw new Error('La bodega «' + bo.nombre + '» no guarda alguno de estos productos. Pídele al administrador que la habilite.');
        await api('bodegas.guardar', { id: bo.id, nombre: bo.nombre, finalidad: bo.finalidad, descripcion: bo.descripcion || '', categorias: (bo.categorias || []).concat(faltan) });
        S.bod = await api('bodegas.listar');
      }
      const ri = await api('inventario.inicial', { _ref: i === bids.length - 1 ? 1 : 0, bodega_id: bid, motivo: 'Inventario inicial', lineas: porB[bid].map(({ p, q }) => ({ producto_id: p.id, cantidad: q, costo: F.x['co_' + p.id] === undefined || F.x['co_' + p.id] === '' ? p.costo : num(F.x['co_' + p.id]), lote: F.x['lo_' + p.id] || '', vencimiento: F.x['ve_' + p.id] || '' })) });
      (ri.documentos ? ri.documentos : [{ numero: ri.numero, pendiente: ri.pendiente }]).forEach(d => docsI.push(d)); totI += Number(ri.total) || 0; S.iniCargadas.push(bid); r = ri;
    }
    r = Object.assign({}, r, { documentos: docsI, total: totI });
  } else if (F.k === 'producir') {
    if (sel.length !== 1) throw new Error('Produce un producto a la vez.'); const p = sel[0];
    if (p.maneja_vencimiento && !F.x.venc) throw new Error('Escribe cuándo vence lo que produces.');
    r = await api('v2.producir', { _ref: 1, producto_id: p.id, cantidad: cant(p), lote: F.x.lote || '', vencimiento: F.x.venc || '' });
  } else if (F.k === 'mover') {
    if (!F.x.destino || F.x.destino === '__nuevo__') throw new Error('Elige a qué bodega lo llevas.');
    r = await api('v2.trasladar', { _ref: 1, bodega_origen_id: F.x.origen || '', bodega_destino_id: F.x.destino, lineas: sel.map(p => ({ producto_id: p.id, cantidad: cant(p) })) });
  } else {
    sel.forEach(p => { if (cant(p) - stockEn(p) > 0 && p.maneja_vencimiento && !F.x['ve_' + p.id]) throw new Error('Escribe cuándo vence lo que sobra de «' + p.nombre + '».'); });
    const bc = bodContar(); r = await api('v2.contar', { _ref: 1, lineas: sel.map(p => ({ producto_id: p.id, cantidad: cant(p), bodega_id: bc, vencimiento: F.x['ve_' + p.id] || '' })), motivo: F.x.motivo || '' });
  }
  const ibs = F.k === 'inicial' ? (S.iniCargadas || []) : [];
  vibra(); S.fl = null; S.tab = 'hoy'; await refrescar();
  const docs = r.documentos ? r.documentos.filter(x => x.numero) : r.numero ? [{ numero: r.numero }] : [];
  const sin = r.todo_igual;
  const pend = (r.documentos || []).filter(x => x.pendiente);
  S.ult = { numero: docs[0] && docs[0].numero };
  const sig = { vender: ['Registrar otra venta', 'vender'], recibir: ['Recibir otra mercancía', 'recibir'], producir: (items().find(x => x.id === Object.keys(F.c)[0]) || {}).granel ? ['Empacar lo que produjiste', 'empacar'] : ['Vender lo que produjiste', 'vender'], mover: ['Hacer otro traslado', 'mover'], inicial: ['Cargar más productos', 'inicial'], contar: ['Contar otro producto', 'contar'] }[F.k];
  abrir(`<div class="big">${sin ? '👌' : '✅'}</div><h1 style="text-align:center">${sin ? 'Todo coincide' : '¡Hecho!'}</h1>
    <p class="s" style="text-align:center">${sin ? 'El conteo es igual a lo que dice el sistema: no hizo falta ajustar nada.' : `Se generó ${docs.length > 1 ? 'los documentos' : 'el documento'} <b>${docs.map(d => esc(d.numero)).join(' · ')}</b><br>${esc(r.documento || V.doc)}${r.total ? '<br><b>' + money(r.total) + '</b>' : ''}`}</p>
    ${pend.length ? `<div class="note">Queda pendiente de ${esc(pend[0].pendiente)}: un administrador debe completarlo para que cambie el inventario.</div>` : ''}
    ${sin ? '' : '<button class="btn" data-a="pdfult">📄 Ver o compartir PDF</button>'}${adm() ? ibs.filter(iniAbierta).map(ib => `<button class="btn g" data-a="cerrarini1" data-p="${esc(ib)}">🔒 Ya terminé ${esc((S.bod.find(b => b.id === ib) || {}).nombre || 'esta bodega')}: cerrar su inventario inicial</button>`).join('') : ''}<button class="btn g" data-a="verbo" data-p="${sig[1]}">${sig[0]}</button><button class="link c" data-a="x">Volver al inicio</button>`);
}

/* ===== Documentos y Más ===== */
async function cargarDocs() { if (!can('doc_ver')) { S.docs = []; return render(); } S.docs = await api('documentos.listar'); if (S.tab === 'doc') render(); }
function vDoc() {
  if (!can('doc_ver')) return '<h1>Documentos</h1><p class="s">Tu rol no ve documentos.</p>';
  const L = S.docs; return `<h1>Documentos</h1><p class="s">Cada cosa que haces genera su documento. Se pueden ver, descargar y compartir.</p><div class="card">${!L ? '<p class="sub">Cargando…</p>' : L.length ? L.map(x => `<div class="li" data-a="docver" data-p="${esc(x.id)}"><div class="t"><b>${esc(x.etiqueta)} ${esc(x.numero)}</b><span>${esc(String(x.fecha).slice(0, 10))} · ${esc(x.usuario)}</span></div><span class="tag">PDF ⬇</span></div>`).join('') : '<p class="sub">Aún no hay documentos.</p>'}</div>`;
}
async function bajarPdf(accion, datos, compartir) {
  const k = accion + JSON.stringify(datos); let file = S.pdfs[k];
  if (!file) { const r = await api(accion, datos), bytes = Uint8Array.from(atob(r.base64), ch => ch.charCodeAt(0)); file = S.pdfs[k] = new File([bytes], r.nombre, { type: 'application/pdf' }); setTimeout(() => delete S.pdfs[k], 120000); }
  if (compartir && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: file.name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(file), a = document.createElement('a'); a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
  toast(compartir ? 'Tu navegador no deja compartir archivos: se descargó el PDF.' : 'PDF descargado.');
}
const REPS = [['EXISTENCIAS', '📦', 'Existencias por bodega'], ['MINIMOS', '⚠️', 'Lo que hay que reponer'], ['VENCIMIENTOS', '⏳', 'Lotes por vencer'], ['VALORIZACION', '💰', 'Valor del inventario'], ['ROTACION', '🔄', 'Rotación']];
function vMas() {
  const N = (S.notifN && S.notifN.sin_leer) || 0, no = !adm();
  const G = [
    ['Cada día', [can('rep_ver') ? ['reportes', '📊', 'Reportes', 'Existencias, vencimientos, valor del inventario'] : null,
      hayPend() ? ['pendientes', '⏳', 'Pendientes (' + hayPend() + ')', 'Compras y ajustes por aprobar o recibir'] : (can('compras_aprobar') || can('aj_aprobar') || can('compras_recibir') ? ['pendientes', '⏳', 'Pendientes', 'Nada por ahora'] : null),
      can('ventas_devolver') ? ['dev', '↩️', 'Devolver una venta', 'El cliente devuelve productos'] : null,
      usaForm() && can('formulas_ver') ? ['formulas', '💊', 'Fórmulas médicas', 'Crear, firmar y dispensar fórmulas'] : null,
      ['avisos', '🔔', 'Avisos' + (N ? ' (' + N + ')' : ''), 'Lo que requiere tu atención']]],
    ['Operaciones', [can('compras_ver') && modOk('compras') ? ['compras', '🛒', 'Compras', 'Pedir, aprobar y recibir mercancía'] : null, can('prod_ver') && usaProd() && modOk('produccion') ? ['produccion', '🏭', 'Producción', 'Órdenes, materiales y cierre'] : null,
      can('tras_ver') && modOk('traslados') ? ['traslados', '🚚', 'Traslados', 'Entre bodegas, con su estado'] : null, can('prod_crear') && usaProd() && modOk('produccion') && items().some(p => p.granel) ? ['empacar', '📦', 'Empacar', 'Envasar el granel y alistar'] : null, can('ped_ver') && modOk('ventas') ? ['pedidos', '🧾', 'Pedidos', 'Pedir, alistar con lotes y entregar'] : null, can('aj_ver') ? ['ajustes', '⚖️', 'Ajustes', 'Merma, daño, sobrante y conteo'] : null, can('inv_ver') ? ['kardex', '🔎', 'Kardex y trazabilidad', 'Historial por producto y lote'] : null]],
    ['Inventario inicial', [can('inv_inicial') && bodsIni().length ? ['ini', '📋', 'Cargar stock inicial', 'Lo que ya tienes en cada bodega'] : null, adm() && bodsIni().length ? ['cierreini', '🔒', 'Cerrar inventario inicial', 'Bodega por bodega, cuando termines de cargar'] : null]],
    ['Mis listas', [can('productos_editar') || can('inv_ver') ? ['datos', '📥', 'Importar y exportar', 'Pasa tus productos desde Excel o descarga tus datos'] : null, ['catalogos', '📚', 'Catálogos', 'Bodegas y sus categorías, unidades, puntos de venta, proveedores, clientes'], can('productos_editar') && realBods().length ? ['minsug', '💡', 'Mínimos sugeridos', 'Calculados con lo que realmente sale de cada bodega'] : null]],
    ['Mi negocio', [['negocio', '⚙️', 'Mi negocio', adm() ? 'Cómo trabajas, logo y fórmulas' : 'Tu rol y tu negocio'], adm() ? ['equipo', '👥', 'Equipo', 'Personas que entran a tu negocio'] : null, adm() ? ['roles', '🛡️', 'Roles y permisos', 'Qué puede hacer cada rol'] : null,
      adm() ? ['campos', '🧩', 'Campos propios', 'Datos extra en productos, clientes, bodegas…'] : null, adm() ? ['vocab', '🗣️', 'Nombres de tu negocio', 'Cómo llamas a producto, bodega, cliente…'] : null]],
    ['Cuenta y plan', [['clave', '🔑', 'Cambiar mi contraseña', 'Cada tanto es buena idea renovarla'], adm() ? ['vaciar', '🧹', 'Vaciar datos de prueba', 'Limpia movimientos (o todo) de esta empresa'] : null, adm() ? ['plan', '💳', 'Mi plan y pagos', 'Tu prueba o plan, cómo pagar y avisar el pago'] : null, S.sup ? ['plat', '🛠️', 'Administrar el servicio', 'Empresas, pagos por confirmar y planes'] : null,
      adm() ? ['clasica', '🧰', 'Más opciones', 'Funciones avanzadas (versión clásica)'] : null]]
  ].map(g => [g[0], g[1].filter(Boolean)]).filter(g => g[1].length);
  const li = x => `<div class="li" data-a="mas" data-p="${x[0]}"><span style="font-size:24px">${x[1]}</span><div class="t"><b>${x[2]}</b><span>${x[3]}</span></div><span class="tag">›</span></div>`;
  return `<h1>Más</h1><div data-voc>${G.map(g => `<h3 class="sec">${g[0]}</h3><div class="card">${g[1].map(li).join('')}</div>`).join('')}</div><button class="btn g" data-a="cambiaremp">Cambiar de negocio</button><button class="link c" data-a="salir">Cerrar sesión</button>`;
}
async function listaTerceros(ent, titulo, plural) {
  const L = (await api('maestro.listar', { entidad: ent })).filter(x => x.activo !== false);
  abrir(`<h1>${titulo}</h1><div class="card">${L.map(x => `<div class="li" style="cursor:default"><div class="t"><b>${esc(x.nombre)}</b><span>${esc(x.telefono || x.email || '')}</span></div></div>`).join('') || `<p class="sub">Aún no hay ${plural}. Se crean al hacer ${ent === 'proveedores' ? 'una compra' : 'una venta'}, o aquí:</p>`}</div>
    ${can('terceros_editar') ? `<label>Nuevo</label><input id="tn" data-w="1" placeholder="Nombre" maxlength="120"><label>Teléfono (opcional)</label><input id="tt" data-w="1" type="tel" inputmode="tel" maxlength="25"><button class="btn" data-a="tercero" data-p="${ent}">＋ Agregar</button>` : ''}<button class="link c" data-a="x">Cerrar</button>`);
}

/* ===== Interacciones ===== */
const ACC = {
  fondo: (p, e) => { if (e.target.classList.contains('sheet')) cerrar(); }, x: () => { cerrar(); },
  url: async () => { const u = $('#url').value.trim(); if (!/^https:\/\/script\.google\.com\/.+\/exec/.test(u)) throw new Error('La URL debe empezar con https://script.google.com y terminar en /exec.'); S.api = u; LS.set('api', u); render(); },
  cambiarurl: () => { S.api = ''; render(); }, modo: () => { S.modo = S.modo === 'login' ? 'registro' : 'login'; render(); },
  login: async () => { if (!$('#a_email').value.trim() || !$('#a_clave').value) throw new Error('Escribe tu correo y contraseña.'); await iniciar(await api('auth.login', { email: $('#a_email').value.trim(), clave: $('#a_clave').value })); },
  registro: async () => { if (!$('#a_nombre').value.trim()) throw new Error('Escribe tu nombre.'); await iniciar(await api('auth.registro', { nombre: $('#a_nombre').value.trim(), email: $('#a_email').value.trim(), clave: $('#a_clave').value })); },
  salir: () => salir(), cambiaremp: () => cargarEmpresas(),
  empresa: async p => { const e = S.empresas.find(x => x.id === p); await entrar(e); },
  empnueva: () => formEmpresaNueva(),
  emptipo: p => { abrir(`<h1>¿Cómo se llama tu negocio?</h1><label>Nombre</label><input id="en_n" placeholder="Ej.: Panadería La Esperanza" autocomplete="organization"><input id="en_t" type="hidden" value="${esc(p)}"><button class="btn" data-a="empcrear">Crear mi negocio</button><button class="link c" data-a="x">Cancelar</button>`); },
  empcrear: async () => {
    const n = $('#en_n').value.trim(); if (!n) throw new Error('Escribe el nombre de tu negocio.'); const t = $('#en_t').value;
    const e = await api('empresas.crear', { nombre: n, nit: '', moneda: 'COP', tipo_negocio: t });
    const lista = await api('empresas.mis'); S.empresas = lista; const emp = lista.find(x => x.id === e.id); S.emp = emp; // el servidor ya conoce la empresa: se aplican las categorías y bodegas del tipo de negocio
    for (const q of ['categorias', 'bodegas']) await api('plantilla.aplicar', { que: q, items: null }).catch(() => null); // si ya existen, no pasa nada
    cerrar(); await entrar(emp); toast('¡Listo! Tu negocio está preparado.');
  },
  tab: p => { S.tab = p; S.fl = null; S.q = ''; cerrar(); render(); if ((p === 'hoy' || p === 'inv') && Date.now() - (S.refT || 0) > 30000) run(() => refrescar()); }, hacer: () => hacer(),
  verbo: p => { const [k, pre] = p.split('|'); if (k === 'empacar') return run(empacarPantalla); flujo(k, pre); },
  filtro: p => { S.filtro = p; S.pmax = 80; $('#m').innerHTML = vInv(); }, invlimpiar: () => { S.q = ''; S.filtro = 'todos'; S.fcat = ''; S.fsub = ''; S.ftipo = ''; S.pmax = 80; $('#m').innerHTML = vInv(); }, invmas: () => { S.pmax += 80; repintaInv(); }, detalle: p => detalle(p), nuevoprod: () => { if (S.fl) S.pend = true; queEs(); }, dupprod: p => run(async () => { const o = (await api('maestro.listar', { entidad: 'productos' })).find(x => x.id === p); if (!o) throw new Error('No se encontró el producto.'); await formProd('', '', o); }),
 actprod: async () => { await api('config.guardar', { clave: 'usa_produccion', valor: 'true' }); S.cfg = await api('config.listar'); queEs(); toast('Producción activada'); }, nuevoprod2: async p => { const g = p === 'GRANEL'; await formProd(g ? 'PRODUCTO_TERMINADO' : p); if (g && $('#pf_g')) { $('#pf_g').checked = true; $('#pf_g').dispatchEvent(new Event('change', { bubbles: true })); } },
  editarprod: p => formProd('', p), guardarprod: () => guardarProd(), receta: p => formReceta(p), rcmas: () => { S.rc.filas.push({}); pintaReceta(prod(S.rc.id)); },
  rcquitar: p => { S.rc.filas.splice(Number(p), 1); pintaReceta(prod(S.rc.id)); }, rcguardar: () => guardarReceta(),
  escbar: () => escanear(v => { $('#pf_b').value = v; }), genbar: () => { $('#pf_b').value = codigoPropio(); toast('Código propio generado: imprime la etiqueta y pégala en el producto.'); },
  escbuscar: () => escanear(v => { S.q = v; const pr = items().find(x => norm(x.codigo_barras) === norm(v) || norm(x.sku) === norm(v)); if (pr) detalle(pr.id); else { $('#iq').value = v; repintaInv(); toast('No hay un producto con ese código.', true); } }),
  escfl: () => escanear(v => agregarCodigo(v)),
  q: p => { const [id, d] = p.split('|'); setQ(id, num(S.fl.c[id]) + Number(d)); },
  paso1: () => { S.fl.paso = 1; pintaFlujo(); }, paso2: () => { if (!nSel()) return; S.fl.paso = 2; pintaFlujo(); }, cancelarfl: () => { S.fl = null; render(); $('#app').classList.remove('enflujo'); },
  confirmarfl: async () => { const b = $('#fok'); b.disabled = true; try { await confirmarFl(); } finally { if (b && b.isConnected) b.disabled = false; } },
  pdfult: () => run(async () => { const L = await api('documentos.listar'), d = L.find(x => x.numero === (S.ult || {}).numero) || L[0]; if (!d) throw new Error('No encontré el documento.'); await bajarPdf('documentos.pdf', { id: d.id }, true); }),
  docver: p => { const d = (S.docs || (S.hoy && S.hoy.ultimos) || []).find(x => x.id === p); if (!d) return; abrir(`<h1>${esc(d.etiqueta)} ${esc(d.numero)}</h1><p class="s">${esc(String(d.fecha).slice(0, 16).replace('T', ' '))} · ${esc(d.usuario)}${d.firmado ? ' · firmado' : ''}</p><div class="row"><button class="btn g" data-a="docpdf" data-p="${esc(p)}|d">⬇ Descargar PDF</button><button class="btn" data-a="docpdf" data-p="${esc(p)}|c">↗ Compartir</button></div>${can('inv_anular') && d.movimiento_id && d.estado !== 'ANULADO' && ['NOTA_RECEPCION', 'COMPROBANTE_VENTA', 'ACTA_INVENTARIO_INICIAL'].includes(d.tipo) ? `<button class="link" data-a="anular" data-p="${esc(d.movimiento_id)}" style="color:var(--bad)">Anular este documento</button>` : ''}<button class="link c" data-a="x">Cerrar</button>`); },
  docpdf: p => { const [id, m] = p.split('|'); return bajarPdf('documentos.pdf', { id }, m === 'c'); },
  etq: p => { const x = prod(p); if (!x) return; S.etq = { nombre: x.nombre, cod: x.codigo_barras || x.sku, precio: x.precio }; abrir(`<h1>Etiquetas</h1><div class="bcprev">${etiquetaHTML(S.etq)}</div><label>¿Cuántas etiquetas?</label><input id="et_n" type="number" inputmode="numeric" value="24" min="1"><button class="btn" data-a="etqprint">Imprimir</button><button class="link c" data-a="x">Cerrar</button>`); },
  iniprod: async p => {
    const r = await api('v2.producto', { id: p.split('|')[0] }), x = r.producto, hay = {}; r.bodegas.forEach(b => { hay[b.id] = b.cantidad; });
    S.ip = { id: x.id, costo: x.costo };
    abrir(`<h1>Stock inicial</h1><p class="s">${esc(x.nombre)}: escribe cuánto hay hoy en cada bodega.</p>${filasBodegas(hay)}
      ${can('costos_ver') ? `<label>Costo por ${esc(x.unidad)}</label><input id="ip_c" type="number" inputmode="decimal" min="0" value="${esc(x.costo || '')}">` : ''}
      ${x.maneja_vencimiento ? '<label>Fecha de vencimiento de lo que hay</label><input id="ip_v" type="date">' : ''}${x.maneja_lote || x.maneja_vencimiento ? '<label>Lote (opcional)</label><input id="ip_l" placeholder="Automático">' : ''}
      <button class="btn" data-a="iniprod2">Guardar existencias</button><button class="link c" data-a="x">Cancelar</button>`);
  },
  iniprod2: async () => {
    const f = leerFilas(); if (!f.length) throw new Error('Escribe la cantidad en al menos una bodega.');
    if ($('#ip_v') && !$('#ip_v').value) throw new Error('Escribe la fecha de vencimiento.');
    await cargarInicial(S.ip.id, f, $('#ip_c') ? num($('#ip_c').value) : S.ip.costo, $('#ip_v') ? $('#ip_v').value : '', $('#ip_l') ? $('#ip_l').value.trim() : '');
    await refrescar(); cerrar(); toast('Existencias cargadas en ' + f.length + (f.length > 1 ? ' bodegas' : ' bodega'));
  },
  cerrarini1: p => { const b = S.bod.find(x => x.id === p); abrir(`<h1>¿Cerrar «${esc(b.nombre)}»?</h1><p class="s">Ya no podrás cargar stock inicial en esta bodega. Si después hay un error, se corrige con un ajuste. Esto no se puede deshacer desde aquí.</p><button class="btn" data-a="cerrarini2" data-p="${esc(p)}">Sí, cerrar esta bodega</button><button class="link c" data-a="cierreini">Cancelar</button>`); },
  cierreini: () => cierreIni(),
  cerrarini2: async p => { await api('inventario.cerrarInicial', { bodega_id: p }); S.cfg = await api('config.listar'); render(); cierreIni(); toast('Inventario inicial cerrado'); },
  etqprint: () => imprimirEtiquetas(),
  mas: p => run(async () => {
    if (p === 'reportes') abrir(`<h1>Reportes</h1><p class="s">Se generan al momento en PDF.</p>${REPS.map(r => `<button class="opt" data-a="rep" data-p="${r[0]}"><b>${r[1]} ${r[2]}</b></button>`).join('')}<button class="link c" data-a="x">Cerrar</button>`);
    else if (p === 'bodegas') await bodegasPantalla();
    else if (p === 'catalogos') catalogosMenu();
    else if (p === 'datos') await datosPantalla();
    else if (p === 'clave') ACC.clavecambiar();
    else if (p === 'campos' || p === 'vocab' || p === 'plan' || p === 'vaciar' || p === 'plat' || p === 'formulas' || p === 'avisos' || ['compras', 'produccion', 'traslados', 'ajustes', 'kardex', 'empacar', 'pedidos'].includes(p)) await ACC[p]();
    else if (p === 'ini') flujo('inicial');
    else if (['pendientes', 'dev', 'equipo', 'roles'].includes(p)) await ACC_ADMIN[p]();
    else if (p === 'cierreini') cierreIni();
    else if (p === 'pvs') { const L = (await api('maestro.listar', { entidad: 'puntos_venta' })).filter(x => x.activo !== false); abrir(`<h1>Puntos de venta</h1><p class="s">Cada punto de venta descuenta de su bodega.</p><div class="card">${L.map(x => `<div class="li" style="cursor:default"><div class="t"><b>${esc(x.nombre)}</b><span>vende desde ${esc((S.bod.find(b => b.id === x.bodega_id) || {}).nombre || '')}</span></div></div>`).join('') || '<p class="sub">Aún no hay puntos de venta: se crea uno al hacer la primera venta, o créalo aquí.</p>'}</div>${adm() ? `<label>Nuevo punto de venta</label><input id="pvn" placeholder="Ej.: Tienda Guamo"><label>Descuenta de la bodega</label><select id="pvb">${realBods().map(b => `<option value="${esc(b.id)}">${esc(b.nombre)}</option>`).join('')}</select><button class="btn" data-a="pvnuevo">＋ Crear punto de venta</button>` : ''}<button class="link c" data-a="x">Cerrar</button>`); }
    else if (p === 'prov') await listaTerceros('proveedores', 'Proveedores', 'proveedores');
    else if (p === 'cli') await listaTerceros('clientes', 'Clientes', 'clientes');
    else if (p === 'negocio') negocioPantalla();
    else if (p === 'clasica') await abrirClasica();
  }),
  pvnuevo: async () => { const n = $('#pvn').value.trim(); if (!n) throw new Error('Escribe el nombre del punto de venta.'); await api('maestro.guardar', { entidad: 'puntos_venta', registro: { nombre: n, bodega_id: $('#pvb').value } }); toast('Punto de venta creado'); await ACC.mas('pvs'); },
  rep: p => bajarPdf('reportes.pdf', { tipo: p }, true),
  bodnueva: async () => { const n = $('#bn').value.replace(/\s+/g, ' ').trim(); const mv = vNombre(n, 60); if (mv) throw new Error(mv); const cats = (await api('maestro.listar', { entidad: 'categorias' })).filter(c => c.activa !== false && !c.padre_id).map(c => c.id); if (!cats.length) throw new Error('Primero crea un producto: así se crea su categoría.'); await api('bodegas.guardar', { nombre: n, finalidad: 'MERCANCIA', descripcion: '', categorias: cats }); S.bod = await api('bodegas.listar'); cerrar(); toast('Bodega creada con todas las categorías; ajústalo en Opciones avanzadas si quieres.'); },
  tercero: async p => { if (!marcarErrores([['tn', vNombre($('#tn').value, 120)], ['tt', vTel($('#tt').value)]])) return; const n = $('#tn').value.replace(/\s+/g, ' ').trim(); await api('maestro.guardar', { entidad: p, registro: { nombre: n, telefono: $('#tt').value.trim() } }); toast('Agregado'); await listaTerceros(p, p === 'proveedores' ? 'Proveedores' : 'Clientes', p); }
};
const norm = c => String(c || '').replace(/\s+/g, '').toLowerCase();
function setQ(id, v) {
  v = Math.max(0, Math.round(v * 1e4) / 1e4); if (v) S.fl.c[id] = v; else delete S.fl.c[id];
  const i = $(`.qn[data-id="${CSS.escape(id)}"]`); if (i) i.value = v || 0; const b = $('#fcont'); if (b) { b.textContent = `Continuar (${nSel()})`; b.disabled = !nSel(); } vibra();
}
function agregarCodigo(v) {
  const k = norm(v), p = items().find(x => norm(x.codigo_barras) === k || norm(x.sku) === k), m = $('#fmsg'); if (!m) return;
  if (!p || !VERBOS[S.fl.k].vale(p)) { m.innerHTML = `<b style="color:var(--bad)">No hay un producto${p ? ' disponible aquí' : ''} con el código «${esc(v)}».</b>`; return; }
  if (S.fl.k === 'contar') { $('#fq').value = ''; S.fl.q = ''; $('#fl').innerHTML = listaFl(); const i = $(`.qn[data-id="${CSS.escape(p.id)}"]`); if (i) { i.focus(); i.scrollIntoView({ block: 'center' }); } m.innerHTML = `Escribe cuánto hay de <b>${esc(p.nombre)}</b>.`; return; }
  setQ(p.id, num(S.fl.c[p.id]) + 1); $('#fq').value = ''; S.fl.q = ''; $('#fl').innerHTML = listaFl(); m.innerHTML = `✓ <b>${esc(p.nombre)}</b> × ${fmt(S.fl.c[p.id])}`; $('#fq').focus();
}
Object.assign(ACC, ACC_ADMIN);

/* ---------- Catálogos y bodegas con sus categorías (antes solo en la versión clásica) ---------- */
const FIN_BOD = [['MATERIA_PRIMA', 'Materias primas'], ['PRODUCTO_TERMINADO', 'Producto terminado'], ['MERCANCIA', 'Mercancía para vender'], ['MERMA_CUARENTENA', 'Merma o cuarentena'], ['OTRA', 'Otra']];
const finNom = f => (FIN_BOD.find(x => x[0] === f) || [0, String(f || '').replace(/_/g, ' ').toLowerCase()])[1];
const catsTop = async () => (await api('maestro.listar', { entidad: 'categorias' })).filter(c => c.activa !== false && !c.padre_id);
async function bodegasPantalla() {
  S.bod = await api('bodegas.listar'); const todas = await api('maestro.listar', { entidad: 'categorias' }), nom = id => { const c = todas.find(x => x.id === id); if (!c || c.activa === false) return ''; const pa = c.padre_id && todas.find(x => x.id === c.padre_id); return pa ? pa.nombre + ' › ' + c.nombre : c.nombre + (todas.some(h => h.padre_id === c.id && h.activa !== false) ? ' (todas)' : ''); };
  const L = S.bod.filter(b => !['EN_TERCEROS', 'TRANSITO'].includes(b.finalidad));
  abrir(`<h1>Mis bodegas</h1><p class="s">Cada bodega guarda solo lo que le asignes: una categoría completa o solo algunas subcategorías. Toca una para cambiarlo.</p><div class="card">${L.map(b => `<div class="li" data-a="bodedit" data-p="${esc(b.id)}" ${b.activa === false ? 'style="opacity:.5"' : ''}><div class="t"><b>${esc(b.nombre)}${b.activa === false ? ' (inactiva)' : ''}</b><span>${esc(finNom(b.finalidad))} · ${(b.categorias || []).map(nom).filter(Boolean).map(esc).join(', ') || 'sin categorías'}</span></div><span class="tag">›</span></div>`).join('') || '<p class="sub">Aún no hay bodegas.</p>'}</div>
    ${can('bodegas_editar') ? '<button class="btn" data-a="bodedit" data-p="">＋ Nueva bodega</button>' : ''}<button class="link c" data-a="x">Cerrar</button>`);
}
async function bodegaForm(id) {
  const b = S.bod.find(x => x.id === id) || {}, todas = await api('maestro.listar', { entidad: 'categorias' }), cs = todas.filter(c => c.activa !== false && !c.padre_id), subDe = pid => todas.filter(c => c.activa !== false && c.padre_id === pid);
  if (!cs.length) throw new Error('Primero crea una categoría (Más → Catálogos) o un producto: así se crea su categoría.');
  const marc = id ? (b.categorias || []) : cs.map(c => c.id), exH = await extraHtml('bodegas', b.extra);
  abrir(`<h1>${id ? 'Editar bodega' : 'Nueva bodega'}</h1><label>Nombre</label><input id="bf_n" data-w="1" maxlength="60" value="${esc(b.nombre || '')}" placeholder="Ej.: Cuarto frío">
    <label>¿Para qué es?</label><select id="bf_f">${FIN_BOD.map(f => `<option value="${f[0]}" ${(b.finalidad || 'MERCANCIA') === f[0] ? 'selected' : ''}>${f[1]}</option>`).join('')}</select>
    <label>¿Qué puede guardar esta bodega?</label><p class="sub">Marca una <b>categoría completa</b> (acepta todas sus subcategorías) o solo las <b>subcategorías</b> que quieras (ej. solo Lociones). El sistema rechaza cualquier ingreso que no marques aquí.</p>
    <div class="card">${cs.map(c => `<label class="li" style="cursor:pointer"><input type="checkbox" data-bc="${esc(c.id)}" ${marc.includes(c.id) ? 'checked' : ''} style="width:22px;height:22px;flex:none"><div class="t"><b style="font-size:16px;color:inherit;text-transform:none;letter-spacing:0">${esc(c.nombre)}</b></div></label>${subDe(c.id).map(h => `<label class="li" style="cursor:pointer;padding-left:38px"><input type="checkbox" data-bc="${esc(h.id)}" data-bp="${esc(c.id)}" ${marc.includes(c.id) || marc.includes(h.id) ? 'checked' : ''} style="width:20px;height:20px;flex:none"><div class="t"><span style="font-size:15px;color:var(--tx)">↳ ${esc(h.nombre)}</span></div></label>`).join('')}`).join('')}</div>
    <label>Nota (opcional)</label><input id="bf_d" data-w="1" maxlength="200" value="${esc(b.descripcion || '')}">${exH}
    <button class="btn" data-a="bodsave" data-p="${esc(id)}">Guardar</button>
    ${id && can('bodegas_editar') ? `<button class="link c" data-a="bodestado" data-p="${esc(id)}|${b.activa === false ? '1' : '0'}">${b.activa === false ? 'Volver a activar esta bodega' : 'Desactivar esta bodega'}</button>` : ''}${id && can('bodegas_eliminar') ? btnElim('bodegas', id, b.nombre) : ''}<button class="link c" data-a="bodegas2">Volver</button>`);
  if (!can('bodegas_editar')) soloLectura();
}
const CAT_DEF = {
  categorias: { t: 'Categorías de productos', sing: 'categoría de producto', act: 'activa', f: [['nombre', 'Nombre', 'Ej.: Ingredientes'], ['descripcion', 'Descripción (opcional)', '']], tit: x => x.nombre, sub: x => x.descripcion || '' },
  unidades: { t: 'Unidades de medida', sing: 'unidad', act: 'activa', f: [['codigo', 'Código', 'Ej.: kg'], ['nombre', 'Nombre', 'Ej.: Kilogramo']], tit: x => x.nombre, sub: x => x.codigo },
  puntos_venta: { t: 'Puntos de venta', sing: 'punto de venta', act: 'activo', f: [['nombre', 'Nombre', 'Ej.: Caja principal'], ['bodega_id', 'Bodega de la que descuenta', '', 'bodega'], ['prefijo_doc', 'Prefijo de los documentos (opcional)', 'Ej.: GU']], tit: x => x.nombre, sub: x => (S.bod.find(b => b.id === x.bodega_id) || {}).nombre || '' },
  proveedores: { t: 'Proveedores', sing: 'proveedor', act: 'activo', f: [['nombre', 'Nombre', ''], ['nit', 'NIT o documento (opcional)', ''], ['contacto', 'Persona de contacto (opcional)', ''], ['telefono', 'Teléfono (opcional)', ''], ['email', 'Correo (opcional)', ''], ['direccion', 'Dirección (opcional)', '']], tit: x => x.nombre, sub: x => x.telefono || x.email || '' },
  clientes: { t: 'Clientes', sing: 'cliente', act: 'activo', f: [['nombre', 'Nombre', ''], ['nit', 'NIT o documento (opcional)', ''], ['contacto', 'Persona de contacto (opcional)', ''], ['telefono', 'Teléfono (opcional)', ''], ['email', 'Correo (opcional)', ''], ['direccion', 'Dirección (opcional)', '']], tit: x => x.nombre, sub: x => x.telefono || x.email || '' }
};
function catalogosMenu() {
  abrir(`<h1>Catálogos</h1><p class="s">Las listas que usa tu negocio.</p><button class="opt" data-a="bodegas2"><b>🏬 Bodegas y sus categorías</b></button>${Object.keys(CAT_DEF).map(k => `<button class="opt" data-a="catlista" data-p="${k}"><b>${k === 'clientes' && usaForm() ? 'Clientes y pacientes' : CAT_DEF[k].t}</b></button>`).join('')}${can('productos_editar') || can('productos_eliminar') ? '<button class="opt" data-a="prodinact"><b>📦 Productos desactivados</b></button>' : ''}<button class="link c" data-a="x">Cerrar</button>`);
}
async function catLista(ent) {
  const D = CAT_DEF[ent]; if (ent === 'puntos_venta') S.bod = await api('bodegas.listar');
  const L = await api('maestro.listar', { entidad: ent });
  let info = () => D.sub, ayuda = '', cuerpo = null;
  if (ent === 'categorias') {
    // Categorías principales con sus subcategorías debajo; por cada una: cuántos productos tiene y en qué bodegas se guarda
    const [B, IT] = await Promise.all([api('bodegas.listar'), items()]), bAct = B.filter(b => b.activa !== false && !['EN_TERCEROS', 'TRANSITO'].includes(b.finalidad));
    const mains = L.filter(c => !c.padre_id), subsDe = id => L.filter(c => c.padre_id === id), nom = a => a.map(b => b.nombre).join(', ');
    const nProd = (c, sub) => (IT || []).filter(p => sub ? p.subcategoria_id === c.id : p.categoria_id === c.id).length;
    const txtP = n => n + (n === 1 ? ' producto' : ' productos');
    const fila = (x, sub, padre) => {
      const act = x.activa !== false, ids = sub ? [x.id, padre.id] : [x.id];
      const todo = bAct.filter(b => (b.categorias || []).some(c => ids.includes(c)));
      const parcial = sub ? [] : bAct.filter(b => !(b.categorias || []).includes(x.id) && subsDe(x.id).some(h => (b.categorias || []).includes(h.id)));
      const partes = [x.descripcion || '', txtP(nProd(x, sub)), todo.length ? (sub ? 'Se guarda en: ' : 'Todo en: ') + nom(todo) : (parcial.length ? '' : '⚠️ Ninguna bodega la acepta todavía'), parcial.length ? 'Solo algunas subcategorías en: ' + nom(parcial) : ''].filter(Boolean);
      return `<div class="li" data-a="catedit" data-p="categorias|${esc(x.id)}" style="${sub ? 'padding-left:30px;' : ''}${act ? '' : 'opacity:.5'}"><div class="t"><b>${sub ? '↳ ' : ''}${esc(x.nombre)}${act ? '' : ' (inactiva)'}</b><span>${esc(partes.join(' · '))}</span></div><span class="tag">›</span></div>`;
    };
    ayuda = `<div class="note"><b>¿Cómo se organiza?</b> La <b>categoría principal</b> agrupa (Materias primas, Reventa…) y dentro van las <b>subcategorías</b> (Lociones, Suplementos, Medicamentos…). El <b>tipo de inventario</b> (reventa, insumo, ingrediente, producto terminado) se escoge al crear el producto. Cada bodega acepta una categoría completa o solo algunas subcategorías: se marca en <b>Bodegas y sus categorías</b>.</div>`;
    cuerpo = mains.map(c => `<div class="card">${fila(c, false)}${subsDe(c.id).map(h => fila(h, true, c)).join('')}${puedeEd(ent) ? `<button class="link" data-a="catedit" data-p="categorias||${esc(c.id)}">＋ Subcategoría de ${esc(c.nombre)}</button>` : ''}</div>`).join('') || '<div class="card"><p class="sub">Aún no hay categorías.</p></div>';
  }
  abrir(`<h1>${D.t}</h1>${ayuda}${cuerpo !== null ? cuerpo : `<div class="card">${L.map(x => `<div class="li" data-a="catedit" data-p="${ent}|${esc(x.id)}" ${x[D.act] === false ? 'style="opacity:.5"' : ''}><div class="t"><b>${esc(D.tit(x))}${x[D.act] === false ? ' (inactivo)' : ''}</b><span>${esc(info(x))}</span></div><span class="tag">›</span></div>`).join('') || `<p class="sub">Aún no hay registros.</p>`}</div>`}${ent === 'categorias' ? '<button class="btn g" data-a="bodegas2">🏬 Ver bodegas y sus categorías</button>' : ''}
    ${puedeEd(ent) ? `<button class="btn" data-a="catedit" data-p="${ent}|">＋ Nueva ${ent === 'categorias' ? 'categoría principal' : '(' + D.sing + ')'}</button>` : ''}<button class="link c" data-a="catalogos">Volver</button>`);
}
/** Pantalla «Mínimos sugeridos»: por producto y bodega, según lo que realmente sale. */
async function vMinSug(dias, guardar) {
  const r = await api('minimos.sugeridos', dias ? { dias_cobertura: dias, guardar_dias: !!guardar } : {}), L = r.items || [];
  S.msL = L; const cob = r.dias_cobertura, ops = Array.from(new Set([7, 10, 15, 20, 30, 45, 60, cob])).sort((a, b) => a - b);
  abrir(`<h1>Mínimos sugeridos</h1><p class="s">Calculados con lo que realmente <b>sale</b> de cada bodega (ventas, consumo en producción, envíos y traslados) en los últimos ${r.ventana} días. Cada mínimo cubre <b>${cob} días</b> de salida.</p>
    <label>Cubrir cuántos días de salida</label><select id="ms_d">${ops.map(n => `<option value="${n}" ${n === cob ? 'selected' : ''}>${n} días</option>`).join('')}</select>
    ${L.length ? `<div class="card">${L.map((x, i) => `<div class="li" style="cursor:default"><div class="t"><b>${x.sku ? `<span class="skuc">${esc(x.sku)}</span>` : ''}${esc(x.nombre)}</b><span>${esc(x.bodega)} · sale ≈ ${fmt(x.consumo_dia)}/día · hay ${fmt(x.stock)} · ${x.actual ? 'mínimo actual ' + fmt(x.actual) : 'sin mínimo'}</span></div><div style="text-align:right"><span class="sub">Sugerido</span><br><b style="font-size:18px">${fmt(x.sugerido)}</b><br><button class="btn mini" data-a="msap" data-p="${i}">Aplicar</button></div></div>`).join('')}</div>
      <button class="btn" data-a="msap" data-p="todos">Aplicar los ${L.length} sugeridos</button>` : `<div class="note">✅ Todo en orden: no hay mínimos por crear ni por corregir con lo que se ha movido hasta hoy. Las sugerencias aparecen a medida que hay ventas, consumo y traslados.</div>`}
    <button class="link c" data-a="x">Cerrar</button>`);
}
async function msAplicar(p) {
  const L = p === 'todos' ? (S.msL || []) : [(S.msL || [])[Number(p)]].filter(Boolean); if (!L.length) return;
  const cob = Number(($('#ms_d') || {}).value) || 0;
  await api('minimos.aplicar', { items: L.map(x => ({ producto_id: x.producto_id, bodega_id: x.bodega_id, minimo: x.sugerido })), _ref: 0 });
  await refrescar(); toast(L.length === 1 ? 'Mínimo aplicado' : L.length + ' mínimos aplicados'); await vMinSug(cob || undefined, false);
}
async function catForm(ent, id, padreIni) {
  const D = CAT_DEF[ent]; if (ent === 'puntos_venta') S.bod = await api('bodegas.listar');
  const LL = await api('maestro.listar', { entidad: ent }); S.cfL = LL; S.cfEnt = ent; S.cfId = id || '';
  const x = id ? LL.find(r => r.id === id) || {} : {}, exH = await extraHtml(ent, x.extra);
  const tieneHijas = ent === 'categorias' && id && LL.some(r => r.padre_id === id && r.activa !== false), padreSel = x.padre_id || padreIni || '';
  const padreHtml = ent === 'categorias' ? `<label>¿Es una subcategoría?</label><p class="sub">Déjalo en «Categoría principal» para crear un grupo grande (Materias primas, Reventa…). Elige una principal para crear una <b>subcategoría</b> dentro de ella (Lociones, Suplementos…).</p><select id="cf_padre" ${tieneHijas ? 'disabled' : ''}><option value="">Categoría principal</option>${LL.filter(r => !r.padre_id && r.activa !== false && r.id !== id).map(r => `<option value="${esc(r.id)}" ${r.id === padreSel ? 'selected' : ''}>Subcategoría de: ${esc(r.nombre)}</option>`).join('')}</select>${tieneHijas ? '<p class="sub">Tiene subcategorías, por eso no puede pasar a ser subcategoría.</p>' : ''}` : '';
  abrir(`<h1>${id ? 'Editar' : 'Nueva'} ${ent === 'categorias' ? (padreSel ? 'subcategoría' : 'categoría') : D.sing}</h1>${D.f.map(f => f[3] === 'bodega' ? `<label>${f[1]}</label><select id="cf_${f[0]}">${realBods().map(b => `<option value="${esc(b.id)}" ${x[f[0]] === b.id ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select>` : `<label>${f[1]}</label><input id="cf_${f[0]}" data-w="1" value="${esc(x[f[0]] || '')}" placeholder="${esc(f[2])}" ${{ telefono: 'type="tel" inputmode="tel" maxlength="25"', email: 'type="email" inputmode="email" autocapitalize="off" maxlength="100"', nit: 'maxlength="20" autocapitalize="characters"', nombre: 'maxlength="120"', contacto: 'maxlength="80"', direccion: 'maxlength="200"', codigo: 'maxlength="10" autocapitalize="off"', prefijo_doc: 'maxlength="5" autocapitalize="characters"' }[f[0]] || ''}>`).join('')}
    ${ent === 'proveedores' && usaProd() ? `<div class="chk"><input type="checkbox" id="cf_maq" ${x.maquilador === true ? 'checked' : ''}><label for="cf_maq" style="margin:0;color:var(--tx)">Presta servicio de maquila (fabrica por mí)</label></div>` : ''}
    ${ent === 'clientes' && usaForm() ? `<label>Categoría de paciente</label><select id="cf_catpac"><option value="">Sin categoría</option>${catsPac().map(c => `<option ${x.categoria_paciente === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''}
    ${padreHtml}${exH}<button class="btn" data-a="catsave" data-p="${ent}|${esc(id)}">Guardar</button>
    ${id && puedeEd(ent) ? `<button class="link c" data-a="catestado" data-p="${ent}|${esc(id)}|${x[D.act] === false ? '1' : '0'}">${x[D.act] === false ? 'Volver a activar' : 'Desactivar'}</button>` : ''}${id && puedeEl(ent) ? btnElim(ent, id, D.tit(x)) : ''}<button class="link c" data-a="catlista" data-p="${ent}">Volver</button>`);
  if (!puedeEd(ent)) soloLectura();
}
const ACC_CAT = {
  minsug: () => run(() => vMinSug()), msap: p => run(() => msAplicar(p)), usasug: p => { const [b, n] = p.split('|'), i = $$('.mb').find(q => q.dataset.b === b); if (i) { i.value = n; i.focus(); } },
  bodegas2: () => run(bodegasPantalla), bodedit: p => run(() => bodegaForm(p)), catalogos: () => catalogosMenu(),
  bodsave: p => run(async () => {
    S.bfId = p || ''; if (!marcarErrores([['bf_n', reglaDe('bf_n')($('#bf_n').value)], ['bf_d', vMax($('#bf_d').value, 200)]])) return;
    const n = $('#bf_n').value.replace(/\s+/g, ' ').trim();
    const cats = $$('[data-bc]').filter(i => i.checked && (!i.dataset.bp || !$$('[data-bc]').some(q => q.dataset.bc === i.dataset.bp && q.checked))).map(i => i.dataset.bc); if (!cats.length) throw new Error('Marca al menos una categoría para esta bodega.');
    const b = S.bod.find(x => x.id === p) || {};
    await api('bodegas.guardar', { id: p || undefined, nombre: n, finalidad: $('#bf_f').value, descripcion: $('#bf_d').value.trim(), responsable_id: b.responsable_id || '', categorias: cats, extra: await extraLeer('bodegas') });
    await refrescar(); await bodegasPantalla(); toast('Bodega guardada');
  }),
  bodestado: p => run(async () => { const [id, a] = p.split('|'); await api('bodegas.estado', { id, activo: a === '1' }); await refrescar(); await bodegasPantalla(); toast(a === '1' ? 'Bodega activada' : 'Bodega desactivada'); }),
  catlista: p => run(() => catLista(p)), catedit: p => run(() => { const [e, id, pa] = p.split('|'); return catForm(e, id, pa); }),
  catsave: p => run(async () => {
    const [ent, id] = p.split('|'), D = CAT_DEF[ent], reg = {}; if (id) reg.id = id;
    if (!marcarErrores(D.f.filter(f => f[3] !== 'bodega').map(f => ['cf_' + f[0], reglaCat(ent, f[0], $('#cf_' + f[0]).value || '')]))) return;
    D.f.forEach(f => { reg[f[0]] = ($('#cf_' + f[0]).value || '').trim(); });
    if (ent === 'categorias' && $('#cf_padre')) reg.padre_id = $('#cf_padre').value;
    reg.extra = await extraLeer(ent); if (ent === 'clientes' && $('#cf_catpac')) reg.categoria_paciente = $('#cf_catpac').value; if (ent === 'proveedores' && $('#cf_maq')) reg.maquilador = $('#cf_maq').checked;
    await api('maestro.guardar', { entidad: ent, registro: reg }); await refrescar(); await catLista(ent); toast('Guardado');
  }),
  catestado: p => run(async () => { const [ent, id, a] = p.split('|'); await api('maestro.estado', { entidad: ent, id, activo: a === '1' }); await refrescar(); await catLista(ent); toast(a === '1' ? 'Activado' : 'Desactivado'); })
};
Object.assign(ACC, ACC_CAT);

/* ---------- Consultar, modificar y eliminar según permisos ---------- */
const PERM_ENT = { productos: 'productos', proveedores: 'terceros', clientes: 'terceros', categorias: 'catalogos', unidades: 'catalogos', puntos_venta: 'catalogos', bodegas: 'bodegas' };
const puedeEd = ent => can(PERM_ENT[ent] + '_editar'), puedeEl = ent => can(PERM_ENT[ent] + '_eliminar');
const NOM_ENT = { productos: 'producto', proveedores: 'proveedor', clientes: 'cliente', categorias: 'categoría', unidades: 'unidad', puntos_venta: 'punto de venta', bodegas: 'bodega', campos: 'campo' };
/** Deja el formulario en modo consulta: sin escribir y sin botón de guardar. */
function soloLectura() {
  $$('#sh input,#sh select,#sh textarea').forEach(e => { e.disabled = true; });
  $$('#sh [data-a="bodsave"],#sh [data-a="catsave"],#sh [data-a="guardarprod"],#sh [data-a="campoguardar"]').forEach(b => b.remove());
  const h = $('#sh h1'); if (h) h.insertAdjacentHTML('afterend', '<p class="sub">Solo consulta: tu rol no puede modificar esto.</p>');
}
const btnElim = (kind, id, nombre) => `<button class="link c" style="color:var(--bad)" data-a="elim" data-p="${kind}|${esc(id)}|${esc(String(nombre).replace(/\|/g, '/'))}">🗑 Eliminar ${NOM_ENT[kind]}</button>`;
async function volverDe(kind) {
  if (kind === 'productos') { cerrar(); await refrescar(); }
  else if (kind === 'bodegas') { await refrescar(); await bodegasPantalla(); }
  else if (kind === 'campos') { S.campos = null; await camposPantalla(); }
  else { await refrescar(); await catLista(kind); }
}
const ACC_DEL = {
  elim: p => { const [k, id, n] = p.split('|');
    abrir(`<h1>¿Eliminar «${esc(n)}»?</h1><p class="s">Se borra del todo y no se puede deshacer. Si ya se usó en movimientos o documentos, el sistema no lo permite y te ofrece desactivarlo (deja de aparecer, pero conserva el historial).</p>
      <button class="btn" style="background:var(--bad);color:#fff" data-a="elim2" data-p="${k}|${esc(id)}|${esc(n)}">Sí, eliminar</button><button class="link c" data-a="x">No, cancelar</button>`); },
  elim2: p => run(async () => {
    const [k, id, n] = p.split('|');
    try { await api(k === 'bodegas' ? 'bodegas.eliminar' : k === 'campos' ? 'campos.eliminar' : 'maestro.eliminar', k === 'bodegas' || k === 'campos' ? { id } : { entidad: k, id }); }
    catch (err) {
      const puede = k !== 'campos';
      abrir(`<h1>No se puede eliminar</h1><p class="s">${esc(err.message)}</p>${puede ? `<button class="btn" data-a="desact" data-p="${k}|${esc(id)}">Desactivar «${esc(n)}» en su lugar</button>` : ''}${k === 'productos' && adm() ? `<button class="btn g" style="color:var(--bad)" data-a="etotal" data-p="${esc(id)}|${esc(String(n).replace(/\|/g, '/'))}">🗑 Borrar el producto con todo su historial…</button>` : ''}<button class="link c" data-a="x">Entendido</button>`); return;
    }
    cerrar(); await volverDe(k); toast('Eliminado');
  }),
  vaciar: () => abrir(`<h1>🧹 Vaciar datos de prueba</h1><div class="note bad"><b>No se puede deshacer.</b> Úsalo para dejar la empresa limpia después de probar.</div>
      <button class="opt" data-a="vaciar2" data-p="MOVIMIENTOS"><b>Borrar solo los movimientos</b><span>Compras, ventas, producción, traslados, ajustes, pedidos, documentos, stock y lotes. Conserva productos, recetas, bodegas, clientes, proveedores y usuarios. La numeración vuelve a 1.</span></button>
      <button class="opt" data-a="vaciar2" data-p="TODO"><b>Borrar todo, incluso los productos</b><span>Lo anterior y además los productos y sus recetas. Conserva bodegas, categorías, clientes, proveedores y usuarios.</span></button><button class="link c" data-a="x">Cancelar</button>`),
  vaciar2: p => run(async () => { const r = (await api('empresa.vaciar', { modo: p, simular: true })).borraria, NOM = { Movimientos: 'movimientos', Stock: 'existencias', Lotes: 'lotes', Documentos: 'documentos', Ventas: 'ventas', Ordenes_Compra: 'compras', Ordenes_Produccion: 'órdenes de producción', Solicitudes_Materiales: 'solicitudes de materiales', Traslados: 'traslados', Ajustes: 'ajustes', Pedidos: 'pedidos', Formulas: 'fórmulas', Recetas: 'recetas', Productos: 'productos' };
    abrir(`<h1>Se borrará:</h1><div class="card">${Object.keys(NOM).filter(k => r[k] > 0).map(k => `<div class="li" style="cursor:default"><div class="t"><b>${NOM[k]}</b></div><b>${r[k]}</b></div>`).join('') || '<p class="sub">No hay nada que borrar.</p>'}</div>
      <label>Para confirmar, escribe el nombre exacto de la empresa</label><input id="vc_n" placeholder="${esc(S.emp.nombre || '')}" autocomplete="off"><button class="btn" style="background:var(--bad);color:#fff" data-a="vaciar3" data-p="${p}">Vaciar definitivamente</button><button class="link c" data-a="x">Cancelar</button>`); }),
  vaciar3: p => run(async () => { await api('empresa.vaciar', { modo: p, confirmar: $('#vc_n').value }); cerrar(); await refrescar(); toast('Listo: datos de prueba borrados'); }),
  etotal: p => run(async () => { const [id, n] = p.split('|'); const r = await api('productos.eliminar_total', { id, simular: true }), b = r.borraria;
    const L = [['movimientos', 'movimientos de inventario'], ['documentos', 'documentos'], ['ventas', 'ventas'], ['compras', 'compras'], ['produccion', 'órdenes de producción'], ['traslados', 'traslados'], ['ajustes', 'ajustes'], ['pedidos', 'pedidos'], ['formulas', 'fórmulas'], ['lotes', 'lotes'], ['stock', 'registros de existencias'], ['recetas', 'recetas']].filter(x => b[x[0]] > 0);
    abrir(`<h1>Borrar todo de «${esc(n)}»</h1><div class="note bad"><b>Esto no se puede deshacer.</b> Cambia el historial: kardex, saldos, documentos y trazabilidad.</div>
      <p class="s">Se borrará el producto y:</p><div class="card">${L.map(x => `<div class="li" style="cursor:default"><div class="t"><b>${esc(x[1])}</b></div><b>${b[x[0]]}</b></div>`).join('') || '<p class="sub">No tiene historial.</p>'}</div>
      <p class="sub">Las ventas, compras, pedidos y traslados que incluyan otros productos se conservan sin este (con los totales recalculados). Los documentos que se quedan sin líneas se eliminan.</p>
      <label>Para confirmar, escribe el nombre exacto del producto</label><input id="et_n" placeholder="${esc(n)}" autocomplete="off"><button class="btn" style="background:var(--bad);color:#fff" data-a="etotal2" data-p="${esc(id)}">Borrar todo definitivamente</button><button class="link c" data-a="x">Cancelar</button>`); }),
  etotal2: p => run(async () => { const r = await api('productos.eliminar_total', { id: p, confirmar: $('#et_n').value }); cerrar(); await volverDe('productos'); toast('Borrado «' + r.producto + '» con todo su historial'); }),
  desact: p => run(async () => { const [k, id] = p.split('|'); await api(k === 'bodegas' ? 'bodegas.estado' : 'maestro.estado', k === 'bodegas' ? { id, activo: false } : { entidad: k, id, activo: false }); cerrar(); await volverDe(k); toast('Desactivado. Lo puedes volver a activar cuando quieras.'); }),
  prodestado: p => run(async () => { const [id, a] = p.split('|'); await api('maestro.estado', { entidad: 'productos', id, activo: a === '1' }); cerrar(); await refrescar(); toast(a === '1' ? 'Producto activado' : 'Producto desactivado'); }),
  prodinact: () => run(async () => {
    const L = (await api('maestro.listar', { entidad: 'productos' })).filter(x => x.activo === false);
    abrir(`<h1>Productos desactivados</h1><p class="s">No aparecen en Inventario ni se pueden vender. Toca uno para volver a activarlo o eliminarlo.</p><div class="card">${L.map(x => `<div class="li" data-a="inactdet" data-p="${esc(x.id)}"><div class="t"><b>${esc(x.nombre)}</b><span>${esc(x.sku)}</span></div><span class="tag">›</span></div>`).join('') || '<p class="sub">No hay productos desactivados.</p>'}</div><button class="link c" data-a="catalogos">Volver</button>`);
  }),
  inactdet: p => run(async () => {
    const x = (await api('maestro.listar', { entidad: 'productos' })).find(r => r.id === p) || {};
    abrir(`<h1>${esc(x.nombre)}</h1><p class="s">SKU ${esc(x.sku)} · desactivado</p>${puedeEd('productos') ? `<button class="btn" data-a="prodestado" data-p="${esc(p)}|1">Volver a activar</button>` : ''}${puedeEl('productos') ? btnElim('productos', p, x.nombre) : ''}<button class="link c" data-a="prodinact">Volver</button>`);
  })
};
Object.assign(ACC, ACC_DEL);


/* ---------- Campos propios (antes solo en la clásica) ---------- */
const ENT_CAMPOS = { productos: 'Productos', categorias: 'Categorías', unidades: 'Unidades', proveedores: 'Proveedores', clientes: 'Clientes', puntos_venta: 'Puntos de venta', bodegas: 'Bodegas' };
const TIPO_CAMPO = { texto: 'Texto corto', texto_largo: 'Texto largo', numero: 'Número', fecha: 'Fecha', lista: 'Lista de opciones', si_no: 'Sí / No' };
async function camposDe(ent) { if (!S.campos) S.campos = await api('campos.listar').catch(() => []); return S.campos.filter(c => c.entidad === ent && c.activo !== false && c.tipo !== 'imagen'); }
const parseEx = r => { try { return typeof r === 'string' ? JSON.parse(r || '{}') : (r || {}); } catch (e) { return {}; } };
/** Casillas de los campos propios de una sección, ya con los valores guardados. */
async function extraHtml(ent, extra) {
  const L = await camposDe(ent), v = parseEx(extra); if (!L.length) return '';
  return `<h3 class="sec">Datos propios de tu negocio</h3>` + L.map(c => {
    const x = v[c.clave], id = 'ex_' + c.clave, ay = c.ayuda ? `<p class="sub">${esc(c.ayuda)}</p>` : '', et = `<label>${esc(c.etiqueta)}${c.requerido ? ' *' : ''}</label>`;
    if (c.tipo === 'si_no') return `<div class="chk"><input type="checkbox" id="${id}" ${x === true || x === 'true' ? 'checked' : ''}><label for="${id}" style="margin:0;color:var(--tx)">${esc(c.etiqueta)}</label></div>${ay}`;
    if (c.tipo === 'lista') return `${et}<select id="${id}"><option value="">—</option>${(c.opciones || []).map(o => `<option ${x === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>${ay}`;
    if (c.tipo === 'texto_largo') return `${et}<textarea id="${id}" rows="3" placeholder="${esc(c.ejemplo || '')}">${esc(x || '')}</textarea>${ay}`;
    return `${et}<input id="${id}" type="${c.tipo === 'numero' ? 'number' : c.tipo === 'fecha' ? 'date' : 'text'}" ${c.tipo === 'numero' ? 'inputmode="decimal" data-libre="1"' : ''} value="${esc(x == null ? '' : x)}" placeholder="${esc(c.ejemplo || '')}">${ay}`;
  }).join('');
}
async function extraLeer(ent) {
  const o = {}; (await camposDe(ent)).forEach(c => { const e = $('#ex_' + c.clave); if (!e) return; o[c.clave] = c.tipo === 'si_no' ? e.checked : e.value; }); return o;
}
async function camposPantalla() {
  S.campos = await api('campos.listar');
  const L = S.campos.filter(c => ENT_CAMPOS[c.entidad]);
  abrir(`<h1>Campos propios</h1><p class="s">Agrega a cada sección los datos que tu negocio necesita (color, talla, registro sanitario…). Aparecen en su formulario.</p>
    ${Object.keys(ENT_CAMPOS).map(k => { const c = L.filter(x => x.entidad === k); return c.length ? `<label>${ENT_CAMPOS[k]}</label><div class="card">${c.map(x => `<div class="li" data-a="campoedit" data-p="${esc(x.id)}" ${x.activo === false ? 'style="opacity:.5"' : ''}><div class="t"><b>${esc(x.etiqueta)}</b><span>${esc(TIPO_CAMPO[x.tipo] || x.tipo)}${x.requerido ? ' · obligatorio' : ''}${x.activo === false ? ' · inactivo' : ''}</span></div><span class="tag">›</span></div>`).join('')}</div>` : ''; }).join('') || '<p class="sub">Aún no tienes campos propios.</p>'}
    <button class="btn" data-a="campoedit" data-p="">＋ Nuevo campo</button><button class="link c" data-a="x">Cerrar</button>`);
}
function campoForm(id) {
  const c = (S.campos || []).find(x => x.id === id) || {};
  abrir(`<h1>${id ? 'Editar campo' : 'Nuevo campo'}</h1>
    ${id ? `<p class="s">${esc(ENT_CAMPOS[c.entidad] || c.entidad)} · ${esc(TIPO_CAMPO[c.tipo] || c.tipo)} (esto no se cambia después)</p>` : `<label>¿En qué sección?</label><select id="cp_e">${Object.keys(ENT_CAMPOS).map(k => `<option value="${k}">${ENT_CAMPOS[k]}</option>`).join('')}</select>
    <label>¿Qué tipo de dato es?</label><select id="cp_t" data-a="cptipo">${Object.keys(TIPO_CAMPO).map(k => `<option value="${k}">${TIPO_CAMPO[k]}</option>`).join('')}</select>`}
    <label>Nombre del campo</label><input id="cp_n" value="${esc(c.etiqueta || '')}" placeholder="Ej.: Color">
    <div id="cp_ow" style="display:${c.tipo === 'lista' ? 'block' : 'none'}"><label>Opciones (separadas por coma)</label><input id="cp_o" value="${esc((c.opciones || []).join(', '))}" placeholder="Rojo, Azul, Verde"></div>
    <label>Ayuda (opcional)</label><input id="cp_a" value="${esc(c.ayuda || '')}" placeholder="Una frase corta que explique qué escribir">
    <div class="chk"><input type="checkbox" id="cp_r" ${c.requerido ? 'checked' : ''}><label for="cp_r" style="margin:0;color:var(--tx)">Es obligatorio</label></div>
    <button class="btn" data-a="campoguardar" data-p="${esc(id)}">Guardar</button>${id ? `<button class="link c" data-a="campoestado" data-p="${esc(id)}|${c.activo === false ? '1' : '0'}">${c.activo === false ? 'Volver a activar' : 'Desactivar (conserva los datos ya escritos)'}</button>${btnElim('campos', id, c.etiqueta)}` : ''}<button class="link c" data-a="campos">Volver</button>`);
}

/* ---------- Vocabulario: cada negocio con sus palabras (antes solo en la clásica) ---------- */
/** MISMO código que la versión clásica y el backend: reemplaza los términos estándar cuidando artículos y género. */
function vocabCrear(terminos, vocab) {
  const mapa = {}, formas = [];
  terminos.forEach(t => { const v = vocab[t.k]; if (!v) return; [[t.k, v.s], [t.p, v.p]].forEach(([f, dest]) => { if (!dest || (f.toLowerCase() === dest.toLowerCase() && v.g === t.g)) return; mapa[f.toLowerCase()] = { d: dest, g: v.g, gc: t.g }; formas.push(f); }); });
  if (!formas.length) return x => x;
  formas.sort((a, b) => b.length - a.length);
  const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const DET = 'de la|del|a la|al|la|el|los|las|unos|unas|una|un|estos|estas|este|esta|esos|esas|ese|esa|nuevos|nuevas|nuevo|nueva|ningún|ninguna|algún|alguna|otros|otras|otro|otra|todos|todas|cada';
  const re = new RegExp('(?<![\\p{L}\\d])(?:(' + DET + ')\\s+)?(' + formas.map(rx).join('|') + ')(?![\\p{L}\\d])', 'giu');
  const aF = { 'el': 'la', 'del': 'de la', 'al': 'a la', 'los': 'las', 'un': 'una', 'unos': 'unas', 'este': 'esta', 'estos': 'estas', 'ese': 'esa', 'esos': 'esas', 'nuevo': 'nueva', 'nuevos': 'nuevas', 'ningún': 'ninguna', 'algún': 'alguna', 'otro': 'otra', 'otros': 'otras', 'todos': 'todas' };
  const aM = {}; Object.keys(aF).forEach(k => { aM[aF[k]] = k; });
  const may = (o, x) => /^\p{Lu}/u.test(o) ? x.charAt(0).toUpperCase() + x.slice(1) : x;
  return texto => String(texto).replace(re, (m, det, nombre) => {
    const x = mapa[nombre.toLowerCase()]; if (!x) return m;
    let d = x.d; if (nombre.length > 1 && nombre === nombre.toUpperCase() && /\p{L}/u.test(nombre)) d = d.toUpperCase(); else d = may(nombre, d);
    if (!det) return d;
    let dt = det; if (x.g !== x.gc) { const l = det.toLowerCase(), n = x.g === 'f' ? aF[l] : aM[l]; if (n) dt = may(det, n); }
    return dt + ' ' + d;
  });
}
let VT = x => x, VOC_ON = false;
const VOC_TAGS = /^(LABEL|BUTTON|H[1-4]|P|SMALL|SUMMARY)$/, VOC_SEL = '[data-voc],.s,.sub,.note,.act,.opt,#toast,nav,.chk,.sec,.big';
function vocNodo(n) {
  if (!VOC_ON || !n) return;
  if (n.nodeType === 3) {
    const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT)$/.test(p.tagName) || p.closest('[data-nv]') || (p.closest('.li,#lst') && !p.closest('[data-voc]'))) return;
    if (p.tagName === 'OPTION' ? p.value !== '' : !(VOC_TAGS.test(p.tagName) || p.closest(VOC_SEL))) return;
    const o = n.nodeValue, t0 = VT(o); if (t0 === o) return;
    const prot = [...DATOS].filter(d => o.includes(d)).sort((a, b) => b.length - a.length); let v = o;
    prot.forEach((d, i) => { v = v.split(d).join('\uE000' + i + '\uE001'); });
    v = VT(v).replace(/\uE000(\d+)\uE001/g, (m, i) => prot[+i]); if (v !== o) n.nodeValue = v; return;
  }
  if (n.nodeType !== 1 || n.closest('[data-nv]')) return;
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; const L = []; while ((t = w.nextNode())) L.push(t); L.forEach(vocNodo);
}
function armarVoc() {
  const V = S.voc; VT = V ? vocabCrear(V.terminos, V.vocab) : (x => x); VOC_ON = !!V;
  if (!armarVoc.ob) { armarVoc.ob = new MutationObserver(ms => { if (!VOC_ON) return; ms.forEach(m => { if (m.type === 'childList') m.addedNodes.forEach(vocNodo); }); }); armarVoc.ob.observe(document.body, { childList: true, subtree: true }); }
  vocNodo($('#app')); vocNodo($('#toast'));
}
async function cargarVoc() { if (S.vocEmp !== (S.emp && S.emp.id)) { S.voc = await api('vocab.obtener').catch(() => null); S.vocEmp = S.emp && S.emp.id; S.campos = null; } armarVoc(); }
async function vocabPantalla() {
  S.voc = await api('vocab.obtener'); S.vocEmp = S.emp.id; const V = S.voc;
  abrir(`<div data-nv><h1>Nombres de tu negocio</h1><p class="s">Cada negocio usa sus propias palabras. Cámbialas aquí y se aplican en las pantallas y documentos. Ya cargamos las sugeridas para tu tipo de negocio.</p>
    ${V.terminos.map(t => { const x = V.vocab[t.k] || { s: t.k, p: t.p, g: t.g }; return `<div class="card" data-vk="${esc(t.k)}" style="padding:12px"><small class="sub">Estándar: ${esc(t.k)}</small><div class="row"><div><label>Singular</label><input data-vs value="${esc(x.s)}" maxlength="40"></div><div><label>Plural</label><input data-vp value="${esc(x.p)}" maxlength="40"></div></div><select data-vg><option value="m" ${x.g === 'm' ? 'selected' : ''}>el / un</option><option value="f" ${x.g === 'f' ? 'selected' : ''}>la / una</option></select></div>`; }).join('')}
    <button class="btn" data-a="vocguardar">Guardar nombres</button><button class="link c" data-a="vocreset">Volver a los sugeridos</button><button class="link c" data-a="x">Cerrar</button></div>`);
}
const ACC_CAMPOS = {
  campos: () => run(camposPantalla), campoedit: p => run(async () => { if (!S.campos) S.campos = await api('campos.listar'); campoForm(p); }),
  cptipo: () => { const t = $('#cp_t'); if (t) $('#cp_ow').style.display = t.value === 'lista' ? 'block' : 'none'; },
  campoguardar: p => run(async () => {
    const d = { id: p || undefined, etiqueta: $('#cp_n').value.trim(), opciones: $('#cp_o') ? $('#cp_o').value : '', ayuda: $('#cp_a').value.trim(), requerido: $('#cp_r').checked };
    if (!p) { d.entidad = $('#cp_e').value; d.tipo = $('#cp_t').value; } else { const c = S.campos.find(x => x.id === p) || {}; d.tipo = c.tipo; d.entidad = c.entidad; }
    await api('campos.guardar', d); S.campos = null; await camposPantalla(); toast('Campo guardado');
  }),
  campoestado: p => run(async () => { const [id, a] = p.split('|'); await api('campos.estado', { id, activo: a === '1' }); S.campos = null; await camposPantalla(); toast(a === '1' ? 'Campo activado' : 'Campo desactivado'); }),
  vocab: () => run(vocabPantalla),
  vocguardar: () => run(async () => {
    const vocab = {}; $$('[data-vk]').forEach(f => { vocab[f.dataset.vk] = { s: f.querySelector('[data-vs]').value, p: f.querySelector('[data-vp]').value, g: f.querySelector('[data-vg]').value }; });
    S.voc = await api('vocab.guardar', { vocab }); armarVoc(); cerrar(); toast('Nombres guardados');
  }),
  vocreset: () => run(async () => { S.voc = await api('vocab.guardar', { restablecer: true }); armarVoc(); await vocabPantalla(); toast('Se restablecieron los nombres'); })
};
Object.assign(ACC, ACC_CAMPOS);

/* ---------- Mi plan y pagos (antes solo en la clásica) ---------- */
const ESTPLAN2 = { DEMO: 'Versión de prueba', PAGADA: 'Plan activo', VENCIDA: 'Vencido' };
const MOD_VERBO = { recibir: 'compras', vender: 'ventas', mover: 'traslados', producir: 'produccion', contar: 'ajustes' };
const modOk = m => !m || !S.plan || !S.plan.modulos || S.plan.modulos.includes(m);
const fechaLarga = x => { const d = new Date(String(x).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? '' : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }); };
/** Aviso en «Hoy»: prueba por terminar o plan vencido. */
function avisoPlan() {
  const P = S.plan; if (!P || !adm()) return '';
  if (P.estado === 'VENCIDA') return `<div class="note bad" data-a="plan" style="cursor:pointer"><b>${P.alguna_vez_pago ? 'Tu plan venció' : 'Tu prueba terminó'}.</b> Puedes consultar todo, pero para registrar movimientos hay que activar el plan. Toca para ver cómo.</div>`;
  if (P.estado === 'DEMO' && P.dias <= 7) return `<div class="note" data-a="plan" style="cursor:pointer"><b>Tu prueba gratuita termina en ${P.dias} ${P.dias === 1 ? 'día' : 'días'}.</b> Toca para ver los planes.</div>`;
  if (P.estado === 'PAGADA' && P.dias <= 5) return `<div class="note" data-a="plan" style="cursor:pointer"><b>Tu plan vence en ${P.dias} ${P.dias === 1 ? 'día' : 'días'}.</b> Toca para renovar.</div>`;
  return '';
}
async function planPantalla() {
  const [P, PL] = await Promise.all([api('plan.estado'), api('planes.listar')]); S.plan = P; S.planes = PL; S.cmp = null;
  const pg = P.pago || {}, pend = (P.pagos || []).some(x => x.estado === 'REPORTADO'), mn = id => PL.modulos.find(m => m.id === id);
  const tit = P.estado === 'DEMO' ? `Tu prueba gratuita termina el ${fechaLarga(P.hasta)}` : P.estado === 'PAGADA' ? `Tu plan está activo hasta el ${fechaLarga(P.hasta)}` : `${P.alguna_vez_pago ? 'Tu plan venció' : 'Tu prueba terminó'} el ${fechaLarga(P.hasta)}`;
  abrir(`<h1>Mi plan</h1><div class="card"><b>${esc(ESTPLAN2[P.estado] || P.estado)} · ${P.dias} ${P.dias === 1 ? 'día' : 'días'}</b><p class="sub" style="margin:4px 0 0">${esc(tit)}.${P.estado === 'VENCIDA' ? ' No se borra nada: puedes consultar todo mientras tanto.' : ''}</p></div>
    ${P.plan_nombre && P.uso ? `<p class="sub">Uso de «${esc(P.plan_nombre)}»: ${[['usuarios', 'usuarios'], ['productos', 'productos'], ['bodegas', 'bodegas'], ['pv', 'puntos de venta']].map(([k, t]) => P.limites[k] ? P.uso[k] + '/' + P.limites[k] + ' ' + t : P.uso[k] + ' ' + t).join(' · ')}</p>` : ''}
    <h3 class="sec">Planes disponibles</h3>${PL.planes.map(x => `<div class="card" ${x.id === P.plan_id ? 'style="border:1px solid var(--gold)"' : ''}><b>${esc(x.nombre)}${x.id === P.plan_id ? ' · el tuyo' : ''}</b>${x.valor > 0 ? ` <span class="tag">${money(x.valor)} / ${x.dias} días</span>` : ''}<p class="sub" style="margin:4px 0 0">${esc(x.descripcion || '')}</p><p class="sub" style="margin:2px 0 0">${esc(x.modulos.map(m => (mn(m) || { n: m }).n.split(',')[0].split(':')[0]).join(' · ') || 'Inventario básico')}</p><p class="sub" style="margin:2px 0 0">${[['limite_usuarios', 'usuarios'], ['limite_productos', 'productos'], ['limite_bodegas', 'bodegas'], ['limite_pv', 'puntos de venta']].map(([k, t]) => x[k] ? 'hasta ' + x[k] + ' ' + t : '').filter(Boolean).join(' · ') || 'Sin límites'}</p></div>`).join('') || '<p class="sub">Aún no hay planes publicados.</p>'}
    <h3 class="sec">Cómo pagar</h3>${pg.valor > 0 ? `<div class="card"><b>Valor a pagar: ${money(pg.valor)} ${esc(pg.moneda || 'COP')}</b><p class="sub" style="margin:4px 0 0">Cubre ${pg.dias || 30} días y se suma al tiempo que ya te quede.</p></div>` : pg.precio ? `<p class="sub"><b>${esc(pg.precio)}</b> por empresa.</p>` : ''}
    ${pg.instrucciones ? `<p class="sub" style="white-space:pre-line">${esc(pg.instrucciones)}</p>` : `<p class="sub">Pide al proveedor del servicio los datos de pago${pg.contacto ? ': ' + esc(pg.contacto) : ''}.</p>`}
    ${pg.url ? `<a class="btn" href="${esc(pg.url)}" target="_blank" rel="noopener" style="display:block;text-align:center;text-decoration:none">Ir a pagar</a>` : ''}
    <h3 class="sec">Ya pagué</h3>${pend ? '<p class="sub">Tu aviso de pago está en revisión. Te activaremos en cuanto lo confirmemos.</p>' : `<p class="sub">Escribe la referencia de tu pago para que lo confirmemos.</p>
      ${PL.planes.length ? `<label>Plan que pagas</label><select id="pg_plan">${PL.planes.map(x => `<option value="${esc(x.id)}" ${x.id === P.plan_id ? 'selected' : ''}>${esc(x.nombre)}${x.valor > 0 ? ' · ' + money(x.valor) : ''}</option>`).join('')}</select>` : ''}
      <label>Referencia del pago</label><input id="pg_ref" placeholder="Ej.: Transferencia 123456"><label>Nota (opcional)</label><input id="pg_nota">
      <label>Foto o PDF del comprobante (opcional)</label><input id="pg_file" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" data-cmp="1"><p class="sub" id="pg_fs"></p>
      <button class="btn" data-a="planaviso">Avisar que ya pagué</button>`}
    ${(P.pagos || []).length ? `<h3 class="sec">Historial</h3><div class="card">${P.pagos.map(x => `<div class="li" style="cursor:default"><div class="t"><b>${x.estado === 'CONFIRMADO' ? 'Pago confirmado' : x.estado === 'REPORTADO' ? 'En revisión' : 'Rechazado'}</b><span>${esc(x.referencia)}${x.plan ? ' · ' + esc(x.plan) : ''} · ${esc(String(x.creado_en).slice(0, 10))}${x.hasta ? ' · hasta ' + esc(String(x.hasta).slice(0, 10)) : ''}</span></div></div>`).join('')}</div>` : ''}
    <button class="link c" data-a="x">Cerrar</button>`);
}
const ACC_PLAN = {
  plan: () => run(planPantalla),
  planaviso: () => run(async () => {
    const ref = $('#pg_ref').value.trim(); if (!ref) throw new Error('Escribe la referencia de tu pago.');
    await api('plan.reportar', { referencia: ref, nota: $('#pg_nota').value.trim(), comprobante_id: S.cmp ? S.cmp.id : '', plan_id: ($('#pg_plan') || {}).value || '' });
    S.cmp = null; await planPantalla(); toast('Aviso enviado. Te activaremos al confirmar el pago.');
  })
};
Object.assign(ACC, ACC_PLAN);

/* ---------- Administrar el servicio: empresas, pagos y planes (solo el dueño del servicio) ---------- */
const dia10 = x => String(x || '').slice(0, 10);
async function platMenu() {
  const [pagos, emps] = await Promise.all([api('plataforma.pagos'), api('plataforma.empresas')]); S.platE = emps; S.platP = pagos;
  const pend = pagos.filter(x => x.estado === 'REPORTADO');
  abrir(`<h1>Administrar el servicio</h1><p class="s">${emps.length} ${emps.length === 1 ? 'empresa' : 'empresas'} · ${emps.filter(e => e.estado_plan === 'PAGADA').length} con plan pagado</p>
    ${pend.length ? `<h3 class="sec">Pagos por confirmar (${pend.length})</h3><div class="card">${pend.map(x => `<div class="li" data-a="platpago" data-p="${esc(x.id)}"><div class="t"><b>${esc(x.empresa)}</b><span>${esc(x.referencia)}${x.plan ? ' · ' + esc(x.plan) : ''} · ${esc(dia10(x.creado_en))}</span></div><span class="tag">›</span></div>`).join('')}</div>` : '<p class="sub">No hay pagos por confirmar.</p>'}
    <h3 class="sec">Empresas</h3><div class="card">${emps.map(e => `<div class="li" data-a="platemp" data-p="${esc(e.id)}" ${e.activa ? '' : 'style="opacity:.5"'}><div class="t"><b>${esc(e.nombre)}${e.activa ? '' : ' (suspendida)'}</b><span>${esc(e.estado_plan === 'DEMO' ? 'Prueba' : e.estado_plan === 'PAGADA' ? 'Pagada' : 'Vencida')} · ${e.plan_dias} d · ${esc(e.dueno_email)}${e.pago_pendiente ? ' · 💬 pago por confirmar' : ''}</span></div><span class="tag">›</span></div>`).join('') || '<p class="sub">Aún no hay empresas.</p>'}</div>
    <button class="btn g" data-a="platplanes">Planes y precios</button><button class="link c" data-a="x">Cerrar</button>`);
}
function platEmp(id) {
  const e = (S.platE || []).find(x => x.id === id); if (!e) return;
  abrir(`<h1>${esc(e.nombre)}</h1><p class="s">${esc(e.dueno)} · ${esc(e.dueno_email)} · creada ${esc(dia10(e.creado_en))}</p><p class="sub">${e.usuarios} usuarios · ${e.productos} productos · ${e.movimientos} movimientos</p>
    <div class="card"><b>${e.estado_plan === 'DEMO' ? 'En prueba' : e.estado_plan === 'PAGADA' ? 'Plan pagado' : 'Vencida'}</b> · ${e.plan_dias} días · hasta ${esc(dia10(e.plan_hasta))}<p class="sub" style="margin:4px 0 0">Plan: ${esc(e.plan_nombre || e.plan || 'Sin plan (todo incluido)')} · Pagado en total: ${money(e.pagado_total)}</p></div>
    <button class="btn" data-a="platpagoreg" data-p="${esc(id)}">Registrar un pago</button>
    <label>Dar más días de prueba</label><div class="row"><input id="pe_d" type="number" inputmode="numeric" min="1" max="365" placeholder="Días"><button class="btn g" data-a="platext" data-p="${esc(id)}">Dar días</button></div>
    <label>Plan asignado</label><select id="pe_plan"><option value="">Sin plan (todo incluido)</option>${((S.platPl || {}).planes || []).map(x => `<option value="${esc(x.id)}" ${x.id === e.plan_id ? 'selected' : ''}>${esc(x.nombre)}${x.activo ? '' : ' (inactivo)'}</option>`).join('')}</select>
    <button class="btn g" data-a="platasig" data-p="${esc(id)}">Guardar plan</button>
    <button class="link c" data-a="platsusp" data-p="${esc(id)}|${e.activa ? '0' : '1'}">${e.activa ? 'Suspender esta empresa' : 'Reactivar esta empresa'}</button><button class="link c" data-a="plat">Volver</button>`);
}
async function platPagoForm(pagoId, empId) {
  const x = pagoId ? (S.platP || []).find(p => p.id === pagoId) : null, eid = x ? x.empresa_id : empId, e = (S.platE || []).find(z => z.id === eid) || {};
  if (!S.platPl) S.platPl = await api('plataforma.planes');
  abrir(`<h1>${x ? 'Confirmar pago' : 'Registrar un pago'}</h1><p class="s">${esc(e.nombre || '')}${x ? ' · referencia ' + esc(x.referencia) : ''}</p>
    ${x && x.nota ? `<p class="sub">Nota: ${esc(x.nota)}</p>` : ''}${x && x.comprobante ? `<button class="btn g" data-a="platcmp" data-p="${esc(x.id)}">📎 Ver comprobante</button>` : ''}
    <label>Plan</label><select id="pp_plan"><option value="">El plan actual de la empresa</option>${S.platPl.planes.filter(p => p.activo).map(p => `<option value="${esc(p.id)}" ${x && x.plan_id === p.id ? 'selected' : ''}>${esc(p.nombre)}${p.valor > 0 ? ' · ' + money(p.valor) : ''}</option>`).join('')}</select>
    <div class="row"><div><label>Valor recibido</label><input id="pp_v" type="number" inputmode="decimal" min="0" placeholder="Opcional"></div><div><label>Días que cubre</label><input id="pp_d" type="number" inputmode="numeric" min="1" placeholder="Los del plan"></div></div>
    ${x ? '' : '<label>Referencia</label><input id="pp_r" placeholder="Ej.: Efectivo / Transferencia 123">'}
    <button class="btn" data-a="platpagook" data-p="${esc(pagoId || '')}|${esc(eid)}">Confirmar pago y activar</button>
    ${x ? `<button class="link c" data-a="platpagono" data-p="${esc(pagoId)}">Rechazar este aviso</button>` : ''}<button class="link c" data-a="plat">Volver</button>`);
}
async function platPlanes() {
  S.platPl = await api('plataforma.planes'); const P = S.platPl;
  abrir(`<h1>Planes y precios</h1><p class="s">Cada plan define qué módulos incluye, sus límites y su valor.</p><div class="card">${P.planes.map(x => `<div class="li" data-a="platplan" data-p="${esc(x.id)}" ${x.activo ? '' : 'style="opacity:.5"'}><div class="t"><b>${esc(x.nombre)}${x.activo ? '' : ' (inactivo)'}</b><span>${x.valor > 0 ? money(x.valor) + ' / ' + x.dias + ' d' : 'Sin valor'} · ${x.empresas} ${x.empresas === 1 ? 'empresa' : 'empresas'}</span></div><span class="tag">›</span></div>`).join('')}</div>
    <button class="btn" data-a="platplan" data-p="">＋ Nuevo plan</button><button class="link c" data-a="plat">Volver</button>`);
}
function platPlanForm(id) {
  const P = S.platPl, x = P.planes.find(z => z.id === id) || { nombre: '', descripcion: '', valor: 0, dias: 30, limite_usuarios: 0, limite_productos: 0, limite_bodegas: 0, limite_pv: 0, modulos: [], activo: true };
  const n = (k, l, v) => `<div><label>${l}</label><input id="pc_${k}" type="number" inputmode="numeric" min="0" value="${esc(v)}"></div>`;
  abrir(`<h1>${id ? 'Editar plan' : 'Nuevo plan'}</h1><label>Nombre</label><input id="pc_nombre" value="${esc(x.nombre)}" placeholder="Ej.: Profesional"><label>Descripción corta</label><input id="pc_desc" value="${esc(x.descripcion || '')}">
    <div class="row">${n('valor', 'Valor', x.valor)}${n('dias', 'Días que cubre', x.dias)}</div><h3 class="sec">Límites (0 = sin límite)</h3>
    <div class="row">${n('lu', 'Usuarios', x.limite_usuarios)}${n('lp', 'Productos', x.limite_productos)}</div><div class="row">${n('lb', 'Bodegas', x.limite_bodegas)}${n('lv', 'Puntos de venta', x.limite_pv)}</div>
    <h3 class="sec">Módulos que incluye</h3>${P.modulos.map(m => `<div class="chk"><input type="checkbox" data-pmod="${esc(m.id)}" id="pm_${esc(m.id)}" ${x.modulos.includes(m.id) ? 'checked' : ''}><label for="pm_${esc(m.id)}" style="margin:0;color:var(--tx)">${esc(m.n)}</label></div>`).join('')}
    <div class="chk"><input type="checkbox" id="pc_activo" ${x.activo ? 'checked' : ''}><label for="pc_activo" style="margin:0;color:var(--tx)">Plan activo (las empresas lo pueden elegir)</label></div>
    <button class="btn" data-a="platplansave" data-p="${esc(id)}">Guardar plan</button><button class="link c" data-a="platplanes">Volver</button>`);
}
const ACC_PLAT = {
  plat: () => run(platMenu), platemp: p => run(async () => { if (!S.platPl) S.platPl = await api('plataforma.planes'); platEmp(p); }),
  platpago: p => run(() => platPagoForm(p, '')), platpagoreg: p => run(() => platPagoForm('', p)),
  platpagook: p => run(async () => {
    const [pid, eid] = p.split('|'), d = { empresa_id: eid, plan_id: $('#pp_plan').value, valor: num($('#pp_v').value), dias: num($('#pp_d').value) };
    if (pid) d.pago_id = pid; else { d.referencia = $('#pp_r').value.trim(); if (!d.referencia) throw new Error('Escribe la referencia del pago.'); }
    const r = await api('plataforma.pago', d); await platMenu(); toast('Pago confirmado. Activa hasta ' + dia10(r.hasta));
  }),
  platpagono: p => run(async () => { await api('plataforma.pago', { pago_id: p, rechazar: true }); await platMenu(); toast('Aviso rechazado'); }),
  platcmp: p => run(async () => { const r = await api('plataforma.comprobante', { pago_id: p }), bytes = Uint8Array.from(atob(r.base64), c => c.charCodeAt(0)), u = URL.createObjectURL(new Blob([bytes], { type: r.mime })); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 60000); }),
  platext: p => run(async () => { const d = Math.floor(num($('#pe_d').value)); if (!(d >= 1 && d <= 365)) throw new Error('Escribe entre 1 y 365 días.'); const r = await api('plataforma.extender', { id: p, dias: d }); await platMenu(); toast('Listo: hasta ' + dia10(r.hasta)); }),
  platasig: p => run(async () => { const e = S.platE.find(x => x.id === p); await api('plataforma.plan', { id: p, plan: e.plan, limite_usuarios: e.limite_usuarios, limite_productos: e.limite_productos, plan_id: $('#pe_plan').value }); await platMenu(); toast('Plan asignado'); }),
  platsusp: p => run(async () => { const [id, a] = p.split('|'); await api('plataforma.estado', { id, activa: a === '1' }); await platMenu(); toast(a === '1' ? 'Empresa reactivada' : 'Empresa suspendida'); }),
  platplanes: () => run(platPlanes), platplan: p => run(async () => { if (!S.platPl) S.platPl = await api('plataforma.planes'); platPlanForm(p); }),
  platplansave: p => run(async () => {
    const d = { id: p || undefined, nombre: $('#pc_nombre').value.trim(), descripcion: $('#pc_desc').value.trim(), valor: num($('#pc_valor').value), dias: num($('#pc_dias').value) || 30, limite_usuarios: num($('#pc_lu').value), limite_productos: num($('#pc_lp').value), limite_bodegas: num($('#pc_lb').value), limite_pv: num($('#pc_lv').value), modulos: $$('[data-pmod]').filter(i => i.checked).map(i => i.dataset.pmod), activo: $('#pc_activo').checked };
    await api('plataforma.planGuardar', d); S.platPl = null; await platPlanes(); toast('Plan guardado');
  })
};
Object.assign(ACC, ACC_PLAT);

/* ---------- Fórmulas médicas, pacientes y dispensación (antes solo en la clásica) ---------- */
const usaForm = () => S.cfg.usa_formulas === 'true' && modOk('formulas');
const EST_FOR = { BORRADOR: 'Por firmar', PENDIENTE: 'Por dispensar', PARCIAL: 'Dispensada en parte', DISPENSADA: 'Dispensada', ANULADA: 'Anulada', VENCIDA: 'Vencida' };
const catsPac = () => String(S.cfg.categorias_paciente === undefined ? 'Adulto,Niño,Adulto mayor' : S.cfg.categorias_paciente).split(',').map(x => x.trim()).filter(Boolean);
async function formulasLista() {
  const [F, cli] = await Promise.all([api('formulas.listar'), api('maestro.listar', { entidad: 'clientes' })]); S.form = F; S.pacs = cli;
  const nm = id => (cli.find(c => c.id === id) || {}).nombre || '—', nec = (F.necesario || []).filter(x => !x.alcanza);
  abrir(`<h1>Fórmulas médicas</h1><p class="s">Una fórmula no mueve inventario: se dispensa por ventas contra ella, completa o por partes.</p>
    ${nec.length ? `<div class="note bad"><b>Para dispensar lo pendiente falta producir o comprar:</b> ${nec.map(x => esc(nomProd(x.producto_id)) + ' (hay ' + fmt(x.en_stock) + ', se necesitan ' + fmt(x.pendiente) + ')').join('; ')}.</div>` : ''}
    <div class="card">${F.items.map(f => `<div class="li" data-a="fordet" data-p="${esc(f.id)}" ${['ANULADA', 'VENCIDA'].includes(f.estado) ? 'style="opacity:.55"' : ''}><div class="t"><b>${esc(f.numero)} · ${esc(nm(f.cliente_id))}</b><span>${esc(EST_FOR[f.estado] || f.estado)} · vigente hasta ${esc(String(f.vigente_hasta).slice(0, 10))}</span></div><span class="tag">›</span></div>`).join('') || '<p class="sub">Aún no hay fórmulas.</p>'}</div>
    ${can('formulas_crear') ? '<button class="btn" data-a="fornueva">＋ Nueva fórmula</button>' : ''}<button class="link c" data-a="x">Cerrar</button>`);
}
function formulaDet(id) {
  const f = S.form.items.find(x => x.id === id); if (!f) return; const nm = (S.pacs.find(c => c.id === f.cliente_id) || {}).nombre || '—';
  const abierta = ['PENDIENTE', 'PARCIAL'].includes(f.estado);
  abrir(`<h1>Fórmula ${esc(f.numero)}</h1><p class="s">${esc(nm)}${f.categoria_paciente ? ' · ' + esc(f.categoria_paciente) : ''} · ${esc(EST_FOR[f.estado] || f.estado)} · vigente hasta ${esc(String(f.vigente_hasta).slice(0, 10))}${f.medico ? ' · ' + esc(f.medico) : ''}</p>
    <div class="card">${f.detalle.map(l => `<div class="li" style="cursor:default"><div class="t"><b>${esc(nomProd(l.producto_id))}</b><span>${[l.dosis, l.frecuencia, l.duracion].filter(Boolean).map(esc).join(' · ') || 'Sin indicaciones'}</span></div><span class="tag">${fmt(l.dispensado)} / ${fmt(l.cantidad)}</span></div>`).join('')}</div>
    ${f.notas ? `<p class="sub">Notas: ${esc(f.notas)}</p>` : ''}
    ${abierta && can('ventas_crear') ? `<button class="btn" data-a="fordisp" data-p="${esc(id)}">💊 Dispensar</button>` : ''}
    ${f.estado === 'BORRADOR' && can('formulas_emitir') ? `<button class="btn" data-a="foremitir" data-p="${esc(id)}">✍️ Firmar y emitir</button>` : ''}
    <button class="btn g" data-a="forpdf" data-p="${esc(id)}">📄 Descargar PDF</button>
    ${!['ANULADA', 'DISPENSADA'].includes(f.estado) && (can('formulas_anular') || (f.estado === 'BORRADOR' && can('formulas_crear'))) ? `<button class="link c" data-a="foranular" data-p="${esc(id)}">Anular esta fórmula</button>` : ''}<button class="link c" data-a="formulas">Volver</button>`);
}
const filaFor = n => `<div class="card" data-fl="${n}" style="padding:12px"><select data-fp><option value="">Elige el producto…</option>${items().filter(p => ['PRODUCTO_TERMINADO', 'REVENTA'].includes(p.tipo)).map(p => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select>
  <div class="row"><div><label>Cantidad</label><input data-fc type="number" inputmode="decimal" min="0" placeholder="Ej.: 30"></div><div><label>Dosis</label><input data-fd placeholder="Ej.: 1 cápsula"></div></div>
  <div class="row"><div><label>Frecuencia</label><input data-ff placeholder="Cada 8 horas"></div><div><label>Duración</label><input data-fu placeholder="10 días"></div></div></div>`;
async function formulaNueva() {
  const [pacs, F] = await Promise.all([api('maestro.listar', { entidad: 'clientes' }), api('formulas.listar')]); S.pacs = pacs; const act = pacs.filter(c => c.activo !== false);
  if (!act.length) throw new Error('Primero crea al paciente (Más → Catálogos → Clientes).');
  S.forN = 1;
  abrir(`<h1>Nueva fórmula</h1><label>Paciente</label><select id="fo_cli">${act.map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}${c.categoria_paciente ? ' (' + esc(c.categoria_paciente) + ')' : ''}</option>`).join('')}</select>
    ${can('formulas_emitir') ? '' : `<label>Profesional que firmará</label><select id="fo_med">${(F.profesionales || []).map(m => `<option value="${esc(m.id)}">${esc(m.nombre)}${m.registro ? ' · ' + esc(m.registro) : ''}</option>`).join('')}</select>`}
    <div class="row"><div><label>Vigencia (días)</label><input id="fo_dias" type="number" inputmode="numeric" min="1" placeholder="${esc(S.cfg.formula_vigencia_dias || 30)}"></div><div><label>Notas (opcional)</label><input id="fo_notas"></div></div>
    <h3 class="sec">Productos</h3><div id="fo_filas">${filaFor(0)}</div><button class="link" data-a="formas">＋ Agregar otro producto</button><p class="sub">Si dejas la cantidad o las indicaciones en blanco, se usa la posología del producto para esa categoría de paciente.</p>
    <button class="btn" data-a="forguardar">Guardar fórmula</button><button class="link c" data-a="formulas">Volver</button>`);
}
async function formulaDispensar(id) {
  const f = S.form.items.find(x => x.id === id), pvs = (await api('maestro.listar', { entidad: 'puntos_venta' })).filter(x => x.activo !== false);
  if (!pvs.length) throw new Error('Primero crea un punto de venta (Más → Catálogos → Puntos de venta).');
  abrir(`<h1>Dispensar ${esc(f.numero)}</h1><p class="s">Se descuenta del inventario con el método de salida de tu negocio y queda anotado en la fórmula.</p>
    <label>Punto de venta</label><select id="dp_pv">${pvs.map(x => `<option value="${esc(x.id)}">${esc(x.nombre)}</option>`).join('')}</select>
    <div class="card">${f.detalle.filter(l => l.pendiente > 0).map(l => `<div class="li" style="cursor:default"><div class="t"><b>${esc(nomProd(l.producto_id))}</b><span>Pendiente: ${fmt(l.pendiente)}</span></div><input data-dp="${esc(l.producto_id)}" type="number" inputmode="decimal" min="0" max="${l.pendiente}" value="${l.pendiente}" style="width:90px"></div>`).join('')}</div>
    <label>¿Cómo pagó?</label><select id="dp_medio">${[['EFECTIVO', 'Efectivo'], ['TRANSFERENCIA', 'Transferencia'], ['TARJETA', 'Tarjeta'], ['CREDITO', 'Crédito'], ['OTRO', 'Otro']].map(x => `<option value="${x[0]}">${x[1]}</option>`).join('')}</select>
    <button class="btn" data-a="fordisp2" data-p="${esc(id)}">Dispensar y generar comprobante</button><button class="link c" data-a="fordet" data-p="${esc(id)}">Volver</button>`);
}
/** Posología sugerida por categoría de paciente (formulario de producto). */
const posHtml = p => { const L = parseEx(p.posologia ? '{"a":' + p.posologia + '}' : '{}').a || []; const cats = catsPac();
  return `<h3 class="sec">Posología sugerida (fórmulas)</h3><p class="sub">Opcional. Se usa para llenar la fórmula según la categoría del paciente.</p>${[0, 1, 2].map(i => { const x = L[i] || {}; return `<div class="card" data-ps="${i}" style="padding:12px"><select data-pc><option value="">Todas las categorías</option>${cats.map(c => `<option ${x.categoria === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><div class="row"><div><label>Dosis</label><input data-pd value="${esc(x.dosis || '')}"></div><div><label>Frecuencia</label><input data-pf value="${esc(x.frecuencia || '')}"></div></div><div class="row"><div><label>Duración</label><input data-pu value="${esc(x.duracion || '')}"></div><div><label>Cantidad</label><input data-pq type="number" inputmode="decimal" min="0" value="${esc(x.cantidad || '')}"></div></div></div>`; }).join('')}`; };
const posLeer = () => $$('[data-ps]').map(c => ({ categoria: c.querySelector('[data-pc]').value, dosis: c.querySelector('[data-pd]').value.trim(), frecuencia: c.querySelector('[data-pf]').value.trim(), duracion: c.querySelector('[data-pu]').value.trim(), cantidad: num(c.querySelector('[data-pq]').value) })).filter(x => x.dosis || x.frecuencia || x.duracion || x.cantidad > 0);
const formCfgHtml = () => `<h3 class="sec">Fórmulas</h3><label>Categorías de pacientes (separadas por coma)</label><input id="cf_cats" value="${esc(catsPac().join(', '))}" placeholder="Adulto, Niño, Adulto mayor"><button class="btn g" data-a="cfgtxt2" data-p="categorias_paciente|cf_cats">Guardar categorías</button>
  <label>Vigencia de una fórmula (días)</label><input id="cf_vig" type="number" inputmode="numeric" min="1" max="365" value="${esc(S.cfg.formula_vigencia_dias || 30)}"><button class="btn g" data-a="cfgtxt2" data-p="formula_vigencia_dias|cf_vig">Guardar vigencia</button>`;
const ACC_FOR = {
  formulas: () => run(formulasLista), fordet: p => run(async () => { if (!S.form) await formulasLista(); formulaDet(p); }),
  fornueva: () => run(formulaNueva), formas: () => { $('#fo_filas').insertAdjacentHTML('beforeend', filaFor(S.forN++)); },
  forguardar: () => run(async () => {
    const L = $$('[data-fl]').map(c => ({ producto_id: c.querySelector('[data-fp]').value, cantidad: num(c.querySelector('[data-fc]').value), dosis: c.querySelector('[data-fd]').value.trim(), frecuencia: c.querySelector('[data-ff]').value.trim(), duracion: c.querySelector('[data-fu]').value.trim() })).filter(l => l.producto_id);
    if (!L.length) throw new Error('Agrega al menos un producto a la fórmula.');
    const r = await api('formulas.guardar', { cliente_id: $('#fo_cli').value, notas: $('#fo_notas').value.trim(), vigencia_dias: num($('#fo_dias').value) || undefined, medico_id: $('#fo_med') ? $('#fo_med').value : undefined, lineas: L });
    await formulasLista(); toast(r.estado === 'BORRADOR' ? 'Borrador ' + r.numero + ' enviado al profesional para su firma' : 'Fórmula ' + r.numero + ' guardada');
  }),
  foremitir: p => run(async () => { await api('formulas.emitir', { id: p }); await formulasLista(); formulaDet(p); toast('Fórmula firmada y emitida'); }),
  forpdf: p => bajarPdf('formulas.pdf', { id: p }, false),
  foranular: p => abrir(`<h1>Anular fórmula</h1><label>Motivo</label><input id="fo_m" placeholder="Ej.: El médico cambió el tratamiento"><button class="btn" data-a="foranular2" data-p="${esc(p)}">Anular</button><button class="link c" data-a="fordet" data-p="${esc(p)}">Volver</button>`),
  foranular2: p => run(async () => { const m = $('#fo_m').value.trim(); if (!m) throw new Error('Escribe el motivo.'); await api('formulas.anular', { id: p, motivo: m }); await formulasLista(); toast('Fórmula anulada'); }),
  fordisp: p => run(() => formulaDispensar(p)),
  fordisp2: p => run(async () => {
    const L = $$('[data-dp]').map(i => ({ producto_id: i.dataset.dp, cantidad: num(i.value) })).filter(l => l.cantidad > 0); if (!L.length) throw new Error('Escribe cuánto dispensas de al menos un producto.');
    await api('ventas.guardar', { punto_venta_id: $('#dp_pv').value, formula_id: p, medio_pago: $('#dp_medio').value, lineas: L }); S.docs = null; await refrescar(); await formulasLista(); toast('Dispensado. El comprobante quedó en Documentos.');
  }),
  cfgtxt2: p => run(async () => { const [k, id] = p.split('|'); await api('config.guardar', { clave: k, valor: $('#' + id).value.trim() }); S.cfg = await api('config.listar'); toast('Guardado'); })
};
Object.assign(ACC, ACC_FOR);

/* ---------- Operaciones formales: compras, producción, traslados, ajustes, kardex y trazabilidad ---------- */
const EST_OPS = { SOLICITADA: ['Por aprobar', 'warn'], APROBADA: ['Aprobada', 'ok'], RECIBIDA_PARCIAL: ['Recibida en parte', 'warn'], RECIBIDA: ['Recibida', 'ok'], RECHAZADA: ['Rechazada', 'bad'], ANULADA: ['Anulada', 'bad'], ANULADO: ['Anulado', 'bad'],
  SOLICITADO: ['Por despachar', 'warn'], EN_TRANSITO: ['En camino', 'warn'], RECIBIDO: ['Recibido', 'ok'], DESPACHADA: ['Materiales entregados', 'warn'], CERRADA: ['Cerrada', 'ok'], PENDIENTE: ['Por aprobar', 'warn'], APROBADO: ['Aprobado', 'ok'], RECHAZADO: ['Rechazado', 'bad'] };
const tagE = e => { const x = EST_OPS[e] || [String(e || '').toLowerCase(), '']; return `<span class="tag ${x[1]}">${esc(x[0])}</span>`; };
const f10 = x => String(x || '').slice(0, 10);
const bn = id => (S.bod.find(b => b.id === id) || {}).nombre || '—';
const TIPO_AJ = { MERMA: 'Merma', DANO: 'Daño', PERDIDA: 'Pérdida', SOBRANTE: 'Sobrante', CONTEO: 'Conteo físico' };
const opLista = (titulo, sub, filas, nuevo) => abrir(`<h1>${titulo}</h1><p class="s">${sub}</p><div class="card">${filas || '<p class="sub">Aún no hay registros.</p>'}</div>${nuevo || ''}<button class="link c" data-a="x">Cerrar</button>`);
const opFila = (a, id, t, s, e) => `<div class="li" data-a="${a}" data-p="${esc(id)}"><div class="t"><b>${esc(t)}</b><span>${esc(s)}</span></div>${tagE(e)}</div>`;
async function provs() { return (await api('maestro.listar', { entidad: 'proveedores' })).filter(x => x.activo !== false); }
async function docsDe(id) { try { return (await api('documentos.listar', {})).filter(d => d.movimiento_id === id); } catch (e) { return []; } }
const btnDocs = D => D.map(d => `<button class="btn g" data-a="docpdf" data-p="${esc(d.id)}">📄 ${esc(String(d.tipo).replace(/_/g, ' ').toLowerCase())} ${esc(d.numero)}</button>`).join('');
/** Filas de productos para los formularios (producto + cantidad [+ costo]). */
const filaOp = (o, l) => `<div class="card" data-ol style="padding:12px"><select data-lp><option value="">Elige el producto…</option>${items().filter(o.filtro || (() => true)).map(p => `<option value="${esc(p.id)}" ${l && l.producto_id === p.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select>
  <div class="row"><div><label>Cantidad</label><input data-lc type="number" inputmode="decimal" min="0" value="${l && l.cantidad ? esc(l.cantidad) : ''}"></div>${o.costo ? `<div><label>${o.precio ? 'Precio unitario' : 'Costo unitario'}</label><input data-lk type="number" inputmode="decimal" min="0" value="${l && l.costo != null ? esc(l.costo) : ''}"></div>` : ''}</div></div>`;
const filasOp = (o, L) => `<div id="op_filas">${(L && L.length ? L : [null]).map(l => filaOp(o, l)).join('')}</div><button class="link" data-a="opadd">＋ Agregar otro producto</button>`;
function ajCalc() {
  const t = $('#aj_t'), b = $('#aj_b'); if (!t || !b) return; $$('[data-ol]').forEach(c => { const id = c.querySelector('[data-lp]').value, q = c.querySelector('[data-lc]').value, p = prod(id); let m = c.querySelector('.ajinfo'); if (!m) { m = document.createElement('p'); m.className = 'sub ajinfo'; c.appendChild(m); }
    if (!p) { m.textContent = ''; return; } const hay = (p.por_bodega && p.por_bodega[b.value]) || 0, n = num(q), u = p.unidad || '';
    m.textContent = q === '' ? `El sistema dice ${fmt(hay)} ${u} en esta bodega.` : t.value === 'CONTEO' ? `Sistema ${fmt(hay)} → contaste ${fmt(n)}: ${n === hay ? 'sin diferencia' : n > hay ? 'sobran ' + fmt(n - hay) : 'faltan ' + fmt(hay - n)} ${u}. Quedará en ${fmt(n)}.` : t.value === 'SOBRANTE' ? `Hay ${fmt(hay)} → quedarán ${fmt(Math.round((hay + n) * 1e4) / 1e4)} ${u}.` : `Hay ${fmt(hay)} → quedarán ${fmt(Math.round((hay - n) * 1e4) / 1e4)} ${u}.`; }); }
const leerOp = () => $$('[data-ol]').map(c => ({ producto_id: c.querySelector('[data-lp]').value, cantidad: num(c.querySelector('[data-lc]').value), costo: c.querySelector('[data-lk]') ? num(c.querySelector('[data-lk]').value) : undefined })).filter(l => l.producto_id);
const selBod = (id, sel, vacio, fin) => `<select id="${id}">${vacio ? `<option value="">${vacio}</option>` : ''}${realBods().map(b => `<option value="${esc(b.id)}" ${sel === b.id || (!sel && fin && b.finalidad === fin && b.id === (realBods().find(x => x.finalidad === fin) || {}).id) ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select>`;
const motivoSheet = (tit, acc, p, volver, ph) => abrir(`<h1>${tit}</h1><label>Motivo</label><input id="op_m" placeholder="${esc(ph || 'Escribe el motivo')}"><button class="btn" data-a="${acc}" data-p="${esc(p)}">Confirmar</button><button class="link c" data-a="${volver[0]}" data-p="${esc(volver[1] || '')}">Volver</button>`);

/* ----- Compras ----- */
async function comprasLista() {
  const [L, P] = await Promise.all([api('compras.listar'), provs()]); S.ocs = L; S.provL = P;
  opLista('Compras', 'Pide al proveedor, aprueba (si tu negocio lo exige) y recibe en la bodega.', L.map(o => opFila('ocdet', o.id, o.numero + ' · ' + ((P.find(p => p.id === o.proveedor_id) || {}).nombre || '—'), f10(o.fecha) + (can('costos_ver') ? ' · ' + money(o.total) : ''), o.estado)).join(''), can('compras_crear') ? '<button class="btn" data-a="ocnueva">＋ Nueva compra</button>' : '');
}
async function ocDet(id) {
  if (!S.ocs) await comprasLista(); const o = S.ocs.find(x => x.id === id); if (!o) return; const D = await docsDe(id), pv = (S.provL.find(p => p.id === o.proveedor_id) || {}).nombre || '—';
  const nada = o.detalle.every(l => !(l.recibido > 0)), edit = ['SOLICITADA', 'APROBADA'].includes(o.estado) && nada;
  abrir(`<h1>Compra ${esc(o.numero)}</h1><p class="s">${esc(pv)} · llega a ${esc(bn(o.bodega_destino_id))} · ${tagE(o.estado)}${o.fecha_esperada ? ' · esperada ' + esc(f10(o.fecha_esperada)) : ''}</p>
    <div class="card">${o.detalle.map(l => `<div class="li" style="cursor:default"><div class="t"><b>${esc(nomProd(l.producto_id))}</b><span>${can('costos_ver') ? money(l.costo) + ' c/u · ' : ''}recibido ${fmt(l.recibido)} de ${fmt(l.cantidad)}</span></div></div>`).join('')}</div>${o.notas ? `<p class="sub">Notas: ${esc(o.notas)}</p>` : ''}
    ${o.estado === 'SOLICITADA' && can('compras_aprobar') ? `<button class="btn" data-a="ocaprobar" data-p="${esc(id)}">✅ Aprobar</button><button class="btn g" data-a="ocrechazar" data-p="${esc(id)}">Rechazar</button>` : ''}
    ${['APROBADA', 'RECIBIDA_PARCIAL'].includes(o.estado) && can('compras_recibir') ? `<button class="btn" data-a="ocrecibir" data-p="${esc(id)}">📥 Recibir mercancía</button>` : ''}${btnDocs(D)}
    ${edit && can('compras_crear') ? `<button class="btn g" data-a="ocnueva" data-p="${esc(id)}">✏️ Modificar</button>` : ''}${edit && can('compras_anular') ? `<button class="link c" style="color:var(--bad)" data-a="ocanular" data-p="${esc(id)}">Anular esta compra</button>` : ''}<button class="link c" data-a="compras">Volver</button>`);
}
async function ocForm(id) {
  const P = await provs(); if (!P.length) throw new Error('Primero crea un proveedor (Más → Catálogos → Proveedores).'); if (!S.ocs) await comprasLista(); const o = id ? S.ocs.find(x => x.id === id) : null;
  abrir(`<h1>${o ? 'Modificar compra ' + esc(o.numero) : 'Nueva compra'}</h1><label>Proveedor</label><select id="oc_p">${P.map(p => `<option value="${esc(p.id)}" ${o && o.proveedor_id === p.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select>
    <label>¿A qué bodega llega?</label>${selBod('oc_b', o && o.bodega_destino_id)}<label>Fecha esperada (opcional)</label><input id="oc_f" type="date" value="${esc(o ? f10(o.fecha_esperada) : '')}">
    <h3 class="sec">Productos</h3>${filasOp({ costo: can('costos_ver') || true }, o && o.detalle)}<label>Notas (opcional)</label><input id="oc_n" value="${esc(o ? o.notas || '' : '')}">
    <button class="btn" data-a="ocguardar" data-p="${esc(id || '')}">Guardar compra</button><button class="link c" data-a="${o ? 'ocdet' : 'compras'}" data-p="${esc(id || '')}">Volver</button>`);
}
async function ocRecibir(id) {
  const o = S.ocs.find(x => x.id === id), pend = o.detalle.filter(l => l.cantidad - l.recibido > 1e-9);
  abrir(`<h1>Recibir ${esc(o.numero)}</h1><p class="s">Escribe lo que realmente llegó. Puedes recibir por partes.</p>${pend.map(l => { const p = prod(l.producto_id) || {}, falta = Math.round((l.cantidad - l.recibido) * 1e4) / 1e4;
    return `<div class="card" data-rl="${esc(l.producto_id)}" style="padding:12px"><b>${esc(nomProd(l.producto_id))}</b><p class="sub" style="margin:2px 0">Faltan ${fmt(falta)}</p><div class="row"><div><label>Llegó</label><input data-rc type="number" inputmode="decimal" min="0" max="${falta}" value="${falta}"></div>
      ${p.maneja_lote || p.maneja_vencimiento || usaLotes() ? `<div><label>Lote</label><input data-rlote placeholder="Opcional"></div>` : ''}</div>${p.maneja_vencimiento || usaVenc() ? `<label>Vence</label><input data-rv type="date">` : ''}</div>`; }).join('')}
    <button class="btn" data-a="ocrecibir2" data-p="${esc(id)}">Recibir y dar entrada</button><button class="link c" data-a="ocdet" data-p="${esc(id)}">Volver</button>`);
}
/* ----- Traslados ----- */
async function trasLista() {
  const L = await api('traslados.listar'); S.trs = L;
  opLista('Traslados', 'Salen de una bodega, van en camino y se reciben en la otra.', L.map(t => opFila('trdet', t.id, t.numero + ' · ' + bn(t.bodega_origen_id) + ' → ' + bn(t.bodega_destino_id), f10(t.fecha) + ' · ' + t.detalle.length + (t.detalle.length === 1 ? ' producto' : ' productos'), t.estado)).join(''), can('tras_crear') ? '<button class="btn" data-a="trnuevo">＋ Nuevo traslado</button>' : '');
}
async function trDet(id) {
  if (!S.trs) await trasLista(); const t = S.trs.find(x => x.id === id); if (!t) return; const D = await docsDe(id);
  abrir(`<h1>Traslado ${esc(t.numero)}</h1><p class="s">${esc(bn(t.bodega_origen_id))} → ${esc(bn(t.bodega_destino_id))} · ${tagE(t.estado)}</p>
    <div class="card">${t.detalle.map(l => `<div class="li" style="cursor:default"><div class="t"><b>${esc(nomProd(l.producto_id))}</b><span>pedido ${fmt(l.cantidad)}${t.estado !== 'SOLICITADO' ? ' · recibido ' + fmt(l.recibido) : ''}</span></div></div>`).join('')}</div>${t.notas ? `<p class="sub">Notas: ${esc(t.notas)}</p>` : ''}
    ${t.estado === 'SOLICITADO' && can('tras_despachar') ? `<button class="btn" data-a="trdespachar" data-p="${esc(id)}">📤 Despachar (sacar de la bodega)</button>` : ''}
    ${t.estado === 'EN_TRANSITO' && can('tras_recibir') ? `<button class="btn" data-a="trrecibir" data-p="${esc(id)}">📥 Recibir en destino</button>` : ''}${btnDocs(D)}
    ${t.estado === 'SOLICITADO' && can('tras_crear') ? `<button class="btn g" data-a="trnuevo" data-p="${esc(id)}">✏️ Modificar</button>` : ''}${['SOLICITADO', 'EN_TRANSITO'].includes(t.estado) && can('tras_crear') ? `<button class="link c" style="color:var(--bad)" data-a="tranular" data-p="${esc(id)}">Anular este traslado</button>` : ''}<button class="link c" data-a="traslados">Volver</button>`);
}
async function trForm(id) {
  if (!S.trs) await trasLista(); const t = id ? S.trs.find(x => x.id === id) : null;
  abrir(`<h1>${t ? 'Modificar traslado ' + esc(t.numero) : 'Nuevo traslado'}</h1><label>Sale de</label>${selBod('tr_o', t && t.bodega_origen_id)}<label>Va para</label>${selBod('tr_d', t && t.bodega_destino_id)}
    <h3 class="sec">Productos</h3>${filasOp({}, t && t.detalle)}<label>Notas (opcional)</label><input id="tr_n" value="${esc(t ? t.notas || '' : '')}">
    <button class="btn" data-a="trguardar" data-p="${esc(id || '')}">Guardar traslado</button><button class="link c" data-a="${t ? 'trdet' : 'traslados'}" data-p="${esc(id || '')}">Volver</button>`);
}
/* ----- Producción ----- */
async function prodLista() {
  const L = await api('produccion.listar'); S.ops = L;
  opLista('Producción', 'Pide materiales, aprueba, entrega, y registra lo producido (propia o con maquilador).', L.map(o => opFila('opdet', o.id, o.numero + ' · ' + nomProd(o.producto_id), fmt(o.cantidad_planificada) + ' planificadas · ' + f10(o.fecha_inicio) + (o.modalidad === 'MAQUILA' ? ' · maquila' : '') + (o.etapa === 'EMPAQUE' ? ' · empaque' : ''), o.estado)).join(''), can('prod_crear') ? '<button class="btn" data-a="opnueva">＋ Nueva orden de producción</button>' : '');
}
async function opDet(id) {
  if (!S.ops) await prodLista(); const o = S.ops.find(x => x.id === id); if (!o) return; const s = o.solicitud || {}, c = o.consumo;
  abrir(`<h1>Orden ${esc(o.numero)}</h1><p class="s">${esc(nomProd(o.producto_id))} · ${fmt(o.cantidad_planificada)} planificadas · ${tagE(o.estado)}${o.modalidad === 'MAQUILA' ? ' · maquila' : ''}</p>
    <p class="sub">Materiales de ${esc(bn(o.bodega_mp_id))} → producto terminado a ${esc(bn(o.bodega_pt_id))}</p>
    ${o.modalidad === 'MAQUILA' ? `<div class="note"><b>Le entregas:</b> ${((s.detalle || []).map(l => fmt(l.cantidad) + ' ' + esc(nomProd(l.componente_id))).join(' · ')) || '—'}<br><b>Recibes:</b> ${fmt(o.cantidad_planificada)} ${esc(nomProd(o.producto_id))}</div>` : ''}
    <h2>Materiales solicitados ${s.numero ? '(' + esc(s.numero) + ')' : ''}</h2><div class="card">${(s.detalle || []).map(l => `<div class="li" style="cursor:default"><div class="t"><b>${esc(nomProd(l.componente_id))}</b></div><b>${fmt(l.cantidad)}</b></div>`).join('') || '<p class="sub">—</p>'}</div>
    ${o.estado === 'CERRADA' ? `<p class="sub">Producido: <b>${fmt(o.cantidad_producida)}</b> · merma ${fmt(o.merma_total)}</p>` : ''}${c && c.costo_total != null && can('costos_ver') ? `<p class="sub">Costo de materiales: ${money(c.costo_total)}</p>` : ''}
    ${o.estado === 'SOLICITADA' && can('prod_aprobar') ? `<button class="btn" data-a="opaprobar" data-p="${esc(id)}">✅ Aprobar materiales</button><button class="btn g" data-a="oprechazar" data-p="${esc(id)}">Rechazar</button>` : ''}
    ${o.estado === 'APROBADA' && can('prod_despachar') ? `<button class="btn" data-a="opdespachar" data-p="${esc(id)}">📤 ${o.modalidad === 'MAQUILA' ? 'Enviar materiales al maquilador' : 'Entregar materiales a producción'}</button>` : ''}
    ${o.estado === 'DESPACHADA' && can('prod_cerrar') ? `<button class="btn" data-a="opcerrar" data-p="${esc(id)}">🏁 Registrar lo producido</button>` : ''}
    ${!['CERRADA', 'ANULADA', 'RECHAZADA'].includes(o.estado) && can('prod_anular') ? `<button class="link c" style="color:var(--bad)" data-a="opanular" data-p="${esc(id)}">Anular esta orden</button>` : ''}<button class="link c" data-a="produccion">Volver</button>`);
}
async function opForm() {
  const P = await provs(), mq = P.filter(x => x.maquilador === true), pts = items().filter(p => p.tipo === 'PRODUCTO_TERMINADO' && p.tiene_receta && !p.empaca);
  if (!pts.length) throw new Error('Primero necesitas un producto terminado con receta (Inventario → producto → Receta).');
  abrir(`<h1>Nueva orden de producción</h1><label>¿Qué se va a fabricar?</label><select id="op_pr">${pts.map(p => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select>
    <label>Cantidad</label><input id="op_c" type="number" inputmode="decimal" min="0"><label>Los materiales salen de</label>${selBod('op_bm', '', '', 'MATERIA_PRIMA')}<label>El producto terminado entra a</label>${selBod('op_bp', '', '', 'PRODUCTO_TERMINADO')}
    <label>¿Quién lo fabrica?</label><select id="op_mod" data-a="opmod"><option value="PROPIA">Mi propia producción</option>${mq.length ? '<option value="MAQUILA">Un maquilador (tercero)</option>' : ''}</select>
    <div id="op_mq" style="display:none"><label>Maquilador</label><select id="op_t">${mq.map(p => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select><label>Costo del servicio</label><input id="op_cs" type="number" inputmode="decimal" min="0"></div>
    ${mq.length ? '' : '<p class="sub">Para fabricar con un tercero, marca «Presta servicio de maquila» en el proveedor (Catálogos → Proveedores).</p>'}<label>Notas (opcional)</label><input id="op_n">
    <button class="btn" data-a="opguardar">Crear y pedir materiales</button><button class="link c" data-a="produccion">Volver</button>`);
}
/* ----- Ajustes ----- */
async function ajLista() {
  const L = await api('ajustes.listar'); S.ajs = L;
  opLista('Ajustes', 'Merma, daño, pérdida, sobrante o conteo físico, con su motivo y aprobación.', L.map(a => opFila('ajdet', a.id, a.numero + ' · ' + (TIPO_AJ[a.tipo] || a.tipo), bn(a.bodega_id) + ' · ' + f10(a.fecha) + ' · ' + a.motivo, a.estado)).join(''), can('aj_crear') ? '<button class="btn" data-a="ajnuevo">＋ Nuevo ajuste</button>' : '');
}
async function ajDet(id) {
  if (!S.ajs) await ajLista(); const a = S.ajs.find(x => x.id === id); if (!a) return;
  abrir(`<h1>Ajuste ${esc(a.numero)}</h1><p class="s">${esc(TIPO_AJ[a.tipo] || a.tipo)} · ${esc(bn(a.bodega_id))} · ${tagE(a.estado)}</p><p class="sub">Motivo: ${esc(a.motivo)}</p>
    <div class="card">${a.detalle.map(l => `<div class="li" style="cursor:default"><div class="t"><b>${esc(nomProd(l.producto_id))}</b><span>${l.conteo != null ? 'contó ' + fmt(l.conteo) + ' · el sistema decía ' + fmt(l.sistema) : ''}</span></div><b style="color:${l.signo > 0 ? 'var(--ok)' : 'var(--bad)'}">${l.signo > 0 ? '+' : '−'}${fmt(l.cantidad)}</b></div>`).join('')}</div>
    ${a.estado === 'PENDIENTE' && can('aj_aprobar') ? `<button class="btn" data-a="ajaprobar" data-p="${esc(id)}">✅ Aprobar y aplicar</button><button class="btn g" data-a="ajrechazar" data-p="${esc(id)}">Rechazar</button>` : ''}<button class="link c" data-a="ajustes">Volver</button>`);
}
function ajForm() {
  abrir(`<h1>Nuevo ajuste</h1><label>Tipo</label><select id="aj_t" data-a="ajtipo">${Object.keys(TIPO_AJ).map(k => `<option value="${k}">${TIPO_AJ[k]}</option>`).join('')}</select><p class="sub" id="aj_ayuda">En un conteo escribes lo que contaste; el sistema calcula la diferencia.</p>
    <label>Bodega</label>${selBod('aj_b', '')}<label>Motivo</label><input id="aj_m" placeholder="Ej.: Se cayó una estiba"><h3 class="sec">Productos</h3>${filasOp({}, null)}
    <button class="btn" data-a="ajguardar">Guardar ajuste</button><button class="link c" data-a="ajustes">Volver</button>`);
}
/* ----- Kardex y trazabilidad ----- */
function kdxPantalla() {
  abrir(`<h1>Kardex y trazabilidad</h1><h2>Kardex de un producto</h2><label>Producto</label><select id="kx_p"><option value="">Elige…</option>${items().map(p => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select>
    <label>Bodega (opcional)</label>${selBod('kx_b', '', 'Todas')}<button class="btn g" data-a="kdxver">Ver kardex</button><div id="kx_r"></div>
    <h2>Trazabilidad de un lote</h2><p class="sub">Hacia atrás: de qué materias primas salió. Hacia adelante: a quién se vendió.</p><button class="btn g" data-a="trazalotes">Elegir un lote</button><div id="tz_r"></div><button class="link c" data-a="x">Cerrar</button>`);
}
const tablaRep = r => `<p class="sub">${esc(r.titulo || '')}</p><div style="overflow-x:auto"><table class="tb"><tr>${r.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${r.filas.map(f => `<tr>${f.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${r.cols.length}">Sin datos</td></tr>`}</table></div>${r.pie ? `<p class="sub">${esc(r.pie)}</p>` : ''}`;
const ACC_OPS = {
  compras: () => run(comprasLista), ocdet: p => run(() => ocDet(p)), ocnueva: p => run(() => ocForm(p)),
  opadd: () => { const f = $('#op_filas'); if (f) { const c = f.querySelector('[data-ol]').cloneNode(true); c.querySelectorAll('input').forEach(i => { i.value = ''; }); c.querySelectorAll('.ajinfo').forEach(x => x.remove()); c.querySelector('select').value = ''; f.appendChild(c); } },
  ocguardar: p => run(async () => { const L = leerOp(); if (!L.length) throw new Error('Agrega al menos un producto.'); if (L.some(l => !(l.cantidad > 0))) throw new Error('Escribe la cantidad de cada producto.');
    const r = await api('compras.guardar', { id: p || undefined, proveedor_id: $('#oc_p').value, bodega_destino_id: $('#oc_b').value, fecha_esperada: $('#oc_f').value, notas: $('#oc_n').value.trim(), lineas: L.map(l => ({ producto_id: l.producto_id, cantidad: l.cantidad, costo: l.costo || 0 })) });
    await comprasLista(); toast((p ? 'Compra modificada ' : 'Compra creada ') + r.numero); }),
  ocaprobar: p => run(async () => { await api('compras.aprobar', { id: p, aprobar: true }); await comprasLista(); await ocDet(p); toast('Compra aprobada'); }),
  ocrechazar: p => motivoSheet('Rechazar compra', 'ocrechazar2', p, ['ocdet', p], 'Ej.: Proveedor sin existencias'),
  ocrechazar2: p => run(async () => { await api('compras.aprobar', { id: p, aprobar: false, motivo: $('#op_m').value.trim() }); await comprasLista(); toast('Compra rechazada'); }),
  ocanular: p => motivoSheet('Anular compra', 'ocanular2', p, ['ocdet', p], 'Ej.: Se pidió por error'),
  ocanular2: p => run(async () => { await api('compras.anular', { id: p, motivo: $('#op_m').value.trim() }); await comprasLista(); toast('Compra anulada'); }),
  ocrecibir: p => run(() => ocRecibir(p)),
  ocrecibir2: p => run(async () => { const L = $$('[data-rl]').map(c => ({ producto_id: c.dataset.rl, cantidad: num(c.querySelector('[data-rc]').value), lote: c.querySelector('[data-rlote]') ? c.querySelector('[data-rlote]').value.trim() : '', vencimiento: c.querySelector('[data-rv]') ? c.querySelector('[data-rv]').value : '' })).filter(l => l.cantidad > 0);
    if (!L.length) throw new Error('Escribe lo que llegó de al menos un producto.'); await api('compras.recibir', { id: p, lineas: L }); await refrescar(); await comprasLista(); toast('Mercancía recibida y con entrada a la bodega'); }),
  traslados: () => run(trasLista), trdet: p => run(() => trDet(p)), trnuevo: p => run(() => trForm(p)),
  trguardar: p => run(async () => { const L = leerOp(); if (!L.length) throw new Error('Agrega al menos un producto.'); if (L.some(l => !(l.cantidad > 0))) throw new Error('Escribe la cantidad de cada producto.');
    const r = await api('traslados.guardar', { id: p || undefined, bodega_origen_id: $('#tr_o').value, bodega_destino_id: $('#tr_d').value, notas: $('#tr_n').value.trim(), lineas: L.map(l => ({ producto_id: l.producto_id, cantidad: l.cantidad })) });
    await trasLista(); toast((p ? 'Traslado modificado ' : 'Traslado creado ') + r.numero); }),
  trdespachar: p => run(async () => { await api('traslados.despachar', { id: p }); await refrescar(); await trasLista(); await trDet(p); toast('Despachado: ya va en camino'); }),
  trrecibir: p => run(async () => { const t = S.trs.find(x => x.id === p);
    abrir(`<h1>Recibir ${esc(t.numero)}</h1><p class="s">Escribe lo que llegó. Si falta algo, puedes recibir el resto después.</p>${t.detalle.filter(l => l.cantidad - l.recibido > 1e-9).map(l => { const f = Math.round((l.cantidad - l.recibido) * 1e4) / 1e4; return `<div class="card" data-tl="${esc(l.producto_id)}" style="padding:12px"><b>${esc(nomProd(l.producto_id))}</b><p class="sub" style="margin:2px 0">Faltan ${fmt(f)}</p><input data-tc type="number" inputmode="decimal" min="0" max="${f}" value="${f}"></div>`; }).join('')}
      <button class="btn" data-a="trrecibir2" data-p="${esc(p)}">Recibir en ${esc(bn(t.bodega_destino_id))}</button><button class="link c" data-a="trdet" data-p="${esc(p)}">Volver</button>`); }),
  trrecibir2: p => run(async () => { const L = $$('[data-tl]').map(c => ({ producto_id: c.dataset.tl, cantidad: num(c.querySelector('[data-tc]').value) })).filter(l => l.cantidad > 0); if (!L.length) throw new Error('Escribe lo que llegó de al menos un producto.');
    await api('traslados.recibir', { id: p, lineas: L }); await refrescar(); await trasLista(); await trDet(p); toast('Recibido'); }),
  tranular: p => motivoSheet('Anular traslado', 'tranular2', p, ['trdet', p], 'Ej.: Se canceló el envío'),
  tranular2: p => run(async () => { await api('traslados.anular', { id: p, motivo: $('#op_m').value.trim() }); await refrescar(); await trasLista(); toast('Traslado anulado'); }),
  produccion: () => run(prodLista), opdet: p => run(() => opDet(p)), opnueva: () => run(opForm),
  opmod: () => { const m = $('#op_mod'); if (m) $('#op_mq').style.display = m.value === 'MAQUILA' ? 'block' : 'none'; },
  opguardar: () => run(async () => { const c = num($('#op_c').value); if (!(c > 0)) throw new Error('Escribe cuánto vas a fabricar.');
    const r = await api('produccion.guardar', { producto_id: $('#op_pr').value, cantidad: c, bodega_mp_id: $('#op_bm').value, bodega_pt_id: $('#op_bp').value, modalidad: $('#op_mod').value, tercero_id: $('#op_t') ? $('#op_t').value : '', costo_servicio: num(($('#op_cs') || {}).value), notas: $('#op_n').value.trim() });
    await prodLista(); toast('Orden ' + r.numero + ' creada. Materiales pedidos: ' + r.solicitud); }),
  opaprobar: p => run(async () => { await api('produccion.aprobar', { id: p, aprobar: true }); await prodLista(); await opDet(p); toast('Materiales aprobados'); }),
  oprechazar: p => motivoSheet('Rechazar la solicitud de materiales', 'oprechazar2', p, ['opdet', p], 'Ej.: Faltan materiales'),
  oprechazar2: p => run(async () => { await api('produccion.aprobar', { id: p, aprobar: false, motivo: $('#op_m').value.trim() }); await prodLista(); toast('Solicitud rechazada'); }),
  opdespachar: p => run(async () => { await api('produccion.despachar', { id: p }); await refrescar(); await prodLista(); await opDet(p); toast('Materiales entregados'); }),
  opcerrar: p => run(async () => { if (!S.ops) await prodLista(); const o = S.ops.find(x => x.id === p); if (!o) return; const mq = o.modalidad === 'MAQUILA', pr = prod(o.producto_id) || {};
    const env = {}; ((o.consumo && o.consumo.lineas) || []).forEach(l => { env[l.componente_id] = (env[l.componente_id] || 0) + Number(l.cantidad); });
    const otros = items().filter(x => x.id !== o.producto_id && x.tipo === 'PRODUCTO_TERMINADO');
    abrir(`<h1>${mq ? 'Recibir del maquilador' : 'Registrar lo producido'}</h1>${mq ? `<p class="s">Le enviaste: ${Object.keys(env).map(c => '<b>' + fmt(env[c]) + '</b> ' + esc(nomProd(c))).join(' · ') || '—'}</p>` : ''}
      <label>${mq ? 'Recibes: ' + esc(nomProd(o.producto_id)) : 'Cantidad producida'}</label><input id="oc_prod" type="number" inputmode="decimal" min="0" placeholder="Escribe 0 si el lote se perdió">
      ${pr.maneja_vencimiento ? '<label>Vencimiento</label><input id="oc_venc" type="date">' : ''}
      <label>Merma (opcional)</label><input id="oc_merma" type="number" inputmode="decimal" min="0">
      ${mq ? `<h2>Lo que el maquilador te devuelve sin usar</h2><p class="sub">Solo lo que regresa a tu bodega; lo demás se da por consumido.</p>${Object.keys(env).map(c => `<label>${esc(nomProd(c))} <small>(enviaste ${fmt(env[c])})</small></label><input class="ocd" data-c="${esc(c)}" type="number" inputmode="decimal" min="0" max="${env[c]}" placeholder="0">`).join('')}
      ${otros.length ? `<h2>Otros productos que también te entrega</h2><p class="sub">Por ejemplo, los sachets que sobraron del granel. Entran a tu bodega de producto terminado.</p>${[0, 1, 2].map(k => `<div class="row2"><select class="oxp"><option value="">— ninguno —</option>${otros.map(x => `<option value="${esc(x.id)}">${esc(x.nombre)}</option>`).join('')}</select><input class="oxq" type="number" inputmode="decimal" min="0" placeholder="Cantidad"></div>`).join('')}` : ''}
      <label>Costo del servicio</label><input id="oc_cs" type="number" inputmode="decimal" min="0" value="${esc(o.costo_servicio || '')}">` : ''}
      <button class="btn" data-a="opcerrar2" data-p="${esc(p)}">${mq ? 'Recibir y dar entrada a lo recibido' : 'Cerrar la orden y dar entrada al producto terminado'}</button><button class="link c" data-a="opdet" data-p="${esc(p)}">Volver</button>`); }),
  opcerrar2: p => run(async () => { const d = { id: p, cantidad_producida: $('#oc_prod').value, merma: num($('#oc_merma').value) };
    if ($('#oc_venc') && $('#oc_venc').value) d.vencimiento = $('#oc_venc').value;
    if ($('#oc_cs')) { d.costo_servicio = $('#oc_cs').value; d.devueltos = $$('.ocd').filter(x => x.value !== '').map(x => ({ componente_id: x.dataset.c, cantidad: num(x.value) }));
      d.extras = $$('.oxp').map((x, k) => ({ producto_id: x.value, cantidad: ($$('.oxq')[k] || {}).value })).filter(x => x.producto_id && x.cantidad !== ''); }
    await api('produccion.cerrar', d); await refrescar(); await prodLista(); await opDet(p); toast('Orden cerrada: lo recibido ya tiene entrada'); }),
  opanular: p => motivoSheet('Anular orden de producción', 'opanular2', p, ['opdet', p], 'Ej.: Ya no se fabrica'),
  opanular2: p => run(async () => { await api('produccion.anular', { id: p, motivo: $('#op_m').value.trim() }); await refrescar(); await prodLista(); toast('Orden anulada'); }),
  ajustes: () => run(ajLista), ajdet: p => run(() => ajDet(p)), ajnuevo: () => ajForm(),
  ajtipo: () => { ajCalc(); const t = $('#aj_t'); if (t) $('#aj_ayuda').textContent = t.value === 'CONTEO' ? 'En un conteo escribes lo que contaste; el sistema calcula la diferencia.' : t.value === 'SOBRANTE' ? 'Escribe cuánto sobra: entra al inventario.' : 'Escribe cuánto se perdió: sale del inventario.'; },
  ajguardar: () => run(async () => { const L = leerOp(); if (!L.length) throw new Error('Agrega al menos un producto.'); const m = $('#aj_m').value.trim(); if (m.length < 3) throw new Error('Escribe el motivo del ajuste.');
    const r = await api('ajustes.guardar', { tipo: $('#aj_t').value, bodega_id: $('#aj_b').value, motivo: m, lineas: L.map(l => ({ producto_id: l.producto_id, cantidad: l.cantidad })) }); await refrescar(); await ajLista(); toast('Ajuste ' + r.numero + (r.estado === 'PENDIENTE' ? ' enviado a aprobación' : ' aplicado')); }),
  ajaprobar: p => run(async () => { await api('ajustes.aprobar', { id: p, aprobar: true }); await refrescar(); await ajLista(); await ajDet(p); toast('Ajuste aprobado y aplicado'); }),
  ajrechazar: p => motivoSheet('Rechazar ajuste', 'ajrechazar2', p, ['ajdet', p], 'Ej.: Verificar de nuevo el conteo'),
  ajrechazar2: p => run(async () => { await api('ajustes.aprobar', { id: p, aprobar: false, motivo: $('#op_m').value.trim() }); await ajLista(); toast('Ajuste rechazado'); }),
  kardex: () => kdxPantalla(),
  kdxver: () => run(async () => { const id = $('#kx_p').value; if (!id) throw new Error('Elige un producto.'); const L = await api('kardex.listar', { producto_id: id, bodega_id: $('#kx_b').value || undefined });
    $('#kx_r').innerHTML = `<div style="overflow-x:auto"><table class="tb"><tr><th>Fecha</th><th>Movimiento</th><th>Bodega</th><th>±</th><th>Saldo</th></tr>${L.slice(-60).reverse().map(k => `<tr><td>${esc(f10(k.fecha))}</td><td>${esc(String(k.tipo).replace(/_/g, ' ').toLowerCase())} ${esc(k.numero || '')}${k.estado === 'ANULADO' ? ' (anulado)' : ''}</td><td>${esc(bn(k.bodega_id))}</td><td>${k.signo > 0 ? '+' : '−'}${fmt(k.cantidad)}</td><td>${fmt(k.saldo)}</td></tr>`).join('') || '<tr><td colspan="5">Sin movimientos</td></tr>'}</table></div>`; }),
  trazalotes: () => run(async () => { const L = await api('lotes.listar', {}); const sh = L.slice(0, 80);
    abrir(`<h1>Elige el lote</h1><div class="card">${sh.map(l => `<div class="li" data-a="trazalote" data-p="${esc(l.id)}"><div class="t"><b>${esc(nomProd(l.producto_id))}</b><span>Lote ${esc(l.codigo || l.id)}${l.vencimiento ? ' · vence ' + esc(f10(l.vencimiento)) : ''}</span></div><span class="tag">›</span></div>`).join('') || '<p class="sub">Aún no hay lotes.</p>'}</div><button class="link c" data-a="kardex">Volver</button>`); }),
  trazalote: p => run(async () => { const [a, b] = await Promise.all([api('reportes.ver', { tipo: 'TRAZ_ATRAS', lote_id: p }), api('reportes.ver', { tipo: 'TRAZ_ADELANTE', lote_id: p })]);
    abrir(`<h1>Trazabilidad del lote</h1><h2>Hacia atrás: de qué salió</h2>${tablaRep(a)}<h2>Hacia adelante: a quién se vendió</h2>${tablaRep(b)}<button class="btn g" data-a="trazapdf" data-p="${esc(p)}">📄 Descargar PDF</button><button class="link c" data-a="kardex">Volver</button>`); }),
  trazapdf: p => bajarPdf('reportes.pdf', { tipo: 'TRAZ_ATRAS', lote_id: p }, false)
};
Object.assign(ACC, ACC_OPS);
document.addEventListener('input', e => { if (e.target.closest && e.target.closest('[data-ol]')) ajCalc(); });

/* ---------- Empaque (granel → terminado, con trazabilidad por lote) y Pedidos con alistamiento ---------- */
const EST_PED = { PENDIENTE: ['Por alistar', 'warn'], ALISTADO: ['Alistado', 'ok'], ENTREGADO: ['Entregado', 'ok'], ANULADO: ['Anulado', 'bad'] };
const tagP = e => { const x = EST_PED[e] || [e, '']; return `<span class="tag ${x[1]}">${esc(x[0])}</span>`; };
async function empacarPantalla() {
  const L = await api('v2.empacables'); S.emp_l = L;
  abrir(`<h1>📦 Empacar</h1><p class="s">Elige el lote a granel que vas a envasar o empacar. El producto terminado queda con el mismo lote y vencimiento.</p>
    <div class="card">${L.map(l => `<div class="li" data-a="emp2" data-p="${esc(l.lote_id)}"><div class="t"><b>${esc(l.nombre)}</b><span>Lote ${esc(l.codigo)} · hay ${fmt(l.cantidad)} ${esc(l.unidad)}${l.vence ? ' · vence ' + esc(f10(l.vence)) : ''} · en ${esc(l.bodega)}</span></div><span class="tag ok">Empacar ›</span></div>`).join('') || '<p class="sub">No hay producto a granel por empacar. Primero produce uno (Producir) y aparecerá aquí.</p>'}</div><button class="link c" data-a="x">Cerrar</button>`);
}
async function empacar2(lote) {
  const l = S.emp_l.find(x => x.lote_id === lote); if (!l) return; if (!l.terminados.length) throw new Error('Ningún producto terminado usa «' + l.nombre + '» en su composición. Defínelo en el producto terminado («¿De qué está hecho?»).');
  S.empq = { l, t: l.terminados[0].id, rec: {} };
  for (const t of l.terminados) S.empq.rec[t.id] = (await api('v2.producto', { id: t.id })).receta;
  abrir(`<h1>Empacar lote ${esc(l.codigo)}</h1><p class="s">${esc(l.nombre)} · hay ${fmt(l.cantidad)} ${esc(l.unidad)}${l.vence ? ' · vence ' + esc(f10(l.vence)) : ''}</p>
    <label>¿Qué producto terminado sale?</label><select id="em_t" data-a="emprev">${l.terminados.map(t => `<option value="${esc(t.id)}">${esc(t.nombre)}</option>`).join('')}</select>
    <div class="row"><div><label>Unidades bien empacadas</label><input id="em_c" type="number" inputmode="decimal" min="0" data-a="emprev"></div><div><label>Dañadas (merma de empaque)</label><input id="em_m" type="number" inputmode="decimal" min="0" placeholder="0" data-a="emprev"></div></div>
    <div id="em_prev"></div><label>Notas (opcional)</label><input id="em_n">
    <button class="btn" data-a="emp3">Confirmar empaque</button><button class="link c" data-a="empacar">Volver</button>`);
  empPrev();
}
function empPrev() {
  const E = S.empq; if (!E || !$('#em_prev')) return; const t = $('#em_t').value, c = num($('#em_c').value), m = num($('#em_m').value), n = c + m, rec = E.rec[t] || [], u = id => ((prod(id) || {}).unidad || '').toLowerCase();
  const filas = rec.map(r => { const q = r.cantidad * n * (1 + r.merma_pct / 100), es = r.componente_id === E.l.producto_id, hay = es ? E.l.cantidad : r.stock, mal = q > hay + 1e-9;
    return `<div class="li" style="cursor:default"><div class="t"><b>${esc(r.nombre)}${es ? ' (lote ' + esc(E.l.codigo) + ')' : ''}</b><span>hay ${fmt(hay)} ${esc(u(r.componente_id))} → <b style="color:var(--${mal ? 'bad' : 'ok'})">quedarán ${fmt(Math.round((hay - q) * 1e4) / 1e4)}</b></span></div><b style="color:var(--${mal ? 'bad' : 'tx'})">−${fmt(Math.round(q * 1e4) / 1e4)} ${esc(u(r.componente_id))}</b></div>`; }).join('');
  const tt = prod(t) || {};
  $('#em_prev').innerHTML = n > 0 ? `<div class="card"><b>Se descontará:</b>${filas}</div><div class="card"><b>Entra a la bodega:</b><div class="li" style="cursor:default"><div class="t"><b>${esc(tt.nombre || '')}</b><span>lote ${esc(E.l.codigo)}${E.l.vence ? ' · vence ' + esc(f10(E.l.vence)) : ''}</span></div><b style="color:var(--ok)">+${fmt(c)} ${esc(u(t))}</b></div></div>` : '';
}
const ACC_EMP = {
  empacar: () => run(empacarPantalla), emp2: p => run(() => empacar2(p)), emprev: () => empPrev(),
  emp3: () => run(async () => { const E = S.empq, c = num($('#em_c').value); if (!(c > 0)) throw new Error('Escribe cuántas unidades quedaron bien empacadas.');
    const r = await api('v2.empacar', { lote_id: E.l.lote_id, producto_id: $('#em_t').value, cantidad: c, merma: num($('#em_m').value), notas: $('#em_n').value.trim() }); await refrescar();
    abrir(`<div class="big">✅</div><h1 style="text-align:center">¡Empacado!</h1><p class="s" style="text-align:center">Orden <b>${esc(r.numero)}</b> · lote <b>${esc(r.lote)}</b><br>${fmt(c)} unidades terminadas con la trazabilidad del lote a granel.</p>
      <button class="btn g" data-a="empacar">Empacar otro lote</button><button class="btn g" data-a="kardex">Ver trazabilidad</button><button class="link c" data-a="x">Volver al inicio</button>`); }),
  /* ----- Pedidos ----- */
  pedidos: () => run(pedLista), peddet: p => run(() => pedDet(p)), pednuevo: p => run(() => pedForm(p)),
  pedguardar: p => run(async () => { const L = leerOp(); if (!L.length) throw new Error('Agrega al menos un producto.'); if (L.some(l => !(l.cantidad > 0))) throw new Error('Escribe la cantidad de cada producto.');
    const r = await api('pedidos.guardar', { id: p || undefined, cliente_id: $('#pd_c').value, bodega_id: $('#pd_b').value, fecha_entrega: $('#pd_f').value, notas: $('#pd_n').value.trim(), lineas: L.map(l => ({ producto_id: l.producto_id, cantidad: l.cantidad, precio: l.costo })) });
    await pedLista(); toast((p ? 'Pedido modificado ' : 'Pedido creado ') + r.numero); }),
  pedalistar: p => run(async () => { await api('pedidos.alistar', { id: p }); await pedLista(); await pedDet(p); toast('Pedido alistado: lotes asignados'); }),
  pedentregar: p => run(async () => { const pvs = (await api('maestro.listar', { entidad: 'puntos_venta' })).filter(x => x.activo !== false); if (!pvs.length) throw new Error('Primero crea un punto de venta (Más → Catálogos → Puntos de venta).');
    abrir(`<h1>Entregar pedido</h1><p class="s">Al entregarlo se convierte en una venta con los lotes alistados.</p><label>Punto de venta</label><select id="pe_pv">${pvs.map(x => `<option value="${esc(x.id)}">${esc(x.nombre)}</option>`).join('')}</select>
      <label>¿Cómo pagó?</label><select id="pe_m">${[['EFECTIVO', 'Efectivo'], ['TRANSFERENCIA', 'Transferencia'], ['TARJETA', 'Tarjeta'], ['CREDITO', 'Crédito'], ['OTRO', 'Otro']].map(x => `<option value="${x[0]}">${x[1]}</option>`).join('')}</select>
      <button class="btn" data-a="pedentregar2" data-p="${esc(p)}">Confirmar entrega</button><button class="link c" data-a="peddet" data-p="${esc(p)}">Volver</button>`); }),
  pedentregar2: p => run(async () => { const r = await api('pedidos.entregar', { id: p, punto_venta_id: $('#pe_pv').value, medio_pago: $('#pe_m').value }); await refrescar(); await pedLista(); toast('Entregado · venta ' + r.venta); }),
  pedanular: p => motivoSheet('Anular pedido', 'pedanular2', p, ['peddet', p], 'Ej.: El cliente canceló'),
  pedanular2: p => run(async () => { await api('pedidos.anular', { id: p, motivo: $('#op_m').value.trim() }); await pedLista(); toast('Pedido anulado'); })
};
Object.assign(ACC, ACC_EMP);
document.addEventListener('input', e => { if (e.target.id === 'em_c' || e.target.id === 'em_m') empPrev(); });
document.addEventListener('change', e => { if (e.target.id === 'em_t') empPrev(); });
document.addEventListener('change', e => { const t = e.target; if (t.id === 'i_ord') { S.orden = t.value; LS.set('orden', t.value); } else if (t.id === 'i_cat') { S.fcat = t.value; S.fsub = ''; S.pmax = 80; $('#m').innerHTML = vInv(); return; } else if (t.id === 'i_sub') S.fsub = t.value; else if (t.id === 'i_tipo') S.ftipo = t.value; else return; S.pmax = 80; repintaInv(); });
/** Al cambiar el tipo de inventario de un producto (Reventa ↔ Producto terminado), la categoría debe aceptar el tipo nuevo: se ofrecen solo las que lo aceptan. */
document.addEventListener('change', e => { const t = e.target; if (t.id !== 'pf_tp' || !S.pf || !$('#pf_k')) return; const nuevo = t.value, k = $('#pf_k'), actual = k.value;
  const acepta = c => c.activa !== false && !c.padre_id && (!c.tipos || String(c.tipos).split(',').includes(nuevo)), L = (S.pfTodas || []).filter(acepta);
  const mantiene = L.some(c => c.id === actual), sug = mantiene ? actual : ((catParaTipo(L, nuevo, false) || L[0] || {}).id || '');
  k.innerHTML = L.map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join(''); k.value = sug;
  if (!mantiene) toast('La categoría anterior no guarda ese tipo: se eligió «' + ((L.find(c => c.id === sug) || {}).nombre || '') + '». Revísala antes de guardar.');
  k.dispatchEvent(new Event('change', { bubbles: true })); });
document.addEventListener('change', e => { if (e.target.id === 'pf_g' && S.pf && !S.pf.id && $('#pf_k')) { const c = catParaTipo(S.pfCats || [], S.pf.tipo, e.target.checked); $('#pf_k').value = c ? c.id : ''; } });
async function pedLista() {
  const [L, C] = await Promise.all([api('pedidos.listar'), api('maestro.listar', { entidad: 'clientes' })]); S.peds = L; S.cliL = C;
  const nc = id => (C.find(c => c.id === id) || {}).nombre || 'Consumidor final';
  abrir(`<h1>Pedidos</h1><p class="s">El cliente pide, se alista con sus lotes y se entrega (se vuelve venta).</p><div class="card">${L.map(o => `<div class="li" data-a="peddet" data-p="${esc(o.id)}"><div class="t"><b>${esc(o.numero)} · ${esc(nc(o.cliente_id))}</b><span>${esc(f10(o.fecha))}${o.fecha_entrega ? ' · entrega ' + esc(f10(o.fecha_entrega)) : ''}${can('costos_ver') || can('ventas_ver') ? ' · ' + money(o.total) : ''}</span></div>${tagP(o.estado)}</div>`).join('') || '<p class="sub">Aún no hay pedidos.</p>'}</div>${can('ped_crear') ? '<button class="btn" data-a="pednuevo">＋ Nuevo pedido</button>' : ''}<button class="link c" data-a="x">Cerrar</button>`);
}
async function pedDet(id) {
  if (!S.peds) await pedLista(); const o = S.peds.find(x => x.id === id); if (!o) return; try { S.lotesCache = await api('lotes.listar', {}); } catch (e) { S.lotesCache = []; } const D = await docsDe(id), nc = (S.cliL.find(c => c.id === o.cliente_id) || {}).nombre || 'Consumidor final';
  const lotesTxt = l => (l.lotes || []).map(z => esc(z.lote_id)).length ? ' · ' + (l.lotes || []).map(z => 'lote ' + esc(loteCod(z.lote_id)) + ' (' + fmt(z.cantidad) + ')').join(', ') : '';
  abrir(`<h1>Pedido ${esc(o.numero)}</h1><p class="s">${esc(nc)} · sale de ${esc(bn(o.bodega_id))} · ${tagP(o.estado)}${o.fecha_entrega ? ' · entrega ' + esc(f10(o.fecha_entrega)) : ''}</p>
    <div class="card">${o.detalle.map(l => `<div class="li" style="cursor:default"><div class="t"><b>${esc(nomProd(l.producto_id))}</b><span>${fmt(l.cantidad)} × ${money(l.precio)}${lotesTxt(l)}</span></div><b>${money(l.cantidad * l.precio)}</b></div>`).join('')}<div class="li" style="cursor:default"><div class="t"><b>Total</b></div><b>${money(o.total)}</b></div></div>${o.notas ? `<p class="sub">Notas: ${esc(o.notas)}</p>` : ''}
    ${o.estado === 'PENDIENTE' && can('ped_alistar') ? `<button class="btn" data-a="pedalistar" data-p="${esc(id)}">📋 Alistar (asignar lotes)</button>` : ''}
    ${o.estado === 'ALISTADO' && can('ped_alistar') && can('ventas_crear') ? `<button class="btn" data-a="pedentregar" data-p="${esc(id)}">🚚 Entregar (hacer la venta)</button>` : ''}${btnDocs(D)}
    ${o.estado === 'PENDIENTE' && can('ped_crear') ? `<button class="btn g" data-a="pednuevo" data-p="${esc(id)}">✏️ Modificar</button>` : ''}${['PENDIENTE', 'ALISTADO'].includes(o.estado) && can('ped_crear') ? `<button class="link c" style="color:var(--bad)" data-a="pedanular" data-p="${esc(id)}">Anular este pedido</button>` : ''}<button class="link c" data-a="pedidos">Volver</button>`);
}
const loteCod = id => { const l = (S.lotesCache || []).find(x => x.id === id); const m = l && /lote (\S+)/.exec(l.texto); return m ? m[1] : id; };
async function pedForm(id) {
  if (!S.peds) await pedLista(); const o = id ? S.peds.find(x => x.id === id) : null;
  abrir(`<h1>${o ? 'Modificar pedido ' + esc(o.numero) : 'Nuevo pedido'}</h1><label>Cliente</label><select id="pd_c"><option value="">Consumidor final</option>${S.cliL.filter(c => c.activo !== false).map(c => `<option value="${esc(c.id)}" ${o && o.cliente_id === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>
    <label>¿Desde qué bodega se alista?</label>${selBod('pd_b', o && o.bodega_id)}<label>Fecha de entrega (opcional)</label><input id="pd_f" type="date" value="${esc(o ? f10(o.fecha_entrega) : '')}">
    <h3 class="sec">Productos</h3>${filasOp({ costo: true, precio: true, filtro: p => ['PRODUCTO_TERMINADO', 'REVENTA'].includes(p.tipo) && !p.granel }, o && o.detalle.map(l => ({ producto_id: l.producto_id, cantidad: l.cantidad, costo: l.precio })))}<label>Notas (opcional)</label><input id="pd_n" value="${esc(o ? o.notas || '' : '')}">
    <button class="btn" data-a="pedguardar" data-p="${esc(id || '')}">Guardar pedido</button><button class="link c" data-a="${o ? 'peddet' : 'pedidos'}" data-p="${esc(id || '')}">Volver</button>`);
}

document.addEventListener('change', e => { if (e.target.closest && (e.target.closest('[data-ol]') || e.target.id === 'aj_b')) ajCalc(); if (e.target.id === 'op_mod') ACC.opmod(); else if (e.target.id === 'aj_t') ACC.ajtipo(); });


/* ---------- Logo de la empresa y avisos (antes solo en la clásica) ---------- */
function logoComprimir(file) {
  return new Promise((ok, ko) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(u);
      const dibuja = (max, mime, q) => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); const g = c.getContext('2d'); if (mime === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(img, 0, 0, c.width, c.height); return c.toDataURL(mime, q); };
      for (const [m, mime, q] of [[256, 'image/png'], [192, 'image/png'], [256, 'image/jpeg', .82], [192, 'image/jpeg', .7], [128, 'image/jpeg', .7]]) { const d = dibuja(m, mime, q); if (d.length <= 44000) return ok(d); }
      ko(new Error('El logo es muy pesado. Prueba con una imagen más simple o más pequeña.'));
    };
    img.onerror = () => ko(new Error('No se pudo leer la imagen. Usa un archivo PNG o JPG.'));
    img.src = u;
  });
}
const logoHtml = () => adm() ? `<h2>Logo de tu negocio</h2><p class="sub">Aparece junto al nombre en la app y en tus documentos. Usa una imagen cuadrada o apaisada (PNG o JPG).</p>
  <div class="row" style="align-items:center">${S.hoy && S.hoy.logo ? `<img src="${esc(S.hoy.logo)}" alt="Logo" style="max-height:56px;max-width:120px;border-radius:8px;background:#fff;padding:4px">` : '<span class="sub">Aún no has subido un logo.</span>'}<label class="btn g" style="cursor:pointer;margin:0;text-align:center">${S.hoy && S.hoy.logo ? 'Cambiar' : 'Subir logo'}<input type="file" accept="image/png,image/jpeg,image/webp" data-logo="1" hidden></label></div>${S.hoy && S.hoy.logo ? '<button class="link c" data-a="logoquitar">Quitar logo</button>' : ''}` : '';
async function avisosPantalla() {
  const [N, pref] = await Promise.all([api('notif.listar', { empresa_id: S.emp.id }), api('notif.preferencias', {})]); S.notifN = N;
  abrir(`<h1>Avisos</h1><p class="s">${N.sin_leer ? N.sin_leer + ' sin leer' : 'Estás al día'}</p><div class="card">${N.items.map(n => `<div class="li" data-a="avisoleer" data-p="${esc(n.id)}" ${n.leida ? 'style="opacity:.6"' : ''}><div class="t"><b>${n.leida ? '' : '● '}${esc(n.titulo)}</b><span>${esc(n.mensaje || '')} · ${esc(String(n.creada_en).slice(0, 10))}</span></div></div>`).join('') || '<p class="sub">Aún no tienes avisos.</p>'}</div>
    ${N.sin_leer ? '<button class="btn g" data-a="avisotodos">Marcar todo como leído</button>' : ''}
    <div class="chk"><input type="checkbox" id="av_correo" data-a="avisocorreo" ${pref.correo ? 'checked' : ''}><label for="av_correo" style="margin:0;color:var(--tx)">Recibir por correo lo que requiere mi acción</label></div><button class="link c" data-a="x">Cerrar</button>`);
}
const ACC_AVISOS = {
  avisos: () => run(avisosPantalla),
  avisoleer: p => run(async () => { await api('notif.leer', { empresa_id: S.emp.id, id: p }); await avisosPantalla(); }),
  avisotodos: () => run(async () => { await api('notif.leer', { empresa_id: S.emp.id, todas: true }); await avisosPantalla(); }),
  avisocorreo: () => run(async () => { const r = await api('notif.preferencias', { correo: $('#av_correo').checked }); toast(r.correo ? 'Recibirás por correo lo que requiere tu acción' : 'Solo verás los avisos en la app'); }),
  logoquitar: () => run(async () => { await api('logo.guardar', { imagen: '' }); S.hoy.logo = ''; render(); negocioPantalla(); toast('Logo quitado'); })
};
Object.assign(ACC, ACC_AVISOS);
document.addEventListener('change', e => {
  const f = e.target; if (!f.dataset || !f.dataset.logo || !f.files || !f.files[0]) return;
  run(async () => { const img = await logoComprimir(f.files[0]), r = await api('logo.guardar', { imagen: img }); if (S.hoy) S.hoy.logo = r.logo; render(); negocioPantalla(); toast('Logo guardado'); });
});



document.addEventListener('change', e => {
  const f = e.target; if (!f.dataset || !f.dataset.cmp || !f.files || !f.files[0]) return; const file = f.files[0];
  run(async () => {
    if (file.size > 3 * 1024 * 1024) { f.value = ''; throw new Error('El comprobante debe pesar menos de 3 MB.'); }
    const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(new Error('No se pudo leer el archivo.')); r.readAsDataURL(file); });
    const r = await api('plan.comprobante', { nombre: file.name, mime: file.type, base64: b64 }); S.cmp = { id: r.id, nombre: file.name }; $('#pg_fs').textContent = '📎 ' + file.name + ' adjunto';
  });
});



document.addEventListener('click', e => {
  const t = e.target.closest('[data-a]'); if (!t) return; const a = t.dataset.a, f = ACC[a]; if (!f) return;
  if (a === 'fondo' && e.target !== t) return;
  run(async () => { await f(t.dataset.p, e); });
});
/* ---------- Cantidades, precios y costos: nunca negativos ----------
 * En toda casilla numérica del sistema (salvo los campos propios de la empresa, marcados con data-libre) se bloquea el signo menos,
 * el más y la «e», y se limpia lo pegado. El servidor vuelve a validar, esto solo evita el error en pantalla. */
const SEL_NUM = 'input[inputmode="decimal"],input[inputmode="numeric"],input[type="number"],input.qn,input.qb,input.sib';
const esNum = t => !!(t && t.matches && t.matches(SEL_NUM) && !t.hasAttribute('data-libre'));
function avisoNum(t, txt) { t.classList.add('bad'); toast(txt, true); clearTimeout(t._nt); t._nt = setTimeout(() => t.classList.remove('bad'), 1500); }
document.addEventListener('keydown', e => { const t = e.target; if (!esNum(t) || e.ctrlKey || e.metaKey) return;
  if (e.key === '-' || e.key === '+' || (t.type === 'number' && (e.key === 'e' || e.key === 'E'))) { e.preventDefault(); avisoNum(t, e.key === '-' ? 'No se permiten valores negativos.' : 'Escribe solo números.'); } }, true);
document.addEventListener('input', e => { const t = e.target; if (!esNum(t) || t.classList.contains('qb')) return; // .qb tiene su propio aviso
  if (t.type === 'number') { if (/^\s*-/.test(t.value) || Number(t.value) < 0) { t.value = ''; avisoNum(t, 'No se permiten valores negativos.'); } return; }
  const crudo = t.value; let lim = crudo.replace(/[^0-9.,]/g, ''); const pos = lim.search(/[.,]/); if (pos >= 0) lim = lim.slice(0, pos + 1) + lim.slice(pos + 1).replace(/[.,]/g, '');
  if (lim !== crudo) { const neg = /-/.test(crudo); t.value = neg ? '' : lim; avisoNum(t, neg ? 'No se permiten valores negativos.' : 'Escribe solo números.'); } }, true);
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'iq') { S.q = t.value; S.pmax = 80; repintaInv(); }
  else if (t.id === 'fq') { S.fl.q = t.value; $('#fl').innerHTML = listaFl(); }
  else if (t.classList && t.classList.contains('qb')) {
    // Solo cantidades positivas: se quita el signo menos y cualquier carácter que no sea número
    const crudo = t.value; let lim = crudo.replace(/[^0-9.,]/g, ''); const pos = lim.search(/[.,]/); if (pos >= 0) lim = lim.slice(0, pos + 1) + lim.slice(pos + 1).replace(/[.,]/g, '');
    if (lim !== crudo) { if (/-/.test(crudo)) lim = ''; t.value = lim; t.classList.add('bad'); const m = $('#fmsg'); if (m) { m.textContent = /-/.test(crudo) ? '⚠️ El stock inicial no puede ser negativo.' : '⚠️ Escribe solo números.'; m.style.color = 'var(--bad)'; clearTimeout(S.tNeg); S.tNeg = setTimeout(() => { t.classList.remove('bad'); m.textContent = ''; m.style.color = ''; }, 2500); } }
    const p = prod(t.dataset.id), ib = ibDe(p), n = num(t.value); if (n > 0) ib[t.dataset.b] = n; else delete ib[t.dataset.b]; const tot = Object.values(ib).reduce((a, v) => a + v, 0); if (tot > 0) S.fl.c[p.id] = tot; else delete S.fl.c[p.id]; const b = $('#fcont'); if (b) { b.textContent = `Continuar (${nSel()})`; b.disabled = !nSel(); } }
  else if (t.classList && t.classList.contains('qn')) { const v = t.value; if (S.fl.k === 'contar') { if (v === '') delete S.fl.c[t.dataset.id]; else S.fl.c[t.dataset.id] = v; } else { const n = num(v); if (n > 0) S.fl.c[t.dataset.id] = n; else delete S.fl.c[t.dataset.id]; } const b = $('#fcont'); if (b) { b.textContent = `Continuar (${nSel()})`; b.disabled = !nSel(); } }
  else if (t.dataset && t.dataset.x) { S.fl.x[t.dataset.x] = t.value; if (/^pr_/.test(t.dataset.x)) { const tot = lineasSel().reduce((s, p) => s + num(S.fl.c[p.id]) * num(S.fl.x['pr_' + p.id] ?? p.precio), 0); const el = $('#ftot'); if (el) el.textContent = money(tot); } }
  else if (t.dataset && t.dataset.rc) { const [i, k] = t.dataset.rc.split('|'); S.rc.filas[Number(i)][k] = t.value; }
  else if (t.dataset && t.dataset.pr) { const [i, k] = t.dataset.pr.split('|'); S.pr.vals[Number(i)][k] = k === 'cantidad' ? num(t.value) : t.value; }
});
document.addEventListener('change', e => {
  if (e.target.id === 'cp_t') { ACC.cptipo(); return; }
  const t = e.target;
  if (t.classList && t.classList.contains('on_')) { run(async () => { const k = t.dataset.o; try { await api('config.guardar', { clave: k, valor: t.checked ? 'true' : 'false' }); if (k === 'usa_vencimientos' && t.checked) await api('config.guardar', { clave: 'usa_lotes', valor: 'true' }); S.cfg = await api('config.listar'); negocioPantalla(); toast('Guardado'); render(); abrirNeg(); } catch (x) { t.checked = !t.checked; throw x; } }); return; }
  if (t.id === 'ms_d') { run(() => vMinSug(Number(t.value), true)); return; }
  if (t.id === 'pf_k' && $('#pf_sw')) $('#pf_sw').innerHTML = subSelHtml(t.value, '');
  if (t.dataset && t.dataset.bc) { const par = t.dataset.bp, cb = $$('[data-bc]'); if (!par) cb.filter(i => i.dataset.bp === t.dataset.bc).forEach(i => { i.checked = t.checked; }); else { const hijos = cb.filter(i => i.dataset.bp === par), pa = cb.find(i => i.dataset.bc === par); if (pa) pa.checked = hijos.every(i => i.checked); } }
  if (t.id === 'pf_v' && $('#pf_sv')) $('#pf_sv').style.display = t.checked ? 'block' : 'none';
  if (t.dataset && t.dataset.x) { S.fl.x[t.dataset.x] = t.value; if (t.dataset.x === 'origen') { paso2(); return; }
    if (t.dataset.x === 'ord') { S.fl.x.ord = t.value; $('#fl').innerHTML = listaFl(); return; }
    if (t.dataset.x === 'bfil') { S.fl.x.bfil = t.value; $('#fl').innerHTML = listaFl(); return; }
    if (t.dataset.x === 'bodega_contar') { S.fl.x.bodega = t.value; S.fl.c = {}; pintaFlujo(); return; }
    if (t.value === '__nuevo__') { const k = t.dataset.x; abrir(`<h1>${k === 'cliente' ? 'Cliente nuevo' : k === 'proveedor' ? 'Proveedor nuevo' : 'Bodega nueva'}</h1><label>Nombre</label><input id="qn_n" autocomplete="off"><button class="btn" data-a="qcrear" data-p="${k}">Crear y usar</button><button class="link c" data-a="x">Cancelar</button>`); } }
  else if (t.dataset && t.dataset.rc) { const [i, k] = t.dataset.rc.split('|'); S.rc.filas[Number(i)][k] = t.value; if (k === 'componente_id') pintaReceta(prod(S.rc.id)); }
});
ACC.qcrear = async p => {
  const n = $('#qn_n').value.trim(); if (!n) throw new Error('Escribe el nombre.'); let r;
  if (p === 'destino') { const cats = (await api('maestro.listar', { entidad: 'categorias' })).filter(c => c.activa !== false && !c.padre_id).map(c => c.id); r = await api('bodegas.guardar', { nombre: n, finalidad: 'MERCANCIA', descripcion: '', categorias: cats }); S.bod = await api('bodegas.listar'); }
  else r = await api('maestro.guardar', { entidad: p === 'cliente' ? 'clientes' : 'proveedores', registro: { nombre: n } });
  S.fl.x[p] = r.id; cerrar(); paso2();
};
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return; const t = e.target;
  if (t.id === 'fq' && t.value.trim()) { e.preventDefault(); agregarCodigo(t.value.trim()); }
  else if (t.id === 'iq' && t.value.trim()) { const k = norm(t.value), p = items().find(x => norm(x.codigo_barras) === k || norm(x.sku) === k); if (p) { e.preventDefault(); detalle(p.id); } }
});
const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
const EAN_L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'], EAN_G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'],
  EAN_R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'], EAN_P = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
const eanDig = d12 => { let t = 0; [...d12].forEach((x, i) => { t += Number(x) * (i % 2 ? 3 : 1); }); return String((10 - t % 10) % 10); };
const esEAN13 = c => /^\d{13}$/.test(c) && eanDig(c.slice(0, 12)) === c[12];
function modulos128(t) { const c = [104]; let sm = 104; [...String(t)].forEach((ch, i) => { const v = ch.charCodeAt(0) - 32; if (v < 0 || v > 95) throw new Error('El código tiene un carácter que no se puede dibujar.'); c.push(v); sm += v * (i + 1); }); c.push(sm % 103, 106);
  return c.map(k => [...C128[k]].map((w, i) => (i % 2 ? '0' : '1').repeat(Number(w))).join('')).join(''); }
function modulosEAN(c) { const d = [...c].map(Number), p = EAN_P[d[0]]; let m = '101'; for (let i = 1; i < 7; i++) m += (p[i - 1] === 'L' ? EAN_L : EAN_G)[d[i]]; m += '01010'; for (let i = 7; i < 13; i++) m += EAN_R[d[i]]; return m + '101'; }
/** Dibuja el código como imagen vectorial (sirve en pantalla y al imprimir). */
function svgBarras(codigo, alto = 56) {
  const c = String(codigo || '').trim(); if (!c) return '';
  let m; try { m = esEAN13(c) ? modulosEAN(c) : modulos128(c); } catch (e) { return `<small class="ej">${esc(e.message)}</small>`; }
  const q = 10, w = m.length + q * 2; let r = '', x = q;
  for (let i = 0; i < m.length;) { let j = i; while (j < m.length && m[j] === m[i]) j++; if (m[i] === '1') r += `<rect x="${x}" y="0" width="${j - i}" height="${alto}"/>`; x += j - i; i = j; }
  return `<svg class="barras" viewBox="0 0 ${w} ${alto + 14}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Código de barras ${esc(c)}"><rect width="${w}" height="${alto + 14}" fill="#fff"/><g fill="#000">${r}</g><text x="${w / 2}" y="${alto + 11}" text-anchor="middle" font-size="10" font-family="monospace" fill="#000">${esc(c)}</text></svg>`;
}

/** Lee un código con la cámara (Chrome/Android); si el celular no puede, se escribe a mano o se usa un lector USB/Bluetooth. */
async function escanear(cb) {
  const ov = document.createElement('div'); ov.id = 'scan';
  ov.innerHTML = `<video playsinline muted></video><div class="scanmsg" id="scanmsg">Apunta la cámara al código de barras</div>
    <div class="scanbox"><input id="scan_man" placeholder="…o escríbelo aquí" autocomplete="off" autocapitalize="characters"><button class="btn pri" id="scan_ok" type="button">Usar</button><button class="btn" id="scan_x" type="button">Cancelar</button></div>`;
  document.body.appendChild(ov);
  let stream = null, timer = null, fin = false;
  const cerrarEsc = () => { fin = true; clearInterval(timer); if (stream) stream.getTracks().forEach(t => t.stop()); ov.remove(); };
  const listo = v => { v = String(v || '').trim(); if (!v || fin) return; vibra(); cerrarEsc(); cb(v); };
  $('#scan_x').onclick = cerrarEsc; $('#scan_ok').onclick = () => listo($('#scan_man').value);
  $('#scan_man').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); listo(e.target.value); } });
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('#scanmsg').textContent = 'Este navegador no lee códigos con la cámara. Escríbelo o usa un lector USB/Bluetooth (escribe como un teclado).'; $('#scan_man').focus(); return; }
  try {
    const fm = (await BarcodeDetector.getSupportedFormats()).filter(f => ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'].includes(f)), det = new BarcodeDetector({ formats: fm }), v = ov.querySelector('video');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); if (fin) { stream.getTracks().forEach(t => t.stop()); return; }
    v.srcObject = stream; await v.play();
    timer = setInterval(async () => { try { const r = await det.detect(v); if (r && r.length) listo(r[0].rawValue); } catch (e) { /* un fotograma sin lectura no es un error */ } }, 250);
  } catch (e) { $('#scanmsg').textContent = 'No se pudo abrir la cámara (' + (e.name === 'NotAllowedError' ? 'permiso denegado' : e.message) + '). Escribe el código.'; $('#scan_man').focus(); }
}

const etiquetaHTML = e => `<div class="etq"><b>${esc(e.nombre)}</b>${svgBarras(e.cod, 44)}${e.precio ? `<span>${money(e.precio)}</span>` : ''}</div>`;
function imprimirEtiquetas() {
  const n = Math.max(1, Math.min(500, Math.floor(num($('#et_n').value) || 1))); let box = $('#etq'); if (!box) { box = document.createElement('div'); box.id = 'etq'; document.body.appendChild(box); }
  box.innerHTML = Array.from({ length: n }, () => etiquetaHTML(S.etq)).join(''); document.body.classList.add('imp-etq');
  const fin = () => { document.body.classList.remove('imp-etq'); box.innerHTML = ''; window.removeEventListener('afterprint', fin); }; window.addEventListener('afterprint', fin); setTimeout(() => window.print(), 80);
}
async function arrancar() {
  render();
  if (S.api && S.token && S.emp) { try { S.perm = adm() ? [] : await api('permisos.mios').catch(() => []); if (!adm()) { const rm = await api('roles.mio').catch(() => null); if (rm) S.emp.rol_nombre = rm.nombre; } await refrescar(true); } catch (e) { toast(e.message, true); render(); } }
  else if (S.api && S.token) { try { await cargarEmpresas(); } catch (e) { render(); } }
}


/* ===== Contraseña: recuperar por correo y cambiar ===== */
const ACC_CLAVE = {
  olvide: () => { const e = ($('#a_email') && $('#a_email').value.trim()) || ''; abrir(`<h1>Recupera tu contraseña</h1><p class="s">Te enviamos un código de 6 cifras a tu correo.</p><label>Correo</label><input id="ol_e" type="email" value="${esc(e)}" autocapitalize="none" autocomplete="email"><button class="btn" data-a="olvide2">Enviarme el código</button><button class="link c" data-a="x">Cancelar</button>`); },
  olvide2: async () => { const e = $('#ol_e').value.trim(); if (!e) throw new Error('Escribe tu correo.'); await api('auth.olvide', { email: e });
    abrir(`<h1>Revisa tu correo</h1><p class="s">Si <b>${esc(e)}</b> tiene cuenta, te llegó un código (mira también en spam). Vale 15 minutos.</p><input type="hidden" id="ol_e2" value="${esc(e)}"><label>Código de 6 cifras</label><input id="ol_c" inputmode="numeric" maxlength="6" autocomplete="one-time-code"><label>Nueva contraseña (mínimo 8 caracteres)</label><input id="ol_k" type="password" autocomplete="new-password"><button class="btn" data-a="olvide3">Cambiar y entrar</button><button class="link c" data-a="olvide">Pedir otro código</button>`); },
  olvide3: async () => { const c = $('#ol_c').value.trim(), k = $('#ol_k').value; if (!/^\d{6}$/.test(c)) throw new Error('El código tiene 6 cifras.'); if (k.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
    const r = await api('auth.restablecer', { email: $('#ol_e2').value, codigo: c, clave: k }); cerrar(); await iniciar(r); toast('Contraseña cambiada'); },
  clavecambiar: () => abrir(`<h1>Cambiar mi contraseña</h1><label>Contraseña actual</label><input id="cc_a" type="password" autocomplete="current-password"><label>Nueva contraseña (mínimo 8 caracteres)</label><input id="cc_n" type="password" autocomplete="new-password"><button class="btn" data-a="clavecambiar2">Cambiar</button><button class="link c" data-a="x">Cancelar</button>`),
  clavecambiar2: async () => { const a = $('#cc_a').value, n = $('#cc_n').value; if (!a) throw new Error('Escribe tu contraseña actual.'); if (n.length < 8) throw new Error('La nueva contraseña debe tener al menos 8 caracteres.'); await api('auth.cambiarClave', { clave_actual: a, clave: n }); cerrar(); toast('Contraseña cambiada'); }
};
Object.assign(ACC, ACC_CLAVE);
/* ===== Importar y exportar (CSV que abre Excel) ===== */
const CSV_COLS = [['nombre', 'Nombre'], ['tipo', 'Tipo'], ['categoria', 'Categoría'], ['unidad', 'Unidad'], ['sku', 'SKU (obligatorio)'], ['codigo_barras', 'Código de barras (opcional)'], ['precio', 'Precio de venta'], ['costo', 'Costo'], ['stock_minimo', 'Stock mínimo'], ['stock_inicial', 'Cantidad inicial']];
/** Convierte filas a CSV con «;» (el separador que Excel en español abre bien) y BOM para las tildes. */
function csvTexto(cab, filas) {
  const c = v => { const t = String(v == null ? '' : v); return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  return '\ufeff' + [cab].concat(filas).map(f => f.map(c).join(';')).join('\r\n');
}
/** Lee un CSV (detecta ; , o tabulador; respeta comillas). Devuelve filas de texto. */
function csvLeer(txt) {
  txt = String(txt || '').replace(/^\ufeff/, ''); const l1 = txt.split(/\r?\n/)[0] || '';
  const sep = [';', '\t', ','].map(d => [d, l1.split(d).length]).sort((a, b) => b[1] - a[1])[0][0], R = []; let f = [], c = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"') { if (txt[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { f.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; f.push(c); c = ''; if (f.some(x => x.trim())) R.push(f); f = []; }
    else c += ch;
  }
  f.push(c); if (f.some(x => x.trim())) R.push(f); return R;
}
const sinTilde = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
function bajarCsv(nombre, cab, filas) {
  const file = new File([csvTexto(cab, filas)], nombre + '.csv', { type: 'text/csv' }), u = URL.createObjectURL(file), a = document.createElement('a');
  a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
  toast('Descargado: ' + file.name);
}
async function datosPantalla() {
  const bs = can('inv_inicial') ? bodsIni() : [];
  abrir(`<h1>Importar y exportar</h1><p class="s">Pasa tus productos desde Excel o descarga tus datos para abrirlos en Excel.</p>
    ${can('productos_editar') ? `<h3 class="sec">Importar productos</h3><div class="card" style="padding:14px">
      <p class="sub" style="margin:0 0 10px">1. Descarga la plantilla, llénala en Excel y guárdala como <b>CSV</b>. 2. Elígela aquí.</p>
      <button class="btn g" data-a="plantillacsv">⬇️ Descargar plantilla</button>
      ${bs.length ? `<label>Bodega para las cantidades iniciales</label><select id="im_b"><option value="">No cargar cantidades</option>${bs.map(b => `<option value="${esc(b.id)}">${esc(b.nombre)}</option>`).join('')}</select>` : ''}
      <label>Tu archivo CSV</label><input id="im_f" type="file" accept=".csv,.txt,text/csv"><div id="im_r"></div></div>` : ''}
    ${can('rep_ver') || can('inv_ver') ? `<h3 class="sec">Exportar</h3><div class="card">
      ${[['productos', '📦', 'Productos', 'Con precio, costo y mínimo'], can('inv_ver') ? ['existencias', '🏬', 'Existencias', 'Qué hay en cada bodega y lote'] : null, ['clientes', '🧑', 'Clientes', 'Nombre y contacto'], ['proveedores', '🚚', 'Proveedores', 'Nombre y contacto']].filter(Boolean).map(x => `<div class="li" data-a="exportar" data-p="${x[0]}"><span style="font-size:24px">${x[1]}</span><div class="t"><b>${x[2]}</b><span>${x[3]}</span></div><span class="tag">⬇️</span></div>`).join('')}</div>` : ''}
    <button class="link c" data-a="x">Cerrar</button>`);
}
/** Lee el archivo elegido, lo entiende por los títulos de sus columnas y muestra qué se va a importar. */
async function importLeer(file) {
  const R = csvLeer(await file.text()), $r = $('#im_r');
  if (R.length < 2) { $r.innerHTML = '<p class="sub" style="color:var(--bad)">El archivo está vacío o no tiene filas debajo de los títulos.</p>'; return; }
  const alias = { nombre: ['nombre', 'producto', 'articulo', 'descripcion'], tipo: ['tipo'], categoria: ['categoria'], unidad: ['unidad', 'unidaddemedida', 'um'], sku: ['sku', 'skuobligatorio', 'codigo', 'referencia', 'codigointerno'], codigo_barras: ['codigodebarras', 'codigodebarrasopcional', 'barras', 'ean'], precio: ['preciodeventa', 'precio', 'pvp'], costo: ['costo', 'costounitario', 'costoporunidad'], stock_minimo: ['stockminimo', 'minimo'], stock_inicial: ['cantidadinicial', 'cantidad', 'existencia', 'stock', 'stockinicial'] };
  const cab = R[0].map(sinTilde), col = {}; Object.keys(alias).forEach(k => { const i = cab.findIndex(h => alias[k].includes(h)); if (i >= 0) col[k] = i; });
  if (col.nombre == null) { $r.innerHTML = '<p class="sub" style="color:var(--bad)">No encuentro la columna «Nombre». Usa la plantilla para que los títulos coincidan.</p>'; return; }
  S.imp = R.slice(1).map((f, i) => { const o = { fila: i + 2 }; Object.keys(col).forEach(k => { o[k] = (f[col[k]] || '').trim(); }); return o; }).filter(o => o.nombre || o.sku);
  const sinCant = S.imp.filter(o => o.stock_inicial && Number(String(o.stock_inicial).replace(/[^0-9]/g, '')) > 0).length;
  $r.innerHTML = `<p style="margin:12px 0 4px"><b>${S.imp.length}</b> productos listos para importar.${sinCant && !$('#im_b') ? ` Las cantidades iniciales no se cargarán (no tienes una bodega abierta o permiso).` : ''}</p>
    <div class="sub" style="margin-bottom:8px">${S.imp.slice(0, 3).map(o => esc(o.nombre)).join(', ')}${S.imp.length > 3 ? '…' : ''}</div><button class="btn" data-a="importar">Importar ${S.imp.length} productos</button>`;
}
document.addEventListener('change', e => { if (e.target.id === 'im_f' && e.target.files[0]) importLeer(e.target.files[0]).catch(x => toast(x.message)); });
const ACC_DATOS = {
  plantillacsv: () => bajarCsv('plantilla_productos', CSV_COLS.map(c => c[1]), [['Harina de trigo', 'Ingrediente', 'Ingredientes', 'kg', 'HAR-001', '', '', '2500', '10', '50'], ['Camiseta azul M', 'Reventa', '', 'und', 'CAM-001', '7701234567890', '45000', '28000', '5', '12']]),
  importar: async () => {
    const F = S.imp || []; if (!F.length) throw new Error('Elige primero tu archivo.'); const b = $('#im_b') ? $('#im_b').value : '', err = []; let ok = 0;
    for (let i = 0; i < F.length; i += 100) { const t = $('#im_r'); if (t) t.innerHTML = `<p class="sub">Importando ${Math.min(i + 100, F.length)} de ${F.length}…</p>`; const r = await api('productos.importar', { bodega_id: b, filas: F.slice(i, i + 100) }); ok += r.creados; err.push(...r.errores); }
    S.imp = null; await refrescar();
    abrir(`<h1>${ok ? '✅ ' + ok + ' productos importados' : 'No se importó ninguno'}</h1>${err.length ? `<p class="s">${err.length} filas no se importaron. Corrígelas en tu archivo y vuelve a subirlo (los ya creados se omiten solos):</p><div class="card" style="max-height:40vh;overflow:auto">${err.map(x => `<div class="li" style="cursor:default"><div class="t"><b>Fila ${x.fila}${x.nombre ? ' · ' + esc(x.nombre) : ''}</b><span>${esc(x.motivo)}</span></div></div>`).join('')}</div>` : '<p class="s">Ya los puedes ver en Inventario.</p>'}<button class="btn" data-a="x">Listo</button>`);
  },
  exportar: p => run(async () => {
    const un = {}; (await unidades()).forEach(u => { un[u.id] = u.codigo || u.nombre; });
    if (p === 'productos') { const cats = {}; (await api('maestro.listar', { entidad: 'categorias' })).forEach(c => { cats[c.id] = c.nombre; }); const T = { MATERIA_PRIMA: 'Ingrediente', PRODUCTO_TERMINADO: 'Producto terminado', INSUMO: 'Insumo', REVENTA: 'Reventa' };
      const L = (await api('maestro.listar', { entidad: 'productos' })).filter(x => x.activo !== false);
      bajarCsv('productos', ['Nombre', 'Tipo', 'Categoría', 'Unidad', 'SKU', 'Código de barras', 'Precio de venta', can('costos_ver') ? 'Costo' : '', 'Stock mínimo'].filter(Boolean), L.map(x => [x.nombre, T[x.tipo] || x.tipo, cats[x.categoria_id] || '', un[x.unidad_id] || '', x.sku, x.codigo_barras, x.precio, can('costos_ver') ? x.costo_promedio : null, x.stock_minimo].filter((v, i) => can('costos_ver') || i !== 7))); }
    else if (p === 'existencias') { const st = await api('stock.listar', {}), bn = {}; (await api('bodegas.listar')).forEach(b => { bn[b.id] = b.nombre; }); const pr = {}, lo = {}; items().forEach(x => { pr[x.id] = x; }); (st.lotes || []).forEach(l => { lo[l.id] = l; });
      bajarCsv('existencias', ['Producto', 'SKU', 'Bodega', 'Lote', 'Vence', 'Cantidad', 'Unidad'], (st.stock || []).map(s => { const x = pr[s.producto_id] || {}, l = lo[s.lote_id] || {}; return [x.nombre || s.producto_id, x.sku || '', bn[s.bodega_id] || '', l.codigo_lote || '', l.fecha_vencimiento || '', s.cantidad, un[x.unidad_id] || '']; })); }
    else { const L = (await api('maestro.listar', { entidad: p })).filter(x => x.activo !== false); bajarCsv(p, ['Nombre', 'Documento', 'Teléfono', 'Correo'], L.map(x => [x.nombre, x.documento || x.nit || '', x.telefono || '', x.email || ''])); }
  })
};
Object.assign(ACC, ACC_DATOS);
/* Aviso de conexión: las operaciones necesitan internet, así que se avisa en vez de fallar en silencio. */
(() => { const b = document.createElement('div'); b.id = 'offb'; b.textContent = 'Sin conexión: puedes ver la app, pero guardar cambios necesita internet.'; b.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;z-index:99;background:#b45309;color:#fff;text-align:center;font-size:13px;padding:6px 10px'; document.body.appendChild(b); const f = () => { b.style.display = navigator.onLine === false ? 'block' : 'none'; }; addEventListener('online', f); addEventListener('offline', f); f(); })();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
arrancar();
