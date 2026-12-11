# ERP web

Sistema ERP hecho con HTML, CSS y JavaScript puro (sin instalaciones ni servidor).

## Módulos

- **Dashboard**: ingresos, egresos, utilidad y cuentas por cobrar del mes; gráfica de 6 meses, egresos por categoría, próximas entregas, stock bajo, agenda y mejores clientes.
- **Clientes**: altas, bajas y cambios; saldo pendiente por cliente. Un cliente sin saldo pendiente se puede eliminar: sus pedidos y pagos se conservan, la baja queda en el Historial y se puede restaurar.
- **Productos**: productos (con inventario) y servicios (sin inventario), costo, precio, margen y stock mínimo.
- **Inventario**: existencias, entradas, salidas y ajustes. Los pedidos entregados descuentan inventario solos.
- **Pedidos**: partidas, descuento, IVA, estados (pendiente, en proceso, entregado, cancelado), pagos parciales y PDF del pedido.
- **Finanzas**: ingresos y egresos por categoría, filtros por mes y tipo.
- **Calendario**: entregas, ingresos, egresos y eventos propios en vista mensual.
- **Reportes y constancias** en **PDF, XLSX y CSV**: estado de resultados, movimientos, constancia de pagos de cliente (con folio y firma), estado de cuenta, ventas por cliente y por producto, relación de pedidos e inventario valorizado.
- **Historial**: bitácora de solo lectura con cada alta, cambio, pago, baja y descarga de reportes; filtros por módulo, acción y fechas, y exportación a Excel.
- **Configuración**: datos de la empresa (salen en todos los documentos), IVA, moneda, respaldo y restauración en JSON, datos de demostración.

## Cómo probarlo

1. Descomprime la carpeta.
2. Abre `index.html` con doble clic (Chrome, Edge o Firefox).
3. La primera vez se cargan datos de demostración. Puedes borrarlos en **Configuración > Borrar todos los datos**.

Los datos se guardan en el navegador (localStorage) hasta conectar Firebase.

## Estructura

```
index.html
css/styles.css
js/utils.js        formatos y fechas
js/db.js           capa de datos (localStorage; lista para Firebase)
js/logic.js        reglas de negocio (stock, totales, saldos)
js/ui.js           modales, formularios, tablas, CRUD genérico
js/export.js       PDF (jsPDF), XLSX (SheetJS) y CSV
js/seed.js         datos de demostración
js/modules/*.js    un archivo por sección
js/firebase-*.js   esqueleto para la conexión con Firebase
vendor/            librerías incluidas (Chart.js, jsPDF, AutoTable, SheetJS)
```

## Siguiente fase: Firebase

Ver comentarios en `js/firebase-adapter.js` y `js/firebase-config.example.js`.
