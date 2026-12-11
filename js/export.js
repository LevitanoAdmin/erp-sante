/*
 * Exportación de reportes a PDF, CSV y XLSX.
 * Un reporte tiene la forma:
 * { title, subtitle, filename, note, headers:[{label,type}], rows:[[valores]], totals:[[label, valor, type]] }
 * type: 'money' | 'num' | 'date' | 'text'
 */
const EXP = {
  fmt(v, type) {
    if (v === null || v === undefined || v === '') return '';
    if (type === 'money') return U.money(v);
    if (type === 'num') return U.num(v);
    if (type === 'date') return U.fdate(v);
    return String(v);
  },

  stamp() {
    const d = new Date();
    return U.ymd(d) + '_' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
  },

  download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  },

  // ---------- CSV ----------
  csv(rep) {
    const q = v => {
      const s = String(v ?? '');
      return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const cfg = DB.config();
    const lines = [];
    lines.push(q(cfg.empresa) + (cfg.rfc ? ',' + q('RFC: ' + cfg.rfc) : ''));
    lines.push(q(rep.title));
    if (rep.subtitle) lines.push(q(rep.subtitle));
    lines.push('');
    lines.push(rep.headers.map(h => q(h.label)).join(','));
    rep.rows.forEach(r => lines.push(r.map((v, i) => {
      const t = rep.headers[i] && rep.headers[i].type;
      if (t === 'money') return (+v || 0).toFixed(2);
      if (t === 'num') return String(U.round2(+v || 0));
      if (t === 'date') return v || '';
      return q(v);
    }).join(',')));
    if (rep.totals && rep.totals.length) {
      lines.push('');
      rep.totals.forEach(([l, v, t]) => lines.push(q(l) + ',' + (t === 'money' || t === 'num' ? (+v || 0).toFixed(2) : q(v))));
    }
    // BOM para que Excel abra bien los acentos
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    EXP.download(blob, (rep.filename || U.slug(rep.title)) + '_' + EXP.stamp() + '.csv');
  },

  // ---------- XLSX ----------
  xlsx(filename, sheets) {
    if (!window.XLSX) { UI.toast('No se cargó la librería de Excel', 'error'); return; }
    const cfg = DB.config();
    const wb = XLSX.utils.book_new();
    const moneyFmt = '"$"#,##0.00';
    sheets.forEach((s, si) => {
      const aoa = [];
      aoa.push([cfg.empresa + (cfg.rfc ? '  |  RFC: ' + cfg.rfc : '')]);
      aoa.push([s.title || '']);
      if (s.subtitle) aoa.push([s.subtitle]);
      aoa.push([]);
      const headerRow = aoa.length;
      aoa.push(s.headers.map(h => h.label));
      s.rows.forEach(r => aoa.push(r.map((v, i) => {
        const t = s.headers[i] && s.headers[i].type;
        if (t === 'money' || t === 'num') return +v || 0;
        if (t === 'date' && v) return U.parse(v);
        return v ?? '';
      })));
      if (s.totals && s.totals.length) {
        aoa.push([]);
        s.totals.forEach(([l, v, t]) => {
          const row = new Array(Math.max(2, s.headers.length)).fill('');
          row[row.length - 2] = l;
          row[row.length - 1] = (t === 'money' || t === 'num') ? +v || 0 : v;
          aoa.push(row);
        });
      }
      if (s.note) { aoa.push([]); aoa.push([s.note]); }
      const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
      // Formatos de número y fecha
      const range = XLSX.utils.decode_range(ws['!ref']);
      for (let R = headerRow + 1; R <= range.e.r; R++) {
        for (let C = 0; C <= range.e.c; C++) {
          const cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
          if (!cell) continue;
          const isTotals = R > headerRow + s.rows.length;
          const t = isTotals
            ? (C === range.e.c || C === Math.max(2, s.headers.length) - 1 ? 'money' : null)
            : (s.headers[C] && s.headers[C].type);
          if (cell.t === 'n' && t === 'money') cell.z = moneyFmt;
          if (cell.t === 'n' && t === 'num') cell.z = '#,##0.##';
          if (cell.t === 'd') cell.z = 'dd/mm/yyyy';
        }
      }
      ws['!cols'] = s.headers.map((h, i) => {
        const maxLen = Math.max(h.label.length, ...s.rows.slice(0, 200).map(r => String(EXP.fmt(r[i], h.type)).length));
        return { wch: Math.min(48, Math.max(10, maxLen + 2)) };
      });
      const name = String(s.name || 'Hoja' + (si + 1)).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
      XLSX.utils.book_append_sheet(wb, ws, name);
    });
    XLSX.writeFile(wb, U.slug(filename) + '_' + EXP.stamp() + '.xlsx');
  },

  // ---------- PDF ----------
  pdf(rep) {
    if (!window.jspdf) { UI.toast('No se cargó la librería de PDF', 'error'); return; }
    const { jsPDF } = window.jspdf;
    const cfg = DB.config();
    const landscape = rep.headers.length > 6;
    const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'letter' });
    const W = doc.internal.pageSize.getWidth();
    const M = 40;
    const teal = [13, 118, 128];

    // Encabezado de empresa
    doc.setFillColor(...teal);
    doc.rect(0, 0, W, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(26, 24, 23);
    doc.text(cfg.empresa || 'Mi Empresa', M, 40);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100);
    const info = [cfg.rfc && 'RFC: ' + cfg.rfc, cfg.direccion, [cfg.telefono, cfg.email].filter(Boolean).join('  |  ')].filter(Boolean);
    info.forEach((t, i) => doc.text(String(t), M, 54 + i * 12));
    doc.text('Generado: ' + new Date().toLocaleString('es-MX'), W - M, 40, { align: 'right' });
    if (rep.folio) doc.text('Folio: ' + rep.folio, W - M, 52, { align: 'right' });

    let y = 64 + info.length * 12;
    doc.setDrawColor(220);
    doc.line(M, y, W - M, y);
    y += 24;

    // Título
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(26, 24, 23);
    doc.text(rep.title, M, y);
    y += 16;
    if (rep.subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(90);
      doc.text(rep.subtitle, M, y);
      y += 14;
    }

    // Texto de constancia
    if (rep.note) {
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(30);
      const lines = doc.splitTextToSize(rep.note, W - M * 2);
      doc.text(lines, M, y + 4);
      y += lines.length * 13 + 10;
    }

    const right = {};
    rep.headers.forEach((h, i) => { if (h.type === 'money' || h.type === 'num') right[i] = { halign: 'right' }; });

    doc.autoTable({
      startY: y + 4,
      head: [rep.headers.map(h => h.label)],
      body: rep.rows.map(r => r.map((v, i) => EXP.fmt(v, rep.headers[i] && rep.headers[i].type))),
      margin: { left: M, right: M },
      styles: { fontSize: 9, cellPadding: 5, textColor: [30, 30, 30] },
      headStyles: { fillColor: teal, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 246, 243] },
      columnStyles: right
    });

    let fy = doc.lastAutoTable.finalY + 16;
    if (rep.totals && rep.totals.length) {
      doc.setFontSize(10);
      rep.totals.forEach(([l, v, t], i) => {
        if (fy > doc.internal.pageSize.getHeight() - 60) { doc.addPage(); fy = 50; }
        const last = i === rep.totals.length - 1;
        doc.setFont('helvetica', last ? 'bold' : 'normal');
        doc.text(String(l), W - M - 140, fy, { align: 'right' });
        doc.text(EXP.fmt(v, t), W - M, fy, { align: 'right' });
        fy += 15;
      });
    }

    if (rep.signature) {
      fy += 50;
      if (fy > doc.internal.pageSize.getHeight() - 80) { doc.addPage(); fy = 120; }
      doc.setDrawColor(120);
      doc.line(W / 2 - 110, fy, W / 2 + 110, fy);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(cfg.responsable || 'Nombre y firma', W / 2, fy + 14, { align: 'center' });
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(cfg.empresa || '', W / 2, fy + 27, { align: 'center' });
    }

    // Pie de página
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(140);
      const H = doc.internal.pageSize.getHeight();
      doc.text(`${cfg.empresa || ''} - ${rep.title}`, M, H - 20);
      doc.text(`Página ${i} de ${pages}`, W - M, H - 20, { align: 'right' });
    }

    doc.save((rep.filename || U.slug(rep.title)) + '_' + EXP.stamp() + '.pdf');
  },

  report(rep, format) {
    try {
      if (format === 'pdf') EXP.pdf(rep);
      else if (format === 'csv') EXP.csv(rep);
      else EXP.xlsx(rep.filename || rep.title, [{ name: rep.sheetName || 'Reporte', ...rep }]);
      UI.toast('Archivo ' + format.toUpperCase() + ' generado');
    } catch (e) {
      console.error(e);
      UI.toast('Error al generar el archivo: ' + e.message, 'error');
    }
  }
};
