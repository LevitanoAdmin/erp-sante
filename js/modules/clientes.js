/* Módulo: Clientes */
const ModClientes = UI.crud({
  col: 'clientes',
  title: 'Clientes',
  singular: 'cliente',
  search: ['nombre', 'empresa', 'email', 'telefono', 'rfc'],
  sort: (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
  label: r => r.nombre,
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
  canDelete(r) {
    const n = DB.where('pedidos', p => p.clienteId === r.id).length;
    return n ? `No se puede eliminar: ${r.nombre} tiene ${n} pedido(s). Elimina o reasigna esos pedidos primero.` : null;
  },
  columns: [
    { label: 'Cliente', get: r => `<b>${U.esc(r.nombre)}</b>${r.empresa ? `<div class="sub">${U.esc(r.empresa)}</div>` : ''}` },
    { label: 'Contacto', get: r => `${U.esc(r.telefono || '')}${r.email ? `<div class="sub">${U.esc(r.email)}</div>` : ''}` },
    { label: 'RFC', get: r => U.esc(r.rfc || '') },
    { label: 'Pedidos', num: true, get: r => String(DB.where('pedidos', p => p.clienteId === r.id && p.estado !== 'cancelado').length) },
    { label: 'Saldo pendiente', num: true, get: r => {
      const s = U.sum(DB.where('pedidos', p => p.clienteId === r.id && p.estado !== 'cancelado'), p => Math.max(0, L.saldo(p)));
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
    { label: 'Notas', get: r => r.notas || '' }
  ]
});
