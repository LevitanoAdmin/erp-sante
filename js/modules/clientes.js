/* Módulo: Clientes
 * Un cliente sin saldo pendiente se puede eliminar. No se borra de la base: se marca
 * como eliminado para conservar sus pedidos, pagos y constancias, y la acción queda
 * registrada en el Historial. Desde el filtro "Eliminados" se puede restaurar.
 */
const ModClientes = UI.crud({
  col: 'clientes',
  title: 'Clientes',
  singular: 'cliente',
  search: ['nombre', 'empresa', 'email', 'telefono', 'rfc'],
  sort: (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
  label: r => r.nombre,
  filter: {
    default: 'activos',
    options: [{ value: 'activos', label: 'Clientes activos' }, { value: 'eliminados', label: 'Eliminados' }, { value: 'todos', label: 'Todos' }],
    fn: (r, f) => f === 'todos' ? true : f === 'eliminados' ? !!r.eliminado : !r.eliminado
  },
  fields: [
    { name: 'nombre', label: 'Nombre completo', required: true },
    { name: 'empresa', label: 'Empresa / razón social' },
    { name: 'telefono', label: 'Teléfono', type: 'tel' },
    { name: 'email', label: 'Correo electrónico', type: 'email' },
    { name: 'rfc', label: 'RFC' },
    { name: 'direccion', label: 'Dirección' },
    { name: 'notas', label: 'Notas', type: 'textarea', full: true }
  ],
  validate(o) {
    if (o.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)) return 'El correo no es válido';
    if (o.rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i.test(o.rfc)) return 'El RFC debe tener 12 o 13 caracteres (ej. ABC123456XY1)';
    return null;
  },
  beforeSave(o) { o.rfc = (o.rfc || '').toUpperCase(); return o; },

  // Solo se bloquea si el cliente todavía debe dinero
  canDelete(r) {
    const saldo = L.saldoCliente(r.id);
    if (saldo > 0) {
      const n = DB.where('pedidos', p => p.clienteId === r.id && p.estado !== 'cancelado' && L.saldo(p) > 0).length;
      return `No se puede eliminar: ${r.nombre} tiene un saldo pendiente de ${U.money(saldo)} en ${n} pedido(s). Registra el pago o cancela esos pedidos primero.`;
    }
    return null;
  },
  confirmText(r) {
    const n = DB.where('pedidos', p => p.clienteId === r.id).length;
    return `¿Eliminar a <b>${U.esc(r.nombre)}</b>?` +
      (n ? `<br><br>Sus ${n} pedido(s) y pagos se conservan en Pedidos, Finanzas, reportes y constancias.` : '') +
      `<br><br>La acción queda registrada en el Historial y podrás restaurarlo desde el filtro "Eliminados".`;
  },
  onDelete(r) {
    DB.save('clientes', { id: r.id, eliminado: true, eliminadoEn: new Date().toISOString() });
  },
  deleteLog(r) {
    const peds = DB.where('pedidos', p => p.clienteId === r.id && p.estado !== 'cancelado');
    const pagado = U.sum(peds, p => L.pagado(p.id));
    return `Cliente "${r.nombre}" eliminado` + (peds.length ? ` (${peds.length} pedido(s), ${U.money(pagado)} pagado, sin saldo pendiente)` : ' (sin pedidos)');
  },

  actions(r) {
    if (r.eliminado) return `<div class="row-actions"><button class="btn sm" data-restore="${U.esc(r.id)}">Restaurar</button></div>`;
    return `<div class="row-actions"><button class="btn sm" data-edit="${U.esc(r.id)}">Editar</button><button class="btn sm danger-text" data-del="${U.esc(r.id)}">Eliminar</button></div>`;
  },
  onRowClick(e) {
    const b = e.target.closest('[data-restore]');
    if (!b) return;
    const r = DB.get('clientes', b.dataset.restore);
    DB.transaction(() => {
      DB.save('clientes', { id: r.id, eliminado: false, eliminadoEn: '' });
      L.log('Clientes', 'Restauración', `Cliente "${r.nombre}" restaurado`);
    });
    UI.toast('Cliente restaurado');
  },

  columns: [
    { label: 'Cliente', get: r => `<b>${U.esc(r.nombre)}</b>${r.eliminado ? ' ' + UI.badge('Eliminado ' + U.fdate(String(r.eliminadoEn || '').slice(0, 10)), 'danger') : ''}${r.empresa ? `<div class="sub">${U.esc(r.empresa)}</div>` : ''}` },
    { label: 'Contacto', get: r => `${U.esc(r.telefono || '')}${r.email ? `<div class="sub">${U.esc(r.email)}</div>` : ''}` },
    { label: 'RFC', get: r => U.esc(r.rfc || '') },
    { label: 'Pedidos', num: true, get: r => String(DB.where('pedidos', p => p.clienteId === r.id && p.estado !== 'cancelado').length) },
    { label: 'Saldo pendiente', num: true, get: r => {
      const s = L.saldoCliente(r.id);
      return s > 0 ? `<span class="down">${U.money(s)}</span>` : U.money(0);
    } }
  ],
  exportCols: [
    { label: 'Nombre', get: r => r.nombre },
    { label: 'Empresa', get: r => r.empresa || '' },
    { label: 'Teléfono', get: r => r.telefono || '' },
    { label: 'Correo', get: r => r.email || '' },
    { label: 'RFC', get: r => r.rfc || '' },
    { label: 'Dirección', get: r => r.direccion || '' },
    { label: 'Saldo pendiente', type: 'money', get: r => L.saldoCliente(r.id) },
    { label: 'Estado', get: r => r.eliminado ? 'Eliminado' : 'Activo' },
    { label: 'Notas', get: r => r.notas || '' }
  ]
});
