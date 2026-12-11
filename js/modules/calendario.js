/* Módulo: Calendario (entregas de pedidos, movimientos financieros y eventos propios) */
const ModCalendario = (() => {
  const now = new Date();
  const state = { y: now.getFullYear(), m: now.getMonth(), show: { pedido: true, ingreso: true, egreso: true, evento: true } };
  const DOW = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  function itemsFor(from, to) {
    const out = {};
    const add = (d, it) => { (out[d] = out[d] || []).push(it); };
    if (state.show.pedido) DB.where('pedidos', p => !p.eliminado && p.estado !== 'cancelado' && U.inRange(p.fechaEntrega, from, to))
      .forEach(p => add(p.fechaEntrega, { kind: 'pedido', text: `${p.folio} · ${L.clienteNombre(p.clienteId)}`, sub: `Entrega · ${L.ESTADOS_PEDIDO[p.estado].label} · ${U.money(L.totales(p).total)}`, id: p.id }));
    DB.where('finanzas', f => U.inRange(f.fecha, from, to) && state.show[f.tipo])
      .forEach(f => add(f.fecha, { kind: f.tipo, text: `${f.tipo === 'ingreso' ? '+' : '-'}${U.money(f.monto)} ${f.concepto || ''}`, sub: f.categoria || '', id: f.id }));
    if (state.show.evento) DB.where('eventos', e => U.inRange(e.fecha, from, to))
      .sort((a, b) => (a.hora || '').localeCompare(b.hora || ''))
      .forEach(e => add(e.fecha, { kind: 'evento', text: `${e.hora ? e.hora + ' ' : ''}${e.titulo}`, sub: e.tipo || '', id: e.id }));
    return out;
  }

  function render(view) {
    UI.setActions(`<button class="btn primary" data-new>+ Nuevo evento</button>`);
    document.querySelector('#pageActions [data-new]').onclick = () => edit(null, U.today());

    const first = new Date(state.y, state.m, 1);
    const offset = (first.getDay() + 6) % 7; // lunes = 0
    const start = new Date(state.y, state.m, 1 - offset);
    const days = [];
    for (let i = 0; i < 42; i++) days.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
    const from = U.ymd(days[0]), to = U.ymd(days[41]);
    const items = itemsFor(from, to);
    const T = U.today();
    const monthLabel = first.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });

    const mFrom = U.ymd(first), mTo = U.lastOfMonth(mFrom);
    const r = L.resumen(mFrom, mTo);
    const entregas = DB.where('pedidos', p => !p.eliminado && p.estado !== 'cancelado' && U.inRange(p.fechaEntrega, mFrom, mTo)).length;

    view.innerHTML = `
      <div class="kpis">
        <div class="kpi"><div class="kpi-label">Entregas en el mes</div><div class="kpi-value">${entregas}</div></div>
        <div class="kpi in"><div class="kpi-label">Ingresos del mes</div><div class="kpi-value">${U.money(r.ingresos)}</div></div>
        <div class="kpi out"><div class="kpi-label">Egresos del mes</div><div class="kpi-value">${U.money(r.egresos)}</div></div>
        <div class="kpi"><div class="kpi-label">Eventos agendados</div><div class="kpi-value">${DB.where('eventos', e => U.inRange(e.fecha, mFrom, mTo)).length}</div></div>
      </div>
      <section class="card">
        <div class="cal-head">
          <button class="btn sm" data-prev aria-label="Mes anterior">&lsaquo;</button>
          <button class="btn sm" data-today>Hoy</button>
          <button class="btn sm" data-next aria-label="Mes siguiente">&rsaquo;</button>
          <h2>${U.esc(monthLabel)}</h2>
          <div class="legend">
            ${[['pedido', 'Entregas', 'var(--accent)'], ['ingreso', 'Ingresos', 'var(--ok)'], ['egreso', 'Egresos', 'var(--danger)'], ['evento', 'Eventos', 'var(--warn)']].map(([k, l, c]) =>
              `<label style="cursor:pointer;display:flex;gap:4px;align-items:center"><input type="checkbox" data-show="${k}" ${state.show[k] ? 'checked' : ''}><span style="--c:${c}">${l}</span></label>`).join('')}
          </div>
        </div>
        <div class="cal">
          ${DOW.map(d => `<div class="cal-dow">${d}</div>`).join('')}
          ${days.map(d => {
            const key = U.ymd(d);
            const list = items[key] || [];
            return `<div class="cal-day ${d.getMonth() !== state.m ? 'other' : ''} ${key === T ? 'today' : ''}" data-day="${key}">
              <span class="cal-num">${d.getDate()}</span>
              ${list.slice(0, 3).map(i => `<div class="cal-ev ${i.kind}" title="${U.esc(i.text)}">${U.esc(i.text)}</div>`).join('')}
              ${list.length > 3 ? `<span class="cal-more">+${list.length - 3} más</span>` : ''}
            </div>`;
          }).join('')}
        </div>
      </section>`;

    const move = n => { const d = new Date(state.y, state.m + n, 1); state.y = d.getFullYear(); state.m = d.getMonth(); render(view); };
    view.querySelector('[data-prev]').onclick = () => move(-1);
    view.querySelector('[data-next]').onclick = () => move(1);
    view.querySelector('[data-today]').onclick = () => { state.y = now.getFullYear(); state.m = new Date().getMonth(); state.y = new Date().getFullYear(); render(view); };
    view.querySelectorAll('[data-show]').forEach(c => c.onchange = () => { state.show[c.dataset.show] = c.checked; render(view); });
    view.querySelector('.cal').addEventListener('click', e => {
      const day = e.target.closest('[data-day]');
      if (day) dayModal(day.dataset.day);
    });
  }

  function dayModal(day) {
    const list = itemsFor(day, day)[day] || [];
    const { form, close } = UI.modal({
      title: U.fdateLong(day),
      hideSubmit: true,
      cancelText: 'Cerrar',
      extraButtons: `<button type="button" class="btn primary" data-add>+ Evento este día</button>`,
      body: list.length ? `<div class="list">${list.map(i => `
        <div class="list-item">
          <div><span class="cal-ev ${i.kind}" style="display:inline-block">${{ pedido: 'Entrega', ingreso: 'Ingreso', egreso: 'Egreso', evento: 'Evento' }[i.kind]}</span>
            <div style="margin-top:4px"><b>${U.esc(i.text)}</b></div><div class="sub">${U.esc(i.sub)}</div></div>
          <div class="btn-group">${i.kind === 'evento'
            ? `<button type="button" class="btn sm" data-ev="${i.id}">Editar</button><button type="button" class="btn sm ghost" style="color:var(--danger)" data-evdel="${i.id}">Eliminar</button>`
            : i.kind === 'pedido' ? `<button type="button" class="btn sm" data-ped="${i.id}">Abrir</button>` : `<button type="button" class="btn sm" data-fin="${i.id}">Abrir</button>`}</div>
        </div>`).join('')}</div>` : '<div class="empty">Sin actividades este día</div>'
    });
    form.querySelector('[data-add]').onclick = () => { close(); edit(null, day); };
    form.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.ev) { close(); edit(DB.get('eventos', b.dataset.ev)); }
      if (b.dataset.ped) { close(); ModPedidos.edit(DB.get('pedidos', b.dataset.ped)); }
      if (b.dataset.fin) { close(); ModFinanzas.edit(DB.get('finanzas', b.dataset.fin)); }
      if (b.dataset.evdel) {
        const ev = DB.get('eventos', b.dataset.evdel);
        close();
        UI.confirm(`¿Eliminar el evento <b>${U.esc(ev.titulo)}</b>?`, () => { DB.remove('eventos', ev.id); L.log('Calendario', 'Baja', `Evento "${ev.titulo}" del ${U.fdate(ev.fecha)} eliminado`); UI.toast('Evento eliminado'); });
      }
    });
  }

  function edit(rec, day) {
    const fields = [
      { name: 'titulo', label: 'Título', required: true, full: true },
      { name: 'fecha', label: 'Fecha', type: 'date', required: true },
      { name: 'hora', label: 'Hora', type: 'time' },
      { name: 'tipo', label: 'Tipo', type: 'select', options: L.TIPOS_EVENTO },
      { name: 'clienteId', label: 'Cliente (opcional)', type: 'select', placeholder: 'Ninguno', options: L.clientesActivos(rec && rec.clienteId).map(c => ({ value: c.id, label: c.nombre })) },
      { name: 'notas', label: 'Notas', type: 'textarea', full: true }
    ];
    UI.modal({
      title: rec ? 'Editar evento' : 'Nuevo evento',
      body: UI.fields(fields, rec || { fecha: day || U.today(), tipo: 'Reunión' }),
      onSubmit(form) {
        const o = UI.read(form, fields);
        if (rec) o.id = rec.id;
        DB.save('eventos', o);
        L.log('Calendario', rec ? 'Cambio' : 'Alta', `Evento "${o.titulo}" del ${U.fdate(o.fecha)} ${rec ? 'modificado' : 'agendado'}`);
        UI.toast('Evento guardado');
      }
    });
  }

  return { title: 'Calendario', render };
})();
