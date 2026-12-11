/* Módulo: Dashboard financiero y operativo */
const ModDashboard = (() => {
  let charts = [];
  const COLORS = ['#0d7680', '#990f3d', '#a8650a', '#2d7a3a', '#5b4b8a', '#1f5f99', '#b5523b', '#6b6560', '#3e8e8e'];

  function destroy() { charts.forEach(c => { try { c.destroy(); } catch (e) { /* nada */ } }); charts = []; }

  function render(view) {
    destroy();
    UI.setActions(`<button class="btn" onclick="location.hash='reportes'">Reportes</button><button class="btn primary" data-np>+ Nuevo pedido</button>`);
    document.querySelector('#pageActions [data-np]').onclick = () => ModPedidos.edit();

    const T = U.today();
    const mes = U.monthKey(T);
    const prevKey = U.lastMonths(2)[0];
    const cur = L.resumen(mes + '-01', U.lastOfMonth(T));
    const prev = L.resumen(prevKey + '-01', U.lastOfMonth(prevKey + '-01'));
    const delta = (a, b) => {
      if (!b) return '<span class="muted">sin datos del mes anterior</span>';
      const p = (a - b) / Math.abs(b) * 100;
      return `<span class="${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '+' : ''}${U.num(p, 1)}%</span> vs. mes anterior`;
    };
    const activos = DB.where('pedidos', p => !p.eliminado && (p.estado === 'pendiente' || p.estado === 'en_proceso'));
    const bajos = L.stockBajo();
    const proximas = activos.filter(p => p.fechaEntrega >= T && p.fechaEntrega <= U.addDays(T, 14)).sort((a, b) => a.fechaEntrega.localeCompare(b.fechaEntrega));
    const vencidas = activos.filter(p => p.fechaEntrega < T);
    const eventos = DB.where('eventos', e => e.fecha >= T && e.fecha <= U.addDays(T, 14)).sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')));

    // Top clientes (últimos 6 meses)
    const desde = U.lastMonths(6)[0] + '-01';
    const ventasCli = {};
    DB.where('pedidos', p => p.estado !== 'cancelado' && p.fecha >= desde).forEach(p => {
      ventasCli[p.clienteId] = (ventasCli[p.clienteId] || 0) + L.totales(p).total;
    });
    const top = Object.entries(ventasCli).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxTop = top.length ? top[0][1] : 1;

    view.innerHTML = `
      <div class="kpis">
        <div class="kpi in"><div class="kpi-label">Ingresos de ${U.esc(U.monthName(mes))}</div><div class="kpi-value">${U.money(cur.ingresos)}</div><div class="kpi-sub">${delta(cur.ingresos, prev.ingresos)}</div></div>
        <div class="kpi out"><div class="kpi-label">Egresos del mes</div><div class="kpi-value">${U.money(cur.egresos)}</div><div class="kpi-sub">${delta(cur.egresos, prev.egresos)}</div></div>
        <div class="kpi"><div class="kpi-label">Utilidad del mes</div><div class="kpi-value ${cur.utilidad < 0 ? 'down' : ''}">${U.money(cur.utilidad)}</div><div class="kpi-sub">${cur.ingresos ? 'Margen ' + U.num(cur.utilidad / cur.ingresos * 100, 1) + '%' : 'Sin ingresos aún'}</div></div>
        <div class="kpi"><div class="kpi-label">Por cobrar</div><div class="kpi-value">${U.money(L.porCobrar())}</div><div class="kpi-sub">${activos.length} pedido(s) activos</div></div>
      </div>

      <div class="grid grid-2-1">
        <section class="card">
          <div class="card-head"><h2>Ingresos vs. egresos, últimos 6 meses</h2></div>
          <div class="chart-box"><canvas id="chFlujo"></canvas></div>
        </section>
        <section class="card">
          <div class="card-head"><h2>Egresos por categoría</h2><span class="sub">últimos 6 meses</span></div>
          <div class="chart-box sm"><canvas id="chCat"></canvas></div>
        </section>
      </div>

      <div class="grid grid-3">
        <section class="card">
          <div class="card-head"><h2>Próximas entregas</h2><a href="#pedidos" class="sub">Ver pedidos</a></div>
          ${vencidas.length ? `<p class="notice" style="margin:0 0 10px">${vencidas.length} pedido(s) con fecha de entrega vencida.</p>` : ''}
          <div class="list">${proximas.length ? proximas.slice(0, 6).map(p => `
            <div class="list-item"><div><b>${U.esc(p.folio)}</b> · ${U.esc(L.clienteNombre(p.clienteId))}<div class="sub">${U.fdate(p.fechaEntrega)} · ${L.ESTADOS_PEDIDO[p.estado].label}</div></div><b class="nowrap">${U.money(L.totales(p).total)}</b></div>`).join('')
            : '<div class="empty">Sin entregas en los próximos 14 días</div>'}</div>
        </section>
        <section class="card">
          <div class="card-head"><h2>Stock bajo</h2><a href="#inventario" class="sub">Ver inventario</a></div>
          <div class="list">${bajos.length ? bajos.slice(0, 6).map(x => `
            <div class="list-item"><div>${U.esc(x.p.nombre)}<div class="sub">Mínimo ${U.num(x.p.stockMin || 0)}</div></div>${UI.badge(U.num(x.stock) + ' ' + (x.p.unidad || ''), x.stock <= 0 ? 'danger' : 'warn')}</div>`).join('')
            : '<div class="empty">Todo el inventario está sobre el mínimo</div>'}</div>
        </section>
        <section class="card">
          <div class="card-head"><h2>Agenda</h2><a href="#calendario" class="sub">Ver calendario</a></div>
          <div class="list">${eventos.length ? eventos.slice(0, 6).map(e => `
            <div class="list-item"><div>${U.esc(e.titulo)}<div class="sub">${U.fdate(e.fecha)}${e.hora ? ' · ' + U.esc(e.hora) : ''}</div></div>${UI.badge(e.tipo || 'Evento', 'info')}</div>`).join('')
            : '<div class="empty">Sin eventos en los próximos 14 días</div>'}</div>
        </section>
      </div>

      <section class="card">
        <div class="card-head"><h2>Mejores clientes</h2><span class="sub">ventas de los últimos 6 meses</span></div>
        ${top.length ? top.map(([id, v]) => `
          <div style="display:grid;grid-template-columns:minmax(0,180px) minmax(0,1fr) auto;gap:12px;align-items:center;padding:6px 0">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${U.esc(L.clienteNombre(id))}</span>
            <div style="background:#eee9e4;border-radius:4px;height:12px"><div style="width:${(v / maxTop * 100).toFixed(1)}%;height:100%;background:var(--accent);border-radius:4px"></div></div>
            <b class="nowrap">${U.money(v)}</b>
          </div>`).join('') : '<div class="empty">Sin ventas registradas</div>'}
      </section>`;

    drawCharts();
  }

  function drawCharts() {
    if (!window.Chart) {
      document.querySelectorAll('.chart-box').forEach(b => { b.innerHTML = '<div class="empty">No se pudo cargar la librería de gráficas</div>'; });
      return;
    }
    Chart.defaults.font.family = '"Libre Franklin", system-ui, sans-serif';
    Chart.defaults.color = '#6b6560';
    const months = U.lastMonths(6);
    const data = months.map(m => L.resumen(m + '-01', U.lastOfMonth(m + '-01')));
    const money = v => U.money(v);

    charts.push(new Chart(document.getElementById('chFlujo'), {
      data: {
        labels: months.map(U.monthShort),
        datasets: [
          { type: 'bar', label: 'Ingresos', data: data.map(d => d.ingresos), backgroundColor: '#0d7680', borderRadius: 4 },
          { type: 'bar', label: 'Egresos', data: data.map(d => d.egresos), backgroundColor: '#990f3d', borderRadius: 4 },
          { type: 'line', label: 'Utilidad', data: data.map(d => d.utilidad), borderColor: '#a8650a', backgroundColor: '#a8650a', tension: .3, pointRadius: 4 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => c.dataset.label + ': ' + money(c.parsed.y) } } },
        scales: { y: { ticks: { callback: v => '$' + U.num(v / 1000, 0) + 'k' }, grid: { color: '#eee9e4' } }, x: { grid: { display: false } } }
      }
    }));

    const desde = months[0] + '-01';
    const cats = {};
    DB.where('finanzas', f => f.tipo === 'egreso' && f.fecha >= desde).forEach(f => { cats[f.categoria || 'Otros'] = (cats[f.categoria || 'Otros'] || 0) + (+f.monto || 0); });
    const entries = Object.entries(cats).sort((a, b) => b[1] - a[1]);
    if (!entries.length) {
      document.getElementById('chCat').parentElement.innerHTML = '<div class="empty">Sin egresos registrados</div>';
      return;
    }
    charts.push(new Chart(document.getElementById('chCat'), {
      type: 'doughnut',
      data: { labels: entries.map(e => e[0]), datasets: [{ data: entries.map(e => e[1]), backgroundColor: COLORS, borderWidth: 2, borderColor: '#fff' }] },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '62%',
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } }, tooltip: { callbacks: { label: c => c.label + ': ' + money(c.parsed) } } }
      }
    }));
  }

  return { title: 'Dashboard', render, destroy };
})();
