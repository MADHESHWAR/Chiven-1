import { useEffect, useState, useCallback, useMemo } from 'react';
import { Search } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { useToast } from '../context/ToastContext';
import StatusBadge from '../components/StatusBadge';
import Pagination from '../components/Pagination';
import { formatDate, formatQty, TRANSACTION_LABELS } from '../utils/format';

const PAGE_SIZE = 20;

export default function StockHistoryPage() {
  const { addToast } = useToast();
  const [transactions, setTransactions] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [itemId, setItemId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    apiRequest('/items', { cacheTtlMs: 30000 })
      .then((res) => setItems(res.items || []))
      .catch(() => {});
  }, []);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const txnRes = await apiRequest('/transactions', {
        params: { type, itemId, startDate, endDate, limit: 250 },
        cacheTtlMs: 15000,
      });
      setTransactions(txnRes.transactions || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [type, itemId, startDate, endDate, addToast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter(
      (r) =>
        (r.itemCode || '').toLowerCase().includes(q) ||
        (r.itemName || '').toLowerCase().includes(q) ||
        (r.partyName || '').toLowerCase().includes(q) ||
        (r.referenceNumber || '').toLowerCase().includes(q) ||
        (r.remarks || '').toLowerCase().includes(q) ||
        (r.id || '').toLowerCase().includes(q)
    );
  }, [transactions, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Stock History</h2>
        <p className="text-xs text-slate-500">
          Complete immutable audit trail of all inventory movements, previous balances, and updated balances.
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by ID, item, party, reference, remarks..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={itemId}
          onChange={(e) => {
            setItemId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Items</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.itemCode} — {i.name}
            </option>
          ))}
        </select>
        <select
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Types</option>
          {Object.entries(TRANSACTION_LABELS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
            title="Start Date"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
            title="End Date"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-900 text-white">
              <tr>
                <th className="px-3 py-3 text-left font-semibold">Date</th>
                <th className="px-3 py-3 text-left font-semibold">Transaction ID</th>
                <th className="px-3 py-3 text-left font-semibold">Item Code</th>
                <th className="px-3 py-3 text-left font-semibold">Item Name</th>
                <th className="px-3 py-3 text-left font-semibold">Type</th>
                <th className="px-3 py-3 text-right font-semibold">Quantity</th>
                <th className="px-3 py-3 text-right font-semibold">Previous Stock</th>
                <th className="px-3 py-3 text-right font-semibold">Updated Stock</th>
                <th className="px-3 py-3 text-left font-semibold">Supplier / Customer / Dept</th>
                <th className="px-3 py-3 text-left font-semibold">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-500">Loading history...</td>
                </tr>
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-500">No matching transactions.</td>
                </tr>
              ) : (
                paged.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 whitespace-nowrap">{formatDate(t.date || t.transactionDate)}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">{t.id.slice(0, 10)}</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{t.itemCode}</td>
                    <td className="px-3 py-2.5">{t.itemName}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={t.type} label={TRANSACTION_LABELS[t.type] || t.type} />
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {formatQty(t.quantity)} {t.unit}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-500">{formatQty(t.previousStock)}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-blue-800">{formatQty(t.newStock)}</td>
                    <td className="px-3 py-2.5 text-slate-600">{t.partyName || '-'}</td>
                    <td className="px-3 py-2.5 text-slate-500 max-w-[220px] truncate">{t.remarks || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          totalPages={totalPages}
          total={filtered.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
