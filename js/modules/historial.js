/* Módulo: Historial (bitácora de todas las acciones del sistema).
 * Es de solo lectura: los registros no se editan ni se eliminan desde aquí.
 */
const ModHistorial = (() => {
  const state = { q: '', modulo: '', accion: '', desde: '', hasta: '' };
  const CLS = { Alta: 'ok', Cambio: 'info', Baja: 'danger', Pago: 'ok', 'Restauración': 'warn', Descarga: '' };

  const fechaHora = iso => {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const diaLocal = iso => { const d = new Date(iso); return isNaN(d) ? '' : U.ymd(d); };

  function filtrados() {
    return DB.all('historial')
      .filter(h => (!state.modulo || h.modulo === state.modulo) && (!state.accion || h.accion === state.accion))
      .filter(h => U.inRange(diaLocal(h.fecha), state.desde, state.hasta))
      .filter(h => U.matches(h, state.q, ['detalle', 'modulo', 'accion']))
      .sort((a, b) => b.fecha.localeCompare(a.fecha));
  }

  function render(view) {
    UI.setActions('<button class="btn" data-exp>Exportar Excel</button>');
    document.querySelector('#pageActions [data-exp]').onclick = exportar;
    const all = DB.all('historial');
    const modulos = [...new Set(all.map(h => h.modulo))].sort();
    const acciones = [...new Set(all.map(h => h.accion))].sort();
    const hoy = all.filter(h => diaLocal(h.fecha) === U.today()).length;
    const bajas = all.filter(h => h.accion === 'Baja').length;

    view.innerHTML = `
      <div class="kpis">
        <div class="kpi"><div class="kpi-label">Acciones registradas</div><div class="kpi-value">${U.num(all.length, 0)}</div></div>
        <div class="kpi"><div class="kpi-label">Acciones de hoy</div><div class="kpi-value">${U.num(hoy, 0)}</div></div>
        <div class="kpi out"><div class="kpi-label">Bajas (eliminaciones)</div><div class="kpi-value">${U.num(bajas, 0)}</div></div>
      </div>
      <section class="card">
        <div class="toolbar">
          <input type="search" class="grow" placeholder="Buscar en el historial (cliente, folio, concepto)..." value="${U.esc(state.q)}" data-q>
          <select data-k="modulo" style="width:auto"><option value="">Todos los módulos</option>${modulos.map(m => `<option ${m === state.modulo ? 'selected' : ''}>${U.esc(m)}</option>`).join('')}</select>
          <select data-k="accion" style="width:auto"><option value="">Todas las acciones</option>${acciones.map(a => `<option ${a === state.accion ? 'selected' : ''}>${U.esc(a)}</option>`).join('')}</select>
          <input type="date" data-k="desde" value="${state.desde}" style="width:auto" aria-label="Desde">
          <input type="date" data-k="hasta" value="${state.hasta}" style="width:auto" aria-label="Hasta">
        </div>
        <div data-list></div>
      </section>`;

    const draw = () => {
      view.querySelector('[data-list]').innerHTML = UI.table([
        { label: 'Fecha y hora', cls: 'nowrap', get: h => fechaHora(h.fecha) },
        { label: 'Módulo', get: h => U.esc(h.modulo) },
        { label: 'Acción', get: h => UI.badge(h.accion, CLS[h.accion] || '') },
        { label: 'Detalle', get: h => U.esc(h.detalle) }
      ], filtrados(), { empty: all.length ? 'Sin resultados con estos filtros' : 'Aún no hay acciones registradas. Cada alta, cambio, pago o baja aparecerá aquí.' });
    };
    draw();
    view.querySelector('[data-q]').addEventListener('input', U.debounce(e => { state.q = e.target.value; draw(); }, 150));
    view.querySelectorAll('[data-k]').forEach(el => el.onchange = () => { state[el.dataset.k] = el.value; draw(); });
  }

  function exportar() {
    EXP.xlsx('historial', [{
      name: 'Historial', title: 'Historial de acciones',
      headers: [{ label: 'Fecha y hora' }, { label: 'Módulo' }, { label: 'Acción' }, { label: 'Detalle' }],
      rows: filtrados().map(h => [fechaHora(h.fecha), h.modulo, h.accion, h.detalle])
    }]);
  }

  return { title: 'Historial', render };
})();
