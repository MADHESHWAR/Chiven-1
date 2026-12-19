import { formatDate, formatQty, MONTH_NAMES } from './format.js';

function runAutoTable(doc, autoTableModule, options) {
  const fn =
    (typeof autoTableModule.default === 'function' && autoTableModule.default) ||
    (typeof autoTableModule.default?.default === 'function' && autoTableModule.default.default) ||
    (typeof autoTableModule.autoTable === 'function' && autoTableModule.autoTable);
  if (fn) {
    return fn(doc, options);
  }
  if (typeof doc.autoTable === 'function') {
    return doc.autoTable(options);
  }
  throw new Error('jspdf-autotable function could not be resolved.');
}

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

export function sanitizeExcelCell(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  const s = String(val);
  return FORMULA_TRIGGER_RE.test(s) ? `'${s}` : s;
}

export const REGISTER_COLUMNS = [
  { key: 'sNo', label: 'S.No.', width: 8, align: 'center' },
  { key: 'dateStr', label: 'Date', width: 13, align: 'center' },
  { key: 'itemCode', label: 'Item Code', width: 15, align: 'left' },
  { key: 'itemDescription', label: 'Item / Description', width: 32, align: 'left' },
  { key: 'unit', label: 'Unit', width: 9, align: 'center' },
  { key: 'openingStockStr', label: 'Opening Stock', width: 14, align: 'right' },
  { key: 'receivedQtyStr', label: 'Received (Qty)', width: 14, align: 'right' },
  { key: 'issuedQtyStr', label: 'Issued (Qty)', width: 14, align: 'right' },
  { key: 'qualityRejectionQtyStr', label: 'Quality Rejection (Qty)', width: 18, align: 'right' },
  { key: 'returnedMaterialQtyStr', label: 'Returned Material (Qty)', width: 18, align: 'right' },
  { key: 'closingStockStr', label: 'Closing Stock', width: 14, align: 'right' },
  { key: 'remarks', label: 'Remarks', width: 30, align: 'left' },
];

export function formatRegisterRowsForExport(rows = []) {
  return rows.map((r) => ({
    ...r,
    dateStr: formatDate(r.date),
    openingStockStr: formatQty(r.openingStock),
    receivedQtyStr: Number(r.receivedQty) > 0 ? formatQty(r.receivedQty) : '',
    issuedQtyStr: Number(r.issuedQty) > 0 ? formatQty(r.issuedQty) : '',
    qualityRejectionQtyStr: Number(r.qualityRejectionQty) > 0 ? formatQty(r.qualityRejectionQty) : '',
    returnedMaterialQtyStr: Number(r.returnedMaterialQty) > 0 ? formatQty(r.returnedMaterialQty) : '',
    closingStockStr: formatQty(r.closingStock),
  }));
}

function resolveMonthLabel(month) {
  if (!month) return 'All Months';
  const found = MONTH_NAMES.find((m) => String(m.value) === String(month));
  return found ? found.label : String(month);
}

/**
 * Generates an Excel (.xlsx) workbook matching the exact 12-column
 * CHIVEN SPINNING – STOCK MAINTENANCE REGISTER format.
 */
export async function buildRegisterExcelBuffer({
  rows = [],
  year,
  month,
  storeRackNo = 'All',
  companyHeading = {},
  title = 'STOCK MAINTENANCE REGISTER',
}) {
  const companyName = companyHeading.companyName || 'CHIVEN SPINNING';
  const address = companyHeading.address || '';
  const phone = companyHeading.phone || '';
  const email = companyHeading.email || '';

  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = companyName;
  const ws = wb.addWorksheet('Stock Maintenance Register');

  let rowCursor = 1;
  ws.mergeCells(rowCursor, 1, rowCursor, 12);
  ws.getCell(rowCursor, 1).value = companyName;
  ws.getCell(rowCursor, 1).font = { bold: true, size: 13 };
  ws.getCell(rowCursor, 1).alignment = { horizontal: 'center' };
  rowCursor += 1;

  if (address) {
    ws.mergeCells(rowCursor, 1, rowCursor, 12);
    ws.getCell(rowCursor, 1).value = address;
    ws.getCell(rowCursor, 1).font = { size: 10 };
    ws.getCell(rowCursor, 1).alignment = { horizontal: 'center' };
    rowCursor += 1;
  }

  const contactLine = [phone ? `PH: ${phone}` : '', email ? `Email: ${email}` : ''].filter(Boolean).join(' | ');
  if (contactLine) {
    ws.mergeCells(rowCursor, 1, rowCursor, 12);
    ws.getCell(rowCursor, 1).value = contactLine;
    ws.getCell(rowCursor, 1).font = { size: 9.5 };
    ws.getCell(rowCursor, 1).alignment = { horizontal: 'center' };
    rowCursor += 1;
  }

  ws.mergeCells(rowCursor, 1, rowCursor, 12);
  ws.getCell(rowCursor, 1).value = title;
  ws.getCell(rowCursor, 1).font = { bold: true, size: 14 };
  ws.getCell(rowCursor, 1).alignment = { horizontal: 'center' };
  rowCursor += 1;

  ws.mergeCells(rowCursor, 1, rowCursor, 12);
  ws.getCell(rowCursor, 1).value = `Month: ${resolveMonthLabel(month)}     Year: ${year || new Date().getFullYear()}     Store / Rack No.: ${
    storeRackNo || 'All'
  }`;
  ws.getCell(rowCursor, 1).font = { bold: true, size: 10 };
  rowCursor += 2;

  const headerRow = ws.getRow(rowCursor);
  headerRow.height = 28;
  REGISTER_COLUMNS.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.label;
    cell.font = { bold: true, size: 9.5, color: { argb: 'FF000000' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } },
    };
    ws.getColumn(i + 1).width = col.width;
  });

  const formatted = formatRegisterRowsForExport(rows);
  formatted.forEach((r, idx) => {
    const row = ws.getRow(rowCursor + 1 + idx);
    REGISTER_COLUMNS.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      const raw = r[col.key];
      if (['openingStockStr', 'receivedQtyStr', 'issuedQtyStr', 'qualityRejectionQtyStr', 'returnedMaterialQtyStr', 'closingStockStr'].includes(col.key)) {
        const numKey = col.key.replace('Str', '');
        const numVal = Number(r[numKey] || 0);
        cell.value = raw === '' ? '' : numVal;
      } else {
        cell.value = sanitizeExcelCell(raw ?? '');
      }
      cell.alignment = { vertical: 'middle', horizontal: col.align, wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
        left: { style: 'thin', color: { argb: 'FF94A3B8' } },
        right: { style: 'thin', color: { argb: 'FF94A3B8' } },
      };
    });
  });

  const sigRowIdx = rowCursor + 3 + formatted.length;
  ws.getCell(sigRowIdx, 1).value = 'Prepared By: ______________________';
  ws.getCell(sigRowIdx, 5).value = 'Checked By: ______________________';
  ws.getCell(sigRowIdx, 9).value = 'Authorized Signature: ______________________';
  [1, 5, 9].forEach((colIdx) => {
    ws.getCell(sigRowIdx, colIdx).font = { bold: true, size: 10 };
  });

  return wb.xlsx.writeBuffer();
}

export async function exportRegisterExcel(params) {
  const buffer = await buildRegisterExcelBuffer(params);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = params.fileName || `stock-maintenance-register-${params.year || 'all'}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Generates a Landscape A4 PDF closely matching the supplied
 * CHIVEN SPINNING – STOCK MAINTENANCE REGISTER PDF.
 */
export async function buildRegisterPdfDoc({
  rows = [],
  year,
  month,
  storeRackNo = 'All',
  companyHeading = {},
  title = 'STOCK MAINTENANCE REGISTER',
}) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const companyName = companyHeading.companyName || 'CHIVEN SPINNING';
  const address = companyHeading.address || '';
  const phone = companyHeading.phone || '';
  const email = companyHeading.email || '';

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 28;

  let cursorY = 30;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text(companyName, pageWidth / 2, cursorY, { align: 'center' });
  cursorY += 14;

  if (address) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(address, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += 12;
  }

  const contactLine = [phone ? `PH: ${phone}` : '', email ? `Email: ${email}` : ''].filter(Boolean).join(' | ');
  if (contactLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(contactLine, pageWidth / 2, cursorY, { align: 'center' });
    cursorY += 12;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, pageWidth / 2, cursorY + 4, { align: 'center' });
  cursorY += 22;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const metaText = `Month: ${resolveMonthLabel(month)}          Year: ${
    year || new Date().getFullYear()
  }          Store / Rack No.: ${storeRackNo || 'All'}`;
  doc.text(metaText, marginX, cursorY);
  const tableStartY = cursorY + 8;

  const formatted = formatRegisterRowsForExport(rows);
  const bodyRows =
    formatted.length > 0
      ? formatted.map((r) => REGISTER_COLUMNS.map((c) => (r[c.key] !== undefined ? String(r[c.key]) : '')))
      : [['', '', '', 'No records found for selected period', '', '', '', '', '', '', '', '']];

  const colWidths = [28, 54, 58, 118, 32, 52, 52, 48, 66, 66, 52, 'auto'];

  const columnStyles = {};
  REGISTER_COLUMNS.forEach((c, idx) => {
    columnStyles[idx] = {
      cellWidth: colWidths[idx],
      halign: c.align,
    };
  });

  runAutoTable(doc, autoTableModule, {
    startY: tableStartY,
    tableWidth: pageWidth - marginX * 2,
    margin: { left: marginX, right: marginX, top: 30, bottom: 52 },
    head: [REGISTER_COLUMNS.map((c) => c.label)],
    body: bodyRows,
    showHead: 'everyPage',
    theme: 'grid',
    styles: {
      fontSize: 7.8,
      cellPadding: 4,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.6,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [242, 242, 242],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      halign: 'center',
      lineColor: [0, 0, 0],
      lineWidth: 0.7,
    },
    columnStyles,
  });

  // Signature block on final page
  const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY : 140;
  const pageHeight = doc.internal.pageSize.getHeight();
  let sigY = finalY + 34;
  if (sigY > pageHeight - 36) {
    doc.addPage();
    sigY = 54;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 0, 0);
  doc.text('Prepared By: ________________________', marginX, sigY);
  doc.text('Checked By: ________________________', pageWidth / 2 - 90, sigY);
  doc.text('Authorized Signature: ________________________', pageWidth - marginX - 210, sigY);

  // Page numbering footer
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, pageHeight - 16, { align: 'right' });
  }

  return doc;
}

export async function exportRegisterPdf(params) {
  const doc = await buildRegisterPdfDoc(params);
  doc.save(params.fileName || `stock-maintenance-register-${params.year || 'all'}.pdf`);
}

export async function exportReportToExcel({ title, companyName = 'CHIVEN SPINNING', periodLabel = '', columns, rows, fileName }) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = companyName;
  const ws = wb.addWorksheet(title.slice(0, 31));

  ws.mergeCells(1, 1, 1, columns.length);
  ws.getCell(1, 1).value = `${companyName} – ${title}`;
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: 'FF1E3A8A' } };

  ws.mergeCells(2, 1, 2, columns.length);
  ws.getCell(2, 1).value = `${periodLabel} | Generated: ${new Date().toLocaleString()}`;
  ws.getCell(2, 1).font = { size: 10, color: { argb: 'FF475569' } };

  const headerRow = ws.getRow(4);
  headerRow.height = 22;
  columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.label;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.alignment = { vertical: 'middle', horizontal: col.align || 'left' };
    ws.getColumn(i + 1).width = col.width || 16;
  });

  rows.forEach((rowObj, rIdx) => {
    const row = ws.getRow(5 + rIdx);
    columns.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = sanitizeExcelCell(rowObj[col.key] ?? '');
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function exportReportToPdf({ title, companyName = 'CHIVEN SPINNING', periodLabel = '', columns, rows, fileName }) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const generatedAt = new Date().toLocaleString();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(companyName, 40, 36);

  doc.setFontSize(10);
  doc.setTextColor(30, 58, 138);
  doc.text('STOCK MANAGEMENT REPORT', 40, 52);

  doc.setFontSize(11);
  doc.setTextColor(51, 65, 85);
  doc.text(title, 40, 68);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`${periodLabel}   |   Generated: ${generatedAt}`, 40, 82);

  runAutoTable(doc, autoTableModule, {
    startY: 94,
    head: [columns.map((c) => c.label)],
    body: rows.map((r) => columns.map((c) => (r[c.key] !== undefined && r[c.key] !== null ? String(r[c.key]) : '-'))),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didDrawPage: (data) => {
      const pageCount = doc.internal.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        doc.internal.pageSize.getWidth() - 40,
        doc.internal.pageSize.getHeight() - 20,
        { align: 'right' }
      );
    },
  });

  doc.save(fileName);
}
