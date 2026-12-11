/* Módulo: Reportes y constancias (PDF, CSV y XLSX) */
const ModReportes = (() => {
  const T = U.today();
  const state = { tipo: 'estado_resultados', desde: U.firstOfMonth(T), hasta: T, clienteId: '', mov: '' };

  const TIPOS = {
    estado_resultados: { label: 'Estado de resultados (ingresos y egresos por categoría)', periodo: true },
    movimientos: { label: 'Relación de movimientos financieros', periodo: true, mov: true },
    constancia_pagos: { label: 'Constancia de pagos de cliente', periodo: true, cliente: true },
    estado_cuenta: { label: 'Estado de cuenta de cliente', cliente: true },
    ventas_cliente: { label: 'Ventas por cliente', periodo: true },
    ventas_producto: { label: 'Ventas por producto', periodo: true },
    pedidos: { label: 'Relación de pedidos', periodo: true },
    inventario: { label: 'Inventario valorizado (al día de hoy)' }
  };

  const periodo = () => `Periodo: ${U.fdateLong(state.desde)} al ${U.fdateLong(state.hasta)}`;

  function build() {
    const { desde, hasta } = state;
    const cfg = DB.config();
    switch (state.tipo) {
      case 'estado_resultados': {
        const r = L.resumen(desde, hasta);
        const group = tipo => {
          const g = {};
          r.movimientos.filter(f => f.tipo === tipo).forEach(f => { g[f.categoria || 'Sin categoría'] = (g[f.categoria || 'Sin categoría'] || 0) + (+f.monto || 0); });
          return Object.entries(g).sort((a, b) => b[1] - a[1]);
        };
        const rows = [
          ...group('ingreso').map(([c, v]) => ['Ingreso', c, v, r.ingresos ? v / r.ingresos * 100 : 0]),
          ...group('egreso').map(([c, v]) => ['Egreso', c, v, r.ingresos ? v / r.ingresos * 100 : 0])
        ];
        return {
          title: 'Estado de resultados', subtitle: periodo(), filename: 'estado_resultados',
          headers: [{ label: 'Tipo' }, { label: 'Categoría' }, { label: 'Monto', type: 'money' }, { label: '% sobre ingresos', type: 'num' }],
          rows,
          totals: [['Total ingresos', r.ingresos, 'money'], ['Total egresos', r.egresos, 'money'], ['Utilidad del periodo', r.utilidad, 'money']]
        };
      }
      case 'movimientos': {
        let m = L.movimientosEn(desde, hasta).sort((a, b) => a.fecha.localeCompare(b.fecha));
        if (state.mov) m = m.filter(f => f.tipo === state.mov);
        const tin = U.sum(m.filter(f => f.tipo === 'ingreso'), f => f.monto);
        const tout = U.sum(m.filter(f => f.tipo === 'egreso'), f => f.monto);
        return {
          title: 'Relación de movimientos financieros' + (state.mov ? (state.mov === 'ingreso' ? ' (ingresos)' : ' (egresos)') : ''),
          subtitle: periodo(), filename: 'movimientos',
          headers: [{ label: 'Fecha', type: 'date' }, { label: 'Tipo' }, { label: 'Categoría' }, { label: 'Concepto' }, { label: 'Método' }, { label: 'Referencia' }, { label: 'Monto', type: 'money' }],
          rows: m.map(f => [f.fecha, f.tipo === 'ingreso' ? 'Ingreso' : 'Egreso', f.categoria || '', f.concepto || '', f.metodo || '', f.referencia || '', f.tipo === 'egreso' ? -f.monto : +f.monto]),
          totals: [['Ingresos', tin, 'money'], ['Egresos', tout, 'money'], ['Neto', tin - tout, 'money']]
        };
      }
      case 'constancia_pagos': {
        const c = DB.get('clientes', state.clienteId);
        if (!c) return { error: 'Selecciona un cliente' };
        const pagos = DB.where('finanzas', f => f.tipo === 'ingreso' && f.clienteId === c.id && U.inRange(f.fecha, desde, hasta)).sort((a, b) => a.fecha.localeCompare(b.fecha));
        const total = U.sum(pagos, f => f.monto);
        const folio = 'C-' + String(+cfg.folioConstancia || 1).padStart(4, '0');
        return {
          title: 'Constancia de pagos', subtitle: periodo(), filename: 'constancia_pagos_' + U.slug(c.nombre), folio, signature: true, isConstancia: true,
          note: `Por medio de la presente, ${cfg.empresa}${cfg.rfc ? ' (RFC ' + cfg.rfc + ')' : ''} hace constar que ${c.nombre}${c.empresa ? ', de ' + c.empresa : ''}${c.rfc ? ', con RFC ' + c.rfc : ''}, realizó ${pagos.length} pago(s) durante el periodo comprendido del ${U.fdateLong(desde)} al ${U.fdateLong(hasta)}, por un monto total de ${U.money(total)}, según el detalle siguiente.\n\nSe extiende la presente a solicitud del interesado para los fines que a este convengan, el ${U.fdateLong(U.today())}.`,
          headers: [{ label: 'Fecha', type: 'date' }, { label: 'Concepto' }, { label: 'Método' }, { label: 'Referencia' }, { label: 'Monto', type: 'money' }],
          rows: pagos.map(f => [f.fecha, f.concepto || '', f.metodo || '', f.referencia || '', +f.monto]),
          totals: [['Total pagado', total, 'money']]
        };
      }
      case 'estado_cuenta': {
        const c = DB.get('clientes', state.clienteId);
        if (!c) return { error: 'Selecciona un cliente' };
        const peds = DB.where('pedidos', p => p.clienteId === c.id && p.estado !== 'cancelado').sort((a, b) => a.fecha.localeCompare(b.fecha));
        const tot = U.sum(peds, p => L.totales(p).total), pag = U.sum(peds, p => L.pagado(p.id));
        return {
          title: 'Estado de cuenta', subtitle: `Cliente: ${c.nombre}${c.rfc ? '  |  RFC: ' + c.rfc : ''}  |  Al ${U.fdateLong(U.today())}`, filename: 'estado_cuenta_' + U.slug(c.nombre),
          headers: [{ label: 'Folio' }, { label: 'Fecha', type: 'date' }, { label: 'Entrega', type: 'date' }, { label: 'Estado' }, { label: 'Total', type: 'money' }, { label: 'Pagado', type: 'money' }, { label: 'Saldo', type: 'money' }],
          rows: peds.map(p => [p.folio, p.fecha, p.fechaEntrega, L.ESTADOS_PEDIDO[p.estado].label, L.totales(p).total, L.pagado(p.id), Math.max(0, L.saldo(p))]),
          totals: [['Total facturado', tot, 'money'], ['Total pagado', pag, 'money'], ['Saldo pendiente', Math.max(0, tot - pag), 'money']]
        };
      }
      case 'ventas_cliente': {
        const peds = DB.where('pedidos', p => p.estado !== 'cancelado' && U.inRange(p.fecha, desde, hasta));
        const g = {};
        peds.forEach(p => {
          const x = g[p.clienteId] = g[p.clienteId] || { n: 0, total: 0, pagado: 0 };
          x.n++; x.total += L.totales(p).total; x.pagado += L.pagado(p.id);
        });
        const rows = Object.entries(g).sort((a, b) => b[1].total - a[1].total).map(([id, x]) => [L.clienteNombre(id), x.n, x.total, x.pagado, Math.max(0, x.total - x.pagado)]);
        return {
          title: 'Ventas por cliente', subtitle: periodo(), filename: 'ventas_por_cliente',
          headers: [{ label: 'Cliente' }, { label: 'Pedidos', type: 'num' }, { label: 'Total vendido', type: 'money' }, { label: 'Pagado', type: 'money' }, { label: 'Saldo', type: 'money' }],
          rows, totals: [['Total vendido', U.sum(rows, r => r[2]), 'money'], ['Total cobrado', U.sum(rows, r => r[3]), 'money']]
        };
      }
      case 'ventas_producto': {
        const g = {};
        DB.where('pedidos', p => p.estado !== 'cancelado' && U.inRange(p.fecha, desde, hasta)).forEach(p => (p.items || []).forEach(i => {
          const x = g[i.productoId] = g[i.productoId] || { q: 0, imp: 0 };
          x.q += +i.cantidad || 0; x.imp += (+i.cantidad || 0) * (+i.precio || 0);
        }));
        const rows = Object.entries(g).sort((a, b) => b[1].imp - a[1].imp).map(([id, x]) => {
          const p = DB.get('productos', id) || {};
          return [p.sku || '', L.productoNombre(id), x.q, x.imp, x.imp - x.q * (+p.costo || 0)];
        });
        return {
          title: 'Ventas por producto', subtitle: periodo() + '  |  Importes antes de IVA', filename: 'ventas_por_producto',
          headers: [{ label: 'Clave' }, { label: 'Producto' }, { label: 'Cantidad', type: 'num' }, { label: 'Importe', type: 'money' }, { label: 'Utilidad bruta', type: 'money' }],
          rows, totals: [['Importe total', U.sum(rows, r => r[3]), 'money'], ['Utilidad bruta', U.sum(rows, r => r[4]), 'money']]
        };
      }
      case 'pedidos': {
        const peds = DB.where('pedidos', p => U.inRange(p.fecha, desde, hasta)).sort((a, b) => a.fecha.localeCompare(b.fecha));
        const activos = peds.filter(p => p.estado !== 'cancelado');
        return {
          title: 'Relación de pedidos', subtitle: periodo(), filename: 'pedidos',
          headers: [{ label: 'Folio' }, { label: 'Cliente' }, { label: 'Fecha', type: 'date' }, { label: 'Entrega', type: 'date' }, { label: 'Estado' }, { label: 'Total', type: 'money' }, { label: 'Saldo', type: 'money' }],
          rows: peds.map(p => [p.folio, L.clienteNombre(p.clienteId), p.fecha, p.fechaEntrega, L.ESTADOS_PEDIDO[p.estado].label, L.totales(p).total, p.estado === 'cancelado' ? 0 : Math.max(0, L.saldo(p))]),
          totals: [['Total (sin cancelados)', U.sum(activos, p => L.totales(p).total), 'money'], ['Saldo por cobrar', U.sum(activos, p => Math.max(0, L.saldo(p))), 'money']]
        };
      }
      case 'inventario': {
        const ps = DB.all('productos').filter(L.esInventariable).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
        const rows = ps.map(p => { const s = L.stock(p.id); return [p.sku, p.nombre, p.categoria || '', s, +p.costo || 0, Math.max(0, s) * (+p.costo || 0), Math.max(0, s) * (+p.precio || 0)]; });
        return {
          title: 'Inventario valorizado', subtitle: 'Al ' + U.fdateLong(U.today()), filename: 'inventario_valorizado',
          headers: [{ label: 'Clave' }, { label: 'Producto' }, { label: 'Categoría' }, { label: 'Existencia', type: 'num' }, { label: 'Costo unit.', type: 'money' }, { label: 'Valor a costo', type: 'money' }, { label: 'Valor a precio de venta', type: 'money' }],
          rows, totals: [['Valor a costo', U.sum(rows, r => r[5]), 'money'], ['Valor a precio de venta', U.sum(rows, r => r[6]), 'money']]
        };
      }
    }
    return { error: 'Tipo de reporte no válido' };
  }

  function render(view) {
    UI.setActions('');
    const t = TIPOS[state.tipo];
    const clientes = DB.all('clientes').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    view.innerHTML = `
      <section class="card">
        <div class="card-head"><h2>Generar reporte o constancia</h2></div>
        <div class="form-grid">
          <label class="field full">Tipo de documento
            <select data-k="tipo">${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}" ${k === state.tipo ? 'selected' : ''}>${U.esc(v.label)}</option>`).join('')}</select>
          </label>
          ${t.cliente ? `<label class="field full"><span>Cliente <span class="req">*</span></span>
            <select data-k="clienteId"><option value="">Selecciona...</option>${clientes.map(c => `<option value="${c.id}" ${c.id === state.clienteId ? 'selected' : ''}>${U.esc(c.nombre)}${c.eliminado ? ' (eliminado)' : ''}</option>`).join('')}</select></label>` : ''}
          ${t.periodo ? `
            <label class="field">Desde<input type="date" data-k="desde" value="${state.desde}"></label>
            <label class="field">Hasta<input type="date" data-k="hasta" value="${state.hasta}"></label>
            <div class="btn-group full" style="grid-column:1/-1">
              <button class="btn sm" data-p="mes">Este mes</button>
              <button class="btn sm" data-p="anterior">Mes anterior</button>
              <button class="btn sm" data-p="trimestre">Últimos 3 meses</button>
              <button class="btn sm" data-p="anio">Este año</button>
            </div>` : ''}
          ${t.mov ? `<label class="field">Movimientos<select data-k="mov">
            <option value="">Ingresos y egresos</option><option value="ingreso" ${state.mov === 'ingreso' ? 'selected' : ''}>Solo ingresos</option><option value="egreso" ${state.mov === 'egreso' ? 'selected' : ''}>Solo egresos</option></select></label>` : ''}
        </div>
        <div class="btn-group mt">
          <button class="btn primary" data-x="pdf">Descargar PDF</button>
          <button class="btn" data-x="xlsx">Descargar Excel (XLSX)</button>
          <button class="btn" data-x="csv">Descargar CSV</button>
        </div>
      </section>
      <section class="report-preview" data-preview></section>`;

    const preview = () => {
      const rep = build();
      const box = view.querySelector('[data-preview]');
      if (rep.error) { box.innerHTML = `<div class="card"><div class="empty">${U.esc(rep.error)} para ver la vista previa.</div></div>`; return; }
      const cfg = DB.config();
      box.innerHTML = `<div class="card"><div class="report-doc">
        <div class="sub">${U.esc(cfg.empresa)}${cfg.rfc ? ' · RFC ' + U.esc(cfg.rfc) : ''}${rep.folio ? ' · Folio ' + U.esc(rep.folio) : ''}</div>
        <h3>${U.esc(rep.title)}</h3>
        <div class="sub">${U.esc(rep.subtitle || '')}</div>
        ${rep.note ? `<div class="report-note">${U.esc(rep.note)}</div>` : '<div class="mt"></div>'}
        ${UI.table(rep.headers.map((h, i) => ({ label: h.label, num: h.type === 'money' || h.type === 'num', get: r => U.esc(EXP.fmt(r[i], h.type)) })), rep.rows.map((r, i) => Object.assign(r.slice(), { id: i })), { empty: 'Sin datos para este periodo' })}
        ${rep.totals ? `<div class="totals">${rep.totals.map(([l, v, ty], i) => `<span class="t ${i === rep.totals.length - 1 ? 'big' : ''}">${U.esc(l)}</span><span class="t ${i === rep.totals.length - 1 ? 'big' : ''}">${U.esc(EXP.fmt(v, ty))}</span>`).join('')}</div>` : ''}
      </div></div>`;
    };
    preview();

    view.querySelectorAll('[data-k]').forEach(el => el.addEventListener('change', () => {
      state[el.dataset.k] = el.value;
      if (el.dataset.k === 'tipo') render(view); else preview();
    }));
    view.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
      const now = new Date();
      if (b.dataset.p === 'mes') { state.desde = U.firstOfMonth(T); state.hasta = U.lastOfMonth(T); }
      if (b.dataset.p === 'anterior') { const k = U.lastMonths(2)[0] + '-01'; state.desde = k; state.hasta = U.lastOfMonth(k); }
      if (b.dataset.p === 'trimestre') { state.desde = U.lastMonths(3)[0] + '-01'; state.hasta = U.lastOfMonth(T); }
      if (b.dataset.p === 'anio') { state.desde = now.getFullYear() + '-01-01'; state.hasta = now.getFullYear() + '-12-31'; }
      render(view);
    });
    view.querySelectorAll('[data-x]').forEach(b => b.onclick = () => {
      if (state.desde && state.hasta && state.desde > state.hasta) { UI.toast('La fecha inicial es posterior a la final', 'error'); return; }
      const rep = build();
      if (rep.error) { UI.toast(rep.error, 'error'); return; }
      if (rep.isConstancia) rep.folio = DB.nextFolio('folioConstancia', 'C-'); // consume el folio
      EXP.report(rep, b.dataset.x);
      L.log('Reportes', 'Descarga', `${rep.title}${rep.folio ? ' ' + rep.folio : ''} en ${b.dataset.x.toUpperCase()}`);
    });
  }

  return { title: 'Reportes y constancias', render, build, state };
})();
