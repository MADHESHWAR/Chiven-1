import { useEffect, useState, useCallback } from 'react';
import { ShieldAlert, History } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { useToast } from '../context/ToastContext';
import ConfirmModal from '../components/ConfirmModal';
import StatusBadge from '../components/StatusBadge';
import { createIdempotencyKey, formatDate, formatQty, todayInputDate } from '../utils/format';

export default function QualityRejectionPage() {
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [rejectionHistory, setRejectionHistory] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    transactionDate: todayInputDate(),
    itemId: '',
    quantity: '',
    referenceTransactionId: '',
    deductFromAvailable: true,
    reason: '',
    remarks: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [itemsRes, recRes, rejRes] = await Promise.all([
        apiRequest('/items', { cacheTtlMs: 30000 }),
        apiRequest('/transactions', { params: { type: 'PURCHASE', limit: 100 }, cacheTtlMs: 15000 }),
        apiRequest('/reports/summary', { params: { reportType: 'quality-rejection' }, cacheTtlMs: 15000 }),
      ]);
      setItems(itemsRes.items || []);
      setReceipts(recRes.transactions || []);
      setRejectionHistory(rejRes.rows || []);
    } catch (err) {
      addToast(err.message, 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedItem = items.find((i) => i.id === form.itemId);
  const itemReceipts = receipts.filter((r) => r.itemId === form.itemId);

  const handleReview = (e) => {
    e.preventDefault();
    if (!selectedItem) return addToast('Please select an item.', 'error');
    const qty = Number(form.quantity || 0);
    const avail = Number(selectedItem.currentStock || 0);
    if (qty <= 0) return addToast('Rejection quantity must be greater than zero.', 'error');
    if (!form.reason.trim()) return addToast('Rejection reason is required.', 'error');
    if (form.deductFromAvailable && qty > avail) {
      return addToast(`Insufficient available stock (${formatQty(avail)} ${selectedItem.unit}).`, 'error');
    }

    setConfirmState({
      payload: {
        ...form,
        idempotencyKey: createIdempotencyKey('QREJ'),
      },
      details: [
        { label: 'Item', value: `${selectedItem.itemCode} — ${selectedItem.name}` },
        { label: 'Rejected Qty', value: `${formatQty(qty)} ${selectedItem.unit}` },
        {
          label: 'Impact on Available Stock',
          value: form.deductFromAvailable
            ? `Deducts ${formatQty(qty)} (${formatQty(avail)} → ${formatQty(avail - qty)})`
            : 'No deduction (pre-stock rejection)',
        },
        { label: 'Reason', value: form.reason },
      ],
    });
  };

  const handleConfirm = async () => {
    if (!confirmState) return;
    setSubmitting(true);
    try {
      await apiRequest('/transactions/quality-rejection', {
        method: 'POST',
        body: confirmState.payload,
      });
      addToast('Quality rejection recorded.');
      setConfirmState(null);
      setForm({
        transactionDate: todayInputDate(),
        itemId: '',
        quantity: '',
        referenceTransactionId: '',
        deductFromAvailable: true,
        reason: '',
        remarks: '',
      });
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Quality Rejection</h2>
        <p className="text-xs text-slate-500">
          Record quality rejections with reason and optional receipt link. Prevents double-rejection or double-deduction.
        </p>
      </div>

      <form onSubmit={handleReview} className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4 text-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
          <ShieldAlert className="w-5 h-5 text-red-600" />
          <h3 className="text-base font-bold text-slate-900">Record Quality Rejection</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
            <input
              type="date"
              required
              value={form.transactionDate}
              onChange={(e) => setForm({ ...form, transactionDate: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Item *</label>
            <select
              required
              value={form.itemId}
              onChange={(e) => setForm({ ...form, itemId: e.target.value, referenceTransactionId: '' })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="">-- Select Item --</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.itemCode} — {i.name} ({i.unit}) [Avail: {formatQty(i.currentStock)}]
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Rejected Quantity *</label>
            <input
              type="number"
              step="0.0001"
              min="0.0001"
              required
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Linked Receipt / Purchase (Optional — prevents double rejection)
            </label>
            <select
              value={form.referenceTransactionId}
              onChange={(e) => setForm({ ...form, referenceTransactionId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="">-- Optional: Link to a receipt transaction --</option>
              {itemReceipts.map((r) => {
                const rem = Number(r.quantity) - Number(r.rejectedQuantityTotal || 0);
                return (
                  <option key={r.id} value={r.id} disabled={rem <= 0}>
                    {formatDate(r.date || r.transactionDate)} | Qty: {r.quantity} {r.unit} | Remaining unrejected: {rem} |{' '}
                    {r.referenceNumber || r.partyName || r.id.slice(0, 8)}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs font-medium text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={form.deductFromAvailable}
            onChange={(e) => setForm({ ...form, deductFromAvailable: e.target.checked })}
          />
          This quantity was previously included in Available Stock (deduct from Available Stock)
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Rejection Reason *</label>
            <input
              required
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Defective count, moisture damage, torn cones..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Additional Remarks</label>
            <input
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-lg bg-red-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-red-700 shadow-sm"
          >
            Review &amp; Record Rejection
          </button>
        </div>
      </form>

      {/* Rejection History */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-4 border-b border-slate-200">
          <History className="w-4 h-4 text-red-600" />
          <h3 className="text-sm font-bold text-slate-900">Quality Rejection History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Item</th>
                <th className="px-4 py-3 text-left">Type</th>
                <th className="px-4 py-3 text-right">Rejected Qty</th>
                <th className="px-4 py-3 text-right">Prev → New Stock</th>
                <th className="px-4 py-3 text-left">Reason / Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rejectionHistory.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(t.date || t.transactionDate)}</td>
                  <td className="px-4 py-2.5 font-semibold">{t.itemCode} — {t.itemName}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={t.type} /></td>
                  <td className="px-4 py-2.5 text-right font-bold text-red-700">
                    {formatQty(t.quantity)} {t.unit}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {formatQty(t.previousStock)} → {formatQty(t.newStock)}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{t.remarks || '-'}</td>
                </tr>
              ))}
              {rejectionHistory.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">No quality rejections recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={handleConfirm}
        title="Confirm Quality Rejection"
        confirmVariant="danger"
        message="This will record an immutable Quality Rejection entry in the stock ledger."
        details={confirmState?.details || []}
        loading={submitting}
      />
    </div>
  );
}
