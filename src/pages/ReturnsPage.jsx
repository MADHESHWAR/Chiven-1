import { useEffect, useState, useCallback } from 'react';
import { RotateCcw, CheckCircle2, XCircle, Truck } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { useToast } from '../context/ToastContext';
import ConfirmModal from '../components/ConfirmModal';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { createIdempotencyKey, formatDate, formatQty, todayInputDate } from '../utils/format';

export default function ReturnsPage() {
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [pendingReturns, setPendingReturns] = useState([]);
  const [tab, setTab] = useState('TO_STORE'); // 'TO_STORE' | 'INSPECT' | 'TO_SUPPLIER'
  const [confirmState, setConfirmState] = useState(null);
  const [inspectModal, setInspectModal] = useState(null);
  const [inspectQty, setInspectQty] = useState('');
  const [inspectRemarks, setInspectRemarks] = useState('');
  const [busy, setBusy] = useState(false);

  const [storeReturnForm, setStoreReturnForm] = useState({
    transactionDate: todayInputDate(),
    itemId: '',
    quantity: '',
    returnedBy: '',
    reason: '',
    inspectionStatus: 'PENDING',
    referenceNumber: '',
    remarks: '',
  });

  const [supplierReturnForm, setSupplierReturnForm] = useState({
    transactionDate: todayInputDate(),
    itemId: '',
    quantity: '',
    partyName: '',
    referenceNumber: '',
    remarks: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [itemsRes, txnsRes] = await Promise.all([
        apiRequest('/items', { cacheTtlMs: 30000 }),
        apiRequest('/transactions', { params: { type: 'CUSTOMER_RETURN', limit: 100 }, cacheTtlMs: 15000 }),
      ]);
      setItems(itemsRes.items || []);
      const pending = (txnsRes.transactions || []).filter(
        (t) => t.inspectionStatus === 'PENDING' && Number(t.pendingRemainingQty ?? t.quantity) > 0
      );
      setPendingReturns(pending);
    } catch (err) {
      addToast(err.message, 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const storeItem = items.find((i) => i.id === storeReturnForm.itemId);
  const supItem = items.find((i) => i.id === supplierReturnForm.itemId);

  const handleStoreReturnReview = (e) => {
    e.preventDefault();
    if (!storeItem) return addToast('Please select an item.', 'error');
    const qty = Number(storeReturnForm.quantity || 0);
    if (qty <= 0) return addToast('Quantity must be greater than zero.', 'error');
    if (!storeReturnForm.reason.trim()) return addToast('Return reason is required.', 'error');

    const status = storeReturnForm.inspectionStatus;
    const statusExplain =
      status === 'ACCEPTED'
        ? 'Inspection is ACCEPTED: quantity will increase Available Stock immediately.'
        : status === 'REJECTED'
        ? 'Inspection is REJECTED: quantity goes to Rejected Stock (will NOT increase Available Stock).'
        : 'Inspection is PENDING: quantity stays in Pending Return until inspected (will NOT increase Available Stock).';

    setConfirmState({
      endpoint: '/transactions/return',
      title: 'Confirm Returned Material',
      message: statusExplain,
      details: [
        { label: 'Item', value: `${storeItem.itemCode} — ${storeItem.name}` },
        { label: 'Returned Qty', value: `${formatQty(qty)} ${storeItem.unit}` },
        { label: 'Inspection Status', value: status },
        { label: 'Returned By', value: storeReturnForm.returnedBy || '-' },
      ],
      payload: {
        ...storeReturnForm,
        type: 'CUSTOMER_RETURN',
        idempotencyKey: createIdempotencyKey('RET'),
      },
      reset: () =>
        setStoreReturnForm({
          transactionDate: todayInputDate(),
          itemId: '',
          quantity: '',
          returnedBy: '',
          reason: '',
          inspectionStatus: 'PENDING',
          referenceNumber: '',
          remarks: '',
        }),
    });
  };

  const handleSupplierReturnReview = (e) => {
    e.preventDefault();
    if (!supItem) return addToast('Please select an item.', 'error');
    const qty = Number(supplierReturnForm.quantity || 0);
    const avail = Number(supItem.currentStock || 0);
    if (qty <= 0) return addToast('Quantity must be greater than zero.', 'error');
    if (qty > avail) {
      return addToast(`Insufficient available stock (${formatQty(avail)} ${supItem.unit}).`, 'error');
    }

    setConfirmState({
      endpoint: '/transactions/return',
      title: 'Confirm Supplier Return',
      confirmVariant: 'danger',
      message: 'This will deduct the returned quantity from Available Stock and mark it as [Supplier Return] in the register.',
      details: [
        { label: 'Item', value: `${supItem.itemCode} — ${supItem.name}` },
        { label: 'Available Stock', value: `${formatQty(avail)} ${supItem.unit}` },
        { label: 'Supplier Return Qty (-)', value: `${formatQty(qty)} ${supItem.unit}` },
        { label: 'Updated Stock', value: `${formatQty(avail - qty)} ${supItem.unit}` },
      ],
      payload: {
        ...supplierReturnForm,
        type: 'PURCHASE_RETURN',
        idempotencyKey: createIdempotencyKey('SRET'),
      },
      reset: () =>
        setSupplierReturnForm({
          transactionDate: todayInputDate(),
          itemId: '',
          quantity: '',
          partyName: '',
          referenceNumber: '',
          remarks: '',
        }),
    });
  };

  const executeConfirm = async () => {
    if (!confirmState) return;
    setBusy(true);
    try {
      await apiRequest(confirmState.endpoint, { method: 'POST', body: confirmState.payload });
      addToast('Return transaction recorded.');
      confirmState.reset();
      setConfirmState(null);
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const openInspect = (record, decision) => {
    setInspectModal({ record, decision });
    setInspectQty(String(record.pendingRemainingQty ?? record.quantity));
    setInspectRemarks('');
  };

  const submitInspection = async (e) => {
    e.preventDefault();
    if (!inspectModal) return;
    setBusy(true);
    try {
      const { record, decision } = inspectModal;
      await apiRequest('/transactions/return-inspect', {
        method: 'POST',
        body: {
          itemId: record.itemId,
          referenceTransactionId: record.id,
          decision,
          quantity: inspectQty,
          partyName: record.partyName,
          referenceNumber: record.referenceNumber,
          remarks: inspectRemarks,
          idempotencyKey: createIdempotencyKey(`INSP-${decision}`),
        },
      });
      addToast(
        decision === 'ACCEPT'
          ? 'Returned material accepted and added to Available Stock.'
          : 'Returned material rejected and excluded from Available Stock.'
      );
      setInspectModal(null);
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Returns Management</h2>
        <p className="text-xs text-slate-500">
          Handle returned materials to store (with inspection gate) separately from supplier returns.
        </p>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          onClick={() => setTab('TO_STORE')}
          className={`flex items-center gap-3 rounded-xl border p-4 text-left ${
            tab === 'TO_STORE' ? 'border-blue-700 bg-blue-50/70' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="rounded-lg bg-teal-700 p-2.5 text-white"><RotateCcw className="w-5 h-5" /></div>
          <div>
            <div className="text-sm font-bold text-slate-900">Return to Store</div>
            <div className="text-xs text-slate-500">Department / customer return</div>
          </div>
        </button>

        <button
          onClick={() => setTab('INSPECT')}
          className={`flex items-center gap-3 rounded-xl border p-4 text-left ${
            tab === 'INSPECT' ? 'border-blue-700 bg-blue-50/70' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="rounded-lg bg-amber-600 p-2.5 text-white"><CheckCircle2 className="w-5 h-5" /></div>
          <div>
            <div className="text-sm font-bold text-slate-900">Pending Inspection ({pendingReturns.length})</div>
            <div className="text-xs text-slate-500">Accept or reject uninspected returns</div>
          </div>
        </button>

        <button
          onClick={() => setTab('TO_SUPPLIER')}
          className={`flex items-center gap-3 rounded-xl border p-4 text-left ${
            tab === 'TO_SUPPLIER' ? 'border-blue-700 bg-blue-50/70' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="rounded-lg bg-amber-800 p-2.5 text-white"><Truck className="w-5 h-5" /></div>
          <div>
            <div className="text-sm font-bold text-slate-900">Supplier Return</div>
            <div className="text-xs text-slate-500">Send material back to supplier</div>
          </div>
        </button>
      </div>

      {tab === 'TO_STORE' && (
        <form onSubmit={handleStoreReturnReview} className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4 text-sm">
          <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">
            Record Material Returned to Store
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Return Date *</label>
              <input
                type="date"
                required
                value={storeReturnForm.transactionDate}
                onChange={(e) => setStoreReturnForm({ ...storeReturnForm, transactionDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Item *</label>
              <select
                required
                value={storeReturnForm.itemId}
                onChange={(e) => setStoreReturnForm({ ...storeReturnForm, itemId: e.target.value })}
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
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={storeReturnForm.quantity}
                onChange={(e) => setStoreReturnForm({ ...storeReturnForm, quantity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Returned By (Dept / Customer)</label>
              <input
                value={storeReturnForm.returnedBy}
                onChange={(e) => setStoreReturnForm({ ...storeReturnForm, returnedBy: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Inspection Status *</label>
              <select
                value={storeReturnForm.inspectionStatus}
                onChange={(e) => setStoreReturnForm({ ...storeReturnForm, inspectionStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="PENDING">Pending Inspection (Do NOT add to Available)</option>
                <option value="ACCEPTED">Accepted (Add to Available Stock)</option>
                <option value="REJECTED">Rejected (Do NOT add to Available)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Return Reason *</label>
              <input
                required
                value={storeReturnForm.reason}
                onChange={(e) => setStoreReturnForm({ ...storeReturnForm, reason: e.target.value })}
                placeholder="Excess material, job cancelled..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks / Reference</label>
              <input
                value={storeReturnForm.remarks}
                onChange={(e) => setStoreReturnForm({ ...storeReturnForm, remarks: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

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

      {tab === 'INSPECT' && (
        <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-amber-50/40">
            <h3 className="text-sm font-bold text-slate-900">Pending Returned Material Inspection Queue</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-left">Item</th>
                  <th className="px-4 py-3 text-left">Returned By</th>
                  <th className="px-4 py-3 text-right">Remaining Pending</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-left">Reason</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingReturns.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(r.date || r.transactionDate)}</td>
                    <td className="px-4 py-2.5 font-semibold">{r.itemCode} — {r.itemName}</td>
                    <td className="px-4 py-2.5">{r.partyName || '-'}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-amber-900">
                      {formatQty(r.pendingRemainingQty ?? r.quantity)} {r.unit}
                    </td>
                    <td className="px-4 py-2.5 text-center"><StatusBadge status={r.inspectionStatus} /></td>
                    <td className="px-4 py-2.5 text-slate-600">{r.remarks || '-'}</td>
                    <td className="px-4 py-2.5 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => openInspect(r, 'ACCEPT')}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Accept
                      </button>
                      <button
                        onClick={() => openInspect(r, 'REJECT')}
                        className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1.5 font-semibold text-white hover:bg-red-700"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </td>
                  </tr>
                ))}
                {pendingReturns.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No pending returned material inspections.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'TO_SUPPLIER' && (
        <form onSubmit={handleSupplierReturnReview} className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4 text-sm">
          <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">
            Return Material to Supplier (Deducts Available Stock)
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Return Date *</label>
              <input
                type="date"
                required
                value={supplierReturnForm.transactionDate}
                onChange={(e) => setSupplierReturnForm({ ...supplierReturnForm, transactionDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Item *</label>
              <select
                required
                value={supplierReturnForm.itemId}
                onChange={(e) => setSupplierReturnForm({ ...supplierReturnForm, itemId: e.target.value })}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Return Quantity *</label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={supplierReturnForm.quantity}
                onChange={(e) => setSupplierReturnForm({ ...supplierReturnForm, quantity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier Name *</label>
              <input
                required
                value={supplierReturnForm.partyName}
                onChange={(e) => setSupplierReturnForm({ ...supplierReturnForm, partyName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Debit Note / Challan No.</label>
              <input
                value={supplierReturnForm.referenceNumber}
                onChange={(e) => setSupplierReturnForm({ ...supplierReturnForm, referenceNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
            <input
              value={supplierReturnForm.remarks}
              onChange={(e) => setSupplierReturnForm({ ...supplierReturnForm, remarks: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-amber-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-amber-800 shadow-sm"
            >
              Review &amp; Return to Supplier
            </button>
          </div>
        </form>
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={executeConfirm}
        title={confirmState?.title}
        message={confirmState?.message}
        details={confirmState?.details || []}
        confirmVariant={confirmState?.confirmVariant || 'primary'}
        loading={busy}
      />

      <Modal
        open={Boolean(inspectModal)}
        onClose={() => setInspectModal(null)}
        title={
          inspectModal?.decision === 'ACCEPT'
            ? `Accept Returned Material — ${inspectModal?.record?.itemCode}`
            : `Reject Returned Material — ${inspectModal?.record?.itemCode}`
        }
      >
        {inspectModal && (
          <form onSubmit={submitInspection} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quantity to {inspectModal.decision} *
              </label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                max={Number(inspectModal.record.pendingRemainingQty ?? inspectModal.record.quantity)}
                required
                value={inspectQty}
                onChange={(e) => setInspectQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Inspection Reason / Remarks {inspectModal.decision === 'REJECT' ? '*' : ''}
              </label>
              <input
                required={inspectModal.decision === 'REJECT'}
                value={inspectRemarks}
                onChange={(e) => setInspectRemarks(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInspectModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                  inspectModal.decision === 'ACCEPT' ? 'bg-emerald-600' : 'bg-red-600'
                }`}
              >
                {busy ? 'Saving...' : `Confirm ${inspectModal.decision}`}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
