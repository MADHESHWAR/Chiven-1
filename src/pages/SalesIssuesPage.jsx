import { useEffect, useState, useCallback } from 'react';
import { ArrowUpRight, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { useToast } from '../context/ToastContext';
import ConfirmModal from '../components/ConfirmModal';
import { createIdempotencyKey, formatCurrency, formatQty, todayInputDate } from '../utils/format';

export default function SalesIssuesPage() {
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [tab, setTab] = useState('SALE_ISSUE'); // 'SALE_ISSUE' | 'RETURN' | 'ADJUSTMENT'
  const [confirmState, setConfirmState] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [saleIssueForm, setSaleIssueForm] = useState({
    transactionDate: todayInputDate(),
    txType: 'SALE', // 'SALE' | 'ISSUE'
    itemId: '',
    quantity: '',
    unitPrice: '',
    partyName: '',
    referenceNumber: '',
    remarks: '',
  });

  const [returnForm, setReturnForm] = useState({
    transactionDate: todayInputDate(),
    type: 'CUSTOMER_RETURN', // 'CUSTOMER_RETURN' | 'PURCHASE_RETURN'
    itemId: '',
    quantity: '',
    partyName: '',
    referenceNumber: '',
    usableConfirmed: false,
    remarks: '',
  });

  const [adjForm, setAdjForm] = useState({
    transactionDate: todayInputDate(),
    type: 'ADJUSTMENT_OUT', // 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT'
    itemId: '',
    quantity: '',
    referenceNumber: '',
    remarks: '',
  });

  const loadItems = useCallback(async () => {
    try {
      const res = await apiRequest('/items', { cacheTtlMs: 30000 });
      setItems(res.items || []);
    } catch (err) {
      addToast(err.message, 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const saleItem = items.find((i) => i.id === saleIssueForm.itemId);
  const returnItem = items.find((i) => i.id === returnForm.itemId);
  const adjItem = items.find((i) => i.id === adjForm.itemId);

  const handleSaleIssueReview = (e) => {
    e.preventDefault();
    if (!saleItem) return addToast('Please select an item.', 'error');
    const qty = Number(saleIssueForm.quantity || 0);
    const avail = Number(saleItem.currentStock || 0);
    if (qty <= 0) return addToast('Quantity must be greater than zero.', 'error');
    if (qty > avail) {
      return addToast(`Insufficient stock. Available: ${formatQty(avail)} ${saleItem.unit}`, 'error');
    }

    const isSale = saleIssueForm.txType === 'SALE';
    const endpoint = isSale ? '/transactions/sale' : '/transactions/issue';
    const price = isSale && saleIssueForm.unitPrice !== '' ? Number(saleIssueForm.unitPrice) : null;

    setConfirmState({
      endpoint,
      title: isSale ? 'Confirm Stock Sale' : 'Confirm Material Issue',
      message: `This will deduct ${formatQty(qty)} ${saleItem.unit} from ${saleItem.itemCode} atomically.`,
      details: [
        { label: 'Item', value: `${saleItem.itemCode} — ${saleItem.name}` },
        { label: 'Available Stock', value: `${formatQty(avail)} ${saleItem.unit}` },
        { label: isSale ? 'Sale Qty (-)' : 'Issue Qty (-)', value: `${formatQty(qty)} ${saleItem.unit}` },
        { label: 'Updated Stock', value: `${formatQty(avail - qty)} ${saleItem.unit}` },
        ...(price !== null ? [{ label: 'Total Amount', value: formatCurrency(qty * price) }] : []),
      ],
      payload: {
        transactionDate: saleIssueForm.transactionDate,
        itemId: saleIssueForm.itemId,
        quantity: saleIssueForm.quantity,
        unitPrice: isSale ? saleIssueForm.unitPrice : null,
        partyName: saleIssueForm.partyName,
        referenceNumber: saleIssueForm.referenceNumber,
        remarks: saleIssueForm.remarks,
        idempotencyKey: createIdempotencyKey(isSale ? 'SAL' : 'ISS'),
      },
      reset: () =>
        setSaleIssueForm({
          transactionDate: todayInputDate(),
          txType: saleIssueForm.txType,
          itemId: '',
          quantity: '',
          unitPrice: '',
          partyName: '',
          referenceNumber: '',
          remarks: '',
        }),
    });
  };

  const handleReturnReview = (e) => {
    e.preventDefault();
    if (!returnItem) return addToast('Please select an item.', 'error');
    const qty = Number(returnForm.quantity || 0);
    const avail = Number(returnItem.currentStock || 0);
    if (qty <= 0) return addToast('Quantity must be greater than zero.', 'error');

    const isCustomer = returnForm.type === 'CUSTOMER_RETURN';
    if (isCustomer && !returnForm.usableConfirmed) {
      return addToast('Confirm that returned material is usable before adding it back to available stock.', 'error');
    }
    if (!isCustomer && qty > avail) {
      return addToast(`Supplier return cannot exceed available stock (${formatQty(avail)} ${returnItem.unit}).`, 'error');
    }

    setConfirmState({
      endpoint: '/transactions/return',
      title: isCustomer ? 'Confirm Customer Return' : 'Confirm Supplier Return',
      message: isCustomer
        ? 'Usability confirmed. Returned quantity will increase available stock.'
        : 'Supplier return will decrease available stock.',
      details: [
        { label: 'Item', value: `${returnItem.itemCode} — ${returnItem.name}` },
        { label: 'Available Stock', value: `${formatQty(avail)} ${returnItem.unit}` },
        { label: 'Return Qty', value: `${isCustomer ? '+' : '-'}${formatQty(qty)} ${returnItem.unit}` },
        { label: 'Updated Stock', value: `${formatQty(isCustomer ? avail + qty : avail - qty)} ${returnItem.unit}` },
      ],
      payload: {
        ...returnForm,
        idempotencyKey: createIdempotencyKey('RET'),
      },
      reset: () =>
        setReturnForm({
          transactionDate: todayInputDate(),
          type: returnForm.type,
          itemId: '',
          quantity: '',
          partyName: '',
          referenceNumber: '',
          usableConfirmed: false,
          remarks: '',
        }),
    });
  };

  const handleAdjReview = (e) => {
    e.preventDefault();
    if (!adjItem) return addToast('Please select an item.', 'error');
    const qty = Number(adjForm.quantity || 0);
    const avail = Number(adjItem.currentStock || 0);
    if (qty <= 0) return addToast('Quantity must be greater than zero.', 'error');
    if (!adjForm.remarks || adjForm.remarks.trim().length < 3) {
      return addToast('Please enter a clear explanation for this stock adjustment.', 'error');
    }
    const isOut = adjForm.type === 'ADJUSTMENT_OUT';
    if (isOut && qty > avail) {
      return addToast(`Adjustment cannot reduce stock below zero (Available: ${formatQty(avail)}).`, 'error');
    }

    setConfirmState({
      endpoint: '/transactions/adjustment',
      title: isOut ? 'Confirm Stock Adjustment Out (-)' : 'Confirm Stock Adjustment In (+)',
      confirmVariant: isOut ? 'danger' : 'primary',
      message: 'Stock adjustments are permanently recorded in the transaction ledger with your explanation.',
      details: [
        { label: 'Item', value: `${adjItem.itemCode} — ${adjItem.name}` },
        { label: 'Current Stock', value: `${formatQty(avail)} ${adjItem.unit}` },
        { label: 'Adjustment', value: `${isOut ? '-' : '+'}${formatQty(qty)} ${adjItem.unit}` },
        { label: 'Updated Stock', value: `${formatQty(isOut ? avail - qty : avail + qty)} ${adjItem.unit}` },
        { label: 'Explanation', value: adjForm.remarks },
      ],
      payload: {
        ...adjForm,
        idempotencyKey: createIdempotencyKey('ADJ'),
      },
      reset: () =>
        setAdjForm({
          transactionDate: todayInputDate(),
          type: adjForm.type,
          itemId: '',
          quantity: '',
          referenceNumber: '',
          remarks: '',
        }),
    });
  };

  const executeConfirm = async () => {
    if (!confirmState) return;
    setSubmitting(true);
    try {
      const res = await apiRequest(confirmState.endpoint, {
        method: 'POST',
        body: confirmState.payload,
      });
      addToast(`Saved! New stock balance: ${formatQty(res.updatedStock)}`);
      confirmState.reset();
      setConfirmState(null);
      loadItems();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Sales, Issues, Returns &amp; Adjustments</h2>
        <p className="text-xs text-slate-500">
          Every stock movement validates available balances and updates Firestore atomically.
        </p>
      </div>

      {/* Mode Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          onClick={() => setTab('SALE_ISSUE')}
          className={`flex items-center gap-3 rounded-xl border p-4 text-left ${
            tab === 'SALE_ISSUE' ? 'border-blue-700 bg-blue-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="rounded-lg bg-blue-700 p-2.5 text-white">
            <ArrowUpRight className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">Sales / Issues</div>
            <div className="text-xs text-slate-500">Customer sales &amp; department issues</div>
          </div>
        </button>

        <button
          onClick={() => setTab('RETURN')}
          className={`flex items-center gap-3 rounded-xl border p-4 text-left ${
            tab === 'RETURN' ? 'border-blue-700 bg-blue-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="rounded-lg bg-teal-700 p-2.5 text-white">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">Returns</div>
            <div className="text-xs text-slate-500">Customer &amp; supplier returns</div>
          </div>
        </button>

        <button
          onClick={() => setTab('ADJUSTMENT')}
          className={`flex items-center gap-3 rounded-xl border p-4 text-left ${
            tab === 'ADJUSTMENT' ? 'border-blue-700 bg-blue-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="rounded-lg bg-rose-700 p-2.5 text-white">
            <SlidersHorizontal className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">Stock Adjustments</div>
            <div className="text-xs text-slate-500">Damaged stock &amp; audit corrections</div>
          </div>
        </button>
      </div>

      <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm">
        {tab === 'SALE_ISSUE' && (
          <form onSubmit={handleSaleIssueReview} className="space-y-4 text-sm">
            <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">
              Record Sale or Material Issue
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction Date *</label>
                <input
                  type="date"
                  required
                  value={saleIssueForm.transactionDate}
                  onChange={(e) => setSaleIssueForm({ ...saleIssueForm, transactionDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction Type *</label>
                <select
                  value={saleIssueForm.txType}
                  onChange={(e) => setSaleIssueForm({ ...saleIssueForm, txType: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="SALE">Sale (Customer)</option>
                  <option value="ISSUE">Issue (Department / Mill)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Current Available Stock</label>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-900">
                  {saleItem ? `${formatQty(saleItem.currentStock)} ${saleItem.unit}` : 'Select an item'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Item *</label>
                <select
                  required
                  value={saleIssueForm.itemId}
                  onChange={(e) => setSaleIssueForm({ ...saleIssueForm, itemId: e.target.value })}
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
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
                <input
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  required
                  value={saleIssueForm.quantity}
                  onChange={(e) => setSaleIssueForm({ ...saleIssueForm, quantity: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {saleIssueForm.txType === 'SALE' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Price (Optional)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={saleIssueForm.unitPrice}
                    onChange={(e) => setSaleIssueForm({ ...saleIssueForm, unitPrice: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {saleIssueForm.txType === 'SALE' ? 'Customer Name' : 'Department / Recipient'}
                </label>
                <input
                  value={saleIssueForm.partyName}
                  onChange={(e) => setSaleIssueForm({ ...saleIssueForm, partyName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reference Number</label>
                <input
                  value={saleIssueForm.referenceNumber}
                  onChange={(e) => setSaleIssueForm({ ...saleIssueForm, referenceNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
              <input
                value={saleIssueForm.remarks}
                onChange={(e) => setSaleIssueForm({ ...saleIssueForm, remarks: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 shadow-sm"
              >
                Review &amp; Save {saleIssueForm.txType === 'SALE' ? 'Sale' : 'Issue'}
              </button>
            </div>
          </form>
        )}

        {tab === 'RETURN' && (
          <form onSubmit={handleReturnReview} className="space-y-4 text-sm">
            <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">
              Customer Return / Supplier Return
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Return Date *</label>
                <input
                  type="date"
                  required
                  value={returnForm.transactionDate}
                  onChange={(e) => setReturnForm({ ...returnForm, transactionDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Return Type *</label>
                <select
                  value={returnForm.type}
                  onChange={(e) => setReturnForm({ ...returnForm, type: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="CUSTOMER_RETURN">Customer Return (+ Stock)</option>
                  <option value="PURCHASE_RETURN">Supplier / Purchase Return (- Stock)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Current Stock</label>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-bold">
                  {returnItem ? `${formatQty(returnItem.currentStock)} ${returnItem.unit}` : 'Select an item'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Item *</label>
                <select
                  required
                  value={returnForm.itemId}
                  onChange={(e) => setReturnForm({ ...returnForm, itemId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">-- Select Item --</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.itemCode} — {i.name} ({i.unit}) [Stock: {formatQty(i.currentStock)}]
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Return Quantity *</label>
                <input
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  required
                  value={returnForm.quantity}
                  onChange={(e) => setReturnForm({ ...returnForm, quantity: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {returnForm.type === 'CUSTOMER_RETURN' ? 'Customer Name' : 'Supplier Name'}
                </label>
                <input
                  value={returnForm.partyName}
                  onChange={(e) => setReturnForm({ ...returnForm, partyName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reference / Challan No.</label>
                <input
                  value={returnForm.referenceNumber}
                  onChange={(e) => setReturnForm({ ...returnForm, referenceNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Return Reason / Remarks *</label>
              <input
                required
                value={returnForm.remarks}
                onChange={(e) => setReturnForm({ ...returnForm, remarks: e.target.value })}
                placeholder="Reason for return..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            {returnForm.type === 'CUSTOMER_RETURN' && (
              <label className="flex items-center gap-2 rounded-lg bg-teal-50 border border-teal-200 p-3 text-xs font-semibold text-teal-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={returnForm.usableConfirmed}
                  onChange={(e) => setReturnForm({ ...returnForm, usableConfirmed: e.target.checked })}
                />
                I confirm the returned material has been inspected and is usable for available stock.
              </label>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 shadow-sm"
              >
                Review &amp; Save Return
              </button>
            </div>
          </form>
        )}

        {tab === 'ADJUSTMENT' && (
          <form onSubmit={handleAdjReview} className="space-y-4 text-sm">
            <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">
              Stock Adjustment (Damaged Stock / Audit Correction)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={adjForm.transactionDate}
                  onChange={(e) => setAdjForm({ ...adjForm, transactionDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Adjustment Type *</label>
                <select
                  value={adjForm.type}
                  onChange={(e) => setAdjForm({ ...adjForm, type: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="ADJUSTMENT_OUT">Adjustment Out (- Damaged / Loss)</option>
                  <option value="ADJUSTMENT_IN">Adjustment In (+ Excess / Found)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Current Stock</label>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-bold">
                  {adjItem ? `${formatQty(adjItem.currentStock)} ${adjItem.unit}` : 'Select an item'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Item *</label>
                <select
                  required
                  value={adjForm.itemId}
                  onChange={(e) => setAdjForm({ ...adjForm, itemId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">-- Select Item --</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.itemCode} — {i.name} ({i.unit}) [Stock: {formatQty(i.currentStock)}]
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
                <input
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  required
                  value={adjForm.quantity}
                  onChange={(e) => setAdjForm({ ...adjForm, quantity: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Explanation / Reason *</label>
              <input
                required
                value={adjForm.remarks}
                onChange={(e) => setAdjForm({ ...adjForm, remarks: e.target.value })}
                placeholder="e.g., Damaged in storage due to moisture, physical stock count variance..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-rose-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-rose-800 shadow-sm"
              >
                Review &amp; Apply Adjustment
              </button>
            </div>
          </form>
        )}
      </div>

      <ConfirmModal
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={executeConfirm}
        title={confirmState?.title}
        message={confirmState?.message}
        details={confirmState?.details || []}
        confirmVariant={confirmState?.confirmVariant || 'primary'}
        loading={submitting}
      />
    </div>
  );
}
