/* ===== Estado y utilidades ===== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS = { get: k => localStorage.getItem(k) || '', set: (k, v) => localStorage.setItem(k, v), del: k => localStorage.removeItem(k) };
const S = { api: LS.get('api'), token: LS.get('token'), usuario: JSON.parse(LS.get('usuario') || 'null'), emp: JSON.parse(LS.get('emp') || 'null'),
  empresas: [], plantillas: [], d: {}, tab: 'inicio', sub: 'categorias', aj: 'func', modo: 'login', catSel: '', inv: 'ex', fil: {}, flt: {}, ult: 0 };

const TIPOS = { MATERIA_PRIMA:'Ingrediente (materia prima)', INSUMO:'Insumo', PRODUCTO_TERMINADO:'Producto terminado', REVENTA:'Mercancía de reventa' };
/** Explicación de cada tipo de producto, con lenguaje sencillo y ejemplos. */
const TIPO_INFO = {
  INSUMO: { q:'¿Es un insumo?', d:'Lo usas para trabajar, empacar o limpiar, pero no queda dentro de lo que vendes.', ej:'bolsas y frascos de empaque, etiquetas, guantes, productos de limpieza.' },
  MATERIA_PRIMA: { q:'¿Es un ingrediente para producción?', d:'Entra en la receta y queda dentro del producto que fabricas.', ej:'harina, leche y azúcar para hacer pan; tela para hacer camisetas.' },
  PRODUCTO_TERMINADO: { q:'¿Es un producto terminado?', d:'Lo fabricas tú y lo vendes.', ej:'el pan que horneas, el queso que produces, la camiseta que confeccionas.' },
  REVENTA: { q:'¿Es mercancía para revender?', d:'Lo compras ya hecho y lo vendes igual, sin transformarlo.', ej:'gaseosas en una tienda, ibuprofeno en una farmacia.' }
};
const NOMCAT = { INSUMO:'Insumos', MATERIA_PRIMA:'Ingredientes', PRODUCTO_TERMINADO:'Producto terminado', REVENTA:'Mercancía' };
const tiposTxt = t => String(t || '').split(',').filter(Boolean).map(x => TIPOS[x]).join(', ') || 'todos los tipos';
/** Categorías principales que aceptan un tipo de producto (las que no tienen tipos definidos aceptan todos). */
const catsPara = tipo => (S.d.categorias || []).filter(c => on(c) && !c.padre_id && (!c.tipos || String(c.tipos).split(',').includes(tipo))).map(c => [c.id, c.nombre]);
const FINS = { MATERIA_PRIMA:'Materias primas', PRODUCTO_TERMINADO:'Producto terminado', MERCANCIA:'Mercancía', MERMA_CUARENTENA:'Merma / cuarentena', TRANSITO:'En tránsito', OTRA:'Otra', EN_TERCEROS:'En poder de terceros' };
/** Nombre visible de un rol: Administrador es fijo; los demás los crea cada empresa (S.d.roles). */
function rolNombre(id) {
  if (id === 'ADMIN') return 'Administrador';
  const R = ((S.d || {}).roles || {}).roles || [], x = R.find(r => r.id === id);
  if (x) return x.nombre;
  if (S.emp && id === S.emp.rol && S.d && S.d.rol_nombre) return S.d.rol_nombre;
  return ROLN[id] || 'Rol eliminado';
}
const ROLN = { ADMIN:'Administrador', BODEGUERO:'Bodeguero', PRODUCCION:'Producción', VENDEDOR:'Vendedor / Cajero', PROFESIONAL:'Profesional de salud', ASISTENTE:'Asistente clínico', AUDITOR:'Auditor (solo lectura)' };
const CFG = {
  usa_produccion: ['Usa producción', 'Convierte materias primas en producto terminado. Ej.: una panadería que fabrica pan.'],
  usa_formulas: ['Usa fórmulas de pacientes', 'El médico formula a un paciente y la fórmula se va dispensando (total o por partes) al vender. Las ventas sin fórmula siguen funcionando.'],
  formula_muestra_valores: ['Mostrar valores en la fórmula', 'Cada producto formulado lleva su valor (precio × cantidad) y la fórmula un valor total, en pantalla y en el PDF. Si no lo activas, la fórmula no muestra precios.'],
  formula_exige_stock: ['Formular solo lo que hay en stock', 'No deja formular un producto sin existencias. Desactívalo si formulas productos que aún vas a producir.'],
  usa_puntos_venta: ['Usa puntos de venta', 'Vendes desde cajas o tiendas ligadas a una bodega. Ej.: la caja 1 de la tienda.'],
  usa_lotes: ['Controla lotes', 'Sabes de qué lote viene cada unidad. Ej.: lote L-2026-01.'],
  usa_vencimientos: ['Controla vencimientos', 'Registra la fecha de vencimiento y avisa antes. Ej.: un yogur que vence el 30/12.'],
  exigir_firma: ['Exigir firma digital', 'Al recibir, despachar, ajustar o devolver, cada persona confirma con su contraseña y el documento queda firmado con una huella. Ej.: la recepción de una compra.'],
  usa_series: ['Usa números de serie', 'Cada unidad tiene un serial único. Ej.: un computador.'],
  permite_stock_negativo: ['Permitir stock negativo', 'Deja sacar o vender aunque no haya existencias registradas. Normalmente se deja apagado.'],
  aprobar_ajustes: ['Los ajustes requieren aprobación', 'Un administrador aprueba mermas y conteos antes de que cambien el inventario.'],
  aprobar_compras: ['Las compras requieren aprobación', 'Una orden de compra se aprueba antes de enviarse al proveedor.']
};
/** Opciones que solo tienen sentido para un tipo de negocio: no se muestran a los demás.
 *  Las fórmulas de pacientes son del «consultorio»; sus opciones dependientes solo aparecen si las fórmulas están activas. */
function cfgVisible(k, c) {
  const tipo = (S.emp || {}).tipo_negocio, formulas = c.usa_formulas === 'true';
  if (k === 'usa_formulas') return tipo === 'consultorio' || formulas;
  if (k === 'formula_muestra_valores' || k === 'formula_exige_stock') return formulas;
  return true;
}
const ENTS_PERS = { productos:'Productos', categorias:'Categorías', unidades:'Unidades', proveedores:'Proveedores', clientes:'Clientes', bodegas:'Bodegas' };
const TIPOS_CAMPO = { texto:'Texto corto', texto_largo:'Texto largo', numero:'Número', fecha:'Fecha', lista:'Lista de opciones', si_no:'Sí / No', imagen:'Imagen' };
const T_UI = { texto:'text', texto_largo:'area', numero:'num', fecha:'date', lista:'sel', si_no:'chk', imagen:'img' };
const SUBDESC = { puntos_venta:'Cada caja o tienda donde vendes. Cada venta descuenta el inventario de su bodega.', categorias:'Agrupan tus productos. Cada bodega guarda solo las categorías que le asignes.', unidades:'La forma de medir cada producto: kilos, litros, unidades…',
  proveedores:'Las personas o empresas a las que les compras.', clientes:'Las personas o empresas a las que les vendes.' };

const on = r => r.activa !== false && r.activo !== false;
const nom = (ent, id) => ((S.d[ent] || []).find(x => x.id === id) || {}).nombre || '—';
const adm = () => S.emp && S.emp.rol === 'ADMIN';
/** Permisos del rol en esta empresa (los define el administrador). El administrador siempre puede todo. */
/** Plan vencido = solo consulta: se conservan los permisos de ver, se quitan los de registrar. */
const planVencido = () => !!S.plan && S.plan.estado === 'VENCIDA';
const esConsulta = p => /_ver$|^solo_|^ventas_ver_todas$/.test(p);
/** ¿El plan de la empresa incluye este módulo? (sin plan o en prueba: todos) */
const modulo = m => !S.plan || !S.plan.modulos || S.plan.modulos.includes(m);
const MOD_DE_PERM = { compras_: 'compras', prod_: 'produccion', tras_: 'traslados', ventas_: 'ventas', aj_: 'ajustes', formulas_: 'formulas' };
const moduloDePerm = p => { const k = Object.keys(MOD_DE_PERM).find(x => p.startsWith(x)); return k ? MOD_DE_PERM[k] : ''; };
const can = p => (adm() || (S.perm || []).includes(p)) && (!planVencido() || esConsulta(p)) && (!moduloDePerm(p) || modulo(moduloDePerm(p)));
const canAny = (...L) => L.some(can);
/** Pide al servidor solo lo que el rol puede ver; si no tiene permiso devuelve el valor vacío sin llamar. */
const pedir = (perm, accion, datos, vacio) => (perm === null || canAny(...[].concat(perm))) ? api(accion, datos) : Promise.resolve(vacio);
const dirOpts = () => (S.d.directorio || []).map(u => [u.usuario_id, `${u.nombre} · ${u.email}`]);
const quien = id => ((S.d.directorio || []).find(u => u.usuario_id === id) || {}).nombre || '';
const opc = (arr, sel) => arr.map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const principales = () => (S.d.categorias || []).filter(c => on(c) && !c.padre_id).map(c => [c.id, c.nombre]);
const subsDe = id => (S.d.categorias || []).filter(c => on(c) && c.padre_id === id).map(c => [c.id, c.nombre]);
const parseExtra = r => { try { return r && r.extra ? JSON.parse(r.extra) : {}; } catch (x) { return {}; } };
const urlImg = (id, w = 120) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`;
const defsDe = ent => (S.d.campos || []).filter(c => c.entidad === ent && c.activo);
const defCampo = c => ({ id: 'x_' + c.clave, l: c.etiqueta, t: T_UI[c.tipo], o: () => (c.opciones || []).map(x => [x, x]), ej: c.ejemplo, ay: c.ayuda, r: c.requerido });
const ordenCats = ent => {
  const L = S.d[ent] || []; if (ent !== 'categorias') return L;
  const P = L.filter(c => !c.padre_id);
  return P.flatMap(p => [p, ...L.filter(c => c.padre_id === p.id)]).concat(L.filter(c => c.padre_id && !P.some(p => p.id === c.padre_id)));
};

/* ===== Comunicación con la API (Apps Script) ===== */
async function api(accion, datos = {}) {
  $('#ld').style.display = 'block';
  try {
    const r = await fetch(S.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion, token: S.token, empresaId: S.emp && S.emp.id, datos }) });
    const j = await r.json();
    if (!j.ok) {
      if (j.error === 'SESION') { salir(); throw new Error('Tu sesión expiró. Inicia sesión de nuevo.'); }
      if (j.error === 'FIRMA' && !datos._firma) { $('#ld').style.display = 'none'; datos._firma = await pedirFirma(); return api(accion, datos); }
      throw new Error(j.error);
    }
    return j.datos;
  } catch (e) {
    throw e instanceof TypeError ? new Error('Sin conexión con el servidor. Revisa tu internet o la URL.') : e;
  } finally { $('#ld').style.display = 'none'; }
}
function toast(t, err) { const e = $('#toast'); e.textContent = t; e.className = err ? 'err' : ''; e.style.display = 'block'; clearTimeout(e._t); e._t = setTimeout(() => e.style.display = 'none', Math.max(4200, t.length * 70)); }
async function run(fn) { try { await fn(); } catch (e) { toast(e.message, true); } }
const abrir = h => {
  const sh = $('#sheet'); sh.innerHTML = '<button class="xbtn" data-a="x" aria-label="Cerrar">✕</button>' + h; $('#bg').classList.add('on'); sh.scrollTop = 0;
  S.sucio = false;
  sh.querySelectorAll('select[data-auto]').forEach(x => x.dispatchEvent(new Event('change', { bubbles: true }))); // para que lo que depende de esa opción se actualice
  if (sh.querySelector('label .rq')) { const h = sh.querySelector('h2'); if (h) h.insertAdjacentHTML('afterend', '<div class="nota-rq">Los campos con <span class="rq">*</span> son obligatorios.</div>'); }
  if (typeof crearRapidaUI === 'function') crearRapidaUI();
  const f = sh.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=file]),select,textarea'); if (f && !/Mobi|Android/i.test(navigator.userAgent)) f.focus();
};
/** Tras una acción, deja abierto el documento para que el siguiente paso quede a un toque. */
async function seguir(det, id, msg) { await recargarInv(); cerrar(); render(); toast(msg); if (id) { try { det(id); } catch (e) { /* si no se puede abrir, basta con la lista */ } } }
const cerrar = () => { S.sucio = false; $('#bg').classList.remove('on'); };
/** Cierre pedido por la persona (✕, Esc o tocar fuera): si escribió algo sin guardar, confirma antes de perderlo. */
const cerrarUsuario = () => { if (S.sucio && !confirm('Tienes datos escritos sin guardar. ¿Salir sin guardarlos?')) return; cerrar(); };
document.addEventListener('input', e => { if (e.target.closest && e.target.closest('#sheet') && e.target.matches('input,select,textarea') && e.target.type !== 'search' && !/^(rp_|qd|qi)/.test(e.target.id || '')) S.sucio = true; });
document.addEventListener('change', e => { if (e.target.closest && e.target.closest('#sheet') && e.target.matches('select') && !/^(rp_|qd|qi)/.test(e.target.id || '')) S.sucio = true; });
const val = k => { const e = $('#' + k); return e ? (e.type === 'checkbox' ? e.checked : e.value) : ''; };

/* ===== Campo de formulario con ejemplo ===== */
/** f: { id|k, l:etiqueta, t:tipo, ej:ejemplo, ay:ayuda, r:obligatorio, o:opciones, v:texto de la opción vacía, x:atributos } */
function campo(f, v) {
  const id = f.id || 'f_' + f.k, rq = f.r ? ' <span class="rq">*</span>' : '';
  const hint = (f.ay ? `<small class="ej">${esc(f.ay)}</small>` : '') + (f.ej ? `<small class="ej">Ej.: ${esc(f.ej)}</small>` : '');
  if (f.t === 'chk') return `<label class="chk"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}><span>${esc(f.l)}${hint}</span></label>`;
  if (f.t === 'sel') { // en una lista se elige, no se escribe: sin «Ej.»; si solo hay una opción obligatoria, ya viene elegida
    const ops = f.o(), auto = !v && f.r && !f.v && ops.length === 1, h2 = f.ay ? `<small class="ej">${esc(f.ay)}</small>` : '';
    return `<label>${esc(f.l)}${rq}<select id="${id}" ${auto ? 'data-auto="1"' : ''}><option value="">${esc(f.v || '— elige —')}</option>${opc(ops, auto ? ops[0][0] : v)}</select>${h2}</label>`;
  }
  if (f.t === 'area') return `<label>${esc(f.l)}${rq}<textarea id="${id}" rows="3">${esc(v ?? '')}</textarea>${hint}</label>`;
  if (f.t === 'img') return `<label>${esc(f.l)}${rq}</label><div class="imgf"><img id="${id}_p" class="th big" ${v ? `src="${urlImg(v, 300)}"` : 'hidden'} alt="">
    <input type="hidden" id="${id}" value="${esc(v || '')}"><input type="file" accept="image/*" data-img="${id}">
    <button type="button" class="link" data-a="quitarimg" data-p="${id}">Quitar imagen</button></div>${hint}`;
  const ty = { num: 'type="number" inputmode="decimal" min="0" step="any"', date: 'type="date"' }[f.t] || (f.x || '');
  return `<label>${esc(f.l)}${rq}<input id="${id}" ${ty} value="${esc(v ?? '')}">${hint}</label>`;
}
const falta = (f, v) => { if (f.r && f.t !== 'chk' && (v === '' || v == null)) throw new Error(`Falta «${f.l}»${f.ej ? '. Ej.: ' + f.ej : ''}${/[.!?]$/.test(f.ej || '.') ? '' : '.'}`); };
const extraForm = ent => defsDe(ent).length ? `<h2 style="margin-top:20px">Campos propios de tu empresa</h2>` : '';

/** Reduce la foto en el celular antes de subirla (máx. 1024 px, JPEG). */
function comprimir(file, max = 1024) {
  return new Promise((ok, ko) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      ok(c.toDataURL('image/jpeg', 0.8).split(',')[1]);
    };
    img.onerror = () => ko(new Error('No se pudo leer la imagen. Prueba con otra foto.'));
    img.src = u;
  });
}

/** Logo ALOTAR grande (pantallas de acceso y de empresas). Siempre es la marca principal. */
const marcaGrande = (w = 210) => `<img class="marca-gr" src="alotar-logo.png" alt="ALOTAR Inventory System" width="${w}" height="${w}">`;
/** Reduce el logo de la empresa a ≤ 44 000 caracteres (PNG con transparencia; si pesa mucho, JPG). */
function logoComprimir(file) {
  return new Promise((ok, ko) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(u);
      const dibuja = (max, mime, q) => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d'); if (mime === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(img, 0, 0, c.width, c.height); return c.toDataURL(mime, q); };
      for (const [m, mime, q] of [[256, 'image/png'], [192, 'image/png'], [256, 'image/jpeg', .82], [192, 'image/jpeg', .7], [128, 'image/jpeg', .7]]) { const d = dibuja(m, mime, q); if (d.length <= 44000) return ok(d); }
      ko(new Error('El logo es muy pesado. Prueba con una imagen más simple o más pequeña.'));
    };
    img.onerror = () => ko(new Error('No se pudo leer la imagen. Usa un archivo PNG o JPG.'));
    img.src = u;
  });
}

/* ===== Definición de los catálogos (formularios generados) ===== */
const ENT = {
  categorias: { t:'Categorías', s:'categoría', ti:r=>(r.padre_id ? '↳ ' : '') + r.nombre,
    su:r=>r.padre_id ? 'Subcategoría de ' + nom('categorias', r.padre_id) : 'Guarda: ' + tiposTxt(r.tipos) + (r.descripcion ? ' · ' + r.descripcion : ''),
    f:[{k:'nombre',l:'Nombre',r:1,ej:'Lácteos',ay:'Grupo al que pertenecen tus productos.'},
       {k:'padre_id',l:'Es subcategoría de',t:'sel',o:principales,v:'Ninguna: es categoría principal',ay:'Elígela solo si esta categoría va dentro de otra.',ej:'Alimentos'},
       {k:'descripcion',l:'Descripción',ej:'Leche, queso y yogur'}] },
  unidades: { t:'Unidades', s:'unidad', ti:r=>r.nombre, su:r=>r.codigo,
    f:[{k:'codigo',l:'Código corto',r:1,ej:'kg'},{k:'nombre',l:'Nombre',r:1,ej:'Kilogramo'}] },
  puntos_venta: { t:'Puntos de venta', s:'punto de venta', ti:r=>r.nombre, su:r=>'Vende desde «' + nom('bodegas', r.bodega_id) + '»' + (r.responsable_id ? ' · Responsable: ' + quien(r.responsable_id) : ''),
    f:[{k:'nombre',l:'Nombre',r:1,ej:'Caja 1 - Tienda centro'},{k:'bodega_id',l:'Bodega de la que descuenta',t:'sel',o:()=>bodegasActivas(),r:1,ej:'Tienda',ay:'Cada venta de este punto descuenta el inventario de esta bodega.'},
       {k:'responsable_id',l:'Responsable',t:'sel',o:dirOpts,v:'Sin responsable',ej:'ana@empresa.com',ay:'Quien responde por este punto de venta: solo esa persona o un administrador podrá registrar devoluciones.'}] },
  proveedores: { t:'Proveedores', s:'proveedor', ti:r=>r.nombre, su:r=>[r.maquilador ? 'Maquilador' : '', r.contacto, r.telefono].filter(Boolean).join(' · '),
    f:[{k:'nombre',l:'Nombre o razón social',r:1,ej:'Distribuidora La Sabana S.A.S.'},{k:'nit',l:'NIT',ej:'900123456-7'},{k:'contacto',l:'Persona de contacto',ej:'María Rodríguez'},
       {k:'telefono',l:'Teléfono',ej:'3001234567'},{k:'email',l:'Correo',ej:'ventas@lasabana.com'},{k:'direccion',l:'Dirección',ej:'Cra 15 # 80-20, Bogotá'},
       {k:'maquilador',l:'Presta servicio de maquila',t:'chk',ay:'Márcalo si esta empresa fabrica o empaca por ti con los ingredientes e insumos que tú le envías.'}] },
  clientes: { t:'Clientes', s:'cliente', ti:r=>r.nombre, su:r=>[r.categoria_paciente, r.contacto, r.telefono].filter(Boolean).join(' · '),
    f:[{k:'nombre',l:'Nombre o razón social',r:1,ej:'Supermercado El Ahorro'},{k:'nit',l:'NIT o documento',ej:'1020304050'},{k:'contacto',l:'Persona de contacto',ej:'Carlos Pérez'},
       {k:'telefono',l:'Teléfono',ej:'3109876543'},{k:'email',l:'Correo',ej:'compras@elahorro.com'},{k:'direccion',l:'Dirección',ej:'Calle 45 # 12-30, Medellín'}] },
  productos: { t:'Productos', s:'producto', ti:r=>r.nombre,
    su:r=>r.sku + ' · ' + nom('categorias', r.categoria_id) + (r.subcategoria_id ? ' › ' + nom('categorias', r.subcategoria_id) : ''),
    f:[{k:'nombre',l:'Nombre',r:1,ej:'Leche entera 1 L',x:'autocomplete="off" maxlength="120"'},
       {k:'sku',l:'Código del producto (SKU)',r:1,ej:'LEC-001',ay:'Es el código que tú manejas. Se sugiere solo a partir del nombre; puedes escribir el tuyo. No se puede repetir.',x:'autocomplete="off" autocapitalize="characters" maxlength="40"'},
       {k:'tipo',l:'Tipo de producto',t:'sel',o:()=>Object.entries(TIPOS),r:1,ej:'Insumo',ay:'Insumo: apoya el trabajo. Ingrediente: entra en la receta. Producto terminado: lo fabricas. Reventa: lo compras hecho.'},
       {k:'categoria_id',l:'Categoría',t:'sel',o:()=>catsPara(S.tipoSel),r:1,ej:'Alimentos',ay:'Obligatoria. Solo aparecen las categorías que guardan este tipo de producto. Define en qué bodegas se puede guardar.'},
       {k:'subcategoria_id',l:'Subcategoría',t:'sel',o:()=>subsDe(S.catSel),v:'— ninguna —',ej:'Lácteos',ay:'Opcional.'},
       {k:'unidad_id',l:'Unidad de medida',t:'sel',o:()=>(S.d.unidades || []).filter(on).map(x => [x.id, x.nombre]),r:1,ej:'Litro'},
       {k:'costo_promedio',l:'Costo por unidad',t:'num',ej:'2800',ay:'Lo que te cuesta cada unidad, sin puntos ni comas.'},
       {k:'precio',l:'Precio de venta',t:'num',ej:'3500',ay:'Lo que cobras por cada unidad.'},
       {k:'stock_minimo',l:'Stock mínimo',t:'num',ej:'20',ay:'Cuando baje de esta cantidad, el sistema te avisará.'},
       {k:'maneja_lote',l:'Maneja lote',t:'chk',ay:'Actívalo si necesitas saber de qué lote viene cada unidad.'},
       {k:'maneja_vencimiento',l:'Maneja vencimiento',t:'chk',ay:'Actívalo si el producto tiene fecha de vencimiento (también controlará el lote).'},
       {k:'codigo_barras',l:'Código de barras (opcional)',ej:'7701234567890',ay:'Si el producto ya trae uno, escanéalo o escríbelo. Si no, genera uno propio e imprime la etiqueta.',x:'autocomplete="off" maxlength="40"'}] }
};

/** Paso 1 al crear un producto: ¿qué es? Se explica cada opción con un ejemplo. */
function formTipoProd() {
  const prod = (S.d.config || {}).usa_produccion === 'true';
  const orden = prod ? ['INSUMO', 'MATERIA_PRIMA', 'PRODUCTO_TERMINADO', 'REVENTA'] : ['REVENTA', 'INSUMO', 'MATERIA_PRIMA', 'PRODUCTO_TERMINADO'];
  abrir(`<h2>¿Qué producto vas a crear?</h2><div class="sub">Elige la opción que mejor lo describe. Según tu respuesta, lo guardaremos en la categoría que corresponde.</div>
    ${prod ? '' : '<small class="ej">Tu empresa no usa producción, así que lo más común es «Mercancía para revender» o «Insumo».</small>'}
    ${orden.map(t => `<button type="button" class="opt" data-a="tipo" data-p="${t}"><b>${esc(TIPO_INFO[t].q)}</b><div class="sub">${esc(TIPO_INFO[t].d)}</div><small class="ej">Ej.: ${esc(TIPO_INFO[t].ej)}</small></button>`).join('')}
    <details><summary>¿Cómo saber cuál es?</summary><ol style="margin:8px 0 0 18px"><li>¿Lo fabricas tú y lo vendes? → <b>Producto terminado</b>.</li>
      <li>¿Lo compras ya hecho y lo vendes igual? → <b>Mercancía de reventa</b>.</li>
      <li>¿Entra en la receta y se queda dentro de lo que fabricas? → <b>Ingrediente</b>.</li>
      <li>¿Lo usas para trabajar, empacar o limpiar, pero no queda dentro de lo que vendes? → <b>Insumo</b>.</li></ol>
      <small class="ej">Un mismo artículo puede ser de un tipo en un negocio y de otro en otro: el azúcar es un ingrediente en una panadería y mercancía de reventa en una tienda. Más adelante puedes cambiar el tipo editando el producto.</small></details>
    <div class="btns"><button class="btn" data-a="x">Cancelar</button></div>`);
}
const bloqueTipos = r => { const sel = String(r.tipos || '').split(','); return `<label style="margin-top:16px">¿Qué tipos de producto guarda esta categoría?</label>` +
  Object.keys(TIPO_INFO).map(t => `<label class="chk"><input type="checkbox" class="ct" value="${t}" ${sel.includes(t) ? 'checked' : ''}><span>${esc(TIPOS[t])}<small class="ej">Ej.: ${esc(TIPO_INFO[t].ej)}</small></span></label>`).join('') +
  `<small class="ej">Ej.: la categoría «Insumos» solo guarda insumos. Si no marcas ninguno, acepta todos los tipos. Aplica a categorías principales.</small>`; };
/** Campos del producto agrupados en secciones: lo básico, costo y precio, y control de existencias. */
function camposProd(E, r, sinTipo) {
  const F = k => { const f = E.f.find(x => x.k === k); return f ? campo(f, r[k]) : ''; }, H = t => `<h3 class="sec">${t}</h3>`;
  return H('Datos básicos') + F('nombre') + F('sku') + (sinTipo ? '' : F('tipo')) + F('categoria_id') + F('subcategoria_id') + F('unidad_id') + F('codigo_barras') + '<div id="bcx"></div>' +
    H('Costo y precio') + `<div class="row">${F('costo_promedio')}${F('precio')}</div><div id="mg" class="sub"></div>` +
    H('Control de existencias') + F('stock_minimo') + `<div id="ctl_lote">${F('maneja_lote')}</div><div id="ctl_venc">${F('maneja_vencimiento')}</div>`;
}
function camposForm(ent, E, r, id, tipoPre) {
  const todos = E.f.map(f => campo(f, r[f.k])).join('') + (ent === 'clientes' && usaFormulas() ? campo({ k:'categoria_paciente', l:'Categoría de paciente', t:'sel', o:() => catsPac().map(c => [c, c]), v:'Sin categoría', ej:'Adulto', ay:'Define la posología sugerida al formular. Las categorías se editan en Configuración → Funcionalidades.' }, r.categoria_paciente) : '');
  if (ent === 'categorias') return todos + bloqueTipos(r);
  if (ent === 'productos' && (id || !tipoPre)) return camposProd(E, r, false);
  if (ent !== 'productos' || id || !tipoPre) return todos;
  const info = TIPO_INFO[r.tipo], sin = !catsPara(r.tipo).length;
  return `<div class="pill"><span class="tag f">${esc(TIPOS[r.tipo])}</span><small class="ej">${esc(info.d)}</small><button type="button" class="link" data-a="cambiartipo">Cambiar tipo</button></div>
    <input type="hidden" id="f_tipo" value="${esc(r.tipo)}">` +
    (sin ? `<div class="ia"><b>No tienes una categoría para «${esc(TIPOS[r.tipo])}»</b><small class="ej">Créala ahora; después podrás editarla en Productos → Categorías.</small>
      ${campo({id:'cr_nombre',l:'Nombre de la categoría',ej:NOMCAT[r.tipo]}, NOMCAT[r.tipo])}<div class="btns"><button type="button" class="btn mini" data-a="catrapida" data-p="${r.tipo}">Crear categoría</button></div></div>` : '') +
    camposProd(E, r, true);
}

/** Crear lo que falte sin salir del formulario: junto a cada lista aparece «＋ Crear …» con un mini formulario. */
const FIN_DE_TIPO = { MATERIA_PRIMA: 'MATERIA_PRIMA', INSUMO: 'MATERIA_PRIMA', PRODUCTO_TERMINADO: 'PRODUCTO_TERMINADO', REVENTA: 'MERCANCIA' };
const QC = { f_categoria_id: ['categoria', 'una categoría nueva'], f_unidad_id: ['unidad', 'una unidad de medida nueva'], si_bod: ['bodega', 'una bodega nueva'], f_bodega_id: ['bodega', 'una bodega nueva'],
  oc_prov: ['proveedor', 'un proveedor nuevo'], oc_bod: ['bodega', 'una bodega nueva'], tr_d: ['bodega', 'una bodega nueva'], aj_bod: ['bodega', 'una bodega nueva'],
  vt_cli: ['cliente', 'un cliente nuevo'], fo_cli: ['cliente', 'un paciente nuevo'], vt_pv: ['pv', 'un punto de venta nuevo'] };
const puedeQC = k => (k === 'proveedor' || k === 'cliente') ? can('terceros_editar') : adm();
function crearRapidaUI() {
  Object.entries(QC).forEach(([id, [k, t]]) => {
    const sel = $('#' + id); if (!sel || !puedeQC(k)) return;
    // La opción «＋ Crear …» va dentro de la propia lista desplegable (al final)
    if (!sel.querySelector('option[value="__nuevo__"]')) sel.insertAdjacentHTML('beforeend', `<option value="__nuevo__">＋ Crear ${t}…</option>`);
    if ($('#qcb_' + id)) return;
    (sel.closest('label') || sel).insertAdjacentHTML('afterend', `<button type="button" class="link qc" id="qcb_${id}" data-a="qc" data-p="${k}|${id}">＋ Crear ${t}</button><div id="qc_${id}"></div>`);
  });
}
function crearRapidaForm(k, id) {
  const tipo = val('f_tipo'), ok = `<div class="btns"><button type="button" class="btn mini" data-a="qcok" data-p="${k}|${id}">Crear y usar</button></div>`;
  if (k === 'categoria') return `<div class="ia">${campo({ id: 'qc_nom', l: 'Nombre de la categoría', r: 1, ej: NOMCAT[tipo] || 'Alimentos' }, NOMCAT[tipo] || '')}<small class="ej">Guardará productos de tipo «${esc(TIPOS[tipo] || '')}».</small>${ok}</div>`;
  if (k === 'unidad') return `<div class="ia">${campo({ id: 'qc_cod', l: 'Código corto', r: 1, ej: 'kg' })}${campo({ id: 'qc_nom', l: 'Nombre', r: 1, ej: 'Kilogramo' })}${ok}</div>`;
  if (k === 'proveedor') return `<div class="ia">${campo({ id: 'qc_nom', l: 'Nombre del proveedor', r: 1, ej: 'Distribuidora La Sabana' })}${campo({ id: 'qc_tel', l: 'Teléfono (opcional)', ej: '3001234567' })}${ok}</div>`;
  if (k === 'cliente') return `<div class="ia">${campo({ id: 'qc_nom', l: 'Nombre', r: 1, ej: 'Juan Pérez' })}${campo({ id: 'qc_nit', l: 'Documento (opcional)', ej: '1020304050' })}${ok}</div>`;
  if (k === 'pv') return !bodegasActivas().length ? '<div class="ia"><small class="ej">Un punto de venta descuenta el inventario de una bodega. Primero crea una bodega (Inventario → Bodegas).</small></div>'
    : `<div class="ia">${campo({ id: 'qc_nom', l: 'Nombre del punto de venta', r: 1, ej: 'Caja 1' })}${campo({ id: 'qc_bod', l: 'Bodega de la que descuenta', t: 'sel', o: bodegasActivas, r: 1 }, bodegasActivas().length === 1 ? bodegasActivas()[0][0] : '')}${ok}</div>`;
  const fin = FIN_DE_TIPO[tipo] || 'MATERIA_PRIMA', cat = val('f_categoria_id'), cats = (S.d.categorias || []).filter(c => on(c) && !c.padre_id);
  if (!cat && !cats.length) return '<div class="ia"><small class="ej">Una bodega guarda categorías: primero crea al menos una categoría (en Productos → Categorías).</small></div>';
  return `<div class="ia">${campo({ id: 'qc_nom', l: 'Nombre de la bodega', r: 1, ej: FINS[fin] }, FINS[fin])}${campo({ id: 'qc_fin', l: 'Finalidad', t: 'sel', o: () => Object.entries(FINS).filter(([x]) => !['EN_TERCEROS', 'TRANSITO'].includes(x)), r: 1 }, fin)}
    ${cat ? '<small class="ej">Guardará la categoría que elegiste arriba. Podrás agregarle más en Inventario → Bodegas.</small>' : `<label>Categorías que guardará <span class="rq">*</span></label>${cats.map(c => `<label class="chk"><input type="checkbox" class="qcc" value="${esc(c.id)}"><span>${esc(c.nombre)}</span></label>`).join('')}`}${ok}</div>`;
}
/* ===== Sensaciones de app móvil: vibración breve al tocar y «jalar para actualizar» ===== */
const vibra = (ms = 8) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
document.addEventListener('click', e => { if (e.target.closest('nav button, .fab, .chip, .rap')) vibra(6); }, true);
(() => {
  let y0 = null, dy = 0, ind = null;
  const libre = () => window.scrollY <= 0 && !(document.querySelector('#sheet') || { innerText: '' }).innerText.trim();
  document.addEventListener('touchstart', e => { y0 = e.touches.length === 1 && libre() ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (y0 === null) return; dy = e.touches[0].clientY - y0;
    if (dy < 10) { if (ind) ind.style.opacity = 0; return; }
    if (!ind) { ind = document.createElement('div'); ind.className = 'ptr'; document.body.appendChild(ind); }
    ind.style.opacity = Math.min(1, dy / 80); ind.style.transform = `translate(-50%, ${Math.min(dy, 110) * 0.6}px)`; ind.textContent = dy > 80 ? '↻ Suelta para actualizar' : '↓ Jala para actualizar';
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (y0 !== null && dy > 80) { vibra(12); const b = document.querySelector('[data-a="refrescar"]'); if (b) b.click(); }
    if (ind) { ind.remove(); ind = null; } y0 = null; dy = 0;
  }, { passive: true });
})();
/** Al elegir «＋ Crear …» en la lista: se devuelve la lista a lo que tenía y se abre el mini formulario. */
document.addEventListener('focusin', e => { const t = e.target; if (t.tagName === 'SELECT' && t.value !== '__nuevo__') t.dataset.prev = t.value; });
document.addEventListener('change', e => {
  const t = e.target; if (t.tagName !== 'SELECT') return;
  if (t.value !== '__nuevo__') { t.dataset.prev = t.value; return; }
  t.value = t.dataset.prev || '';
  const q = QC[t.id]; if (!q) return;
  const box = $('#qc_' + t.id); if (box && !box.innerHTML) { box.innerHTML = crearRapidaForm(q[0], t.id); }
  const foco = box && box.querySelector('input,select'); if (box) box.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (foco) foco.focus();
}, true);
// Si otra parte de la pantalla vuelve a llenar una lista, la opción «＋ Crear …» se repone sola.
let qcPend = false;
new MutationObserver(() => { if (qcPend || !document.querySelector('#sheet select')) return; qcPend = true; requestAnimationFrame(() => { qcPend = false; crearRapidaUI(); }); }).observe(document.body, { childList: true, subtree: true });
/** Agrega la opción recién creada a la lista y la deja elegida, sin tocar lo demás que ya escribiste. */
function agregarOpc(id, valor, texto) { const el = $('#' + id); if (!el) return; const fin = el.querySelector('option[value="__nuevo__"]'), op = `<option value="${esc(valor)}">${esc(texto)}</option>`; if (fin) fin.insertAdjacentHTML('beforebegin', op); else el.insertAdjacentHTML('beforeend', op); el.value = valor; el.dispatchEvent(new Event('change', { bubbles: true })); }
/* ===== Códigos de barras: dibujo (EAN-13 y Code 128), código propio, escáner de cámara y etiquetas ===== */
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
/** Código propio (EAN-13 de uso interno, prefijo 20): el siguiente que no exista. */
function codigoPropio() {
  let n = 0; (S.d.productos || []).forEach(p => { const c = String(p.codigo_barras || ''); if (/^20\d{11}$/.test(c)) n = Math.max(n, Number(c.slice(2, 12))); });
  const b = '20' + String(n + 1).padStart(10, '0'); return b + eanDig(b);
}
const normCod = c => String(c || '').replace(/\s+/g, '').toLowerCase();
const productoPorCodigo = c => { const k = normCod(c); if (!k) return null; const L = S.d.productos || []; return L.find(p => normCod(p.codigo_barras) === k) || L.find(p => normCod(p.sku) === k) || null; };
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
/** Cuadro «escanea o escribe el código» sobre las líneas de un formulario (venta, compra, traslado, ajuste, stock inicial). */
const codigoBox = pre => `<div class="codbox"><input id="cod_${pre}" placeholder="Escanea o escribe el código" autocomplete="off" enterkeyhint="done"><button type="button" class="btn mini" data-a="bcscan" data-p="${pre}" aria-label="Escanear con la cámara">📷</button></div><div class="sub" id="cod_${pre}_m"></div>`;
function agregarPorCodigo(pre, codigo) {
  const m = $('#cod_' + pre + '_m'), inp = $('#cod_' + pre), cod = String(codigo || '').trim(); if (!cod || !m) return;
  const p = productoPorCodigo(cod); inp.value = ''; inp.focus();
  if (!p) { m.innerHTML = `<b style="color:var(--bad,#e07070)">No hay un producto con el código «${esc(cod)}».</b>` + (can('productos_editar') ? ' Créalo primero en Productos (allí puedes escanear este mismo código).' : ''); return; }
  if (!COLS[pre][0].o().some(o => o[0] === p.id)) { m.innerHTML = `<b style="color:var(--bad,#e07070)">«${esc(p.nombre)}» no está disponible aquí</b> (revisa la bodega o el punto de venta elegido).`; return; }
  S.fil[pre] = leerFilas(pre); let f = S.fil[pre].find(x => x.producto_id === p.id);
  if (f) f.cantidad = String((Number(f.cantidad) || 0) + 1);
  else { f = S.fil[pre].find(x => !x.producto_id); if (!f) { f = {}; S.fil[pre].push(f); } f.producto_id = p.id; f.cantidad = '1'; if (pre === 'vt' && !f.precio) f.precio = p.precio; if (pre === 'oc' && !f.costo && Number(p.costo_promedio) > 0) f.costo = p.costo_promedio; }
  $('#fil_' + pre).innerHTML = filasHTML(pre); if (pre === 'vt') previewVenta();
  m.innerHTML = `✓ <b>${esc(p.nombre)}</b> × ${esc(f.cantidad)}`; vibra();
}
/** Hoja para imprimir etiquetas con código de barras (nombre, código y precio). */
function etiquetasForm() {
  const nombre = val('f_nombre').trim() || 'Producto', cod = val('f_codigo_barras').trim() || val('f_sku').trim(), precio = Number(val('f_precio')) || 0;
  if (!cod) return toast('Primero escribe o genera un código.', true);
  S.etq = { nombre, cod, precio };
  abrir(`<h2>Etiquetas</h2><div class="sub">Vista previa. Se imprimen en hojas con la cantidad que elijas; también puedes «Guardar como PDF».</div>
    <div class="etq-prev">${etiquetaHTML(S.etq)}</div>${campo({ id:'et_n', l:'¿Cuántas etiquetas?', t:'num', ej:'24' }, 24)}
    <div class="btns"><button class="btn" data-a="x">Cerrar</button><button class="btn pri" data-a="etqprint" type="button">Imprimir</button></div>`);
}
const etiquetaHTML = e => `<div class="etq"><b>${esc(e.nombre)}</b>${svgBarras(e.cod, 44)}${e.precio ? `<span>${esc(fmt(e.precio))} ${esc(moneda())}</span>` : ''}</div>`;
function imprimirEtiquetas() {
  const n = Math.max(1, Math.min(500, Math.floor(Number(val('et_n')) || 1))); let box = $('#etq'); if (!box) { box = document.createElement('div'); box.id = 'etq'; document.body.appendChild(box); }
  box.innerHTML = Array.from({ length: n }, () => etiquetaHTML(S.etq)).join(''); document.body.classList.add('imp-etq');
  const fin = () => { document.body.classList.remove('imp-etq'); box.innerHTML = ''; window.removeEventListener('afterprint', fin); }; window.addEventListener('afterprint', fin); setTimeout(() => window.print(), 80);
}
/** Muestra solo lo que aplica al producto: precio según el tipo, lote/vencimiento según la empresa, margen, SKU y unidad. */
function ajustarProd(ini) {
  if (!$('#f_nombre') || !$('#f_tipo')) return;
  const tipo = val('f_tipo'), cf = S.d.config || {}, ed = !!S.editId, ver = (id, v) => { const e = $(id); if (e) e.style.display = v ? '' : 'none'; };
  const vende = tipo === 'PRODUCTO_TERMINADO' || tipo === 'REVENTA' || Number(val('f_precio')) > 0;
  const pl = $('#f_precio'); if (pl && pl.closest('label')) pl.closest('label').style.display = vende ? '' : 'none';
  const cl = $('#f_costo_promedio'); if (cl && cl.closest('label')) { const ay = cl.closest('label').querySelector('small.ej'); if (ay && ini) ay.dataset.base = ay.textContent; if (ay && ay.dataset.base) ay.textContent = tipo === 'PRODUCTO_TERMINADO' ? 'Si lo fabricas, el costo real sale de la receta y de cada producción. Aquí puedes dejar uno de referencia.' : ay.dataset.base; }
  const loteOn = cf.usa_lotes === 'true' || cf.usa_vencimientos === 'true' || val('f_maneja_lote') || val('f_maneja_vencimiento'), vencOn = cf.usa_vencimientos === 'true' || val('f_maneja_vencimiento');
  ver('#ctl_lote', loteOn); ver('#ctl_venc', vencOn);
  if (val('f_maneja_vencimiento') && $('#f_maneja_lote') && !val('f_maneja_lote')) $('#f_maneja_lote').checked = true; // un producto que vence necesita lote
  const lt = val('f_maneja_lote') || val('f_maneja_vencimiento'), vt = val('f_maneja_vencimiento');
  ver('#si_lw', lt); ver('#si_vw', vt);
  const c = Number(val('f_costo_promedio')), p = Number(val('f_precio')), m = $('#mg');
  if (m) m.innerHTML = vende && p > 0 && c > 0 ? (p < c ? `<b style="color:var(--bad,#e07070)">⚠ El precio es menor que el costo: perderías ${fmt(c - p)} ${moneda()} por unidad.</b>` : `Ganancia por unidad: <b>${fmt(p - c)} ${moneda()}</b> (${Math.round((p - c) / p * 100)} % del precio).`) : '';
  const u = (S.d.unidades || []).find(x => x.id === val('f_unidad_id')), sm = $('#f_stock_minimo');
  if (sm && sm.closest('label')) { const ay = sm.closest('label').querySelector('small.ej'); if (ay) ay.textContent = 'Cuando baje de esta cantidad' + (u ? ' (en ' + u.nombre.toLowerCase() + ')' : '') + ', el sistema te avisará.'; }
  if (cl && u && cl.closest('label')) { const t = cl.closest('label').firstChild; if (t && t.nodeType === 3) t.textContent = 'Costo por ' + u.nombre.toLowerCase(); }
  { const bx = $('#bcx'), cb = val('f_codigo_barras').trim(); if (bx) {
    const dup = cb && (S.d.productos || []).find(x => x.id !== S.editId && (normCod(x.codigo_barras) === normCod(cb) || normCod(x.sku) === normCod(cb))), raro = cb && /^\d{13}$/.test(cb) && !esEAN13(cb);
    bx.innerHTML = `<div class="bcbtn"><button type="button" class="link" data-a="bcescan">📷 Escanear</button><button type="button" class="link" data-a="bcgen">✨ Generar código propio</button></div>` +
      (dup ? `<div class="sub"><b style="color:var(--bad,#e07070)">⚠ Ese código ya lo usa «${esc(dup.nombre)}».</b></div>` : '') +
      (raro ? '<div class="sub">⚠ Los 13 dígitos no cuadran con el dígito de control: puede estar mal leído. Revísalo.</div>' : '') +
      ((cb || val('f_sku').trim()) ? `<div class="bcprev">${svgBarras(cb || val('f_sku').trim(), 48)}<button type="button" class="link" data-a="etq">🖨 Imprimir etiquetas</button></div>` : ''); } }
  const sku = val('f_sku').trim().toUpperCase(), sw = $('#skuw'), se = $('#f_sku');
  if (se && !$('#skuw')) se.closest('label').insertAdjacentHTML('afterend', '<div id="skuw" class="sub"></div>');
  const dup = sku && (S.d.productos || []).find(x => String(x.sku).toUpperCase() === sku && x.id !== S.editId);
  if ($('#skuw')) $('#skuw').innerHTML = dup ? `<b style="color:var(--bad,#e07070)">⚠ Ese SKU ya lo usa «${esc(dup.nombre)}». Escribe otro.</b>` : '';
}
/** Rellena el SKU solo mientras la persona no lo haya escrito a mano. */
function autoSku() {
  const se = $('#f_sku'), nombre = val('f_nombre').trim(); if (!se || S.editId || se.dataset.manual === '1') return;
  if (nombre.length < 3) { se.value = ''; return; }
  const pre = norm(nombre).replace(/[^a-z0-9]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
  const n = Math.max(0, ...(S.d.productos || []).map(p => String(p.sku).toUpperCase()).filter(x => x.startsWith(pre + '-')).map(x => parseInt(x.split('-')[1], 10) || 0)) + 1;
  se.value = pre + '-' + String(n).padStart(3, '0');
}
document.addEventListener('input', e => { const t = e.target; if (!t.id || !$('#f_tipo') || !t.closest || !t.closest('#sheet')) return;
  if (t.id === 'f_sku') t.dataset.manual = t.value ? '1' : '';
  if (t.id === 'f_nombre') autoSku();
  if (/^f_(nombre|sku|precio|costo_promedio|codigo_barras)$/.test(t.id)) ajustarProd(); });
document.addEventListener('change', e => { const t = e.target; if (t.id && /^f_(tipo|unidad_id|maneja_lote|maneja_vencimiento)$/.test(t.id) && $('#f_nombre')) ajustarProd(); });
/** Debajo de «Categoría» del producto: en qué bodegas podrá guardarse (o aviso si ninguna la acepta). */
function hintCat() {
  const sel = $('#f_categoria_id'); if (!sel) return;
  let h = $('#cathint'); if (!h) { h = document.createElement('div'); h.id = 'cathint'; h.className = 'sub'; sel.insertAdjacentElement('afterend', h); }
  if (!S.catSel) { h.innerHTML = ''; return; }
  const b = bodegasPara(S.catSel);
  if (!(S.d.bodegas || []).some(on)) { h.innerHTML = 'Aún no tienes bodegas. Si quieres cargar stock ahora, crea una en «Stock inicial» (más abajo); si no, la crearás después.'; return; }
  h.innerHTML = b.length ? `Se podrá guardar en: <b>${b.map(x => esc(x[1])).join(', ')}</b>.` : `<b style="color:var(--bad,#e07070)">⚠ Ninguna bodega guarda esta categoría todavía.</b> Puedes crear el producto, pero para ingresar stock agrégala a una bodega (Bodegas → Editar).`;
}
/** Al elegir la finalidad de una bodega nueva, se marcan las categorías que encajan con ella (se pueden cambiar). */
const FIN_TIPOS = { MATERIA_PRIMA: ['MATERIA_PRIMA', 'INSUMO'], PRODUCTO_TERMINADO: ['PRODUCTO_TERMINADO'], MERCANCIA: ['REVENTA'] };
function sugerirCatsBodega(fin) {
  const tp = FIN_TIPOS[fin]; if (!tp || document.querySelector('.bc:checked')) return;
  const hit = (S.d.categorias || []).filter(c => on(c) && !c.padre_id && String(c.tipos || '').split(',').filter(Boolean).some(t => tp.includes(t)));
  hit.forEach(c => { const el = document.querySelector('.bc[value="' + c.id + '"]'); if (el) el.checked = true; });
  const h = $('#bchint'); if (h) h.textContent = hit.length ? 'Marcamos las categorías que encajan con esta finalidad. Revísalas y ajusta lo que necesites.' : '';
}
function formEnt(ent, id, tipoPre) {
  const E0 = ENT[ent], E = ent === 'productos' && !can('costos_ver') ? Object.assign({}, E0, { f: E0.f.filter(c => c.k !== 'costo_promedio') }) : E0, r = Object.assign({}, (S.d[ent] || []).find(x => x.id === id) || {}, ent === 'productos' && !id && tipoPre ? { tipo: tipoPre } : {}), ex = parseExtra(r);
  if (ent === 'productos' && !principales().length && !tipoPre) return toast('Primero crea una categoría en Productos → Categorías.', true);
  if (ent === 'productos' && !id) { const cf = S.d.config || {}; if (r.maneja_lote === undefined) r.maneja_lote = cf.usa_lotes === 'true'; if (r.maneja_vencimiento === undefined) r.maneja_vencimiento = cf.usa_vencimientos === 'true'; } // lo que la empresa dijo que controla, viene marcado
  S.tipoSel = r.tipo || ''; S.editId = id || '';
  if (ent === 'productos' && !id && tipoPre) { const cs = catsPara(tipoPre); if (cs.length === 1) r.categoria_id = cs[0][0]; }
  S.catSel = r.categoria_id || '';
  S.iaEj = EJIA[ent]; S.iaKey = ent; S.iaId = id || '';
  abrir(`<h2>${id ? 'Editar' : 'Nueva'} ${E.s}</h2>${iaBox([...E.f, ...defsDe(ent).map(defCampo)], (id ? 'Editar ' : 'Nuevo ') + E.s, EJIA[ent])}${ent === 'productos' && !id ? '<div id="sug"></div>' : ''}${camposForm(ent, E, r, id, tipoPre)}${ent === 'productos' ? bloquesProd(r, id) + bloquePosologia(r) : ''}
    ${extraForm(ent)}${defsDe(ent).map(c => campo(defCampo(c), ex[c.clave])).join('')}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="guardar" data-p="${ent}|${id || ''}">Guardar</button></div>
    ${id ? `<button class="link" data-a="estado" data-p="${ent}|${id}|${on(r) ? 0 : 1}">${on(r) ? 'Desactivar' : 'Activar'} ${E.s}</button><button type="button" class="link peligro" data-a="eliminar" data-p="${ent}|${id}">Eliminar ${E.s}</button>` : ''}`);
  if (ent === 'productos') { hintCat(); ajustarProd(true); }
}
async function guardarEnt(ent, id) {
  const reg = { id: id || undefined }, extra = {};
  ENT[ent].f.forEach(f => { reg[f.k] = val('f_' + f.k); falta(f, reg[f.k]); });
  defsDe(ent).forEach(c => { const f = defCampo(c); extra[c.clave] = val(f.id); falta(f, extra[c.clave]); });
  if (ent === 'productos') {
    const tipo = val('f_tipo');
    if (tipo === 'PRODUCTO_TERMINADO') {
      const comp = leerFilas('comp').filter(c => c.componente_id);
      comp.forEach(c => falta({ l: 'Cantidad del componente', r: 1, ej: '5' }, c.cantidad));
      reg.receta = { rendimiento: val('cp_rend') || 1, componentes: comp };
    } else if (id) reg.receta = { rendimiento: 1, componentes: [] };
    if (!id && Number(val('si_cant')) > 0) {
      falta({ l: 'Bodega del stock inicial', r: 1, ej: 'Materias primas' }, val('si_bod'));
      reg.stock_inicial = { bodega_id: val('si_bod'), cantidad: val('si_cant'), costo: val('si_costo'), lote: val('si_lote'), vencimiento: val('si_venc') };
    }
  }
  reg.extra = extra;
  if (ent === 'clientes' && $('#f_categoria_paciente')) reg.categoria_paciente = val('f_categoria_paciente');
  if (ent === 'productos' && $('#fil_pos')) reg.posologia = leerFilas('pos').filter(f => f.dosis || f.frecuencia || f.duracion || Number(f.cantidad) > 0);
  if (ent === 'categorias') reg.tipos = [...document.querySelectorAll('.ct:checked')].map(c => c.value).join(',');
  const gr = await api('maestro.guardar', { entidad: ent, registro: reg });
  if (ent === 'productos') await recargarInv(); else S.d[ent] = await api('maestro.listar', { entidad: ent });
  if (ent === 'categorias') S.d.bodegas = S.d.bodegas || [];
  cerrar(); render(); toast('Guardado');
  if (!id && gr && gr.id) queSigueEnt(ent, gr.id);
}

/* ===== Bodegas con categorías permitidas ===== */
function formBod(id) {
  const b = (S.d.bodegas || []).find(x => x.id === id) || { categorias: [] }, ex = parseExtra(b), cats = S.d.categorias.filter(on).filter(c => !c.padre_id);
  if (!cats.length) return toast('Primero crea al menos una categoría en Productos → Categorías.', true);
  S.iaEj = EJIA.bodegas; S.iaKey = 'bodegas'; S.iaId = id || ''; S.editBod = !!id;
  abrir(`<h2>${id ? 'Editar bodega' : 'Nueva bodega'}</h2>${iaBox([{id:'b_nombre',l:'Nombre',r:1,ej:'Materias primas'},{id:'b_finalidad',l:'Finalidad',t:'sel',o:()=>Object.entries(FINS).filter(([k]) => !['EN_TERCEROS', 'TRANSITO'].includes(k)),r:1,ej:'Materias primas'},
      {id:'b_descripcion',l:'Descripción',ej:'Cuarto frío del primer piso'},{id:'b_cats',l:'Categorías que esta bodega puede guardar',t:'multi',o:()=>cats.map(c => [c.id, c.nombre]),r:1},
      ...defsDe('bodegas').map(defCampo)], id ? 'Editar bodega' : 'Nueva bodega', EJIA.bodegas)}
    ${campo({id:'b_nombre',l:'Nombre',r:1,ej:'Materias primas'}, b.nombre)}
    ${campo({id:'b_finalidad',l:'Finalidad',t:'sel',o:()=>Object.entries(FINS).filter(([k]) => !['EN_TERCEROS', 'TRANSITO'].includes(k)),r:1,ej:'Materias primas',ay:'Para qué se usa esta bodega.'}, b.finalidad)}
    ${campo({id:'b_descripcion',l:'Descripción',ej:'Cuarto frío del primer piso'}, b.descripcion)}
    ${campo({id:'b_resp',l:'Responsable',t:'sel',o:dirOpts,v:'Sin responsable',ej:'ana@empresa.com',ay:'Quien responde por esta bodega: solo esa persona o un administrador podrá despachar, recibir y ajustar en ella.'}, b.responsable_id)}
    <label style="margin-top:16px">Categorías que esta bodega puede guardar <span class="rq">*</span></label>
    ${cats.map(c => `<label class="chk"><input type="checkbox" class="bc" value="${esc(c.id)}" ${b.categorias.includes(c.id) ? 'checked' : ''}><span>${esc(c.nombre)}</span></label>`).join('')}
    <small class="ej" id="bchint"></small>
    <small class="ej">Ej.: la bodega X guarda Alimentos y Medicamentos; la bodega Y solo Alimentos. El sistema rechazará cualquier ingreso de un producto cuya categoría no esté marcada.</small>
    ${extraForm('bodegas')}${defsDe('bodegas').map(c => campo(defCampo(c), ex[c.clave])).join('')}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="bguardar" data-p="${id || ''}">Guardar bodega</button></div>
    ${id ? `<button class="link" data-a="estado" data-p="bodegas|${id}|${on(b) ? 0 : 1}">${on(b) ? 'Desactivar' : 'Activar'} bodega</button><button type="button" class="link peligro" data-a="eliminar" data-p="bodegas|${id}">Eliminar bodega</button>` : ''}`);
}
async function guardarBod(id) {
  const extra = {};
  falta({l:'Nombre',r:1,ej:'Materias primas'}, val('b_nombre')); falta({l:'Finalidad',r:1,ej:'Materias primas'}, val('b_finalidad'));
  defsDe('bodegas').forEach(c => { const f = defCampo(c); extra[c.clave] = val(f.id); falta(f, extra[c.clave]); });
  const br = await api('bodegas.guardar', { id: id || undefined, nombre: val('b_nombre'), finalidad: val('b_finalidad'), descripcion: val('b_descripcion'), responsable_id: val('b_resp'), extra,
    categorias: [...document.querySelectorAll('.bc:checked')].map(c => c.value) });
  S.d.bodegas = await api('bodegas.listar'); cerrar(); render(); toast('Bodega guardada');
  if (!id && br && br.id) queSigueEnt('bodegas', br.id);
}

/* ===== «¿Qué sigue?»: después de crear algo, se ofrece lo que lo deja listo, sin buscarlo en otra pantalla ===== */
function preSel(id, v) { const e = $('#' + id); if (!e || ![...(e.options || [])].some(o => o.value === v)) return; e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }
/** Hoja con acciones: cada una trae su razón (por qué conviene hacerla ahora). Las advertencias (w) van primero. */
function queSigue(titulo, lead, acc) {
  acc = acc.filter(Boolean); if (!acc.length) return;
  S.sgAcc = acc.map(a => a.f);
  abrir(`<h2>✓ ${esc(titulo)}</h2><div class="sub">${esc(lead)}</div>
    ${acc.map((a, i) => `<button type="button" class="opt" data-a="sg" data-p="${i}"><b>${a.w ? '⚠ ' : ''}${esc(a.t)}</b><div class="sub">${esc(a.r)}</div></button>`).join('')}
    <div class="btns"><button class="btn" data-a="x">Listo, por ahora es todo</button></div>`);
}
function queSigueEnt(ent, id) {
  const A = avance(), C = S.d.config || {}, cerrado = C.inv_inicial_cerrado === 'true', usaPVv = usaPV(), tipos = c => String(c.tipos || '').split(',').filter(Boolean);
  const otro = (t, r, f) => ({ t, r, f });
  if (ent === 'productos') {
    const p = (S.d.productos || []).find(x => x.id === id); if (!p) return;
    const bods = bodegasPara(p.categoria_id), cat = nom('categorias', p.categoria_id), rec = (S.d.recetas || []).some(r => r.producto_id === id),
      stock = ((S.d.stock || {}).stock || []).some(x => x.producto_id === id && Number(x.cantidad) > 0);
    return queSigue('«' + p.nombre + '» creado', 'Para dejarlo listo y no tener que volver después, elige lo que sigue:', [
      !bods.length && adm() ? { w: 1, t: 'Crear una bodega para «' + cat + '»', r: 'Ninguna bodega guarda esta categoría todavía, y sin una no podrás ingresar existencias de este producto.', f: () => { formBod(); setTimeout(() => { const c = document.querySelector('.bc[value="' + p.categoria_id + '"]'); if (c) c.checked = true; }, 60); } } : null,
      p.tipo === 'PRODUCTO_TERMINADO' && usaProd() && !rec && can('productos_editar') ? { w: 1, t: 'Definir de qué está hecho', r: 'Sin su receta no podrás fabricarlo ni conocer su costo real.', f: () => formEnt('productos', id) } : null,
      bods.length && !stock && !cerrado && adm() ? otro('Cargar las existencias que ya tienes', 'Desde esa cantidad el sistema empieza a llevar el control y a avisarte cuando baje del mínimo.', () => { formStockIni(); setTimeout(() => preSel('s2_bod', bods[0][0]), 80); }) : null,
      bods.length && p.tipo !== 'PRODUCTO_TERMINADO' && can('compras_crear') && A.proveedores ? otro('Comprarlo a un proveedor', 'Registra la compra y recíbela en bodega: queda con su costo, lote y documento.', () => formCompra(id)) : null,
      otro('Crear otro producto', 'Sigue con el siguiente sin volver a la lista.', () => formEnt('productos', null, p.tipo))]);
  }
  if (ent === 'categorias') {
    const c = (S.d.categorias || []).find(x => x.id === id); if (!c || c.padre_id) return;
    const hay = (S.d.bodegas || []).some(b => on(b) && (b.categorias || []).includes(id)), t0 = tipos(c)[0];
    return queSigue('Categoría «' + c.nombre + '» creada', 'Una categoría sirve cuando tiene productos y una bodega donde guardarlos:', [
      can('productos_editar') ? otro('Crear un producto en esta categoría', 'Cada producto necesita una categoría; así queda en su lugar desde el inicio.', () => { t0 ? formEnt('productos', null, t0) : formTipoProd(); setTimeout(() => preSel('f_categoria_id', id), 80); }) : null,
      !hay && adm() ? { w: 1, t: 'Crear una bodega que la guarde', r: 'Ninguna bodega acepta esta categoría todavía: sus productos no podrán recibir existencias.', f: () => { formBod(); setTimeout(() => { const x = document.querySelector('.bc[value="' + id + '"]'); if (x) x.checked = true; }, 60); } } : null,
      otro('Crear otra categoría', 'Agrupa el resto de tus productos.', () => formEnt('categorias'))]);
  }
  if (ent === 'proveedores') {
    const pr = (S.d.proveedores || []).find(x => x.id === id); if (!pr) return;
    return queSigue('Proveedor «' + pr.nombre + '» registrado', 'Ya puedes comprarle sin salir de aquí:', [
      can('compras_crear') && A.productos && A.bodegas ? otro('Hacer una compra a este proveedor', 'Queda registrada con su documento y lista para recibir en bodega.', () => { formCompra(); setTimeout(() => preSel('oc_prov', id), 80); }) : null,
      otro('Registrar otro proveedor', 'Sigue con el siguiente.', () => formEnt('proveedores'))]);
  }
  if (ent === 'clientes') {
    const cl = (S.d.clientes || []).find(x => x.id === id); if (!cl) return;
    return queSigue((usaFormulas() ? 'Paciente «' : 'Cliente «') + cl.nombre + '» registrado', 'Lo siguiente, a un toque:', [
      usaPVv && puedeVender() && A.pv && A.stock ? otro('Registrar una venta a esta persona', 'Descuenta el inventario y genera el comprobante.', () => { formVenta(); setTimeout(() => preSel('vt_cli', id), 80); }) : null,
      usaFormulas() && can('formulas_crear') ? otro('Preparar una fórmula', 'Queda asociada a este paciente con su posología.', () => { formFormula(); setTimeout(() => preSel('fo_cli', id), 80); }) : null,
      otro(usaFormulas() ? 'Registrar otro paciente' : 'Registrar otro cliente', 'Sigue con el siguiente.', () => formEnt('clientes'))]);
  }
  if (ent === 'puntos_venta') {
    const pv = (S.d.puntos_venta || []).find(x => x.id === id); if (!pv) return;
    return queSigue('Punto de venta «' + pv.nombre + '» creado', 'Ya puedes vender desde él:', [
      puedeVender() && A.stock ? otro('Registrar una venta aquí', 'Descuenta de la bodega «' + nom('bodegas', pv.bodega_id) + '» y genera el comprobante.', () => { formVenta(); setTimeout(() => preSel('vt_pv', id), 80); }) : null,
      !A.stock && adm() && !cerrado ? { w: 1, t: 'Cargar existencias primero', r: 'Aún no hay stock: sin existencias no podrás vender.', f: () => formStockIni() } : null,
      otro('Crear otro punto de venta', 'Por ejemplo, otra caja o tienda.', () => formEnt('puntos_venta'))]);
  }
  if (ent === 'bodegas') {
    const b = (S.d.bodegas || []).find(x => x.id === id); if (!b) return;
    const tienePV = (S.d.puntos_venta || []).some(p => on(p) && p.bodega_id === id), conProd = (S.d.productos || []).some(p => on(p) && (b.categorias || []).includes(p.categoria_id));
    return queSigue('Bodega «' + b.nombre + '» creada', 'Para que empiece a servir:', [
      !(b.categorias || []).length ? { w: 1, t: 'Elegir qué categorías guarda', r: 'Sin categorías, ningún producto podrá ingresar a esta bodega.', f: () => formBod(id) } : null,
      conProd && !cerrado && adm() ? otro('Cargar el stock que ya tienes aquí', 'Desde esa carga el sistema lleva el control.', () => { formStockIni(); setTimeout(() => preSel('s2_bod', id), 80); }) : null,
      usaPVv && !tienePV && adm() && !['MERMA_CUARENTENA', 'MATERIA_PRIMA'].includes(b.finalidad) ? otro('Crear un punto de venta que venda de esta bodega', 'Cada caja descuenta de una bodega; la necesitas para registrar ventas.', () => { formEnt('puntos_venta'); setTimeout(() => preSel('f_bodega_id', id), 80); }) : null,
      otro('Crear otra bodega', 'Por ejemplo, una para producto terminado o cuarentena.', () => formBod())]);
  }
}
/* ===== Equipo ===== */
/** Roles que se pueden asignar: Administrador + los que creó la empresa. */
const opcRoles = () => [['ADMIN', 'Administrador'], ...((((S.d || {}).roles || {}).roles) || []).map(r => [r.id, r.nombre])];
function formEq(id) {
  if (!S.d.roles && adm()) { api('roles.listar').then(x => { S.d.roles = x; formEq(id); }).catch(e => toast(e.message, true)); return; }
  if (adm() && !(S.d.roles.roles || []).length && !id) { abrir(`<h2>Primero crea un rol</h2><div class="sub">Cada persona entra con un rol que define qué ve y qué puede hacer. Aún no has creado ninguno (solo existe Administrador).</div><div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="aj" data-p="roles">Crear roles</button></div>`); return; }
  const m = (S.d.equipo || []).find(x => x.id === id);
  abrir(m ? `<h2>${esc(m.nombre)}</h2><div class="sub">${esc(m.email)}</div>
      ${campo({id:'e_rol',l:'Rol',t:'sel',o:opcRoles,ay:'Define qué puede hacer esta persona. Los roles los creas en Configuración → Roles y permisos.'}, m.rol)}
      ${campo({id:'e_pv',l:'Punto de venta (si este rol vende)',t:'sel',o:()=>(S.d.puntos_venta || []).filter(on).map(p => [p.id, p.nombre]),v:'Ninguno',ay:'El vendedor solo podrá vender en este punto de venta.'}, m.punto_venta_id)}
      ${campo({id:'e_reg',l:'Registro profesional (si este rol firma fórmulas)',ej:'RM 12345',ay:'Sale impreso en las fórmulas que firma.'}, m.registro_profesional || '')}
      <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="eqact" data-p="${id}|">Guardar rol</button></div>
      <button class="link" data-a="eqact" data-p="${id}|${m.activo ? 0 : 1}">${m.activo ? 'Quitar acceso' : 'Restaurar acceso'}</button><button type="button" class="link peligro" data-a="eliminar" data-p="equipo|${id}">Eliminar de la empresa</button>`
    : `<h2>Agregar persona</h2>
      ${campo({id:'e_email',l:'Correo',r:1,ej:'ana@empresa.com',x:'type="email" autocapitalize="none"'})}
      ${campo({id:'e_nombre',l:'Nombre',r:1,ej:'Ana Gómez',ay:'Solo si la persona aún no tiene cuenta.'})}
      ${campo({id:'e_clave',l:'Contraseña temporal',ej:'Temporal2026',ay:'Mínimo 8 caracteres. Solo si es una cuenta nueva; la persona la puede usar para entrar.'})}
      ${campo({id:'e_rol',l:'Rol',t:'sel',o:opcRoles,r:1,ej:'Elige un rol'}, (opcRoles().find(x => x[0] !== 'ADMIN') || ['ADMIN'])[0])}
      ${campo({id:'e_pv',l:'Punto de venta (si este rol vende)',t:'sel',o:()=>(S.d.puntos_venta || []).filter(on).map(p => [p.id, p.nombre]),v:'Ninguno',ay:'El vendedor solo podrá vender en este punto de venta.'}, '')}
      ${campo({id:'e_reg',l:'Registro profesional (si este rol firma fórmulas)',ej:'RM 12345',ay:'Sale impreso en las fórmulas que firma.'})}
      <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="eqnuevo">Agregar</button></div>`);
}

/* ===== Campos personalizados ===== */
function formCampo(id) {
  const c = (S.d.campos || []).find(x => x.id === id) || {};
  S.iaEj = EJIA.campos; S.iaKey = 'campos'; S.iaId = id || '';
  abrir(`<h2>${id ? 'Editar campo' : 'Nuevo campo personalizado'}</h2>${iaBox([{id:'c_entidad',l:'¿Dónde lo quieres?',t:'sel',o:()=>Object.entries(ENTS_PERS),r:1,ej:'Productos'},{id:'c_etiqueta',l:'Nombre del campo',r:1,ej:'Color'},
      {id:'c_tipo',l:'Tipo de dato',t:'sel',o:()=>Object.entries(TIPOS_CAMPO),r:1,ay:'Imagen para fotos, Lista para opciones fijas, Sí / No para casillas.'},{id:'c_opciones',l:'Opciones de la lista',t:'area',ej:'Rojo, Azul, Verde',ay:'Solo para listas, separadas por comas.'},
      {id:'c_ejemplo',l:'Ejemplo para quien lo llene',ej:'Azul'},{id:'c_ayuda',l:'Explicación',ej:'Color principal del empaque'},{id:'c_requerido',l:'Es obligatorio',t:'chk'}], 'Nuevo campo personalizado', EJIA.campos)}
    ${campo({id:'c_entidad',l:'¿Dónde lo quieres?',t:'sel',o:()=>Object.entries(ENTS_PERS),r:1,ej:'Productos',ay:'Aparecerá en el formulario de esa sección.'}, c.entidad || 'productos')}
    ${campo({id:'c_etiqueta',l:'Nombre del campo',r:1,ej:'Color'}, c.etiqueta)}
    <label>Tipo de dato <span class="rq">*</span><select id="c_tipo" ${id ? 'disabled' : ''}>${opc(Object.entries(TIPOS_CAMPO), c.tipo || 'texto')}</select>
      <small class="ej">Usa «Imagen» para fotos, «Lista» para opciones fijas y «Sí / No» para casillas.${id ? ' El tipo no se puede cambiar después de crearlo.' : ''}</small></label>
    <div id="c_opw" style="display:${c.tipo === 'lista' ? '' : 'none'}">${campo({id:'c_opciones',l:'Opciones de la lista',t:'area',r:1,ej:'Rojo, Azul, Verde',ay:'Sepáralas con comas.'}, (c.opciones || []).join(', '))}</div>
    ${campo({id:'c_ejemplo',l:'Ejemplo para quien lo llene',ej:'Azul',ay:'Se mostrará debajo del campo.'}, c.ejemplo)}
    ${campo({id:'c_ayuda',l:'Explicación (opcional)',ej:'Color principal del empaque'}, c.ayuda)}
    ${campo({id:'c_requerido',l:'Es obligatorio',t:'chk',ay:'No se podrá guardar sin llenarlo.'}, c.requerido)}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="campoguardar" data-p="${id || ''}">Guardar campo</button></div>
    ${id ? `<button class="link" data-a="campoestado" data-p="${id}|${c.activo ? 0 : 1}">${c.activo ? 'Desactivar' : 'Activar'} campo</button><button type="button" class="link peligro" data-a="eliminar" data-p="campos|${id}">Eliminar campo</button>` : ''}`);
}
async function guardarCampo(id) {
  falta({l:'Nombre del campo',r:1,ej:'Color'}, val('c_etiqueta'));
  await api('campos.guardar', { id: id || undefined, entidad: val('c_entidad'), etiqueta: val('c_etiqueta'), tipo: val('c_tipo'), opciones: val('c_opciones'),
    ejemplo: val('c_ejemplo'), ayuda: val('c_ayuda'), requerido: val('c_requerido') });
  S.d.campos = await api('campos.listar'); cerrar(); render(); toast('Campo guardado');
}

/* ===== Configuración inicial guiada ===== */
/** Guía de configuración según el tipo de negocio: textos y ejemplos propios de cada paso. */
const G_ALTO = ' Todavía no necesitas bodegas: se crean más adelante, según las categorías de tus productos.';
const GUIA_TIPO = {
  manufactura: { nombre:'Manufactura',
    d:{ ajustes:'Tu tipo de negocio ya trae producción, puntos de venta (para vender lo que fabricas) y control de lotes. Si tus materias primas vencen, activa también los vencimientos; si no vendes directamente, desactiva los puntos de venta. De esto depende qué pasos verás.',
      categorias:'Agrupa por cómo se guarda cada cosa. Ej.: «Ingredientes», «Empaques e insumos de alistamiento», «Producto terminado». Si fabricas líneas distintas (por ejemplo lociones y alimentos), crea categorías separadas por línea para guardarlas en bodegas distintas.',
      productos:'Crea primero tus materias primas (tipo Ingrediente), luego tus empaques e insumos y al final tus productos terminados. Activa «lote» en lo que quieras rastrear.' + G_ALTO,
      bodegas:'Lo típico: una bodega de materias primas, otra de producto terminado y una de merma o cuarentena. Marca en cada una las categorías que guarda: así nadie guarda un ingrediente donde no corresponde.',
      terceros:'Registra a los proveedores de tus materias primas (los usarás en compras) y a tus clientes si les vendes directamente.',
      pv:'Cada caja o punto de entrega descuenta de la bodega de producto terminado. Así llevas la trazabilidad hasta la venta final.',
      receta:'En Productos → producto terminado → «¿De qué está hecho?»: cuánto lleva de cada ingrediente y su merma. Con esto el sistema calcula qué pedir a bodega y el costo real de cada lote.',
      stockini:'Registra lo que ya tienes: materias primas, empaques y producto terminado en cada bodega, con su lote y vencimiento si aplica.',
      equipo:'Invita al bodeguero (recibe y despacha), a producción (solicita materiales y registra lo producido) y al vendedor, cada uno con su rol.' },
    t:{ receta:'Define la receta de cada producto terminado (recomendado)' } },
  alimentos: { nombre:'Alimentos',
    d:{ ajustes:'Tu tipo de negocio ya trae producción, puntos de venta, lotes, vencimientos y salida FEFO (sale primero lo que vence antes). Revisa que todo coincida con tu operación.',
      categorias:'Ej.: «Ingredientes», «Empaques y desechables», «Producto terminado», «Mercancía de reventa». Si manejas productos refrigerados o congelados, puedes separarlos en una categoría propia para asignarlos a su bodega.',
      productos:'Crea primero tus ingredientes, luego empaques e insumos y al final tus productos terminados. Activa lote y vencimiento en lo perecedero.' + G_ALTO,
      bodegas:'Lo típico: materias primas, producto terminado, y merma o cuarentena. Si tienes cuarto frío, créalo como bodega aparte y asígnale solo las categorías que van allí.',
      terceros:'Proveedores de tus ingredientes (para compras) y clientes frecuentes o empresas a las que les vendes.',
      pv:'Cada caja o tienda descuenta de la bodega de producto terminado (o de mercancía). Los necesitas para registrar ventas.',
      receta:'En Productos → producto terminado → «¿De qué está hecho?»: ingredientes, cantidades y merma. Así sabes el costo real y qué pedir a bodega para cada producción.',
      stockini:'Registra tus existencias de hoy con su lote y fecha de vencimiento, para que el sistema avise lo que está por vencer.',
      equipo:'Invita al bodeguero, a producción y a los cajeros o vendedores de cada punto de venta.' },
    t:{ receta:'Define la receta de cada producto terminado (recomendado)' } },
  farmacia: { nombre:'Farmacia',
    d:{ ajustes:'Tu tipo de negocio ya trae puntos de venta, lotes, vencimientos y salida FEFO. No usa producción. Si preparas fórmulas o productos propios, actívalo aquí.',
      categorias:'Ej.: «Medicamentos», «Cuidado personal», «Dispositivos y otros». Separa en una categoría propia lo que necesite un lugar distinto (por ejemplo refrigerados).',
      productos:'Registra tu mercancía de reventa con su SKU o código de barras. Activa lote y vencimiento en lo que los tenga.' + G_ALTO,
      bodegas:'Lo típico: una bodega principal (o una por local), y una de cuarentena o vencidos para separar lo que no se puede vender. Marca las categorías de cada una.',
      terceros:'Proveedores (para compras) y clientes frecuentes o convenios.',
      pv:'Cada caja o mostrador descuenta de una bodega. Los necesitas para registrar ventas.',
      stockini:'Registra tus existencias de hoy con lote y vencimiento, para recibir alertas de lo que está por vencer.',
      equipo:'Invita al bodeguero y a los vendedores o cajeros de cada punto de venta.' }, t:{} },
  comercio: { nombre:'Comercio minorista',
    d:{ ajustes:'Tu tipo de negocio ya trae puntos de venta. Si vendes productos con fecha de vencimiento, activa lotes y vencimientos aquí.',
      categorias:'Agrupa tu mercancía como la ves en el negocio. Ej.: «Bebidas», «Aseo», «Papelería». Cada producto de reventa necesita una.',
      productos:'Registra tu mercancía con su SKU o código de barras, costo y precio de venta. Empieza por lo que más rotas.' + G_ALTO,
      bodegas:'Lo típico: una bodega principal (o una por tienda) y una para merma o dañados. Marca las categorías que guarda cada una.',
      terceros:'Tus proveedores (para compras) y tus clientes frecuentes (opcional).',
      pv:'Cada caja o tienda descuenta de una bodega. Los necesitas para registrar ventas.',
      stockini:'Registra las existencias que tienes hoy en cada bodega; desde ahí el sistema lleva el control y avisa cuando algo llega al mínimo.',
      equipo:'Invita al bodeguero y a los cajeros o vendedores.' }, t:{} },
  consultorio: { nombre:'Consultorio con producción propia',
    d:{ ajustes:'Tu tipo de negocio ya trae producción, puntos de venta, lotes, vencimientos, fórmulas y salida FEFO. Revisa que todo coincida con cómo trabajas.',
      pacientes:'Define las categorías de paciente (Adulto, Niño…), los días de vigencia de una fórmula y si muestra valores. Después darás la posología de cada producto por categoría.',
      categorias:'Ej.: «Materias primas», «Insumos de alistamiento», «Producto terminado». Separa lo que se formula de lo que solo se usa para preparar.',
      productos:'Crea tus materias primas, tus insumos y los productos que formulas o vendes. En los que formulas puedes definir su posología.' + G_ALTO,
      bodegas:'Lo típico: materias primas, producto terminado y merma o cuarentena. Marca las categorías que guarda cada una.',
      terceros:'Proveedores (para compras) y pacientes (para fórmulas y ventas).',
      pv:'El mostrador o caja descuenta de una bodega. Lo necesitas para dispensar y vender.',
      receta:'En Productos → producto terminado → «¿De qué está hecho?»: cantidades de cada materia prima y su merma, para preparar y costear cada lote.',
      stockini:'Registra lo que tienes hoy, con lote y vencimiento.',
      equipo:'Invita al profesional que emite fórmulas (con su registro), a su asistente que las prepara, al bodeguero y a quien vende.' },
    t:{ terceros:'Registra proveedores y pacientes (opcional)', receta:'Define de qué está hecho cada producto (recomendado)' } },
  restaurante: { nombre:'Restaurante',
    d:{ ajustes:'Tu tipo de negocio ya trae producción (cocina), puntos de venta, lotes, vencimientos y salida FEFO. Revisa que todo coincida con tu operación.',
      categorias:'Ej.: «Ingredientes», «Desechables y empaques», «Platos y preparaciones», «Bebidas de reventa».',
      productos:'Crea primero tus ingredientes, luego desechables e insumos y al final tus platos o preparaciones (producto terminado).' + G_ALTO,
      bodegas:'Lo típico: despensa (ingredientes y bebidas) y «Cocina y barra» (donde quedan los platos terminados y se vende). Si tienes cuarto frío, créalo aparte.',
      terceros:'Proveedores de ingredientes (para compras) y clientes frecuentes (opcional).',
      pv:'Cada caja o barra descuenta de una bodega. Los necesitas para registrar ventas.',
      receta:'En Productos → plato o preparación → «¿De qué está hecho?»: ingredientes y cantidades por porción. Así el costo de cada plato es real.',
      stockini:'Registra lo que tienes hoy en despensa y cocina, con su vencimiento.',
      equipo:'Invita al bodeguero o despensero, a cocina (producción) y a los cajeros.' },
    t:{ receta:'Define la receta de cada plato (recomendado)' } },
  otro: { nombre:'Configuración manual', d:{}, t:{} }
};
function pasos() {
  // Orden por etapas, pensado para poder TRABAJAR cuanto antes:
  //  1 Base: cómo trabaja la empresa → categorías (las unidades ya vienen y se crean al vuelo)
  //  2 Catálogo: fórmulas (si aplica) → productos → composición (si produce)
  //  3 Operación: bodegas → proveedores/clientes → puntos de venta → stock inicial
  //  4 Equipo: roles → invitaciones → responsables
  //  5 Personalizar: campos propios → vocabulario (opcionales; se pueden hacer en cualquier momento)
  const c = S.d.config || {}, D = S.d, A = avance(), cf = k => c[k] === 'true', uso = A.movs || A.compras || A.prod || A.ventas || A.traslados || A.ajustes || A.formulas, usaF = c.usa_formulas === 'true', usaP = c.usa_produccion === 'true', usaV = c.usa_puntos_venta === 'true';
  const lista = [
    { id:'ajustes', t:'Define cómo trabaja tu empresa (recomendado)', d:'Activa solo lo que necesitas: producción, lotes, vencimientos, puntos de venta, fórmulas de pacientes. Ya viene una configuración sugerida para tu tipo de negocio. Hazlo primero: de esto depende qué pasos y pantallas verás después.', man:'paso_ajustes', ok:c.paso_ajustes === 'true', go:['ajustes','func'] },
    { id:'categorias', t:'Crea tus categorías', d:'Agrupan tus productos y definen qué guarda cada bodega. Te sugerimos las de tu tipo de negocio: puedes usarlas, elegir cuáles o crear las tuyas desde cero. Cada categoría puede aceptar solo ciertos tipos: insumos, ingredientes, productos terminados o mercancía de reventa. Las unidades de medida (kg, litro, unidad…) ya vienen cargadas; si falta alguna, la creas al registrar el producto.', req:1, man:'paso_categorias', crea:'categorias', ok:principales().length > 0 && (cf('paso_categorias') || A.productos || uso), go:['catalogos','categorias'] },
    { id:'campos', t:'Crea campos propios (opcional)', d:'Si necesitas datos que el sistema no trae, como el color de un producto o su foto, créalos cuando quieras: aparecerán en los formularios de productos, proveedores y clientes (los registros que ya tengas se pueden editar después).', man:'paso_campos', ok:c.paso_campos === 'true' || (D.campos || []).length > 0, go:['ajustes','campos'] },
    ...(usaF ? [{ id:'pacientes', t:'Configura las fórmulas (opcional)', d:'Define las categorías de paciente (Adulto, Niño…), los días de vigencia de una fórmula y si muestra valores. Después podrás dar la posología de cada producto por categoría.', man:'paso_formulas', ok:c.paso_formulas === 'true', go:['ajustes','func'] }] : []),
    { id:'productos', t:'Crea tus primeros productos', d:'Con las categorías ya creadas, registra tus productos: cada uno necesita una categoría, un tipo y una unidad de medida' + (usaF ? '; si los formulas, puedes definir su posología.' : '.') + ' Todavía no necesitas bodegas: las creas más adelante, según las categorías de tus productos.', req:1, man:'paso_productos', crea:'productos', ok:A.productos && (cf('paso_productos') || A.bodegas > 0 || uso), go:['productos'] },
    { id:'bodegas', t:'Crea tus bodegas y elige qué categorías guarda cada una', d:'Ya tienes categorías y productos: ahora define dónde se guardan. Ej.: la bodega X guarda Alimentos y Medicamentos; la bodega Y solo Alimentos. Se basan en las categorías que ya creaste. También te sugerimos bodegas según tu tipo de negocio.', req:1, man:'paso_bodegas', crea:'bodegas', ok:(D.bodegas || []).some(b => on(b) && b.categorias.length) && (cf('paso_bodegas') || uso), go:['bodegas'] },
    { id:'terceros', t:usaF ? 'Registra proveedores y pacientes (opcional)' : 'Registra proveedores y clientes (opcional)', d:usaF ? 'Los proveedores los usarás en compras; los pacientes (clientes) en las fórmulas y ventas. Puedes hacerlo más adelante.' : 'Los usarás en compras y ventas. Puedes hacerlo más adelante.', man:'paso_terceros', ok:c.paso_terceros === 'true' || (D.proveedores || []).length > 0 || (D.clientes || []).length > 0, go:['catalogos','proveedores'] },
    ...(usaV ? [{ id:'pv', t:'Crea tus puntos de venta (opcional)', d:'Cada caja o tienda descuenta el inventario de una bodega (la que creaste antes). Los necesitas para registrar ventas.', man:'paso_pv', ok:c.paso_pv === 'true' || (D.puntos_venta || []).length > 0, go:['catalogos','puntos_venta'] }] : []),
    { id:'roles', t:'Crea los roles de tu equipo (opcional)', d:'Solo «Administrador» viene fijo. Crea los roles que necesites (por ejemplo bodeguero, cajero, operario) y marca qué puede hacer cada uno; te sugerimos algunos según tu tipo de negocio.', man:'paso_roles', ok:c.paso_roles === 'true' || ((D.roles || {}).roles || []).length > 0, go:['ajustes','roles'] },
    { id:'equipo', t:'Invita a tu equipo (opcional)', d:usaF ? 'Cada persona entra con su cuenta y uno de los roles que creaste (por ejemplo, para las fórmulas: el profesional de salud con su registro y su asistente).' : 'Cada persona entra con su cuenta y uno de los roles que creaste.', man:'paso_equipo', ok:c.paso_equipo === 'true' || A.equipo, go:['ajustes','equipo'] },
    ...(A.equipo ? [
      { id:'resp', t:'Asigna responsables (opcional)', d:'Cada bodega y punto de venta puede tener una persona responsable, identificada por su correo. Solo ella o un administrador podrá despachar, recibir y ajustar allí.', man:'paso_resp', ok:c.paso_resp === 'true' || (D.bodegas || []).some(b => b.responsable_id) || (D.puntos_venta || []).some(p => p.responsable_id), go:['bodegas'] }] : []),
    ...(usaP ? [{ id:'receta', t:'Define de qué está hecho tu producto terminado (opcional)', d:'En Productos → producto terminado → «¿De qué está hecho?». Con la composición podrás crear órdenes de producción y ver el panel de producción.', man:'paso_receta', ok:c.paso_receta === 'true' || A.recetas, go:['productos'] }] : []),
    { id:'stockini', t:'Carga tu stock inicial', d:'Registra las existencias que tienes hoy en cada bodega. Desde ahí el sistema lleva el control. También puedes hacerlo al crear cada producto.', man:'paso_stockini', ok:c.paso_stockini === 'true' || (D.movs || []).some(m => m.tipo === 'ENTRADA_INICIAL' && m.estado === 'CONFIRMADO') || c.inv_inicial_cerrado === 'true', go:['inventario'] },
    { id:'vocab', t:'Revisa el vocabulario (opcional)', d:'Adapta los nombres (producto, bodega, cliente…) al lenguaje de tu negocio. Ya viene uno sugerido para tu tipo de negocio.', man:'paso_vocab', ok:c.paso_vocab === 'true', go:['ajustes','vocab'] }
  ];
  const ORD = ['ajustes', 'categorias', 'pacientes', 'productos', 'receta', 'bodegas', 'terceros', 'pv', 'stockini', 'roles', 'equipo', 'resp', 'campos', 'vocab'],
    FASE = { ajustes:'Base', categorias:'Base', pacientes:'Catálogo', productos:'Catálogo', receta:'Catálogo', bodegas:'Operación', terceros:'Operación', pv:'Operación', stockini:'Operación', roles:'Equipo', equipo:'Equipo', resp:'Equipo', campos:'Personalizar', vocab:'Personalizar' };
  lista.sort((a, b) => ORD.indexOf(a.id) - ORD.indexOf(b.id)); lista.forEach(p => { p.fase = FASE[p.id]; });
  const GT = GUIA_TIPO[(S.emp || {}).tipo_negocio] || GUIA_TIPO.otro;   // textos propios del tipo de negocio
  return lista.map(p => (GT.d[p.id] || (GT.t || {})[p.id]) ? Object.assign({}, p, { d: GT.d[p.id] || p.d, t: (GT.t || {})[p.id] || p.t }) : p);
}
/** Qué ya existe en la empresa. Las pantallas y opciones aparecen solo cuando tienen sentido con esto. */
const avance = () => {
  const D = S.d, act = a => (a || []).filter(on), bods = act(D.bodegas).filter(b => !['EN_TERCEROS', 'TRANSITO'].includes(b.finalidad));
  const movs = (D.movs || []).filter(m => m.estado === 'CONFIRMADO');
  return { productos: act(D.productos).length > 0, bodegas: bods.length, proveedores: act(D.proveedores).length > 0, clientes: act(D.clientes).length > 0,
    pv: act(D.puntos_venta).length > 0, recetas: (D.recetas || []).length > 0, compras: (D.compras || []).length > 0, prod: (D.prod || []).length > 0,
    traslados: (D.traslados || []).length > 0, ajustes: (D.ajustes || []).length > 0, ventas: (D.ventas || []).length > 0, formulas: ((D.formulas || {}).items || []).length > 0,
    movs: movs.length > 0, stock: movs.length > 0 || ((D.stock || {}).stock || []).some(x => Number(x.cantidad) > 0),
    equipo: (D.equipo || []).some(m => m.rol !== 'ADMIN' && m.activo !== false), maquila: (D.prod || []).some(o => o.modalidad === 'MAQUILA') || act(D.proveedores).some(x => x.maquilador),
    minimos: act(D.productos).some(p => Number(p.stock_minimo) > 0) };
};
const basicoOk = () => pasos().filter(p => p.req).every(p => p.ok);
/** Paso de «crear cosas»: se crean aquí mismo, se ve lo ya creado y se avanza con «Listo, continuar» (no se sale de Inicio). */
function bloqueCrea(sig) {
  const D = S.d, nombres = { unidades: () => (D.unidades || []).filter(on).map(x => x.nombre), categorias: () => principales().map(x => x[1]), productos: () => (D.productos || []).filter(on).map(x => x.nombre),
    bodegas: () => (D.bodegas || []).filter(b => on(b) && !['EN_TERCEROS', 'TRANSITO'].includes(b.finalidad)).map(x => x.nombre) }[sig.crea]();
  const rot = { unidades: ['unidad', 'Agregar una unidad'], categorias: ['categoría', 'Crear una categoría'], productos: ['producto', 'Crear un producto'], bodegas: ['bodega', 'Crear una bodega'] }[sig.crea];
  const lis = nombres.length ? `<div class="sub" style="margin-top:10px">Ya tienes ${nombres.length} ${nombres.length === 1 ? rot[0] : rot[0] + 's'}:</div><div class="chips" style="margin:6px 0">${nombres.slice(0, 12).map(n => `<span class="tag f">${esc(n)}</span>`).join('')}${nombres.length > 12 ? `<span class="sub">+${nombres.length - 12} más</span>` : ''}</div>` : '';
  return lis + `<div class="pb"><button class="btn mini pri" data-a="crear" data-p="${sig.crea}">＋ ${rot[1]}</button>
    ${nombres.length ? `<button class="btn mini" data-a="marcar" data-p="${sig.man}">Listo, continuar</button>` : ''}</div>
    <small class="ej">${nombres.length ? 'Puedes crear más; cuando termines, toca «Listo, continuar».' : 'Obligatorio. Empieza creando la primera.'}</small>`;
}
function vInicio() {
  // Asistente: se muestra un solo paso a la vez, en orden. Al completarlo (o al omitir uno opcional) aparece el siguiente.
  const P = pasos(), n = P.length, sig = P.find(p => !p.ok), hechos = P.filter(p => p.ok), reqPend = P.filter(p => p.req && !p.ok).length;
  const barra = `<div class="prog"><div class="bar"><i style="width:${hechos.length / n * 100}%"></i></div>
    <div class="sub" style="margin-top:6px">${sig ? `Paso ${P.indexOf(sig) + 1} de ${n} · ${esc(sig.fase)} · ${hechos.length} ${hechos.length === 1 ? 'listo' : 'listos'}` : `Los ${n} pasos están listos`}${reqPend ? '' : ' · La configuración básica está completa'}</div></div>`;
  const GT = GUIA_TIPO[(S.emp || {}).tipo_negocio] || GUIA_TIPO.otro;
  const ruta = `<details class="hechos"><summary>🗺 Mi ruta de configuración · ${esc(GT.nombre)} (${n} pasos)</summary><ol class="pasos-h">${P.map(p => `<li${p === sig ? ' style="color:var(--gold,#e6c35c)"' : ''}>${p.ok ? '✓ ' : p === sig ? '→ ' : ''}${esc(p.t.replace(/ \((recomendado|opcional)\)/, ''))}${p.req ? '' : ' <span class="sub">· opcional</span>'}</li>`).join('')}</ol><div class="sub">Te mostramos un paso a la vez, en este orden, según lo que tu negocio usa.</div></details>`;
  if (!sig) return barra + `<div class="ia" style="margin-top:14px"><b>✓ ¡Tu empresa está lista!</b><small class="ej">Ya puedes trabajar con el inventario. Cualquier paso lo puedes revisar más tarde en Configuración.</small>
    <div class="btns"><button class="btn pri" data-a="tab" data-p="hoy">Ir al Inicio</button></div></div>`;
  const prev = hechos.length ? `<details class="hechos"><summary>✓ ${hechos.length} ${hechos.length === 1 ? 'paso completado' : 'pasos completados'}</summary>${hechos.map(p => `<div class="bd"><span>✓ ${esc(p.t)}</span><button class="btn mini" data-a="paso" data-p="${p.id}">Revisar</button></div>`).join('')}</details>` : '';
  const quedan = P.length - hechos.length - 1;
  return barra + ruta + prev + `<div class="paso sig" style="margin-top:12px"><div class="num">${P.indexOf(sig) + 1}</div><div class="pc"><b>${esc(sig.t)}</b>
      <div class="sub">${esc(sig.d)}</div>${['categorias', 'bodegas'].includes(sig.id) ? cajaSugerencia(sig.id) : ''}
      ${sig.crea ? bloqueCrea(sig) : `<div class="pb"><span class="tag f">${sig.req ? 'Obligatorio' : 'Opcional'}</span><button class="btn mini pri" data-a="paso" data-p="${sig.id}">Ir al paso</button>
      ${sig.man ? `<button class="btn mini" data-a="marcar" data-p="${sig.man}">${sig.req ? 'Marcar como hecho' : 'Omitir por ahora'}</button>` : ''}</div>`}</div></div>
    ${quedan > 0 ? `<div class="sub" style="margin-top:10px;text-align:center">Después siguen ${quedan} ${quedan === 1 ? 'paso más' : 'pasos más'}. Te los mostramos uno a uno.</div>` : ''}`;
}

/* ===== Vistas ===== */
function vSetup() {
  return `<div class="center">${marcaGrande()}<h1>Conectar con el servidor</h1><p class="sub" style="margin:8px 0">Pega la URL de tu Web App de Apps Script.</p>
    ${campo({id:'url',l:'URL del servidor',r:1,ej:'https://script.google.com/macros/s/AKfycb.../exec',x:'inputmode="url" autocapitalize="none"'}, S.api)}
    <div class="btns"><button class="btn pri" data-a="url">Guardar</button></div></div>`;
}
function vAuth() {
  const reg = S.modo === 'registro';
  return `<div class="center">${marcaGrande()}<p class="sub" style="margin:4px 0 8px">${reg ? 'Crea tu cuenta' : 'Inicia sesión'}</p>
    ${reg ? campo({id:'a_nombre',l:'Tu nombre',r:1,ej:'Ana Gómez',x:'autocomplete="name"'}) : ''}
    ${campo({id:'a_email',l:'Correo',r:1,ej:'ana@empresa.com',x:'type="email" autocapitalize="none" autocomplete="email"'})}
    ${campo({id:'a_clave',l:'Contraseña',r:1,ej:reg ? 'Mínimo 8 caracteres, por ejemplo: Inventario2026' : '',x:`type="password" autocomplete="${reg ? 'new-password' : 'current-password'}"`})}
    <div class="btns"><button class="btn pri" data-a="${reg ? 'registro' : 'login'}">${reg ? 'Crear cuenta' : 'Entrar'}</button></div>
    <button class="link" data-a="modo">${reg ? 'Ya tengo cuenta' : 'Crear una cuenta nueva'}</button>
    <button class="link" data-a="cambiarurl">Cambiar servidor</button></div>`;
}
function vEmpresas() {
  return `<div class="center">${marcaGrande(150)}<h1>Tus empresas</h1><p class="sub">Hola, ${esc(S.usuario.nombre)}</p>
    ${S.empresas.map(e => `<button class="item" data-a="empresa" data-p="${esc(e.id)}"><span><b>${esc(e.nombre)}${e.sin_leer ? ` <span class="tag peligro">${e.sin_leer} ${e.sin_leer === 1 ? 'aviso' : 'avisos'}</span>` : ''}</b><div class="sub">${esc(e.rol === 'ADMIN' ? 'Administrador' : (e.rol_nombre || ROLN[e.rol] || 'Miembro'))}${e.plan === 'DEMO' ? ' · Prueba: ' + e.plan_dias + (e.plan_dias === 1 ? ' día' : ' días') : e.plan === 'VENCIDA' ? ' · <b>Plan vencido</b>' : ''}</div></span><span class="sub">›</span></button>`).join('') || '<div class="empty">Aún no tienes empresas. Crea la primera.</div>'}
    <div class="btns"><button class="btn pri" data-a="empnueva">Nueva empresa</button></div>${S.super ? '<div class="btns"><button class="btn" data-a="plat">Panel de la plataforma' + (S.platSin ? ' (' + S.platSin + ' por atender)' : '') + '</button></div>' : ''}<button class="link" data-a="salir">Cerrar sesión</button></div>`;
}
/** Pasos para tener los datos en el Google Sheets propio de la empresa. */
const pasosHoja = () => `<ol class="pasos-h"><li>Entra a Google con la <b>cuenta de tu empresa</b> (la que registrarás aquí).</li>
  <li>En Google Drive crea una carpeta, por ejemplo «Inventarios», y dentro una <b>hoja de cálculo en blanco</b> (Nuevo → Hojas de cálculo de Google).</li>
  <li>Comparte esa <b>carpeta</b> con <b>${esc(S.servicioEmail || 'la cuenta del servicio')}</b> como <b>Editor</b>. Así el sistema puede guardar tus datos y tus PDF en tu Drive.</li>
  <li>Copia el enlace de la hoja y pégalo abajo.</li></ol>`;
/* ===== Plataforma: todas las empresas (solo para el dueño del servicio) ===== */
const fechaHora = f => f ? fechaDia(f).toLocaleDateString('es-CO') : '—';
const dinero = (v, m) => v > 0 ? '$' + Number(v).toLocaleString('es-CO', { maximumFractionDigits: 2 }) + ' ' + (m || 'COP') : 'Sin valor asignado';
function vPlat() {
  const L = S.plat || [], act = L.filter(e => e.activa).length;
  const pp = (S.platPagos || []).filter(x => x.estado === 'REPORTADO');
  abrir(`<h2>Panel de la plataforma</h2>${pp.length ? `<div class="ia"><b>Pagos por confirmar (${pp.length})</b>${pp.map(x => `<div class="sub" style="margin-top:8px"><b>${esc(x.empresa)}</b> · ${esc(x.referencia)}${x.plan ? ' · <b>plan ' + esc(x.plan) + '</b>' : ''}${x.nota ? ' · ' + esc(x.nota) : ''}<br>${esc(x.reportado_por)} · ${esc(fechaHora(x.creado_en))}</div>
      <div class="btns">${x.comprobante ? `<button class="btn mini" data-a="platcomp" data-p="${esc(x.id)}">📎 Ver comprobante</button>` : '<span class="sub">Sin comprobante</span>'}<button class="btn mini pri" data-a="platconf" data-p="${esc(x.id)}">Confirmar</button><button class="btn mini" data-a="platrech" data-p="${esc(x.id)}">Rechazar</button></div>`).join('')}</div>` : ''}<div class="sub">Total recaudado: <b>$${esc(L.reduce((a, e) => a + (e.pagado_total || 0), 0).toLocaleString('es-CO'))}</b></div><div class="btns"><button class="btn mini pri" data-a="platplanes">Planes y precios</button></div><div class="sub">${L.length} empresas · ${act} activas · ${L.reduce((a, e) => a + e.usuarios, 0)} usuarios en total. Cada empresa tiene sus datos separados.</div>
    <div style="margin-top:10px">${L.map(e => `<button class="item ${e.activa ? '' : 'off'}" data-a="platdet" data-p="${esc(e.id)}"><span><b>${esc(e.nombre)}</b>
      <div class="sub">${esc(e.dueno || '')} · ${esc(e.dueno_email)}</div><div class="sub">Valor: <b>${esc(dinero(e.valor_plan, e.moneda))}</b>${e.valor_plan > 0 ? ' / ' + (e.dias_plan || 30) + ' d' : ''}${e.plan_nombre ? ' · plan ' + esc(e.plan_nombre) : ''}${e.pagado_total > 0 ? ' · pagado ' + esc(dinero(e.pagado_total, e.moneda)) : ''}</div><div class="sub">${e.usuarios} usuarios · ${e.productos} productos · ${e.movimientos} movimientos · última actividad ${esc(fechaHora(e.ultima_actividad))}</div>
      <div><span class="tag ${e.activa ? 'f' : ''}">${e.activa ? 'Activa' : 'Suspendida'}</span><span class="tag">${esc(e.plan)}</span><span class="tag ${e.estado_plan === 'VENCIDA' ? 'peligro' : ''}">${e.estado_plan === 'DEMO' ? 'Prueba · ' + e.plan_dias + ' d' : e.estado_plan === 'PAGADA' ? 'Pagada · ' + e.plan_dias + ' d' : 'Vencida'}</span>${e.pago_pendiente ? '<span class="tag peligro">Pago por confirmar</span>' : ''}</div></span><span class="sub">›</span></button>`).join('') || '<div class="empty">Aún no hay empresas.</div>'}</div>
    <div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
}
/** Catálogo de planes (solo dueño del servicio). */
function vPlanes() {
  const P = S.platPlanes || { planes: [], modulos: [] };
  abrir(`<h2>Planes y precios</h2><div class="sub">Crea planes según la complejidad del inventario: qué módulos incluye cada uno, sus límites y su valor. Al asignarlos a una empresa, solo verá lo que su plan incluye.</div>
    <div style="margin-top:10px">${P.planes.map(x => `<button class="item ${x.activo ? '' : 'off'}" data-a="platplanedit" data-p="${esc(x.id)}"><span><b>${esc(x.nombre)}</b>${x.activo ? '' : ' · Inactivo'}
      <div class="sub">${x.valor > 0 ? esc(dinero(x.valor, 'COP')) + ' / ' + x.dias + ' d' : 'Sin valor asignado'} · ${x.empresas} ${x.empresas === 1 ? 'empresa' : 'empresas'}</div>
      <div class="sub">${esc(P.modulos.filter(m => x.modulos.includes(m.id)).map(m => m.n.split(',')[0].split(':')[0]).join(' · ') || 'Solo inventario básico')}</div></span><span class="sub">Editar ›</span></button>`).join('')}</div>
    <div class="btns"><button class="btn" data-a="plat">Volver</button><button class="btn pri" data-a="platplanedit" data-p="">Nuevo plan</button></div>`);
}
function formPlanCat(id) {
  const P = S.platPlanes, x = P.planes.find(z => z.id === id) || { nombre: '', descripcion: '', valor: 0, dias: 30, limite_usuarios: 0, limite_productos: 0, limite_bodegas: 0, limite_pv: 0, modulos: [], activo: true };
  abrir(`<h2>${id ? 'Editar plan' : 'Nuevo plan'}</h2>${campo({ id: 'pc_nombre', l: 'Nombre del plan', r: 1, ej: 'Profesional' }, x.nombre)}${campo({ id: 'pc_desc', l: 'Descripción corta', ej: 'Varias bodegas y traslados' }, x.descripcion)}
    <div class="dos">${campo({ id: 'pc_valor', l: 'Valor a pagar', t: 'num', ay: 'Por cada período' }, x.valor)}${campo({ id: 'pc_dias', l: 'Días que cubre', t: 'num' }, x.dias)}</div>
    <h2 style="margin-top:12px">Límites <small class="ej">0 = sin límite</small></h2>
    <div class="dos">${campo({ id: 'pc_lu', l: 'Usuarios', t: 'num' }, x.limite_usuarios)}${campo({ id: 'pc_lp', l: 'Productos', t: 'num' }, x.limite_productos)}</div>
    <div class="dos">${campo({ id: 'pc_lb', l: 'Bodegas', t: 'num' }, x.limite_bodegas)}${campo({ id: 'pc_lv', l: 'Puntos de venta', t: 'num' }, x.limite_pv)}</div>
    <h2 style="margin-top:12px">Módulos que incluye</h2><div class="sub">Inventario, productos, bodegas, existencias, movimientos y documentos están siempre incluidos.</div>
    ${P.modulos.map(m => `<label class="chk"><input type="checkbox" data-pmod="${m.id}" ${x.modulos.includes(m.id) ? 'checked' : ''}><span>${esc(m.n)}</span></label>`).join('')}
    <label class="chk" style="margin-top:8px"><input type="checkbox" id="pc_activo" ${x.activo ? 'checked' : ''}><span>Plan activo (las empresas lo pueden elegir)</span></label>
    <div class="btns"><button class="btn" data-a="platplanes">Volver</button><button class="btn pri" data-a="platplansave" data-p="${esc(id)}">Guardar plan</button></div>`);
}
function platDet(id) {
  const e = (S.plat || []).find(x => x.id === id); if (!e) return;
  abrir(`<h2>${esc(e.nombre)}</h2><div class="sub">${esc(e.dueno)} · ${esc(e.dueno_email)} · creada ${esc(fechaHora(e.creado_en))}</div>
    <div class="sub">${e.usuarios} usuarios · ${e.productos} productos · ${e.movimientos} movimientos</div>
    <h2 style="margin-top:16px">Prueba y pago</h2><div class="sub"><b>${e.estado_plan === 'DEMO' ? 'En prueba' : e.estado_plan === 'PAGADA' ? 'Plan pagado' : 'Vencida'}</b> · ${e.plan_dias} días · hasta ${esc(fechaHora(e.plan_hasta))}</div>
    <div class="btns"><button class="btn pri" data-a="platpago" data-p="${esc(e.id)}">Registrar pago</button><button class="btn" data-a="platext" data-p="${esc(e.id)}">Dar más días de prueba</button></div>
    <h2 style="margin-top:16px">Plan y límites</h2>
    ${campo({ id: 'pl_planid', l: 'Plan asignado', t: 'sel', v: 'Sin plan (todo incluido)', o: () => ((S.platPlanes || {}).planes || []).map(x => [x.id, x.nombre + (x.activo ? '' : ' (inactivo)')]), ay: 'Define los módulos y límites. En la prueba gratuita todo está incluido.' }, e.plan_id)}
    <div class="dos">${campo({ id: 'pl_valor', l: 'Valor a pagar (' + (e.moneda || 'COP') + ')', t: 'num', ay: 'Lo que esta empresa paga por cada período.' }, e.valor_plan)}${campo({ id: 'pl_dias', l: 'Días que cubre cada pago', t: 'num', ay: '0 = 30 días' }, e.dias_plan)}</div>
    ${campo({ id: 'pl_plan', l: 'Plan', ej: 'Básico', ay: 'Solo es una etiqueta para ti.' }, e.plan)}
    <div class="dos">${campo({ id: 'pl_lu', l: 'Máximo de usuarios', t: 'num', ay: '0 = sin límite' }, e.limite_usuarios)}${campo({ id: 'pl_lp', l: 'Máximo de productos', t: 'num', ay: '0 = sin límite' }, e.limite_productos)}</div>
    <div class="btns"><button class="btn" data-a="plat">Volver</button><button class="btn pri" data-a="platplan" data-p="${esc(e.id)}">Guardar plan</button></div>
    <button class="link ${e.activa ? 'peligro' : ''}" data-a="platestado" data-p="${esc(e.id)}|${e.activa ? 0 : 1}">${e.activa ? 'Suspender esta empresa (nadie podrá entrar, no se borra nada)' : 'Reactivar esta empresa'}</button>`);
}
function formEmpresa() {
  abrir(`<h2>Nueva empresa</h2>${campo({id:'m_nombre',l:'Nombre de la empresa',r:1,ej:'Lácteos del Valle S.A.S.'})}
    <div class="row">${campo({id:'m_nit',l:'NIT',ej:'900123456-7'})}${campo({id:'m_moneda',l:'Moneda',ej:'COP',x:'maxlength="3"'}, 'COP')}</div>
    ${campo({id:'m_tipo',l:'Tipo de negocio',t:'sel',o:()=>S.plantillas.map(p => [p.id, p.nombre]),r:1,ej:'Alimentos',ay:'Cargamos categorías, unidades y bodegas sugeridas. Luego puedes editarlo todo.'}, 'manufactura')}
    <h2 style="margin-top:16px">Tus datos en tu Google Sheets (recomendado)</h2><div class="sub">Tu información se guarda en una hoja de cálculo que es tuya, en la cuenta de Google de tu empresa. Si prefieres hacerlo después, déjalo vacío: lo puedes conectar en Configuración → Mis datos en Google.</div>
    ${pasosHoja()}${campo({id:'m_gmail',l:'Correo de Google de la empresa',ej:'contabilidad@miempresa.com'})}${campo({id:'m_hoja',l:'Enlace de tu hoja de Google',ej:'https://docs.google.com/spreadsheets/d/…'})}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="empcrear">Crear empresa</button></div>`);
}
function thumb(ent, r) {
  const ex = parseExtra(r), d = defsDe(ent).find(c => c.tipo === 'imagen' && ex[c.clave]);
  return d ? `<img class="th" loading="lazy" alt="" src="${urlImg(ex[d.clave], 120)}">` : '';
}
/** Quién puede crear o editar cada catálogo. */
const puedeEditarEnt = ent => ent === 'productos' ? can('productos_editar') : (ent === 'proveedores' || ent === 'clientes') ? can('terceros_editar') : adm();
function lista(arr, ent, vacio) {
  return arr.length ? arr.map(r => `<button class="item ${on(r) ? '' : 'off'}" data-a="editar" data-p="${ent}|${r.id}"><span class="fl">${thumb(ent, r)}<span><b>${esc(ENT[ent].ti(r))}</b>
    <div class="sub">${esc(ENT[ent].su(r))}${on(r) ? '' : ' · Inactivo'}</div></span></span><span class="sub">${puedeEditarEnt(ent) ? 'Editar' : ''}</span></button>`).join('') : `<div class="empty">${vacio}</div>`;
}
/** Explica qué es una categoría y dónde se crean las bodegas (según lo que ya existe). */
function ayudaCategorias() {
  const hayBod = (S.d.bodegas || []).some(b => on(b) && !['EN_TERCEROS', 'TRANSITO'].includes(b.finalidad)), hayProd = (S.d.productos || []).some(on), puedeBod = navTabs().some(t => t[0] === 'bodegas');
  return `<div class="ia"><b>¿Para qué sirven las categorías?</b>
    <small class="ej">Son grupos de productos. Ej.: «Materias primas», «Producto terminado», «Insumos». Cada producto pertenece a una categoría, y cada <b>bodega</b> (el lugar físico donde guardas) solo recibe las categorías que le asignes.</small>
    <small class="ej"><b>Orden:</b> 1) categorías (aquí) → 2) productos → 3) bodegas. ${hayBod ? 'Tus bodegas están en la pestaña «Bodegas».' : puedeBod ? 'Ya puedes crear tus bodegas en la pestaña «Bodegas» de abajo.' : hayProd ? 'Sigue con el paso que te indica «Inicio».' : 'Las bodegas aparecerán en el menú de abajo cuando termines de crear tus productos: «Inicio» te dice cuándo.'}</small></div>`;
}
function listaProd() {
  const q = ($('#q') || {}).value ? $('#q').value.toLowerCase() : '';
  return lista((S.d.productos || []).filter(p => !q || [p.nombre, p.sku, p.codigo_barras, nom('categorias', p.categoria_id), nom('categorias', p.subcategoria_id)].join(' ').toLowerCase().includes(q)), 'productos', 'Aún no hay productos. Toca + para crear el primero.');
}
const vProd = () => `<div class="codbox" style="margin-top:10px"><input id="q" type="search" placeholder="Buscar por nombre, código o categoría. Ej.: leche"><button type="button" class="btn mini" data-a="bcbuscar" aria-label="Escanear con la cámara">📷</button></div><div id="lista">${listaProd()}</div>`;
/** Sugerencia de categorías o bodegas para el tipo de negocio: la empresa decide si la usa, elige cuáles o empieza desde cero. */
function cajaSugerencia(que) {
  if (!adm()) return '';
  if (S.plant === undefined) { S.plant = null; api('plantilla.ver').then(r => { S.plant = r; render(); }).catch(() => { S.plant = { categorias: [], bodegas: [] }; }); return ''; }
  const P = S.plant; if (!P) return '';
  const L = (P[que] || []).filter(x => !x.existe); if (!L.length) return '';
  if (que === 'bodegas' && !(S.d.categorias || []).some(on)) return '';
  const det = x => que === 'categorias' ? ' · guarda ' + esc(tiposTxt((x.tipos || []).join(','))) : ' · ' + esc(FINS[x.finalidad] || '') + ' · acepta ' + (x.categorias[0] === '*' ? 'todas las categorías' : esc(x.categorias.join(', ')));
  return `<div class="ia"><b>Sugerencia para tu tipo de negocio (${esc(P.nombre)})</b>
    <small class="ej">${que === 'categorias' ? 'Categorías' : 'Bodegas'} que suelen usar los negocios como el tuyo. Tú decides: úsalas, elige cuáles o empieza desde cero.</small>
    ${L.map(x => `<div class="sub" style="margin-top:4px">• <b>${esc(x.nombre)}</b>${det(x)}</div>`).join('')}
    <div class="btns"><button class="btn mini pri" data-a="plantusar" data-p="${que}">Usar estas sugerencias</button><button class="btn mini" data-a="plantelegir" data-p="${que}">Elegir cuáles</button></div>
    <small class="ej">Para empezar desde cero, créalas tú con el botón +. Todo se puede editar o eliminar después.</small></div>`;
}
/** Cada lista vive dentro de su entidad: categorías y unidades en Productos, proveedores en Compras, clientes y puntos de venta en Ventas. */
const EMB = { productos: ['categorias', 'unidades'], compras: ['proveedores'], ventas: ['clientes', 'puntos_venta'] };
const embDe = tab => (EMB[tab] || []).filter(k => (k !== 'puntos_venta' || usaPV()) && (adm() || ((k === 'proveedores' || k === 'clientes') && can('terceros_editar'))));
const embActivo = tab => { const E = embDe(tab), c = (S.emb || {})[tab]; return E.includes(c) ? c : ''; };
function vEntLista(k) {
  return (k === 'categorias' ? cajaSugerencia('categorias') : '') + `<div class="sub" style="margin-top:8px">${esc(SUBDESC[k])}</div>${k === 'categorias' ? ayudaCategorias() : ''}${lista(ordenCats(k), k, 'Nada por aquí todavía. Toca + para agregar.')}`;
}
function conListas(tab, etiqueta, main) {
  const E = embDe(tab); if (!E.length) return main();
  const cur = embActivo(tab); S.sub = cur;
  return `<div class="chips"><button class="chip ${cur ? '' : 'on'}" data-a="emb" data-p="${tab}|">${etiqueta}</button>${E.map(k => `<button class="chip ${cur === k ? 'on' : ''}" data-a="emb" data-p="${tab}|${k}">${ENT[k].t}</button>`).join('')}</div>` + (cur ? vEntLista(cur) : main());
}
function vBod() {
  const L = S.d.bodegas || [];
  return cajaSugerencia('bodegas') + L.map(b => `<button class="item ${on(b) ? '' : 'off'}" data-a="${['EN_TERCEROS', 'TRANSITO'].includes(b.finalidad) ? 'bodinfo' : 'editarbod'}" data-p="${esc(b.id)}"><span><b>${esc(b.nombre)}</b><div><span class="tag f">${esc(FINS[b.finalidad] || b.finalidad)}</span>${on(b) ? '' : '<span class="tag">Inactiva</span>'}</div>
    ${b.responsable_id ? `<div class="sub">Responsable: ${esc(quien(b.responsable_id))}</div>` : ''}
    <div>${b.categorias.map(c => `<span class="tag">${esc(nom('categorias', c))}</span>`).join('')}</div></span><span class="sub">${adm() && !['EN_TERCEROS', 'TRANSITO'].includes(b.finalidad) ? 'Editar' : ''}</span></button>`).join('') || '<div class="empty">Aún no hay bodegas. Toca + para crear la primera.</div>';
}
const vEq = () => (avance().equipo ? '' : '<div class="ia"><b>Aún no has invitado a nadie</b><small class="ej">Antes de agregar personas crea los roles que necesite tu empresa en «Roles y permisos». Luego toca + para invitar a alguien y elegir su rol.</small></div>') + (S.d.equipo || []).map(m => `<button class="item ${m.activo ? '' : 'off'}" data-a="eqedit" data-p="${esc(m.id)}"><span><b>${esc(m.nombre)}</b><div class="sub">${esc(m.email)}</div></span><span class="tag f">${esc(rolNombre(m.rol))}</span></button>`).join('');
function vCampos() {
  const L = S.d.campos || [];
  const intro = '<div class="sub">Agrega a cada sección los datos que tu empresa necesita, por ejemplo el color de un producto o su foto. Aparecen en el formulario de esa sección.</div>';
  if (!L.length) return intro + '<div class="empty">Aún no tienes campos propios. Toca + para crear el primero.</div>';
  return intro + Object.entries(ENTS_PERS).map(([k, n]) => {
    const c = L.filter(x => x.entidad === k);
    return c.length ? `<h2 style="margin-top:18px">${n}</h2>` + c.map(x => `<button class="item ${x.activo ? '' : 'off'}" data-a="campoedit" data-p="${esc(x.id)}"><span><b>${esc(x.etiqueta)}</b>
      <div class="sub">${esc(TIPOS_CAMPO[x.tipo])}${x.requerido ? ' · Obligatorio' : ''}${x.activo ? '' : ' · Inactivo'}</div></span><span class="sub">Editar</span></button>`).join('') : '';
  }).join('');
}
function vFunc() {
  const c = S.d.config || {};
  return `<h2 style="margin-top:12px">${esc(S.emp.nombre)}</h2><div class="sub">${esc(rolNombre(S.emp.rol))} · ${esc(S.usuario.email)}</div>
    ${adm() ? `<h2 style="margin-top:20px">Logo de tu empresa</h2><small class="ej">Aparece junto al nombre de tu empresa en la app y en tus documentos, en tamaño pequeño; la marca ALOTAR siempre va en primer plano. Usa una imagen cuadrada o apaisada (PNG o JPG).</small>
      <div class="logo-fila">${S.logo ? `<img class="logo-prev" src="${esc(S.logo)}" alt="Logo de ${esc(S.emp.nombre)}">` : '<div class="sub">Aún no has subido un logo.</div>'}
      <label class="btn mini" style="cursor:pointer">${S.logo ? 'Cambiar logo' : 'Subir logo'}<input type="file" accept="image/png,image/jpeg,image/webp" data-logo="1" hidden></label>${S.logo ? '<button class="link peligro" data-a="logoquitar">Quitar</button>' : ''}</div>` : ''}
    <h2 style="margin-top:20px">Cómo trabaja esta empresa</h2>
    ${Object.keys(CFG).filter(k => cfgVisible(k, c)).map(k => `<div class="sw"><span><b>${esc(CFG[k][0])}</b><small class="ej">${esc(CFG[k][1])}</small></span><input type="checkbox" data-cfg="${k}" ${c[k] === 'true' || (k === 'formula_exige_stock' && c[k] === undefined) ? 'checked' : ''} ${adm() ? '' : 'disabled'}></div>`).join('')}
    <div class="sw"><span><b>Salida de lotes</b><small class="ej">FIFO saca primero lo que entró primero. FEFO saca primero lo que vence primero (ideal para alimentos y medicinas).</small></span>
    <select data-cfg="metodo_salida" style="width:auto" ${adm() ? '' : 'disabled'}>${opc([['FIFO','FIFO'],['FEFO','FEFO']], c.metodo_salida)}</select></div>
    ${usaFormulas() && adm() ? `<h2 style="margin-top:20px">Fórmulas de pacientes</h2>
      ${campo({ id:'cf_cats', l:'Categorías de pacientes', ej:'Adulto, Niño, Adulto mayor', ay:'Separadas por coma. Se usan para sugerir la dosis y la cantidad de cada producto según el paciente.' }, catsPac().join(', '))}
      <div class="btns"><button class="btn" data-a="cfgtxt" data-p="categorias_paciente|cf_cats">Guardar categorías</button></div>
      ${campo({ id:'cf_vig', l:'Vigencia de una fórmula (días)', t:'num', ej:'30', ay:'Pasado este tiempo la fórmula ya no se puede dispensar.' }, c.formula_vigencia_dias || 30)}
      <div class="btns"><button class="btn" data-a="cfgtxt" data-p="formula_vigencia_dias|cf_vig">Guardar vigencia</button></div>` : ''}
    <div class="btns"><button class="btn" data-a="cambiaremp">Cambiar de empresa</button><button class="btn" data-a="salir">Cerrar sesión</button></div>`;
}
/** Persona que tiene la sesión abierta: siempre visible arriba; al tocarla se abre «Mi cuenta». */
/** Franja con el estado de la prueba / plan. */
function bannerPlan() {
  const P = S.plan; if (!P) return '';
  const ir = adm() ? ' data-a="irplan" role="button" tabindex="0"' : '';
  if (P.estado === 'VENCIDA') return `<div class="plan v"${ir}><b>${P.alguna_vez_pago ? 'Tu plan venció' : 'Terminó tu prueba gratuita'}</b> · solo puedes consultar. ${adm() ? 'Toca para activar el plan.' : 'Pídele al administrador que active el plan.'}</div>`;
  if (P.estado === 'DEMO') return `<div class="plan${P.dias <= 7 ? ' a' : ''}"${ir}>Versión de prueba · te ${P.dias === 1 ? 'queda 1 día' : 'quedan ' + P.dias + ' días'}${adm() ? ' · <u>Activar plan</u>' : ''}</div>`;
  if (P.estado === 'PAGADA' && P.dias <= 7) return `<div class="plan a"${ir}>Tu plan vence ${P.dias === 0 ? 'hoy' : 'en ' + P.dias + (P.dias === 1 ? ' día' : ' días')}${adm() ? ' · <u>Renovar</u>' : ''}</div>`;
  return '';
}
/** Botón redondo con las iniciales de quien tiene la sesión (abre «Mi cuenta»); reemplaza la píldora larga fuera de Inicio. */
const esInicio = () => S.tab === 'hoy' || S.tab === 'inicio';
function avatarBtn() {
  const n = (S.usuario && (S.usuario.nombre || S.usuario.email)) || '', ini = n.trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase() || '?';
  return `<button class="rf av" data-a="yo" aria-label="Mi cuenta: ${esc(n)}" title="${esc(n)} · ${esc(rolNombre(S.emp.rol))}">${esc(ini)}</button>`;
}
/** El aviso del plan solo ocupa espacio en todas las pantallas cuando es urgente (vencido o a punto de vencer). */
function planUrgente() { const P = S.plan; return !!P && (P.estado === 'VENCIDA' || ((P.estado === 'DEMO' || P.estado === 'PAGADA') && P.dias <= 7)); }
function quienSoy() {
  const n = (S.usuario && (S.usuario.nombre || S.usuario.email)) || '', ini = n.trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase() || '?', id = S.usuario && S.usuario.id;
  // Bodegas y puntos de venta de los que esta persona es responsable
  const bods = (S.d.bodegas || []).filter(b => b.responsable_id === id && on(b)).map(b => b.nombre), pvs = (S.d.puntos_venta || []).filter(p => p.responsable_id === id && on(p)).map(p => p.nombre);
  const resp = [bods.length ? (bods.length > 1 ? 'Bodegas: ' : 'Bodega: ') + bods.join(', ') : '', pvs.length ? (pvs.length > 1 ? 'Puntos de venta: ' : 'Punto de venta: ') + pvs.join(', ') : ''].filter(Boolean).join(' · ')
    || (!adm() && can('solo_mis_bodegas') ? 'Sin bodega asignada' : '');
  return `<button class="yo" data-a="yo" title="${esc(n)} · ${esc(rolNombre(S.emp.rol))}${resp ? ' · ' + esc(resp) : ''}" aria-label="Sesión de ${esc(n)}"><span class="av">${esc(ini)}</span><span class="yt"><span><b>${esc(n)}</b><small>&nbsp;· ${esc(rolNombre(S.emp.rol))}</small></span>${resp ? `<small class="rs">${esc(resp)}</small>` : ''}</span></button>`;
}
/* ===== Plan y pago (solo administrador) ===== */
const ESTPLAN = { DEMO: 'Versión de prueba', PAGADA: 'Plan activo', VENCIDA: 'Vencido' };
/** Tarjeta de un plan del catálogo (la ve la empresa y el dueño del servicio). */
function tarjetaPlan(x, mods, actual) {
  const un = { usuarios: 'usuario', productos: 'producto', bodegas: 'bodega', 'puntos de venta': 'punto de venta' };
  const lim = (n, t) => n ? n + ' ' + (n === 1 ? un[t] : t) : t + ' sin límite';
  return `<div class="ia plancard${actual ? ' actual' : ''}"><b>${esc(x.nombre)}${actual ? ' · tu plan' : ''}</b>
    <div class="sub">${x.valor > 0 ? '<b>' + esc(dinero(x.valor, (S.emp || {}).moneda)) + '</b> cada ' + x.dias + ' días' : 'Consulta el valor con el proveedor'}</div>
    ${x.descripcion ? `<small class="ej">${esc(x.descripcion)}</small>` : ''}
    <small class="ej">${esc([lim(x.limite_usuarios, 'usuarios'), lim(x.limite_productos, 'productos'), lim(x.limite_bodegas, 'bodegas'), lim(x.limite_pv, 'puntos de venta')].join(' · '))}</small>
    <div class="mods">${mods.map(m => `<span class="${x.modulos.includes(m.id) ? 'si' : 'no'}">${x.modulos.includes(m.id) ? '✓' : '—'} ${esc(m.n)}</span>`).join('')}</div></div>`;
}
function vPlan() {
  const P = S.plan; if (!P) return '<div class="empty">Cargando…</div>';
  if (!S.planes) { api('planes.listar').then(x => { S.planes = x; render(); }).catch(e => toast(e.message, true)); return '<div class="empty">Cargando…</div>'; }
  const pg = P.pago || {}, f = x => fechaDia(x).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  const tit = P.estado === 'DEMO' ? `Tu prueba gratuita termina el ${f(P.hasta)}` : P.estado === 'PAGADA' ? `Tu plan está activo hasta el ${f(P.hasta)}` : `${P.alguna_vez_pago ? 'Tu plan venció' : 'Tu prueba terminó'} el ${f(P.hasta)}`;
  const pend = (P.pagos || []).some(x => x.estado === 'REPORTADO');
  return `<div class="ia"><b>${esc(ESTPLAN[P.estado])} · ${P.dias} ${P.dias === 1 ? 'día' : 'días'}</b><small class="ej">${esc(tit)}.${P.estado === 'VENCIDA' ? ' Mientras tanto puedes consultar todo lo que ya registraste; no se borra nada.' : ' Cada empresa tiene su propio plan.'}</small></div>
    ${P.plan_nombre && P.uso ? `<div class="sub" style="margin-top:8px">Uso de tu plan «${esc(P.plan_nombre)}»: ${[['usuarios', 'usuarios'], ['productos', 'productos'], ['bodegas', 'bodegas'], ['pv', 'puntos de venta']].map(([k, t]) => P.limites[k] ? P.uso[k] + '/' + P.limites[k] + ' ' + t : P.uso[k] + ' ' + t).join(' · ')}</div>` : ''}
    <h2 style="margin-top:14px">Planes disponibles</h2><div class="sub">Elige el que mejor se ajuste a la complejidad de tu inventario. Puedes cambiar de plan cuando lo necesites.</div>
    ${S.planes.planes.map(x => tarjetaPlan(x, S.planes.modulos, x.id === P.plan_id)).join('') || '<div class="empty">Aún no hay planes publicados.</div>'}
    <h2 style="margin-top:14px">Cómo pagar</h2>
    ${pg.valor > 0 ? `<div class="ia"><b>Valor a pagar: ${esc(dinero(pg.valor, pg.moneda))}</b><small class="ej">Cubre ${pg.dias || 30} días de uso del sistema para esta empresa.</small></div>` : pg.precio ? `<div class="sub"><b>${esc(pg.precio)}</b> por empresa.</div>` : ''}
    ${pg.instrucciones ? `<div class="sub" style="white-space:pre-line;margin-top:6px">${esc(pg.instrucciones)}</div>` : '<div class="sub">Pide al proveedor del servicio los datos de pago' + (pg.contacto ? ': ' + esc(pg.contacto) : '') + '.</div>'}
    ${pg.url ? `<div class="btns"><a class="btn pri" href="${esc(pg.url)}" target="_blank" rel="noopener">Ir a pagar</a></div>` : ''}
    <div class="sub" style="margin-top:6px">Cada pago suma ${pg.dias || 30} días y se agrega al tiempo que ya te quede.</div>
    <h2 style="margin-top:14px">Ya pagué</h2>
    ${pend ? '<div class="sub">Tu aviso de pago está en revisión. Te activaremos en cuanto lo confirmemos.</div>' : `<div class="sub">Escribe la referencia de tu pago para que lo confirmemos.</div>
      ${S.planes.planes.length ? campo({ id: 'pg_plan', l: 'Plan que pagas', t: 'sel', r: 1, o: () => S.planes.planes.map(x => [x.id, x.nombre + (x.valor > 0 ? ' · ' + dinero(x.valor, (S.emp || {}).moneda) : '')]) }, P.plan_id) : ''}
      ${campo({ id: 'pg_ref', l: 'Referencia del pago', r: 1, ej: 'Transferencia 123456' })}
      <label>Comprobante de pago (foto o PDF)<input type="file" id="pg_file" accept="image/*,application/pdf" data-cmp="1">
        <small class="ej" id="pg_fileok">${S.cmp ? '✓ Adjuntado: ' + esc(S.cmp.nombre) : 'Opcional, pero acelera la activación. Máximo 3 MB.'}</small></label>
      ${campo({ id: 'pg_nota', l: 'Nota (opcional)', ej: 'Pagué desde la cuenta de la empresa' })}
      <div class="btns"><button class="btn pri" data-a="planaviso">Avisar mi pago</button></div>`}
    ${(P.pagos || []).length ? `<h2 style="margin-top:14px">Historial</h2>${P.pagos.map(x => `<div class="item"><span><b>${esc(x.estado === 'CONFIRMADO' ? 'Pago confirmado' : x.estado === 'REPORTADO' ? 'En revisión' : 'Rechazado')}</b><div class="sub">${esc(x.referencia)}${x.plan ? ' · plan ' + esc(x.plan) : ''}${x.comprobante ? ' · 📎 con comprobante' : ''} · ${esc(fechaHora(x.creado_en))}${x.hasta ? ' · activo hasta ' + esc(fechaHora(x.hasta)) : ''}</div></span></div>`).join('')}` : ''}`;
}
/* ===== Vocabulario del negocio (solo administrador) ===== */
function vVocab() {
  const V = S.voc; if (!V) return '<div class="empty">Cargando…</div>';
  const fila = t => { const x = V.vocab[t.k] || { s: t.k, p: t.p, g: t.g };
    return `<div class="voc" data-k="${esc(t.k)}"><small class="ej">Estándar: ${esc(t.k)}</small>
      <div class="row2"><input data-vs value="${esc(x.s)}" maxlength="40" aria-label="Singular"><input data-vp value="${esc(x.p)}" maxlength="40" aria-label="Plural">
      <select data-vg aria-label="Género"><option value="m" ${x.g === 'm' ? 'selected' : ''}>el / un</option><option value="f" ${x.g === 'f' ? 'selected' : ''}>la / una</option></select></div></div>`; };
  return `<div data-nv><div class="sub">Cada negocio usa sus propias palabras. Aquí defines cómo se llama cada cosa en <b>todas</b> las pantallas, reportes y documentos de tu empresa. Ya cargamos el vocabulario sugerido para tu tipo de negocio; cámbialo si quieres.</div>
    <div class="row2 cab"><b>Singular</b><b>Plural</b><b>Género</b></div>${V.terminos.map(fila).join('')}
    <div class="btns"><button class="btn pri" data-a="vocguardar">Guardar vocabulario</button><button class="btn" data-a="vocreset">Volver al sugerido</button></div></div>`;
}
/* ===== Mis datos en Google Sheets (solo administrador) ===== */
function vAlmacen() {
  const A = S.alm;
  if (!A) { Promise.all([api('almacen.info'), api('almacen.servicio')]).then(([x, sv]) => { S.alm = x; S.servicioEmail = sv.email; render(); }).catch(e => toast(e.message, true)); return '<div class="empty">Cargando…</div>'; }
  if (A.modo === 'PROPIA') return `<div class="ia"><b>✓ Tus datos están en tu Google Sheets</b><small class="ej">Cuenta de Google de la empresa: ${esc(A.google_email)}. Todo lo que registras se guarda ahí, y los PDF en esa misma carpeta de tu Drive.</small>
      <div class="btns"><a class="btn mini" href="${esc(A.hoja_url)}" target="_blank" rel="noopener">Abrir mi Google Sheets</a></div></div>
    <div class="sub" style="margin-top:12px">Para que todo siga funcionando, mantén la hoja (o su carpeta) compartida como Editor con <b>${esc(A.servicio_email)}</b> y no edites ni borres sus pestañas a mano.</div>`;
  return `<div class="sub">Hoy tus datos están en la hoja central del servicio. Conéctalos a un Google Sheets tuyo, en la cuenta de Google de tu empresa, para que la información sea tuya y esté siempre en tu Drive.</div>
    <h2 style="margin-top:14px">Cómo conectarlo</h2>${pasosHoja()}
    ${campo({ id: 'g_email', l: 'Correo de Google de la empresa', r: 1, ej: 'contabilidad@miempresa.com', ay: 'Debe ser el dueño de la hoja.' })}
    ${campo({ id: 'g_url', l: 'Enlace de tu hoja de Google', r: 1, ej: 'https://docs.google.com/spreadsheets/d/…', ay: 'La hoja debe estar nueva y en blanco.' })}
    <div class="sub">Al conectar, copiamos a tu hoja los datos que ya tengas y los quitamos de la hoja central.</div>
    <div class="btns"><button class="btn pri" data-a="almconectar">Conectar mi Google Sheets</button></div>`;
}
/* ===== Roles y permisos (solo administrador): cada empresa crea los suyos; solo «Administrador» viene fijo ===== */
function vRoles() {
  const R = S.d.roles;
  if (!R) { api('roles.listar').then(x => { S.d.roles = x; render(); }).catch(e => toast(e.message, true)); return '<div class="empty">Cargando roles…</div>'; }
  const sel = S.rolSel === 'nuevo' ? null : (R.roles.find(r => r.id === S.rolSel) || null), nuevo = S.rolSel === 'nuevo' || (!sel && !R.roles.length), cat_ = R.catalogo.filter(c => c.grupo !== 'Fórmulas' || usaFormulas()), grupos = [...new Set(cat_.map(c => c.grupo))];
  const act = new Set(sel ? sel.permisos : (S.rolBase || [])), cuerpo = (sel || nuevo) ? `
    <h2 style="margin-top:14px">${sel ? esc(sel.nombre) : 'Nuevo rol'}</h2>
    ${campo({ id: 'r_nom', l: 'Nombre del rol', r: 1, ej: 'Jefe de bodega, Cajero, Operario de planta…', ay: 'Ponle el nombre que usa tu equipo.' }, sel ? sel.nombre : (S.rolNom || ''))}
    ${campo({ id: 'r_desc', l: 'Para qué sirve (opcional)', ej: 'Recibe mercancía y despacha pedidos' }, sel ? sel.descripcion : '')}
    <div class="sub" style="margin:8px 0 0">Marca lo que este rol puede ver y hacer. Lo que no marques, no lo verá.</div>
    ${grupos.map(g => `<h2 style="margin-top:16px">${esc(g)}</h2>${cat_.filter(c => c.grupo === g).map(c => `<div class="sw"><span><b>${esc(c.etiqueta)}</b>${c.ayuda ? `<small class="ej">${esc(c.ayuda)}</small>` : ''}</span><input type="checkbox" data-perm="${c.id}" ${act.has(c.id) ? 'checked' : ''}></div>`).join('')}`).join('')}
    <div class="btns">${sel ? `<button class="btn peligro" data-a="roleliminar" data-p="${esc(sel.id)}">Eliminar rol</button>` : ''}<button class="btn pri" data-a="rolguardar" data-p="${sel ? esc(sel.id) : ''}">${sel ? 'Guardar cambios' : 'Crear rol'}</button></div>
    ${sel && sel.miembros ? `<div class="sub">${sel.miembros} ${sel.miembros === 1 ? 'persona usa' : 'personas usan'} este rol. Para eliminarlo, cámbiales el rol primero.</div>` : ''}` : '';
  const sug = R.plantillas.filter(p => p.sugerido).sort((a, b) => (b.sugerido ? 1 : 0) - (a.sugerido ? 1 : 0));
  return `<div class="ia"><b>Los roles los defines tú</b><small class="ej">Solo «Administrador» viene fijo (puede todo). Crea los roles que tu empresa necesite y elige qué puede hacer cada uno. Cada persona del equipo tendrá uno de estos roles.</small></div>
    <div class="chips" style="margin-top:10px">${R.roles.map(r => `<button class="chip ${sel && sel.id === r.id ? 'on' : ''}" data-a="rolsel" data-p="${esc(r.id)}">${esc(r.nombre)}${r.miembros ? ' · ' + r.miembros : ''}</button>`).join('')}<button class="chip ${nuevo ? 'on' : ''}" data-a="rolsel" data-p="nuevo">＋ Nuevo rol</button></div>
    ${sug.length ? `<details style="margin-top:12px" ${R.roles.length ? '' : 'open'}><summary><b>Roles sugeridos</b> <span class="sub">(punto de partida, los puedes editar)</span></summary>${sug.map(p => `<button class="item" data-a="rolplant" data-p="${esc(p.id)}"><span><b>${esc(p.nombre)}${p.sugerido ? ' <span class="tag f">Para tu negocio</span>' : ''}</b><div class="sub">${esc(p.descripcion)}</div></span><span class="sub">＋ Agregar</span></button>`).join('')}</details>` : ''}
    ${cuerpo || (R.roles.length ? '<div class="empty">Toca un rol para ver o editar sus permisos.</div>' : '')}`;
}
const ROLES_PERM = ['BODEGUERO', 'PRODUCCION', 'VENDEDOR', 'PROFESIONAL', 'ASISTENTE', 'AUDITOR'];
function vAj() {
  if (!adm()) { S.aj = 'cuenta'; if (S.firma === undefined) { S.firma = null; api('firma.mia').then(r => { S.firma = r.imagen; render(); }).catch(() => {}); } }
  const A = avance(), subs = adm() ? [['func','Funcionamiento'], ['roles','Roles y permisos'], ['equipo','Equipo'], ...(modulo('google_propio') ? [['almacen','Mis datos en Google']] : []), ['plan','Plan y pago'], ...(basicoOk() ? [['vocab','Vocabulario']] : []), ['campos','Campos personalizados'], ['cuenta','Mi cuenta']] : [['cuenta','Mi cuenta']];
  if (!subs.some(x => x[0] === S.aj)) S.aj = subs[0][0];
  const body = { func: vFunc, equipo: vEq, roles: vRoles, almacen: vAlmacen, plan: vPlan, vocab: vVocab, campos: vCampos, cuenta: vCuenta }[S.aj]();
  return `<div class="chips">${subs.map(([k, l]) => `<button class="chip ${S.aj === k ? 'on' : ''}" data-a="aj" data-p="${k}">${l}</button>`).join('')}</div>` + body;
}
const LEGADO = { categorias: 'productos', unidades: 'productos', proveedores: 'compras', clientes: 'ventas', puntos_venta: 'ventas' };   // dónde vive ahora cada lista
const TABS = [['hoy','Inicio','Hoy en tu negocio','Lo que necesita tu atención y accesos rápidos.'],
  ['inicio','Inicio','Configuración inicial','Los pasos, en orden, para dejar tu empresa lista.'],
  ['inventario','Inventario','Inventario','Lo que tienes en cada bodega y sus movimientos.'],
  ['ventas','Ventas','Ventas','Tus puntos de venta, tus clientes y tus ventas, con devoluciones.'],
  ['compras','Compras','Compras','Tus proveedores, tus pedidos y la recepción de la mercancía en la bodega.'],
  ['produccion','Producción','Producción','Fabrica productos terminados con lo que tienes en bodega.'],
  ['productos','Productos','Productos','Lo que compras, fabricas o vendes, con sus categorías y unidades de medida.'],
  ['bodegas','Bodegas','Bodegas','Los lugares donde guardas el inventario y las categorías que acepta cada uno.'],
  ['ajustes','Configuración','Configuración de la empresa','Cómo funciona tu empresa, tus roles, tu equipo y tus campos propios.'],
  ['mas','Más','Más opciones','Productos, bodegas, configuración y la guía paso a paso.']];
const GRUPO_MAS = ['mas','productos','bodegas','ajustes','inicio'];
const operativo = () => !adm() || basicoOk();
const usaProd = () => (S.d.config || {}).usa_produccion === 'true';
const puedeComprar = () => can('compras_crear');
const puedeProducir = () => can('prod_crear');
const usaPV = () => (S.d.config || {}).usa_puntos_venta === 'true';
const usaFormulas = () => (S.d.config || {}).usa_formulas === 'true';
const navTabs = () => {
  if (!operativo()) { // configurando: cada pestaña aparece cuando llega su paso (o ya pasó)
    const P = pasos(), cur = P.findIndex(p => !p.ok), lim = cur < 0 ? P.length : cur, abre = id => { const i = P.findIndex(p => p.id === id); return i >= 0 && i <= lim; };
    return [['inicio','Inicio'], ...(abre('productos') ? [['productos','Productos']] : []), ...(abre('bodegas') ? [['bodegas','Bodegas']] : []), ...(abre('terceros') ? [['compras','Compras']] : []), ...(usaPV() && abre('pv') ? [['ventas','Ventas']] : []), ['ajustes','Configuración']];
  }
  const t = [['hoy', 'Inicio']];
  const A = avance();
  if (invChips().length && A.productos) t.push(['inventario', 'Inventario']);
  if ((usaPV() && can('ventas_ver')) || (usaFormulas() && can('formulas_ver'))) t.push(['ventas', usaPV() && can('ventas_ver') ? 'Ventas' : 'Fórmulas']);
  if (can('compras_ver')) t.push(['compras', 'Compras']);
  if (usaProd() && can('prod_ver') && (A.recetas || A.prod)) t.push(['produccion', 'Producción']);
  t.push(['mas', 'Más']);
  return t;
};
/** Secciones de Inventario que este rol puede abrir. */
const invChips = () => { const A = avance(); return [['ex', 'Existencias', can('inv_ver')], ['bod', 'Bodegas', can('inv_ver')], ['mov', 'Movimientos', can('mov_ver') && A.movs], ['tr', 'Traslados', can('tras_ver') && (A.traslados || (A.bodegas > 1 && A.stock))], ['aj', 'Ajustes', can('aj_ver') && (A.ajustes || A.stock)], ['doc', 'Documentos', can('doc_ver') && A.movs], ['rep', 'Reportes', can('rep_ver') && A.movs], ['ter', 'En terceros', usaProd() && can('prod_ver') && A.maquila]].filter(c => c[2]).map(c => [c[0], c[1]]); };
const primeraTab = () => {
  if (adm() && !basicoOk()) return 'inicio';
  const hay = k => navTabs().some(t => t[0] === k);
  if (adm()) return 'hoy';
  if (can('prod_ver') && can('prod_crear') && !can('ventas_crear') && hay('produccion')) return 'produccion';   // quien fabrica empieza en Producción
  if ((can('formulas_emitir') || can('formulas_crear') || (can('ventas_crear') && !can('compras_crear') && usaPV())) && hay('ventas')) return 'ventas';   // quien vende o formula empieza en Ventas
  return 'hoy';
};
const puedeCargar = () => can('inv_inicial') && (S.d.config || {}).inv_inicial_cerrado !== 'true';
function vMas() {
  const it = [[adm() || canAny('inv_ver', 'productos_editar', 'compras_crear', 'prod_crear', 'ventas_crear', 'aj_crear'), 'productos', 'Productos', 'Lo que compras, fabricas o vendes, con sus categorías y unidades'],
    [adm() || can('inv_ver'), 'bodegas', 'Bodegas', 'Dónde guardas el inventario'],
    [true, 'ajustes', adm() ? 'Configuración' : 'Mi cuenta', adm() ? 'Funcionamiento, roles, equipo y campos propios' : 'Tu firma, tu sesión y cómo instalar la app'],
    [adm(), 'inicio', 'Configuración inicial', 'Guía paso a paso']].filter(x => x[0]).map(x => x.slice(1));
  return it.map(([k, t, d]) => `<button class="item" data-a="tab" data-p="${k}"><span><b>${t}</b><div class="sub">${d}</div></span><span class="sub">›</span></button>`).join('') + '<div class="btns"><button class="btn" data-a="salir">Cerrar sesión</button></div>';
}
/** Franja que acompaña al usuario cuando salió de la configuración a hacer un paso: dónde va y cómo volver. */
function franjaPaso() {
  if (!adm() || !S.pasoActivo || S.tab === 'inicio') return '';
  const P = pasos(), i = P.findIndex(p => p.id === S.pasoActivo); if (i < 0) return '';
  const hecho = P[i].ok, sig = P.find(p => !p.ok);
  return `<div class="ia franja"><b>${hecho ? '✓ ¡Paso completado!' : 'Paso ' + (i + 1) + ' de ' + P.length + ': ' + esc(P[i].t)}</b>
    <small class="ej">${hecho ? (sig ? 'Sigue: ' + esc(sig.t) : 'Ya no quedan pasos pendientes.') : esc(P[i].d)}</small>
    <div class="btns"><button class="btn mini ${hecho ? 'pri' : ''}" data-a="tab" data-p="inicio">${hecho && sig ? 'Continuar con el siguiente paso' : 'Volver a la configuración'}</button></div></div>`;
}
/** Tarjeta de Inicio mientras la configuración no esté terminada. */
function cardConfig() {
  const P = pasos(), sig = P.find(p => !p.ok); if (!sig) return '';
  const h = P.filter(p => p.ok).length, pct = Math.round(100 * h / P.length);
  return `<button class="cfgbar" data-a="tab" data-p="inicio"><span class="cfgtxt"><b>Configuración ${h}/${P.length}</b><small>Siguiente: ${esc(sig.t)}</small></span><span class="cfgir">Continuar ›</span><i class="cfgpb"><i style="width:${pct}%"></i></i></button>`;
}
const ICO_NAV = { inicio:'🧭', hoy:'🏠', inventario:'📦', ventas:'🛒', compras:'📥', produccion:'🏭', mas:'☰', bodegas:'🏬', productos:'🏷️', ajustes:'⚙️' };
function vShell() {
  const nav = navTabs(); let T = TABS.find(t => t[0] === S.tab) || TABS.find(t => t[0] === nav[0][0]);
  if (T[0] === 'ventas' && !(usaPV() && can('ventas_ver'))) T = ['ventas', 'Fórmulas', 'Fórmulas', 'Las fórmulas de tus pacientes y cuánto falta por dispensar.'];
  const body = { inicio: vInicio, hoy: vHoy, inventario: vInv, ventas: vVentas, compras: () => conListas('compras', 'Compras', vCompras), produccion: vProduccion, productos: () => conListas('productos', 'Productos', vProd), bodegas: vBod, ajustes: vAj, mas: vMas }[T[0]]();
  const fab = (T[0] === 'productos' && (embActivo('productos') ? puedeEditarEnt(embActivo('productos')) : can('productos_editar'))) || (adm() && (T[0] === 'bodegas' || (T[0] === 'ajustes' && !['func', 'roles', 'cuenta', 'almacen', 'vocab', 'plan'].includes(S.aj)))) || (T[0] === 'inventario' && (S.inv === 'bod' ? adm() : fabInv())) || (T[0] === 'ventas' && (embActivo('ventas') ? puedeEditarEnt(embActivo('ventas')) : S.vsub === 'formulas' ? can('formulas_crear') : puedeVender())) || (T[0] === 'compras' && (embActivo('compras') ? puedeEditarEnt(embActivo('compras')) : puedeComprar())) || (T[0] === 'produccion' && puedeProducir());
  const activo = k => operativo() && k === 'mas' ? GRUPO_MAS.includes(T[0]) : T[0] === k;
  const entra = S._ut !== S.tab; S._ut = S.tab;
  return `<div class="app"><header><div class="top"><img class="marca-hd" src="alotar-marca.png" alt="ALOTAR Inventory System" width="46" height="46"><div class="tit"><h1>${esc(T[2])}</h1><div class="sub">${S.logo ? `<img class="elogo" src="${esc(S.logo)}" alt="">` : ''}${esc(S.emp.nombre)}<span class="desc"> · ${esc(T[3])}</span></div></div><span class="rfs">${esInicio() ? '' : avatarBtn()}<button class="rf camp" data-a="campana" aria-label="Avisos${nSin() ? ' (' + nSin() + ' sin leer)' : ''}" title="Avisos">🔔${nSin() ? `<i class="pt">${nSin() > 9 ? '9+' : nSin()}</i>` : ''}</button><button class="rf" data-a="refrescar" aria-label="Actualizar datos" title="Actualizar datos">↻</button></span></div>${esInicio() || planUrgente() ? `<div class="meta">${esInicio() ? quienSoy() : ''}${bannerPlan()}</div>` : ''}</header><main class="${entra ? 'ent' : ''}">${franjaPaso()}${body}</main></div>
    ${fab && !planVencido() ? '<button class="fab" data-a="nuevo" aria-label="Nuevo">+</button>' : ''}
    <nav>${nav.map(([k, l]) => `<button data-a="tab" data-p="${k}" class="${activo(k) ? 'on' : ''}"><span class="ni" aria-hidden="true">${l === 'Fórmulas' ? '💊' : ICO_NAV[k] || '•'}</span><span>${l}</span></button>`).join('')}</nav>`;
}

/* ===== Vocabulario por tipo de negocio (se aplica a etiquetas, títulos, botones y ayudas; no a tus datos) ===== */
/** Crea la función que reemplaza los términos estándar por los de la empresa, cuidando artículos y género
 *  ("el producto" → "la receta", "del producto" → "de la despensa"). vocab: término → {s,p,g}. MISMO código en el frontend. */
function vocabCrear(terminos, vocab) {
  const mapa = {}, formas = [];
  terminos.forEach(t => {
    const v = vocab[t.k]; if (!v) return;
    [[t.k, v.s], [t.p, v.p]].forEach(([f, dest]) => {
      if (!dest || (f.toLowerCase() === dest.toLowerCase() && v.g === t.g)) return;
      mapa[f.toLowerCase()] = { d: dest, g: v.g, gc: t.g }; formas.push(f);
    });
  });
  if (!formas.length) return x => x;
  formas.sort((a, b) => b.length - a.length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const DET = 'de la|del|a la|al|la|el|los|las|unos|unas|una|un|estos|estas|este|esta|esos|esas|ese|esa|nuevos|nuevas|nuevo|nueva|ningún|ninguna|algún|alguna|otros|otras|otro|otra|todos|todas|cada';
  const re = new RegExp('(?<![\\p{L}\\d])(?:(' + DET + ')\\s+)?(' + formas.map(esc).join('|') + ')(?![\\p{L}\\d])', 'giu');
  const aF = { 'el':'la','del':'de la','al':'a la','los':'las','un':'una','unos':'unas','este':'esta','estos':'estas','ese':'esa','esos':'esas',
    'nuevo':'nueva','nuevos':'nuevas','ningún':'ninguna','algún':'alguna','otro':'otra','otros':'otras','todos':'todas' };
  const aM = {}; Object.keys(aF).forEach(k => { aM[aF[k]] = k; });
  const may = (orig, s) => /^\p{Lu}/u.test(orig) ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  return texto => String(texto).replace(re, (m, det, nombre) => {
    const x = mapa[nombre.toLowerCase()]; if (!x) return m;
    let d = x.d;
    if (nombre.length > 1 && nombre === nombre.toUpperCase() && /\p{L}/u.test(nombre)) d = d.toUpperCase(); else d = may(nombre, d);
    if (!det) return d;
    let dt = det;
    if (x.g !== x.gc) { const l = det.toLowerCase(), n = x.g === 'f' ? aF[l] : aM[l]; if (n) dt = may(det, n); }
    return dt + ' ' + d;
  });
}

let VT = x => x, VOCAB_ON = false;
/** Elementos donde hay textos de la interfaz (no datos escritos por el usuario como nombres de productos). */
const VOC_TAGS = /^(LABEL|BUTTON|H[1-4]|TH|LEGEND|SMALL|SUMMARY|A|OPTION)$/;
const VOC_SEL = '.sub,.ej,.empty,.ay,.chip,nav,header .top,.btns,.sw,.pasos-h,#toast,.ia,.tit,.kpi,.lbl';
function vocabNodo(n) {
  if (!VOCAB_ON || !n) return;
  if (n.nodeType === 3) { // texto
    const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT)$/.test(p.tagName) || p.closest('[data-nv]')) return;
    if (p.tagName === 'OPTION' ? p.value !== '' : !(VOC_TAGS.test(p.tagName) || p.closest(VOC_SEL))) return;
    const v = VT(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return;
  }
  if (n.nodeType !== 1 || n.closest('[data-nv]')) return;
  if (n.matches('[placeholder],[title],[aria-label]')) vocabAttr(n);
  n.querySelectorAll('[placeholder],[title],[aria-label]').forEach(vocabAttr);
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); const ts = []; while (w.nextNode()) ts.push(w.currentNode); ts.forEach(vocabNodo);
}
function vocabAttr(e) { if (e.closest('[data-nv]')) return; ['placeholder', 'title', 'aria-label'].forEach(a => { const v = e.getAttribute(a); if (v) { const t = VT(v); if (t !== v) e.setAttribute(a, t); } }); }
/** Carga el vocabulario de la empresa y vuelve a traducir la pantalla. */
function vocabIniciar(x) {
  VT = x && x.terminos ? vocabCrear(x.terminos, x.vocab || {}) : (y => y); VOCAB_ON = !!(x && x.terminos);
  if (!vocabIniciar.obs) { vocabIniciar.obs = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(vocabNodo))); vocabIniciar.obs.observe(document.body, { childList: true, subtree: true }); }
  vocabNodo(document.body);
}
/** Traduce un texto suelto (mensajes, confirmaciones). */
const vt = t => VT(t);

function render() {
  $('#app').innerHTML = !S.api ? vSetup() : !S.token ? vAuth() : !S.emp ? vEmpresas() : vShell();
  // filas de opciones (chips): en el celular se deslizan de lado; se centra la activa y se avisa con un degradado si hay más
  document.querySelectorAll('.chips').forEach(c => { const a = c.querySelector('.chip.on'); c.classList.toggle('sc', c.scrollWidth > c.clientWidth + 4); if (a && c.scrollWidth > c.clientWidth) c.scrollLeft = Math.max(0, a.offsetLeft - (c.clientWidth - a.offsetWidth) / 2); });
  if ($('#fcv')) iniciarFirma();
}

/* ===== Asistente inteligente (IA) en los formularios ===== */
const EJIA = { productos:'Leche entera de 1 litro, categoría lácteos, me cuesta 2800 y la vendo a 3500', categorias:'Una categoría para los medicamentos de venta libre',
  unidades:'La unidad para medir telas por metros', proveedores:'Distribuidora La Sabana, NIT 900123456-7, contacto María Rodríguez, teléfono 3001234567',
  clientes:'Supermercado El Ahorro de Medellín, compras@elahorro.com', bodegas:'Un cuarto frío para guardar lácteos y carnes',
  campos:'Quiero guardar el color del empaque en los productos, con opciones rojo, azul y verde' };
const subsTodas = () => (S.d.categorias || []).filter(c => on(c) && c.padre_id).map(c => [c.id, nom('categorias', c.padre_id) + ' › ' + c.nombre]);
const idF = f => f.id || 'f_' + f.k;
const opsIA = f => f.t === 'sel' ? (f.k === 'subcategoria_id' ? subsTodas() : f.o()) : f.t === 'multi' ? f.o() : null;

/** Dibuja el recuadro del asistente y recuerda los campos del formulario abierto. Solo aparece si la IA está activada en el servidor. */
function iaBox(campos, titulo, ejemplo) {
  S.iaCampos = campos; S.iaTit = titulo;
  if (!S.ia) return `<div class="ia"><b>🔍 Revisión rápida</b><small class="ej">Comprueba el formulario antes de guardar: campos obligatorios, formatos y duplicados.</small>
    <div class="btns"><button type="button" class="btn mini" data-a="iarev">Revisar</button></div><div id="ia_out" class="sub" style="margin-top:8px"></div></div>`;
  return `<div class="ia"><b>✨ Asistente</b><small class="ej">Cuéntame con tus palabras o envía una foto y yo lleno el formulario. Tú revisas todo antes de guardar.</small>
    <textarea id="ia_txt" rows="2" maxlength="800"></textarea><small class="ej">Ej.: ${esc(ejemplo)}</small>
    <div class="btns"><button type="button" class="btn mini" data-a="iafill">Autocompletar</button><button type="button" class="btn mini" data-a="iafoto">📷 Desde una foto</button><button type="button" class="btn mini" data-a="iarev">Revisar</button></div>
    <input type="file" accept="image/*" id="ia_file" data-iafoto hidden><div id="ia_out" class="sub" style="margin-top:8px"></div></div>`;
}
function esquemaIA() {
  return S.iaCampos.filter(f => f.t !== 'img').map(f => { const o = opsIA(f); return { id: idF(f), etiqueta: f.l, tipo: f.t || 'text', opciones: o ? o.map(([v, t]) => ({ valor: v, texto: t })) : undefined, ejemplo: f.ej || '', ayuda: f.ay || '', obligatorio: !!f.r }; });
}
function valoresIA() {
  const o = {};
  S.iaCampos.forEach(f => {
    if (f.t === 'img') return;
    if (f.t === 'multi') o[idF(f)] = [...document.querySelectorAll('.bc:checked')].map(c => c.value);
    else { const v = val(idF(f)); if (v !== '' && v !== false) o[idF(f)] = v; }
  });
  return o;
}
function aplicarIA(vals) {
  let n = 0;
  S.iaCampos.forEach(f => {
    const id = idF(f); if (!(id in vals) || f.t === 'img') return;
    const v = vals[id], marca = el => { const l = el && el.closest('label'); if (l) l.classList.add('ia-fill'); };
    if (f.t === 'multi') { document.querySelectorAll('.bc').forEach(c => { if (Array.isArray(v) && v.includes(c.value)) { c.checked = true; marca(c); n++; } }); return; }
    const el = $('#' + id); if (!el) return;
    if (f.t === 'sel') {
      if (!(opsIA(f) || []).some(x => x[0] === v)) return;
      if (f.k === 'subcategoria_id') { const sc = (S.d.categorias || []).find(c => c.id === v); if (!sc || sc.padre_id !== S.catSel) return; el.value = v; }
      else {
        el.value = v;
        if (f.k === 'categoria_id') { S.catSel = v; const s = $('#f_subcategoria_id'); if (s) s.innerHTML = '<option value="">— ninguna —</option>' + opc(subsDe(v), ''); }
      }
    } else if (f.t === 'chk') el.checked = v === true; else el.value = String(v);
    marca(el); n++;
  });
  const ct = $('#c_tipo'); if (ct) $('#c_opw').style.display = ct.value === 'lista' ? '' : 'none';
  return n;
}
async function iaLlenar(archivo) {
  const txt = val('ia_txt').trim();
  if (!txt && !archivo) throw new Error('Escribe qué quieres crear. Ej.: ' + (S.iaEj || 'leche entera de 1 litro'));
  $('#ia_out').textContent = 'Pensando…';
  const r = await api('ia.asistir', { modo: 'llenar', titulo: S.iaTit, texto: txt, imagen: archivo ? await comprimir(archivo, 1024) : '', campos: esquemaIA(), valores: valoresIA() });
  const n = aplicarIA(r.valores || {});
  $('#ia_out').textContent = (n ? `Sugerí ${n} campo${n > 1 ? 's' : ''} (borde amarillo). Revísalos antes de guardar. ` : 'No pude llenar ningún campo con eso. ') + (r.nota || '');
}
async function iaRevisar() {
  if (!S.ia) { const av = revisarLocal(); $('#ia_out').innerHTML = av.length ? '<b>Revisa esto:</b><ul style="margin:4px 0 0 18px">' + av.map(a => `<li>${esc(a)}</li>`).join('') + '</ul>' : '✓ No encontré problemas.'; return; }
  $('#ia_out').textContent = 'Revisando…';
  const r = await api('ia.asistir', { modo: 'revisar', titulo: S.iaTit, campos: esquemaIA(), valores: valoresIA() });
  $('#ia_out').innerHTML = r.avisos.length ? '<b>Revisa esto:</b><ul style="margin:4px 0 0 18px">' + r.avisos.map(a => `<li>${esc(a)}</li>`).join('') + '</ul>' : '✓ No encontré problemas.';
}

/* ===== Ayudas inteligentes gratuitas (sin IA externa, sin costo) ===== */
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const DUP = { productos:[['f_sku','sku','el SKU'],['f_nombre','nombre','el nombre']], categorias:[['f_nombre','nombre','el nombre']], unidades:[['f_codigo','codigo','el código'],['f_nombre','nombre','el nombre']],
  proveedores:[['f_nombre','nombre','el nombre']], clientes:[['f_nombre','nombre','el nombre']], bodegas:[['b_nombre','nombre','el nombre']] };

/** Revisión con reglas: obligatorios, formatos (correo, NIT, teléfono), precio contra costo y duplicados. */
function revisarLocal() {
  const v = valoresIA(), av = [], k = S.iaKey, lim = x => String(x).replace(/[.\s()-]/g, '');
  S.iaCampos.forEach(c => {
    const x = v[idF(c)];
    if (c.r && c.t !== 'chk' && c.t !== 'img' && (x === undefined || (Array.isArray(x) && !x.length))) av.push(`Falta «${c.l}»${c.ej ? '. Ej.: ' + c.ej : ''}${/[.!?]$/.test(c.ej || '.') ? '' : '.'}`);
  });
  if (v.f_email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v.f_email)) av.push('El correo no parece válido. Ej.: ventas@empresa.com');
  if (v.f_nit && !/^\d{5,10}\d?$/.test(lim(v.f_nit))) av.push('El NIT o documento tiene un formato raro. Ej.: 900123456-7');
  if (v.f_telefono && !/^\+?\d{7,12}$/.test(lim(v.f_telefono))) av.push('El teléfono debe tener entre 7 y 12 números. Ej.: 3001234567');
  if (k === 'productos') {
    if (Number(v.f_costo_promedio) > 0 && Number(v.f_precio) > 0 && Number(v.f_precio) < Number(v.f_costo_promedio)) av.push('El precio de venta es menor que el costo: perderías dinero en cada venta.');
    if (v.f_tipo === 'MATERIA_PRIMA' && Number(v.f_precio) > 0) av.push('Es una materia prima con precio de venta. ¿Seguro que no es mercancía de reventa?');
  }
  const lista = k === 'campos' ? (S.d.campos || []).filter(c => c.entidad === v.c_entidad) : (S.d[k] || []);
  (k === 'campos' ? [['c_etiqueta', 'etiqueta', 'el nombre']] : DUP[k] || []).forEach(([id, col, txt]) => {
    const x = v[id]; if (!x) return;
    if (lista.some(r => r.id !== S.iaId && norm(r[col]).trim() === norm(x).trim() && (k !== 'categorias' || (r.padre_id || '') === (v.f_padre_id || ''))))
      av.push(`Ya existe un registro con ${txt} «${x}».`);
  });
  return av;
}

/** Al crear un producto: sugiere categoría según productos parecidos y un SKU libre. */
function sugerir() {
  const el = $('#sug'); if (!el) return;
  const nombre = val('f_nombre').trim(), out = [];
  if (nombre.length >= 3) {
    const pal = norm(nombre).split(/\s+/).filter(w => w.length > 2);
    if (!val('f_categoria_id')) {
      const par = (S.d.productos || []).find(p => on(p) && p.categoria_id && norm(p.nombre).split(/\s+/).some(w => pal.includes(w)));
      if (par) out.push(`<button type="button" class="link" data-a="sugcat" data-p="${esc(par.categoria_id)}|${esc(par.subcategoria_id || '')}">Usar categoría «${esc(nom('categorias', par.categoria_id))}», como «${esc(par.nombre)}»</button>`);
    }
    if (!val('f_sku')) {
      const pre = norm(nombre).replace(/[^a-z0-9]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
      const n = Math.max(0, ...(S.d.productos || []).map(p => String(p.sku).toUpperCase()).filter(s => s.startsWith(pre + '-')).map(s => parseInt(s.split('-')[1], 10) || 0)) + 1;
      const sku = pre + '-' + String(n).padStart(3, '0');
      out.push(`<button type="button" class="link" data-a="sugsku" data-p="${esc(sku)}">Usar el SKU sugerido: ${esc(sku)}</button>`);
    }
  }
  el.innerHTML = out.join('<br>');
}

/* ===== Inventario: existencias, movimientos, kardex y stock inicial ===== */
const TIPO_MOV = { ENVIO_MAQUILA:'Envío a maquilador', DEVOLUCION_MAQUILA:'Devolución del maquilador', DEVOLUCION_PRODUCCION:'Material sobrante devuelto', ENTRADA_INICIAL:'Stock inicial', ENTRADA_COMPRA:'Compra', SALIDA_PRODUCCION:'Salida a producción', ENTRADA_PRODUCCION:'Producción terminada', SALIDA_TRASLADO:'Traslado (sale)',
  ENTRADA_TRASLADO:'Traslado (entra)', SALIDA_VENTA:'Venta', ENTRADA_DEVOLUCION:'Devolución', AJUSTE_POSITIVO:'Ajuste (+)', AJUSTE_NEGATIVO:'Ajuste (−)', ANULACION:'Anulación' };
const unidadCod = p => ((S.d.unidades || []).find(x => x.id === p.unidad_id) || {}).codigo || '';
const bodegasPara = cat => (S.d.bodegas || []).filter(b => on(b) && b.categorias.includes(cat)).map(b => [b.id, b.nombre]);
const compOpts = () => (S.d.productos || []).filter(p => on(p) && COMP_TIPOS.includes(p.tipo) && p.id !== S.editId).map(p => [p.id, `${p.nombre} (${unidadCod(p)}) · ${TIPOS[p.tipo]}`]);
const COMP_TIPOS = ['MATERIA_PRIMA', 'INSUMO', 'PRODUCTO_TERMINADO'];
const iniOpts = () => { const b = (S.d.bodegas || []).find(x => x.id === val('s2_bod')); return b ? (S.d.productos || []).filter(p => on(p) && b.categorias.includes(p.categoria_id)).map(p => [p.id, `${p.nombre} (${unidadCod(p)})`]) : []; };
const COLS = {
  comp: [{ k:'componente_id', l:'Componente', t:'sel', o:compOpts }, { k:'cantidad', l:'Cantidad', t:'num' }, { k:'merma_pct', l:'Merma %', t:'num' }],
  ini: [{ k:'producto_id', l:'Producto', t:'sel', o:iniOpts }, { k:'cantidad', l:'Cantidad', t:'num' }, { k:'costo', l:'Costo por unidad', t:'num' }, { k:'lote', l:'Lote (si aplica)' }, { k:'vencimiento', l:'Vencimiento (si aplica)', t:'date' }]
};
/** Filas repetibles (componentes de una receta, líneas del stock inicial…). */
function filasHTML(pre) {
  return (S.fil[pre] || []).map((f, i) => `<div class="fila">${COLS[pre].map(c => c.t === 'sel'
    ? `<label>${c.l}<select id="${pre}_${i}_${c.k}"><option value="">— elige —</option>${opc(c.o(), f[c.k])}</select></label>`
    : `<label>${c.l}<input id="${pre}_${i}_${c.k}" ${c.t === 'num' ? 'type="number" inputmode="decimal" min="0" step="any"' : c.t === 'date' ? 'type="date"' : ''} value="${esc(f[c.k] ?? '')}"></label>`).join('')}
    <button type="button" class="link peligro" data-a="filadel" data-p="${pre}|${i}">Quitar</button></div>`).join('');
}
function leerFilas(pre) {
  const out = [];
  for (let i = 0; $('#' + pre + '_' + i + '_' + COLS[pre][0].k); i++) { const f = {}; COLS[pre].forEach(c => { f[c.k] = val(pre + '_' + i + '_' + c.k); }); out.push(f); }
  return out;
}
/** Trae todo lo que la app necesita en una sola llamada (si el servidor es antiguo, usa el camino largo). */
async function traerTodo() {
  try { return await api('app.todo'); }
  catch (e) { if (!/desconocida|app\.todo/i.test(e.message)) throw e; return traerClasico(); }
}
async function traerClasico() {
  const ents = ['categorias', 'unidades', 'productos', 'proveedores', 'clientes', 'puntos_venta'];
  const seguro = (p, def) => p.catch(x => { S.avisoServ = x.message; return def; });
  const perm = adm() ? [] : await api('permisos.mios').catch(x => { S.avisoServ = x.message; return []; });
  S.perm = perm;
  const [bodegas, config, equipo, campos, iaE, recetas, stock, movs, compras, prod, traslados, ventas, ajustes, directorio, ...r] = await Promise.all([api('bodegas.listar'), api('config.listar'), adm() ? api('equipo.listar') : [], api('campos.listar'),
    adm() ? api('ia.estado').catch(() => ({ activa: false })) : { activa: false }, seguro(pedir(['prod_ver', 'productos_editar'], 'recetas.listar', {}, []), []), seguro(pedir('inv_ver', 'stock.listar', {}, { stock: [], lotes: [] }), { stock: [], lotes: [] }), seguro(pedir('mov_ver', 'movimientos.listar', {}, []), []), seguro(pedir('compras_ver', 'compras.listar', {}, []), []), seguro(pedir('prod_ver', 'produccion.listar', {}, []), []), seguro(pedir('tras_ver', 'traslados.listar', {}, []), []), seguro(pedir('ventas_ver', 'ventas.listar', {}, []), []), seguro(pedir('aj_ver', 'ajustes.listar', {}, []), []), seguro(api('equipo.directorio'), []), ...ents.map(x => api('maestro.listar', { entidad: x }))]);
  const o = { perm, bodegas, config, equipo, campos, recetas, stock, movs, compras, prod, traslados, ventas, ajustes, directorio, ia: !!iaE.activa };
  ents.forEach((x, i) => { o[x] = r[i]; });
  o.rol_nombre = (await api('roles.mio').catch(() => ({}))).nombre || ''; if (adm()) o.roles = await api('roles.listar').catch(() => null);
  o.vocab = await api('vocab.obtener').catch(() => null); o.plan = await api('plan.estado').catch(() => null);
  S.d.config = config; S.d.productos = o.productos; // para que usaProd() y can() funcionen al pedir el panel
  o.panel = usaProd() && can('prod_ver') ? await api('produccion.panel').catch(() => null) : null;
  return o;
}
async function recargarInv() {
  if (S.mv) S.mv.datos = null;
  const x = await traerTodo(); S.perm = x.perm; S.ia = !!x.ia;
  S.d = Object.assign(S.d || {}, x); delete S.d.perm; delete S.d.ia; S.ult = Date.now();
  S.logo = x.logo || ''; S.notif = x.notif || S.notif || { sin_leer: 0, items: [] }; S.plan = x.plan || null; S.voc = x.vocab || S.voc; vocabIniciar(S.voc); // la pantalla usa el vocabulario del tipo de negocio
}
function refrescarBodegasIni() {
  const s = $('#si_bod'); if (!s) return;
  const op = bodegasPara(S.catSel); s.innerHTML = '<option value="">— elige —</option>' + opc(op, op.length === 1 ? op[0][0] : s.value);
}

/** Explica la composición «por 1 unidad» y avisa si las cantidades parecen mezclar gramos con unidades. */
function avisoReceta() {
  const el = $('#cp_aviso'); if (!el) return;
  const rend = Number(val('cp_rend')), u = (((S.d.unidades || []).find(x => x.id === val('f_unidad_id')) || {}).codigo) || 'und';
  const fs = leerFilas('comp').filter(f => f.componente_id && Number(f.cantidad) > 0);
  if (!(rend > 0) || !fs.length) { el.innerHTML = ''; return; }
  const pr = f => (S.d.productos || []).find(x => x.id === f.componente_id) || {};
  const txt = fs.map(f => `${esc(pr(f).nombre)} <b>${nf(Number(f.cantidad) / rend)} ${esc(unidadCod(pr(f)))}</b>`).join(' · ');
  const raro = fs.find(f => /^(und|unidad|unidades)$/i.test(unidadCod(pr(f))) && Number(f.cantidad) / rend < 1);
  el.innerHTML = `Por cada <b>1 ${esc(u)}</b> de este producto se usa: ${txt}.` + (raro ? `<div class="err" style="margin-top:6px">⚠ Por cada ${esc(u)} saldría solo ${nf(Number(raro.cantidad) / rend)} de «${esc(pr(raro).nombre)}». Si cada ${esc(u)} lleva 1, escribe <b>1</b> arriba en «Con estos materiales se fabrican» y la cantidad por unidad en cada material.</div>` : '');
}
['input', 'change'].forEach(ev => document.addEventListener(ev, e => { if (e.target.id && (e.target.id === 'cp_rend' || e.target.id === 'f_unidad_id' || e.target.id.indexOf('comp_') === 0)) avisoReceta(); }));

/* ===== Categorías de paciente y posología por producto ===== */
const catsPac = () => String((S.d.config || {}).categorias_paciente === undefined ? 'Adulto,Niño,Adulto mayor' : (S.d.config || {}).categorias_paciente).split(',').map(x => x.trim()).filter(Boolean);
COLS.pos = [{ k:'categoria', l:'Para pacientes de categoría', t:'sel', o:() => catsPac().map(c => [c, c]) }, { k:'dosis', l:'Dosis (ej. 1 cápsula)' }, { k:'frecuencia', l:'Frecuencia (ej. cada 8 horas)' },
  { k:'duracion', l:'Duración (ej. 30 días)' }, { k:'cantidad', l:'Cantidad a formular', t:'num' }];
function bloquePosologia(r) {
  if (!usaFormulas() || !['PRODUCTO_TERMINADO', 'REVENTA'].includes(r.tipo)) return '';
  let L = []; try { L = JSON.parse(r.posologia || '[]'); } catch (e) { L = []; }
  S.fil.pos = L.map(x => ({ categoria: x.categoria, dosis: x.dosis, frecuencia: x.frecuencia, duracion: x.duracion, cantidad: x.cantidad }));
  return `<h2 style="margin-top:20px">Posología según el paciente</h2><small class="ej">Opcional. Define la dosis y la cantidad habitual por categoría de paciente; al formular se completan solas y puedes cambiarlas. Deja la categoría en «elige» para una regla general.</small>
    <div id="fil_pos">${filasHTML('pos')}</div><button type="button" class="btn mini" data-a="filaadd" data-p="pos" style="margin-top:8px">+ Agregar regla</button>`;
}
/** Sugiere dosis y cantidad según el producto y la categoría del paciente elegido (no pisa lo que el médico ya escribió, salvo al cambiar de producto). */
function sugerirPosologia(i, pisar) {
  const pid = val('fo_' + i + '_producto_id'), cli = (S.d.clientes || []).find(c => c.id === val('fo_cli')), cat = cli ? cli.categoria_paciente || '' : '', p = (S.d.productos || []).find(x => x.id === pid);
  if (!p) return; let L = []; try { L = JSON.parse(p.posologia || '[]'); } catch (e) { L = []; }
  const po = L.find(x => x.categoria && x.categoria === cat) || L.find(x => !x.categoria); if (!po) return;
  [['dosis', po.dosis], ['frecuencia', po.frecuencia], ['duracion', po.duracion], ['cantidad', po.cantidad > 0 ? po.cantidad : '']].forEach(([k, v]) => { const el = $('#fo_' + i + '_' + k); if (el && v !== '' && (pisar || !el.value)) el.value = v; });
}
document.addEventListener('change', e => {
  const t = e.target; if (!t || !t.id) return;
  let m = /^fo_(\d+)_producto_id$/.exec(t.id); if (m) return sugerirPosologia(m[1], true);
  if (t.id === 'fo_cli') {
    const cli = (S.d.clientes || []).find(c => c.id === t.value), h = $('#fo_catinfo'); if (h) h.textContent = cli && cli.categoria_paciente ? 'Categoría del paciente: ' + cli.categoria_paciente : cli ? 'Este paciente no tiene categoría: se usa la posología general.' : '';
    for (let i = 0; $('#fo_' + i + '_producto_id'); i++) sugerirPosologia(i, true);
  }
});
/** Bloques del formulario de producto: de qué está hecho (composición) y stock inicial. */
function bloquesProd(r, id) {
  const rec = (S.d.recetas || []).find(x => x.producto_id === id), cerrado = (S.d.config || {}).inv_inicial_cerrado === 'true', op = bodegasPara(r.categoria_id);
  S.fil.comp = rec ? rec.componentes.map(c => ({ componente_id: c.componente_id, cantidad: c.cantidad, merma_pct: c.merma_pct })) : [{}];
  setTimeout(avisoReceta, 50);
  let h = `<div id="compw" style="display:${r.tipo === 'PRODUCTO_TERMINADO' ? '' : 'none'}"><h2 style="margin-top:20px">¿De qué está hecho?</h2>
    <small class="ej">Lista lo que se gasta para fabricar este producto: ingredientes, insumos u otros productos terminados. Ej.: para 10 panes se usan 5 kg de harina y 10 bolsas.</small>
    ${campo({ id:'cp_rend', l:'Con estos materiales se fabrican (unidades de este producto)', t:'num', ej:'1', ay:'Casi siempre es 1. Ej.: 1 frasco lleva 150 g de ingrediente A + 1 frasco vacío + 1 tapa → escribe 1 aquí y 150 en el ingrediente. No escribas aquí los gramos.' }, rec ? rec.rendimiento : 1)}
    <div id="fil_comp">${filasHTML('comp')}</div><button type="button" class="btn mini" data-a="filaadd" data-p="comp" style="margin-top:8px">+ Agregar componente</button>
    <div id="cp_aviso" class="sub" style="margin-top:10px"></div>
    <small class="ej">Si aún no ves el ingrediente o el insumo, créalo primero. La merma es el porcentaje que se pierde al fabricar. Ej.: 5.</small></div>`;
  if (!id) h += cerrado ? '<small class="ej">El inventario inicial ya está cerrado: registra existencias con una compra o un ajuste.</small>'
    : `<h2 style="margin-top:20px">Stock inicial (opcional)</h2><small class="ej">Si ya tienes unidades de este producto, regístralas aquí: desde esta cantidad empieza el control.</small>
    <label>Bodega donde está<select id="si_bod"><option value="">— elige —</option>${opc(op, op.length === 1 ? op[0][0] : '')}</select><small class="ej">Solo aparecen las bodegas que guardan la categoría del producto.</small></label>
    <div class="row">${campo({ id:'si_cant', l:'Cantidad', t:'num', ej:'100' })}${campo({ id:'si_costo', l:'Costo por unidad', t:'num', ej:'2800' })}</div>
    <div class="row"><div id="si_lw">${campo({ id:'si_lote', l:'Lote', ej:'L-2026-01' })}</div><div id="si_vw">${campo({ id:'si_venc', l:'Vencimiento', t:'date', ej:'2027-03-31' })}</div></div>`;
  return h;
}

function listaExist() {
  const q = norm(($('#qi') || {}).value || ''), st = (S.d.stock || {}).stock || [];
  const bj = restr() ? new Set(((S.d.stock || {}).bajos || []).map(x => x.producto_id)) : null;
  const L = (S.d.productos || []).filter(p => on(p) && (!bj || bj.has(p.id)) && (!q || norm(p.nombre + ' ' + p.sku).includes(q)));
  if (!L.length && bj) return '<div class="empty">✓ Ningún producto está por debajo de su stock mínimo.</div>';
  if (!L.length) return '<div class="empty">Aún no hay productos. Créalos en la pestaña Productos.</div>';
  return L.map(p => {
    const f = st.filter(s => s.producto_id === p.id), tot = f.reduce((a, s) => a + Number(s.cantidad), 0), min = Number(p.stock_minimo) || 0, est = tot <= 0 ? 'out' : min > 0 && tot <= min ? 'low' : '', porB = {};
    f.forEach(s => { porB[s.bodega_id] = (porB[s.bodega_id] || 0) + Number(s.cantidad); });
    return `<button class="item ${est}" data-a="stockdet" data-p="${esc(p.id)}"><span><b>${esc(p.nombre)}</b><div class="sub">${esc(p.sku)} · ${esc(nom('categorias', p.categoria_id))}</div>
      <div>${Object.keys(porB).map(b => `<span class="tag">${esc(nom('bodegas', b))}: ${porB[b]}</span>`).join('')}</div></span><span class="qty">${tot}<small>${esc(unidadCod(p))}</small></span></button>`;
  }).join('');
}
function listaMovs() {
  const q = norm(($('#qm') || {}).value || ''), L = ((S.mv && S.mv.datos) ? S.mv.datos.movs : (S.d.movs || [])).filter(m => !q || norm([m.numero, TIPO_MOV[m.tipo] || m.tipo, m.motivo, m.usuario, ...m.lineas.map(l => nom('productos', l.producto_id))].join(' ')).includes(q));
  return L.length ? L.map(m => `<button class="item ${m.estado === 'ANULADO' ? 'off' : ''}" data-a="movdet" data-p="${esc(m.id)}"><span><b>${esc(TIPO_MOV[m.tipo] || m.tipo)}</b> · ${esc(m.numero)}
    <div class="sub">${esc(new Date(m.fecha).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }))}${m.usuario ? ' · ' + esc(m.usuario) : ''}${m.estado === 'ANULADO' ? ' · Anulado' : ''}</div>
    <div class="sub">${esc(m.lineas.slice(0, 3).map(l => nom('productos', l.producto_id) + ' ' + (l.signo > 0 ? '+' : '−') + l.cantidad).join(', '))}${m.lineas.length > 3 ? '…' : ''}</div></span><span class="sub">›</span></button>`).join('')
    : `<div class="empty">${(S.d.movs || []).length ? 'Ningún movimiento coincide con tu búsqueda o con las fechas elegidas.' : 'Todavía no hay movimientos. Carga tu stock inicial para empezar.'}</div>`;
}
/* ===== Movimientos por período: de qué fecha a qué fecha, con lo más relevante de cada producto ===== */
const isoLocal = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
S.mv = S.mv || (() => { const h = new Date(), d = new Date(); d.setDate(d.getDate() - 29); return { desde: isoLocal(d), hasta: isoLocal(h), prod: '', bod: '', vista: 'prod', datos: null, rango: '30' }; })();
function rangoMov(k) {
  const h = new Date(), d = new Date(), M = S.mv;
  if (k === 'hoy') { /* hoy */ } else if (k === '7') d.setDate(d.getDate() - 6); else if (k === '30') d.setDate(d.getDate() - 29); else if (k === '90') d.setDate(d.getDate() - 89);
  else if (k === 'mes') d.setDate(1); else if (k === 'mespas') { d.setMonth(d.getMonth() - 1, 1); h.setDate(0); } else if (k === 'todo') { M.desde = ''; M.hasta = isoLocal(h); M.rango = k; return; }
  M.desde = isoLocal(d); M.hasta = isoLocal(h); M.rango = k;
}
const datosMov = () => { const M = S.mv; return { desde: M.desde ? new Date(M.desde + 'T00:00:00').toISOString() : '', hasta: M.hasta ? new Date(M.hasta + 'T23:59:59.999').toISOString() : '', desde_txt: M.desde || 'el inicio', hasta_txt: M.hasta, producto_id: M.prod, bodega_id: M.bod || (alcanceBod() || [''])[0] || '' }; };
async function cargarMovs() {
  const M = S.mv, r = $('#mv_res'); if (r) r.innerHTML = '<div class="empty">Cargando…</div>';
  if (M.desde && M.hasta && M.desde > M.hasta) { if (r) r.innerHTML = '<div class="empty err">La fecha «Desde» no puede ser posterior a «Hasta».</div>'; return; }
  const dm = datosMov(); M.datos = await api('movimientos.resumen', dm); S.repDatos = Object.assign({ tipo: 'MOVIMIENTOS' }, dm);
  if ($('#mv_res')) $('#mv_res').innerHTML = resMovs();
}
function resMovs() {
  const D = S.mv.datos; if (!D) return '';
  const kp = `<div class="kpis kpis3"><div class="kpi"><b>${D.totales.n}</b><span>Movimientos</span></div>${can('costos_ver') ? `<div class="kpi"><b>${fmt(D.totales.valor_entradas)}</b><span>Valor que entró</span></div><div class="kpi"><b>${fmt(D.totales.valor_salidas)}</b><span>Valor que salió</span></div>` : ''}</div>`;
  const vista = `<div class="chips"><button class="chip ${S.mv.vista === 'prod' ? 'on' : ''}" data-a="mvvista" data-p="prod">Por producto (${D.productos.length})</button><button class="chip ${S.mv.vista === 'doc' ? 'on' : ''}" data-a="mvvista" data-p="doc">Documentos (${D.movs.length})</button></div>`;
  const cuerpo = S.mv.vista === 'doc' ? `<input id="qm" type="search" placeholder="Buscar por documento, producto o persona. Ej.: CV-000001"><div id="lista_m">${listaMovs()}</div>`
    : D.productos.length ? D.productos.map(p => `<button class="item" data-a="mvprod" data-p="${esc(p.producto_id)}"><span><b>${esc(p.nombre)}</b>${p.sku ? ' · ' + esc(p.sku) : ''}
        <div class="sub">Inició con ${nf(p.saldo_ini)} → terminó con <b>${nf(p.saldo_fin)} ${esc(p.unidad)}</b></div>
        <div class="sub"><span class="mas">▲ ${nf(p.entradas)}</span> · <span class="menos">▼ ${nf(p.salidas)}</span>${p.internos ? ' · traslados/maquila ' + (p.internos > 0 ? '+' : '') + nf(p.internos) : ''} · ${p.n} mov.</div></span><span class="sub">›</span></button>`).join('')
      : '<div class="empty">No hubo movimientos en estas fechas con estos filtros.</div>';
  return kp + vista + cuerpo + (D.productos.length ? botonesPdf('reppdf', 'r') : '');
}
function vMovs() {
  const M = S.mv, R = [['hoy', 'Hoy'], ['7', '7 días'], ['30', '30 días'], ['mes', 'Este mes'], ['mespas', 'Mes pasado'], ['90', '90 días'], ['todo', 'Todo']];
  if (!M.datos) setTimeout(() => run(cargarMovs), 0);
  return `<div class="chips">${R.map(([k, l]) => `<button class="chip ${M.rango === k ? 'on' : ''}" data-a="mvrango" data-p="${k}">${l}</button>`).join('')}</div>
    <div class="dos"><label>Desde<input type="date" id="mv_d" value="${esc(M.desde)}"></label><label>Hasta<input type="date" id="mv_h" value="${esc(M.hasta)}"></label></div>
    <div class="dos">${campo({ id: 'mv_p', l: 'Producto', t: 'sel', o: () => (S.d.productos || []).filter(on).map(x => [x.id, x.nombre]), v: 'Todos' }, M.prod)}${campo({ id: 'mv_b', l: 'Bodega', t: 'sel', o: bodegasVer, v: alcanceBod() ? undefined : 'Todas' }, M.bod || (alcanceBod() || [''])[0])}</div>
    <div id="mv_res">${M.datos ? resMovs() : '<div class="empty">Cargando…</div>'}</div>`;
}
function mvProd(pid) {
  const D = S.mv.datos, p = D.productos.find(x => x.producto_id === pid); if (!p) return;
  const ls = D.movs.filter(m => m.estado !== 'ANULADO' && m.tipo !== 'ANULACION' && m.lineas.some(l => l.producto_id === pid));
  abrir(`<h2>${esc(p.nombre)}</h2><div class="sub">${esc(p.sku)} · del ${esc(S.mv.desde || 'inicio')} al ${esc(S.mv.hasta)}${S.mv.bod ? ' · ' + esc(nom('bodegas', S.mv.bod)) : ' · todas las bodegas'}</div>
    <div class="kpis kpis3" style="margin-top:12px"><div class="kpi"><b>${nf(p.saldo_ini)}</b><span>Saldo inicial</span></div><div class="kpi"><b>${nf(p.saldo_fin)}</b><span>Saldo final (${esc(p.unidad)})</span></div><div class="kpi"><b>${p.n}</b><span>Movimientos</span></div></div>
    <h2 style="margin-top:16px">Qué pasó</h2>${Object.keys(p.tipos).map(t => `<div class="bd"><span>${esc(TIPO_MOV[t] || t)}</span><b class="${p.tipos[t] > 0 ? 'mas' : 'menos'}">${p.tipos[t] > 0 ? '+' : ''}${nf(p.tipos[t])} ${esc(p.unidad)}</b></div>`).join('')}
    ${can('costos_ver') ? `<div class="bd"><span>Valor que entró</span><b>${fmt(p.valor_entradas)} ${esc(moneda())}</b></div><div class="bd"><span>Valor que salió</span><b>${fmt(p.valor_salidas)} ${esc(moneda())}</b></div>` : ''}
    <h2 style="margin-top:16px">Documentos del período</h2>${ls.slice(0, 40).map(m => { const l = m.lineas.filter(x => x.producto_id === pid).reduce((a, x) => a + x.signo * x.cantidad, 0);
      return `<button class="item" data-a="movdet" data-p="${esc(m.id)}"><span><b>${esc(TIPO_MOV[m.tipo] || m.tipo)}</b> · ${esc(m.numero)}<div class="sub">${esc(fechaCorta(m.fecha))}${m.usuario ? ' · ' + esc(m.usuario) : ''}</div></span><b class="${l > 0 ? 'mas' : 'menos'}">${l > 0 ? '+' : ''}${nf(l)}</b></button>`; }).join('') || '<div class="empty">Sin documentos.</div>'}
    <div class="btns"><button class="btn" data-a="x">Cerrar</button><button class="btn pri" data-a="kardex" data-p="${esc(pid)}">Ver kardex completo</button></div>`);
}
['change'].forEach(ev => document.addEventListener(ev, e => {
  const id = e.target.id; if (!['mv_d', 'mv_h', 'mv_p', 'mv_b'].includes(id)) return;
  S.mv.desde = val('mv_d'); S.mv.hasta = val('mv_h'); S.mv.prod = val('mv_p'); S.mv.bod = val('mv_b'); S.mv.rango = ''; document.querySelectorAll('[data-a="mvrango"]').forEach(b => b.classList.remove('on')); run(cargarMovs);
}));
/** Aviso para cargar el stock inicial (solo si falta y la persona puede hacerlo). */
function bannerIni(donde) {
  const cerrado = (S.d.config || {}).inv_inicial_cerrado === 'true', hayIni = (S.d.movs || []).some(m => m.tipo === 'ENTRADA_INICIAL' && m.estado === 'CONFIRMADO');
  return !cerrado && !hayIni && !(((S.d.stock || {}).stock || []).some(x => Number(x.cantidad) > 0)) && (S.d.productos || []).length && puedeCargar() ? `<div class="ia"><b>Carga tu stock inicial</b>
    <small class="ej">Todo inventario empieza con las existencias que ya tienes hoy. Regístralas por bodega; desde ahí el sistema lleva el control.</small>
    <div class="btns"><button class="btn mini" data-a="${donde === 'hoy' ? 'rapido' : 'nuevo'}" data-p="stockini">Cargar stock inicial</button></div></div>` : '';
}
/** Pestaña Inicio: lo que necesita atención hoy y accesos rápidos. */
function vHoy() { const w = adm() ? cardConfig() : ''; return (w || (bannerIni('hoy') + vSiguiente())) + vResumen(); }
/** Sugerencias de «qué sigue» según lo que ya existe (máximo 2, sin repetir lo que ya hiciste). */
function vSiguiente() {
  const A = avance(), adm_ = adm(), ed = adm_ || can('productos_editar'), ter = adm_ || can('terceros_editar'), L = [];
  if (!A.stock && A.productos && puedeCargar()) return '';   // primero el stock inicial (lo muestra bannerIni)
  if (usaPV() && !A.pv && ter) L.push(['Crea tu primer punto de venta', 'Cada caja o tienda descuenta el inventario de una bodega. Sin uno no podrás registrar ventas.', 'catalogos|puntos_venta', 'Crear punto de venta']);
  if (!A.proveedores && ter && (can('compras_crear') || adm_)) L.push(['Registra tu primer proveedor', 'Lo necesitas para hacer órdenes de compra y recibir mercancía en tus bodegas.', 'catalogos|proveedores', 'Agregar proveedor']);
  if (usaProd() && !A.recetas && ed) L.push(['Crea tu primer producto terminado con su composición', 'Productos → + → Producto terminado → «¿De qué está hecho?». Con eso podrás fabricar y ver el panel de producción.', 'productos', 'Ir a Productos']);
  if (usaFormulas() && !A.clientes && ter) L.push(['Registra a tu primer paciente', 'Las fórmulas se hacen a nombre de un paciente (Ventas → Clientes).', 'catalogos|clientes', 'Agregar paciente']);
  if (A.stock && !A.minimos && ed) L.push(['Define el stock mínimo de tus productos', 'Así el sistema te avisa a tiempo cuando algo se esté acabando.', 'productos', 'Ir a Productos']);
  if (adm_ && !A.equipo) L.push(['Invita a tu equipo', 'Cada persona entra con su cuenta y ve solo lo que le corresponde según su rol.', 'ajustes|equipo', 'Invitar']);
  return L.slice(0, 2).map(x => `<div class="ia"><b>${esc(x[0])}</b><small class="ej">${esc(x[1])}</small><div class="btns"><button class="btn mini" data-a="ir" data-p="${x[2]}">${esc(x[3])}</button></div></div>`).join('');
}
function vInv() {
  const cerrado = (S.d.config || {}).inv_inicial_cerrado === 'true', hayIni = (S.d.movs || []).some(m => m.tipo === 'ENTRADA_INICIAL' && m.estado === 'CONFIRMADO');
  const banner = bannerIni();
  const IC = invChips(); if (!IC.some(c => c[0] === S.inv)) S.inv = (IC[0] || ['ex'])[0];
  const chips = IC.length < 2 ? '' : `<div class="chips">${IC.map(([k, l]) => `<button class="chip ${S.inv === k ? 'on' : ''}" data-a="invsub" data-p="${k}">${l}</button>`).join('')}</div>`;
  return banner + chips + (S.inv === 'bod' ? vBod() : S.inv === 'res' ? vResumen() : S.inv === 'mov' ? vMovs() : S.inv === 'tr' ? vTraslados() : S.inv === 'aj' ? vAjustes() : S.inv === 'doc' ? vDocs() : S.inv === 'rep' ? vRep() : S.inv === 'ter' ? vTer() : `<input id="qi" type="search" placeholder="Buscar producto. Ej.: harina"><div id="lista_i">${listaExist()}</div>`);
}
function stockDet(pid) {
  const p = (S.d.productos || []).find(x => x.id === pid), st = ((S.d.stock || {}).stock || []).filter(s => s.producto_id === pid), lotes = (S.d.stock || {}).lotes || [];
  abrir(`<h2>${esc(p.nombre)}</h2><div class="sub">${esc(p.sku)}${can('costos_ver') ? ' · costo promedio ' + (p.costo_promedio || 0) : ''}</div>
    <div style="margin-top:10px">${st.length ? st.map(s => { const l = lotes.find(x => x.id === s.lote_id);
      return `<div class="bd"><span>${esc(nom('bodegas', s.bodega_id))}${l ? `<div class="sub">Lote ${esc(l.codigo_lote)}${l.fecha_vencimiento ? ' · vence ' + esc(l.fecha_vencimiento) : ''}</div>` : ''}</span><b>${s.cantidad} ${esc(unidadCod(p))}</b></div>`; }).join('') : '<div class="empty">Sin existencias todavía.</div>'}</div>
    <div class="btns"><button class="btn" data-a="x">Cerrar</button>${restr() ? '' : `<button class="btn pri" data-a="kardex" data-p="${esc(pid)}">Ver kardex</button>`}</div>`);
}
async function verKardex(pid) {
  const p = (S.d.productos || []).find(x => x.id === pid), k = await api('kardex.listar', { producto_id: pid });
  abrir(`<h2>Kardex · ${esc(p.nombre)}</h2><div class="sub">Cada movimiento con su saldo acumulado.</div><div style="margin-top:10px">${k.length ? k.map(x => `<div class="bd ${x.estado === 'ANULADO' ? 'off' : ''}">
    <span><b>${esc(TIPO_MOV[x.tipo] || x.tipo)}</b> · ${esc(x.numero)}<div class="sub">${esc(new Date(x.fecha).toLocaleDateString('es-CO'))} · ${esc(nom('bodegas', x.bodega_id))}${x.estado === 'ANULADO' ? ' · anulado' : ''}</div></span>
    <span style="text-align:right"><b>${x.signo > 0 ? '+' : '−'}${x.cantidad} ${esc(unidadCod(p))}</b><div class="sub">saldo ${x.saldo} ${esc(unidadCod(p))}</div></span></div>`).join('') : '<div class="empty">Sin movimientos.</div>'}</div>
    <div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
}
function movDet(id) {
  const m = (S.d.movs || []).find(x => x.id === id) || (((S.mv || {}).datos || {}).movs || []).find(x => x.id === id), lotes = (S.d.stock || {}).lotes || [];
  abrir(`<h2>${esc(TIPO_MOV[m.tipo] || m.tipo)}</h2><div class="sub">${esc(m.numero)} · ${esc(new Date(m.fecha).toLocaleString('es-CO'))}${m.usuario ? ' · ' + esc(m.usuario) : ''}${m.motivo ? '<br>' + esc(m.motivo) : ''}${m.firma ? '<br>✍ ' + esc(m.firma) : ''}</div>
    <div style="margin-top:10px">${m.lineas.map(l => { const lo = lotes.find(x => x.id === l.lote_id);
      return `<div class="bd"><span>${esc(nom('productos', l.producto_id))}<div class="sub">${esc(nom('bodegas', l.bodega_id))}${lo ? ' · lote ' + esc(lo.codigo_lote) : ''}</div></span><b>${l.signo > 0 ? '+' : '−'}${l.cantidad}</b></div>`; }).join('')}</div>
    <button class="btn" style="margin-top:12px" data-a="docnum" data-p="${esc(m.numero)}">📄 Ver documento / PDF</button>
    ${m.estado === 'ANULADO' ? '<div class="sub" style="margin-top:10px"><b>Este movimiento está anulado.</b></div>' : can('inv_anular') && ['ENTRADA_INICIAL', 'ENTRADA_COMPRA', 'SALIDA_VENTA'].includes(m.tipo)
      ? `${campo({ id:'an_motivo', l:'Motivo de la anulación', ej:'Cantidad mal digitada', ay:'Se crea un movimiento inverso; el original queda en el historial.' })}<button class="link peligro" data-a="anularya" data-p="${esc(m.id)}">Anular este movimiento</button>` : ''}
    <div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
}
function formStockIni() {
  if (!(S.d.bodegas || []).some(on)) return toast('Primero crea una bodega.', true);
  if (!(S.d.productos || []).some(on)) return toast('Primero crea productos en la pestaña Productos.', true);
  S.fil.ini = [{}];
  abrir(`<h2>Cargar stock inicial</h2><div class="sub">Registra lo que tienes hoy en una bodega. Desde esta carga el sistema lleva el control. Puedes cargar varias bodegas, una a la vez.</div>
    ${campo({ id:'s2_bod', l:'Bodega', t:'sel', o:() => (S.d.bodegas || []).filter(b => on(b) && !['EN_TERCEROS', 'TRANSITO'].includes(b.finalidad)).map(b => [b.id, b.nombre]), r:1, ej:'Materias primas', ay:'Solo podrás elegir productos de las categorías que esta bodega guarda.' }, '')}
    <h2 style="margin-top:16px">Productos</h2>${codigoBox('ini')}<div id="fil_ini">${filasHTML('ini')}</div>
    <button type="button" class="btn mini" data-a="filaadd" data-p="ini" style="margin-top:8px">+ Agregar producto</button>
    ${campo({ id:'s2_motivo', l:'Nota (opcional)', ej:'Conteo físico del 1 de enero' }, '')}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="inicialya">Guardar stock inicial</button></div>
    ${adm() ? '<button class="link" data-a="cerrarini">Ya cargué todo: cerrar el inventario inicial</button>' : ''}`);
}

/* ===== Compras: solicitud → orden → recepción ===== */
const EST_OC = { SOLICITADA:'Por aprobar', APROBADA:'Por recibir', RECIBIDA_PARCIAL:'Recibida en parte', RECIBIDA:'Recibida', RECHAZADA:'Rechazada', ANULADA:'Anulada' };
const fmt = n => Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 });
/** Las fechas sin hora (AAAA-MM-DD, como un vencimiento) se muestran tal cual; con new Date() saldrían un día antes en Colombia. */
const fechaDia = f => /^\d{4}-\d{2}-\d{2}$/.test(String(f)) ? new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)) : new Date(f);
const fechaCorta = f => f ? fechaDia(f).toLocaleDateString('es-CO') : '';
const moneda = () => (S.emp && S.emp.moneda) || 'COP';
const ocOpts = () => { const b = (S.d.bodegas || []).find(x => x.id === val('oc_bod')); return b ? (S.d.productos || []).filter(p => on(p) && p.tipo !== 'PRODUCTO_TERMINADO' && b.categorias.includes(p.categoria_id)).map(p => [p.id, `${p.nombre} (${unidadCod(p)})`]) : []; };
COLS.oc = [{ k:'producto_id', l:'Producto', t:'sel', o:ocOpts }, { k:'cantidad', l:'Cantidad', t:'num' }, { k:'costo', l:'Costo por unidad', t:'num' }];
/** Si este rol solo ve «sus bodegas»: sus ids (las que tiene a cargo o la del punto de venta asignado); si no, null. */
const alcanceBod = () => {
  if (adm() || !can('solo_mis_bodegas')) return null;
  const id = S.usuario && S.usuario.id, pvs = (S.d.puntos_venta || []).filter(p => p.id === S.emp.pv || p.responsable_id === id).map(p => p.bodega_id);
  return (S.d.bodegas || []).filter(b => on(b) && (b.responsable_id === id || pvs.includes(b.id))).map(b => b.id);
};
const bodegasVer = () => { const A = alcanceBod(); return bodegasActivas().filter(b => !A || A.includes(b[0])); };
const bodSel = id => { const A = alcanceBod(); return campo({ id, l: 'Bodega', t: 'sel', o: bodegasVer, v: A ? undefined : 'Todas las bodegas' }, A && A.length ? A[0] : ''); };
const bodegasActivas = () => (S.d.bodegas || []).filter(b => on(b) && !['EN_TERCEROS', 'TRANSITO'].includes(b.finalidad)).map(b => [b.id, b.nombre]);

function vCompras() {
  const L0 = S.d.compras || [], L = aplicaFlt('compras', L0);
  return chipsFlt('compras') + (L.length ? L.map(o => `<button class="item ${['ANULADA', 'RECHAZADA'].includes(o.estado) ? 'off' : ''}" data-a="ocdet" data-p="${esc(o.id)}"><span><b>${esc(o.numero)}</b> · ${esc(nom('proveedores', o.proveedor_id))}
    <div class="sub">${esc(fechaCorta(o.fecha))} · llega a ${esc(nom('bodegas', o.bodega_destino_id))}</div><div><span class="tag ${['APROBADA', 'RECIBIDA_PARCIAL'].includes(o.estado) ? 'f' : ''}">${EST_OC[o.estado] || o.estado}</span></div></span>
    <span class="qty">${fmt(o.total)}<small>${esc(moneda())}</small></span></button>`).join('')
    : vacio('compras', L0, 'Todavía no hay compras. Toca + para pedirle a un proveedor.'));
}
function formCompra(pidPre, cantPre) {
  if (!(S.d.proveedores || []).some(on) && !puedeQC('proveedor')) return toast('Aún no hay proveedores: pídele al administrador que cree uno.', true);
  if (!(S.d.bodegas || []).some(on) && !adm()) return toast('Aún no hay bodegas: pídele al administrador que cree una.', true);
  S.fil.oc = [pidPre ? { producto_id: pidPre, cantidad: cantPre } : {}];
  const conAprob = (S.d.config || {}).aprobar_compras === 'true';
  abrir(`<h2>Nueva compra</h2><div class="sub">Pide productos a un proveedor. ${conAprob ? 'Un administrador la aprobará antes de pedirla.' : 'Quedará lista para recibir en la bodega.'}</div>
    ${campo({ id:'oc_prov', l:'Proveedor', t:'sel', o:() => (S.d.proveedores || []).filter(on).map(x => [x.id, x.nombre]), r:1, ej:'Distribuidora La Sabana' })}
    ${campo({ id:'oc_bod', l:'Bodega donde llegará', t:'sel', o:bodegasActivas, r:1, ej:'Materias primas', ay:'Solo podrás elegir productos de las categorías que esta bodega guarda.' })}
    ${campo({ id:'oc_fecha', l:'Fecha esperada de entrega', t:'date', ej:'2026-12-20' })}
    <h2 style="margin-top:16px">Productos</h2>${codigoBox('oc')}<div id="fil_oc">${filasHTML('oc')}</div>
    <button type="button" class="btn mini" data-a="filaadd" data-p="oc" style="margin-top:8px">+ Agregar producto</button>
    ${campo({ id:'oc_notas', l:'Notas', ej:'Entregar en la mañana' })}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="ocguardar">Guardar compra</button></div>`);
  { const sb0 = $('#oc_bod'), mp = (S.d.bodegas || []).filter(x => on(x) && x.finalidad === 'MATERIA_PRIMA'); if (sb0 && !sb0.value && mp.length === 1) { sb0.value = mp[0].id; const fl0 = $('#fil_oc'); if (fl0) fl0.innerHTML = filasHTML('oc'); } }
  if (pidPre) { const p = (S.d.productos || []).find(x => x.id === pidPre), b = (S.d.bodegas || []).filter(x => on(x) && !['EN_TERCEROS', 'TRANSITO'].includes(x.finalidad) && p && x.categorias.includes(p.categoria_id)), sb = $('#oc_bod'); if (sb && b.length) { sb.value = b[0].id; const fl = $('#fil_oc'); if (fl) fl.innerHTML = filasHTML('oc'); } }
}
function ocDet(id) {
  const o = (S.d.compras || []).find(x => x.id === id), recs = (S.d.movs || []).filter(m => m.tipo === 'ENTRADA_COMPRA' && m.origen_id === o.id);
  const abierta = ['APROBADA', 'RECIBIDA_PARCIAL'].includes(o.estado), sinRecibir = ['SOLICITADA', 'APROBADA'].includes(o.estado);
  abrir(`<h2>${esc(o.numero)} · ${esc(nom('proveedores', o.proveedor_id))}</h2>
    <div class="sub">${EST_OC[o.estado]} · llega a ${esc(nom('bodegas', o.bodega_destino_id))}${o.fecha_esperada ? ' · esperada ' + esc(o.fecha_esperada) : ''}${o.notas ? '<br>' + esc(o.notas) : ''}</div>
    <div style="margin-top:10px">${o.detalle.map(l => `<div class="bd"><span>${esc(nom('productos', l.producto_id))}<div class="sub">Pedido ${l.cantidad} · recibido ${l.recibido} · ${fmt(l.costo)} c/u</div></span><b>${fmt(l.cantidad * l.costo)}</b></div>`).join('')}
      <div class="bd"><span><b>Total</b></span><b>${fmt(o.total)} ${esc(moneda())}</b></div></div>
    ${recs.length ? `<div class="sub" style="margin-top:10px">Recepciones: ${recs.map(m => esc(m.numero) + (m.estado === 'ANULADO' ? ' (anulada)' : '')).join(', ')}</div>` : ''}
    ${(can('compras_anular') || can('compras_aprobar')) && sinRecibir ? campo({ id:'oc_motivo', l:'Motivo (para rechazar o anular)', ej:'Proveedor sin existencias' }) : ''}
    <div class="btns">${can('compras_aprobar') && o.estado === 'SOLICITADA' ? `<button class="btn pri" data-a="ocaprobar" data-p="${esc(o.id)}|1">Aprobar</button><button class="btn" data-a="ocaprobar" data-p="${esc(o.id)}|0">Rechazar</button>` : ''}
      ${abierta && can('compras_recibir') ? `<button class="btn pri" data-a="ocrecibir" data-p="${esc(o.id)}">Recibir mercancía</button>` : ''}</div>
    ${can('compras_anular') && sinRecibir ? `<button class="link peligro" data-a="ocanular" data-p="${esc(o.id)}">Anular esta compra</button>` : ''}
    ${abierta || o.estado === 'RECIBIDA' ? '<small class="ej">Si una recepción se registró mal, anúlala en Inventario → Movimientos y vuelve a recibir.</small>' : ''}
    <div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
}
function formRecepcion(id) {
  const o = S.d.compras.find(x => x.id === id);
  const filas = o.detalle.map((l, i) => ({ l, i, pend: Math.round((l.cantidad - l.recibido) * 10000) / 10000, p: (S.d.productos || []).find(x => x.id === l.producto_id) || {} })).filter(x => x.pend > 0);
  abrir(`<h2>Recibir mercancía · ${esc(o.numero)}</h2><div class="sub">Escribe lo que llegó de verdad; puedes recibir en partes. Entra a la bodega «${esc(nom('bodegas', o.bodega_destino_id))}».</div>
    ${filas.map(x => `<div class="fila"><label>${esc(x.p.nombre)}<small class="ej">Pendiente: ${x.pend} ${esc(unidadCod(x.p))}</small></label>
      ${campo({ id:'rc_' + x.i + '_c', l:'Cantidad recibida', t:'num', ej:String(x.pend) }, x.pend)}
      ${x.p.maneja_lote || x.p.maneja_vencimiento ? campo({ id:'rc_' + x.i + '_l', l:'Lote', ej:'L-2026-01' }) + campo({ id:'rc_' + x.i + '_v', l:'Vencimiento' + (x.p.maneja_vencimiento ? '' : ' (si aplica)'), t:'date', r:x.p.maneja_vencimiento, ej:'2027-03-31' }) : ''}</div>`).join('')}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="ocrecibirya" data-p="${esc(o.id)}">Registrar recepción</button></div>`);
}

/* ===== Producción: solicitud de materiales → aprobación → despacho → cierre ===== */
const estOP = o => o.modalidad === 'MAQUILA' && o.estado === 'DESPACHADA' ? 'En poder del maquilador' : (EST_OP[o.estado] || o.estado);
const EST_OP = { SOLICITADA:'Por aprobar', APROBADA:'Aprobada · falta despachar', DESPACHADA:'En producción', CERRADA:'Cerrada', ANULADA:'Anulada' };
/** Línea con los materiales de la orden, cada uno con SU unidad (ej.: Ingrediente A 3.000 g), distinta de la unidad del producto fabricado. */
function matsTxt(o) {
  const L = ((o.solicitud || {}).detalle || []).map(c => { const q = (S.d.productos || []).find(x => x.id === c.componente_id); return q ? `${esc(q.nombre)} <b>${nf(c.cantidad)} ${esc(unidadCod(q))}</b>` : ''; }).filter(Boolean);
  return L.length ? `<div class="sub">Materiales: ${L.join(' · ')}</div>` : '';
}
const ESTP = { AGOTADO: ['Agotado', 'var(--bad)'], BAJO: ['Bajo el mínimo', 'var(--bad)'], ATENCION: ['Atención', 'var(--warn)'], OK: ['Bien', 'var(--ok, #6bbf8a)'] };
async function cargarPanel() { S.d.panel = usaProd() && can('prod_ver') ? await api('produccion.panel').catch(() => null) : null; }
/** Panel para que no se acaben los productos que se fabrican o se mandan a maquilar. */
function vPanelProd() {
  const P = S.d.panel; if (!P) return '<div class="empty">No se pudo cargar el panel. Toca ↻ para reintentar.</div>';
  const pr = id => (S.d.productos || []).find(x => x.id === id) || {}, u = id => unidadCod(pr(id)), dias = d => d === null ? 'Sin consumo reciente' : 'Alcanza para ' + (d < 1 ? 'menos de 1 día' : nf(d) + ' días');
  const tarjeta = x => { const p = pr(x.producto_id), e = ESTP[x.estado];
    const falta = x.materiales.filter(m => m.falta > 0).map(m => `${esc(pr(m.producto_id).nombre)}: faltan ${nf(m.falta)} ${esc(u(m.producto_id))}`);
    return `<div class="al" style="display:block;border-left:3px solid ${e[1]};padding-left:10px;margin-top:10px">
      <div style="display:flex;justify-content:space-between;gap:8px"><span><b>${esc(p.nombre)}</b><div class="sub">${esc(p.sku || '')}</div></span><span style="text-align:right"><b style="font-size:20px;color:${e[1]}">${nf(x.stock)}</b> <small>${esc(unidadCod(p))}</small><div class="sub" style="color:${e[1]}">${e[0]}</div></span></div>
      <div class="sub" style="margin-top:4px">Mínimo ${nf(x.minimo)} · <b>${dias(x.dias_cobertura)}</b>${x.consumo_dia > 0 ? ' · Se vende ' + nf(x.consumo_dia) + ' por día' : ''}</div>
      ${x.en_produccion || x.en_maquila ? `<div class="sub">Ya viene: ${x.en_produccion ? nf(x.en_produccion) + ' en producción' : ''}${x.en_produccion && x.en_maquila ? ' · ' : ''}${x.en_maquila ? nf(x.en_maquila) + ' con el maquilador' : ''}</div>` : ''}
      ${x.sugerido > 0 ? `<div class="ia" style="margin-top:8px"><b>Conviene producir ${nf(x.sugerido)} ${esc(unidadCod(p))}</b><small class="ej">Para cubrir ${x.meta > x.minimo ? '30 días de ventas' : 'el mínimo'} (${nf(x.meta)}), contando lo que ya viene.</small>
        ${falta.length ? `<div style="color:var(--bad);margin-top:4px">⚠ Faltan materiales: ${falta.join(' · ')}</div>` : `<div class="sub" style="margin-top:4px">✓ Los materiales alcanzan${x.puede_producir !== null ? ' (hasta ' + nf(x.puede_producir) + ' ' + esc(unidadCod(p)) + ')' : ''}.</div>`}
        ${puedeProducir() ? `<div class="btns"><button class="btn mini pri" data-a="opdesde" data-p="${esc(x.producto_id)}|${x.sugerido}">Crear orden de ${nf(x.sugerido)}</button></div>` : ''}</div>`
      : `<div class="sub" style="margin-top:4px">${x.puede_producir !== null ? 'Con los materiales actuales puedes fabricar hasta ' + nf(x.puede_producir) + ' ' + esc(unidadCod(p)) + '.' : ''}</div>`}</div>`; };
  const mat = m => { const p = pr(m.producto_id), e = ESTP[m.estado];
    return `<div class="al" style="display:block;border-left:3px solid ${e[1]};padding-left:10px;margin-top:10px">
      <div style="display:flex;justify-content:space-between;gap:8px"><span><b>${esc(p.nombre)}</b>${m.usado_en.length ? `<div class="sub">Se usa en: ${esc(m.usado_en.join(', '))}</div>` : ''}</span><span style="text-align:right;color:${e[1]}"><b style="font-size:18px">${nf(m.stock)}</b> <small>${esc(unidadCod(p))}</small><div class="sub" style="color:${e[1]}">${e[0]}</div></span></div>
      <div class="sub" style="margin-top:4px">Mínimo ${nf(m.minimo)} · <b>${dias(m.dias_cobertura)}</b>${m.consumo_dia > 0 ? ' · Se gasta ' + nf(m.consumo_dia) + ' ' + esc(unidadCod(p)) + ' por día' : ''}</div>
      ${m.comprometido ? `<div class="sub" style="${m.no_alcanza_ordenes ? 'color:var(--bad)' : ''}">${m.no_alcanza_ordenes ? '⚠ No alcanza para las órdenes ya pedidas: ' : 'Apartado para órdenes ya pedidas: '}${nf(m.comprometido)} ${esc(unidadCod(p))}</div>` : ''}
      ${m.por_llegar || m.en_terceros ? `<div class="sub">${m.por_llegar ? 'Por llegar (compras abiertas): ' + nf(m.por_llegar) : ''}${m.por_llegar && m.en_terceros ? ' · ' : ''}${m.en_terceros ? 'Con el maquilador: ' + nf(m.en_terceros) : ''}</div>` : ''}
      ${m.sugerido_compra > 0 ? `<div class="ia" style="margin-top:8px"><b>Conviene comprar ${nf(m.sugerido_compra)} ${esc(unidadCod(p))}</b><small class="ej">Para cubrir 30 días de fabricación y las órdenes ya pedidas, contando lo que ya viene.</small>${puedeComprar() ? `<div class="btns"><button class="btn mini pri" data-a="compradesde" data-p="${esc(m.producto_id)}|${m.sugerido_compra}">Solicitar compra de ${nf(m.sugerido_compra)}</button></div>` : ''}</div>` : ''}</div>`; };
  const n = P.productos.filter(x => x.estado !== 'OK').length, nm = P.materiales.filter(x => x.estado !== 'OK' || x.sugerido_compra > 0).length;
  return `<div class="sub">Lo que fabricas o mandas a maquilar, qué tan rápido se vende y si los materiales alcanzan. Calculado con los últimos ${P.dias_analizados} días.</div>
    <h2 style="margin-top:14px">Productos que fabricas ${n ? `<small style="color:var(--warn)">· ${n} por atender</small>` : ''}</h2>
    ${P.productos.length ? P.productos.map(tarjeta).join('') : '<div class="empty">Aún no hay productos con composición. Créalos en Productos → Producto terminado.</div>'}
    <h2 style="margin-top:20px">Materiales e insumos ${nm ? `<small style="color:var(--warn)">· ${nm} por reponer</small>` : ''}</h2>${P.materiales.length ? P.materiales.map(mat).join('') : '<div class="empty">Sin materiales todavía.</div>'}`;
}
function vProduccion() {
  const L0 = S.d.prod || [], L = aplicaFlt('produccion', L0), V = S.prodVista || (S.d.panel ? 'panel' : 'ordenes');
  const vistas = S.d.panel ? `<div class="chips">${[['panel', 'Panel'], ['ordenes', 'Órdenes']].map(([k, l]) => `<button class="chip ${V === k ? 'on' : ''}" data-a="pvista" data-p="${k}">${l}</button>`).join('')}</div>` : '';
  if (S.d.panel && V === 'panel') return vistas + vPanelProd();
  return vistas + chipsFlt('produccion') + (L.length ? L.map(o => { const p = (S.d.productos || []).find(x => x.id === o.producto_id) || {};
    return `<button class="item ${o.estado === 'ANULADA' ? 'off' : ''}" data-a="opdet" data-p="${esc(o.id)}"><span><b>${esc(o.numero)}</b> · ${esc(p.nombre || '')}
      <div class="sub">${esc(fechaCorta(o.fecha_inicio))} · ${esc(nom('bodegas', o.bodega_pt_id))}</div>${matsTxt(o)}<div><span class="tag ${['APROBADA', 'DESPACHADA'].includes(o.estado) ? 'f' : ''}">${estOP(o)}</span>${o.modalidad === 'MAQUILA' ? `<span class="tag">Maquila · ${esc(nom('proveedores', o.tercero_id))}</span>` : ''}</div></span>
      <span class="qty">${o.estado === 'CERRADA' ? o.cantidad_producida : o.cantidad_planificada}<small>${esc(unidadCod(p))}</small></span></button>`; }).join('')
    : vacio('produccion', L0, 'Todavía no hay órdenes de producción. Toca + para fabricar un producto terminado.'));
}
function formOP(pidPre, cantPre) {
  const pts = (S.d.productos || []).filter(p => on(p) && p.tipo === 'PRODUCTO_TERMINADO' && (S.d.recetas || []).some(r => r.producto_id === p.id));
  if (!pts.length) return toast('Primero crea un producto terminado con su composición: Productos → + → Producto terminado → «¿De qué está hecho?».', true);
  abrir(`<h2>Nueva orden de producción</h2><div class="sub">Calculamos los materiales con la composición del producto. ${can('prod_aprobar') ? 'Después de crearla podrás aprobarla enseguida.' : 'Un administrador debe aprobar la solicitud de materiales antes de despachar.'}</div>
    ${campo({ id:'pr_mod', l:'¿Quién lo fabrica?', t:'sel', o:() => [['PROPIA', 'Nosotros, en nuestra planta'], ['MAQUILA', 'Una empresa externa (maquila)']], ay:'Con maquila, le enviamos los ingredientes e insumos al maquilador y llevamos el control de lo que usa, devuelve y entrega.' }, 'PROPIA')}
    <div id="mq" style="display:none">${campo({ id:'pr_ter', l:'Empresa externa (maquilador)', t:'sel', o:() => (S.d.proveedores || []).filter(x => on(x) && x.maquilador).map(x => [x.id, x.nombre]), ej:'Empaques y Maquilas SAS', ay:'Si no aparece, créala en Listas → Proveedores y marca «Presta servicio de maquila».' })}
      ${campo({ id:'pr_cs', l:'Costo del servicio (total)', t:'num', ej:'50000', ay:'Opcional: lo puedes ajustar al recibir el producto. Se suma al costo del producto.' })}</div>
    ${campo({ id:'pr_prod', l:'¿Qué vas a fabricar?', t:'sel', o:() => pts.map(p => [p.id, p.nombre]), r:1, ej:'Pan' })}
    ${campo({ id:'pr_cant', l:'Cantidad a fabricar', t:'num', r:1, ej:'20' })}
    ${campo({ id:'pr_bmp', l:'Bodega de donde salen los materiales', t:'sel', o:bodegasActivas, r:1, ej:'Materias primas' })}
    ${campo({ id:'pr_bpt', l:'Bodega donde entra el producto terminado', t:'sel', o:bodegasActivas, r:1, ej:'Producto terminado' })}
    <div id="pv"></div>${campo({ id:'pr_notas', l:'Notas', ej:'Pedido de la tienda del centro' })}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="opguardar">Crear orden</button></div>`);
  // bodegas sugeridas según su finalidad (si hay una sola de cada tipo)
  const porFin = f => (S.d.bodegas || []).filter(b => on(b) && b.finalidad === f);
  [['pr_bmp', 'MATERIA_PRIMA'], ['pr_bpt', 'PRODUCTO_TERMINADO']].forEach(([id, f]) => { const x = $('#' + id), L = porFin(f); if (x && !x.value && L.length === 1) x.value = L[0].id; });
  if (pidPre) { const a = $('#pr_prod'), c = $('#pr_cant'); if (a) a.value = pidPre; if (c && cantPre) c.value = cantPre; }
  previewOP();
}
/** Muestra los materiales que se necesitan y si alcanzan en la bodega elegida. */
function previewOP() {
  const el = $('#pv'); if (!el) return;
  const rec = (S.d.recetas || []).find(r => r.producto_id === val('pr_prod')), cant = Number(val('pr_cant')), b = val('pr_bmp');
  if (!rec || !(cant > 0)) { el.innerHTML = ''; return; }
  const f = cant / (Number(rec.rendimiento) || 1), st = (S.d.stock || {}).stock || [];
  const pp = (S.d.productos || []).find(x => x.id === val('pr_prod')) || {};
  el.innerHTML = `<h2 style="margin-top:14px">Materiales necesarios</h2><div class="sub">Para fabricar <b>${nf(cant)} ${esc(unidadCod(pp))}</b> de ${esc(pp.nombre || '')}. Si no es lo que esperas, revisa la composición del producto.</div>` + rec.componentes.map(c => {
    const p = (S.d.productos || []).find(x => x.id === c.componente_id) || {}, need = Math.round(c.cantidad * f * (1 + (Number(c.merma_pct) || 0) / 100) * 10000) / 10000;
    const hay = b && !restr() ? st.filter(s => s.producto_id === c.componente_id && s.bodega_id === b).reduce((a, s) => a + Number(s.cantidad), 0) : null;
    return `<div class="bd"><span>${esc(p.nombre)}</span><span class="${hay !== null && hay < need ? 'err' : ''}"><b>${need}</b> ${esc(unidadCod(p))}${hay !== null ? ` · hay ${hay}` : ''}</span></div>`;
  }).join('');
}
function opDet(id) {
  const o = (S.d.prod || []).find(x => x.id === id), p = (S.d.productos || []).find(x => x.id === o.producto_id) || {}, rol = S.emp.rol, mq = o.modalidad === 'MAQUILA', ter = mq ? nom('proveedores', o.tercero_id) : '';
  const plan = o.solicitud.detalle || [], cons = o.consumo ? o.consumo.lineas || [] : [], docs = (S.d.movs || []).filter(m => m.origen_id === o.id), res = o.consumo && o.consumo.resumen;
  const desp = c => cons.filter(x => x.componente_id === c).reduce((a, x) => a + x.cantidad, 0), unidad = esc(unidadCod(p)), pasoAnular = ['SOLICITADA', 'APROBADA'].includes(o.estado);
  const comps = [...new Set(cons.map(l => l.componente_id))], nombreC = c => (S.d.productos || []).find(x => x.id === c) || {};
  const costoU = o.consumo && o.cantidad_producida ? ((o.consumo.costo_consumido !== undefined ? o.consumo.costo_consumido + (Number(o.costo_servicio) || 0) + (Number(o.consumo.costo_adicional) || 0) : o.consumo.costo_total) / o.cantidad_producida) : 0;
  const envio = (S.d.movs || []).find(m => m.tipo === 'ENVIO_MAQUILA' && m.origen_id === o.id);
  abrir(`<h2>${esc(o.numero)} · ${esc(p.nombre || '')}</h2>
    <div class="sub">${esc(estOP(o))} · ${o.cantidad_planificada} ${unidad}${mq ? ` · <b>Maquila: ${esc(ter)}</b>` : ''}<br>Materiales de «${esc(nom('bodegas', o.bodega_mp_id))}» → ${mq ? 'maquilador → ' : ''}producto en «${esc(nom('bodegas', o.bodega_pt_id))}»${o.notas ? '<br>' + esc(o.notas) : ''}</div>
    <h2 style="margin-top:14px">Materiales · solicitud ${esc(o.solicitud.numero || '')}</h2>
    ${plan.map(c => { const pc = nombreC(c.componente_id); return `<div class="bd"><span>${esc(pc.nombre)}</span><span>Solicitado <b>${c.cantidad}</b> ${esc(unidadCod(pc))}${cons.length ? ` · ${mq ? 'enviado' : 'despachado'} <b>${desp(c.componente_id)}</b>` : ''}</span></div>`; }).join('')}
    ${mq && o.estado === 'DESPACHADA' ? `<div class="sub" style="margin-top:8px">Este material está <b>en poder de ${esc(ter)}</b>${envio ? ' desde el ' + esc(fechaCorta(envio.fecha)) : ''}. Sigue siendo tuyo y con sus lotes: lo ves en Inventario → En terceros.</div>` : ''}
    ${docs.length ? `<div class="sub" style="margin-top:10px">Documentos: ${docs.map(m => esc((TIPO_MOV[m.tipo] || m.tipo) + ' ' + m.numero)).join(' · ')}</div>` : ''}
    ${o.estado === 'CERRADA' ? `<div class="sub" style="margin-top:10px">Producidas <b>${o.cantidad_producida}</b> ${unidad} · merma ${o.merma_total}${costoU ? ' · costo por unidad ' + fmt(costoU) + ' ' + esc(moneda()) : ''}${mq && Number(o.costo_servicio) ? ' (incluye servicio de ' + fmt(o.costo_servicio) + ')' : ''}</div>` : ''}
    ${o.estado === 'CERRADA' && res ? `<h2 style="margin-top:14px">Control de materiales</h2><small class="ej">Lo consumido se compara con lo que la receta esperaba para lo producido más la merma.</small>
      ${res.map(r => { const pc = nombreC(r.componente_id), dif = r.consumido - r.esperado, alerta = r.esperado > 0 && Math.abs(dif) > r.esperado * 0.05;
        return `<div class="bd"><span>${esc(pc.nombre)}<div class="sub">Enviado ${r.enviado} ${esc(unidadCod(pc))} · devuelto ${r.devuelto} ${esc(unidadCod(pc))}</div></span><span class="${alerta ? 'err' : ''}" style="text-align:right">Consumido <b>${r.consumido} ${esc(unidadCod(pc))}</b><div class="sub">esperado ${r.esperado} ${esc(unidadCod(pc))}${alerta ? ' · ' + (dif > 0 ? 'usó ' + fmt(dif) + ' ' + unidadCod(pc) + ' de más' : 'usó ' + fmt(-dif) + ' ' + unidadCod(pc) + ' de menos') : ''}</div></span></div>`; }).join('')}` : ''}
    ${(can('prod_aprobar') && o.estado === 'SOLICITADA') || (can('prod_anular') && pasoAnular) ? campo({ id:'op_motivo', l:'Motivo (para rechazar o anular)', ej:'Falta definir la receta' }) : ''}
    <div class="btns">${can('prod_aprobar') && o.estado === 'SOLICITADA' ? `<button class="btn pri" data-a="opaprobar" data-p="${esc(o.id)}|1">Aprobar solicitud</button><button class="btn" data-a="opaprobar" data-p="${esc(o.id)}|0">Rechazar</button>` : ''}
      ${o.estado === 'APROBADA' && can('prod_despachar') ? `<button class="btn pri" data-a="opdespachar" data-p="${esc(o.id)}">${mq ? 'Enviar materiales al maquilador' : 'Despachar materiales'}</button>` : ''}</div>
    ${o.estado === 'DESPACHADA' && can('prod_cerrar') ? `<h2 style="margin-top:14px">${mq ? 'Recibir el producto del maquilador' : 'Registrar la producción'}</h2>
      ${campo({ id:'op_prod', l:'Cantidad producida', t:'num', r:1, ej:'19', ay:mq ? 'Unidades buenas que entrega el maquilador. Escribe 0 si lo devolvió todo.' : 'Unidades buenas que ingresan a la bodega. Escribe 0 si el lote se perdió: lo despachado queda como pérdida.' }, o.cantidad_planificada)}
      ${campo({ id:'op_merma', l:'Merma (unidades perdidas)', t:'num', ej:'1' })}
      ${mq ? `<h2 style="margin-top:14px">Material que devolvió el maquilador</h2><small class="ej">Lo que no esté devuelto se toma como consumido. Si no devolvió nada, déjalo en 0.</small>
        ${comps.map((c, i) => campo({ id:'dv_' + i, l:`${nombreC(c).nombre} devuelto (de ${desp(c)} ${unidadCod(nombreC(c))} enviados)`, t:'num', ej:'1.5' }, 0)).join('')}
        ${campo({ id:'op_cs', l:'Costo del servicio (total)', t:'num', ej:'50000', ay:'Ajústalo según la factura del maquilador. Se suma al costo del producto.' }, o.costo_servicio || 0)}` : ''}
      ${!mq ? `<h2 style="margin-top:14px">Material que sobró (opcional)</h2><small class="ej">Si no se usó todo lo despachado, anota lo que regresa a la bodega: así el costo del producto es el real. Lo que no anotes se toma como consumido.</small>
        ${comps.map((c, i) => campo({ id:'dv_' + i, l:`${nombreC(c).nombre} que sobró (de ${desp(c)} ${unidadCod(nombreC(c))} despachados)`, t:'num', ej:'1.5' }, 0)).join('')}
        ${campo({ id:'op_cx', l:'Otros costos de fabricación (total, opcional)', t:'num', ej:'30000', ay:'Mano de obra, energía u otros costos de esta orden. Se suman al costo del producto.' }, 0)}` : ''}
      ${campo({ id:'op_lote', l:'Lote del producto (opcional)', ej:o.numero, ay:'Si lo dejas vacío usamos el número de la orden.' })}
      ${campo({ id:'op_venc', l:'Vencimiento' + (p.maneja_vencimiento ? '' : ' (si aplica)'), t:'date', r:p.maneja_vencimiento, ej:'2026-12-30' })}
      ${campo({ id:'op_notas', l:'Notas', ej:'Salió un lote pequeño' })}
      <div class="btns"><button class="btn pri" data-a="opcerrar" data-p="${esc(o.id)}">${mq ? 'Registrar recepción' : 'Registrar producción'}</button></div>` : ''}
    ${can('prod_anular') && pasoAnular ? `<button class="link peligro" data-a="opanular" data-p="${esc(o.id)}">Anular esta orden</button>` : ''}
    ${o.estado === 'DESPACHADA' ? `<small class="ej">${mq ? 'Ya se enviaron materiales: la orden se cierra al recibir lo producido y lo que devuelva el maquilador.' : 'Ya se despacharon materiales: la orden se cierra registrando lo que se produjo.'}</small>` : ''}
    <div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
}

/** Inventario que está en poder de maquiladores, con sus lotes y desde cuándo. */
function vTer() {
  const L = (S.d.prod || []).filter(o => o.modalidad === 'MAQUILA' && o.estado === 'DESPACHADA');
  if (!L.length) return '<div class="empty">No tienes materiales en poder de maquiladores. Cuando envíes una orden de maquila, aquí verás qué tiene cada uno.</div>';
  return L.map(o => {
    const p = (S.d.productos || []).find(x => x.id === o.producto_id) || {}, sums = {}, envio = (S.d.movs || []).find(m => m.tipo === 'ENVIO_MAQUILA' && m.origen_id === o.id);
    (o.consumo.lineas || []).forEach(l => { sums[l.componente_id] = (sums[l.componente_id] || 0) + l.cantidad; });
    return `<button class="item" data-a="opdet" data-p="${esc(o.id)}"><span><b>${esc(nom('proveedores', o.tercero_id))}</b> · ${esc(o.numero)}<div class="sub">${esc(p.nombre || '')} · ${o.cantidad_planificada} ${esc(unidadCod(p))}</div>${matsTxt(o)}
      <div>${Object.keys(sums).map(c => `<span class="tag">${esc(nom('productos', c))}: ${sums[c]}</span>`).join('')}</div>${envio ? `<div class="sub">Enviado el ${esc(fechaCorta(envio.fecha))}</div>` : ''}</span><span class="sub">›</span></button>`;
  }).join('');
}

/* ===== Traslados entre bodegas: solicitado → en tránsito → recibido ===== */
const EST_TR = { SOLICITADO:'Solicitado', EN_TRANSITO:'En tránsito', RECIBIDO:'Recibido', ANULADO:'Anulado' };
const puedeMover = () => canAny('tras_crear', 'aj_crear');
const puedeVender = () => can('ventas_crear');
const fabInv = () => S.inv === 'ex' ? puedeCargar() : S.inv === 'tr' ? can('tras_crear') : S.inv === 'aj' ? can('aj_crear') : false;
/** Rol que solo ve existencias de lo que está bajo el mínimo (el servidor ya envía solo eso). */
const restr = () => !adm() && can('inv_solo_minimos');
/** ¿Hay algo de este producto en la bodega? (sin mostrar cuánto, si el rol no puede verlo) */
const hayEn = (pid, bid) => restr() ? ((S.d.stock || {}).hay || []).some(s => s.producto_id === pid && s.bodega_id === bid) : stockEn(pid, bid) > 0;
const cuantoHay = (p, bid, pre) => restr() ? '' : ` (${pre || 'hay'} ${stockEn(p.id, bid)} ${unidadCod(p)})`;
const stockEn = (pid, bid) => ((S.d.stock || {}).stock || []).filter(s => s.producto_id === pid && s.bodega_id === bid).reduce((a, s) => a + Number(s.cantidad), 0);
const pvActivos = () => (S.d.puntos_venta || []).filter(on);
const trOpts = () => {
  const o = val('tr_o'), de = (S.d.bodegas || []).find(b => b.id === val('tr_d'));
  return o && de ? (S.d.productos || []).filter(p => on(p) && hayEn(p.id, o) && de.categorias.includes(p.categoria_id)).map(p => [p.id, p.nombre + cuantoHay(p, o)]) : [];
};
COLS.tr = [{ k:'producto_id', l:'Producto', t:'sel', o:trOpts }, { k:'cantidad', l:'Cantidad', t:'num' }];

function vTraslados() {
  const L0 = S.d.traslados || [], L = aplicaFlt('traslados', L0);
  return chipsFlt('traslados') + (L.length ? L.map(t => `<button class="item ${t.estado === 'ANULADO' ? 'off' : ''}" data-a="trdet" data-p="${esc(t.id)}"><span><b>${esc(t.numero)}</b> · ${esc(nom('bodegas', t.bodega_origen_id))} → ${esc(nom('bodegas', t.bodega_destino_id))}
    <div class="sub">${esc(fechaCorta(t.fecha))} · ${t.detalle.length} producto${t.detalle.length > 1 ? 's' : ''}</div><div><span class="tag ${t.estado === 'EN_TRANSITO' ? 'f' : ''}">${EST_TR[t.estado] || t.estado}</span></div></span><span class="sub">›</span></button>`).join('')
    : vacio('traslados', L0, 'Todavía no hay traslados. Toca + para mover productos de una bodega a otra.'));
}
function formTraslado() {
  if (bodegasActivas().length < 2 && !adm()) return toast('Necesitas al menos dos bodegas para hacer un traslado.', true);
  S.fil.tr = [{}];
  abrir(`<h2>Nuevo traslado</h2><div class="sub">Mueve productos de una bodega a otra. Sale con una guía de remisión y queda «en tránsito» hasta que la otra bodega lo recibe.</div>
    ${campo({ id:'tr_o', l:'Bodega de origen', t:'sel', o:bodegasActivas, r:1, ej:'Producto terminado' })}
    ${campo({ id:'tr_d', l:'Bodega de destino', t:'sel', o:bodegasActivas, r:1, ej:'Tienda', ay:'Solo podrás elegir productos de las categorías que la bodega de destino guarda.' })}
    <h2 style="margin-top:16px">Productos</h2>${codigoBox('tr')}<div id="fil_tr">${filasHTML('tr')}</div><button type="button" class="btn mini" data-a="filaadd" data-p="tr" style="margin-top:8px">+ Agregar producto</button>
    ${campo({ id:'tr_notas', l:'Notas', ej:'Reposición de la semana' })}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="trguardar">Crear traslado</button></div>`);
}
function trDet(id) {
  const t = (S.d.traslados || []).find(x => x.id === id), docs = (S.d.movs || []).filter(m => m.origen_id === t.id), abierto = ['SOLICITADO', 'EN_TRANSITO'].includes(t.estado);
  abrir(`<h2>${esc(t.numero)} · ${esc(nom('bodegas', t.bodega_origen_id))} → ${esc(nom('bodegas', t.bodega_destino_id))}</h2>
    <div class="sub">${EST_TR[t.estado]} · ${esc(fechaCorta(t.fecha))}${t.notas ? '<br>' + esc(t.notas) : ''}</div>
    <div style="margin-top:10px">${t.detalle.map(l => { const p = (S.d.productos || []).find(x => x.id === l.producto_id) || {};
      return `<div class="bd"><span>${esc(p.nombre)}</span><span>Pedido <b>${l.cantidad}</b> ${esc(unidadCod(p))}${t.estado !== 'SOLICITADO' ? ` · recibido <b>${l.recibido}</b>` : ''}</span></div>`; }).join('')}</div>
    ${docs.length ? `<div class="sub" style="margin-top:10px">Documentos: ${docs.map(m => esc((TIPO_MOV[m.tipo] || m.tipo) + ' ' + m.numero)).join(' · ')}</div>` : ''}
    ${t.estado === 'EN_TRANSITO' ? '<div class="sub" style="margin-top:8px">La mercancía está <b>en tránsito</b>: ya salió del origen y todavía no está en el destino. Puedes recibirla en partes.</div>' : ''}
    ${can('tras_crear') && abierto ? campo({ id:'tr_motivo', l:'Motivo (para anular)', ej:'Se pidió por error', ay: t.estado === 'EN_TRANSITO' ? 'Si anulas, lo que no se haya recibido regresa a la bodega de origen.' : '' }) : ''}
    <div class="btns">${can('tras_despachar') && t.estado === 'SOLICITADO' ? `<button class="btn pri" data-a="trdespachar" data-p="${esc(t.id)}">Despachar (guía de remisión)</button>` : ''}
      ${can('tras_recibir') && t.estado === 'EN_TRANSITO' ? `<button class="btn pri" data-a="trrecibir" data-p="${esc(t.id)}">Recibir en la bodega</button>` : ''}</div>
    ${can('tras_crear') && abierto ? `<button class="link peligro" data-a="tranular" data-p="${esc(t.id)}">Anular este traslado</button>` : ''}
    <div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
}
function formRecepTr(id) {
  const t = S.d.traslados.find(x => x.id === id);
  const filas = t.detalle.map((l, i) => ({ l, i, pend: Math.round((l.cantidad - l.recibido) * 10000) / 10000, p: (S.d.productos || []).find(x => x.id === l.producto_id) || {} })).filter(x => x.pend > 0);
  abrir(`<h2>Recibir · ${esc(t.numero)}</h2><div class="sub">Escribe lo que llegó de verdad a «${esc(nom('bodegas', t.bodega_destino_id))}». Si llega menos, lo pendiente sigue en tránsito.</div>
    ${filas.map(x => campo({ id:'tc_' + x.i, l:`${x.p.nombre} (pendiente ${x.pend} ${unidadCod(x.p)})`, t:'num', ej:String(x.pend) }, x.pend)).join('')}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="trrecibirya" data-p="${esc(t.id)}">Registrar recepción</button></div>`);
}

/* ===== Ventas por punto de venta, con devoluciones ===== */
const MEDIOS = { EFECTIVO:'Efectivo', TARJETA:'Tarjeta', TRANSFERENCIA:'Transferencia', CREDITO:'Crédito', OTRO:'Otro' };
const EST_VT = { CONFIRMADA:'Confirmada', DEVUELTA_PARCIAL:'Devuelta en parte', DEVUELTA:'Devuelta', ANULADA:'Anulada' };
const vtOpts = () => {
  const pv = (S.d.puntos_venta || []).find(x => x.id === val('vt_pv'));
  return pv ? (S.d.productos || []).filter(p => on(p) && ['PRODUCTO_TERMINADO', 'REVENTA'].includes(p.tipo) && hayEn(p.id, pv.bodega_id)).map(p => [p.id, restr() ? p.nombre : `${p.nombre} (hay ${stockEn(p.id, pv.bodega_id)})`]) : [];
};
COLS.vt = [{ k:'producto_id', l:'Producto', t:'sel', o:vtOpts }, { k:'cantidad', l:'Cantidad', t:'num' }, { k:'precio', l:'Precio por unidad', t:'num' }];

/** Pestaña Ventas: si la empresa usa fórmulas, se divide en «Ventas» y «Fórmulas». */
function vVentas() {
  const conF = usaFormulas() && can('formulas_ver'), conV = usaPV() && can('ventas_ver'), E = embDe('ventas'), cur = embActivo('ventas');
  if (!conF && !E.length) return vVentasLista();
  if (!conV) S.vsub = 'formulas'; else if (!conF) S.vsub = 'ventas';
  S.sub = cur;
  const sub = S.vsub === 'formulas' ? 'formulas' : 'ventas', nAb = ((S.d.formulas || {}).items || []).filter(f => ['PENDIENTE', 'PARCIAL'].includes(f.estado)).length;
  const on_ = k => (!cur && sub === k) ? 'on' : '';
  const chips = `<div class="chips">${conV ? `<button class="chip ${on_('ventas')}" data-a="vsub" data-p="ventas">Ventas</button>` : ''}${conF ? `<button class="chip ${on_('formulas')}" data-a="vsub" data-p="formulas">Fórmulas${nAb ? ' (' + nAb + ')' : ''}</button>` : ''}${E.map(k => `<button class="chip ${cur === k ? 'on' : ''}" data-a="emb" data-p="ventas|${k}">${ENT[k].t}</button>`).join('')}</div>`;
  return chips + (cur ? vEntLista(cur) : sub === 'formulas' ? vFormulas() : vVentasLista());
}
function vVentasLista() {
  const L0 = S.d.ventas || [], L = aplicaFlt('ventas', L0);
  return chipsFlt('ventas') + (L.length ? L.map(v => `<button class="item ${v.estado === 'ANULADA' ? 'off' : ''}" data-a="vtdet" data-p="${esc(v.id)}"><span><b>${esc(v.numero)}</b> · ${esc(v.cliente_id ? nom('clientes', v.cliente_id) : 'Mostrador')}
    <div class="sub">${esc(fechaCorta(v.fecha))} · ${esc(nom('puntos_venta', v.punto_venta_id))} · ${esc(MEDIOS[v.medio_pago] || v.medio_pago)}</div><div><span class="tag ${v.estado === 'CONFIRMADA' ? 'f' : ''}">${EST_VT[v.estado] || v.estado}</span></div></span>
    <span class="qty">${fmt(v.total)}<small>${esc(moneda())}</small></span></button>`).join('')
    : vacio('ventas', L0, 'Todavía no hay ventas. Toca + para registrar la primera.'));
}
function formVenta(fid) {
  if (!pvActivos().length && !adm()) return toast('Aún no hay puntos de venta: pídele al administrador que cree uno.', true);
  const fo = fid ? ((S.d.formulas || {}).items || []).find(x => x.id === fid) : null; S.vtFormula = fo ? fo.id : '';
  S.fil.vt = fo ? fo.detalle.filter(l => l.pendiente > 0).map(l => ({ producto_id: l.producto_id, cantidad: l.pendiente, precio: ((S.d.productos || []).find(p => p.id === l.producto_id) || {}).precio })) : [{}];
  abrir(`<h2>${fo ? 'Dispensar fórmula ' + esc(fo.numero) : 'Nueva venta'}</h2>
    ${fo ? `<div class="ia"><b>Paciente: ${esc(nom('clientes', fo.cliente_id))}</b><div class="sub">Se cargó lo que falta por dispensar. Baja la cantidad si hoy entregas solo una parte; el resto queda pendiente en la fórmula.</div></div>` : usaFormulas() && can('formulas_ver') ? '<div class="btns"><button class="btn" data-a="vtformula">Dispensar una fórmula</button></div>' : ''}
    ${campo({ id:'vt_pv', l:'Punto de venta', t:'sel', o:() => pvActivos().map(p => [p.id, p.nombre]), r:1, ej:'Caja 1', ay:'La venta descuenta el inventario de la bodega de este punto.' }, S.emp.pv || (pvActivos().length === 1 ? pvActivos()[0].id : ''))}
    ${fo ? '' : campo({ id:'vt_cli', l:'Cliente', t:'sel', o:() => (S.d.clientes || []).filter(on).map(c => [c.id, c.nombre]), v:'Sin cliente (mostrador)', ej:'Supermercado El Ahorro' })}
    <h2 style="margin-top:16px">Productos</h2>${codigoBox('vt')}<div id="fil_vt">${filasHTML('vt')}</div><button type="button" class="btn mini" data-a="filaadd" data-p="vt" style="margin-top:8px">+ Agregar producto</button>
    ${campo({ id:'vt_desc', l:'Descuento (valor total)', t:'num', ej:'1000' })}
    ${campo({ id:'vt_medio', l:'Medio de pago', t:'sel', o:() => Object.entries(MEDIOS), ej:'Efectivo' }, 'EFECTIVO')}
    <div class="bd" id="vtot" style="margin-top:12px"></div>
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="vtguardar">Registrar venta</button></div>`);
  $('#fil_vt').innerHTML = filasHTML('vt'); // el punto de venta ya viene elegido: se cargan sus productos
  previewVenta();
}
function previewVenta() {
  const el = $('#vtot'); if (!el) return;
  const sub = leerFilas('vt').filter(f => f.producto_id).reduce((a, f) => a + (Number(f.cantidad) || 0) * (Number(f.precio) || 0), 0), desc = Number(val('vt_desc')) || 0;
  el.innerHTML = `<span><b>Total a cobrar</b>${desc ? `<div class="sub">Subtotal ${fmt(sub)} − descuento ${fmt(desc)}</div>` : ''}</span><b>${fmt(Math.max(0, sub - desc))} ${esc(moneda())}</b>`;
}
function vtDet(id) {
  const v = (S.d.ventas || []).find(x => x.id === id), docs = (S.d.movs || []).filter(m => m.origen_id === v.id), hayDev = v.detalle.some(l => l.devuelto > 0);
  abrir(`<h2>${esc(v.numero)} · ${esc(v.cliente_id ? nom('clientes', v.cliente_id) : 'Mostrador')}</h2>
    <div class="sub">${EST_VT[v.estado]} · ${esc(fechaCorta(v.fecha))} · ${esc(nom('puntos_venta', v.punto_venta_id))} · ${esc(MEDIOS[v.medio_pago] || v.medio_pago)}</div>
    <div style="margin-top:10px">${v.detalle.map(l => `<div class="bd"><span>${esc(nom('productos', l.producto_id))}<div class="sub">${l.cantidad} × ${fmt(l.precio)}${l.devuelto ? ' · devueltos ' + l.devuelto : ''}</div></span><b>${fmt(l.cantidad * l.precio)}</b></div>`).join('')}
      ${Number(v.descuento) ? `<div class="bd"><span>Descuento</span><b>−${fmt(v.descuento)}</b></div>` : ''}<div class="bd"><span><b>Total</b></span><b>${fmt(v.total)} ${esc(moneda())}</b></div></div>
    ${v.formula_id ? `<div class="sub" style="margin-top:10px">Dispensada contra la fórmula ${esc((((S.d.formulas || {}).items || []).find(f => f.id === v.formula_id) || {}).numero || '')}</div>` : ''}
    ${docs.length ? `<div class="sub" style="margin-top:10px">Documentos: ${docs.map(m => esc((TIPO_MOV[m.tipo] || m.tipo) + ' ' + m.numero)).join(' · ')}</div>` : ''}
    ${can('ventas_anular') && v.estado === 'CONFIRMADA' && !hayDev ? campo({ id:'vt_motivo', l:'Motivo (para anular la venta)', ej:'Error de digitación' }) : ''}
    <div class="btns">${can('ventas_devolver') && ['CONFIRMADA', 'DEVUELTA_PARCIAL'].includes(v.estado) ? `<button class="btn pri" data-a="vtdevolver" data-p="${esc(v.id)}">Registrar devolución</button>` : ''}</div>
    ${can('ventas_anular') && v.estado === 'CONFIRMADA' && !hayDev ? `<button class="link peligro" data-a="vtanular" data-p="${esc(v.id)}">Anular esta venta</button>` : ''}
    <div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
}
/* ===== Fórmulas de pacientes ===== */
const EST_FOR = { BORRADOR:'Borrador · por firmar', PENDIENTE:'Por dispensar', PARCIAL:'Dispensada en parte', DISPENSADA:'Dispensada', ANULADA:'Anulada', VENCIDA:'Vencida' };
const stockTotal = pid => { const ok = new Set((S.d.bodegas || []).filter(b => on(b) && (['PRODUCTO_TERMINADO', 'MERCANCIA', 'OTRA'].includes(b.finalidad) || (S.d.puntos_venta || []).some(v => on(v) && v.bodega_id === b.id))).map(b => b.id)); return ((S.d.stock || {}).stock || []).filter(s => s.producto_id === pid && ok.has(s.bodega_id)).reduce((a, s) => a + Number(s.cantidad), 0); };
COLS.fo = [{ k:'producto_id', l:'Producto (solo con existencias)', t:'sel', o:() => (S.d.productos || []).filter(p => on(p) && ['PRODUCTO_TERMINADO', 'REVENTA'].includes(p.tipo) && (restr() || (S.d.config || {}).formula_exige_stock === 'false' || stockTotal(p.id) > 0)).map(p => [p.id, restr() ? p.nombre : p.nombre + ' (hay ' + stockTotal(p.id) + ')']) }, { k:'cantidad', l:'Cantidad total formulada', t:'num' },
  { k:'dosis', l:'Dosis (ej. 1 cápsula)' }, { k:'frecuencia', l:'Frecuencia (ej. cada 8 horas)' }, { k:'duracion', l:'Duración (ej. 30 días)' }];
function vFormulas() {
  const F = S.d.formulas || { items: [], necesario: [] }, nBor = F.items.filter(f => f.estado === 'BORRADOR').length;
  const ver = S.flt.formulas || (can('formulas_emitir') && nBor ? 'bor' : can('ventas_crear') ? 'ab' : 'todas');
  const L = ver === 'todas' ? F.items : ver === 'bor' ? F.items.filter(f => f.estado === 'BORRADOR') : F.items.filter(f => ['PENDIENTE', 'PARCIAL'].includes(f.estado));
  const falta = (F.necesario || []).filter(x => !x.alcanza);
  return `<div class="chips">${[['ab', 'Por dispensar'], ...(nBor || can('formulas_emitir') ? [['bor', 'Por firmar' + (nBor ? ' (' + nBor + ')' : '')]] : []), ['todas', 'Todas']].map(([k, l]) => `<button class="chip ${ver === k ? 'on' : ''}" data-a="flt" data-p="formulas|${k}">${l}</button>`).join('')}</div>`
    + (falta.length ? `<div class="ia"><b>No alcanza para las fórmulas pendientes</b>${falta.map(x => `<div class="sub">${esc(nom('productos', x.producto_id))}: faltan ${Math.round((x.pendiente - x.en_stock) * 10000) / 10000} (pendiente ${x.pendiente}, hay ${x.en_stock})</div>`).join('')}</div>` : '')
    + (L.length ? L.map(f => `<button class="item ${['ANULADA', 'VENCIDA'].includes(f.estado) ? 'off' : ''}" data-a="fordet" data-p="${esc(f.id)}"><span><b>${esc(f.numero)}</b> · ${esc(nom('clientes', f.cliente_id))}
      <div class="sub">${esc(fechaCorta(f.fecha))}${f.estado === 'BORRADOR' ? '' : ' · vigente hasta ' + esc(fechaCorta(f.vigente_hasta))} · ${f.detalle.length} ${f.detalle.length === 1 ? 'producto' : 'productos'}${f.total != null ? ' · ' + esc(valFor(f.total)) : ''}</div><div><span class="tag ${['PENDIENTE', 'PARCIAL', 'BORRADOR'].includes(f.estado) ? 'f' : ''}">${EST_FOR[f.estado] || f.estado}</span>${f.preparada_por && f.preparada_por !== f.medico ? `<span class="tag">Preparada por ${esc(f.preparada_por)}</span>` : ''}</div></span><span class="sub">›</span></button>`).join('')
      : `<div class="empty">${F.items.length ? (ver === 'bor' ? 'No hay fórmulas esperando firma.' : 'No hay fórmulas por dispensar. Cambia a «Todas» para ver el historial.') : 'Todavía no hay fórmulas.' + (can('formulas_crear') ? ' Toca + para formular a un paciente.' : '')}</div>`);
}
const conValores = () => (S.d.config || {}).formula_muestra_valores === 'true';
const valFor = n => '$' + fmt(n) + ' ' + moneda();
/** Valor de cada producto formulado y total, mientras se llena la fórmula (precio × cantidad). */
function foTotal() {
  const box = $('#fo_total'); if (!box) return;
  const L = []; for (let i = 0; $('#fo_' + i + '_producto_id'); i++) { const p = (S.d.productos || []).find(x => x.id === val('fo_' + i + '_producto_id')), c = Number(val('fo_' + i + '_cantidad')) || 0; if (p && c > 0) L.push({ p, c, v: Math.round(c * (Number(p.precio) || 0) * 10000) / 10000 }); }
  const tot = Math.round(L.reduce((a, x) => a + x.v, 0) * 10000) / 10000;
  box.innerHTML = L.length ? L.map(x => `<div class="bd"><span>${esc(x.p.nombre)}<div class="sub">${fmt(x.c)} × ${esc(valFor(Number(x.p.precio) || 0))}</div></span><b>${esc(valFor(x.v))}</b></div>`).join('') + `<div class="bd"><span><b>Valor total de lo formulado</b></span><b>${esc(valFor(tot))}</b></div>` : '<small class="ej">Aquí verás el valor de cada producto y el total de la fórmula.</small>';
}
['input', 'change', 'click'].forEach(ev => document.addEventListener(ev, () => { if ($('#fo_total')) setTimeout(foTotal, 0); }));
function formFormula() {
  if (!(S.d.clientes || []).some(on) && !puedeQC('cliente')) return toast('Aún no hay pacientes registrados.', true);
  S.fil.fo = [{}]; const dias = (S.d.config || {}).formula_vigencia_dias || 30;
  const firma = can('formulas_emitir'), profs = (S.d.formulas || {}).profesionales || [];
  if (!firma && !profs.length) return toast('Aún no hay un profesional que pueda firmar. Pídele al administrador que agregue uno en Configuración → Equipo (rol Profesional de salud).', true);
  abrir(`<h2>${firma ? 'Nueva fórmula' : 'Preparar fórmula'}</h2><div class="sub">La fórmula no descuenta inventario: se va dispensando cuando el paciente compra (todo o por partes).${firma ? '' : ' Quedará como borrador a nombre del profesional que elijas; solo vale cuando él la firme.'}</div>
    ${firma ? '' : campo({ id:'fo_med', l:'Profesional que firmará', t:'sel', o:() => profs.map(x => [x.id, x.nombre + (x.registro ? ' · ' + x.registro : '')]), r:1, ej:'Dr. Luis Pérez' }, profs.length === 1 ? profs[0].id : '')}
    ${campo({ id:'fo_cli', l:'Paciente', t:'sel', o:() => (S.d.clientes || []).filter(on).map(c => [c.id, c.nombre + (c.nit ? ' · ' + c.nit : '') + (c.categoria_paciente ? ' · ' + c.categoria_paciente : '')]), r:1, ej:'Juan Pérez', ay:'Los pacientes son los clientes. Si no está, créalo en Listas → Clientes.' })}
    <small class="ej" id="fo_catinfo"></small>
    <h2 style="margin-top:16px">Productos formulados</h2><small class="ej">Si el producto tiene posología, la dosis y la cantidad se completan según la categoría del paciente; puedes cambiarlas.</small><div id="fil_fo">${filasHTML('fo')}</div><button type="button" class="btn mini" data-a="filaadd" data-p="fo" style="margin-top:8px">+ Agregar producto</button>
    ${conValores() ? '<div id="fo_total" class="ia" style="margin-top:12px"></div>' : ''}
    ${campo({ id:'fo_notas', l:'Indicaciones generales', ej:'Tomar con las comidas' })}
    ${campo({ id:'fo_dias', l:'Vigencia (días)', t:'num', ej:String(dias), ay:'Pasado este tiempo la fórmula ya no se puede dispensar.' }, dias)}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="forguardar">${firma ? 'Guardar fórmula' : 'Guardar borrador'}</button></div>`);
}
function forDet(id) {
  const f = ((S.d.formulas || {}).items || []).find(x => x.id === id); if (!f) return;
  const abierta = ['PENDIENTE', 'PARCIAL'].includes(f.estado), bor = f.estado === 'BORRADOR', nada = f.detalle.every(l => !l.dispensado), yo = S.usuario && S.usuario.id;
  const puedeFirmar = bor && can('formulas_emitir') && (adm() || f.medico_id === yo), puedeAnular = ((can('formulas_anular') && (abierta || bor)) || (bor && f.creada_por === yo)) && nada;
  abrir(`<h2>${esc(f.numero)} · ${esc(nom('clientes', f.cliente_id))}</h2>
    <div class="sub"><span class="tag ${abierta || bor ? 'f' : ''}">${EST_FOR[f.estado] || f.estado}</span> · ${esc(fechaCorta(f.fecha))}${bor ? '' : ' · vigente hasta ' + esc(fechaCorta(f.vigente_hasta))}${f.medico ? ' · ' + esc(f.medico) : ''}${f.preparada_por && f.preparada_por !== f.medico ? ' · preparada por ' + esc(f.preparada_por) : ''}${f.categoria_paciente ? ' · Paciente ' + esc(f.categoria_paciente) : ''}</div>
    ${f.notas ? `<div class="sub" style="margin-top:6px">${esc(f.notas)}</div>` : ''}
    <div style="margin-top:10px">${f.detalle.map(l => `<div class="bd"><span>${esc(nom('productos', l.producto_id))}<div class="sub">${esc([l.dosis, l.frecuencia, l.duracion].filter(Boolean).join(' · '))}</div></span><span style="text-align:right"><b>${l.pendiente}</b> por dispensar<div class="sub">formulado ${l.cantidad} · dispensado ${l.dispensado}</div>${l.valor !== undefined ? `<div class="sub">${esc(valFor(l.precio))} c/u · <b>${esc(valFor(l.valor))}</b></div>` : ''}</span></div>`).join('')}${f.total != null ? `<div class="bd"><span><b>Valor total de lo formulado</b></span><b>${esc(valFor(f.total))}</b></div>` : ''}</div>
    ${puedeAnular ? campo({ id:'fo_motivo', l:bor ? 'Motivo (para descartar el borrador)' : 'Motivo (para anular la fórmula)', ej:'El médico cambió el tratamiento' }) : ''}
    ${puedeFirmar ? '<div class="ia"><b>Esta fórmula espera tu firma</b><small class="ej">Al firmarla queda a tu nombre, empieza su vigencia y ya se puede dispensar.</small></div>' : bor ? '<div class="sub" style="margin-top:8px">Borrador: aún no se puede dispensar.</div>' : ''}
    <div class="btns">${puedeFirmar ? `<button class="btn pri" data-a="foremitir" data-p="${esc(f.id)}">Firmar y emitir</button>` : ''}${abierta && can('ventas_crear') && usaPV() ? `<button class="btn pri" data-a="fordisp" data-p="${esc(f.id)}">Dispensar (vender)</button>` : ''}<button class="btn" data-a="forpdf" data-p="${esc(f.id)}">PDF</button><button class="btn" data-a="forpdfc" data-p="${esc(f.id)}">Compartir</button></div>
    ${puedeAnular ? `<button class="link peligro" data-a="foranular" data-p="${esc(f.id)}">${bor ? 'Descartar este borrador' : 'Anular esta fórmula'}</button>` : ''}
    <div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
}
function formDevolucion(id) {
  const v = S.d.ventas.find(x => x.id === id), pv = (S.d.puntos_venta || []).find(x => x.id === v.punto_venta_id) || {};
  const filas = v.detalle.map((l, i) => ({ l, i, pend: Math.round((l.cantidad - l.devuelto) * 10000) / 10000 })).filter(x => x.pend > 0);
  abrir(`<h2>Devolución · ${esc(v.numero)}</h2><div class="sub">Escribe lo que devuelve el cliente. El producto vuelve a la bodega con su mismo lote.</div>
    ${filas.map(x => campo({ id:'dvt_' + x.i, l:`${nom('productos', x.l.producto_id)} (puede devolver hasta ${x.pend})`, t:'num', ej:'1' })).join('')}
    ${campo({ id:'dvt_bod', l:'¿A qué bodega vuelve?', t:'sel', o:bodegasActivas, ay:'Normalmente a la bodega del punto de venta. Si llegó dañado, elige Cuarentena o Merma.' }, pv.bodega_id)}
    ${campo({ id:'dvt_motivo', l:'Motivo', r:1, ej:'El cliente se arrepintió' })}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="vtdevolverya" data-p="${esc(v.id)}">Registrar devolución</button></div>`);
}

/* ===== Ajustes de inventario (con aprobación) ===== */
const TIPO_AJ = { MERMA:'Merma', DANO:'Daño', PERDIDA:'Pérdida o faltante', SOBRANTE:'Sobrante', CONTEO:'Conteo físico' };
const AY_AJ = { MERMA:'Producto que se pierde en el proceso o se vence. Escribe cuánto se perdió.', DANO:'Producto estropeado o roto. Escribe cuánto.', PERDIDA:'Faltante que no se sabe a dónde fue. Escribe cuánto.',
  SOBRANTE:'Apareció mercancía que no estaba registrada. Escribe cuánto.', CONTEO:'Contaste físicamente. Escribe lo que contaste: el sistema calcula la diferencia con lo que dice el inventario.' };
const EST_AJ = { PENDIENTE:'Por aprobar', APROBADO:'Aprobado', RECHAZADO:'Rechazado' };
const ajOpts = () => {
  const b = (S.d.bodegas || []).find(x => x.id === val('aj_bod')), t = val('aj_tipo');
  return b && t ? (S.d.productos || []).filter(p => on(p) && (['SOBRANTE', 'CONTEO'].includes(t) ? b.categorias.includes(p.categoria_id) : hayEn(p.id, b.id))).map(p => [p.id, p.nombre + cuantoHay(p, b.id, 'sistema:')]) : [];
};
COLS.aj = [{ k:'producto_id', l:'Producto', t:'sel', o:ajOpts }, { k:'cantidad', l:'Cantidad', t:'num' }, { k:'lote', l:'Lote (solo si suma stock)' }, { k:'vencimiento', l:'Vencimiento (solo si suma stock)', t:'date' }];

function vAjustes() {
  const L0 = S.d.ajustes || [], L = aplicaFlt('ajustes', L0);
  return chipsFlt('ajustes') + (L.length ? L.map(a => `<button class="item ${a.estado === 'RECHAZADO' ? 'off' : ''}" data-a="ajdet" data-p="${esc(a.id)}"><span><b>${esc(a.numero)}</b> · ${esc(TIPO_AJ[a.tipo] || a.tipo)}
    <div class="sub">${esc(fechaCorta(a.fecha))} · ${esc(nom('bodegas', a.bodega_id))} · ${esc(a.motivo)}</div><div><span class="tag ${a.estado === 'PENDIENTE' ? 'f' : ''}">${EST_AJ[a.estado] || a.estado}</span></div></span><span class="sub">›</span></button>`).join('')
    : vacio('ajustes', L0, 'Todavía no hay ajustes. Toca + para registrar una merma, un daño, un sobrante o un conteo físico.'));
}
function formAjuste() {
  if (!bodegasActivas().length && !adm()) return toast('Aún no hay bodegas: pídele al administrador que cree una.', true);
  S.fil.aj = [{}];
  const conAprob = (S.d.config || {}).aprobar_ajustes !== 'false';
  abrir(`<h2>Nuevo ajuste de inventario</h2><div class="sub">Corrige diferencias entre lo que dice el sistema y lo que hay de verdad. ${conAprob ? 'Un administrador debe aprobarlo antes de que cambie el inventario.' : 'Se aplica al guardar.'}</div>
    ${campo({ id:'aj_bod', l:'Bodega', t:'sel', o:bodegasActivas, r:1, ej:'Tienda' })}
    ${campo({ id:'aj_tipo', l:'Tipo de ajuste', t:'sel', o:() => Object.entries(TIPO_AJ), r:1, ej:'Merma' })}
    <small class="ej" id="aj_hint">Elige el tipo y te explicamos qué cantidad escribir.</small>
    ${campo({ id:'aj_motivo', l:'Motivo', r:1, ej:'Se cayó una estiba', ay:'Queda registrado en el acta de ajuste.' })}
    <h2 style="margin-top:16px">Productos</h2>${codigoBox('aj')}<div id="fil_aj">${filasHTML('aj')}</div><button type="button" class="btn mini" data-a="filaadd" data-p="aj" style="margin-top:8px">+ Agregar producto</button>
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="ajguardar">${conAprob ? 'Enviar para aprobación' : 'Guardar ajuste'}</button></div>`);
}
function ajDet(id) {
  const a = (S.d.ajustes || []).find(x => x.id === id), res = a.resultado || {};
  abrir(`<h2>${esc(a.numero)} · ${esc(TIPO_AJ[a.tipo] || a.tipo)}</h2>
    <div class="sub">${EST_AJ[a.estado]} · ${esc(nom('bodegas', a.bodega_id))} · ${esc(fechaCorta(a.fecha))}<br>${esc(a.motivo)}</div>
    <div style="margin-top:10px">${a.detalle.map(l => `<div class="bd"><span>${esc(nom('productos', l.producto_id))}${l.sistema !== undefined && l.sistema !== null ? `<div class="sub">Sistema ${l.sistema} · contado ${l.conteo}</div>` : ''}</span><b>${l.signo > 0 ? '+' : '−'}${l.cantidad}</b></div>`).join('')}</div>
    ${res.neg || res.pos ? `<div class="sub" style="margin-top:10px">Actas: ${[res.neg, res.pos].filter(Boolean).map(esc).join(' · ')}</div>` : ''}${res.rechazo ? `<div class="sub" style="margin-top:10px">Motivo del rechazo: ${esc(res.rechazo)}</div>` : ''}
    ${can('aj_aprobar') && a.estado === 'PENDIENTE' ? `${campo({ id:'aj_motivo2', l:'Motivo (para rechazar)', ej:'Hay que volver a contar' })}
      <div class="btns"><button class="btn pri" data-a="ajaprobar" data-p="${esc(a.id)}|1">Aprobar y aplicar</button><button class="btn" data-a="ajaprobar" data-p="${esc(a.id)}|0">Rechazar</button></div>` : ''}
    <div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
}

/* ===== Filtros de las listas ===== */
const FLT = { compras: [['ab', 'Pendientes'], ['todas', 'Todas']], produccion: [['ab', 'En curso'], ['todas', 'Todas']], traslados: [['ab', 'Pendientes'], ['todas', 'Todos']],
  ajustes: [['ab', 'Por aprobar'], ['todas', 'Todos']], ventas: [['hoy', 'Hoy'], ['todas', 'Todas']] };
const ABIERTOS = { compras: ['SOLICITADA', 'APROBADA', 'RECIBIDA_PARCIAL'], produccion: ['SOLICITADA', 'APROBADA', 'DESPACHADA'], traslados: ['SOLICITADO', 'EN_TRANSITO'], ajustes: ['PENDIENTE'] };
const flt = m => S.flt[m] || (m === 'ventas' ? 'hoy' : 'ab');
const chipsFlt = m => `<div class="chips">${FLT[m].map(([k, l]) => `<button class="chip ${flt(m) === k ? 'on' : ''}" data-a="flt" data-p="${m}|${k}">${l}</button>`).join('')}</div>`;
const aplicaFlt = (m, arr) => flt(m) === 'todas' ? arr : m === 'ventas' ? arr.filter(v => new Date(v.fecha).toDateString() === new Date().toDateString()) : arr.filter(x => ABIERTOS[m].includes(x.estado));
const vacio = (m, L0, msg) => `<div class="empty">${L0.length ? 'No hay nada con este filtro. Cambia a «' + FLT[m][1][1] + '» para ver todo el historial.' : msg}${!L0.length && ({ ventas: puedeVender, compras: puedeComprar, produccion: puedeProducir }[m] || (() => false))() ? '<div><button class="btn pri" style="margin-top:12px" data-a="nuevo">+ Crear el primero</button></div>' : ''}</div>`;

/* ===== Resumen: lo que requiere tu atención y las alertas ===== */
const diasPara = f => Math.ceil((new Date(f + 'T00:00:00') - new Date(new Date().toDateString())) / 86400000);
function vResumen() {
  const D = S.d, rol = S.emp.rol, hoy = new Date().toDateString(), n = (arr, ok) => (arr || []).filter(x => ok.includes(x.estado)).length, kp = []; let ventasHoy = null;
  if (usaPV() && can('ventas_ver') && avance().pv) { const vs = (D.ventas || []).filter(v => v.estado !== 'ANULADA' && new Date(v.fecha).toDateString() === hoy); ventasHoy = [fmt(vs.reduce((a, v) => a + Number(v.total), 0)), `Ventas de hoy · ${vs.length} ${vs.length === 1 ? 'venta' : 'ventas'}`]; }
  { if (can('compras_aprobar')) kp.push([n(D.compras, ['SOLICITADA']), 'Compras por aprobar', 'compras', n(D.compras, ['SOLICITADA']) > 0]); if (can('aj_aprobar')) kp.push([n(D.ajustes, ['PENDIENTE']), 'Ajustes por aprobar', 'inventario|aj', n(D.ajustes, ['PENDIENTE']) > 0]);
    if (usaProd() && can('prod_aprobar')) kp.push([n(D.prod, ['SOLICITADA']), 'Órdenes por aprobar', 'produccion', n(D.prod, ['SOLICITADA']) > 0]); }
  if (usaFormulas() && can('formulas_ver')) { const nf = ((D.formulas || {}).items || []).filter(f => ['PENDIENTE', 'PARCIAL'].includes(f.estado)).length; kp.push([nf, 'Fórmulas por dispensar', 'ventas|formulas']); }
  if (usaFormulas() && can('formulas_emitir')) { const nb = ((D.formulas || {}).items || []).filter(f => f.estado === 'BORRADOR' && (adm() || f.medico_id === (S.usuario || {}).id)).length; kp.unshift([nb, 'Fórmulas por firmar', 'ventas|formulas', nb > 0]); }
  if (can('compras_recibir')) kp.push([n(D.compras, ['APROBADA', 'RECIBIDA_PARCIAL']), 'Compras por recibir', 'compras']);
  if (can('tras_despachar')) kp.push([n(D.traslados, ['SOLICITADO']), 'Traslados por despachar', 'inventario|tr']);
  if (can('tras_recibir')) kp.push([n(D.traslados, ['EN_TRANSITO']), 'Traslados en tránsito', 'inventario|tr']);
  if (D.panel && canAny('prod_crear', 'prod_cerrar')) { const k = D.panel.productos.filter(x => x.estado !== 'OK').length, km = D.panel.materiales.filter(x => x.estado !== 'OK' || x.sugerido_compra > 0).length; kp.unshift([km, 'Materiales por reponer', 'produccion|panel', km > 0]); kp.unshift([k, 'Productos por reponer', 'produccion|panel', k > 0]); }
  if (usaProd() && canAny('prod_cerrar', 'prod_despachar')) kp.push([n(D.prod, ['APROBADA', 'DESPACHADA']), 'Producción en curso', 'produccion']);
  const st = (D.stock || {}).stock || [], lotes = (D.stock || {}).lotes || [];
  const bajos = (D.productos || []).filter(p => on(p) && Number(p.stock_minimo) > 0).map(p => ({ p, tot: restr() ? Number(((D.stock || {}).bajos || []).find(x => x.producto_id === p.id)?.total ?? Infinity) : st.filter(s => s.producto_id === p.id).reduce((a, s) => a + Number(s.cantidad), 0) })).filter(x => x.tot <= Number(x.p.stock_minimo)).sort((a, b) => a.tot - b.tot).slice(0, 6);
  const venc = st.map(s => ({ s, l: lotes.find(x => x.id === s.lote_id) })).filter(x => x.l && x.l.fecha_vencimiento && Number(x.s.cantidad) > 0).map(x => ({ ...x, dias: diasPara(x.l.fecha_vencimiento) })).filter(x => x.dias <= 30).sort((a, b) => a.dias - b.dias).slice(0, 8);
  const A = avance(), rap = [usaPV() && puedeVender() && A.pv && A.stock ? ['venta', '🛒', 'Vender'] : null, puedeComprar() && A.proveedores ? ['compra', '📥', 'Comprar'] : null, usaProd() && puedeProducir() && A.recetas ? ['prod', '🏭', 'Producir'] : null,
    usaFormulas() && can('formulas_crear') && A.clientes ? ['formula', '💊', 'Formular'] : null, can('tras_crear') && A.bodegas > 1 && A.stock ? ['traslado', '🔁', 'Trasladar'] : null, can('aj_crear') && A.stock ? ['ajuste', '🛠', 'Ajustar'] : null].filter(Boolean);
  return (rap.length ? `<div class="rapidos" data-n="${rap.length}">${rap.map(r => `<button class="rap" data-a="rapido" data-p="${r[0]}"><span>${r[1]}</span>${r[2]}</button>`).join('')}</div>` : '') + `${ventasHoy ? `<button class="kpi" style="width:100%;margin-top:14px;text-align:left" data-a="ir" data-p="ventas"><b>${esc(ventasHoy[0])} ${esc(moneda())}</b><span>${esc(ventasHoy[1])}</span></button>` : ''}${(() => { const act = kp.filter(k => k[4] || Number(k[0]) > 0); // solo lo que tiene algo pendiente; lo demás no estorba
      return act.length ? `<h2 style="margin-top:18px">Requiere tu atención</h2><div class="kpis">${act.map(k => `<button class="kpi ${k[3] ? 'alerta' : ''}" data-a="ir" data-p="${k[2]}"><b>${esc(k[0])}</b><span>${esc(k[1])}</span></button>`).join('')}</div>` : !A.movs ? '' : '<div class="ia" style="margin-top:14px"><b>✓ Todo al día</b><small class="ej">No hay nada pendiente por aprobar, recibir o despachar.</small></div>'; })()}
    ${can('inv_ver') && A.stock ? '<h2 style="margin-top:22px">Alertas</h2>' : ''}
    ${bajos.length && (!alcanceBod() || restr()) ? `<div class="sub" style="margin-top:6px">Por reponer</div>${bajos.map(x => `<div class="al"><span>${esc(x.p.nombre)}<div class="sub">mínimo ${x.p.stock_minimo} ${esc(unidadCod(x.p))}</div></span><b class="${x.tot <= 0 ? 'err' : ''}" style="color:${x.tot <= 0 ? 'var(--bad)' : 'var(--warn)'}">${x.tot} ${esc(unidadCod(x.p))}</b></div>`).join('')}` : ''}
    ${venc.length ? `<div class="sub" style="margin-top:12px">Vencimientos</div>${venc.map(x => `<div class="al"><span>${esc(nom('productos', x.s.producto_id))}<div class="sub">Lote ${esc(x.l.codigo_lote)} · ${esc(nom('bodegas', x.s.bodega_id))} · ${x.s.cantidad}</div></span><b style="color:${x.dias < 0 ? 'var(--bad)' : 'var(--warn)'}">${x.dias < 0 ? 'Vencido hace ' + (-x.dias) + ' d' : x.dias === 0 ? 'Vence hoy' : 'Vence en ' + x.dias + ' d'}</b></div>`).join('')}` : ''}
    ${!can('inv_ver') || !A.stock || (bajos.length && (!alcanceBod() || restr())) || venc.length ? '' : '<div class="empty">✓ Sin alertas: nada por reponer ni por vencer en los próximos 30 días.</div>'}`;
}

/* ===== Actualizar datos, sin conexión y apariencia ===== */
async function recargarTodo(silencioso) {
  if (!S.emp) return;
  await recargarInv(); render(); if (!silencioso) toast('Datos actualizados');
}
/* ===== Avisos (notificaciones) ===== */
const nSin = () => (S.notif && S.notif.sin_leer) || 0;
const ICO_AV = { FORMULA: '💊', COMPRA: '🛒', OP: '🏭', TRASLADO: '🚚', AJUSTE: '⚖️', PAGO: '💳', PLAN: '⏳', STOCK: '📉', VENCIMIENTOS: '📅', APROBACIONES: '✋' };
const icoAviso = t => ICO_AV[Object.keys(ICO_AV).find(k => String(t).startsWith(k))] || '🔔';
function hace(iso) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? 'ahora' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + (m < 2880 ? ' día' : ' días');
}
/** Pide los avisos al servidor sin mostrar la barra de carga (se usa también en segundo plano). */
async function notifTraer() {
  if (!S.emp || !S.token) return;
  try {
    const r = await fetch(S.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'notif.listar', token: S.token, empresaId: S.emp.id, datos: { empresa_id: S.emp.id } }) });
    const j = await r.json(); if (j.ok) S.notif = j.datos;
  } catch (e) { /* sin conexión: se conserva lo último */ }
}
function abrirCampana() {
  const it = (S.notif && S.notif.items) || [];
  abrir(`<h2>Avisos</h2>${it.length ? `<div class="sub">${nSin() ? nSin() + (nSin() === 1 ? ' sin leer' : ' sin leer') : 'Todo al día'}</div>
    ${nSin() ? '<div class="btns"><button class="btn" data-a="notiftodas">Marcar todo como leído</button></div>' : ''}
    ${it.map(n => `<button class="item aviso ${n.leida ? '' : 'nueva'}" data-a="notifir" data-p="${esc(n.id)}"><span>${icoAviso(n.tipo)} <b>${esc(n.titulo)}</b>${n.prioridad === 'accion' && !n.leida ? ' <span class="tag peligro">Requiere tu acción</span>' : ''}<div class="sub">${esc(n.mensaje || '')}</div><div class="sub">${esc(hace(n.creada_en))}</div></span><span class="sub">›</span></button>`).join('')}`
    : '<div class="empty">No tienes avisos. Aquí aparecerá lo que requiera tu atención: aprobaciones, recepciones, despachos, alertas de stock y vencimientos.</div>'}`);
}
/** Marca el aviso como leído y lleva a la pantalla donde se atiende. */
async function irAviso(id) {
  const n = ((S.notif || {}).items || []).find(x => x.id === id); if (!n) return;
  if (!n.leida) { n.leida = true; S.notif.sin_leer = Math.max(0, nSin() - 1); api('notif.leer', { empresa_id: S.emp.id, id }).catch(() => {}); }
  cerrar(); const [mod, rid] = String(n.ref || '').split('|');
  try {
    if (mod === 'compras') { S.tab = 'compras'; render(); if ((S.d.compras || []).some(x => x.id === rid)) ocDet(rid); }
    else if (mod === 'produccion') { S.tab = 'produccion'; render(); if ((S.d.prod || []).some(x => x.id === rid)) opDet(rid); }
    else if (mod === 'traslados') { S.tab = 'inventario'; S.inv = 'tr'; render(); trDet(rid); }
    else if (mod === 'ajustes') { S.tab = 'inventario'; S.inv = 'aj'; render(); ajDet(rid); }
    else if (mod === 'formulas') { S.tab = 'ventas'; S.vsub = 'formulas'; render(); if (rid && ((S.d.formulas || {}).items || []).some(x => x.id === rid)) forDet(rid); }
    else if (mod === 'plan') { S.tab = 'ajustes'; S.aj = 'plan'; render(); }
    else if (n.tipo === 'STOCK_MINIMO') { S.tab = 'inventario'; render(); }
    else render();
  } catch (e) { render(); toast('Esa gestión ya no está disponible'); }
}
// Al volver a la app y cada 90 s con la pantalla visible se revisan los avisos; si hay nuevos, se actualiza la campana.
setInterval(async () => {
  if (document.hidden || !S.emp || !S.token || $('#bg').classList.contains('on')) return;
  const antes = nSin(); await notifTraer(); if (nSin() !== antes) { const b = $('.camp'); if (b) render(); if (nSin() > antes) toast('Tienes un aviso nuevo 🔔'); }
}, 90000);
function aplicarTema() {
  const t = LS.get('tema') || 'oscuro'; document.documentElement.dataset.tema = t;
  const claro = t === 'claro' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches), m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = claro ? '#F7F4EC' : '#0C0D10';
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.emp && S.token && Date.now() - S.ult > 90000 && !$('#bg').classList.contains('on')) run(() => recargarTodo(true)); });
window.addEventListener('offline', () => { $('#off').style.display = 'block'; });
window.addEventListener('online', () => { $('#off').style.display = 'none'; if (S.emp && S.token) run(() => recargarTodo(true)); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('#sig').classList.contains('on')) { $('#sig').classList.remove('on'); S.firmaP && S.firmaP.ko(new Error('Firma cancelada: no se registró nada.')); } else cerrarUsuario(); }
  if (e.key === 'Enter' && e.target.id === 'fm_clave') { e.preventDefault(); run(async () => { const v = val('fm_clave'); if (!v) throw new Error('Escribe tu contraseña para firmar.'); $('#sig').classList.remove('on'); S.firmaP.ok(v); }); }
});

/* ===== Firma digital (confirmar con contraseña) y firma dibujada ===== */
function pedirFirma() {
  return new Promise((ok, ko) => {
    S.firmaP = { ok, ko };
    $('#sigc').innerHTML = `<div class="emblema" style="width:52px;height:52px;font-size:22px">✍</div><h2 style="text-align:center">Firma digital</h2>
      <div class="sub" style="text-align:center;margin-top:6px">Esta acción deja un documento firmado a tu nombre. Confirma que eres tú escribiendo tu contraseña.</div>
      <label>Tu contraseña<input id="fm_clave" type="password" autocomplete="current-password"></label>
      <div class="btns"><button class="btn" data-a="firmano">Cancelar</button><button class="btn pri" data-a="firmaok">Firmar</button></div>`;
    $('#sig').classList.add('on'); setTimeout(() => { const i = $('#fm_clave'); if (i) i.focus(); }, 60);
  });
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.instalar = e; if (S.tab === 'mas' || S.tab === 'ajustes') render(); });
window.addEventListener('appinstalled', () => { S.instalar = null; toast('¡App instalada! Ábrela desde tu pantalla de inicio.'); });
const esiOS = /iPhone|iPad|iPod/.test(navigator.userAgent), yaInstalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function vCuenta() {
  const t = LS.get('tema') || 'oscuro';
  return `<h2 style="margin-top:12px">${esc(S.usuario.nombre)}</h2><div class="sub">${esc(S.usuario.email)} · ${esc(rolNombre(S.emp.rol))}</div>
    <h2 style="margin-top:20px">Mi firma</h2><small class="ej">Tu firma dibujada acompañará los documentos que emitas. Si tu empresa exige firma digital, además confirmarás con tu contraseña.</small>
    <div style="margin:8px 0">${S.firma ? `<img class="firma-img" alt="Mi firma" src="${esc(S.firma)}"><button class="link peligro" data-a="firmaquitar">Quitar mi firma</button>` : '<div class="sub">Aún no has registrado tu firma.</div>'}</div>
    <canvas id="fcv" class="fcv" width="360" height="140" aria-label="Dibuja tu firma aquí"></canvas>
    <div class="btns"><button class="btn" data-a="firmalimpiar">Borrar</button><button class="btn pri" data-a="firmaguardar">Guardar mi firma</button></div>
    <h2 style="margin-top:24px">Avisos</h2><small class="ej">Los avisos siempre aparecen en la campana 🔔. Además puedes recibir por correo solo lo que requiere tu acción (aprobar, recibir, despachar).</small>
    <div class="tema"><button class="chip ${S.notifCorreo !== false ? 'on' : ''}" data-a="notifcorreo" data-p="1">Recibir por correo</button><button class="chip ${S.notifCorreo === false ? 'on' : ''}" data-a="notifcorreo" data-p="0">Solo en la app</button></div>
    <h2 style="margin-top:24px">Apariencia</h2><div class="tema">${[['oscuro', 'Oscuro elegante'], ['claro', 'Claro perlado'], ['auto', 'Automático']].map(([k, l]) => `<button class="chip ${t === k ? 'on' : ''}" data-a="tema" data-p="${k}">${l}</button>`).join('')}</div>
    ${yaInstalada() ? '' : `<h2 style="margin-top:24px">Instalar la app</h2>${S.instalar ? '<small class="ej">Tendrás un ícono en tu pantalla de inicio y se abrirá a pantalla completa.</small><div class="btns"><button class="btn pri" data-a="instalar">Instalar Inventarios</button></div>'
      : `<small class="ej">${esiOS ? 'En iPhone o iPad: toca el botón Compartir de Safari y elige «Agregar a pantalla de inicio».' : 'En el menú del navegador (⋮) elige «Instalar app» o «Agregar a la pantalla de inicio».'}</small>`}`}
    <div class="btns"><button class="btn" data-a="salir">Cerrar sesión</button></div>`;
}
function iniciarFirma() {
  const c = $('#fcv'); if (!c || !c.getContext) return; const g = c.getContext('2d'); if (!g) return;
  g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#111';
  let dib = false, ult = null; const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.onpointerdown = e => { dib = true; ult = pos(e); c.setPointerCapture(e.pointerId); };
  c.onpointermove = e => { if (!dib) return; const p = pos(e); g.beginPath(); g.moveTo(ult[0], ult[1]); g.lineTo(p[0], p[1]); g.stroke(); ult = p; };
  c.onpointerup = c.onpointercancel = () => { dib = false; };
  S.lienzoVacio = c.toDataURL('image/png');
}
aplicarTema();

/* ===== Eliminar con confirmación ===== */
const AVISO_ELIM = { productos:'Si tiene foto, también se borra.', bodegas:'Se borran también sus categorías asignadas.', campos:'Se borran también los datos que ya se guardaron en ese campo (y sus imágenes).',
  equipo:'Se quita de esta empresa; su cuenta de usuario no se borra.', categorias:'Debe estar sin productos ni bodegas asignadas.' };
function confirmarEliminar(p) {
  const [k, id] = p.split('|'), fuente = k === 'equipo' ? S.d.equipo : S.d[k], reg = (fuente || []).find(x => x.id === id) || {};
  abrir(`<h2>¿Eliminar «${esc(reg.nombre || reg.etiqueta || reg.codigo || reg.email || '')}»?</h2>
    <div class="sub">Se borra de forma definitiva y no se puede deshacer. ${esc(AVISO_ELIM[k] || '')}</div>
    <div class="sub" style="margin-top:8px">Si solo quieres que deje de aparecer, mejor <b>desactívalo</b>: conserva el historial y se puede reactivar.</div>
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn peligro" data-a="eliminarya" data-p="${esc(p)}">Sí, eliminar</button></div>`);
}
async function recargarEnt(ent) { if (ent === 'productos') return recargarInv(); if (ent === 'bodegas') S.d.bodegas = await api('bodegas.listar'); else if (ENT[ent]) S.d[ent] = await api('maestro.listar', { entidad: ent }); }

/* ===== Sesión y flujo ===== */
function salir() { ['token','usuario','emp'].forEach(LS.del); S.token = ''; S.usuario = null; S.emp = null; S.d = {}; S.voc = null; vocabIniciar(null); cerrar(); render(); }
async function iniciar(r) {
  S.token = r.token; S.usuario = r.usuario; LS.set('token', r.token); LS.set('usuario', JSON.stringify(r.usuario));
  await cargarEmpresas();
}
async function cargarEmpresas() {
  [S.empresas, S.plantillas] = await Promise.all([api('empresas.mis'), api('plantillas.listar')]);
  S.platSin = 0; if (S.super) { try { S.platSin = (await api('notif.listar', { empresa_id: '' })).sin_leer; } catch (e) { /* sin avisos de plataforma */ } }
  S.super = !!(await api('plataforma.es').catch(() => ({ super: false }))).super; // dueño de la plataforma
  S.emp = null; LS.del('emp'); render();
  if (!S.empresas.length) formEmpresa();
}
/** Marca un paso de la configuración inicial como hecho cuando la persona ya hizo lo que el paso pide (sin que tenga que marcarlo a mano). */
async function marcarPaso(k) { if (!adm() || (S.d.config || {})[k] === 'true') return; try { await api('config.guardar', { clave: k, valor: 'true' }); S.d.config = Object.assign({}, S.d.config, { [k]: 'true' }); } catch (e) { /* no es crítico */ } }
async function recargarConfig() { [S.d.config, S.d.equipo] = await Promise.all([api('config.listar'), adm() ? api('equipo.listar') : []]); await cargarPanel(); }
async function entrar(e) {
  S.plant = undefined; S.alm = null; S.cmp = null; S.planes = null; S.plan = null; S.voc = null; vocabIniciar(null); S.emp = e; LS.set('emp', JSON.stringify(e)); S.avisoServ = ''; S.d = {};
  await recargarInv();
  S.tab = primeraTab(); S.aj = 'func'; cerrar(); render();
  if (S.avisoServ) toast('El servidor está desactualizado: ' + S.avisoServ, true);
}
function ir([tab, sub]) { if (tab === 'catalogos') { tab = LEGADO[sub] || 'productos'; }
  S.emb = S.emb || {}; if (sub && (EMB[tab] || []).includes(sub)) S.emb[tab] = sub; else if (tab === 'productos' || tab === 'compras') S.emb[tab] = ''; S.tab = tab; if (tab === 'ventas' && sub) S.vsub = sub; if (tab === 'produccion' && sub) S.prodVista = sub; if (tab === 'inventario' && sub) S.inv = sub; if (tab === 'ajustes') S.aj = sub || 'func'; render(); }

/* ===== Fase 5: documentos (ver, PDF, compartir) y reportes ===== */
const nf = (n, dec) => Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: dec === undefined ? 4 : dec });
const ESTADOS_MAL = ['Vencido', 'Agotado', 'Urgente', 'Bajo el mínimo', 'Baja', 'Sin movimiento'];
/** Tabla responsiva (se desliza de lado en el celular). cols: [{t, n:numérica, m:dinero}] */
function tablaHTML(cols, filas, pie) {
  const c = (v, k) => v === '' || v === null || v === undefined ? '' : cols[k].n ? nf(v, cols[k].m ? 2 : 4) : ESTADOS_MAL.includes(v) ? `<span class="pill mal">${esc(v)}</span>` : esc(v);
  return `<div class="tw"><table class="tb"><thead><tr>${cols.map(x => `<th${x.n ? ' class="r"' : ''}>${esc(x.t)}</th>`).join('')}</tr></thead><tbody>${
    filas.length ? filas.map(f => `<tr>${f.map((v, k) => `<td${cols[k].n ? ' class="r"' : ''}>${c(v, k)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="empty">Sin registros.</td></tr>`}</tbody>${
    (pie || []).length ? `<tfoot>${pie.map(x => `<tr><td colspan="${cols.length - 1}" class="r"><b>${esc(x[0])}</b></td><td class="r"><b>${x[2] ? nf(x[1], 2) : esc(x[1])}</b></td></tr>`).join('')}</tfoot>` : ''}</table></div>`;
}
/** Descarga o comparte un PDF. Si el navegador bloquea compartir tras la espera, el segundo toque comparte al instante. */
S.pdfs = S.pdfs || {};
async function bajarPdf(accion, datos, compartir) {
  const k = accion + JSON.stringify(datos);
  let file = S.pdfs[k];
  if (!file) {
    const r = await api(accion, datos), bytes = Uint8Array.from(atob(r.base64), ch => ch.charCodeAt(0));
    file = S.pdfs[k] = new File([bytes], r.nombre, { type: 'application/pdf' }); setTimeout(() => delete S.pdfs[k], 120000);
  }
  if (compartir && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: file.name }); return; }
    catch (e) { if (e.name === 'AbortError') return; if (e.name === 'NotAllowedError') return toast('PDF listo. Pulsa «Compartir» otra vez para enviarlo.'); }
  }
  const u = URL.createObjectURL(file), a = document.createElement('a'); a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
  toast(compartir ? 'Tu navegador no deja compartir archivos: se descargó el PDF.' : 'PDF descargado: búscalo en tus descargas.');
}
const botonesPdf = (a, id) => `<div class="btns"><button class="btn" data-a="${a}" data-p="${esc(id)}|d">⬇ Descargar PDF</button><button class="btn pri" data-a="${a}" data-p="${esc(id)}|c">↗ Compartir</button></div>`;

function listaDocs() {
  const q = norm(($('#qd') || {}).value || ''), L = (S.d.docs || []).filter(x => !q || norm([x.numero, x.etiqueta, x.usuario].join(' ')).includes(q));
  return L.length ? L.map(x => `<button class="item" data-a="docver" data-p="${esc(x.id)}"><span><b>${esc(x.etiqueta)}</b> · ${esc(x.numero)}
    <div class="sub">${esc(new Date(x.fecha).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }))}${x.usuario ? ' · ' + esc(x.usuario) : ''}${x.firmado ? ' · ✍ firmado' : ''}</div></span><span class="sub">›</span></button>`).join('')
    : `<div class="empty">${(S.d.docs || []).length ? 'Ningún documento coincide con tu búsqueda.' : 'Aún no hay documentos. Se crean solos con cada compra, producción, traslado, venta o ajuste.'}</div>`;
}
const vDocs = () => `<input id="qd" type="search" placeholder="Buscar por número o tipo. Ej.: OC-000001 o Comprobante"><div id="lista_d">${listaDocs()}</div>`;

async function verDoc(id) {
  const v = await api('documentos.ver', { id });
  abrir(`<h2>${esc(v.titulo)}</h2><div class="sub">${esc(v.numero)} · ${esc(new Date(v.fecha).toLocaleString('es-CO'))}${v.usuario ? ' · ' + esc(v.usuario) : ''}</div>
    <div style="margin-top:10px">${(v.datos || []).map(x => `<div class="bd"><span class="sub">${esc(x[0])}</span><b style="text-align:right">${esc(x[1])}</b></div>`).join('')}</div>
    ${(v.tablas || []).map(t => tablaHTML(t.cols, t.filas, t.pie)).join('')}${v.notas ? `<div class="sub">${esc(v.notas)}</div>` : ''}
    ${v.firma ? `<div class="sub" style="margin-top:10px">✍ ${esc(v.firma)}</div>` : ''}
    ${botonesPdf('docpdf', v.id)}<div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
}

const REPS = [
  ['EXISTENCIAS', '📦', 'Existencias', 'Cuánto hay de cada producto en cada bodega y cuánto vale.'],
  ['MINIMOS', '⚠️', 'Stock mínimo', 'Qué productos se están agotando y hay que reponer.'],
  ['VENCIMIENTOS', '⏳', 'Vencimientos', 'Lotes vencidos o que vencen pronto, con su valor en riesgo.'],
  ['ROTACION', '🔄', 'Rotación', 'Qué se vende o consume rápido y qué está quieto.'],
  ['VALORIZACION', '💰', 'Valorización', 'Cuánto dinero tienes invertido en inventario, por categoría y bodega.'],
  ['TRAZ_ATRAS', '⏪', 'Trazabilidad hacia atrás', 'De un lote de producto: con qué materiales y de qué proveedor salió.'],
  ['TRAZ_ADELANTE', '⏩', 'Trazabilidad hacia adelante', 'De un lote de material: en qué productos terminó y a qué clientes llegó.']];
const vRep = () => `<div class="sub" style="margin:4px 0 8px">Elige un reporte. Todos se pueden descargar o compartir en PDF.</div>` +
  REPS.filter(r => (!/^(ROTACION|VALORIZACION|TRAZ_)/.test(r[0]) || modulo('reportes_avanzados')) && (r[0] !== 'VALORIZACION' || can('costos_ver')) && (r[0] !== 'ROTACION' || !alcanceBod()) && (!restr() || r[0] === 'MINIMOS')).map(([k, ic, t, d]) => `<button class="item" data-a="rep" data-p="${k}"><span>${ic} <b>${esc(t)}</b><div class="sub">${esc(d)}</div></span><span class="sub">›</span></button>`).join('');

async function abrirRep(tipo) {
  S.rep = tipo; S.repDatos = null;
  const r = REPS.find(x => x[0] === tipo), traza = tipo.indexOf('TRAZ_') === 0;
  const f = {
    EXISTENCIAS: () => bodSel('rp_bod') + campo({ id: 'rp_cat', l: 'Categoría', t: 'sel', o: principales, v: 'Todas las categorías' }),
    VALORIZACION: () => bodSel('rp_bod'),
    MINIMOS: () => bodSel('rp_bod'),
    VENCIMIENTOS: () => bodSel('rp_bod') + campo({ id: 'rp_dias', l: 'Mostrar lotes que vencen en…', t: 'sel', o: () => [['7', '7 días'], ['15', '15 días'], ['30', '30 días'], ['60', '60 días'], ['90', '90 días'], ['180', '6 meses']], v: '30 días (recomendado)' }),
    ROTACION: () => campo({ id: 'rp_dias', l: 'Período a analizar', t: 'sel', o: () => [['30', 'Últimos 30 días'], ['90', 'Últimos 90 días'], ['180', 'Últimos 6 meses'], ['365', 'Último año']], v: 'Últimos 90 días (recomendado)' })
  }[tipo];
  let lotes = [];
  if (traza) lotes = await api('lotes.listar', {});
  abrir(`<h2>${r[1]} ${esc(r[2])}</h2><div class="sub">${esc(r[3])}</div>${f ? f() : ''}
    ${traza ? (lotes.length ? campo({ id: 'rp_lote', l: 'Lote a rastrear', t: 'sel', o: () => lotes.map(l => [l.id, l.texto]), r: 1, ej: 'Harina · lote HL1', ay: 'Solo aparecen productos que manejan lote. Actívalo en el producto («Maneja lote») para poder rastrearlo.' }) : '<div class="empty">Aún no hay lotes. Marca «Maneja lote» en tus productos y registra compras o producción con lote.</div>') : ''}
    <div id="rep_res"></div><div id="rep_pdf" hidden>${botonesPdf('reppdf', 'r')}</div><div class="btns"><button class="btn" data-a="x">Cerrar</button></div>`);
  if (!traza) await cargarRep();
}
async function cargarRep() {
  const tipo = S.rep, datos = { tipo, bodega_id: val('rp_bod'), categoria_id: val('rp_cat'), dias: val('rp_dias'), lote_id: val('rp_lote') };
  if (tipo.indexOf('TRAZ_') === 0 && !datos.lote_id) { $('#rep_res').innerHTML = '<div class="empty">Elige un lote para ver su recorrido.</div>'; $('#rep_pdf').hidden = true; return; }
  const r = await api('reportes.ver', datos); S.repDatos = datos;
  $('#rep_res').innerHTML = (r.subtitulo ? `<div class="sub" style="margin:10px 0 4px">${esc(r.subtitulo)}</div>` : '') + tablaHTML(r.cols, r.filas, r.pie) + (r.nota ? `<div class="sub">${esc(r.nota)}</div>` : '');
  $('#rep_pdf').hidden = false;
}
document.addEventListener('change', e => { if (e.target.id && e.target.id.indexOf('rp_') === 0) run(cargarRep); });
document.addEventListener('input', e => { if (e.target.id === 'qd') $('#lista_d').innerHTML = listaDocs(); });

/* ===== Validación de formularios: no avanzar si falta un obligatorio ===== */
/** Controles obligatorios = los que van dentro de una etiqueta con asterisco (.rq). */
const reqCtl = box => [...box.querySelectorAll('label')].filter(l => l.querySelector('.rq') && l.offsetParent !== null)
  .map(l => ({ l, c: l.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=file]),select,textarea') })).filter(x => x.c);
function limpiarErr(l) { l.classList.remove('inv'); const m = l.querySelector('.errm'); if (m) m.remove(); }
/** Devuelve el motivo del error del campo o '' si está bien. */
function errCampo(c) {
  const v = (c.value || '').trim();
  if (v === '') return c.tagName === 'SELECT' ? 'Elige una opción para continuar.' : 'Este dato es obligatorio.';
  if (c.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return 'Revisa el correo: debe verse como ana@empresa.com';
  if (c.type === 'number' && Number(v) < 0) return 'No puede ser negativo.';
  return '';
}
function marcarErr(x) {
  const m = errCampo(x.c); limpiarErr(x.l); if (!m) return false;
  x.l.classList.add('inv'); const s = document.createElement('small'); s.className = 'errm'; s.textContent = '⚠ ' + m; x.l.appendChild(s); return true;
}
/** Revisa todos los obligatorios de un contenedor; marca los vacíos y lleva al primero. */
function validarBox(box) {
  const xs = reqCtl(box); let primero = null, n = 0;
  xs.forEach(x => { if (marcarErr(x)) { n++; primero = primero || x; } });
  if (primero) { primero.c.scrollIntoView({ block: 'center', behavior: 'smooth' }); primero.c.focus({ preventScroll: true }); toast(n === 1 ? 'Falta 1 dato obligatorio. Complétalo para continuar.' : `Faltan ${n} datos obligatorios. Complétalos para continuar.`, true); }
  return n === 0;
}
/* Antes de cualquier botón principal: si falta algo, se detiene y no avanza */
document.addEventListener('click', e => {
  const t = e.target.closest('button.pri[data-a]'); if (!t || t.dataset.a === 'x') return;
  const box = t.closest('#sheet') || t.closest('#app') || document.body;
  if (!validarBox(box)) { e.stopImmediatePropagation(); e.preventDefault(); }
}, true);
/* Al salir de un campo obligatorio se avisa al momento; al corregirlo, el aviso desaparece */
document.addEventListener('focusout', e => { const l = e.target.closest && e.target.closest('label'); if (l && l.querySelector('.rq') && e.target.matches('input,select,textarea') && e.relatedTarget && !e.relatedTarget.closest('[data-a="x"],[data-a="qc"],[data-a="qcok"]')) marcarErr({ l, c: e.target }); });
['input', 'change'].forEach(ev => document.addEventListener(ev, e => { const l = e.target.closest && e.target.closest('label.inv'); if (l && !errCampo(e.target)) limpiarErr(l); }));
/* Enter pasa al siguiente campo (no envía a medias); en el último, pulsa el botón principal. Si el actual es obligatorio y está vacío, se queda ahí */
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.matches('input:not([type=checkbox]):not([type=file]):not([type=button])')) return;
  const box = e.target.closest('#sheet') || e.target.closest('#app') || document.body;
  const l = e.target.closest('label'); if (l && l.querySelector('.rq') && marcarErr({ l, c: e.target })) { e.preventDefault(); return; }
  const cs = [...box.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=file]),select,textarea')].filter(c => c.offsetParent !== null && !c.disabled);
  const i = cs.indexOf(e.target); e.preventDefault();
  if (i >= 0 && i < cs.length - 1) cs[i + 1].focus(); else { const b = box.querySelector('button.pri[data-a]'); if (b) b.click(); }
});

/* ===== Eventos ===== */
document.addEventListener('click', e => {
  if (e.target.id === 'bg') return cerrarUsuario();
  const t = e.target.closest('[data-a]'); if (!t) return;
  const a = t.dataset.a, p = t.dataset.p || '', [p1, p2, p3] = p.split('|');
  run(async () => {
    if (a === 'x') cerrarUsuario();
    else if (a === 'url') { falta({l:'URL del servidor',r:1,ej:'https://script.google.com/macros/s/AKfycb.../exec'}, val('url').trim()); S.api = val('url').trim(); if (!/^https:\/\/script\.google\.com\/.+\/exec/.test(S.api)) { S.api = ''; throw new Error('La URL debe empezar con https://script.google.com y terminar en /exec.'); } LS.set('api', S.api); render(); }
    else if (a === 'cambiarurl') { S.api = ''; render(); }
    else if (a === 'modo') { S.modo = S.modo === 'login' ? 'registro' : 'login'; render(); }
    else if (a === 'login') { falta({l:'Correo',r:1,ej:'ana@empresa.com'}, val('a_email')); await iniciar(await api('auth.login', { email: val('a_email'), clave: val('a_clave') })); }
    else if (a === 'registro') { falta({l:'Tu nombre',r:1,ej:'Ana Gómez'}, val('a_nombre')); await iniciar(await api('auth.registro', { nombre: val('a_nombre'), email: val('a_email'), clave: val('a_clave') })); }
    else if (a === 'salir') { try { await api('auth.salir'); } catch (x) {} salir(); }
    else if (a === 'empresa') await entrar(S.empresas.find(x => x.id === p));
    else if (a === 'empnueva') { S.servicioEmail = (await api('almacen.servicio').catch(() => ({}))).email || ''; formEmpresa(); }
    else if (a === 'empcrear') { falta({l:'Nombre de la empresa',r:1,ej:'Lácteos del Valle S.A.S.'}, val('m_nombre')); const r = await api('empresas.crear', { nombre: val('m_nombre'), nit: val('m_nit'), moneda: val('m_moneda'), tipo_negocio: val('m_tipo') }); const gm = val('m_gmail'), gh = val('m_hoja'); if ((gm && !gh) || (!gm && gh)) { /* se completan ambos o ninguno */ }
      cerrar(); await cargarEmpresas(); await entrar(S.empresas.find(x => x.id === r.id));
      if (gm && gh) { try { await api('almacen.conectar', { google_email: gm, hoja_url: gh }); await recargarInv(); render(); toast('Listo: tus datos ahora se guardan en tu Google Sheets'); } catch (e) { toast('La empresa se creó, pero no se pudo conectar tu hoja: ' + e.message, true); } } }
    else if (a === 'cambiaremp') await cargarEmpresas();
    else if (a === 'mas') mostrarMas(t);
    else if (a === 'tab') { S.tab = p; S.pasoActivo = null; render(); }
    else if (a === 'sub') { S.sub = p; render(); }
    else if (a === 'yo') { S.tab = 'ajustes'; S.aj = 'cuenta'; render(); if (S.firma === undefined) { S.firma = (await api('firma.mia')).imagen; render(); } }
    else if (a === 'vocguardar') {
      const vocab = {}; document.querySelectorAll('.voc').forEach(f => { vocab[f.dataset.k] = { s: f.querySelector('[data-vs]').value, p: f.querySelector('[data-vp]').value, g: f.querySelector('[data-vg]').value }; });
      S.voc = await api('vocab.guardar', { vocab }); vocabIniciar(S.voc); await marcarPaso('paso_vocab'); render(); toast('Vocabulario guardado');
    }
    else if (a === 'vocreset') { if (!confirm('¿Volver al vocabulario sugerido para tu tipo de negocio?')) return; S.voc = await api('vocab.guardar', { restablecer: true }); vocabIniciar(S.voc); render(); toast('Vocabulario restablecido'); }
    else if (a === 'almconectar') {
      falta({ l: 'Correo de Google de la empresa', r: 1, ej: 'contabilidad@miempresa.com' }, val('g_email')); falta({ l: 'Enlace de tu hoja de Google', r: 1, ej: 'https://docs.google.com/spreadsheets/d/…' }, val('g_url'));
      if (!confirm('Vamos a copiar los datos de tu empresa a tu Google Sheets y quitarlos de la hoja central. ¿Continuar?')) return;
      const r = await api('almacen.conectar', { google_email: val('g_email'), hoja_url: val('g_url') }); S.alm = null; await recargarInv(); render();
      toast('Conectado: ' + r.copiadas + ' registros ahora están en tu Google Sheets' + (r.limpieza ? '' : ' (queda una copia de más en la hoja central)'));
    }
    else if (a === 'plat') { [S.plat, S.platPagos, S.platPlanes] = await Promise.all([api('plataforma.empresas'), api('plataforma.pagos'), api('plataforma.planes')]); vPlat(); if (S.platSin) { api('notif.leer', { empresa_id: '', todas: true }).then(() => { S.platSin = 0; }).catch(() => {}); } }
    else if (a === 'platpago') { const e0 = (S.plat || []).find(x => x.id === p) || {}; const dias = prompt('¿Cuántos días de servicio cubre este pago?', e0.dias_plan || '30'); if (!dias) return; const valor = prompt('Valor recibido', e0.valor_plan || '') || 0; const ref = prompt('Referencia del pago (opcional)', '') || '';
      await api('plataforma.pago', { empresa_id: p, dias, valor, referencia: ref }); [S.plat, S.platPagos] = await Promise.all([api('plataforma.empresas'), api('plataforma.pagos')]); vPlat(); toast('Pago registrado: empresa activa'); }
    else if (a === 'platext') { const dias = prompt('¿Cuántos días de prueba le quieres dar?', '15'); if (!dias) return; await api('plataforma.extender', { id: p, dias }); S.plat = await api('plataforma.empresas'); platDet(p); toast('Días agregados'); }
    else if (a === 'platconf') { const pg = (S.platPagos || []).find(x => x.id === p) || {}, e0 = (S.plat || []).find(x => x.id === pg.empresa_id) || {}; const pp = ((S.platPlanes || {}).planes || []).find(z => z.id === pg.plan_id) || {}; const dias = prompt('¿Cuántos días de servicio cubre este pago?', pp.dias || e0.dias_plan || '30'); if (!dias) return; const valor = prompt('Valor recibido', pp.valor || e0.valor_plan || '') || 0;
      await api('plataforma.pago', { pago_id: p, dias, valor }); [S.plat, S.platPagos] = await Promise.all([api('plataforma.empresas'), api('plataforma.pagos')]); vPlat(); toast('Pago confirmado: empresa activa'); }
    else if (a === 'platcomp') {
      const r = await api('plataforma.comprobante', { pago_id: p }), u = URL.createObjectURL(await (await fetch('data:' + r.mime + ';base64,' + r.base64)).blob());
      abrir(`<h2>Comprobante de pago</h2><div class="sub">${esc(r.nombre)}</div>${/^image\//.test(r.mime) ? `<img alt="Comprobante" src="${u}" style="max-width:100%;border-radius:10px;margin-top:10px">` : `<div class="btns"><a class="btn pri" href="${u}" target="_blank" rel="noopener">Abrir PDF</a></div>`}
        <div class="btns"><button class="btn" data-a="plat">Volver</button></div>`);
    }
    else if (a === 'platrech') { if (!confirm('¿Rechazar este aviso de pago?')) return; await api('plataforma.pago', { pago_id: p, rechazar: true }); [S.plat, S.platPagos] = await Promise.all([api('plataforma.empresas'), api('plataforma.pagos')]); vPlat(); toast('Aviso rechazado'); }
    else if (a === 'irplan') { S.tab = 'ajustes'; S.aj = 'plan'; render(); }
    else if (a === 'planaviso') { falta({ l: 'Referencia o comprobante', r: 1, ej: 'Transferencia 123456' }, val('pg_ref')); await api('plan.reportar', { referencia: val('pg_ref'), nota: val('pg_nota'), comprobante_id: S.cmp ? S.cmp.id : '', plan_id: ($('#pg_plan') || {}).value || '' }); S.cmp = null; S.plan = await api('plan.estado'); render(); toast('Aviso enviado. Te activaremos al confirmar el pago.'); }
    else if (a === 'platdet') platDet(p);
    else if (a === 'platplanes') { S.platPlanes = await api('plataforma.planes'); vPlanes(); }
    else if (a === 'platplanedit') formPlanCat(p);
    else if (a === 'platplansave') {
      falta({ l: 'Nombre del plan', r: 1, ej: 'Profesional' }, val('pc_nombre'));
      await api('plataforma.planGuardar', { id: p || undefined, nombre: val('pc_nombre'), descripcion: val('pc_desc'), valor: val('pc_valor'), dias: val('pc_dias'), limite_usuarios: val('pc_lu'), limite_productos: val('pc_lp'), limite_bodegas: val('pc_lb'), limite_pv: val('pc_lv'),
        modulos: Array.from(document.querySelectorAll('[data-pmod]')).filter(c => c.checked).map(c => c.dataset.pmod), activo: $('#pc_activo').checked });
      [S.platPlanes, S.plat] = await Promise.all([api('plataforma.planes'), api('plataforma.empresas')]); vPlanes(); toast('Plan guardado');
    }
    else if (a === 'platplan') { await api('plataforma.plan', { id: p, plan: val('pl_plan'), limite_usuarios: val('pl_lu'), limite_productos: val('pl_lp'), valor_plan: val('pl_valor'), dias_plan: val('pl_dias'), plan_id: val('pl_planid') }); S.plat = await api('plataforma.empresas'); vPlat(); toast('Plan guardado'); }
    else if (a === 'platestado') { if (p2 === '0' && !confirm('¿Suspender esta empresa? Nadie de la empresa podrá entrar hasta que la reactives.')) return; await api('plataforma.estado', { id: p1, activa: p2 === '1' }); S.plat = await api('plataforma.empresas'); vPlat(); toast(p2 === '1' ? 'Empresa reactivada' : 'Empresa suspendida'); }
    else if (a === 'pvista') { S.prodVista = p; render(); }
    else if (a === 'opdesde') { formOP(p1, p2); }
    else if (a === 'compradesde') { formCompra(p1, p2); }
    else if (a === 'rolsel') { S.rolSel = p; S.rolBase = null; S.rolNom = ''; render(); }
    else if (a === 'rolplant') { const r = await api('roles.guardar', { plantilla: p }); S.d.roles = await api('roles.listar'); S.rolSel = r.id; await marcarPaso('paso_roles'); toast('Rol agregado. Ajusta sus permisos si quieres.'); render(); }
    else if (a === 'rolguardar') {
      const L = Array.from(document.querySelectorAll('[data-perm]')).filter(x => x.checked).map(x => x.dataset.perm);
      falta({ l: 'Nombre del rol', r: 1, ej: 'Cajero' }, val('r_nom'));
      const r = await api('roles.guardar', { id: p || undefined, nombre: val('r_nom'), descripcion: val('r_desc'), permisos: L }); S.d.roles = await api('roles.listar'); S.rolSel = r.id; await marcarPaso('paso_roles'); toast('Rol guardado'); render();
    }
    else if (a === 'roleliminar') { if (!confirm('¿Eliminar este rol?')) return; await api('roles.eliminar', { id: p }); S.d.roles = await api('roles.listar'); S.rolSel = null; toast('Rol eliminado'); render(); }
    else if (a === 'aj') { S.aj = p; render(); if (p === 'cuenta') { if (S.firma === undefined) { S.firma = (await api('firma.mia')).imagen; } S.notifCorreo = (await api('notif.preferencias', {})).correo; render(); } }
    else if (a === 'campana') { abrirCampana(); }
    else if (a === 'notifir') { await irAviso(p); }
    else if (a === 'notiftodas') { await api('notif.leer', { empresa_id: S.emp.id, todas: true }); await notifTraer(); abrirCampana(); render(); }
    else if (a === 'notifcorreo') { S.notifCorreo = (await api('notif.preferencias', { correo: p === '1' })).correo; render(); toast(S.notifCorreo ? 'Recibirás por correo lo que requiere tu acción' : 'Solo verás los avisos en la app'); }
    else if (a === 'refrescar') { const b = $('.rf'); if (b) b.classList.add('gira'); try { await recargarTodo(); } finally { const c = $('.rf'); if (c) c.classList.remove('gira'); } }
    else if (a === 'ir') ir([p1, p2]);
    else if (a === 'rapido') { const m = { venta: ['ventas', 'ventas', formVenta], formula: ['ventas', 'formulas', formFormula], compra: ['compras', null, formCompra], prod: ['produccion', null, formOP], traslado: ['inventario', 'tr', formTraslado], ajuste: ['inventario', 'aj', formAjuste], stockini: ['inventario', 'ex', formStockIni] }[p]; ir([m[0], m[1]]); m[2](); }
    else if (a === 'instalar') { if (S.instalar) { S.instalar.prompt(); await S.instalar.userChoice; S.instalar = null; render(); } }
    else if (a === 'flt') { S.flt[p1] = p2; render(); }
    else if (a === 'tema') { LS.set('tema', p); aplicarTema(); render(); }
    else if (a === 'firmalimpiar') { const c = $('#fcv'); c.getContext('2d').clearRect(0, 0, c.width, c.height); }
    else if (a === 'firmaquitar') { await api('firma.guardar', { imagen: '' }); S.firma = ''; render(); toast('Firma eliminada'); }
    else if (a === 'firmaguardar') {
      const c = $('#fcv'); let png = c.toDataURL('image/png');
      if (png === S.lienzoVacio) throw new Error('Dibuja tu firma en el recuadro antes de guardar.');
      if (png.length > 14000) { const t = document.createElement('canvas'); t.width = 240; t.height = 94; t.getContext('2d').drawImage(c, 0, 0, 240, 94); png = t.toDataURL('image/png'); }
      await api('firma.guardar', { imagen: png }); S.firma = png; render(); toast('Firma guardada');
    }
    else if (a === 'firmaok') { const v = val('fm_clave'); if (!v) throw new Error('Escribe tu contraseña para firmar.'); $('#sig').classList.remove('on'); S.firmaP.ok(v); }
    else if (a === 'firmano') { $('#sig').classList.remove('on'); S.firmaP.ko(new Error('Firma cancelada: no se registró nada.')); }
    else if (a === 'paso') { const P = pasos(); S.pasoActivo = p; ir(P.find(x => x.id === p).go); }
    else if (a === 'crear') { if (p === 'productos') formTipoProd(); else if (p === 'bodegas') formBod(); else formEnt(p); }
    else if (a === 'marcar') { await api('config.guardar', { clave: p, valor: 'true' }); await recargarConfig(); render(); }
    else if (a === 'nuevo' && embActivo(S.tab)) formEnt(embActivo(S.tab));
    else if (a === 'nuevo') {
      if (S.tab === 'ventas') S.vsub === 'formulas' ? formFormula() : formVenta();
      else if (S.tab === 'inventario') S.inv === 'bod' ? formBod() : S.inv === 'tr' ? formTraslado() : S.inv === 'aj' ? formAjuste() : formStockIni();
      else if (S.tab === 'compras') formCompra();
      else if (S.tab === 'produccion') formOP();
      else if (S.tab === 'bodegas') formBod();
      else if (S.tab === 'ajustes') S.aj === 'equipo' ? formEq() : formCampo();
      else if (S.tab === 'productos') formTipoProd();
      else formEnt(S.sub);
    }
    else if (a === 'editar') { if (puedeEditarEnt(p1)) formEnt(p1, p2); }
    else if (a === 'editarbod') { if (adm()) formBod(p); }
    else if (a === 'eqedit') formEq(p);
    else if (a === 'campoedit') formCampo(p);
    else if (a === 'campoguardar') await guardarCampo(p);
    else if (a === 'campoestado') { await api('campos.estado', { id: p1, activo: p2 === '1' }); S.d.campos = await api('campos.listar'); cerrar(); render(); }
    else if (a === 'quitarimg') { $('#' + p).value = ''; $('#' + p + '_p').hidden = true; }
    else if (a === 'trdet') trDet(p);
    else if (a === 'trguardar') {
      falta({ l: 'Bodega de origen', r: 1, ej: 'Producto terminado' }, val('tr_o')); falta({ l: 'Bodega de destino', r: 1, ej: 'Tienda' }, val('tr_d'));
      const L = leerFilas('tr').filter(f => f.producto_id);
      if (!L.length) throw new Error('Agrega al menos un producto con su cantidad.');
      L.forEach(f => falta({ l: 'Cantidad', r: 1, ej: '40' }, f.cantidad));
      const nuevoTR = await api('traslados.guardar', { bodega_origen_id: val('tr_o'), bodega_destino_id: val('tr_d'), notas: val('tr_notas'), lineas: L });
      await seguir(trDet, nuevoTR.id, 'Traslado creado: falta despacharlo');
    }
    else if (a === 'trdespachar') { const r = await api('traslados.despachar', { id: p }); await seguir(trDet, p, 'Traslado en camino · ' + r.numero + '. Falta recibirlo en destino'); }
    else if (a === 'trrecibir') formRecepTr(p);
    else if (a === 'trrecibirya') {
      const t = S.d.traslados.find(x => x.id === p), L = t.detalle.map((l, i) => ({ producto_id: l.producto_id, cantidad: val('tc_' + i) })).filter(x => Number(x.cantidad) > 0);
      const r = await api('traslados.recibir', { id: p, lineas: L }); await recargarInv(); cerrar(); render(); toast('Recepción registrada · ' + r.numero);
    }
    else if (a === 'tranular') { falta({ l: 'Motivo', r: 1, ej: 'Se pidió por error' }, val('tr_motivo').trim()); await api('traslados.anular', { id: p, motivo: val('tr_motivo') }); await recargarInv(); cerrar(); render(); toast('Traslado anulado'); }
    else if (a === 'vtdet') vtDet(p);
    else if (a === 'vtguardar') {
      falta({ l: 'Punto de venta', r: 1, ej: 'Caja 1' }, val('vt_pv'));
      const L = leerFilas('vt').filter(f => f.producto_id);
      if (!L.length) throw new Error('Agrega al menos un producto a la venta.');
      L.forEach(f => falta({ l: 'Cantidad', r: 1, ej: '2' }, f.cantidad));
      const r = await api('ventas.guardar', { punto_venta_id: val('vt_pv'), cliente_id: S.vtFormula ? '' : val('vt_cli'), formula_id: S.vtFormula || '', medio_pago: val('vt_medio') || 'EFECTIVO', descuento: val('vt_desc'), lineas: L });
      S.vtFormula = ''; await recargarInv(); cerrar(); render(); toast('Venta ' + r.numero + ' · total ' + fmt(r.total) + ' ' + moneda());
      queSigue('Venta ' + r.numero + ' registrada', 'Total ' + fmt(r.total) + ' ' + moneda() + '. El inventario ya se descontó.', [{ t: 'Ver el comprobante', r: 'Descárgalo en PDF o compártelo con el cliente.', f: () => vtDet(r.id) }, { t: 'Registrar otra venta', r: 'Sigue atendiendo sin volver a la lista.', f: () => formVenta() }]);
    }
    else if (a === 'logoquitar') { await api('logo.guardar', { imagen: '' }); S.logo = ''; render(); toast('Logo quitado'); }
    else if (a === 'cfgtxt') { const [k, id] = p.split('|'); await api('config.guardar', { clave: k, valor: val(id) }); await marcarPaso('paso_formulas'); await recargarConfig(); render(); toast('Guardado'); }
    else if (a === 'vsub') { S.vsub = p; (S.emb = S.emb || {}).ventas = ''; render(); }
    else if (a === 'emb') { (S.emb = S.emb || {})[p1] = p2; render(); }
    else if (a === 'fordet') forDet(p);
    else if (a === 'fordisp') formVenta(p);
    else if (a === 'vtformula') {
      const ab = ((S.d.formulas || {}).items || []).filter(f => ['PENDIENTE', 'PARCIAL'].includes(f.estado));
      abrir(`<h2>¿Qué fórmula se dispensa?</h2>${ab.length ? ab.map(f => `<button class="item" data-a="fordisp" data-p="${esc(f.id)}"><span><b>${esc(f.numero)}</b> · ${esc(nom('clientes', f.cliente_id))}<div class="sub">vigente hasta ${esc(fechaCorta(f.vigente_hasta))} · ${f.detalle.filter(l => l.pendiente > 0).length} por dispensar</div></span><span class="sub">›</span></button>`).join('') : '<div class="empty">No hay fórmulas por dispensar.</div>'}`);
    }
    else if (a === 'forguardar') {
      falta({ l: 'Paciente', r: 1, ej: 'Juan Pérez' }, val('fo_cli'));
      if (!can('formulas_emitir')) falta({ l: 'Profesional que firmará', r: 1, ej: 'Dr. Luis Pérez' }, val('fo_med'));
      const L = leerFilas('fo').filter(f => f.producto_id);
      if (!L.length) throw new Error('Agrega al menos un producto a la fórmula.');
      L.forEach(f => falta({ l: 'Cantidad', r: 1, ej: '30' }, f.cantidad));
      const r = await api('formulas.guardar', { cliente_id: val('fo_cli'), notas: val('fo_notas'), vigencia_dias: val('fo_dias'), medico_id: can('formulas_emitir') ? undefined : val('fo_med'), lineas: L });
      await recargarInv(); cerrar(); render(); toast(r.estado === 'BORRADOR' ? 'Borrador ' + r.numero + ' enviado al profesional para su firma' : 'Fórmula ' + r.numero + ' guardada');
    }
    else if (a === 'plantusar') { const r = await api('plantilla.aplicar', { que: p }); S.plant = undefined; await recargarInv(); render(); toast(p === 'categorias' ? r.categorias + ' categorías creadas' : r.bodegas + ' bodegas creadas'); }
    else if (a === 'plantelegir') {
      const L = ((S.plant || {})[p] || []).filter(x => !x.existe);
      abrir(`<h2>Elige cuáles ${p === 'categorias' ? 'categorías' : 'bodegas'} crear</h2><div class="sub">Marca las que quieres. Después podrás editarlas, y crear otras con el botón +.</div>
        <div style="margin-top:10px">${L.map(x => `<label class="chk"><input type="checkbox" class="pl" value="${esc(x.nombre)}" checked><span>${esc(x.nombre)}</span></label>`).join('')}</div>
        <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="plantelegirya" data-p="${esc(p)}">Crear las marcadas</button></div>`);
    }
    else if (a === 'plantelegirya') { const it = [...document.querySelectorAll('.pl:checked')].map(c => c.value); if (!it.length) throw new Error('Marca al menos una.'); const r = await api('plantilla.aplicar', { que: p, items: it }); S.plant = undefined; await recargarInv(); cerrar(); render(); toast(p === 'categorias' ? r.categorias + ' categorías creadas' : r.bodegas + ' bodegas creadas'); }
    else if (a === 'foremitir') { await api('formulas.emitir', { id: p }); await recargarInv(); cerrar(); render(); toast('Fórmula firmada y emitida'); }
    else if (a === 'foranular') { falta({ l: 'Motivo', r: 1, ej: 'El médico cambió el tratamiento' }, val('fo_motivo').trim()); await api('formulas.anular', { id: p, motivo: val('fo_motivo') }); await recargarInv(); cerrar(); render(); toast('Fórmula anulada'); }
    else if (a === 'forpdf' || a === 'forpdfc') await bajarPdf('formulas.pdf', { id: p }, a === 'forpdfc');
    else if (a === 'vtdevolver') formDevolucion(p);
    else if (a === 'vtdevolverya') {
      const v = S.d.ventas.find(x => x.id === p), L = v.detalle.map((l, i) => ({ producto_id: l.producto_id, cantidad: val('dvt_' + i) })).filter(x => Number(x.cantidad) > 0);
      falta({ l: 'Motivo', r: 1, ej: 'El cliente se arrepintió' }, val('dvt_motivo').trim());
      const r = await api('ventas.devolver', { id: p, bodega_id: val('dvt_bod'), motivo: val('dvt_motivo'), lineas: L });
      await recargarInv(); cerrar(); render(); toast('Devolución ' + r.numero + ' · ' + fmt(r.monto) + ' ' + moneda());
    }
    else if (a === 'vtanular') { falta({ l: 'Motivo', r: 1, ej: 'Error de digitación' }, val('vt_motivo').trim()); await api('ventas.anular', { id: p, motivo: val('vt_motivo') }); await recargarInv(); cerrar(); render(); toast('Venta anulada'); }
    else if (a === 'ajdet') ajDet(p);
    else if (a === 'ajguardar') {
      falta({ l: 'Bodega', r: 1, ej: 'Tienda' }, val('aj_bod')); falta({ l: 'Tipo de ajuste', r: 1, ej: 'Merma' }, val('aj_tipo')); falta({ l: 'Motivo', r: 1, ej: 'Se cayó una estiba' }, val('aj_motivo').trim());
      const L = leerFilas('aj').filter(f => f.producto_id);
      if (!L.length) throw new Error('Agrega al menos un producto.');
      L.forEach(f => falta({ l: 'Cantidad', r: 1, ej: '4' }, f.cantidad));
      const r = await api('ajustes.guardar', { bodega_id: val('aj_bod'), tipo: val('aj_tipo'), motivo: val('aj_motivo'), lineas: L });
      await recargarInv(); cerrar(); render(); toast(r.estado === 'PENDIENTE' ? 'Ajuste enviado: falta que un administrador lo apruebe' : 'Ajuste aplicado');
      queSigue('Ajuste ' + r.numero + (r.estado === 'PENDIENTE' ? ' enviado' : ' aplicado'), r.estado === 'PENDIENTE' ? 'Queda pendiente: un administrador debe aprobarlo para que cambie el inventario.' : 'El inventario ya refleja el cambio.', [{ t: 'Ver el acta del ajuste', r: 'Consulta el detalle o descárgala en PDF.', f: () => ajDet(r.id) }, { t: 'Registrar otro ajuste', r: 'Por ejemplo, de otra bodega o producto.', f: () => formAjuste() }]);
    }
    else if (a === 'ajaprobar') { await api('ajustes.aprobar', { id: p1, aprobar: p2 === '1', motivo: val('aj_motivo2') }); await recargarInv(); cerrar(); render(); toast(p2 === '1' ? 'Ajuste aprobado y aplicado' : 'Ajuste rechazado'); }
    else if (a === 'ocdet') ocDet(p);
    else if (a === 'ocguardar') {
      falta({ l: 'Proveedor', r: 1, ej: 'Distribuidora La Sabana' }, val('oc_prov')); falta({ l: 'Bodega donde llegará', r: 1, ej: 'Materias primas' }, val('oc_bod'));
      const L = leerFilas('oc').filter(f => f.producto_id);
      if (!L.length) throw new Error('Agrega al menos un producto con su cantidad y costo.');
      L.forEach(f => { falta({ l: 'Cantidad', r: 1, ej: '100' }, f.cantidad); falta({ l: 'Costo por unidad', r: 1, ej: '2800' }, f.costo); });
      const nuevaOC = await api('compras.guardar', { proveedor_id: val('oc_prov'), bodega_destino_id: val('oc_bod'), fecha_esperada: val('oc_fecha'), notas: val('oc_notas'), lineas: L });
      await seguir(ocDet, nuevaOC.id, (S.d.config || {}).aprobar_compras === 'true' ? 'Compra registrada: falta aprobarla' : 'Compra registrada: ya se puede recibir');
    }
    else if (a === 'ocaprobar') { await api('compras.aprobar', { id: p1, aprobar: p2 === '1', motivo: val('oc_motivo') }); if (p2 === '1') await seguir(ocDet, p1, 'Compra aprobada: ya se puede recibir'); else { await recargarInv(); cerrar(); render(); toast('Compra rechazada'); } }
    else if (a === 'ocanular') { falta({ l: 'Motivo', r: 1, ej: 'Se pidió por error' }, val('oc_motivo').trim()); await api('compras.anular', { id: p, motivo: val('oc_motivo') }); await recargarInv(); cerrar(); render(); toast('Compra anulada'); }
    else if (a === 'ocrecibir') formRecepcion(p);
    else if (a === 'ocrecibirya') {
      const o = S.d.compras.find(x => x.id === p), L = o.detalle.map((l, i) => ({ producto_id: l.producto_id, cantidad: val('rc_' + i + '_c'), lote: val('rc_' + i + '_l'), vencimiento: val('rc_' + i + '_v') })).filter(x => Number(x.cantidad) > 0);
      await api('compras.recibir', { id: p, lineas: L }); await recargarInv(); cerrar(); render(); toast('Mercancía recibida');
    }
    else if (a === 'opdet') opDet(p);
    else if (a === 'bodinfo') toast('Esta bodega se creó sola: guarda lo que está en poder de un maquilador o en camino entre bodegas. No se edita; lo que tiene lo ves en Inventario.');
    else if (a === 'opguardar') {
      falta({ l: '¿Qué vas a fabricar?', r: 1, ej: 'Pan' }, val('pr_prod')); falta({ l: 'Cantidad a fabricar', r: 1, ej: '20' }, val('pr_cant'));
      falta({ l: 'Bodega de materiales', r: 1, ej: 'Materias primas' }, val('pr_bmp')); falta({ l: 'Bodega del producto terminado', r: 1, ej: 'Producto terminado' }, val('pr_bpt'));
      const mq = val('pr_mod') === 'MAQUILA'; if (mq) falta({ l: 'Empresa externa (maquilador)', r: 1, ej: 'Empaques y Maquilas SAS' }, val('pr_ter'));
      const nuevaOP = await api('produccion.guardar', { producto_id: val('pr_prod'), cantidad: val('pr_cant'), bodega_mp_id: val('pr_bmp'), bodega_pt_id: val('pr_bpt'), notas: val('pr_notas'), modalidad: mq ? 'MAQUILA' : 'PROPIA', tercero_id: mq ? val('pr_ter') : '', costo_servicio: mq ? val('pr_cs') : 0 });
      await seguir(opDet, nuevaOP.id, can('prod_aprobar') ? 'Orden creada: ahora apruébala para poder despachar' : 'Orden creada: falta que la aprueben');
    }
    else if (a === 'opaprobar') { await api('produccion.aprobar', { id: p1, aprobar: p2 === '1', motivo: val('op_motivo') }); if (p2 === '1') await seguir(opDet, p1, 'Aprobada: ya se pueden despachar los materiales'); else { await recargarInv(); cerrar(); render(); toast('Orden rechazada'); } }
    else if (a === 'opdespachar') { const r = await api('produccion.despachar', { id: p }); await seguir(opDet, p, 'Materiales despachados · ' + r.numero + '. Falta registrar la producción'); }
    else if (a === 'opcerrar') {
      falta({ l: 'Cantidad producida', r: 1, ej: '19' }, val('op_prod'));
      const oc = (S.d.prod || []).find(x => x.id === p), mq = oc.modalidad === 'MAQUILA', comps = [...new Set(oc.consumo.lineas.map(l => l.componente_id))];
      const r = await api('produccion.cerrar', { id: p, costo_servicio: mq ? val('op_cs') : undefined, costo_adicional: mq ? undefined : val('op_cx'), devueltos: comps.map((c, i) => ({ componente_id: c, cantidad: val('dv_' + i) })), cantidad_producida: val('op_prod'), merma: val('op_merma'), lote: val('op_lote'), vencimiento: val('op_venc'), notas: val('op_notas') });
      await recargarInv(); cerrar(); render(); toast('Producción registrada · ' + r.numero);
    }
    else if (a === 'opanular') { falta({ l: 'Motivo', r: 1, ej: 'Se canceló el pedido' }, val('op_motivo').trim()); await api('produccion.anular', { id: p, motivo: val('op_motivo') }); await recargarInv(); cerrar(); render(); toast('Orden anulada'); }
    else if (a === 'invsub') { if (p === 'doc') S.d.docs = await api('documentos.listar'); S.inv = p; render(); }
    else if (a === 'docver') await verDoc(p);
    else if (a === 'docnum') { S.d.docs = S.d.docs || await api('documentos.listar'); const dc = S.d.docs.find(x => x.numero === p); if (!dc) throw new Error('Este movimiento no tiene un documento registrado.'); await verDoc(dc.id); }
    else if (a === 'docpdf') { const [id, modo] = p.split('|'); await bajarPdf('documentos.pdf', { id }, modo === 'c'); }
    else if (a === 'rep') await abrirRep(p);
    else if (a === 'reppdf') await bajarPdf('reportes.pdf', S.repDatos || { tipo: S.rep }, p === 'c');
    else if (a === 'stockdet') stockDet(p);
    else if (a === 'kardex') await verKardex(p);
    else if (a === 'movdet') movDet(p);
    else if (a === 'mvrango') { rangoMov(p); S.mv.datos = null; render(); }
    else if (a === 'mvvista') { S.mv.vista = p; $('#mv_res').innerHTML = resMovs(); }
    else if (a === 'mvprod') mvProd(p);
    else if (a === 'anularya') {
      falta({ l: 'Motivo de la anulación', r: 1, ej: 'Cantidad mal digitada' }, val('an_motivo').trim());
      await api('inventario.anular', { id: p, motivo: val('an_motivo') }); await recargarInv(); cerrar(); render(); toast('Movimiento anulado');
    }
    else if (a === 'filaadd') { S.fil[p1] = leerFilas(p1); S.fil[p1].push({}); $('#fil_' + p1).innerHTML = filasHTML(p1); }
    else if (a === 'filadel') { S.fil[p1] = leerFilas(p1); S.fil[p1].splice(Number(p2), 1); $('#fil_' + p1).innerHTML = filasHTML(p1); }
    else if (a === 'inicialya') {
      falta({ l: 'Bodega', r: 1, ej: 'Materias primas' }, val('s2_bod'));
      const L = leerFilas('ini').filter(f => f.producto_id);
      if (!L.length) throw new Error('Agrega al menos un producto con su cantidad.');
      L.forEach(f => falta({ l: 'Cantidad', r: 1, ej: '100' }, f.cantidad));
      await api('inventario.inicial', { bodega_id: val('s2_bod'), motivo: val('s2_motivo'), lineas: L });
      await recargarInv(); cerrar(); render(); toast('Stock inicial registrado');
    }
    else if (a === 'cerrarini') abrir(`<h2>¿Cerrar el inventario inicial?</h2><div class="sub">Después ya no podrás cargar existencias iniciales: el stock solo cambiará con compras, producción, traslados, ventas y ajustes. Hazlo cuando ya hayas cargado todas tus bodegas.</div>
      <div class="btns"><button class="btn" data-a="x">Todavía no</button><button class="btn pri" data-a="cerrarinija">Sí, cerrar</button></div>`);
    else if (a === 'cerrarinija') { await api('inventario.cerrarInicial'); S.d.config = await api('config.listar'); cerrar(); render(); toast('Inventario inicial cerrado'); }
    else if (a === 'eliminar') confirmarEliminar(p);
    else if (a === 'eliminarya') {
      if (p1 === 'bodegas') { await api('bodegas.eliminar', { id: p2 }); await recargarEnt('bodegas'); }
      else if (p1 === 'campos') { const c = (S.d.campos || []).find(x => x.id === p2); await api('campos.eliminar', { id: p2 }); S.d.campos = await api('campos.listar'); if (c) await recargarEnt(c.entidad); }
      else if (p1 === 'equipo') { await api('equipo.eliminar', { id: p2 }); S.d.equipo = await api('equipo.listar'); }
      else { await api('maestro.eliminar', { entidad: p1, id: p2 }); await recargarEnt(p1); }
      cerrar(); render(); toast('Eliminado');
    }
    else if (a === 'tipo') formEnt('productos', null, p);
    else if (a === 'cambiartipo') formTipoProd();
    else if (a === 'qc') { const box = $('#qc_' + p2); if (box.innerHTML) { box.innerHTML = ''; return; } box.innerHTML = crearRapidaForm(p1, p2); }
    else if (a === 'qcok') {
      const tipo = val('f_tipo'), nom_ = val('qc_nom').trim(); let r, texto = nom_;
      falta({ l: 'Nombre', r: 1, ej: 'Caja 1' }, nom_);
      if (p1 === 'categoria') { r = await api('maestro.guardar', { entidad: 'categorias', registro: { nombre: nom_, tipos: tipo, padre_id: '', descripcion: '', extra: {} } }); S.d.categorias = await api('maestro.listar', { entidad: 'categorias' }); S.catSel = r.id; }
      else if (p1 === 'unidad') { const c = val('qc_cod').trim(); falta({ l: 'Código corto', r: 1, ej: 'kg' }, c); r = await api('maestro.guardar', { entidad: 'unidades', registro: { codigo: c, nombre: nom_, extra: {} } }); S.d.unidades = await api('maestro.listar', { entidad: 'unidades' }); }
      else if (p1 === 'proveedor') { r = await api('maestro.guardar', { entidad: 'proveedores', registro: { nombre: nom_, telefono: val('qc_tel'), extra: {} } }); S.d.proveedores = await api('maestro.listar', { entidad: 'proveedores' }); }
      else if (p1 === 'cliente') { const nit = val('qc_nit').trim(); r = await api('maestro.guardar', { entidad: 'clientes', registro: { nombre: nom_, nit, extra: {} } }); S.d.clientes = await api('maestro.listar', { entidad: 'clientes' }); if (nit && p2 === 'fo_cli') texto += ' · ' + nit; }
      else if (p1 === 'pv') { falta({ l: 'Bodega', r: 1, ej: 'Tienda' }, val('qc_bod')); r = await api('maestro.guardar', { entidad: 'puntos_venta', registro: { nombre: nom_, bodega_id: val('qc_bod'), responsable_id: '', extra: {} } }); S.d.puntos_venta = await api('maestro.listar', { entidad: 'puntos_venta' }); }
      else {
        falta({ l: 'Finalidad', r: 1, ej: 'Materias primas' }, val('qc_fin'));
        const cats = val('f_categoria_id') ? [val('f_categoria_id')] : [...document.querySelectorAll('.qcc:checked')].map(c => c.value);
        if (!cats.length) return toast('Marca al menos una categoría que guardará esta bodega.', true);
        r = await api('bodegas.guardar', { nombre: nom_, finalidad: val('qc_fin'), descripcion: '', responsable_id: '', extra: {}, categorias: cats }); S.d.bodegas = await api('bodegas.listar');
      }
      agregarOpc(p2, r.id, texto);
      $('#qc_' + p2).innerHTML = ''; toast('Creado y seleccionado');
    }
    else if (a === 'catrapida') {
      const n = val('cr_nombre').trim(); falta({ l: 'Nombre de la categoría', r: 1, ej: NOMCAT[p] }, n);
      await api('maestro.guardar', { entidad: 'categorias', registro: { nombre: n, tipos: p, padre_id: '', descripcion: '', extra: {} } });
      S.d.categorias = await api('maestro.listar', { entidad: 'categorias' }); formEnt('productos', null, p); toast('Categoría creada');
    }
    else if (a === 'iafill') await iaLlenar();
    else if (a === 'iarev') await iaRevisar();
    else if (a === 'iafoto') $('#ia_file').click();
    else if (a === 'sugsku') { $('#f_sku').value = p; sugerir(); }
    else if (a === 'sugcat') { $('#f_categoria_id').value = p1; S.catSel = p1; hintCat(); $('#f_subcategoria_id').innerHTML = '<option value="">— ninguna —</option>' + opc(subsDe(p1), p2); sugerir(); }
    else if (a === 'guardar') await guardarEnt(p1, p2);
    else if (a === 'bcescan') escanear(v => { $('#f_codigo_barras').value = v; ajustarProd(); });
    else if (a === 'bcgen') { $('#f_codigo_barras').value = codigoPropio(); ajustarProd(); toast('Código propio generado. Imprime la etiqueta y pégala en el producto.'); }
    else if (a === 'bcscan') escanear(v => agregarPorCodigo(p, v));
    else if (a === 'bcbuscar') escanear(v => { const pr = productoPorCodigo(v); if (pr) formEnt('productos', pr.id); else { $('#q').value = v; $('#lista').innerHTML = listaProd(); toast('No hay un producto con ese código.', true); } });
    else if (a === 'etq') etiquetasForm();
    else if (a === 'etqprint') imprimirEtiquetas();
    else if (a === 'sg') { const f = (S.sgAcc || [])[Number(p)]; cerrar(); if (f) setTimeout(() => run(async () => f()), 40); }
    else if (a === 'bguardar') await guardarBod(p);
    else if (a === 'estado') {
      if (p1 === 'bodegas') { await api('bodegas.estado', { id: p2, activo: p3 === '1' }); S.d.bodegas = await api('bodegas.listar'); }
      else { await api('maestro.estado', { entidad: p1, id: p2, activo: p3 === '1' }); S.d[p1] = await api('maestro.listar', { entidad: p1 }); }
      cerrar(); render();
    }
    else if (a === 'eqnuevo') { falta({l:'Correo',r:1,ej:'ana@empresa.com'}, val('e_email')); await api('equipo.agregar', { email: val('e_email'), nombre: val('e_nombre'), clave: val('e_clave'), rol: val('e_rol'), punto_venta_id: val('e_pv'), registro_profesional: val('e_reg') }); S.d.equipo = await api('equipo.listar'); S.d.roles = await api('roles.listar'); cerrar(); render(); toast('Persona agregada'); }
    else if (a === 'eqact') { const [id, act] = p.split('|'); await api('equipo.actualizar', act === '' ? { id, rol: val('e_rol'), punto_venta_id: val('e_pv'), registro_profesional: val('e_reg') } : { id, activo: act === '1' }); S.d.equipo = await api('equipo.listar'); S.d.roles = await api('roles.listar'); cerrar(); render(); toast('Actualizado'); }
  });
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 's2_bod') { S.fil.ini = leerFilas('ini'); $('#fil_ini').innerHTML = filasHTML('ini'); return; }
  if (t.id === 'oc_bod') { S.fil.oc = leerFilas('oc'); $('#fil_oc').innerHTML = filasHTML('oc'); return; }
  if (t.id === 'tr_o' || t.id === 'tr_d') { S.fil.tr = leerFilas('tr'); $('#fil_tr').innerHTML = filasHTML('tr'); return; }
  if (t.id === 'vt_pv') { S.fil.vt = leerFilas('vt'); $('#fil_vt').innerHTML = filasHTML('vt'); previewVenta(); return; }
  if (t.id === 'aj_bod' || t.id === 'aj_tipo') { S.fil.aj = leerFilas('aj'); $('#fil_aj').innerHTML = filasHTML('aj'); const h = $('#aj_hint'); if (h) h.textContent = AY_AJ[val('aj_tipo')] || ''; return; }
  const mv = /^vt_(\d+)_producto_id$/.exec(t.id); // al elegir un producto se propone su precio
  if (mv) { const c = $('#vt_' + mv[1] + '_precio'), p = (S.d.productos || []).find(x => x.id === t.value); if (c && !c.value && p && Number(p.precio) > 0) c.value = p.precio; previewVenta(); return; }
  if (t.id === 'pr_mod') { $('#mq').style.display = t.value === 'MAQUILA' ? '' : 'none'; return; }
  if (t.id === 'pr_prod' || t.id === 'pr_bmp') { previewOP(); return; }
  const mo = /^oc_(\d+)_producto_id$/.exec(t.id); // al elegir un producto se propone su costo promedio
  if (mo) { const c = $('#oc_' + mo[1] + '_costo'), p = (S.d.productos || []).find(x => x.id === t.value); if (c && !c.value && p && Number(p.costo_promedio) > 0) c.value = p.costo_promedio; return; }
  if (t.id === 'f_categoria_id') { // al cambiar la categoría, se actualizan las subcategorías disponibles
    S.catSel = t.value; refrescarBodegasIni(); hintCat(); const s = $('#f_subcategoria_id');
    if (s) s.innerHTML = '<option value="">— ninguna —</option>' + opc(subsDe(S.catSel), '');
    sugerir();
    return;
  }
  if (t.id === 'f_tipo' && t.tagName === 'SELECT') { // al editar, cambiar el tipo actualiza las categorías que se pueden elegir
    S.tipoSel = t.value; const cw = $('#compw'); if (cw) cw.style.display = t.value === 'PRODUCTO_TERMINADO' ? '' : 'none';
    const c = $('#f_categoria_id'), s = $('#f_subcategoria_id');
    c.innerHTML = '<option value="">— elige —</option>' + opc(catsPara(t.value), c.value); S.catSel = c.value;
    if (s) s.innerHTML = '<option value="">— ninguna —</option>' + opc(subsDe(S.catSel), ''); hintCat();
    return;
  }
  if (t.id === 'b_finalidad') { if (!S.editBod) sugerirCatsBodega(t.value); return; }
  if (t.id === 'c_tipo') { $('#c_opw').style.display = t.value === 'lista' ? '' : 'none'; return; }
  if (t.dataset.iafoto !== undefined) { const f = t.files[0]; t.value = ''; if (f) run(() => iaLlenar(f)); return; }
  if (t.dataset.logo !== undefined) { // logo de la empresa
    const file = t.files[0]; t.value = ''; if (!file) return;
    run(async () => { const img = await logoComprimir(file); const r = await api('logo.guardar', { imagen: img }); S.logo = r.logo; render(); toast('Logo guardado'); });
    return;
  }
  if (t.dataset.cmp !== undefined) { // comprobante de pago: foto (se reduce) o PDF
    const file = t.files[0]; if (!file) return;
    run(async () => {
      let mime = file.type, base64;
      if (mime === 'application/pdf') {
        if (file.size > 3 * 1024 * 1024) throw new Error('El PDF debe pesar menos de 3 MB.');
        base64 = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => ko(new Error('No se pudo leer el archivo.')); r.readAsDataURL(file); });
      } else if (/^image\//.test(mime)) { mime = 'image/jpeg'; base64 = await comprimir(file, 1600); }
      else throw new Error('Adjunta una foto o un PDF.');
      const r = await api('plan.comprobante', { nombre: file.name, mime, base64 }); S.cmp = { id: r.id, nombre: file.name };
      const o = $('#pg_fileok'); if (o) o.textContent = '✓ Adjuntado: ' + file.name; toast('Comprobante cargado. Ahora toca «Avisar mi pago».');
    });
    return;
  }
  if (t.dataset.img) { // subir una imagen: se reduce en el celular y se guarda en Google Drive
    const id = t.dataset.img, file = t.files[0];
    if (file) run(async () => {
      const r = await api('archivo.subir', { nombre: file.name, mime: 'image/jpeg', base64: await comprimir(file) });
      $('#' + id).value = r.id; const p = $('#' + id + '_p'); p.src = urlImg(r.id, 300); p.hidden = false; toast('Imagen cargada. Guarda para confirmar.');
    });
    return;
  }
  const k = t.dataset.cfg; if (!k) return;
  run(async () => {
    try { await api('config.guardar', { clave: k, valor: t.type === 'checkbox' ? String(t.checked) : t.value }); await marcarPaso(/^formula_/.test(k) ? 'paso_formulas' : 'paso_ajustes'); await recargarConfig(); toast('Guardado'); }
    catch (x) { await recargarConfig(); render(); throw x; }
  });
});
document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const t = e.target, m = /^cod_(\w+)$/.exec(t.id || '');
  if (m) { e.preventDefault(); agregarPorCodigo(m[1], t.value); }
  else if (t.id === 'q' && t.value.trim()) { const pr = productoPorCodigo(t.value); if (pr && (normCod(pr.codigo_barras) === normCod(t.value) || normCod(pr.sku) === normCod(t.value))) { e.preventDefault(); formEnt('productos', pr.id); } } });
document.addEventListener('input', e => { if (e.target.id === 'q') $('#lista').innerHTML = listaProd(); if (e.target.id === 'f_nombre' || e.target.id === 'f_sku') sugerir(); if (e.target.id === 'qi') $('#lista_i').innerHTML = listaExist(); if (e.target.id === 'qm') $('#lista_m').innerHTML = listaMovs(); if (e.target.id === 'pr_cant') previewOP(); if ((e.target.id || '').startsWith('vt_')) previewVenta(); });

const guardada = S.emp;
if (S.token && S.api) {
  S.emp = null; render();
  run(async () => {
    await cargarEmpresas();
    const e = guardada && S.empresas.find(x => x.id === guardada.id);
    if (e) await entrar(e);
  });
} else render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');


/* ===== Listas largas: se muestran por tandas («Mostrar más») para que el celular no se sature con cientos de filas ===== */
const PAG_INI = 60, PAG_MAS = 60;
function paginar() {
  const padres = new Set(); document.querySelectorAll('#app .item').forEach(i => i.parentElement && padres.add(i.parentElement));
  padres.forEach(p => {
    if (p.querySelector(':scope > .masbtn')) return;
    const it = [...p.children].filter(c => c.classList.contains('item')); if (it.length <= PAG_INI + 20 || it[0].dataset.pg) return; // dataset.pg: esta lista ya se paginó (y el usuario ya pidió ver más)
    it.forEach(c => { c.dataset.pg = '1'; });
    it.slice(PAG_INI).forEach(c => c.classList.add('pgoc'));
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn masbtn'; b.dataset.a = 'mas'; b.textContent = 'Mostrar más (' + (it.length - PAG_INI) + ' restantes)';
    it[it.length - 1].after(b);
  });
}
function mostrarMas(btn) {
  const ocultos = [...btn.parentElement.children].filter(c => c.classList.contains('pgoc'));
  ocultos.slice(0, PAG_MAS).forEach(c => c.classList.remove('pgoc'));
  if (ocultos.length <= PAG_MAS) btn.remove(); else btn.textContent = 'Mostrar más (' + (ocultos.length - PAG_MAS) + ' restantes)';
}
(() => { const app = document.getElementById('app'); if (!app || !window.MutationObserver) return; let t; new MutationObserver(() => { clearTimeout(t); t = setTimeout(paginar, 0); }).observe(app, { childList: true, subtree: true }); })();
