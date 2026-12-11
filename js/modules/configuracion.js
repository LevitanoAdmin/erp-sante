/* Módulo: Configuración de la empresa y respaldo de datos */
const ModConfig = (() => {
  const fields = [
    { name: 'empresa', label: 'Nombre o razón social', required: true, full: true },
    { name: 'rfc', label: 'RFC' },
    { name: 'responsable', label: 'Responsable (firma en constancias)' },
    { name: 'direccion', label: 'Dirección', full: true },
    { name: 'telefono', label: 'Teléfono', type: 'tel' },
    { name: 'email', label: 'Correo', type: 'email' },
    { name: 'iva', label: 'IVA (%)', type: 'number', step: '0.01', min: 0 },
    { name: 'moneda', label: 'Moneda', type: 'select', options: [{ value: 'MXN', label: 'Peso mexicano (MXN)' }, { value: 'USD', label: 'Dólar (USD)' }, { value: 'EUR', label: 'Euro (EUR)' }] }
  ];

  function render(view) {
    UI.setActions('');
    const c = DB.config();
    const counts = DB.COLS.filter(k => k !== 'historial').map(k => `${k}: ${DB.all(k).length}`).join(' · ');
    view.innerHTML = `
      <div class="grid grid-2">
        <section class="card">
          <h2>Datos de la empresa</h2>
          <p class="sub" style="margin-top:-8px">Aparecen en el encabezado de todos los PDF, Excel y constancias.</p>
          <form data-cfg>${UI.fields(fields, c)}
            <div class="btn-group mt"><button class="btn primary" type="submit">Guardar datos</button></div>
          </form>
        </section>
        <section class="card">
          <h2>Datos y respaldo</h2>
          <p>Mientras el sistema no esté conectado a Firebase, la información se guarda <b>en este navegador</b>. Si borras los datos del navegador o cambias de equipo, se pierde: descarga respaldos con frecuencia.</p>
          ${DB.isMemoryOnly() ? '<p class="notice">Este navegador no permite guardar datos; lo que captures se perderá al cerrar la página.</p>' : ''}
          <p class="sub">${U.esc(counts)}</p>
          <div class="btn-group mt">
            <button class="btn" data-backup>Descargar respaldo (JSON)</button>
            <label class="btn" style="cursor:pointer">Restaurar respaldo<input type="file" accept=".json,application/json" data-restore hidden></label>
          </div>
          <h2 style="margin-top:28px">Pruebas</h2>
          <p>Carga datos de ejemplo (clientes, productos, pedidos y 6 meses de finanzas) para probar todas las funciones.</p>
          <div class="btn-group">
            <button class="btn" data-demo>Cargar datos de demostración</button>
            <button class="btn danger" data-wipe>Borrar todos los datos</button>
          </div>
        </section>
      </div>`;

    view.querySelector('[data-cfg]').addEventListener('submit', e => {
      e.preventDefault();
      if (!UI.validate(e.target)) return;
      const o = UI.read(e.target, fields);
      o.rfc = (o.rfc || '').toUpperCase();
      DB.setConfig(o);
      L.log('Configuración', 'Cambio', 'Datos de la empresa actualizados');
      UI.toast('Datos de la empresa guardados');
    });
    view.querySelector('[data-backup]').onclick = () => {
      EXP.download(new Blob([DB.exportJSON()], { type: 'application/json' }), 'respaldo_erp_' + EXP.stamp() + '.json');
      UI.toast('Respaldo descargado');
    };
    view.querySelector('[data-restore]').onchange = e => {
      const f = e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        UI.confirm('Restaurar este respaldo <b>reemplazará todos los datos actuales</b>. ¿Continuar?', () => {
          try { DB.importJSON(reader.result); L.log('Configuración', 'Restauración', 'Se restauró un respaldo: ' + f.name); UI.toast('Respaldo restaurado'); }
          catch (err) { UI.toast(err.message || 'Archivo inválido', 'error'); }
        }, { yesText: 'Restaurar', danger: false });
      };
      reader.readAsText(f);
      e.target.value = '';
    };
    view.querySelector('[data-demo]').onclick = () => UI.confirm('Esto <b>reemplaza todos los datos actuales</b> por datos de ejemplo. ¿Continuar?', () => {
      SEED.load();
      L.log('Configuración', 'Alta', 'Se cargaron los datos de demostración');
      UI.toast('Datos de demostración cargados');
    }, { yesText: 'Cargar demo', danger: false });
    view.querySelector('[data-wipe]').onclick = () => UI.confirm('Se borrarán <b>todos</b> los clientes, productos, pedidos, inventario, finanzas y eventos. Descarga un respaldo antes si lo necesitas.', () => {
      DB.reset();
      L.log('Configuración', 'Baja', 'Se borraron todos los datos del sistema');
      UI.toast('Datos borrados');
    }, { yesText: 'Borrar todo' });
  }

  return { title: 'Configuración', render };
})();
