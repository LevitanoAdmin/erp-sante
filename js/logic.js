/* Reglas de negocio compartidas entre módulos */
const L = {
  ESTADOS_PEDIDO: {
    pendiente: { label: 'Pendiente', cls: 'warn' },
    en_proceso: { label: 'En proceso', cls: 'info' },
    entregado: { label: 'Entregado', cls: 'ok' },
    cancelado: { label: 'Cancelado', cls: 'danger' }
  },

  CATEGORIAS_INGRESO: ['Ventas', 'Anticipo de pedido', 'Servicios', 'Otros ingresos'],
  CATEGORIAS_EGRESO: ['Compras / insumos', 'Nómina', 'Renta', 'Servicios (luz, agua, internet)', 'Transporte', 'Publicidad', 'Impuestos', 'Mantenimiento', 'Otros gastos'],
  METODOS_PAGO: ['Efectivo', 'Transferencia', 'Tarjeta', 'Cheque', 'Otro'],
  TIPOS_EVENTO: ['Reunión', 'Entrega', 'Pago programado', 'Cobro', 'Recordatorio', 'Otro'],

  // ----- Historial (bitácora de acciones) -----
  log(modulo, accion, detalle) {
    DB.save('historial', { fecha: new Date().toISOString(), modulo, accion, detalle });
  },

  // ----- Clientes -----
  // Los clientes eliminados se conservan marcados (eliminado: true) para no perder
  // su historial de pedidos, pagos y constancias.
  clientesActivos(incluirId) {
    return DB.all('clientes')
      .filter(c => !c.eliminado || c.id === incluirId)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  },
  saldoCliente(id) {
    return U.round2(U.sum(DB.where('pedidos', p => p.clienteId === id && p.estado !== 'cancelado'), p => Math.max(0, L.saldo(p))));
  },

  // ----- Inventario -----
  stock(productoId) {
    return U.sum(DB.where('inventario', m => m.productoId === productoId), m => L.signed(m));
  },
  signed(m) {
    const c = +m.cantidad || 0;
    if (m.tipo === 'entrada') return Math.abs(c);
    if (m.tipo === 'salida') return -Math.abs(c);
    return c; // ajuste: positivo o negativo
  },
  esInventariable(p) { return p && p.tipo !== 'servicio'; },
  stockBajo() {
    return DB.all('productos')
      .filter(p => L.esInventariable(p) && p.activo !== false)
      .map(p => ({ p, stock: L.stock(p.id) }))
      .filter(x => x.stock <= (+x.p.stockMin || 0));
  },

  // ----- Pedidos -----
  totales(p) {
    const cfg = DB.config();
    const subtotal = U.round2(U.sum(p.items || [], i => (+i.cantidad || 0) * (+i.precio || 0)));
    const descuento = U.round2(+p.descuento || 0);
    const base = Math.max(0, subtotal - descuento);
    const iva = p.conIva ? U.round2(base * (+cfg.iva || 0) / 100) : 0;
    return { subtotal, descuento, base, iva, total: U.round2(base + iva) };
  },
  pagado(pedidoId) {
    return U.round2(U.sum(DB.where('finanzas', f => f.pedidoId === pedidoId && f.tipo === 'ingreso'), f => f.monto));
  },
  saldo(p) { return U.round2(L.totales(p).total - L.pagado(p.id)); },
  estadoPago(p) {
    const t = L.totales(p).total, pg = L.pagado(p.id);
    if (pg <= 0) return { label: 'Sin pago', cls: 'danger' };
    if (pg + 0.005 < t) return { label: 'Parcial', cls: 'warn' };
    return { label: 'Pagado', cls: 'ok' };
  },
  clienteNombre(id) {
    const c = DB.get('clientes', id);
    return c ? c.nombre : '(cliente eliminado)';
  },
  productoNombre(id) {
    const p = DB.get('productos', id);
    return p ? p.nombre : '(producto eliminado)';
  },

  // Cuando un pedido se marca como entregado, descuenta inventario.
  // Si cambia de estado o se elimina, se revierten esas salidas.
  syncInventarioPedido(pedido) {
    DB.transaction(() => {
      DB.removeWhere('inventario', m => m.pedidoId === pedido.id);
      if (pedido.estado === 'entregado') {
        (pedido.items || []).forEach(it => {
          const prod = DB.get('productos', it.productoId);
          if (!L.esInventariable(prod)) return;
          DB.save('inventario', {
            productoId: it.productoId,
            tipo: 'salida',
            cantidad: +it.cantidad || 0,
            fecha: pedido.fechaEntrega || pedido.fecha || U.today(),
            motivo: 'Pedido ' + pedido.folio,
            pedidoId: pedido.id,
            auto: true
          });
        });
      }
    });
  },

  eliminarPedido(id) {
    DB.transaction(() => {
      DB.removeWhere('inventario', m => m.pedidoId === id);
      DB.remove('pedidos', id);
    });
  },

  // ----- Finanzas -----
  movimientosEn(from, to) {
    return DB.where('finanzas', f => U.inRange(f.fecha, from, to));
  },
  resumen(from, to) {
    const m = L.movimientosEn(from, to);
    const ingresos = U.round2(U.sum(m.filter(f => f.tipo === 'ingreso'), f => f.monto));
    const egresos = U.round2(U.sum(m.filter(f => f.tipo === 'egreso'), f => f.monto));
    return { ingresos, egresos, utilidad: U.round2(ingresos - egresos), movimientos: m };
  },
  porCobrar() {
    return U.round2(U.sum(DB.where('pedidos', p => p.estado !== 'cancelado'), p => Math.max(0, L.saldo(p))));
  }
};
