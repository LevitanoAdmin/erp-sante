/* Componentes de interfaz: modales, avisos, formularios, tablas y CRUD genérico */
const UI = {
  toast(msg, type = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    const box = document.getElementById('toasts');
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), 3200);
  },

  /**
   * Abre un modal. body: HTML. onSubmit(form, close) => si devuelve false no cierra.
   */
  modal({ title, body, submitText = 'Guardar', onSubmit, wide = false, extraButtons = '', onOpen, cancelText = 'Cancelar', hideSubmit = false }) {
    const root = document.getElementById('modalRoot');
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `
      <form class="modal ${wide ? 'wide' : ''}" novalidate>
        <div class="modal-head"><h3>${U.esc(title)}</h3><button type="button" class="x-btn" data-close aria-label="Cerrar">&times;</button></div>
        <div class="modal-body">${body}</div>
        <div class="modal-foot">
          ${extraButtons}
          <button type="button" class="btn" data-close>${U.esc(cancelText)}</button>
          ${hideSubmit ? '' : `<button type="submit" class="btn primary">${U.esc(submitText)}</button>`}
        </div>
      </form>`;
    root.appendChild(ov);
    const form = ov.querySelector('form');
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
    ov.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!UI.validate(form)) return;
      if (onSubmit && onSubmit(form, close) === false) return;
      close();
    });
    if (onOpen) onOpen(form, close);
    const first = form.querySelector('input:not([type=hidden]),select,textarea');
    if (first) setTimeout(() => first.focus(), 30);
    return { form, close };
  },

  confirm(message, onYes, { title = 'Confirmar', yesText = 'Eliminar', danger = true } = {}) {
    const { form } = UI.modal({
      title,
      body: `<p style="margin:0">${message}</p>`,
      hideSubmit: true,
      extraButtons: `<button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-yes>${U.esc(yesText)}</button>`
    });
    form.querySelector('[data-yes]').addEventListener('click', () => {
      form.closest('.overlay').remove();
      onYes();
    });
  },

  validate(form) {
    let ok = true;
    form.querySelectorAll('[required]').forEach(el => {
      const empty = !String(el.value).trim();
      el.style.borderColor = empty ? 'var(--danger)' : '';
      if (empty) ok = false;
    });
    if (!ok) UI.toast('Completa los campos obligatorios', 'error');
    return ok;
  },

  /**
   * Campos: {name,label,type,options,required,step,min,full,placeholder}
   * options: array de strings o de {value,label}
   */
  fields(fields, values = {}) {
    return `<div class="form-grid">${fields.map(f => {
      const v = values[f.name] ?? f.default ?? '';
      const req = f.required ? ' required' : '';
      const star = f.required ? ' <span class="req">*</span>' : '';
      let input;
      if (f.type === 'select') {
        const opts = (typeof f.options === 'function' ? f.options() : f.options || []).map(o => {
          const val = typeof o === 'object' ? o.value : o;
          const lab = typeof o === 'object' ? o.label : o;
          return `<option value="${U.esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${U.esc(lab)}</option>`;
        }).join('');
        input = `<select name="${f.name}"${req}>${f.placeholder ? `<option value="">${U.esc(f.placeholder)}</option>` : ''}${opts}</select>`;
      } else if (f.type === 'textarea') {
        input = `<textarea name="${f.name}"${req} placeholder="${U.esc(f.placeholder || '')}">${U.esc(v)}</textarea>`;
      } else if (f.type === 'checkbox') {
        return `<label class="field ${f.full ? 'full' : ''}" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="${f.name}" ${v === true || v === 'true' ? 'checked' : ''} style="width:18px;height:18px"> ${U.esc(f.label)}</label>`;
      } else {
        const t = f.type || 'text';
        const extra = (f.step ? ` step="${f.step}"` : '') + (f.min !== undefined ? ` min="${f.min}"` : '');
        input = `<input type="${t}" name="${f.name}" value="${U.esc(v)}"${req}${extra} placeholder="${U.esc(f.placeholder || '')}">`;
      }
      return `<label class="field ${f.full ? 'full' : ''}"><span>${U.esc(f.label)}${star}</span>${input}</label>`;
    }).join('')}</div>`;
  },

  read(form, fields) {
    const o = {};
    fields.forEach(f => {
      const el = form.elements[f.name];
      if (!el) return;
      if (f.type === 'checkbox') o[f.name] = el.checked;
      else if (f.type === 'number') o[f.name] = el.value === '' ? 0 : +el.value;
      else o[f.name] = el.value.trim();
    });
    return o;
  },

  /**
   * Tabla: columns [{label, get(row)=>html, cls, num}]
   */
  table(columns, rows, { actions, empty = 'Sin registros', foot } = {}) {
    if (!rows.length) return `<div class="table-wrap"><div class="empty">${empty}</div></div>`;
    const head = columns.map(c => `<th class="${c.num ? 'num' : ''}">${U.esc(c.label)}</th>`).join('') + (actions ? '<th></th>' : '');
    const body = rows.map(r => `<tr data-id="${U.esc(r.id)}">${columns.map(c =>
      `<td class="${c.num ? 'num' : ''} ${c.cls || ''}" data-l="${U.esc(c.label)}">${c.get(r)}</td>`).join('')}${actions ? `<td class="actions">${actions(r)}</td>` : ''}</tr>`).join('');
    const tfoot = foot ? `<tfoot><tr>${foot}</tr></tfoot>` : '';
    return `<div class="table-wrap"><table class="stack"><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${tfoot}</table></div>`;
  },

  badge(text, cls = '') { return `<span class="badge ${cls}">${U.esc(text)}</span>`; },

  setActions(html) { document.getElementById('pageActions').innerHTML = html; },

  /**
   * Fábrica de módulos CRUD (altas, bajas y cambios) para catálogos simples.
   */
  crud(cfg) {
    const state = { q: '', filter: (cfg.filter && cfg.filter.default) || '' };
    const mod = {
      title: cfg.title,
      render(view) {
        UI.setActions(`<button class="btn" data-export>Exportar Excel</button><button class="btn primary" data-new>+ Nuevo ${U.esc(cfg.singular)}</button>`);
        document.querySelector('#pageActions [data-new]').onclick = () => mod.edit();
        document.querySelector('#pageActions [data-export]').onclick = () => mod.exportar();
        view.innerHTML = `
          ${cfg.top ? `<div class="kpis">${cfg.top()}</div>` : ''}
          <section class="card">
            <div class="toolbar">
              <input type="search" class="grow" placeholder="Buscar ${U.esc(cfg.title.toLowerCase())}..." value="${U.esc(state.q)}" data-q>
              ${cfg.filter ? `<select data-f style="width:auto">${cfg.filter.options.map(o => `<option value="${U.esc(o.value)}" ${o.value === state.filter ? 'selected' : ''}>${U.esc(o.label)}</option>`).join('')}</select>` : ''}
            </div>
            <div data-list></div>
          </section>`;
        const draw = () => {
          let rows = DB.all(cfg.col);
          if (cfg.filter && state.filter) rows = rows.filter(r => cfg.filter.fn(r, state.filter));
          rows = rows.filter(r => U.matches(r, state.q, cfg.search));
          if (cfg.sort) rows.sort(cfg.sort);
          view.querySelector('[data-list]').innerHTML = UI.table(cfg.columns, rows, {
            empty: state.q ? 'Sin resultados para la búsqueda' : `Aún no hay ${cfg.title.toLowerCase()}. Usa "+ Nuevo ${cfg.singular}".`,
            actions: r => cfg.actions ? cfg.actions(r) : `<div class="row-actions">${cfg.rowActions ? cfg.rowActions(r) : ''}<button class="btn sm" data-edit="${U.esc(r.id)}">Editar</button><button class="btn sm danger-text" data-del="${U.esc(r.id)}">Eliminar</button></div>`
          });
        };
        draw();
        view.querySelector('[data-q]').addEventListener('input', U.debounce(e => { state.q = e.target.value; draw(); }, 150));
        const fsel = view.querySelector('[data-f]');
        if (fsel) fsel.addEventListener('change', e => { state.filter = e.target.value; draw(); });
        view.querySelector('[data-list]').addEventListener('click', e => {
          const ed = e.target.closest('[data-edit]');
          const del = e.target.closest('[data-del]');
          if (ed) mod.edit(DB.get(cfg.col, ed.dataset.edit));
          if (del) mod.del(del.dataset.del);
          if (cfg.onRowClick) cfg.onRowClick(e);
        });
      },
      edit(rec) {
        const fields = typeof cfg.fields === 'function' ? cfg.fields(rec) : cfg.fields;
        UI.modal({
          title: (rec ? 'Editar ' : 'Nuevo ') + cfg.singular,
          body: UI.fields(fields, rec || (cfg.defaults ? cfg.defaults() : {})),
          onSubmit(form) {
            let obj = UI.read(form, fields);
            if (rec) obj.id = rec.id;
            if (cfg.validate) {
              const err = cfg.validate(obj, rec);
              if (err) { UI.toast(err, 'error'); return false; }
            }
            if (cfg.beforeSave) obj = cfg.beforeSave(obj, rec);
            const saved = DB.save(cfg.col, obj);
            L.log(cfg.title, rec ? 'Cambio' : 'Alta', `${cfg.singular[0].toUpperCase() + cfg.singular.slice(1)} "${cfg.label(saved)}" ${rec ? 'modificado' : 'registrado'}`);
            UI.toast(rec ? 'Cambios guardados' : cfg.singular[0].toUpperCase() + cfg.singular.slice(1) + ' registrado');
          }
        });
      },
      del(id) {
        const rec = DB.get(cfg.col, id);
        const blocker = cfg.canDelete ? cfg.canDelete(rec) : null;
        if (blocker) { UI.toast(blocker, 'error'); return; }
        const msg = cfg.confirmText ? cfg.confirmText(rec) : `¿Eliminar <b>${U.esc(cfg.label(rec))}</b>? Esta acción no se puede deshacer.`;
        UI.confirm(msg, () => {
          const detalle = cfg.deleteLog ? cfg.deleteLog(rec) : `${cfg.singular[0].toUpperCase() + cfg.singular.slice(1)} "${cfg.label(rec)}" eliminado`;
          DB.transaction(() => {
            if (cfg.onDelete) cfg.onDelete(rec); else DB.remove(cfg.col, id);
            L.log(cfg.title, 'Baja', detalle);
          });
          UI.toast(cfg.singular[0].toUpperCase() + cfg.singular.slice(1) + ' eliminado');
        });
      },
      exportar() {
        const cols = cfg.exportCols || cfg.columns.map(c => ({ label: c.label, get: r => c.get(r).replace(/<[^>]+>/g, '') }));
        const rows = DB.all(cfg.col).map(r => cols.map(c => c.get(r)));
        EXP.xlsx(cfg.title.toLowerCase(), [{ name: cfg.title, title: cfg.title, headers: cols.map(c => ({ label: c.label, type: c.type })), rows }]);
      }
    };
    return mod;
  }
};
