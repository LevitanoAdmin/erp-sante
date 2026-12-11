/* Módulo: Inventario (existencias y movimientos de entrada, salida y ajuste) */
const ModInventario = (() => {
  const state = { tab: 'existencias', q: '', tipo: '' };
  const TIPOS = { entrada: { label: 'Entrada', cls: 'ok' }, salida: { label: 'Salida', cls: 'danger' }, ajuste: { label: 'Ajuste', cls: 'warn' } };

  function prods() { return DB.all('productos').filter(L.esInventariable).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')); }

  function render(view) {
    UI.setActions(`<button class="btn" data-exp>Exportar Excel</button><button class="btn primary" data-new>+ Movimiento</button>`);
    document.querySelector('#pageActions [data-new]').onclick = () => edit();
    document.querySelector('#pageActions [data-exp]').onclick = exportar;

    const list = prods();
    const valor = U.sum(list, p => Math.max(0, L.stock(p.id)) * (+p.costo || 0));
    const bajos = L.stockBajo().length;
    const unidades = U.sum(list, p => Math.max(0, L.stock(p.id)));

    view.innerHTML = `
      <div class="kpis">
        <div class="kpi"><div class="kpi-label">Productos con inventario</div><div class="kpi-value">${list.length}</div></div>
        <div class="kpi"><div class="kpi-label">Unidades en existencia</div><div class="kpi-value">${U.num(unidades)}</div></div>
        <div class="kpi in"><div class="kpi-label">Valor del inventario (a costo)</div><div class="kpi-value">${U.money(valor)}</div></div>
        <div class="kpi ${bajos ? 'out' : ''}"><div class="kpi-label">Con stock bajo</div><div class="kpi-value">${bajos}</div></div>
      </div>
      <section class="card">
        <div class="tabs">
          <button class="tab ${state.tab === 'existencias' ? 'active' : ''}" data-tab="existencias">Existencias</button>
          <button class="tab ${state.tab === 'movimientos' ? 'active' : ''}" data-tab="movimientos">Movimientos</button>
        </div>
        <div class="toolbar">
          <input type="search" class="grow" placeholder="Buscar producto..." value="${U.esc(state.q)}" data-q>
          ${state.tab === 'movimientos' ? `<select data-tipo style="width:auto"><option value="">Todos los tipos</option>${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}" ${state.tipo === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>` : ''}
        </div>
        <div data-list></div>
      </section>`;

    const draw = () => {
      const box = view.querySelector('[data-list]');
      if (state.tab === 'existencias') {
        const rows = list.filter(p => U.matches(p, state.q, ['nombre', 'sku', 'categoria']));
        box.innerHTML = UI.table([
          { label: 'Clave', cls: 'nowrap', get: p => U.esc(p.sku) },
          { label: 'Producto', get: p => `<b>${U.esc(p.nombre)}</b><div class="sub">${U.esc(p.categoria || '')}</div>` },
          { label: 'Existencia', num: true, get: p => `<b>${U.num(L.stock(p.id))}</b> <span class="sub">${U.esc(p.unidad || '')}</span>` },
          { label: 'Mínimo', num: true, get: p => U.num(p.stockMin || 0) },
          { label: 'Valor a costo', num: true, get: p => U.money(Math.max(0, L.stock(p.id)) * (+p.costo || 0)) },
          { label: 'Estado', get: p => {
            const s = L.stock(p.id), m = +p.stockMin || 0;
            if (s <= 0) return UI.badge('Agotado', 'danger');
            if (s <= m) return UI.badge('Stock bajo', 'warn');
            return UI.badge('Correcto', 'ok');
          } }
        ], rows, {
          empty: 'No hay productos inventariables. Da de alta productos tipo "Producto".',
          actions: p => `<div class="row-actions"><button class="btn sm" data-in="${p.id}">+ Entrada</button><button class="btn sm" data-out="${p.id}">- Salida</button></div>`
        });
      } else {
        let rows = DB.all('inventario').sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.createdAt || '').localeCompare(a.createdAt || ''));
        if (state.tipo) rows = rows.filter(m => m.tipo === state.tipo);
        rows = rows.filter(m => U.matches(m, state.q, [m => L.productoNombre(m.productoId), 'motivo']));
        box.innerHTML = UI.table([
          { label: 'Fecha', cls: 'nowrap', get: m => U.fdate(m.fecha) },
          { label: 'Producto', get: m => U.esc(L.productoNombre(m.productoId)) },
          { label: 'Tipo', get: m => UI.badge(TIPOS[m.tipo].label, TIPOS[m.tipo].cls) },
          { label: 'Cantidad', num: true, get: m => { const v = L.signed(m); return `<span class="${v < 0 ? 'down' : 'up'}">${v > 0 ? '+' : ''}${U.num(v)}</span>`; } },
          { label: 'Motivo', get: m => U.esc(m.motivo || '') + (m.auto ? ' <span class="sub">(automático)</span>' : '') }
        ], rows, {
          empty: 'Sin movimientos registrados',
          actions: m => m.auto
            ? '<span class="sub">Se edita desde el pedido</span>'
            : `<div class="row-actions"><button class="btn sm" data-edit="${m.id}">Editar</button><button class="btn sm danger-text" data-del="${m.id}">Eliminar</button></div>`
        });
      }
    };
    draw();

    view.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { state.tab = b.dataset.tab; render(view); });
    view.querySelector('[data-q]').addEventListener('input', U.debounce(e => { state.q = e.target.value; draw(); }, 150));
    const ts = view.querySelector('[data-tipo]');
    if (ts) ts.onchange = e => { state.tipo = e.target.value; draw(); };
    view.querySelector('[data-list]').addEventListener('click', e => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.in) edit(null, { productoId: t.dataset.in, tipo: 'entrada' });
      if (t.dataset.out) edit(null, { productoId: t.dataset.out, tipo: 'salida' });
      if (t.dataset.edit) edit(DB.get('inventario', t.dataset.edit));
      if (t.dataset.del) {
        const m = DB.get('inventario', t.dataset.del);
        UI.confirm(`¿Eliminar el movimiento de <b>${U.esc(L.productoNombre(m.productoId))}</b> (${U.num(L.signed(m))})?`, () => {
          DB.remove('inventario', m.id);
          L.log('Inventario', 'Baja', `Movimiento eliminado: ${TIPOS[m.tipo].label} de ${U.num(Math.abs(m.cantidad))} ${L.productoNombre(m.productoId)}`);
          UI.toast('Movimiento eliminado');
        });
      }
    });
  }

  function edit(rec, preset = {}) {
    const options = prods().map(p => ({ value: p.id, label: `${p.nombre} (existencia: ${U.num(L.stock(p.id))})` }));
    if (!options.length) { UI.toast('Primero da de alta un producto inventariable', 'error'); return; }
    const fields = [
      { name: 'productoId', label: 'Producto', type: 'select', options, required: true, full: true, placeholder: 'Selecciona...' },
      { name: 'tipo', label: 'Tipo de movimiento', type: 'select', options: [{ value: 'entrada', label: 'Entrada (compra, devolución)' }, { value: 'salida', label: 'Salida (venta, consumo)' }, { value: 'ajuste', label: 'Ajuste (+/- por conteo o merma)' }] },
      { name: 'cantidad', label: 'Cantidad', type: 'number', step: 'any', required: true },
      { name: 'fecha', label: 'Fecha', type: 'date', required: true },
      { name: 'costoUnitario', label: 'Costo unitario (opcional)', type: 'number', step: '0.01', min: 0 },
      { name: 'motivo', label: 'Motivo / referencia', full: true, placeholder: 'Ej. Compra a proveedor, factura 123' }
    ];
    UI.modal({
      title: rec ? 'Editar movimiento' : 'Nuevo movimiento de inventario',
      body: UI.fields(fields, rec || { fecha: U.today(), tipo: 'entrada', ...preset }),
      onSubmit(form) {
        const o = UI.read(form, fields);
        if (!o.cantidad) { UI.toast('La cantidad no puede ser cero', 'error'); return false; }
        if (o.tipo !== 'ajuste') o.cantidad = Math.abs(o.cantidad);
        // Validar que no quede stock negativo
        const actual = L.stock(o.productoId) - (rec ? L.signed(rec) : 0);
        if (actual + L.signed(o) < 0) {
          UI.toast(`Existencia insuficiente: hay ${U.num(actual)} y el movimiento resta ${U.num(Math.abs(L.signed(o)))}`, 'error');
          return false;
        }
        if (rec) o.id = rec.id;
        DB.save('inventario', o);
        L.log('Inventario', rec ? 'Cambio' : 'Alta', `${TIPOS[o.tipo].label} de ${U.num(Math.abs(o.cantidad))} ${L.productoNombre(o.productoId)}${o.motivo ? ' (' + o.motivo + ')' : ''}${rec ? ' modificada' : ''}`);
        UI.toast('Movimiento guardado');
      }
    });
  }

  function exportar() {
    const ex = prods().map(p => [p.sku, p.nombre, p.categoria || '', L.stock(p.id), +p.stockMin || 0, +p.costo || 0, Math.max(0, L.stock(p.id)) * (+p.costo || 0)]);
    const mv = DB.all('inventario').sort((a, b) => a.fecha.localeCompare(b.fecha)).map(m => [m.fecha, L.productoNombre(m.productoId), TIPOS[m.tipo].label, L.signed(m), m.motivo || '']);
    EXP.xlsx('inventario', [
      { name: 'Existencias', title: 'Existencias de inventario al ' + U.fdate(U.today()), headers: [{ label: 'Clave' }, { label: 'Producto' }, { label: 'Categoría' }, { label: 'Existencia', type: 'num' }, { label: 'Mínimo', type: 'num' }, { label: 'Costo unitario', type: 'money' }, { label: 'Valor', type: 'money' }], rows: ex },
      { name: 'Movimientos', title: 'Movimientos de inventario', headers: [{ label: 'Fecha', type: 'date' }, { label: 'Producto' }, { label: 'Tipo' }, { label: 'Cantidad', type: 'num' }, { label: 'Motivo' }], rows: mv }
    ]);
  }

  return { title: 'Inventario', render };
})();
