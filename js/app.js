/* Arranque y navegación del ERP */
(() => {
  const ROUTES = {
    dashboard: ModDashboard,
    clientes: ModClientes,
    productos: ModProductos,
    inventario: ModInventario,
    pedidos: ModPedidos,
    finanzas: ModFinanzas,
    calendario: ModCalendario,
    reportes: ModReportes,
    historial: ModHistorial,
    configuracion: ModConfig
  };
  const view = document.getElementById('view');
  const sidebar = document.getElementById('sidebar');
  let current = null;

  function route() {
    const name = (location.hash || '').replace('#', '') || 'dashboard';
    const key = ROUTES[name] ? name : 'dashboard';
    if (current === 'dashboard' && key !== 'dashboard') ModDashboard.destroy();
    current = key;
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.route === key));
    document.getElementById('pageTitle').textContent = ROUTES[key].title;
    document.title = ROUTES[key].title + ' - ' + DB.config().empresa;
    sidebar.classList.remove('open');
    draw();
  }

  function draw() {
    document.getElementById('brandName').textContent = DB.config().empresa;
    const scroll = window.scrollY;
    try {
      ROUTES[current].render(view);
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="card"><div class="empty">Ocurrió un error al mostrar esta sección: ${U.esc(e.message)}</div></div>`;
    }
    window.scrollTo(0, scroll);
  }

  // Cualquier cambio en los datos vuelve a dibujar la sección actual
  DB.onChange(U.debounce(draw, 30));

  document.getElementById('menuBtn').onclick = e => { e.stopPropagation(); sidebar.classList.toggle('open'); };
  document.addEventListener('click', e => {
    if (sidebar.classList.contains('open') && !sidebar.contains(e.target)) sidebar.classList.remove('open');
  });
  window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });

  const hadData = DB.init();
  if (!hadData) { SEED.load(); L.log('Configuración', 'Alta', 'Se cargaron los datos de demostración'); } // primera vez: carga datos de demostración para probar
  document.getElementById('storageInfo').textContent = DB.isMemoryOnly()
    ? 'Sin almacenamiento: los datos se perderán al cerrar'
    : 'Datos guardados en este navegador';
  route();
})();
