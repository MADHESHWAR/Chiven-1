import { useEffect, useState, useCallback } from 'react';
import { ShoppingCart } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { useToast } from '../context/ToastContext';
import ConfirmModal from '../components/ConfirmModal';
import StatusBadge from '../components/StatusBadge';
import { createIdempotencyKey, formatCurrency, formatDate, formatQty, todayInputDate } from '../utils/format';

export default function PurchasesPage() {
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [recentPurchases, setRecentPurchases] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    transactionDate: todayInputDate(),
    itemId: '',
    quantity: '',
    unitPrice: '',
    supplierName: '',
    invoiceNumber: '',
    remarks: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [itemsRes, txnRes] = await Promise.all([
        apiRequest('/items', { cacheTtlMs: 30000 }),
        apiRequest('/transactions', { params: { type: 'PURCHASE', limit: 15 }, cacheTtlMs: 15000 }),
      ]);
      setItems(itemsRes.items || []);
      setRecentPurchases((txnRes.transactions || []).slice(0, 15));
    } catch (err) {
      addToast(err.message, 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedItem = items.find((i) => i.id === form.itemId);
  const qtyNum = Number(form.quantity || 0);
  const priceNum = form.unitPrice !== '' ? Number(form.unitPrice) : null;
  const totalAmount = priceNum !== null && !Number.isNaN(priceNum) ? qtyNum * priceNum : null;

  const handleReview = (e) => {
    e.preventDefault();
    if (!selectedItem) return addToast('Please select an item.', 'error');
    if (qtyNum <= 0) return addToast('Quantity must be greater than zero.', 'error');

    const prev = Number(selectedItem.currentStock || 0);
    setConfirmState({
      payload: {
        ...form,
        idempotencyKey: createIdempotencyKey('PUR'),
      },
      details: [
        { label: 'Item', value: `${selectedItem.itemCode} — ${selectedItem.name}` },
        { label: 'Current Stock', value: `${formatQty(prev)} ${selectedItem.unit}` },
        { label: 'Purchase Qty (+)', value: `${formatQty(qtyNum)} ${selectedItem.unit}` },
        { label: 'Updated Stock', value: `${formatQty(prev + qtyNum)} ${selectedItem.unit}` },
        ...(totalAmount !== null ? [{ label: 'Total Amount', value: formatCurrency(totalAmount) }] : []),
      ],
    });
  };

  const handleConfirm = async () => {
    if (!confirmState) return;
    setSubmitting(true);
    try {
      const res = await apiRequest('/transactions/purchase', {
        method: 'POST',
        body: confirmState.payload,
      });
      addToast(`Purchase recorded. Updated stock: ${formatQty(res.updatedStock)} ${selectedItem?.unit || ''}`);
      setConfirmState(null);
      setForm({
        transactionDate: todayInputDate(),
        itemId: '',
        quantity: '',
        unitPrice: '',
        supplierName: '',
        invoiceNumber: '',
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
        <h2 className="text-xl font-bold text-slate-900">Purchases</h2>
        <p className="text-xs text-slate-500">
          Record supplier purchases. Stock balances increase automatically and atomically in Firestore.
        </p>
      </div>

      <form onSubmit={handleReview} className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4 text-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <ShoppingCart className="w-5 h-5 text-blue-700" />
          <h3 className="text-base font-bold text-slate-900">Record Stock Purchase</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Purchase Date *</label>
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
              onChange={(e) => setForm({ ...form, itemId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="">-- Select Inventory Item --</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.itemCode} — {i.name} ({i.unit}) [Stock: {formatQty(i.currentStock)}]
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Quantity {selectedItem ? `(${selectedItem.unit})` : ''} *
            </label>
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Price (Optional)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.unitPrice}
              onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
              placeholder="0.00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Total Amount (Calculated)</label>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-900">
              {totalAmount !== null ? formatCurrency(totalAmount) : '-'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier Name (Optional)</label>
            <input
              value={form.supplierName}
              onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Number (Optional)</label>
            <input
              value={form.invoiceNumber}
              onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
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
            className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 shadow-sm"
          >
            Review &amp; Save Purchase
          </button>
        </div>
      </form>

      {/* Recent Purchases Table */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">Recent Purchases</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Date</th>
                <th className="px-4 py-3 text-left font-semibold">Item</th>
                <th className="px-4 py-3 text-right font-semibold">Qty</th>
                <th className="px-4 py-3 text-right font-semibold">Total Amount</th>
                <th className="px-4 py-3 text-right font-semibold">Prev → New Stock</th>
                <th className="px-4 py-3 text-left font-semibold">Supplier / Invoice</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentPurchases.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(t.transactionDate)}</td>
                  <td className="px-4 py-2.5">
                    <span className="font-semibold">{t.itemCode}</span> — {t.itemName}
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                    +{formatQty(t.quantity)} {t.unit}
                  </td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(t.totalAmount)}</td>
                  <td className="px-4 py-2.5 text-right">
                    {formatQty(t.previousStock)} → <strong>{formatQty(t.newStock)}</strong>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {[t.partyName, t.referenceNumber].filter(Boolean).join(' | ') || '-'}
                  </td>
                </tr>
              ))}
              {recentPurchases.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No purchases recorded yet.
                  </td>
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
        title="Confirm Stock Purchase"
        message="This will atomically add the purchased quantity to Current Stock and record a PURCHASE ledger entry."
        details={confirmState?.details || []}
        loading={submitting}
      />
    </div>
  );
}
