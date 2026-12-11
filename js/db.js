/*
 * Capa de datos del ERP.
 *
 * Hoy guarda todo en localStorage (en el navegador). Todos los módulos usan
 * solo esta API: DB.all, DB.get, DB.save, DB.remove, DB.config, DB.setConfig.
 *
 * Para conectar Firebase (Firestore) más adelante:
 *   1. Copia js/firebase-config.example.js a js/firebase-config.js con tus llaves.
 *   2. Implementa el adaptador en js/firebase-adapter.js (hay un esqueleto).
 *   3. El adaptador mantiene una copia local (cache) sincronizada con onSnapshot,
 *      así esta misma API síncrona sigue funcionando y los módulos no cambian.
 */
const DB = (() => {
  const KEY = 'erp_data_v1';
  const COLS = ['clientes', 'productos', 'inventario', 'pedidos', 'finanzas', 'eventos', 'historial'];
  const DEFAULT_CONFIG = {
    empresa: 'Mi Empresa',
    rfc: '',
    direccion: '',
    telefono: '',
    email: '',
    responsable: '',
    iva: 16,
    moneda: 'MXN',
    folioPedido: 1,
    folioConstancia: 1
  };

  let data = blank();
  let memoryOnly = false;
  let inTx = 0;
  const subs = [];
  // Ganchos para un adaptador remoto (Firebase). Si existe, recibe cada cambio.
  let remote = null;

  function blank() {
    const d = { config: { ...DEFAULT_CONFIG } };
    COLS.forEach(c => (d[c] = []));
    return d;
  }

  function normalize(p) {
    const d = { ...blank(), ...p, config: { ...DEFAULT_CONFIG, ...(p && p.config ? p.config : {}) } };
    COLS.forEach(c => { if (!Array.isArray(d[c])) d[c] = []; });
    return d;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { data = normalize(JSON.parse(raw)); return true; }
    } catch (e) {
      memoryOnly = true;
      console.warn('localStorage no disponible; los datos solo vivirán en memoria.', e);
    }
    return false;
  }

  function persist() {
    if (inTx) return;
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { memoryOnly = true; console.warn('No se pudo guardar en localStorage', e); }
    emit();
  }

  function emit() { subs.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }

  function check(col) { if (!COLS.includes(col)) throw new Error('Colección desconocida: ' + col); }

  return {
    COLS,
    init() { return load(); },
    isMemoryOnly() { return memoryOnly; },

    all(col) { check(col); return data[col].slice(); },
    get(col, id) { check(col); return data[col].find(x => x.id === id) || null; },
    where(col, fn) { check(col); return data[col].filter(fn); },

    save(col, obj) {
      check(col);
      const now = new Date().toISOString();
      let saved;
      const idx = obj.id ? data[col].findIndex(x => x.id === obj.id) : -1;
      if (idx >= 0) {
        saved = { ...data[col][idx], ...obj, updatedAt: now };
        data[col][idx] = saved;
      } else {
        saved = { ...obj, id: obj.id || U.uid(), createdAt: now, updatedAt: now };
        data[col].push(saved);
      }
      if (remote) remote.upsert(col, saved);
      persist();
      return saved;
    },

    remove(col, id) {
      check(col);
      data[col] = data[col].filter(x => x.id !== id);
      if (remote) remote.remove(col, id);
      persist();
    },

    removeWhere(col, fn) {
      check(col);
      const gone = data[col].filter(fn);
      data[col] = data[col].filter(x => !fn(x));
      if (remote) gone.forEach(x => remote.remove(col, x.id));
      persist();
      return gone.length;
    },

    // Agrupa varios cambios y guarda una sola vez
    transaction(fn) {
      inTx++;
      try { fn(); } finally { inTx--; }
      persist();
    },

    config() { return data.config; },
    setConfig(patch) {
      data.config = { ...data.config, ...patch };
      if (remote) remote.setConfig(data.config);
      persist();
    },

    nextFolio(kind = 'folioPedido', prefix = 'P-') {
      const n = +data.config[kind] || 1;
      data.config[kind] = n + 1;
      if (remote) remote.setConfig(data.config);
      persist();
      return prefix + String(n).padStart(4, '0');
    },

    exportJSON() { return JSON.stringify({ app: 'erp', version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2); },

    importJSON(txt) {
      const p = JSON.parse(txt);
      if (!p || typeof p !== 'object' || !COLS.some(c => Array.isArray(p[c]))) {
        throw new Error('El archivo no parece un respaldo de este sistema.');
      }
      delete p.app; delete p.version; delete p.exportedAt;
      data = normalize(p);
      persist();
    },

    reset() { data = blank(); persist(); },

    onChange(fn) { subs.push(fn); },

    // Usado por el adaptador de Firebase para conectar la sincronización
    attachRemote(adapter) { remote = adapter; },
    _replaceCollection(col, arr) { check(col); data[col] = arr; persist(); }
  };
})();
