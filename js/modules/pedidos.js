/* Módulo: Pedidos (con partidas, pagos y descuento automático de inventario) */
const ModPedidos = (() => {
  const state = { q: '', estado: '' };

  function render(view) {
    UI.setActions(`<button class="btn" data-exp>Exportar Excel</button><button class="btn primary" data-new>+ Nuevo pedido</button>`);
    document.querySelector('#pageActions [data-new]').onclick = () => edit();
    document.querySelector('#pageActions [data-exp]').onclick = exportar;

    const all = DB.where('pedidos', p => !p.eliminado);
    const activos = all.filter(p => p.estado === 'pendiente' || p.estado === 'en_proceso');
    const mes = U.monthKey(U.today());
    const delMes = all.filter(p => U.monthKey(p.fecha) === mes && p.estado !== 'cancelado');

    view.innerHTML = `
      <div class="kpis">
        <div class="kpi"><div class="kpi-label">Pedidos activos</div><div class="kpi-value">${activos.length}</div><div class="kpi-sub">pendientes o en proceso</div></div>
        <div class="kpi in"><div class="kpi-label">Vendido este mes</div><div class="kpi-value">${U.money(U.sum(delMes, p => L.totales(p).total))}</div><div class="kpi-sub">${delMes.length} pedido(s)</div></div>
        <div class="kpi out"><div class="kpi-label">Por cobrar</div><div class="kpi-value">${U.money(L.porCobrar())}</div></div>
      </div>
      <section class="card">
        <div class="toolbar">
          <input type="search" class="grow" placeholder="Buscar por folio o cliente..." value="${U.esc(state.q)}" data-q>
          <select data-estado style="width:auto">
            <option value="">Todos los estados</option>
            <option value="__eliminados" ${state.estado === '__eliminados' ? 'selected' : ''}>Eliminados (liquidados)</option>
            ${Object.entries(L.ESTADOS_PEDIDO).map(([k, v]) => `<option value="${k}" ${state.estado === k ? 'selected' : ''}>${v.label}</option>`).join('')}
          </select>
        </div>
        <div data-list></div>
      </section>`;

    const draw = () => {
      let rows = DB.all('pedidos').sort((a, b) => b.fecha.localeCompare(a.fecha) || b.folio.localeCompare(a.folio));
      rows = state.estado === '__eliminados' ? rows.filter(p => p.eliminado) : rows.filter(p => !p.eliminado);
      if (state.estado && state.estado !== '__eliminados') rows = rows.filter(p => p.estado === state.estado);
      rows = rows.filter(p => U.matches(p, state.q, ['folio', p => L.clienteNombre(p.clienteId), 'notas']));
      view.querySelector('[data-list]').innerHTML = UI.table([
        { label: 'Folio', cls: 'nowrap', get: p => `<b>${U.esc(p.folio)}</b>` },
        { label: 'Cliente', get: p => { const c = DB.get('clientes', p.clienteId); return U.esc(L.clienteNombre(p.clienteId)) + (c && c.eliminado ? ' <span class="sub">(eliminado)</span>' : ''); } },
        { label: 'Fecha', cls: 'nowrap', get: p => U.fdate(p.fecha) },
        { label: 'Entrega', cls: 'nowrap', get: p => U.fdate(p.fechaEntrega) },
        { label: 'Estado', get: p => UI.badge(L.ESTADOS_PEDIDO[p.estado].label, L.ESTADOS_PEDIDO[p.estado].cls) },
        { label: 'Total', num: true, get: p => U.money(L.totales(p).total) },
        { label: 'Saldo', num: true, get: p => p.estado === 'cancelado' ? '-' : U.money(Math.max(0, L.saldo(p))) },
        { label: 'Pago', get: p => { const e = L.estadoPago(p); return UI.badge(e.label, e.cls); } }
      ], rows, {
        empty: state.q || state.estado ? 'Sin resultados' : 'Aún no hay pedidos. Usa "+ Nuevo pedido".',
        actions: p => p.eliminado
          ? `<div class="row-actions"><button class="btn sm" data-pdf="${p.id}">PDF</button><button class="btn sm" data-restore="${p.id}">Restaurar</button></div>`
          : `<div class="row-actions"><button class="btn sm" data-pay="${p.id}">Pago</button><button class="btn sm" data-pdf="${p.id}">PDF</button><button class="btn sm" data-edit="${p.id}">Editar</button><button class="btn sm danger-text" data-del="${p.id}">Eliminar</button></div>`
      });
    };
    draw();

    view.querySelector('[data-q]').addEventListener('input', U.debounce(e => { state.q = e.target.value; draw(); }, 150));
    view.querySelector('[data-estado]').onchange = e => { state.estado = e.target.value; draw(); };
    view.querySelector('[data-list]').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.edit) edit(DB.get('pedidos', b.dataset.edit));
      if (b.dataset.pay) pago(DB.get('pedidos', b.dataset.pay));
      if (b.dataset.pdf) pdf(DB.get('pedidos', b.dataset.pdf));
      if (b.dataset.del) del(DB.get('pedidos', b.dataset.del));
      if (b.dataset.restore) {
        const p = DB.get('pedidos', b.dataset.restore);
        DB.transaction(() => {
          DB.save('pedidos', { id: p.id, eliminado: false, eliminadoEn: '' });
          L.log('Pedidos', 'Restauración', `Pedido ${p.folio} restaurado (${L.clienteNombre(p.clienteId)})`);
        });
        UI.toast('Pedido ' + p.folio + ' restaurado');
      }
    });
  }

  function lineRow(it, prods) {
    return `<tr>
      <td style="min-width:220px"><select data-k="productoId" required><option value="">Selecciona...</option>${prods.map(p =>
        `<option value="${p.id}" ${p.id === it.productoId ? 'selected' : ''}>${U.esc(p.nombre)}${L.esInventariable(p) ? ' [' + U.num(L.stock(p.id)) + ']' : ''}</option>`).join('')}</select></td>
      <td style="width:110px"><input type="number" data-k="cantidad" min="0" step="any" value="${U.esc(it.cantidad ?? 1)}"></td>
      <td style="width:140px"><input type="number" data-k="precio" min="0" step="0.01" value="${U.esc(it.precio ?? '')}"></td>
      <td class="num" data-imp style="width:130px"></td>
      <td style="width:40px"><button type="button" class="btn sm ghost" data-rm aria-label="Quitar línea">&times;</button></td>
    </tr>`;
  }

  function edit(rec) {
    const clientes = L.clientesActivos(rec && rec.clienteId);
    if (!clientes.length) { UI.toast('Primero registra al menos un cliente', 'error'); return; }
    const prods = DB.all('productos').filter(p => p.activo !== false || (rec && (rec.items || []).some(i => i.productoId === p.id)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    if (!prods.length) { UI.toast('Primero registra al menos un producto', 'error'); return; }

    const v = rec || { fecha: U.today(), fechaEntrega: U.addDays(U.today(), 7), estado: 'pendiente', conIva: true, descuento: 0, items: [{ cantidad: 1 }] };
    const head = [
      { name: 'clienteId', label: 'Cliente', type: 'select', required: true, placeholder: 'Selecciona...', options: clientes.map(c => ({ value: c.id, label: c.nombre + (c.empresa ? ' - ' + c.empresa : '') })) },
      { name: 'estado', label: 'Estado', type: 'select', options: Object.entries(L.ESTADOS_PEDIDO).map(([k, x]) => ({ value: k, label: x.label })) },
      { name: 'fecha', label: 'Fecha del pedido', type: 'date', required: true },
      { name: 'fechaEntrega', label: 'Fecha de entrega', type: 'date', required: true },
      { name: 'descuento', label: 'Descuento ($)', type: 'number', step: '0.01', min: 0 },
      { name: 'conIva', label: `Agregar IVA (${DB.config().iva}%)`, type: 'checkbox' },
      { name: 'notas', label: 'Notas', type: 'textarea', full: true }
    ];

    UI.modal({
      title: rec ? 'Editar pedido ' + rec.folio : 'Nuevo pedido',
      wide: true,
      body: `${UI.fields(head, v)}
        <h4 style="margin:20px 0 8px">Partidas</h4>
        <div class="table-wrap"><table class="lines"><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio unit.</th><th class="num">Importe</th><th></th></tr></thead>
        <tbody data-lines>${(v.items || []).map(it => lineRow(it, prods)).join('')}</tbody></table></div>
        <button type="button" class="btn sm mt" data-add>+ Agregar partida</button>
        <div class="totals" data-totals></div>
        <p class="sub mt">Al marcar el pedido como <b>Entregado</b>, las cantidades se descuentan del inventario automáticamente.</p>`,
      submitText: rec ? 'Guardar cambios' : 'Crear pedido',
      onOpen(form) {
        const tbody = form.querySelector('[data-lines]');
        const recalc = () => {
          const items = readItems(form);
          tbody.querySelectorAll('tr').forEach((tr, i) => {
            const it = items[i];
            tr.querySelector('[data-imp]').textContent = U.money((+it.cantidad || 0) * (+it.precio || 0));
          });
          const t = L.totales({ items, descuento: +form.elements.descuento.value || 0, conIva: form.elements.conIva.checked });
          form.querySelector('[data-totals]').innerHTML = `
            <span class="t">Subtotal</span><span class="t">${U.money(t.subtotal)}</span>
            ${t.descuento ? `<span class="t">Descuento</span><span class="t">-${U.money(t.descuento)}</span>` : ''}
            <span class="t">IVA</span><span class="t">${U.money(t.iva)}</span>
            <span class="t big">Total</span><span class="t big">${U.money(t.total)}</span>`;
        };
        tbody.addEventListener('change', e => {
          if (e.target.dataset.k === 'productoId') {
            const p = DB.get('productos', e.target.value);
            const precio = e.target.closest('tr').querySelector('[data-k=precio]');
            if (p) precio.value = p.precio;
          }
          recalc();
        });
        tbody.addEventListener('input', recalc);
        tbody.addEventListener('click', e => {
          if (e.target.closest('[data-rm]')) {
            if (tbody.querySelectorAll('tr').length > 1) e.target.closest('tr').remove();
            else UI.toast('El pedido necesita al menos una partida', 'error');
            recalc();
          }
        });
        form.querySelector('[data-add]').onclick = () => {
          tbody.insertAdjacentHTML('beforeend', lineRow({ cantidad: 1 }, prods));
          recalc();
        };
        form.elements.descuento.addEventListener('input', recalc);
        form.elements.conIva.addEventListener('change', recalc);
        recalc();
      },
      onSubmit(form) {
        const o = UI.read(form, head);
        o.items = readItems(form).filter(i => i.productoId);
        if (!o.items.length) { UI.toast('Agrega al menos una partida con producto', 'error'); return false; }
        if (o.items.some(i => !(+i.cantidad > 0))) { UI.toast('Las cantidades deben ser mayores a cero', 'error'); return false; }
        if (o.fechaEntrega < o.fecha) { UI.toast('La entrega no puede ser antes de la fecha del pedido', 'error'); return false; }
        o.items.forEach(i => { const p = DB.get('productos', i.productoId); i.descripcion = p ? p.nombre : ''; });

        if (o.estado === 'entregado') {
          const err = checkStock(o, rec);
          if (err) { UI.toast(err, 'error'); return false; }
        }
        if (rec) { o.id = rec.id; o.folio = rec.folio; }
        else o.folio = DB.nextFolio('folioPedido', 'P-');
        const antes = rec ? rec.estado : null;
        const saved = DB.save('pedidos', o);
        L.syncInventarioPedido(saved);
        const tot = U.money(L.totales(saved).total);
        L.log('Pedidos', rec ? 'Cambio' : 'Alta', rec
          ? `Pedido ${saved.folio} modificado (${L.clienteNombre(saved.clienteId)}, ${tot}${antes !== saved.estado ? ', estado: ' + L.ESTADOS_PEDIDO[antes].label + ' a ' + L.ESTADOS_PEDIDO[saved.estado].label : ''})`
          : `Pedido ${saved.folio} creado para ${L.clienteNombre(saved.clienteId)} por ${tot}`);
        UI.toast(rec ? 'Pedido actualizado' : 'Pedido ' + saved.folio + ' creado');
      }
    });
  }

  function readItems(form) {
    return [...form.querySelectorAll('[data-lines] tr')].map(tr => ({
      productoId: tr.querySelector('[data-k=productoId]').value,
      cantidad: +tr.querySelector('[data-k=cantidad]').value || 0,
      precio: +tr.querySelector('[data-k=precio]').value || 0
    }));
  }

  function checkStock(o, rec) {
    const need = {};
    o.items.forEach(i => { need[i.productoId] = (need[i.productoId] || 0) + (+i.cantidad || 0); });
    for (const [pid, q] of Object.entries(need)) {
      const p = DB.get('productos', pid);
      if (!L.esInventariable(p)) continue;
      const previo = rec ? U.sum(DB.where('inventario', m => m.pedidoId === rec.id && m.productoId === pid), m => -L.signed(m)) : 0;
      const disponible = L.stock(pid) + previo;
      if (q > disponible) return `Existencia insuficiente de ${p.nombre}: hay ${U.num(disponible)}, el pedido requiere ${U.num(q)}`;
    }
    return null;
  }

  function pago(p) {
    if (p.estado === 'cancelado') { UI.toast('El pedido está cancelado', 'error'); return; }
    const t = L.totales(p).total;
    const pagos = DB.where('finanzas', f => f.pedidoId === p.id && f.tipo === 'ingreso').sort((a, b) => a.fecha.localeCompare(b.fecha));
    const saldo = Math.max(0, L.saldo(p));
    const fields = [
      { name: 'monto', label: 'Monto del pago', type: 'number', step: '0.01', min: 0, required: true },
      { name: 'fecha', label: 'Fecha', type: 'date', required: true },
      { name: 'metodo', label: 'Método de pago', type: 'select', options: L.METODOS_PAGO },
      { name: 'referencia', label: 'Referencia', placeholder: 'Folio de transferencia, etc.' }
    ];
    UI.modal({
      title: 'Registrar pago - ' + p.folio,
      body: `
        <div class="totals" style="justify-content:start;margin:0 0 16px">
          <span>Cliente</span><b>${U.esc(L.clienteNombre(p.clienteId))}</b>
          <span>Total del pedido</span><b>${U.money(t)}</b>
          <span>Pagado</span><b>${U.money(L.pagado(p.id))}</b>
          <span>Saldo</span><b class="${saldo > 0 ? 'down' : 'up'}">${U.money(saldo)}</b>
        </div>
        ${pagos.length ? `<div class="list" style="margin-bottom:16px">${pagos.map(f => `<div class="list-item"><span>${U.fdate(f.fecha)} · ${U.esc(f.metodo || '')}</span><b>${U.money(f.monto)}</b></div>`).join('')}</div>` : ''}
        ${saldo > 0 ? UI.fields(fields, { monto: saldo, fecha: U.today(), metodo: 'Transferencia' }) : '<p class="up" style="margin:0"><b>Este pedido ya está liquidado.</b></p>'}`,
      submitText: 'Registrar pago',
      hideSubmit: saldo <= 0,
      cancelText: saldo > 0 ? 'Cancelar' : 'Cerrar',
      onSubmit(form) {
        const o = UI.read(form, fields);
        if (!(o.monto > 0)) { UI.toast('El monto debe ser mayor a cero', 'error'); return false; }
        if (o.monto > saldo + 0.005) { UI.toast('El pago excede el saldo de ' + U.money(saldo), 'error'); return false; }
        DB.save('finanzas', {
          ...o, tipo: 'ingreso', categoria: o.monto + 0.005 < saldo ? 'Anticipo de pedido' : 'Ventas',
          concepto: 'Pago pedido ' + p.folio, clienteId: p.clienteId, pedidoId: p.id
        });
        const resta = U.round2(saldo - o.monto);
        L.log('Pedidos', 'Pago', `Pago de ${U.money(o.monto)} al pedido ${p.folio} (${L.clienteNombre(p.clienteId)}, ${o.metodo})${resta > 0 ? ', saldo restante ' + U.money(resta) : ', pedido liquidado'}`);
        UI.toast('Pago registrado');
      }
    });
  }

  function del(p) {
    const n = DB.where('finanzas', f => f.pedidoId === p.id && f.tipo === 'ingreso').length;
    const saldo = L.saldo(p);
    if (n && saldo > 0.005 && p.estado !== 'cancelado') {
      UI.toast(`No se puede eliminar: el pedido ${p.folio} tiene un saldo pendiente de ${U.money(saldo)}. Registra el pago restante o cámbialo a "Cancelado".`, 'error');
      return;
    }
    if (n) {
      // Pedido con pagos y sin saldo: se quita de la lista pero se conserva para reportes y constancias
      UI.confirm(`¿Eliminar el pedido <b>${U.esc(p.folio)}</b> de ${U.esc(L.clienteNombre(p.clienteId))}?<br><br>Sus ${n} pago(s) por ${U.money(L.pagado(p.id))} se conservan en Finanzas, reportes y constancias. La acción queda en el Historial y podrás restaurarlo desde el filtro "Eliminados".`, () => {
        DB.transaction(() => {
          DB.save('pedidos', { id: p.id, eliminado: true, eliminadoEn: new Date().toISOString() });
          L.log('Pedidos', 'Baja', `Pedido ${p.folio} eliminado (${L.clienteNombre(p.clienteId)}, ${U.money(L.totales(p).total)}, ${U.money(L.pagado(p.id))} pagado, sin saldo pendiente)`);
        });
        UI.toast('Pedido eliminado');
      });
      return;
    }
    UI.confirm(`¿Eliminar el pedido <b>${U.esc(p.folio)}</b>? Si estaba entregado, se regresará el inventario.`, () => {
      DB.transaction(() => {
        L.eliminarPedido(p.id);
        L.log('Pedidos', 'Baja', `Pedido ${p.folio} eliminado (${L.clienteNombre(p.clienteId)}, ${U.money(L.totales(p).total)}, sin pagos)`);
      });
      UI.toast('Pedido eliminado');
    });
  }

  function pdf(p) {
    const c = DB.get('clientes', p.clienteId) || {};
    const t = L.totales(p);
    const totals = [['Subtotal', t.subtotal, 'money']];
    if (t.descuento) totals.push(['Descuento', -t.descuento, 'money']);
    totals.push(['IVA', t.iva, 'money'], ['Total', t.total, 'money'], ['Pagado', L.pagado(p.id), 'money'], ['Saldo', Math.max(0, L.saldo(p)), 'money']);
    EXP.report({
      title: 'Pedido ' + p.folio,
      filename: 'pedido_' + p.folio,
      subtitle: `Cliente: ${c.nombre || ''}${c.empresa ? ' (' + c.empresa + ')' : ''}${c.rfc ? '  |  RFC: ' + c.rfc : ''}`,
      note: `Fecha del pedido: ${U.fdateLong(p.fecha)}\nFecha de entrega: ${U.fdateLong(p.fechaEntrega)}\nEstado: ${L.ESTADOS_PEDIDO[p.estado].label}${p.notas ? '\nNotas: ' + p.notas : ''}`,
      headers: [{ label: 'Descripción' }, { label: 'Cantidad', type: 'num' }, { label: 'Precio unitario', type: 'money' }, { label: 'Importe', type: 'money' }],
      rows: p.items.map(i => [i.descripcion || L.productoNombre(i.productoId), i.cantidad, i.precio, i.cantidad * i.precio]),
      totals
    }, 'pdf');
  }

  function exportar() {
    const rows = DB.all('pedidos').sort((a, b) => a.fecha.localeCompare(b.fecha)).map(p => {
      const t = L.totales(p);
      return [p.folio, L.clienteNombre(p.clienteId), p.fecha, p.fechaEntrega, L.ESTADOS_PEDIDO[p.estado].label, t.subtotal, t.iva, t.total, L.pagado(p.id), p.estado === 'cancelado' ? 0 : Math.max(0, L.saldo(p))];
    });
    EXP.xlsx('pedidos', [{ name: 'Pedidos', title: 'Listado de pedidos', headers: [
      { label: 'Folio' }, { label: 'Cliente' }, { label: 'Fecha', type: 'date' }, { label: 'Entrega', type: 'date' }, { label: 'Estado' },
      { label: 'Subtotal', type: 'money' }, { label: 'IVA', type: 'money' }, { label: 'Total', type: 'money' }, { label: 'Pagado', type: 'money' }, { label: 'Saldo', type: 'money' }
    ], rows }]);
  }

  return { title: 'Pedidos', render, edit };
})();
