import { useEffect, useState, useCallback } from 'react';
import { FileText, FileSpreadsheet, Printer, RefreshCw, Info } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { useToast } from '../context/ToastContext';
import { CATEGORIES, MONTH_NAMES, formatDate, formatQty } from '../utils/format';
import { exportRegisterExcel, exportRegisterPdf } from '../utils/exporters';

export default function StockMaintenanceRegisterPage() {
  const { addToast } = useToast();
  const now = new Date();

  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [storeRackNo, setStoreRackNo] = useState('');
  const [itemCode, setItemCode] = useState('');
  const [category, setCategory] = useState('');
  const [includeZeroMovement, setIncludeZeroMovement] = useState(true);

  const [rows, setRows] = useState([]);
  const [storeRacks, setStoreRacks] = useState([]);
  const [companyHeading, setCompanyHeading] = useState({
    companyName: 'CHIVEN SPINNING',
    address: '',
    phone: '',
    email: '',
  });
  const [loading, setLoading] = useState(true);

  const loadRegister = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/reports/register', {
        params: {
          year,
          month,
          storeRackNo,
          itemCode,
          category,
          includeZeroMovement: includeZeroMovement ? 'true' : 'false',
        },
      });
      setRows(res.rows || []);
      setStoreRacks(res.storeRacks || []);
      if (res.companyHeading) setCompanyHeading(res.companyHeading);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [year, month, storeRackNo, itemCode, category, includeZeroMovement, addToast]);

  useEffect(() => {
    loadRegister();
  }, [loadRegister]);

  const selectedMonthLabel =
    MONTH_NAMES.find((m) => String(m.value) === String(month))?.label || 'All Months';

  const handleExportPdf = async () => {
    await exportRegisterPdf({
      rows,
      year,
      month,
      storeRackNo: storeRackNo || 'All',
      companyHeading,
      fileName: `stock-maintenance-register-${year}-${month || 'all'}.pdf`,
    });
    addToast('Stock Maintenance Register PDF downloaded.');
  };

  const handleExportExcel = async () => {
    await exportRegisterExcel({
      rows,
      year,
      month,
      storeRackNo: storeRackNo || 'All',
      companyHeading,
      fileName: `stock-maintenance-register-${year}-${month || 'all'}.xlsx`,
    });
    addToast('Stock Maintenance Register Excel downloaded.');
  };

  return (
    <div className="space-y-5">
      {/* Controls Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Stock Maintenance Register</h2>
          <p className="text-xs text-slate-500">
            Reconstructs period Opening and Closing balances chronologically from immutable ledger transactions.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={loadRegister}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
          <button
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 shadow-sm"
          >
            <FileText className="w-4 h-4" /> Export PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end text-xs">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Month</label>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {MONTH_NAMES.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Year</label>
          <input
            type="number"
            min="2020"
            max="2100"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Store / Rack No.</label>
          <select
            value={storeRackNo}
            onChange={(e) => setStoreRackNo(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">All Store / Racks</option>
            {storeRacks.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Item Code (Optional)</label>
          <input
            value={itemCode}
            onChange={(e) => setItemCode(e.target.value)}
            placeholder="Filter code..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Category (Optional)</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <label className="inline-flex items-center gap-2 font-medium text-slate-700 pb-2 cursor-pointer">
          <input
            type="checkbox"
            checked={includeZeroMovement}
            onChange={(e) => setIncludeZeroMovement(e.target.checked)}
          />
          Include zero-movement items
        </label>
      </div>

      {/* Accounting note */}
      <div className="flex items-start gap-2 rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" />
        <span>
          Formula: <strong>Closing Stock = Opening Stock + Received - Issued - Quality Rejection + Accepted Returned Material</strong>.
          Supplier returns are recorded under <em>Issued (Qty)</em> with <code>[Supplier Return]</code> in Remarks; pending or rejected returns never inflate Available Stock.
        </span>
      </div>

      {/* Official Register Sheet Preview */}
      <div className="rounded-xl bg-white border border-slate-300 p-6 shadow-sm space-y-4">
        <div className="text-center space-y-0.5">
          <div className="text-base font-bold text-slate-900 tracking-wide">
            {companyHeading.companyName || 'CHIVEN SPINNING'}
          </div>
          {companyHeading.address && <div className="text-xs text-slate-700">{companyHeading.address}</div>}
          {(companyHeading.phone || companyHeading.email) && (
            <div className="text-xs text-slate-600">
              {[companyHeading.phone ? `PH: ${companyHeading.phone}` : '', companyHeading.email ? `Email: ${companyHeading.email}` : '']
                .filter(Boolean)
                .join(' | ')}
            </div>
          )}
          <div className="pt-2 text-lg font-extrabold text-slate-900 tracking-wider">
            STOCK MAINTENANCE REGISTER
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-xs font-semibold text-slate-800 border-b border-slate-200 pb-2">
          <div>
            Month: <span className="underline decoration-slate-400 underline-offset-4 px-2">{selectedMonthLabel}</span>
          </div>
          <div>
            Year: <span className="underline decoration-slate-400 underline-offset-4 px-2">{year}</span>
          </div>
          <div>
            Store / Rack No.:{' '}
            <span className="underline decoration-slate-400 underline-offset-4 px-2">{storeRackNo || 'All'}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse border border-slate-800 text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2.5 py-2 text-center font-bold">S.No.</th>
                <th className="border border-slate-800 px-2.5 py-2 text-center font-bold">Date</th>
                <th className="border border-slate-800 px-2.5 py-2 text-left font-bold">Item Code</th>
                <th className="border border-slate-800 px-2.5 py-2 text-left font-bold">Item / Description</th>
                <th className="border border-slate-800 px-2.5 py-2 text-center font-bold">Unit</th>
                <th className="border border-slate-800 px-2.5 py-2 text-right font-bold">Opening Stock</th>
                <th className="border border-slate-800 px-2.5 py-2 text-right font-bold">Received (Qty)</th>
                <th className="border border-slate-800 px-2.5 py-2 text-right font-bold">Issued (Qty)</th>
                <th className="border border-slate-800 px-2.5 py-2 text-right font-bold">Quality Rejection (Qty)</th>
                <th className="border border-slate-800 px-2.5 py-2 text-right font-bold">Returned Material (Qty)</th>
                <th className="border border-slate-800 px-2.5 py-2 text-right font-bold">Closing Stock</th>
                <th className="border border-slate-800 px-2.5 py-2 text-left font-bold">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={12} className="border border-slate-800 px-4 py-10 text-center text-slate-500">
                    Reconstructing register from ledger...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="border border-slate-800 px-4 py-10 text-center text-slate-500">
                    No register rows for the selected filters.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="border border-slate-800 px-2.5 py-2 text-center">{r.sNo}</td>
                    <td className="border border-slate-800 px-2.5 py-2 text-center whitespace-nowrap">
                      {formatDate(r.date)}
                    </td>
                    <td className="border border-slate-800 px-2.5 py-2 font-semibold whitespace-nowrap">
                      {r.itemCode}
                    </td>
                    <td className="border border-slate-800 px-2.5 py-2">{r.itemDescription}</td>
                    <td className="border border-slate-800 px-2.5 py-2 text-center">{r.unit}</td>
                    <td className="border border-slate-800 px-2.5 py-2 text-right">{formatQty(r.openingStock)}</td>
                    <td className="border border-slate-800 px-2.5 py-2 text-right text-emerald-800 font-medium">
                      {Number(r.receivedQty) > 0 ? formatQty(r.receivedQty) : ''}
                    </td>
                    <td className="border border-slate-800 px-2.5 py-2 text-right text-blue-800 font-medium">
                      {Number(r.issuedQty) > 0 ? formatQty(r.issuedQty) : ''}
                    </td>
                    <td className="border border-slate-800 px-2.5 py-2 text-right text-red-700 font-medium">
                      {Number(r.qualityRejectionQty) > 0 ? formatQty(r.qualityRejectionQty) : ''}
                    </td>
                    <td className="border border-slate-800 px-2.5 py-2 text-right text-teal-800 font-medium">
                      {Number(r.returnedMaterialQty) > 0 ? formatQty(r.returnedMaterialQty) : ''}
                    </td>
                    <td className="border border-slate-800 px-2.5 py-2 text-right font-bold">
                      {formatQty(r.closingStock)}
                    </td>
                    <td className="border border-slate-800 px-2.5 py-2 text-slate-700">{r.remarks}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pt-6 flex flex-wrap items-center justify-between gap-4 text-xs font-semibold text-slate-800">
          <div>Prepared By: ________________________</div>
          <div>Checked By: ________________________</div>
          <div>Authorized Signature: ________________________</div>
        </div>
      </div>
    </div>
  );
}
