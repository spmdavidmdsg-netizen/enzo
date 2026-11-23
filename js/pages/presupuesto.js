/* Presupuesto (Control › Presupuesto).
   Se arma una vez al inicio del mes: ingresos y gastos, cada gasto exacto (sabes cuánto) o estimado (un tope),
   con su categoría. No se registra cada gasto: al cerrar el mes anotas lo real de cada partida y cuadras tu dinero.
   Cada mes se arma desde cero (o copiando el anterior con un botón). Todo en pesos.
   Caja: con lo que tienes hoy, mes por mes hacia adelante: ingresos y gastos de cada plan, menos compromisos
   (pagos que no se repiten, sin intereses). Debajo, proyecciones de ahorros e inversiones. Todo a mano.
   Hojas: Presupuesto (partidas) y Meses (lo que tenías al empezar y lo que hay en tus cuentas al cerrar). */
import { esc, uid, MESES, cap, pieHoja } from '../util.js';
import { desplegable } from '../desplegable.js';

const hoyMes = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const ui = { mes: hoyMes(), vista: 'plan', segDesde: null, cajaDesde: 1 };   // segDesde: posición previa del selector, para animar; cajaDesde: primer mes que muestra la caja (1 = el próximo)
const IDX = { plan: 0, cierre: 1, caja: 2 };
const esMac = () => matchMedia('(min-width:820px)').matches;

/* ---------- categorías (editables, como los tipos de actividad) ---------- */
const BASE = [
  { k: 'vivienda', l: 'Vivienda', color: '#c9bcff' }, { k: 'comida', l: 'Comida', color: '#ffc99a' },
  { k: 'transporte', l: 'Transporte', color: '#9ad0f5' }, { k: 'suscripciones', l: 'Suscripciones', color: '#bdeca6' },
  { k: 'salud', l: 'Salud', color: '#f5a3b5' }, { k: 'ocio', l: 'Ocio', color: '#fdf5b0' },
  { k: 'ahorro', l: 'Ahorro', color: '#7ee0c3' }, { k: 'otros', l: 'Otros', color: '#c8ccd4' }
];
export function categorias(s) {
  const f = s.config.find(c => c.id === 'categorias');
  let l = null; try { l = f && JSON.parse(f.valor); } catch (e) {}
  if (!Array.isArray(l) || !l.length) l = BASE;
  if (!l.some(c => c.k === 'otros')) l = [...l, BASE.find(c => c.k === 'otros')];
  return l;
}
const cat = (s, k) => categorias(s).find(c => c.k === k) || categorias(s).find(c => c.k === 'otros');

/* ---------- números ---------- */
const num = v => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
const tieneReal = p => p.real !== '' && p.real != null && isFinite(parseFloat(p.real));
export const dinero = n => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('es-MX');
const sinSigno = n => Math.abs(Math.round(n)).toLocaleString('es-MX');
const nombreMes = k => { const [y, m] = k.split('-').map(Number); return `${cap(MESES[m - 1])} ${y}`; };
const mover = (k, d) => { const [y, m] = k.split('-').map(Number), x = new Date(y, m - 1 + d, 1); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); };
const delMes = (s, k) => s.partidas.filter(p => p.mes === k).sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0) || String(a.nombre).localeCompare(String(b.nombre)));

/* ---------- lo que traes del mes anterior (Plan y Caja dicen lo mismo) ----------
   Si el mes anterior ya tiene cierre, se usa lo real: lo que hay en tus cuentas o, si no lo anotaste, el "Deberías tener".
   Si no: el próximo mes empieza con tu "Tienes hoy" y cada mes siguiente con lo que terminó el anterior según su plan.
   El mes actual y los pasados empiezan con su "Tenías al empezar" del Cierre. */
const pagoDe = (c, k) => num((c.pagos || {})[k]);
const comDe = (s, k) => s.compromisos.filter(c => pagoDe(c, k) > 0);
function totMes(s, k, conReal) {
  const ps = delMes(s, k), v = p => conReal && tieneReal(p) ? num(p.real) : num(p.monto);
  return { ing: ps.filter(p => p.tipo === 'ingreso').reduce((t, p) => t + v(p), 0), gas: ps.filter(p => p.tipo === 'gasto').reduce((t, p) => t + v(p), 0), com: comDe(s, k).reduce((t, c) => t + pagoDe(c, k), 0) };
}
const vacio = v => v === '' || v == null;
function finReal(s, k) {
  const m = s.meses.find(x => x.id === k); if (!m) return null;
  if (!vacio(m.final)) return num(m.final);
  if (!vacio(m.inicial)) { const t = totMes(s, k, true); return num(m.inicial) + t.ing - t.gas - t.com; }
  return null;
}
export function traes(s, k, prof = 0) {
  if (prof > 36) return null;
  const sig = mover(hoyMes(), 1), prev = mover(k, -1), mesAnt = MESES[Number(prev.split('-')[1]) - 1];
  const r = finReal(s, prev);
  if (k <= hoyMes()) {
    const m = s.meses.find(x => x.id === k);
    if (m && !vacio(m.inicial)) return { v: num(m.inicial), txt: 'Empezaste el mes con' };
    return r === null ? null : { v: r, txt: r < 0 ? `Arrastras de ${mesAnt}` : `Traes de ${mesAnt}` };
  }
  if (r !== null) return { v: r, txt: r < 0 ? `Arrastras de ${mesAnt}` : `Traes de ${mesAnt}` };
  if (k === sig) { const c = s.config.find(x => x.id === 'cajaHoy'); return c && !vacio(c.valor) ? { v: num(c.valor), txt: 'Empiezas con · lo que tienes hoy' } : null; }
  const t = traes(s, prev, prof + 1); if (!t) return null;
  const x = totMes(s, prev, false), v = t.v + x.ing - x.gas - x.com;
  return { v, txt: v < 0 ? `Arrastras de ${mesAnt}` : `Traes de ${mesAnt}` };
}

/* ---------- vista ---------- */
export const pausarRender = () => !!document.activeElement?.closest?.('.pp-cierre,.pp-caja');
export function render(ctx) {
  const s = ctx.store.state;
  const ps = delMes(s, ui.mes);
  const seg = `<div class="seg pp-seg st" style="--n:3;--i:${IDX[ui.vista] || 0}" role="group" aria-label="Plan, cierre o caja">${[['plan', 'Plan'], ['cierre', 'Cierre'], ['caja', 'Caja']].map(v => `<button data-pvista="${v[0]}" aria-pressed="${ui.vista === v[0]}">${v[1]}</button>`).join('')}</div>`;
  if (ui.vista === 'caja') return `<div class="pp"><div class="r-head st"><h1>Caja</h1>
      <div class="daynav"><button class="icon" data-cmes="-1" aria-label="Meses anteriores" ${ui.cajaDesde <= 1 ? 'disabled' : ''}><svg viewBox="0 0 16 16"><path d="M10 3L5 8l5 5"/></svg></button><button class="icon" data-cmes="1" aria-label="Meses siguientes"><svg viewBox="0 0 16 16"><path d="M6 3l5 5-5 5"/></svg></button></div></div>${seg}${caja(s)}</div>`;
  const cab = `<div class="r-head st"><h1>${nombreMes(ui.mes)}</h1>
      <div class="daynav"><button class="icon" data-pmes="-1" aria-label="Mes anterior"><svg viewBox="0 0 16 16"><path d="M10 3L5 8l5 5"/></svg></button><button class="icon" data-pmes="1" aria-label="Mes siguiente"><svg viewBox="0 0 16 16"><path d="M6 3l5 5-5 5"/></svg></button></div></div>
    ${seg}`;
  if (!ps.length && !comDe(s, ui.mes).length) {
    const ant = delMes(s, mover(ui.mes, -1));
    return `<div class="pp">${cab}<p class="empty st" style="--i:2">Sin partidas en ${nombreMes(ui.mes).toLowerCase()}. Agrega tus ingresos y gastos con el círculo.</p>
      ${ant.length ? `<button class="btn sm glass st" style="--i:3;margin-top:12px" data-copiar-ant>Copiar el plan de ${MESES[Number(mover(ui.mes, -1).split('-')[1]) - 1]}</button>` : ''}</div>`;
  }
  return `<div class="pp">${cab}${ui.vista === 'cierre' ? cierre(s, ps) : plan(s, ps)}</div>`;
}

function fila(s, p) {
  const c = p.tipo === 'gasto' ? cat(s, p.categoria) : null;
  const det = p.tipo === 'ingreso' ? 'Ingreso' : (p.modo === 'estimado' ? 'Estimado' : 'Exacto');
  return `<button class="pp-row" data-par="${esc(p.id)}"><b>${esc(p.nombre)}</b><small>${det}</small><em class="${p.tipo === 'ingreso' ? 'in' : ''}">${dinero(num(p.monto))}</em></button>`;
}

function plan(s, ps) {
  const ing = ps.filter(p => p.tipo === 'ingreso'), gas = ps.filter(p => p.tipo === 'gasto');
  const tIng = ing.reduce((t, p) => t + num(p.monto), 0), tGas = gas.reduce((t, p) => t + num(p.monto), 0);
  const coms = comDe(s, ui.mes), tCom = coms.reduce((t, c) => t + pagoDe(c, ui.mes), 0), tr = traes(s, ui.mes);
  const libre = (tr ? tr.v : 0) + tIng - tGas - tCom;
  const exactos = gas.filter(p => p.modo !== 'estimado').reduce((t, p) => t + num(p.monto), 0);
  /* por categoría, en el orden de tus categorías */
  const grupos = categorias(s).map(c => ({ c, ps: gas.filter(p => cat(s, p.categoria).k === c.k) })).filter(g => g.ps.length)
    .map(g => ({ ...g, t: g.ps.reduce((t, p) => t + num(p.monto), 0) }));
  const base = Math.max(tIng + Math.max(0, tr ? tr.v : 0), tGas + tCom) || 1;
  const reparto = grupos.map(g => `<i style="flex:${g.t / base};background:${g.c.color}" title="${esc(g.c.l)}: ${dinero(g.t)}"></i>`).join('')
    + (tCom ? `<i class="comp" style="flex:${tCom / base}" title="Compromisos: ${dinero(tCom)}"></i>` : '')
    + (libre > 0 ? `<i class="libre" style="flex:${libre / base}" title="Libre: ${dinero(libre)}"></i>` : '');
  const leyenda = grupos.map(g => `<span><i style="background:${g.c.color}"></i>${esc(g.c.l)}</span>`).join('') + (tCom ? '<span><i class="comp"></i>Compromisos</span>' : '') + (libre > 0 ? '<span><i class="libre"></i>Libre</span>' : '');
  const formula = tr || tCom ? `<p class="note pp-formula">${tr ? `${dinero(tr.v)} que ${tr.v < 0 ? 'arrastras' : 'traes'} + ` : ''}${dinero(tIng)} − ${dinero(tGas)} gastos${tCom ? ` − ${dinero(tCom)} compromisos` : ''}</p>` : '';
  const filaCom = c => { const ms = Object.keys(c.pagos || {}).filter(k => pagoDe(c, k) > 0).sort(), i = ms.indexOf(ui.mes) + 1;
    return `<button class="pp-row" data-comp="${esc(c.id)}"><b>${esc(c.nombre)}</b><small>${ms.length > 1 ? `Pago ${i} de ${ms.length}` : '1 pago'}</small><em class="comp">${dinero(pagoDe(c, ui.mes))}</em></button>`; };
  /* el mes pasado, si ya cerró */
  const ant = delMes(s, mover(ui.mes, -1)).filter(p => p.tipo === 'gasto');
  let nota = '';
  if (ant.length && ant.every(tieneReal)) {
    const d = ant.reduce((t, p) => t + num(p.real) - num(p.monto), 0);
    nota = `<p class="note pp-ant">${cap(MESES[Number(mover(ui.mes, -1).split('-')[1]) - 1])} cerró ${Math.abs(d) < 1 ? 'justo en lo planeado' : `con ${dinero(Math.abs(d))} ${d > 0 ? 'sobre' : 'bajo'} lo planeado`}.</p>`;
  }
  const resumen = `<div class="pp-res st" style="--i:2">
      ${tr ? `<div class="pp-trae${tr.v < 0 ? ' neg' : ''}"><span>${tr.txt}</span><b>${dinero(tr.v)}</b></div>` : ''}
      <span class="h">${libre >= 0 ? 'Te queda libre' : 'Te faltan'}</span>
      <p class="pp-big${libre < 0 ? ' neg' : ''}">${dinero(Math.abs(libre))} <small>de ${dinero(tIng + Math.max(0, tr ? tr.v : 0))}</small></p>
      ${formula}
      ${grupos.length ? `<div class="pp-reparto" aria-hidden="true">${reparto}</div><div class="pp-ley">${leyenda}</div>` : ''}
      <div class="pp-3"><div class="card"><b>${dinero(tIng)}</b><span>ingresos</span></div><div class="card"><b>${dinero(exactos)}</b><span>exactos</span></div><div class="card"><b>${dinero(tGas - exactos)}</b><span>estimados</span></div></div>
      ${nota}
    </div>`;
  const listas = `<div class="pp-listas st" style="--i:3">
      <section class="sec"><span class="h">Ingresos</span>
        ${ing.length ? `<div class="card pp-lista">${ing.map(p => fila(s, p)).join('')}</div>` : '<p class="note">Sin ingresos. Agrégalos con el círculo.</p>'}</section>
      ${coms.length ? `<section class="sec"><span class="h">Compromisos</span><div class="card pp-lista">${coms.map(filaCom).join('')}</div></section>` : ''}
      <section class="sec"><span class="h">Gastos</span>
        ${grupos.length ? `<div class="card pp-lista">${grupos.map(g => `<div class="pp-cat"><span><i style="background:${g.c.color}"></i>${esc(g.c.l)}</span><em>${dinero(g.t)}</em></div>${g.ps.map(p => fila(s, p)).join('')}`).join('')}</div>` : '<p class="note">Sin gastos todavía.</p>'}</section>
    </div>`;
  return `<div class="pp-plan">${resumen}${listas}</div>`;
}

function cierre(s, ps) {
  const ing = ps.filter(p => p.tipo === 'ingreso'), gas = ps.filter(p => p.tipo === 'gasto');
  const m = s.meses.find(x => x.id === ui.mes) || {};
  const filaC = p => {
    const r = tieneReal(p), d = r ? num(p.real) - num(p.monto) : 0;
    const clase = !r || Math.abs(d) < 1 ? '' : (p.tipo === 'gasto' ? (d > 0 ? 'mas' : 'menos') : (d < 0 ? 'mas' : 'menos'));
    return `<div class="pp-c"><span>${esc(p.nombre)}</span><span>${sinSigno(num(p.monto))}</span>
      <label class="pp-in ${clase}"><input inputmode="decimal" data-real="${esc(p.id)}" value="${r ? sinSigno(num(p.real)) : ''}" placeholder="—" aria-label="Real de ${esc(p.nombre)}" autocomplete="off"></label></div>`;
  };
  const grupos = categorias(s).map(c => ({ c, ps: gas.filter(p => cat(s, p.categoria).k === c.k) })).filter(g => g.ps.length);
  return `<div class="pp-cierre">
    <p class="note st" style="--i:2;margin-top:12px">Anota lo real de cada partida. Lo que dejes vacío cuenta como lo planeado.</p>
    <div class="card pp-tabla st" style="--i:3">
      <div class="pp-c cab"><span></span><span>Plan</span><span>Real</span></div>
      ${ing.length ? `<div class="pp-cat"><span>Ingresos</span></div>${ing.map(filaC).join('')}` : ''}
      ${grupos.map(g => `<div class="pp-cat"><span><i style="background:${g.c.color}"></i>${esc(g.c.l)}</span></div>${g.ps.map(filaC).join('')}`).join('')}
    </div>
    <div class="card pp-cuadre st" style="--i:4">
      <span class="h">Cuadre de dinero</span>
      <div class="l"><span>Tenías al empezar</span><label class="pp-in"><input inputmode="decimal" data-mes="inicial" value="${m.inicial !== undefined && m.inicial !== '' ? sinSigno(num(m.inicial)) : ''}" placeholder="—" aria-label="Lo que tenías al empezar el mes" autocomplete="off"></label></div>
      <div class="l"><span>+ Ingresos reales</span><b data-t="ing"></b></div>
      <div class="l"><span>− Gastos reales</span><b data-t="gas"></b></div>
      ${comDe(s, ui.mes).length ? '<div class="l"><span>− Compromisos</span><b data-t="com"></b></div>' : ''}
      <div class="l t"><span>Deberías tener</span><b data-t="deberias"></b></div>
      <div class="l"><span>Tienes en tus cuentas</span><label class="pp-in"><input inputmode="decimal" data-mes="final" value="${m.final !== undefined && m.final !== '' ? sinSigno(num(m.final)) : ''}" placeholder="—" aria-label="Lo que tienes en tus cuentas" autocomplete="off"></label></div>
      <div class="pp-estado" data-t="estado"></div>
    </div>
  </div>`;
}

/* Totales del cuadre: se recalculan mientras escribes, sin redibujar la página. */
function cuadrar(view, s) {
  const caja = view.querySelector('.pp-cuadre'); if (!caja) return;
  const val = (p) => { const i = view.querySelector(`[data-real="${CSS.escape(p.id)}"]`); const v = i ? i.value.trim() : ''; return v === '' ? num(p.monto) : num(v); };
  const ps = delMes(s, ui.mes);
  const ing = ps.filter(p => p.tipo === 'ingreso').reduce((t, p) => t + val(p), 0);
  const gas = ps.filter(p => p.tipo === 'gasto').reduce((t, p) => t + val(p), 0);
  const ini = view.querySelector('[data-mes="inicial"]').value.trim(), fin = view.querySelector('[data-mes="final"]').value.trim();
  const com = comDe(s, ui.mes).reduce((t, c) => t + pagoDe(c, ui.mes), 0);
  const deb = num(ini) + ing - gas - com;
  if (caja.querySelector('[data-t="com"]')) caja.querySelector('[data-t="com"]').textContent = dinero(com);
  caja.querySelector('[data-t="ing"]').textContent = dinero(ing);
  caja.querySelector('[data-t="gas"]').textContent = dinero(gas);
  caja.querySelector('[data-t="deberias"]').textContent = ini === '' ? '—' : dinero(deb);
  const est = caja.querySelector('[data-t="estado"]');
  if (ini === '' || fin === '') { est.className = 'pp-estado'; est.innerHTML = '<span>Anota lo que tenías al empezar y lo que hay hoy en tus cuentas para cuadrar.</span>'; return; }
  const d = num(fin) - deb;
  if (Math.abs(d) < 1) { est.className = 'pp-estado ok'; est.innerHTML = '<i>✓</i><span>Cuadra. Tu dinero coincide con el plan y lo real.</span>'; }
  else if (d < 0) { est.className = 'pp-estado falta'; est.innerHTML = `<i>!</i><span>Faltan <b>${dinero(-d)}</b> por explicar: algún gasto que no está en el plan.</span>`; }
  else { est.className = 'pp-estado sobra'; est.innerHTML = `<i>+</i><span>Sobran <b>${dinero(d)}</b>: algún ingreso que no anotaste o un gasto que fue menor.</span>`; }
}

/* ---------- interacción ---------- */
export function montar(view, ctx) {
  cuadrar(view, ctx.store.state);
  /* Plan ↔ Cierre: la página se redibuja, así que la selección arranca donde estaba y se desliza a la nueva */
  const sg = view.querySelector('.pp-seg');
  if (sg && ui.segDesde !== null) {
    const a = IDX[ui.vista] || 0;
    sg.style.setProperty('--i', ui.segDesde); void sg.offsetWidth;
    requestAnimationFrame(() => sg.style.setProperty('--i', a));
  }
  ui.segDesde = null;
  view.addEventListener('click', e => {
    const pm = e.target.closest('[data-pmes]');
    if (pm) { ui.mes = mover(ui.mes, Number(pm.dataset.pmes)); ctx.render(); return; }
    const pv = e.target.closest('[data-pvista]');
    if (pv) { if (pv.dataset.pvista !== ui.vista) { ui.segDesde = IDX[ui.vista] || 0; ui.vista = pv.dataset.pvista; ctx.render(); } return; }
    const cm = e.target.closest('[data-cmes]');
    if (cm && !cm.disabled) { ui.cajaDesde = Math.max(1, ui.cajaDesde + Number(cm.dataset.cmes) * 6); ctx.render(); return; }
    const ar = e.target.closest('[data-armar]');
    if (ar) { ui.mes = ar.dataset.armar; ui.segDesde = 2; ui.vista = 'plan'; ctx.render(); window.scrollTo(0, 0); return; }
    const cd = e.target.closest('[data-copiar-de]');
    if (cd) { copiarMes(ctx, cd.dataset.copiarDe); return; }
    const co = e.target.closest('[data-comp]');
    if (co) { abrirCompromiso(ctx, co.dataset.comp, co); return; }
    const pj = e.target.closest('[data-proyc]');
    if (pj) { abrirProyeccion(ctx, pj.dataset.proyc, pj); return; }
    const pr = e.target.closest('[data-par]');
    if (pr) { abrirPartida(ctx, pr.dataset.par, pr); return; }
    if (e.target.closest('[data-copiar-ant]')) copiarMes(ctx, ui.mes);
  });
  view.addEventListener('input', e => {
    if (!e.target.matches('[data-real],[data-mes]')) return;
    cuadrar(view, ctx.store.state);
    const lbl = e.target.closest('.pp-in');
    if (e.target.dataset.real) {
      const p = ctx.store.buscar('partidas', e.target.dataset.real); if (!p || !lbl) return;
      const v = e.target.value.trim(), d = num(v) - num(p.monto);
      lbl.className = 'pp-in ' + (v === '' || Math.abs(d) < 1 ? '' : (p.tipo === 'gasto' ? (d > 0 ? 'mas' : 'menos') : (d < 0 ? 'mas' : 'menos')));
    }
  });
  view.addEventListener('change', e => {
    const t = e.target, v = t.value.trim();
    if (t.matches('[data-caja-hoy]')) {
      ctx.store.guardar('config', { id: 'cajaHoy', valor: v === '' ? '' : String(num(v)) });
      if (v !== '') t.value = sinSigno(num(v));
      return;
    }
    if (t.dataset.real) {
      const p = ctx.store.buscar('partidas', t.dataset.real); if (!p) return;
      const real = v === '' ? '' : String(num(v));
      if (String(p.real ?? '') !== real) ctx.store.guardar('partidas', { ...p, real });
      if (v !== '') t.value = sinSigno(num(v));
    }
    if (t.dataset.mes) {
      const m = ctx.store.buscar('meses', ui.mes) || { id: ui.mes, inicial: '', final: '' };
      const val = v === '' ? '' : String(num(v));
      if (String(m[t.dataset.mes] ?? '') !== val) ctx.store.guardar('meses', { ...m, [t.dataset.mes]: val });
      if (v !== '') t.value = sinSigno(num(v));
    }
  });
  view.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.pp-in input,[data-caja-hoy]')) e.target.blur(); });
}

/* Desde el buscador: ir al mes de la partida y abrirla. */
export function verMes(id, store) { const p = store.buscar('partidas', id); if (p) { ui.mes = p.mes; ui.vista = 'plan'; } }
export function abrir(ctx, id) { abrirPartida(ctx, id); }
export function nuevo(ctx, desde) {
  if (ui.vista === 'caja') {
    desplegable(desde, [{ v: 'comp', html: 'Compromiso<small>un pago que no se repite</small>' }, { v: 'proy', html: 'Ahorro o inversión<small>proyección</small>' }], v => v === 'comp' ? abrirCompromiso(ctx, null, desde) : abrirProyeccion(ctx, null, desde));
    return;
  }
  if (ui.vista === 'cierre') ui.vista = 'plan';
  abrirPartida(ctx, null, desde);
}
export const etiquetaNuevo = () => ui.vista === 'caja' ? 'Nuevo compromiso o proyección' : 'Nueva partida';

/* Copiar el plan del mes anterior a un mes (sin lo real). */
function copiarMes(ctx, k) {
  const s = ctx.store.state, ant = delMes(s, mover(k, -1));
  if (!ant.length) { ctx.toast(`${cap(MESES[Number(mover(k, -1).split('-')[1]) - 1])} no tiene plan para copiar.`); return; }
  if (delMes(s, k).length && !confirm(`${nombreMes(k)} ya tiene partidas. ¿Agregar también las de ${MESES[Number(mover(k, -1).split('-')[1]) - 1]}?`)) return;
  ant.forEach(p => ctx.store.guardar('partidas', { ...p, id: uid(), mes: k, origen: p.origen || p.id, real: '' }));
  ctx.toast(`Se copiaron ${ant.length} partidas a ${nombreMes(k).toLowerCase()}`);
}

/* ---------- Caja: mes por mes hacia adelante ---------- */
const cajaHoy = s => { const c = s.config.find(x => x.id === 'cajaHoy'); return c && c.valor !== '' && c.valor != null ? num(c.valor) : null; };
const pagoEn = (c, k) => num((c.pagos || {})[k]);
const mesCorto = k => { const [y, m] = k.split('-').map(Number); return cap(MESES[m - 1].slice(0, 3)) + (m === 1 && y !== new Date().getFullYear() ? ' ' + y : ''); };   // el año solo en enero
function caja(s) {
  const hoyN = cajaHoy(s), filas = [];
  for (let i = ui.cajaDesde; i < ui.cajaDesde + 6; i++) {
    const k = mover(hoyMes(), i), ps = delMes(s, k), t = totMes(s, k, false), tr = traes(s, k);
    const ini = tr ? tr.v : 0, fin = ini + t.ing - t.gas - t.com;   // mismo cálculo que "Te queda libre" del Plan
    filas.push({ k, plan: ps.length > 0, ing: t.ing, gas: t.gas, com: t.com, ini, fin, ant: delMes(s, mover(k, -1)).length > 0 });
  }
  const tope = Math.max(1, ...filas.map(f => Math.abs(f.fin)));
  const lista = filas.map(f => `<div class="cj-m${f.fin < 0 ? ' neg' : ''}${f.plan ? '' : ' sin'}">
      <div class="cj-h"><b>${mesCorto(f.k)}</b><span>${f.plan ? `empiezas con ${dinero(f.ini)}` : 'sin plan todavía'}</span><em>${dinero(f.fin)}</em></div>
      ${f.plan ? `<div class="cj-bar"><i style="width:${Math.round(Math.abs(f.fin) / tope * 100)}%"></i></div>` : ''}
      <div class="cj-d">${f.plan ? `<span>+ ${dinero(f.ing)}</span><span>− ${dinero(f.gas)} plan</span>` : `<button class="cj-btn" data-armar="${f.k}">Armar el plan</button>${f.ant ? `<button class="cj-btn" data-copiar-de="${f.k}">Copiar de ${MESES[Number(mover(f.k, -1).split('-')[1]) - 1]}</button>` : ''}`}${f.com ? `<span class="cmp">− ${dinero(f.com)} compromisos</span>` : ''}</div>
    </div>`).join('');
  const celda = (f, v, vac) => f.plan || !vac ? `<td>${v}</td>` : `<td class="vac">${vac}</td>`;
  const tabla = `<table class="cj-t"><thead><tr><th></th>${filas.map(f => `<th>${mesCorto(f.k)}</th>`).join('')}</tr></thead><tbody>
      <tr><td>Empiezas con</td>${filas.map(f => `<td>${sinSigno(f.ini)}</td>`).join('')}</tr>
      <tr><td>+ Ingresos</td>${filas.map(f => celda(f, sinSigno(f.ing), 'sin plan')).join('')}</tr>
      <tr><td>− Gastos del plan</td>${filas.map(f => celda(f, sinSigno(f.gas), '—')).join('')}</tr>
      <tr class="c"><td>− Compromisos</td>${filas.map(f => `<td>${f.com ? sinSigno(f.com) : '—'}</td>`).join('')}</tr>
      <tr class="t"><td>Terminas con</td>${filas.map(f => `<td class="${f.fin < 0 ? 'neg' : ''}">${f.fin < 0 ? '−' : ''}${sinSigno(f.fin)}</td>`).join('')}</tr>
      <tr class="acc"><td></td>${filas.map(f => `<td>${f.plan ? `<button class="cj-lnk" data-armar="${f.k}">Ver plan</button>` : `<button class="cj-lnk" data-armar="${f.k}">Armar</button>${f.ant ? `<button class="cj-lnk" data-copiar-de="${f.k}">Copiar</button>` : ''}`}</td>`).join('')}</tr>
    </tbody></table>`;
  /* compromisos y proyecciones */
  const hk = hoyMes();
  const comps = s.compromisos.slice().sort((a, b) => String(a.desde).localeCompare(String(b.desde))).map(c => {
    const meses = Object.keys(c.pagos || {}).filter(k => pagoEn(c, k) > 0).sort(), faltan = meses.filter(k => k >= hk).length;
    const rango = c.desde === c.hasta ? nombreMes(c.desde) : `${mesCorto(c.desde)} → ${mesCorto(c.hasta)}`;
    return `<button class="cmpr" data-comp="${esc(c.id)}"><span><b>${esc(c.nombre)}</b><small>${dinero(num(c.total))} · ${rango} · ${meses.length} ${meses.length === 1 ? 'pago' : 'pagos'}</small></span><em>${faltan ? `Faltan ${faltan}` : 'Pagado'}</em></button>`;
  }).join('');
  const proys = s.proyecciones.map(p => {
    if (p.tipo === 'inversion') {
      const r = num(p.tasa) / 100 / 12, f = Math.pow(1 + r, 12), v12 = r ? num(p.saldo) * f + num(p.aporte) * (f - 1) / r : num(p.saldo) + num(p.aporte) * 12;
      return `<button class="card pc" data-proyc="${esc(p.id)}"><span class="pc-h"><b>${esc(p.nombre)}</b><em>Inversión${num(p.tasa) ? ` · ${num(p.tasa)} % anual` : ''}</em></span>
        <span class="pc-big">${dinero(num(p.saldo))} <small>hoy</small></span>
        <span class="meta2"><span>Aportas <b>${dinero(num(p.aporte))}</b> al mes</span><span>En 12 meses: <b>${dinero(v12)}</b></span></span></button>`;
    }
    const meta = num(p.meta), falta = Math.max(0, meta - num(p.saldo)), n = num(p.aporte) > 0 ? Math.ceil(falta / num(p.aporte)) : null;
    const llega = !meta ? '' : falta <= 0 ? '¡Meta cumplida!' : n ? `Llegas en <b>${nombreMes(mover(hk, n)).toLowerCase()}</b>` : 'Sin aportación';
    return `<button class="card pc" data-proyc="${esc(p.id)}"><span class="pc-h"><b>${esc(p.nombre)}</b><em>Ahorro${meta ? ` · meta ${dinero(meta)}` : ''}</em></span>
      <span class="pc-big">${dinero(num(p.saldo))}${meta ? ` <small>de ${dinero(meta)}</small>` : ''}</span>
      ${meta ? `<span class="barra-meta"><i style="width:${Math.min(100, Math.round(num(p.saldo) / meta * 100))}%"></i></span>` : ''}
      <span class="meta2"><span>Aportas <b>${dinero(num(p.aporte))}</b> al mes</span><span>${llega}</span></span></button>`;
  }).join('');
  return `<div class="pp-caja">
    <div class="card cj-hoy st" style="--i:2"><span class="h">Tienes hoy</span>
      <input class="cj-hoy-in" data-caja-hoy inputmode="decimal" value="${hoyN === null ? '' : sinSigno(hoyN)}" placeholder="$0" aria-label="Lo que tienes hoy" autocomplete="off">
      <p class="note">Todo tu dinero disponible. Con esto empiezas el próximo mes.</p></div>
    <section class="sec st" style="--i:3"><span class="h">Próximos meses</span>
      <div class="card cj">${lista}</div>${tabla}</section>
    <div class="cj-abajo st" style="--i:4">
      <section class="sec"><span class="h">Compromisos</span>${comps ? `<div class="card cj-comps">${comps}</div>` : '<p class="note">Pagos que no se repiten (una deuda en partes, un seguro, una compra). Agrégalos con el círculo.</p>'}</section>
      <section class="sec"><span class="h">Proyecciones</span>${proys ? `<div class="cj-proys">${proys}</div>` : '<p class="note">Tus ahorros e inversiones hacia adelante. Agrégalos con el círculo.</p>'}</section>
    </div>
  </div>`;
}

/* ---------- hojas: compromiso y proyección ---------- */
const mesesEntre = (a, b) => { const out = []; if (!a || !b || a > b) return out; for (let k = a; k <= b && out.length < 60; k = mover(k, 1)) out.push(k); return out; };
function abrirCompromiso(ctx, id, desde) {
  const previo = id ? ctx.store.buscar('compromisos', id) : null;
  if (id && !previo) return;
  const sig = mover(hoyMes(), 1);
  const c = previo ? { ...previo, pagos: { ...(previo.pagos || {}) } } : { id: uid(), nombre: '', total: '', desde: sig, hasta: sig, pagos: {} };
  ctx.abrirHoja(`<form id="f-comp" novalidate>
      <input class="sh-title" name="nombre" value="${esc(c.nombre)}" placeholder="¿Qué vas a pagar?" autocomplete="off" ${previo ? '' : 'autofocus'} aria-label="Compromiso">
      <div class="field"><label for="cm-total">Total</label><input class="inp pp-monto" id="cm-total" name="total" inputmode="decimal" value="${c.total !== '' ? sinSigno(num(c.total)) : ''}" placeholder="$0" autocomplete="off"></div>
      <div class="two cm-meses"><div class="field"><label for="cm-desde">Empiezas</label><input class="inp" id="cm-desde" name="desde" type="month" value="${esc(c.desde)}"></div>
        <div class="field"><label for="cm-hasta">Terminas</label><input class="inp" id="cm-hasta" name="hasta" type="month" value="${esc(c.hasta)}"></div></div>
      <div class="field"><span class="lbl">Pagos</span><div id="cm-pagos"></div><p class="note" style="margin-top:6px">Se reparte parejo; puedes cambiar cada mes a mano.</p></div>
      ${pieHoja(!!previo)}
    </form>`, {
    desde,
    montar: sh => {
      const f = sh.querySelector('#f-comp'), caja = sh.querySelector('#cm-pagos');
      const pintar = () => {
        const ms = mesesEntre(f.desde.value, f.hasta.value);
        caja.innerHTML = ms.length ? ms.map(k => `<label class="cm-pago"><span>${nombreMes(k)}</span><input class="inp" data-pago="${k}" inputmode="decimal" value="${c.pagos[k] !== undefined && c.pagos[k] !== '' ? sinSigno(num(c.pagos[k])) : ''}" placeholder="$0" autocomplete="off"></label>`).join('')
          : '<p class="note">Elige el mes en que empiezas y en el que terminas.</p>';
      };
      const repartir = () => {
        const ms = mesesEntre(f.desde.value, f.hasta.value), t = num(f.total.value);
        c.pagos = {};
        if (ms.length && t) { const base = Math.floor(t / ms.length); ms.forEach((k, i) => { c.pagos[k] = i === ms.length - 1 ? t - base * (ms.length - 1) : base; }); }
        pintar();
      };
      if (!previo) repartir(); else pintar();
      f.total.addEventListener('change', repartir);
      f.desde.addEventListener('change', () => { if (f.hasta.value < f.desde.value) f.hasta.value = f.desde.value; repartir(); });
      f.hasta.addEventListener('change', () => { if (f.hasta.value < f.desde.value) f.desde.value = f.hasta.value; repartir(); });
      caja.addEventListener('input', e => {
        const i = e.target.closest('[data-pago]'); if (!i) return;
        c.pagos[i.dataset.pago] = num(i.value);
        f.total.value = sinSigno(Object.values(c.pagos).reduce((t, v) => t + num(v), 0));   // el total sigue a los pagos
      });
      f.onsubmit = e => { e.preventDefault(); ctx.cerrarHoja(); };
      const borrar = sh.querySelector('[data-borrar]');
      if (borrar) borrar.onclick = () => { c.__borrado = true; ctx.store.borrar('compromisos', c.id); ctx.cerrarHoja(); ctx.toast('Compromiso eliminado', () => ctx.store.guardar('compromisos', previo)); };
      sh.__leer = () => {
        const ms = mesesEntre(f.desde.value, f.hasta.value), pagos = {};
        ms.forEach(k => { pagos[k] = num(c.pagos[k]); });
        return { ...c, nombre: f.nombre.value.trim(), total: num(f.total.value), desde: f.desde.value, hasta: f.hasta.value, pagos };
      };
    },
    cerrar: sh => {
      if (c.__borrado || !sh.__leer) return;
      const n = sh.__leer();
      if (!n.nombre) { if (previo) ctx.toast('El compromiso necesita un nombre; se conservó el anterior.'); return; }
      const clave = x => JSON.stringify([x.nombre, num(x.total), x.desde, x.hasta, x.pagos]);
      if (!previo || clave(n) !== clave(previo)) ctx.store.guardar('compromisos', n);
    }
  });
}
function abrirProyeccion(ctx, id, desde) {
  const previo = id ? ctx.store.buscar('proyecciones', id) : null;
  if (id && !previo) return;
  const p = previo ? { ...previo } : { id: uid(), nombre: '', tipo: 'ahorro', saldo: '', aporte: '', meta: '', tasa: '' };
  const val = v => v !== '' && v != null && num(v) ? sinSigno(num(v)) : '';
  ctx.abrirHoja(`<form id="f-proyc" novalidate>
      <input class="sh-title" name="nombre" value="${esc(p.nombre)}" placeholder="Fondo de emergencia, CETES…" autocomplete="off" ${previo ? '' : 'autofocus'} aria-label="Proyección">
      <div class="field"><div class="seg" data-seg="tipo" style="--n:2;--i:${p.tipo === 'inversion' ? 1 : 0}" role="group"><button type="button" data-i="0" data-v="ahorro" aria-pressed="${p.tipo !== 'inversion'}">Ahorro</button><button type="button" data-i="1" data-v="inversion" aria-pressed="${p.tipo === 'inversion'}">Inversión</button></div></div>
      <div class="two cm-meses"><div class="field"><label for="pj-saldo">Tienes hoy</label><input class="inp" id="pj-saldo" name="saldo" inputmode="decimal" value="${val(p.saldo)}" placeholder="$0" autocomplete="off"></div>
        <div class="field"><label for="pj-aporte">Aportas al mes</label><input class="inp" id="pj-aporte" name="aporte" inputmode="decimal" value="${val(p.aporte)}" placeholder="$0" autocomplete="off"></div></div>
      <div class="field" data-solo="ahorro"><label for="pj-meta">Meta</label><input class="inp" id="pj-meta" name="meta" inputmode="decimal" value="${val(p.meta)}" placeholder="$0" autocomplete="off"></div>
      <div class="field" data-solo="inversion"><label for="pj-tasa">Rendimiento anual, %</label><input class="inp" id="pj-tasa" name="tasa" inputmode="decimal" value="${p.tasa !== '' && p.tasa != null && num(p.tasa) ? num(p.tasa) : ''}" placeholder="10" autocomplete="off"></div>
      ${pieHoja(!!previo)}
    </form>`, {
    desde,
    montar: sh => {
      const f = sh.querySelector('#f-proyc'), g = sh.querySelector('[data-seg="tipo"]');
      const tipo = () => g.querySelector('[aria-pressed="true"]').dataset.v;
      const pintar = () => sh.querySelectorAll('[data-solo]').forEach(x => { x.hidden = x.dataset.solo !== tipo(); });
      pintar();
      g.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; g.style.setProperty('--i', b.dataset.i); g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); pintar(); };
      f.onsubmit = e => { e.preventDefault(); ctx.cerrarHoja(); };
      const borrar = sh.querySelector('[data-borrar]');
      if (borrar) borrar.onclick = () => { p.__borrado = true; ctx.store.borrar('proyecciones', p.id); ctx.cerrarHoja(); ctx.toast('Proyección eliminada', () => ctx.store.guardar('proyecciones', previo)); };
      sh.__leer = () => ({ ...p, nombre: f.nombre.value.trim(), tipo: tipo(), saldo: num(f.saldo.value), aporte: num(f.aporte.value), meta: tipo() === 'ahorro' ? num(f.meta.value) : 0, tasa: tipo() === 'inversion' ? num(f.tasa.value) : 0 });
    },
    cerrar: sh => {
      if (p.__borrado || !sh.__leer) return;
      const n = sh.__leer();
      if (!n.nombre) { if (previo) ctx.toast('La proyección necesita un nombre; se conservó la anterior.'); return; }
      const clave = x => JSON.stringify([x.nombre, x.tipo, num(x.saldo), num(x.aporte), num(x.meta), num(x.tasa)]);
      if (!previo || clave(n) !== clave(previo)) ctx.store.guardar('proyecciones', n);
    }
  });
}

/* ---------- hoja: crear o editar partida ---------- */
function abrirPartida(ctx, id, desde) {
  const previo = id ? ctx.store.buscar('partidas', id) : null;
  if (id && !previo) return;
  const s = ctx.store.state;
  const p = previo ? { ...previo } : { id: uid(), mes: ui.mes, tipo: 'gasto', nombre: '', monto: '', modo: 'exacto', categoria: categorias(s)[0].k, real: '', orden: delMes(s, ui.mes).length };
  const seg = (nombre, op, v) => { const i = Math.max(0, op.findIndex(o => o[0] === v)); return `<div class="seg" data-seg="${nombre}" style="--n:${op.length};--i:${i}" role="group">${op.map((o, k) => `<button type="button" data-i="${k}" data-v="${o[0]}" aria-pressed="${k === i}">${o[1]}</button>`).join('')}</div>`; };
  ctx.abrirHoja(`<form id="f-par" novalidate>
      <input class="sh-title" name="nombre" value="${esc(p.nombre)}" placeholder="Nombre (renta, súper, sueldo…)" autocomplete="off" ${previo ? '' : 'autofocus'} aria-label="Partida">
      <div class="field">${seg('tipo', [['ingreso', 'Ingreso'], ['gasto', 'Gasto']], p.tipo)}</div>
      <div class="field"><label for="pp-monto">Monto</label><input class="inp pp-monto" id="pp-monto" name="monto" inputmode="decimal" value="${p.monto !== '' ? sinSigno(num(p.monto)) : ''}" placeholder="$0" autocomplete="off"></div>
      <div class="field" data-solo-gasto><span class="lbl">Tipo de gasto</span>${seg('modo', [['exacto', 'Exacto'], ['estimado', 'Estimado']], p.modo || 'exacto')}
        <p class="note" style="margin-top:6px" data-modo-nota></p></div>
      <div class="field" data-solo-gasto><span class="lbl" id="pp-cat-l">Categoría</span><button type="button" class="t-sel" id="pp-cat" data-valor="${esc(p.categoria || 'otros')}" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="pp-cat-l pp-cat"></button></div>
      ${pieHoja(!!previo)}
    </form>
    <div class="t-editor" id="c-editor" hidden></div>`, {
    desde,
    montar: sh => {
      const f = sh.querySelector('#f-par'), sel = sh.querySelector('#pp-cat');
      const valor = n => sh.querySelector(`[data-seg="${n}"] [aria-pressed="true"]`).dataset.v;
      const pintar = () => {
        const gasto = valor('tipo') === 'gasto';
        sh.querySelectorAll('[data-solo-gasto]').forEach(x => { x.hidden = !gasto; });
        sh.querySelector('[data-modo-nota]').textContent = valor('modo') === 'estimado' ? 'Estimado: un tope. Al cerrar el mes anotas cuánto fue en realidad.' : 'Exacto: sabes cuánto será (renta, suscripciones).';
        const c = cat(ctx.store.state, sel.dataset.valor); sel.dataset.valor = c.k;
        sel.innerHTML = `<i style="background:${c.color}"></i><span>${esc(c.l)}</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>`;
      };
      pintar();
      sh.querySelectorAll('[data-seg]').forEach(g => g.onclick = e => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        g.style.setProperty('--i', b.dataset.i); g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); pintar();
      });
      sel.onclick = () => desplegable(sel, [
        ...categorias(ctx.store.state).map(c => ({ v: c.k, actual: c.k === sel.dataset.valor, html: `<i class="dot" style="background:${c.color}"></i>${esc(c.l)}` })),
        { v: '__editar', sep: true, html: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5l3 3L6 13H3v-3z"/></svg>Editar categorías…' }
      ], v => {
        if (v !== '__editar') { sel.dataset.valor = v; pintar(); return; }
        editorCategorias(ctx, sh, () => { f.hidden = false; sh.querySelector('#c-editor').hidden = true; pintar(); sel.focus(); });
        f.hidden = true;
      });
      f.onsubmit = e => { e.preventDefault(); ctx.cerrarHoja(); };
      const borrar = sh.querySelector('[data-borrar]');
      if (borrar) borrar.onclick = () => {
        p.__borrado = true; ctx.store.borrar('partidas', p.id); ctx.cerrarHoja();
        ctx.toast('Partida eliminada', () => ctx.store.guardar('partidas', previo));
      };
      sh.__leer = () => {
        const tipo = valor('tipo');
        return { ...p, nombre: f.nombre.value.trim(), tipo, monto: num(f.monto.value), modo: tipo === 'gasto' ? valor('modo') : '',
          categoria: tipo === 'gasto' ? sel.dataset.valor : '' };
      };
    },
    cerrar: sh => {
      if (p.__borrado || !sh.__leer) return;
      const n = sh.__leer();
      if (!n.nombre) { if (previo) ctx.toast('La partida necesita un nombre; se conservó la anterior.'); return; }
      const clave = x => JSON.stringify([x.nombre, x.tipo, num(x.monto), x.modo || '', x.categoria || '']);
      if (!previo || clave(n) !== clave(previo)) ctx.store.guardar('partidas', n);
    }
  });
}

/* Editor de categorías dentro de la hoja: nombre, color, agregar y borrar. Al borrar, sus gastos pasan a Otros. */
function editorCategorias(ctx, sh, volver) {
  const caja = sh.querySelector('#c-editor');
  let borrador = categorias(ctx.store.state).map(c => ({ ...c }));
  const borradas = new Set();
  const usos = k => ctx.store.state.partidas.filter(p => p.categoria === k).length;
  const BASURA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M9.5 6.5V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3v1.7M6.2 6.5l.9 12.6c.1 1 .9 1.9 2 1.9h5.8c1 0 1.9-.8 2-1.9l.9-12.6M10.2 10.5v6.5M13.8 10.5v6.5"/></svg>';
  const pintar = () => {
    caja.innerHTML = `<div class="sh-bar"><button type="button" class="c-btn glass" data-c-volver aria-label="Volver sin guardar" title="Volver sin guardar"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2 class="sh-h">Categorías</h2><button type="button" class="c-btn ok" data-c-ok aria-label="Guardar categorías" title="Guardar categorías"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg></button></div>
      <p class="note">Cambia el nombre o el color, agrega o borra categorías y toca la palomita. Al borrar una, sus gastos pasan a Otros.</p>
      <ul class="t-lista">${borrador.map(c => `<li data-k="${c.k}">
        <label class="t-color" style="--c:${c.color}" title="Color"><input type="color" value="${c.color}" aria-label="Color de ${esc(c.l)}"></label>
        <input class="inp" value="${esc(c.l)}" maxlength="24" aria-label="Nombre de la categoría">
        ${c.k === 'otros' ? '<span class="t-fijo" title="Esta categoría no se puede borrar"></span>' : `<button type="button" class="c-btn glass del" data-c-borrar aria-label="Borrar ${esc(c.l)}" title="Borrar">${BASURA}</button>`}
      </li>`).join('')}</ul>
      <button type="button" class="btn sm glass" data-c-nueva>Agregar categoría</button>`;
  };
  const de = el => borrador.find(c => c.k === el.closest('[data-k]').dataset.k);
  caja.oninput = e => {
    const li = e.target.closest('[data-k]'); if (!li) return;
    if (e.target.type === 'color') { de(e.target).color = e.target.value; li.querySelector('.t-color').style.setProperty('--c', e.target.value); }
    else if (e.target.classList.contains('inp')) de(e.target).l = e.target.value;
  };
  caja.onclick = e => {
    if (e.target.closest('[data-c-volver]')) { volver(); return; }
    if (e.target.closest('[data-c-ok]')) {
      const lista = borrador.map(c => ({ ...c, l: c.l.trim() || 'Sin nombre' }));
      ctx.store.state.partidas.filter(p => borradas.has(p.categoria)).forEach(p => ctx.store.guardar('partidas', { ...p, categoria: 'otros' }));
      ctx.store.guardar('config', { id: 'categorias', valor: JSON.stringify(lista) });
      volver(); ctx.toast('Categorías guardadas'); return;
    }
    if (e.target.closest('[data-c-nueva]')) {
      const k = 'c' + uid().slice(0, 8);
      borrador.splice(borrador.length - 1, 0, { k, l: 'Nueva categoría', color: '#9ad0f5' });
      pintar(); const i = caja.querySelector(`[data-k="${k}"] .inp`); i.focus(); i.select(); return;
    }
    const b = e.target.closest('[data-c-borrar]');
    if (b) {
      const k = b.closest('[data-k]').dataset.k, n = usos(k);
      if (n && !confirm(`${n === 1 ? 'Un gasto usa' : n + ' gastos usan'} esta categoría y ${n === 1 ? 'pasará' : 'pasarán'} a Otros al guardar. ¿Borrarla?`)) return;
      borradas.add(k); borrador = borrador.filter(c => c.k !== k); pintar();
    }
  };
  pintar();
  caja.hidden = false;
  const sc = sh.querySelector('.sh-scroll'); if (sc) sc.scrollTop = 0;
}
