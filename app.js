/* ===== Estado y utilidades ===== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS = { get: k => localStorage.getItem(k) || '', set: (k, v) => localStorage.setItem(k, v), del: k => localStorage.removeItem(k) };
const S = { api: LS.get('api'), token: LS.get('token'), usuario: JSON.parse(LS.get('usuario') || 'null'), emp: JSON.parse(LS.get('emp') || 'null'),
  empresas: [], plantillas: [], d: {}, tab: 'inicio', sub: 'categorias', aj: 'func', modo: 'login', catSel: '' };

const TIPOS = { MATERIA_PRIMA:'Materia prima', PRODUCTO_TERMINADO:'Producto terminado', INSUMO:'Insumo', REVENTA:'Mercancía de reventa' };
const FINS = { MATERIA_PRIMA:'Materias primas', PRODUCTO_TERMINADO:'Producto terminado', MERCANCIA:'Mercancía', MERMA_CUARENTENA:'Merma / cuarentena', TRANSITO:'En tránsito', OTRA:'Otra' };
const ROLN = { ADMIN:'Administrador', BODEGUERO:'Bodeguero', PRODUCCION:'Producción', VENDEDOR:'Vendedor / Cajero', AUDITOR:'Auditor (solo lectura)' };
const CFG = {
  usa_produccion: ['Usa producción', 'Convierte materias primas en producto terminado. Ej.: una panadería que fabrica pan.'],
  usa_puntos_venta: ['Usa puntos de venta', 'Vendes desde cajas o tiendas ligadas a una bodega. Ej.: la caja 1 de la tienda.'],
  usa_lotes: ['Controla lotes', 'Sabes de qué lote viene cada unidad. Ej.: lote L-2026-01.'],
  usa_vencimientos: ['Controla vencimientos', 'Registra la fecha de vencimiento y avisa antes. Ej.: un yogur que vence el 30/12.'],
  usa_series: ['Usa números de serie', 'Cada unidad tiene un serial único. Ej.: un computador.'],
  permite_stock_negativo: ['Permitir stock negativo', 'Deja sacar o vender aunque no haya existencias registradas. Normalmente se deja apagado.'],
  aprobar_ajustes: ['Los ajustes requieren aprobación', 'Un administrador aprueba mermas y conteos antes de que cambien el inventario.'],
  aprobar_compras: ['Las compras requieren aprobación', 'Una orden de compra se aprueba antes de enviarse al proveedor.']
};
const ENTS_PERS = { productos:'Productos', categorias:'Categorías', unidades:'Unidades', proveedores:'Proveedores', clientes:'Clientes', bodegas:'Bodegas' };
const TIPOS_CAMPO = { texto:'Texto corto', texto_largo:'Texto largo', numero:'Número', fecha:'Fecha', lista:'Lista de opciones', si_no:'Sí / No', imagen:'Imagen' };
const T_UI = { texto:'text', texto_largo:'area', numero:'num', fecha:'date', lista:'sel', si_no:'chk', imagen:'img' };
const SUBDESC = { categorias:'Agrupan tus productos. Cada bodega guarda solo las categorías que le asignes.', unidades:'La forma de medir cada producto: kilos, litros, unidades…',
  proveedores:'Las personas o empresas a las que les compras.', clientes:'Las personas o empresas a las que les vendes.' };

const on = r => r.activa !== false && r.activo !== false;
const nom = (ent, id) => ((S.d[ent] || []).find(x => x.id === id) || {}).nombre || '—';
const adm = () => S.emp && S.emp.rol === 'ADMIN';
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
      throw new Error(j.error);
    }
    return j.datos;
  } catch (e) {
    throw e instanceof TypeError ? new Error('Sin conexión con el servidor. Revisa tu internet o la URL.') : e;
  } finally { $('#ld').style.display = 'none'; }
}
function toast(t, err) { const e = $('#toast'); e.textContent = t; e.className = err ? 'err' : ''; e.style.display = 'block'; clearTimeout(e._t); e._t = setTimeout(() => e.style.display = 'none', 4200); }
async function run(fn) { try { await fn(); } catch (e) { toast(e.message, true); } }
const abrir = h => { $('#sheet').innerHTML = h; $('#bg').classList.add('on'); };
const cerrar = () => $('#bg').classList.remove('on');
const val = k => { const e = $('#' + k); return e ? (e.type === 'checkbox' ? e.checked : e.value) : ''; };

/* ===== Campo de formulario con ejemplo ===== */
/** f: { id|k, l:etiqueta, t:tipo, ej:ejemplo, ay:ayuda, r:obligatorio, o:opciones, v:texto de la opción vacía, x:atributos } */
function campo(f, v) {
  const id = f.id || 'f_' + f.k, rq = f.r ? ' <span class="rq">*</span>' : '';
  const hint = (f.ay ? `<small class="ej">${esc(f.ay)}</small>` : '') + (f.ej ? `<small class="ej">Ej.: ${esc(f.ej)}</small>` : '');
  if (f.t === 'chk') return `<label class="chk"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}><span>${esc(f.l)}${hint}</span></label>`;
  if (f.t === 'sel') return `<label>${esc(f.l)}${rq}<select id="${id}"><option value="">${esc(f.v || '— elige —')}</option>${opc(f.o(), v)}</select>${hint}</label>`;
  if (f.t === 'area') return `<label>${esc(f.l)}${rq}<textarea id="${id}" rows="3">${esc(v ?? '')}</textarea>${hint}</label>`;
  if (f.t === 'img') return `<label>${esc(f.l)}${rq}</label><div class="imgf"><img id="${id}_p" class="th big" ${v ? `src="${urlImg(v, 300)}"` : 'hidden'} alt="">
    <input type="hidden" id="${id}" value="${esc(v || '')}"><input type="file" accept="image/*" data-img="${id}">
    <button type="button" class="link" data-a="quitarimg" data-p="${id}">Quitar imagen</button></div>${hint}`;
  const ty = { num: 'type="number" inputmode="decimal" min="0" step="any"', date: 'type="date"' }[f.t] || (f.x || '');
  return `<label>${esc(f.l)}${rq}<input id="${id}" ${ty} value="${esc(v ?? '')}">${hint}</label>`;
}
const falta = (f, v) => { if (f.r && f.t !== 'chk' && (v === '' || v == null)) throw new Error(`Falta «${f.l}»${f.ej ? '. Ej.: ' + f.ej : ''}.`); };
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

/* ===== Definición de los catálogos (formularios generados) ===== */
const ENT = {
  categorias: { t:'Categorías', s:'categoría', ti:r=>(r.padre_id ? '↳ ' : '') + r.nombre,
    su:r=>r.padre_id ? 'Subcategoría de ' + nom('categorias', r.padre_id) : 'Categoría principal' + (r.descripcion ? ' · ' + r.descripcion : ''),
    f:[{k:'nombre',l:'Nombre',r:1,ej:'Lácteos',ay:'Grupo al que pertenecen tus productos.'},
       {k:'padre_id',l:'Es subcategoría de',t:'sel',o:principales,v:'Ninguna: es categoría principal',ay:'Elígela solo si esta categoría va dentro de otra.',ej:'Alimentos'},
       {k:'descripcion',l:'Descripción',ej:'Leche, queso y yogur'}] },
  unidades: { t:'Unidades', s:'unidad', ti:r=>r.nombre, su:r=>r.codigo,
    f:[{k:'codigo',l:'Código corto',r:1,ej:'kg'},{k:'nombre',l:'Nombre',r:1,ej:'Kilogramo'}] },
  proveedores: { t:'Proveedores', s:'proveedor', ti:r=>r.nombre, su:r=>[r.contacto, r.telefono].filter(Boolean).join(' · '),
    f:[{k:'nombre',l:'Nombre o razón social',r:1,ej:'Distribuidora La Sabana S.A.S.'},{k:'nit',l:'NIT',ej:'900123456-7'},{k:'contacto',l:'Persona de contacto',ej:'María Rodríguez'},
       {k:'telefono',l:'Teléfono',ej:'3001234567'},{k:'email',l:'Correo',ej:'ventas@lasabana.com'},{k:'direccion',l:'Dirección',ej:'Cra 15 # 80-20, Bogotá'}] },
  clientes: { t:'Clientes', s:'cliente', ti:r=>r.nombre, su:r=>[r.contacto, r.telefono].filter(Boolean).join(' · '),
    f:[{k:'nombre',l:'Nombre o razón social',r:1,ej:'Supermercado El Ahorro'},{k:'nit',l:'NIT o documento',ej:'1020304050'},{k:'contacto',l:'Persona de contacto',ej:'Carlos Pérez'},
       {k:'telefono',l:'Teléfono',ej:'3109876543'},{k:'email',l:'Correo',ej:'compras@elahorro.com'},{k:'direccion',l:'Dirección',ej:'Calle 45 # 12-30, Medellín'}] },
  productos: { t:'Productos', s:'producto', ti:r=>r.nombre,
    su:r=>r.sku + ' · ' + nom('categorias', r.categoria_id) + (r.subcategoria_id ? ' › ' + nom('categorias', r.subcategoria_id) : ''),
    f:[{k:'sku',l:'SKU (código interno)',r:1,ej:'LEC-001',ay:'No se puede repetir en dos productos.'},
       {k:'nombre',l:'Nombre',r:1,ej:'Leche entera 1 L'},
       {k:'tipo',l:'Tipo de producto',t:'sel',o:()=>Object.entries(TIPOS),r:1,ej:'Materia prima',ay:'Qué es dentro de tu negocio.'},
       {k:'categoria_id',l:'Categoría',t:'sel',o:principales,r:1,ej:'Alimentos',ay:'Obligatoria. Define en qué bodegas se puede guardar.'},
       {k:'subcategoria_id',l:'Subcategoría',t:'sel',o:()=>subsDe(S.catSel),v:'— ninguna —',ej:'Lácteos',ay:'Opcional.'},
       {k:'unidad_id',l:'Unidad de medida',t:'sel',o:()=>(S.d.unidades || []).filter(on).map(x => [x.id, x.nombre]),r:1,ej:'Litro'},
       {k:'costo_promedio',l:'Costo por unidad',t:'num',ej:'2800',ay:'Lo que te cuesta cada unidad, sin puntos ni comas.'},
       {k:'precio',l:'Precio de venta',t:'num',ej:'3500'},
       {k:'stock_minimo',l:'Stock mínimo',t:'num',ej:'20',ay:'Cuando baje de esta cantidad, el sistema te avisará.'},
       {k:'maneja_lote',l:'Maneja lote',t:'chk',ay:'Actívalo si necesitas saber de qué lote viene cada unidad.'},
       {k:'maneja_vencimiento',l:'Maneja vencimiento',t:'chk',ay:'Actívalo si el producto tiene fecha de vencimiento.'},
       {k:'maneja_serie',l:'Maneja número de serie',t:'chk',ay:'Actívalo si cada unidad tiene un serial único.'},
       {k:'codigo_barras',l:'Código de barras',ej:'7701234567890'}] }
};

function formEnt(ent, id) {
  const E = ENT[ent], r = (S.d[ent] || []).find(x => x.id === id) || {}, ex = parseExtra(r);
  if (ent === 'productos' && !principales().length) return toast('Primero crea una categoría en Catálogos → Categorías.', true);
  S.catSel = r.categoria_id || '';
  abrir(`<h2>${id ? 'Editar' : 'Nueva'} ${E.s}</h2>${E.f.map(f => campo(f, r[f.k])).join('')}
    ${extraForm(ent)}${defsDe(ent).map(c => campo(defCampo(c), ex[c.clave])).join('')}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="guardar" data-p="${ent}|${id || ''}">Guardar</button></div>
    ${id ? `<button class="link" data-a="estado" data-p="${ent}|${id}|${on(r) ? 0 : 1}">${on(r) ? 'Desactivar' : 'Activar'} ${E.s}</button>` : ''}`);
}
async function guardarEnt(ent, id) {
  const reg = { id: id || undefined }, extra = {};
  ENT[ent].f.forEach(f => { reg[f.k] = val('f_' + f.k); falta(f, reg[f.k]); });
  defsDe(ent).forEach(c => { const f = defCampo(c); extra[c.clave] = val(f.id); falta(f, extra[c.clave]); });
  reg.extra = extra;
  await api('maestro.guardar', { entidad: ent, registro: reg });
  S.d[ent] = await api('maestro.listar', { entidad: ent });
  cerrar(); render(); toast('Guardado');
}

/* ===== Bodegas con categorías permitidas ===== */
function formBod(id) {
  const b = (S.d.bodegas || []).find(x => x.id === id) || { categorias: [] }, ex = parseExtra(b), cats = S.d.categorias.filter(on).filter(c => !c.padre_id);
  if (!cats.length) return toast('Primero crea al menos una categoría en Catálogos → Categorías.', true);
  abrir(`<h2>${id ? 'Editar bodega' : 'Nueva bodega'}</h2>
    ${campo({id:'b_nombre',l:'Nombre',r:1,ej:'Materias primas'}, b.nombre)}
    ${campo({id:'b_finalidad',l:'Finalidad',t:'sel',o:()=>Object.entries(FINS),r:1,ej:'Materias primas',ay:'Para qué se usa esta bodega.'}, b.finalidad)}
    ${campo({id:'b_descripcion',l:'Descripción',ej:'Cuarto frío del primer piso'}, b.descripcion)}
    <label style="margin-top:16px">Categorías que esta bodega puede guardar <span class="rq">*</span></label>
    ${cats.map(c => `<label class="chk"><input type="checkbox" class="bc" value="${esc(c.id)}" ${b.categorias.includes(c.id) ? 'checked' : ''}><span>${esc(c.nombre)}</span></label>`).join('')}
    <small class="ej">Ej.: la bodega X guarda Alimentos y Medicamentos; la bodega Y solo Alimentos. El sistema rechazará cualquier ingreso de un producto cuya categoría no esté marcada.</small>
    ${extraForm('bodegas')}${defsDe('bodegas').map(c => campo(defCampo(c), ex[c.clave])).join('')}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="bguardar" data-p="${id || ''}">Guardar bodega</button></div>
    ${id ? `<button class="link" data-a="estado" data-p="bodegas|${id}|${on(b) ? 0 : 1}">${on(b) ? 'Desactivar' : 'Activar'} bodega</button>` : ''}`);
}
async function guardarBod(id) {
  const extra = {};
  falta({l:'Nombre',r:1,ej:'Materias primas'}, val('b_nombre')); falta({l:'Finalidad',r:1,ej:'Materias primas'}, val('b_finalidad'));
  defsDe('bodegas').forEach(c => { const f = defCampo(c); extra[c.clave] = val(f.id); falta(f, extra[c.clave]); });
  await api('bodegas.guardar', { id: id || undefined, nombre: val('b_nombre'), finalidad: val('b_finalidad'), descripcion: val('b_descripcion'), extra,
    categorias: [...document.querySelectorAll('.bc:checked')].map(c => c.value) });
  S.d.bodegas = await api('bodegas.listar'); cerrar(); render(); toast('Bodega guardada');
}

/* ===== Equipo ===== */
function formEq(id) {
  const m = (S.d.equipo || []).find(x => x.id === id);
  abrir(m ? `<h2>${esc(m.nombre)}</h2><div class="sub">${esc(m.email)}</div>
      ${campo({id:'e_rol',l:'Rol',t:'sel',o:()=>Object.entries(ROLN),ay:'Define qué puede hacer esta persona.'}, m.rol)}
      <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="eqact" data-p="${id}|">Guardar rol</button></div>
      <button class="link" data-a="eqact" data-p="${id}|${m.activo ? 0 : 1}">${m.activo ? 'Quitar acceso' : 'Restaurar acceso'}</button>`
    : `<h2>Agregar persona</h2>
      ${campo({id:'e_email',l:'Correo',r:1,ej:'ana@empresa.com',x:'type="email" autocapitalize="none"'})}
      ${campo({id:'e_nombre',l:'Nombre',r:1,ej:'Ana Gómez',ay:'Solo si la persona aún no tiene cuenta.'})}
      ${campo({id:'e_clave',l:'Contraseña temporal',ej:'Temporal2026',ay:'Mínimo 8 caracteres. Solo si es una cuenta nueva; la persona la puede usar para entrar.'})}
      ${campo({id:'e_rol',l:'Rol',t:'sel',o:()=>Object.entries(ROLN),r:1,ej:'Bodeguero'}, 'BODEGUERO')}
      <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="eqnuevo">Agregar</button></div>`);
}

/* ===== Campos personalizados ===== */
function formCampo(id) {
  const c = (S.d.campos || []).find(x => x.id === id) || {};
  abrir(`<h2>${id ? 'Editar campo' : 'Nuevo campo personalizado'}</h2>
    ${campo({id:'c_entidad',l:'¿Dónde lo quieres?',t:'sel',o:()=>Object.entries(ENTS_PERS),r:1,ej:'Productos',ay:'Aparecerá en el formulario de esa sección.'}, c.entidad || 'productos')}
    ${campo({id:'c_etiqueta',l:'Nombre del campo',r:1,ej:'Color'}, c.etiqueta)}
    <label>Tipo de dato <span class="rq">*</span><select id="c_tipo" ${id ? 'disabled' : ''}>${opc(Object.entries(TIPOS_CAMPO), c.tipo || 'texto')}</select>
      <small class="ej">Usa «Imagen» para fotos, «Lista» para opciones fijas y «Sí / No» para casillas.${id ? ' El tipo no se puede cambiar después de crearlo.' : ''}</small></label>
    <div id="c_opw" style="display:${c.tipo === 'lista' ? '' : 'none'}">${campo({id:'c_opciones',l:'Opciones de la lista',t:'area',r:1,ej:'Rojo, Azul, Verde',ay:'Sepáralas con comas.'}, (c.opciones || []).join(', '))}</div>
    ${campo({id:'c_ejemplo',l:'Ejemplo para quien lo llene',ej:'Azul',ay:'Se mostrará debajo del campo.'}, c.ejemplo)}
    ${campo({id:'c_ayuda',l:'Explicación (opcional)',ej:'Color principal del empaque'}, c.ayuda)}
    ${campo({id:'c_requerido',l:'Es obligatorio',t:'chk',ay:'No se podrá guardar sin llenarlo.'}, c.requerido)}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="campoguardar" data-p="${id || ''}">Guardar campo</button></div>
    ${id ? `<button class="link" data-a="campoestado" data-p="${id}|${c.activo ? 0 : 1}">${c.activo ? 'Desactivar' : 'Activar'} campo</button>` : ''}`);
}
async function guardarCampo(id) {
  falta({l:'Nombre del campo',r:1,ej:'Color'}, val('c_etiqueta'));
  await api('campos.guardar', { id: id || undefined, entidad: val('c_entidad'), etiqueta: val('c_etiqueta'), tipo: val('c_tipo'), opciones: val('c_opciones'),
    ejemplo: val('c_ejemplo'), ayuda: val('c_ayuda'), requerido: val('c_requerido') });
  S.d.campos = await api('campos.listar'); cerrar(); render(); toast('Campo guardado');
}

/* ===== Configuración inicial guiada ===== */
function pasos() {
  const c = S.d.config || {}, D = S.d;
  return [
    { id:'ajustes', t:'Define cómo trabaja tu empresa', d:'Activa solo lo que necesitas: producción, lotes, vencimientos, puntos de venta. Puedes cambiarlo cuando quieras.', req:1, man:'paso_ajustes', ok:c.paso_ajustes === 'true', go:['ajustes','func'] },
    { id:'unidades', t:'Revisa las unidades de medida', d:'Ya cargamos las más comunes (kg, litro, unidad). Agrega las que falten.', req:1, ok:(D.unidades || []).some(on), go:['catalogos','unidades'] },
    { id:'categorias', t:'Crea tus categorías', d:'Agrupan tus productos y definen qué guarda cada bodega. Si lo necesitas, agrega subcategorías.', req:1, ok:principales().length > 0, go:['catalogos','categorias'] },
    { id:'bodegas', t:'Crea tus bodegas y elige qué categorías guarda cada una', d:'Ej.: la bodega X guarda Alimentos y Medicamentos; la bodega Y solo Alimentos.', req:1, ok:(D.bodegas || []).some(b => on(b) && b.categorias.length), go:['bodegas'] },
    { id:'campos', t:'Crea campos propios (opcional)', d:'Si necesitas datos que el sistema no trae, como el color de un producto o su foto, créalos aquí.', man:'paso_campos', ok:c.paso_campos === 'true' || (D.campos || []).length > 0, go:['ajustes','campos'] },
    { id:'terceros', t:'Registra proveedores y clientes (opcional)', d:'Los usarás en compras y ventas. Puedes hacerlo más adelante.', man:'paso_terceros', ok:c.paso_terceros === 'true' || (D.proveedores || []).length > 0 || (D.clientes || []).length > 0, go:['catalogos','proveedores'] },
    { id:'equipo', t:'Invita a tu equipo (opcional)', d:'Cada persona entra con su cuenta y un rol: bodeguero, producción, vendedor o auditor.', man:'paso_equipo', ok:c.paso_equipo === 'true' || (D.equipo || []).length > 1, go:['ajustes','equipo'] },
    { id:'productos', t:'Crea tus primeros productos', d:'Cada producto necesita una categoría, un tipo y una unidad de medida.', req:1, ok:(D.productos || []).length > 0, go:['productos'] }
  ];
}
const basicoOk = () => pasos().filter(p => p.req).every(p => p.ok);
function vInicio() {
  const P = pasos(), req = P.filter(p => p.req), hechos = req.filter(p => p.ok).length, sig = P.find(p => p.req && !p.ok);
  return `<div class="prog"><div class="bar"><i style="width:${hechos / req.length * 100}%"></i></div>
    <div class="sub" style="margin-top:6px">${hechos} de ${req.length} pasos obligatorios listos${sig ? '' : ' · ¡La configuración básica está completa!'}</div></div>` +
    P.map((p, i) => {
      const bloq = p.req && P.slice(0, i).some(q => q.req && !q.ok), est = p.ok ? 'Hecho' : bloq ? 'Bloqueado' : p === sig ? 'Siguiente' : p.req ? 'Pendiente' : 'Opcional';
      return `<div class="paso ${p.ok ? 'ok' : ''} ${p === sig ? 'sig' : ''} ${bloq ? 'bloq' : ''}"><div class="num">${p.ok ? '✓' : i + 1}</div><div class="pc"><b>${esc(p.t)}</b>
        <div class="sub">${esc(p.d)}${bloq ? ' Completa primero los pasos anteriores.' : ''}</div>
        <div class="pb"><span class="tag ${p === sig ? 'f' : ''}">${est}</span>${bloq ? '' : `<button class="btn mini" data-a="paso" data-p="${p.id}">${p.ok ? 'Revisar' : 'Ir al paso'}</button>`}
        ${p.man && !p.ok && !bloq ? `<button class="btn mini" data-a="marcar" data-p="${p.man}">Marcar como hecho</button>` : ''}</div></div></div>`;
    }).join('');
}

/* ===== Vistas ===== */
function vSetup() {
  return `<div class="center"><h1>Conectar con el servidor</h1><p class="sub" style="margin:8px 0">Pega la URL de tu Web App de Apps Script.</p>
    ${campo({id:'url',l:'URL del servidor',r:1,ej:'https://script.google.com/macros/s/AKfycb.../exec',x:'inputmode="url" autocapitalize="none"'}, S.api)}
    <div class="btns"><button class="btn pri" data-a="url">Guardar</button></div></div>`;
}
function vAuth() {
  const reg = S.modo === 'registro';
  return `<div class="center"><h1>Inventarios</h1><p class="sub" style="margin:4px 0 8px">${reg ? 'Crea tu cuenta' : 'Inicia sesión'}</p>
    ${reg ? campo({id:'a_nombre',l:'Tu nombre',r:1,ej:'Ana Gómez',x:'autocomplete="name"'}) : ''}
    ${campo({id:'a_email',l:'Correo',r:1,ej:'ana@empresa.com',x:'type="email" autocapitalize="none" autocomplete="email"'})}
    ${campo({id:'a_clave',l:'Contraseña',r:1,ej:reg ? 'Mínimo 8 caracteres, por ejemplo: Inventario2026' : '',x:`type="password" autocomplete="${reg ? 'new-password' : 'current-password'}"`})}
    <div class="btns"><button class="btn pri" data-a="${reg ? 'registro' : 'login'}">${reg ? 'Crear cuenta' : 'Entrar'}</button></div>
    <button class="link" data-a="modo">${reg ? 'Ya tengo cuenta' : 'Crear una cuenta nueva'}</button>
    <button class="link" data-a="cambiarurl">Cambiar servidor</button></div>`;
}
function vEmpresas() {
  return `<div class="center"><h1>Tus empresas</h1><p class="sub">Hola, ${esc(S.usuario.nombre)}</p>
    ${S.empresas.map(e => `<button class="item" data-a="empresa" data-p="${esc(e.id)}"><span><b>${esc(e.nombre)}</b><div class="sub">${esc(ROLN[e.rol])}</div></span><span class="sub">›</span></button>`).join('') || '<div class="empty">Aún no tienes empresas. Crea la primera.</div>'}
    <div class="btns"><button class="btn pri" data-a="empnueva">Nueva empresa</button></div><button class="link" data-a="salir">Cerrar sesión</button></div>`;
}
function formEmpresa() {
  abrir(`<h2>Nueva empresa</h2>${campo({id:'m_nombre',l:'Nombre de la empresa',r:1,ej:'Lácteos del Valle S.A.S.'})}
    <div class="row">${campo({id:'m_nit',l:'NIT',ej:'900123456-7'})}${campo({id:'m_moneda',l:'Moneda',ej:'COP',x:'maxlength="3"'}, 'COP')}</div>
    ${campo({id:'m_tipo',l:'Tipo de negocio',t:'sel',o:()=>S.plantillas.map(p => [p.id, p.nombre]),r:1,ej:'Alimentos',ay:'Cargamos categorías, unidades y bodegas sugeridas. Luego puedes editarlo todo.'}, 'manufactura')}
    <div class="btns"><button class="btn" data-a="x">Cancelar</button><button class="btn pri" data-a="empcrear">Crear empresa</button></div>`);
}
function thumb(ent, r) {
  const ex = parseExtra(r), d = defsDe(ent).find(c => c.tipo === 'imagen' && ex[c.clave]);
  return d ? `<img class="th" loading="lazy" alt="" src="${urlImg(ex[d.clave], 120)}">` : '';
}
function lista(arr, ent, vacio) {
  return arr.length ? arr.map(r => `<button class="item ${on(r) ? '' : 'off'}" data-a="editar" data-p="${ent}|${r.id}"><span class="fl">${thumb(ent, r)}<span><b>${esc(ENT[ent].ti(r))}</b>
    <div class="sub">${esc(ENT[ent].su(r))}${on(r) ? '' : ' · Inactivo'}</div></span></span><span class="sub">${adm() ? 'Editar' : ''}</span></button>`).join('') : `<div class="empty">${vacio}</div>`;
}
function listaProd() {
  const q = ($('#q') || {}).value ? $('#q').value.toLowerCase() : '';
  return lista((S.d.productos || []).filter(p => !q || [p.nombre, p.sku, nom('categorias', p.categoria_id), nom('categorias', p.subcategoria_id)].join(' ').toLowerCase().includes(q)), 'productos', 'Aún no hay productos. Toca + para crear el primero.');
}
const vProd = () => `<input id="q" type="search" placeholder="Buscar por nombre, SKU o categoría. Ej.: leche" style="margin-top:10px"><div id="lista">${listaProd()}</div>`;
const vCat = () => `<div class="chips">${['categorias','unidades','proveedores','clientes'].map(k => `<button class="chip ${S.sub === k ? 'on' : ''}" data-a="sub" data-p="${k}">${ENT[k].t}</button>`).join('')}</div>
  <div class="sub">${esc(SUBDESC[S.sub])}</div>${lista(ordenCats(S.sub), S.sub, 'Nada por aquí todavía. Toca + para agregar.')}`;
function vBod() {
  const L = S.d.bodegas || [];
  return L.map(b => `<button class="item ${on(b) ? '' : 'off'}" data-a="editarbod" data-p="${esc(b.id)}"><span><b>${esc(b.nombre)}</b><div><span class="tag f">${esc(FINS[b.finalidad] || b.finalidad)}</span>${on(b) ? '' : '<span class="tag">Inactiva</span>'}</div>
    <div>${b.categorias.map(c => `<span class="tag">${esc(nom('categorias', c))}</span>`).join('')}</div></span><span class="sub">${adm() ? 'Editar' : ''}</span></button>`).join('') || '<div class="empty">Aún no hay bodegas. Toca + para crear la primera.</div>';
}
const vEq = () => (S.d.equipo || []).map(m => `<button class="item ${m.activo ? '' : 'off'}" data-a="eqedit" data-p="${esc(m.id)}"><span><b>${esc(m.nombre)}</b><div class="sub">${esc(m.email)}</div></span><span class="tag f">${esc(ROLN[m.rol])}</span></button>`).join('');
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
  return `<h2 style="margin-top:12px">${esc(S.emp.nombre)}</h2><div class="sub">${esc(ROLN[S.emp.rol])} · ${esc(S.usuario.email)}</div>
    <h2 style="margin-top:20px">Cómo trabaja esta empresa</h2>
    ${Object.keys(CFG).map(k => `<div class="sw"><span><b>${esc(CFG[k][0])}</b><small class="ej">${esc(CFG[k][1])}</small></span><input type="checkbox" data-cfg="${k}" ${c[k] === 'true' ? 'checked' : ''} ${adm() ? '' : 'disabled'}></div>`).join('')}
    <div class="sw"><span><b>Salida de lotes</b><small class="ej">FIFO saca primero lo que entró primero. FEFO saca primero lo que vence primero (ideal para alimentos y medicinas).</small></span>
    <select data-cfg="metodo_salida" style="width:auto" ${adm() ? '' : 'disabled'}>${opc([['FIFO','FIFO'],['FEFO','FEFO']], c.metodo_salida)}</select></div>
    <div class="btns"><button class="btn" data-a="cambiaremp">Cambiar de empresa</button><button class="btn" data-a="salir">Cerrar sesión</button></div>`;
}
function vAj() {
  const subs = adm() ? [['func','Funcionamiento'],['equipo','Equipo y roles'],['campos','Campos personalizados']] : [['func','Funcionamiento']];
  const body = { func: vFunc, equipo: vEq, campos: vCampos }[S.aj]();
  return (subs.length > 1 ? `<div class="chips">${subs.map(([k, l]) => `<button class="chip ${S.aj === k ? 'on' : ''}" data-a="aj" data-p="${k}">${l}</button>`).join('')}</div>` : '') + body;
}
const TABS = [['inicio','Inicio','Configuración inicial','Los pasos, en orden, para dejar tu empresa lista.'],
  ['productos','Productos','Productos','Lo que compras, fabricas o vendes.'],
  ['bodegas','Bodegas','Bodegas','Los lugares donde guardas el inventario y las categorías que acepta cada uno.'],
  ['catalogos','Catálogos','Catálogos','Listas base que usas al crear productos: categorías, unidades, proveedores y clientes.'],
  ['ajustes','Ajustes','Ajustes','Cómo funciona tu empresa, tu equipo y tus campos propios.']];
function vShell() {
  const tabs = TABS.filter(t => t[0] !== 'inicio' || adm()), T = tabs.find(t => t[0] === S.tab) || tabs[0];
  const body = { inicio: vInicio, productos: vProd, bodegas: vBod, catalogos: vCat, ajustes: vAj }[T[0]]();
  const fab = adm() && (['productos','bodegas','catalogos'].includes(T[0]) || (T[0] === 'ajustes' && S.aj !== 'func'));
  return `<div class="app"><header><h1>${esc(T[2])}</h1><div class="sub">${esc(S.emp.nombre)} · ${esc(T[3])}</div></header><main>${body}</main></div>
    ${fab ? '<button class="fab" data-a="nuevo" aria-label="Nuevo">+</button>' : ''}
    <nav>${tabs.map(([k, l]) => `<button data-a="tab" data-p="${k}" class="${T[0] === k ? 'on' : ''}">${l}</button>`).join('')}</nav>`;
}
function render() {
  $('#app').innerHTML = !S.api ? vSetup() : !S.token ? vAuth() : !S.emp ? vEmpresas() : vShell();
}

/* ===== Sesión y flujo ===== */
function salir() { ['token','usuario','emp'].forEach(LS.del); S.token = ''; S.usuario = null; S.emp = null; S.d = {}; cerrar(); render(); }
async function iniciar(r) {
  S.token = r.token; S.usuario = r.usuario; LS.set('token', r.token); LS.set('usuario', JSON.stringify(r.usuario));
  await cargarEmpresas();
}
async function cargarEmpresas() {
  [S.empresas, S.plantillas] = await Promise.all([api('empresas.mis'), api('plantillas.listar')]);
  S.emp = null; LS.del('emp'); render();
  if (!S.empresas.length) formEmpresa();
}
async function recargarConfig() { [S.d.config, S.d.equipo] = await Promise.all([api('config.listar'), adm() ? api('equipo.listar') : []]); }
async function entrar(e) {
  S.emp = e; LS.set('emp', JSON.stringify(e));
  const ents = ['categorias','unidades','productos','proveedores','clientes'];
  const [bod, cfg, eq, campos, ...r] = await Promise.all([api('bodegas.listar'), api('config.listar'), adm() ? api('equipo.listar') : [], api('campos.listar'), ...ents.map(x => api('maestro.listar', { entidad: x }))]);
  S.d = { bodegas: bod, config: cfg, equipo: eq, campos }; ents.forEach((x, i) => S.d[x] = r[i]);
  S.tab = adm() && !basicoOk() ? 'inicio' : 'productos'; S.aj = 'func'; cerrar(); render();
}
function ir([tab, sub]) { S.tab = tab; if (tab === 'catalogos' && sub) S.sub = sub; if (tab === 'ajustes') S.aj = sub || 'func'; render(); }

/* ===== Eventos ===== */
document.addEventListener('click', e => {
  if (e.target.id === 'bg') return cerrar();
  const t = e.target.closest('[data-a]'); if (!t) return;
  const a = t.dataset.a, p = t.dataset.p || '', [p1, p2, p3] = p.split('|');
  run(async () => {
    if (a === 'x') cerrar();
    else if (a === 'url') { falta({l:'URL del servidor',r:1,ej:'https://script.google.com/macros/s/AKfycb.../exec'}, val('url').trim()); S.api = val('url').trim(); if (!/^https:\/\/script\.google\.com\/.+\/exec/.test(S.api)) { S.api = ''; throw new Error('La URL debe empezar con https://script.google.com y terminar en /exec.'); } LS.set('api', S.api); render(); }
    else if (a === 'cambiarurl') { S.api = ''; render(); }
    else if (a === 'modo') { S.modo = S.modo === 'login' ? 'registro' : 'login'; render(); }
    else if (a === 'login') { falta({l:'Correo',r:1,ej:'ana@empresa.com'}, val('a_email')); await iniciar(await api('auth.login', { email: val('a_email'), clave: val('a_clave') })); }
    else if (a === 'registro') { falta({l:'Tu nombre',r:1,ej:'Ana Gómez'}, val('a_nombre')); await iniciar(await api('auth.registro', { nombre: val('a_nombre'), email: val('a_email'), clave: val('a_clave') })); }
    else if (a === 'salir') { try { await api('auth.salir'); } catch (x) {} salir(); }
    else if (a === 'empresa') await entrar(S.empresas.find(x => x.id === p));
    else if (a === 'empnueva') formEmpresa();
    else if (a === 'empcrear') { falta({l:'Nombre de la empresa',r:1,ej:'Lácteos del Valle S.A.S.'}, val('m_nombre')); const r = await api('empresas.crear', { nombre: val('m_nombre'), nit: val('m_nit'), moneda: val('m_moneda'), tipo_negocio: val('m_tipo') }); cerrar(); await cargarEmpresas(); await entrar(S.empresas.find(x => x.id === r.id)); }
    else if (a === 'cambiaremp') await cargarEmpresas();
    else if (a === 'tab') { S.tab = p; render(); }
    else if (a === 'sub') { S.sub = p; render(); }
    else if (a === 'aj') { S.aj = p; render(); }
    else if (a === 'paso') { const P = pasos(); ir(P.find(x => x.id === p).go); }
    else if (a === 'marcar') { await api('config.guardar', { clave: p, valor: 'true' }); await recargarConfig(); render(); }
    else if (a === 'nuevo') {
      if (S.tab === 'bodegas') formBod();
      else if (S.tab === 'ajustes') S.aj === 'equipo' ? formEq() : formCampo();
      else formEnt(S.tab === 'productos' ? 'productos' : S.sub);
    }
    else if (a === 'editar') { if (adm()) formEnt(p1, p2); }
    else if (a === 'editarbod') { if (adm()) formBod(p); }
    else if (a === 'eqedit') formEq(p);
    else if (a === 'campoedit') formCampo(p);
    else if (a === 'campoguardar') await guardarCampo(p);
    else if (a === 'campoestado') { await api('campos.estado', { id: p1, activo: p2 === '1' }); S.d.campos = await api('campos.listar'); cerrar(); render(); }
    else if (a === 'quitarimg') { $('#' + p).value = ''; $('#' + p + '_p').hidden = true; }
    else if (a === 'guardar') await guardarEnt(p1, p2);
    else if (a === 'bguardar') await guardarBod(p);
    else if (a === 'estado') {
      if (p1 === 'bodegas') { await api('bodegas.estado', { id: p2, activo: p3 === '1' }); S.d.bodegas = await api('bodegas.listar'); }
      else { await api('maestro.estado', { entidad: p1, id: p2, activo: p3 === '1' }); S.d[p1] = await api('maestro.listar', { entidad: p1 }); }
      cerrar(); render();
    }
    else if (a === 'eqnuevo') { falta({l:'Correo',r:1,ej:'ana@empresa.com'}, val('e_email')); await api('equipo.agregar', { email: val('e_email'), nombre: val('e_nombre'), clave: val('e_clave'), rol: val('e_rol') }); S.d.equipo = await api('equipo.listar'); cerrar(); render(); toast('Persona agregada'); }
    else if (a === 'eqact') { const [id, act] = p.split('|'); await api('equipo.actualizar', act === '' ? { id, rol: val('e_rol') } : { id, activo: act === '1' }); S.d.equipo = await api('equipo.listar'); cerrar(); render(); toast('Actualizado'); }
  });
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'f_categoria_id') { // al cambiar la categoría, se actualizan las subcategorías disponibles
    S.catSel = t.value; const s = $('#f_subcategoria_id');
    if (s) s.innerHTML = '<option value="">— ninguna —</option>' + opc(subsDe(S.catSel), '');
    return;
  }
  if (t.id === 'c_tipo') { $('#c_opw').style.display = t.value === 'lista' ? '' : 'none'; return; }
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
    try { await api('config.guardar', { clave: k, valor: t.type === 'checkbox' ? String(t.checked) : t.value }); await recargarConfig(); toast('Guardado'); }
    catch (x) { await recargarConfig(); render(); throw x; }
  });
});
document.addEventListener('input', e => { if (e.target.id === 'q') $('#lista').innerHTML = listaProd(); });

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
