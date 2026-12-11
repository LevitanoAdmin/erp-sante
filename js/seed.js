/* Datos de demostración para probar el sistema */
const SEED = {
  load() {
    DB.reset();
    const T = U.today();
    const d = n => U.addDays(T, n);

    DB.transaction(() => {
      DB.setConfig({
        empresa: 'Mi Empresa Demo S.A. de C.V.',
        rfc: 'MED210101AB1',
        direccion: 'Av. Principal 123, Centro',
        telefono: '378 000 0000',
        email: 'contacto@miempresa.mx',
        responsable: 'Administración',
        iva: 16,
        moneda: 'MXN',
        folioPedido: 1,
        folioConstancia: 1
      });

      const clientes = [
        { nombre: 'Laura Martínez', empresa: 'Eventos Martínez', telefono: '378 111 2233', email: 'laura@eventosm.mx', rfc: 'MALA850101XX1', direccion: 'Calle Hidalgo 45', notas: 'Cliente frecuente' },
        { nombre: 'Carlos Gómez', empresa: 'Corporativo Altos', telefono: '378 222 3344', email: 'cgomez@altos.com', rfc: 'COA190505YY2', direccion: 'Blvd. Anacleto 900', notas: '' },
        { nombre: 'Ana Ruiz', empresa: '', telefono: '378 333 4455', email: 'ana.ruiz@mail.com', rfc: '', direccion: '', notas: 'Boda en febrero' },
        { nombre: 'Jorge Navarro', empresa: 'Salón Jardín Real', telefono: '378 444 5566', email: 'jorge@jardinreal.mx', rfc: 'SJR150310ZZ3', direccion: 'Carr. a Arandas km 3', notas: '' },
        { nombre: 'Sofía Hernández', empresa: 'Colegio Los Altos', telefono: '378 555 6677', email: 'sofia@colegio.edu.mx', rfc: 'CLA000101AA4', direccion: 'Av. Educación 12', notas: 'Graduaciones' },
        { nombre: 'Miguel Torres', empresa: '', telefono: '378 666 7788', email: 'miguel.t@mail.com', rfc: '', direccion: '', notas: '' }
      ].map(c => DB.save('clientes', c));

      const productos = [
        { sku: 'BEB-001', nombre: 'Refresco 600 ml', categoria: 'Bebidas', tipo: 'producto', unidad: 'pieza', costo: 11, precio: 20, stockMin: 48, activo: true },
        { sku: 'BEB-002', nombre: 'Agua natural 1 L', categoria: 'Bebidas', tipo: 'producto', unidad: 'pieza', costo: 7, precio: 15, stockMin: 60, activo: true },
        { sku: 'BEB-003', nombre: 'Hielo bolsa 5 kg', categoria: 'Bebidas', tipo: 'producto', unidad: 'bolsa', costo: 22, precio: 40, stockMin: 20, activo: true },
        { sku: 'DES-001', nombre: 'Vaso desechable 16 oz (50 pz)', categoria: 'Desechables', tipo: 'producto', unidad: 'paquete', costo: 38, precio: 65, stockMin: 15, activo: true },
        { sku: 'DES-002', nombre: 'Servilletas (500 pz)', categoria: 'Desechables', tipo: 'producto', unidad: 'paquete', costo: 45, precio: 80, stockMin: 10, activo: true },
        { sku: 'ALI-001', nombre: 'Botana surtida 1 kg', categoria: 'Alimentos', tipo: 'producto', unidad: 'kg', costo: 95, precio: 160, stockMin: 8, activo: true },
        { sku: 'ALI-002', nombre: 'Fruta picada 1 kg', categoria: 'Alimentos', tipo: 'producto', unidad: 'kg', costo: 40, precio: 85, stockMin: 5, activo: true },
        { sku: 'SRV-001', nombre: 'Servicio de barra 5 horas', categoria: 'Servicios', tipo: 'servicio', unidad: 'servicio', costo: 1800, precio: 4500, stockMin: 0, activo: true },
        { sku: 'SRV-002', nombre: 'Mesero por evento', categoria: 'Servicios', tipo: 'servicio', unidad: 'persona', costo: 450, precio: 800, stockMin: 0, activo: true },
        { sku: 'EQP-001', nombre: 'Renta de mesa con mantel', categoria: 'Mobiliario', tipo: 'producto', unidad: 'pieza', costo: 30, precio: 90, stockMin: 10, activo: true }
      ].map(p => DB.save('productos', p));
      const P = sku => productos.find(p => p.sku === sku);

      // Entradas iniciales de inventario
      const iniciales = { 'BEB-001': 240, 'BEB-002': 200, 'BEB-003': 60, 'DES-001': 40, 'DES-002': 18, 'ALI-001': 12, 'ALI-002': 6, 'EQP-001': 60 };
      Object.entries(iniciales).forEach(([sku, q]) => DB.save('inventario', {
        productoId: P(sku).id, tipo: 'entrada', cantidad: q, fecha: d(-120), motivo: 'Inventario inicial'
      }));
      DB.save('inventario', { productoId: P('BEB-001').id, tipo: 'entrada', cantidad: 120, fecha: d(-30), motivo: 'Compra a proveedor' });
      DB.save('inventario', { productoId: P('DES-002').id, tipo: 'ajuste', cantidad: -3, fecha: d(-12), motivo: 'Merma' });

      // Pedidos
      const mk = (ci, dias, entrega, estado, items, conIva, pagos) => {
        const pedido = DB.save('pedidos', {
          folio: DB.nextFolio('folioPedido', 'P-'),
          clienteId: clientes[ci].id,
          fecha: d(dias),
          fechaEntrega: d(entrega),
          estado,
          conIva,
          descuento: 0,
          notas: '',
          items: items.map(([sku, q]) => ({ productoId: P(sku).id, descripcion: P(sku).nombre, cantidad: q, precio: P(sku).precio }))
        });
        const t = L.totales(pedido).total;
        pagos.forEach(([pct, dia]) => DB.save('finanzas', {
          tipo: 'ingreso', categoria: pct < 1 ? 'Anticipo de pedido' : 'Ventas', monto: U.round2(t * pct), fecha: d(dia),
          metodo: 'Transferencia', concepto: 'Pago pedido ' + pedido.folio, referencia: '', clienteId: pedido.clienteId, pedidoId: pedido.id
        }));
        return pedido;
      };

      const pedidos = [
        mk(0, -150, -140, 'entregado', [['SRV-001', 1], ['BEB-001', 48], ['BEB-003', 10]], true, [[1, -140]]),
        mk(1, -125, -118, 'entregado', [['SRV-002', 4], ['ALI-001', 3], ['BEB-002', 60]], true, [[1, -118]]),
        mk(3, -95, -88, 'entregado', [['SRV-001', 2], ['EQP-001', 20], ['DES-001', 6]], false, [[0.5, -95], [0.5, -88]]),
        mk(4, -70, -60, 'entregado', [['BEB-001', 72], ['DES-002', 4], ['ALI-002', 2]], true, [[1, -60]]),
        mk(0, -45, -38, 'entregado', [['SRV-001', 1], ['SRV-002', 3], ['BEB-003', 15]], true, [[1, -38]]),
        mk(2, -20, -12, 'entregado', [['SRV-001', 1], ['EQP-001', 15], ['BEB-001', 36]], false, [[0.5, -20]]),
        mk(1, -8, 3, 'en_proceso', [['SRV-002', 6], ['ALI-001', 4], ['BEB-002', 48]], true, [[0.5, -7]]),
        mk(5, -3, 6, 'pendiente', [['BEB-001', 24], ['DES-001', 3]], false, []),
        mk(3, -1, 12, 'pendiente', [['SRV-001', 2], ['SRV-002', 5], ['EQP-001', 25]], true, [[0.3, -1]]),
        mk(4, -15, -10, 'cancelado', [['BEB-002', 30]], false, [])
      ];
      pedidos.forEach(p => L.syncInventarioPedido(p));

      // Egresos de los últimos 6 meses
      for (let m = 5; m >= 0; m--) {
        const base = new Date();
        const first = U.ymd(new Date(base.getFullYear(), base.getMonth() - m, 1));
        const day = n => {
          const x = U.parse(first); x.setDate(n);
          const s = U.ymd(x);
          return s > T ? T : s;
        };
        DB.save('finanzas', { tipo: 'egreso', categoria: 'Renta', monto: 8500, fecha: day(1), metodo: 'Transferencia', concepto: 'Renta de bodega', referencia: '' });
        DB.save('finanzas', { tipo: 'egreso', categoria: 'Nómina', monto: 14000 + (m % 2) * 1200, fecha: day(15), metodo: 'Transferencia', concepto: 'Nómina quincenal', referencia: '' });
        DB.save('finanzas', { tipo: 'egreso', categoria: 'Servicios (luz, agua, internet)', monto: 1450 + m * 35, fecha: day(10), metodo: 'Tarjeta', concepto: 'Luz e internet', referencia: '' });
        DB.save('finanzas', { tipo: 'egreso', categoria: 'Compras / insumos', monto: 3800 + (5 - m) * 420, fecha: day(6), metodo: 'Efectivo', concepto: 'Compra de insumos', referencia: '' });
        if (m % 2 === 0) DB.save('finanzas', { tipo: 'egreso', categoria: 'Publicidad', monto: 1200, fecha: day(20), metodo: 'Tarjeta', concepto: 'Anuncios en redes', referencia: '' });
        DB.save('finanzas', { tipo: 'ingreso', categoria: 'Servicios', monto: 21000 + (5 - m) * 1500, fecha: day(25), metodo: 'Efectivo', concepto: 'Ventas de mostrador del mes', referencia: '' });
      }

      // Eventos de calendario
      DB.save('eventos', { titulo: 'Reunión con proveedor de bebidas', fecha: d(2), hora: '10:00', tipo: 'Reunión', notas: 'Negociar precio de refresco' });
      DB.save('eventos', { titulo: 'Pago de renta', fecha: U.addDays(U.lastOfMonth(T), 1), hora: '09:00', tipo: 'Pago programado', notas: '' });
      DB.save('eventos', { titulo: 'Declaración mensual de impuestos', fecha: d(9), hora: '', tipo: 'Recordatorio', notas: 'Antes del día 17' });
    });
  }
};
