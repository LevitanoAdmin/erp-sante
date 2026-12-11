/* Módulo: Productos y servicios */
const ModProductos = UI.crud({
  col: 'productos',
  title: 'Productos',
  singular: 'producto',
  search: ['nombre', 'sku', 'categoria'],
  sort: (a, b) => (a.categoria || '').localeCompare(b.categoria || '', 'es') || a.nombre.localeCompare(b.nombre, 'es'),
  label: r => r.nombre,
  filter: {
    options: [{ value: '', label: 'Todos' }, { value: 'producto', label: 'Productos' }, { value: 'servicio', label: 'Servicios' }, { value: 'inactivo', label: 'Inactivos' }],
    fn: (r, f) => f === 'inactivo' ? r.activo === false : r.tipo === f
  },
  defaults: () => ({ tipo: 'producto', unidad: 'pieza', activo: true, stockMin: 0 }),
  fields: () => [
    { name: 'nombre', label: 'Nombre', required: true, full: true },
    { name: 'sku', label: 'Clave / SKU', required: true },
    { name: 'categoria', label: 'Categoría', placeholder: 'Ej. Bebidas' },
    { name: 'tipo', label: 'Tipo', type: 'select', options: [{ value: 'producto', label: 'Producto (lleva inventario)' }, { value: 'servicio', label: 'Servicio (sin inventario)' }] },
    { name: 'unidad', label: 'Unidad', placeholder: 'pieza, kg, paquete...' },
    { name: 'costo', label: 'Costo', type: 'number', step: '0.01', min: 0 },
    { name: 'precio', label: 'Precio de venta', type: 'number', step: '0.01', min: 0, required: true },
    { name: 'stockMin', label: 'Stock mínimo (alerta)', type: 'number', step: '1', min: 0 },
    { name: 'activo', label: 'Producto activo', type: 'checkbox' },
    { name: 'descripcion', label: 'Descripción', type: 'textarea', full: true }
  ],
  validate(o, rec) {
    const dup = DB.all('productos').find(p => p.sku.toLowerCase() === o.sku.toLowerCase() && (!rec || p.id !== rec.id));
    if (dup) return 'Ya existe un producto con la clave ' + o.sku;
    if (o.precio < 0 || o.costo < 0) return 'Precio y costo no pueden ser negativos';
    return null;
  },
  beforeSave(o) { o.sku = o.sku.toUpperCase(); return o; },
  canDelete(r) {
    const used = DB.all('pedidos').some(p => (p.items || []).some(i => i.productoId === r.id));
    return used ? `No se puede eliminar: ${r.nombre} aparece en pedidos. Puedes marcarlo como inactivo.` : null;
  },
  onDelete(r) {
    DB.transaction(() => {
      DB.removeWhere('inventario', m => m.productoId === r.id);
      DB.remove('productos', r.id);
    });
  },
  columns: [
    { label: 'Clave', cls: 'nowrap', get: r => U.esc(r.sku) },
    { label: 'Producto', get: r => `<b>${U.esc(r.nombre)}</b>${r.activo === false ? ' ' + UI.badge('Inactivo') : ''}<div class="sub">${U.esc(r.categoria || 'Sin categoría')} · ${U.esc(r.unidad || '')}</div>` },
    { label: 'Tipo', get: r => r.tipo === 'servicio' ? UI.badge('Servicio', 'info') : UI.badge('Producto') },
    { label: 'Costo', num: true, get: r => U.money(r.costo) },
    { label: 'Precio', num: true, get: r => U.money(r.precio) },
    { label: 'Margen', num: true, get: r => r.precio > 0 ? U.num((r.precio - (r.costo || 0)) / r.precio * 100, 1) + '%' : '-' },
    { label: 'Existencia', num: true, get: r => {
      if (!L.esInventariable(r)) return '<span class="muted">N/A</span>';
      const s = L.stock(r.id);
      return s <= (+r.stockMin || 0) ? `<span class="down"><b>${U.num(s)}</b></span>` : U.num(s);
    } }
  ],
  exportCols: [
    { label: 'Clave', get: r => r.sku },
    { label: 'Nombre', get: r => r.nombre },
    { label: 'Categoría', get: r => r.categoria || '' },
    { label: 'Tipo', get: r => r.tipo },
    { label: 'Unidad', get: r => r.unidad || '' },
    { label: 'Costo', type: 'money', get: r => r.costo || 0 },
    { label: 'Precio', type: 'money', get: r => r.precio || 0 },
    { label: 'Existencia', type: 'num', get: r => L.esInventariable(r) ? L.stock(r.id) : '' },
    { label: 'Stock mínimo', type: 'num', get: r => r.stockMin || 0 },
    { label: 'Activo', get: r => r.activo === false ? 'No' : 'Sí' }
  ]
});
