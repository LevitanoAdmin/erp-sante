/* Utilidades generales: formato, fechas, escape de HTML */
const U = {
  uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  },

  esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },

  money(n) {
    const cur = (window.DB && DB.config().moneda) || 'MXN';
    try {
      return new Intl.NumberFormat('es-MX', { style: 'currency', currency: cur }).format(+n || 0);
    } catch (e) {
      return '$' + (+n || 0).toFixed(2);
    }
  },

  num(n, d = 2) {
    return new Intl.NumberFormat('es-MX', { maximumFractionDigits: d }).format(+n || 0);
  },

  round2(n) { return Math.round((+n || 0) * 100) / 100; },

  // Fechas en formato local AAAA-MM-DD (nunca toISOString, que usa UTC)
  ymd(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  },
  today() { return U.ymd(new Date()); },
  parse(s) {
    if (!s) return null;
    const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  },
  addDays(s, n) { const d = U.parse(s); d.setDate(d.getDate() + n); return U.ymd(d); },
  fdate(s) {
    if (!s) return '';
    const d = U.parse(s);
    return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
  },
  fdateLong(s) {
    if (!s) return '';
    return U.parse(s).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
  },
  monthKey(s) { return String(s || '').slice(0, 7); },
  monthName(key) {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  },
  monthShort(key) {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('es-MX', { month: 'short' }).replace('.', '') + ' ' + String(y).slice(2);
  },
  // Últimos n meses (claves AAAA-MM), del más antiguo al actual
  lastMonths(n) {
    const out = [];
    const d = new Date();
    d.setDate(1);
    for (let i = n - 1; i >= 0; i--) {
      const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push(U.ymd(x).slice(0, 7));
    }
    return out;
  },
  firstOfMonth(s) { return String(s).slice(0, 7) + '-01'; },
  lastOfMonth(s) {
    const d = U.parse(U.firstOfMonth(s));
    return U.ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  },
  inRange(s, from, to) { return (!from || s >= from) && (!to || s <= to); },

  sum(arr, fn) { return arr.reduce((a, x) => a + (+fn(x) || 0), 0); },

  norm(s) {
    return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  },

  matches(obj, q, keys) {
    if (!q) return true;
    const n = U.norm(q);
    return keys.some(k => U.norm(typeof k === 'function' ? k(obj) : obj[k]).includes(n));
  },

  slug(s) {
    return U.norm(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  },

  debounce(fn, ms = 200) {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }
};
