/* Módulo: Finanzas (ingresos y egresos) */
const ModFinanzas = (() => {
  const state = { mes: U.monthKey(U.today()), tipo: '', q: '' };

  function render(view) {
    UI.setActions(`<button class="btn" data-exp>Exportar Excel</button><button class="btn" data-eg>+ Egreso</button><button class="btn primary" data-in>+ Ingreso</button>`);
    document.querySelector('#pageActions [data-in]').onclick = () => edit(null, 'ingreso');
    document.querySelector('#pageActions [data-eg]').onclick = () => edit(null, 'egreso');
    document.querySelector('#pageActions [data-exp]').onclick = exportar;

    const from = state.mes ? state.mes + '-01' : '';
    const to = state.mes ? U.lastOfMonth(state.mes + '-01') : '';
    const r = L.resumen(from, to);

    view.innerHTML = `
      <div class="kpis">
        <div class="kpi in"><div class="kpi-label">Ingresos ${state.mes ? 'del mes' : 'totales'}</div><div class="kpi-value">${U.money(r.ingresos)}</div></div>
        <div class="kpi out"><div class="kpi-label">Egresos ${state.mes ? 'del mes' : 'totales'}</div><div class="kpi-value">${U.money(r.egresos)}</div></div>
        <div class="kpi"><div class="kpi-label">Utilidad</div><div class="kpi-value ${r.utilidad < 0 ? 'down' : ''}">${U.money(r.utilidad)}</div><div class="kpi-sub">${r.ingresos ? 'Margen ' + U.num(r.utilidad / r.ingresos * 100, 1) + '%' : ''}</div></div>
        <div class="kpi"><div class="kpi-label">Por cobrar (pedidos)</div><div class="kpi-value">${U.money(L.porCobrar())}</div></div>
      </div>
      <section class="card">
        <div class="toolbar">
          <input type="search" class="grow" placeholder="Buscar concepto, categoría o cliente..." value="${U.esc(state.q)}" data-q>
          <input type="month" value="${state.mes}" data-mes style="width:auto">
          <button class="btn sm" data-todo>${state.mes ? 'Ver todo' : 'Mes actual'}</button>
          <select data-tipo style="width:auto">
            <option value="">Ingresos y egresos</option>
            <option value="ingreso" ${state.tipo === 'ingreso' ? 'selected' : ''}>Solo ingresos</option>
            <option value="egreso" ${state.tipo === 'egreso' ? 'selected' : ''}>Solo egresos</option>
          </select>
        </div>
        <div data-list></div>
      </section>`;

    const draw = () => {
      let rows = r.movimientos.slice().sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.createdAt || '').localeCompare(a.createdAt || ''));
      if (state.tipo) rows = rows.filter(f => f.tipo === state.tipo);
      rows = rows.filter(f => U.matches(f, state.q, ['concepto', 'categoria', 'referencia', 'metodo', f => f.clienteId ? L.clienteNombre(f.clienteId) : '']));
      const tIn = U.sum(rows.filter(f => f.tipo === 'ingreso'), f => f.monto);
      const tOut = U.sum(rows.filter(f => f.tipo === 'egreso'), f => f.monto);
      view.querySelector('[data-list]').innerHTML = UI.table([
        { label: 'Fecha', cls: 'nowrap', get: f => U.fdate(f.fecha) },
        { label: 'Tipo', get: f => f.tipo === 'ingreso' ? UI.badge('Ingreso', 'ok') : UI.badge('Egreso', 'danger') },
        { label: 'Concepto', get: f => `<b>${U.esc(f.concepto || '')}</b><div class="sub">${U.esc(f.categoria || '')}${f.clienteId ? ' · ' + U.esc(L.clienteNombre(f.clienteId)) : ''}</div>` },
        { label: 'Método', get: f => U.esc(f.metodo || '') + (f.referencia ? `<div class="sub">${U.esc(f.referencia)}</div>` : '') },
        { label: 'Monto', num: true, get: f => `<b class="${f.tipo === 'ingreso' ? 'up' : 'down'}">${f.tipo === 'egreso' ? '-' : ''}${U.money(f.monto)}</b>` }
      ], rows, {
        empty: 'Sin movimientos en este periodo',
        actions: f => `<div class="row-actions"><button class="btn sm" data-edit="${f.id}">Editar</button><button class="btn sm danger-text" data-del="${f.id}">Eliminar</button></div>`,
        foot: `<td colspan="4" class="right">Ingresos ${U.money(tIn)} · Egresos ${U.money(tOut)} · Neto</td><td class="num">${U.money(tIn - tOut)}</td><td></td>`
      });
    };
    draw();

    view.querySelector('[data-q]').addEventListener('input', U.debounce(e => { state.q = e.target.value; draw(); }, 150));
    view.querySelector('[data-mes]').onchange = e => { state.mes = e.target.value; render(view); };
    view.querySelector('[data-todo]').onclick = () => { state.mes = state.mes ? '' : U.monthKey(U.today()); render(view); };
    view.querySelector('[data-tipo]').onchange = e => { state.tipo = e.target.value; draw(); };
    view.querySelector('[data-list]').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.edit) edit(DB.get('finanzas', b.dataset.edit));
      if (b.dataset.del) {
        const f = DB.get('finanzas', b.dataset.del);
        UI.confirm(`¿Eliminar el ${f.tipo} <b>${U.esc(f.concepto || '')}</b> por ${U.money(f.monto)}?${f.pedidoId ? '<br><br>Este pago está ligado a un pedido; su saldo volverá a aumentar.' : ''}`, () => {
          DB.remove('finanzas', f.id);
          L.log('Finanzas', 'Baja', `${f.tipo === 'ingreso' ? 'Ingreso' : 'Egreso'} "${f.concepto || ''}" por ${U.money(f.monto)} eliminado`);
          UI.toast('Movimiento eliminado');
        });
      }
    });
  }

  function edit(rec, tipo) {
    const t = rec ? rec.tipo : tipo;
    const fields = [
      { name: 'concepto', label: 'Concepto', required: true, full: true },
      { name: 'categoria', label: 'Categoría', type: 'select', options: t === 'ingreso' ? L.CATEGORIAS_INGRESO : L.CATEGORIAS_EGRESO },
      { name: 'monto', label: 'Monto', type: 'number', step: '0.01', min: 0, required: true },
      { name: 'fecha', label: 'Fecha', type: 'date', required: true },
      { name: 'metodo', label: 'Método de pago', type: 'select', options: L.METODOS_PAGO },
      { name: 'clienteId', label: t === 'ingreso' ? 'Cliente (opcional)' : 'Cliente relacionado (opcional)', type: 'select', placeholder: 'Ninguno', options: L.clientesActivos(rec && rec.clienteId).map(c => ({ value: c.id, label: c.nombre })) },
      { name: 'referencia', label: 'Referencia / factura' },
      { name: 'notas', label: 'Notas', type: 'textarea', full: true }
    ];
    UI.modal({
      title: (rec ? 'Editar ' : 'Nuevo ') + t,
      body: (rec && rec.pedidoId ? `<p class="notice" style="margin-top:0">Este movimiento es un pago del pedido ${U.esc((DB.get('pedidos', rec.pedidoId) || {}).folio || '')}.</p>` : '') +
        UI.fields(fields, rec || { fecha: U.today(), metodo: 'Transferencia' }),
      onSubmit(form) {
        const o = UI.read(form, fields);
        if (!(o.monto > 0)) { UI.toast('El monto debe ser mayor a cero', 'error'); return false; }
        o.tipo = t;
        if (rec) o.id = rec.id;
        DB.save('finanzas', o);
        L.log('Finanzas', rec ? 'Cambio' : 'Alta', `${t === 'ingreso' ? 'Ingreso' : 'Egreso'} "${o.concepto}" por ${U.money(o.monto)}${rec ? ' modificado' : ' registrado'}`);
        UI.toast('Movimiento guardado');
      }
    });
  }

  function exportar() {
    const from = state.mes ? state.mes + '-01' : '';
    const to = state.mes ? U.lastOfMonth(state.mes + '-01') : '';
    const r = L.resumen(from, to);
    const rows = r.movimientos.sort((a, b) => a.fecha.localeCompare(b.fecha)).map(f => [f.fecha, f.tipo === 'ingreso' ? 'Ingreso' : 'Egreso', f.categoria || '', f.concepto || '', f.clienteId ? L.clienteNombre(f.clienteId) : '', f.metodo || '', f.referencia || '', f.tipo === 'ingreso' ? +f.monto : -f.monto]);
    EXP.xlsx('finanzas_' + (state.mes || 'todo'), [{
      name: 'Movimientos', title: 'Movimientos financieros ' + (state.mes ? U.monthName(state.mes) : '(todos)'),
      headers: [{ label: 'Fecha', type: 'date' }, { label: 'Tipo' }, { label: 'Categoría' }, { label: 'Concepto' }, { label: 'Cliente' }, { label: 'Método' }, { label: 'Referencia' }, { label: 'Monto', type: 'money' }],
      rows, totals: [['Ingresos', r.ingresos, 'money'], ['Egresos', r.egresos, 'money'], ['Utilidad', r.utilidad, 'money']]
    }]);
  }

  return { title: 'Movimientos financieros', render, edit };
})();
