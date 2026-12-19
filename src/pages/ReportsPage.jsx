import { useEffect, useState, useCallback } from 'react';
import { FileSpreadsheet, FileText, RefreshCw } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { MONTH_NAMES, formatCurrency, formatDate, formatQty, todayInputDate, TRANSACTION_LABELS } from '../utils/format';
import {
  REGISTER_COLUMNS,
  exportRegisterExcel,
  exportRegisterPdf,
  exportReportToExcel,
  exportReportToPdf,
  formatRegisterRowsForExport,
} from '../utils/exporters';

const REPORTS = [
  { id: 'monthly-register', label: '1. Monthly Stock Maintenance Register' },
  { id: 'yearly-register', label: '2. Yearly Stock Maintenance Register' },
  { id: 'item-wise-ledger', label: '3. Item-wise Stock Ledger' },
  { id: 'received', label: '4. Received Stock Report' },
  { id: 'issued', label: '5. Issued Stock Report' },
  { id: 'quality-rejection', label: '6. Quality Rejection Report' },
  { id: 'returned-material', label: '7. Returned Material Report' },
  { id: 'supplier-return', label: '8. Supplier Return Report' },
  { id: 'current-stock', label: '9. Current Stock Report' },
  { id: 'low-stock', label: '10. Low Stock Report' },
];

export default function ReportsPage() {
  const { companySettings } = useAuth();
  const { addToast } = useToast();
  const now = new Date();

  const [reportType, setReportType] = useState('monthly-register');
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [storeRackNo, setStoreRackNo] = useState('');
  const [startDate, setStartDate] = useState(
    new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(todayInputDate());
  const [itemId, setItemId] = useState('');

  const [items, setItems] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiRequest('/items', { cacheTtlMs: 30000 }).then((d) => setItems(d.items || [])).catch(() => {});
  }, []);

  const isRegisterReport = reportType === 'monthly-register' || reportType === 'yearly-register';
  const isItemReport = reportType === 'current-stock' || reportType === 'low-stock';

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = { reportType };
      if (isRegisterReport) {
        params.year = year;
        if (reportType === 'monthly-register') params.month = month;
        if (storeRackNo) params.storeRackNo = storeRackNo;
      } else if (!isItemReport) {
        params.startDate = startDate;
        params.endDate = endDate;
        if (reportType === 'item-wise-ledger' && itemId) params.itemId = itemId;
      }
      const res = await apiRequest('/reports/summary', { params });
      setRows(res.rows || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [reportType, year, month, storeRackNo, startDate, endDate, itemId, isRegisterReport, isItemReport, addToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const distinctRacks = Array.from(new Set(items.map((i) => (i.storeRackNo || '').trim()).filter(Boolean))).sort();

  const companyHeading = {
    companyName: companySettings?.registerCompanyName || companySettings?.companyName || 'CHIVEN SPINNING',
    address: companySettings?.registerAddress || '',
    phone: companySettings?.registerPhone || '',
    email: companySettings?.registerEmail || '',
  };

  const columns = isRegisterReport
    ? REGISTER_COLUMNS
    : isItemReport
    ? [
        { key: 'itemCode', label: 'Item Code', width: 16 },
        { key: 'name', label: 'Item Name', width: 26 },
        { key: 'category', label: 'Category', width: 16 },
        { key: 'storeRackNo', label: 'Store / Rack', width: 15 },
        { key: 'unit', label: 'Unit', width: 10 },
        { key: 'openingStock', label: 'Opening', width: 13 },
        { key: 'currentStock', label: 'Current Stock', width: 14 },
        { key: 'lowStockLimit', label: 'Min Level', width: 13 },
        { key: 'remarks', label: 'Remarks', width: 24 },
      ]
    : [
        { key: 'dateFormatted', label: 'Date', width: 13 },
        { key: 'itemCode', label: 'Item Code', width: 15 },
        { key: 'itemName', label: 'Item Name', width: 22 },
        { key: 'typeLabel', label: 'Type', width: 18 },
        { key: 'quantityFormatted', label: 'Quantity', width: 13 },
        { key: 'previousStock', label: 'Previous', width: 13 },
        { key: 'newStock', label: 'Updated', width: 13 },
        { key: 'totalAmountFormatted', label: 'Total Amount', width: 14 },
        { key: 'partyName', label: 'Party / Dept', width: 20 },
        { key: 'remarks', label: 'Remarks', width: 24 },
      ];

  const displayRows = isRegisterReport
    ? formatRegisterRowsForExport(rows)
    : isItemReport
    ? rows
    : rows.map((r) => ({
        ...r,
        dateFormatted: formatDate(r.date || r.transactionDate),
        typeLabel: TRANSACTION_LABELS[r.transactionType || r.type] || r.type,
        quantityFormatted: `${formatQty(r.quantity)} ${r.unit || ''}`,
        totalAmountFormatted: formatCurrency(r.totalAmount),
      }));

  const currentTitle = REPORTS.find((r) => r.id === reportType)?.label.replace(/^\d+\.\s*/, '') || 'Report';
  const periodLabel = isRegisterReport
    ? `${reportType === 'monthly-register' ? `Month: ${month} | ` : ''}Year: ${year}`
    : isItemReport
    ? `As on ${formatDate(new Date())}`
    : `Period: ${startDate} to ${endDate}`;

  const handleExcel = async () => {
    if (isRegisterReport) {
      await exportRegisterExcel({
        rows,
        year,
        month: reportType === 'monthly-register' ? month : null,
        storeRackNo: storeRackNo || 'All',
        companyHeading,
        fileName: `chiven-${reportType}-${year}.xlsx`,
      });
    } else {
      await exportReportToExcel({
        title: currentTitle,
        companyName: companySettings?.companyName || 'CHIVEN SPINNING',
        periodLabel,
        columns,
        rows: displayRows,
        fileName: `chiven-${reportType}-report.xlsx`,
      });
    }
    addToast('Excel report downloaded.');
  };

  const handlePdf = async () => {
    if (isRegisterReport) {
      await exportRegisterPdf({
        rows,
        year,
        month: reportType === 'monthly-register' ? month : null,
        storeRackNo: storeRackNo || 'All',
        companyHeading,
        fileName: `chiven-${reportType}-${year}.pdf`,
      });
    } else {
      await exportReportToPdf({
        title: currentTitle,
        companyName: companySettings?.companyName || 'CHIVEN SPINNING',
        periodLabel,
        columns,
        rows: displayRows,
        fileName: `chiven-${reportType}-report.pdf`,
      });
    }
    addToast('PDF report downloaded.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Reports &amp; Exports</h2>
          <p className="text-xs text-slate-500">
            Generate all 10 operational and statutory register reports in PDF and Excel (.xlsx).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={loadReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <button
            onClick={handleExcel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
          <button
            onClick={handlePdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 shadow-sm"
          >
            <FileText className="w-4 h-4" /> Export PDF
          </button>
        </div>
      </div>

      {/* 10 Report Buttons */}
      <div className="flex flex-wrap gap-2">
        {REPORTS.map((r) => (
          <button
            key={r.id}
            onClick={() => setReportType(r.id)}
            className={`rounded-lg px-3 py-2 text-xs font-semibold border ${
              reportType === r.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      {isRegisterReport ? (
        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm flex flex-wrap gap-4 items-end text-xs">
          {reportType === 'monthly-register' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Month</label>
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {MONTH_NAMES.filter((m) => m.value !== '').map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Year</label>
            <input
              type="number"
              min="2020"
              max="2100"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm w-28"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Store / Rack No.</label>
            <select
              value={storeRackNo}
              onChange={(e) => setStoreRackNo(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">All Store / Racks</option>
              {distinctRacks.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
        </div>
      ) : !isItemReport ? (
        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm flex flex-wrap gap-4 items-end text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {reportType === 'item-wise-ledger' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Item Filter</label>
              <select
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">All Items</option>
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.itemCode} — {i.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      ) : null}

      {/* Table Preview */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex justify-between items-center text-xs">
          <div>
            <span className="font-bold text-slate-900">{currentTitle}</span>
            <span className="ml-3 text-slate-500">{periodLabel}</span>
          </div>
          <span className="text-slate-500">{displayRows.length} row(s)</span>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading report...</div>
          ) : (
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-900 text-white">
                <tr>
                  {columns.map((c) => (
                    <th key={c.key} className="px-3 py-2.5 text-left font-semibold whitespace-nowrap">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayRows.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-500">
                      No data found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  displayRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      {columns.map((c) => (
                        <td key={c.key} className="px-3 py-2">
                          {row[c.key] !== undefined && row[c.key] !== null && row[c.key] !== '' ? String(row[c.key]) : '-'}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
