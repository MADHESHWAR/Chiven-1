import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Download, Edit3, Eye, Trash2 } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import StatusBadge from '../components/StatusBadge';
import Pagination from '../components/Pagination';
import { ALLOWED_UNITS, CATEGORIES, formatDate, formatQty, TRANSACTION_LABELS } from '../utils/format';
import { exportReportToExcel } from '../utils/exporters';

const PAGE_SIZE = 15;

export default function InventoryPage() {
  const { companySettings } = useAuth();
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [rackFilter, setRackFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(searchParams.get('lowStockOnly') === 'true');
  const [page, setPage] = useState(1);

  const [showAdd, setShowAdd] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    itemCode: '',
    name: '',
    description: '',
    category: 'Yarn',
    storeRackNo: '',
    unit: 'Kg',
    openingStock: '0',
    lowStockLimit: '0',
    remarks: '',
  });

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/items', { cacheTtlMs: 30000 });
      setItems(data.items || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const distinctRacks = useMemo(
    () => Array.from(new Set(items.map((i) => (i.storeRackNo || '').trim()).filter(Boolean))).sort(),
    [items]
  );

  const filtered = useMemo(() => items.filter((item) => {
    if (categoryFilter && item.category !== categoryFilter) return false;
    if (rackFilter && (item.storeRackNo || '') !== rackFilter) return false;
    if (lowStockOnly) {
      const lim = Number(item.lowStockLimit || 0);
      if (!(lim > 0 && Number(item.currentStock || 0) <= lim)) return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (
        !(item.itemCode || '').toLowerCase().includes(q) &&
        !(item.name || '').toLowerCase().includes(q) &&
        !(item.description || '').toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  }), [items, categoryFilter, rackFilter, lowStockOnly, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );

  const openAdd = () => {
    setForm({
      itemCode: '',
      name: '',
      description: '',
      category: 'Yarn',
      storeRackNo: '',
      unit: 'Kg',
      openingStock: '0',
      lowStockLimit: '0',
      remarks: '',
    });
    setShowAdd(true);
  };

  const openEdit = (item) => {
    setEditItem(item);
    setForm({
      itemCode: item.itemCode,
      name: item.name,
      description: item.description || '',
      category: item.category || 'General',
      storeRackNo: item.storeRackNo || '',
      unit: item.unit,
      openingStock: String(item.openingStock),
      lowStockLimit: String(item.lowStockLimit || 0),
      remarks: item.remarks || '',
    });
  };

  const openDetails = async (item) => {
    try {
      const data = await apiRequest(`/items/${item.id}`);
      setDetailData(data);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/items', { method: 'POST', body: form });
      addToast('Material added and OPENING stock recorded.');
      setShowAdd(false);
      loadItems();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest(`/items/${editItem.id}`, {
        method: 'PATCH',
        body: {
          itemCode: form.itemCode,
          name: form.name,
          description: form.description,
          category: form.category,
          storeRackNo: form.storeRackNo,
          unit: form.unit,
          lowStockLimit: form.lowStockLimit,
          remarks: form.remarks,
        },
      });
      addToast('Material details updated.');
      setEditItem(null);
      loadItems();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/items/${deactivateTarget.id}`, { method: 'DELETE' });
      addToast(`Item "${deactivateTarget.itemCode}" deactivated (history preserved).`);
      setDeactivateTarget(null);
      loadItems();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    await exportReportToExcel({
      title: 'Current Inventory',
      companyName: companySettings?.companyName || 'CHIVEN SPINNING',
      periodLabel: `As on ${formatDate(new Date())}`,
      fileName: 'chiven-inventory.xlsx',
      columns: [
        { key: 'itemCode', label: 'Item Code', width: 16 },
        { key: 'name', label: 'Item Name', width: 26 },
        { key: 'category', label: 'Category', width: 16 },
        { key: 'storeRackNo', label: 'Store / Rack No.', width: 16 },
        { key: 'unit', label: 'Unit', width: 10 },
        { key: 'openingStock', label: 'Opening Stock', width: 14 },
        { key: 'currentStock', label: 'Current Stock', width: 14 },
        { key: 'lowStockLimit', label: 'Min Level', width: 14 },
        { key: 'remarks', label: 'Remarks', width: 24 },
      ],
      rows: filtered,
    });
    addToast('Inventory exported to Excel.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Inventory</h2>
          <p className="text-xs text-slate-500">
            Manage materials, store/rack locations, and minimum stock levels. Balances update via transactions.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-4 h-4 text-emerald-700" /> Export Inventory
          </button>
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Add Material
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by item code or item name..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={rackFilter}
          onChange={(e) => {
            setRackFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Store / Racks</option>
          {distinctRacks.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 px-2 cursor-pointer">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => {
              setLowStockOnly(e.target.checked);
              setPage(1);
            }}
          />
          Low Stock Only
        </label>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Item Code</th>
                <th className="px-4 py-3 text-left font-semibold">Item Name</th>
                <th className="px-4 py-3 text-left font-semibold">Category</th>
                <th className="px-4 py-3 text-left font-semibold">Store / Rack</th>
                <th className="px-4 py-3 text-center font-semibold">Unit</th>
                <th className="px-4 py-3 text-right font-semibold">Current Stock</th>
                <th className="px-4 py-3 text-right font-semibold">Min Level</th>
                <th className="px-4 py-3 text-center font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">Loading inventory...</td>
                </tr>
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">No inventory items found.</td>
                </tr>
              ) : (
                paged.map((item) => {
                  const isLow =
                    Number(item.lowStockLimit || 0) > 0 &&
                    Number(item.currentStock || 0) <= Number(item.lowStockLimit);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap">{item.itemCode}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{item.name}</div>
                        {item.description && <div className="text-[11px] text-slate-500">{item.description}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{item.category}</td>
                      <td className="px-4 py-2.5 text-slate-600">{item.storeRackNo || '-'}</td>
                      <td className="px-4 py-2.5 text-center">{item.unit}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900">{formatQty(item.currentStock)}</td>
                      <td className="px-4 py-2.5 text-right text-slate-600">{formatQty(item.lowStockLimit)}</td>
                      <td className="px-4 py-2.5 text-center">
                        <StatusBadge status={isLow ? 'LOW' : 'OK'} label={isLow ? 'LOW STOCK' : 'IN STOCK'} />
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                        <button
                          onClick={() => openDetails(item)}
                          className="inline-flex rounded p-1.5 text-slate-600 hover:bg-slate-100"
                          title="View Details & History"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(item)}
                          className="inline-flex rounded p-1.5 text-blue-700 hover:bg-blue-50"
                          title="Edit Details"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeactivateTarget(item)}
                          className="inline-flex rounded p-1.5 text-red-600 hover:bg-red-50"
                          title="Deactivate Item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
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

      {/* Add Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add New Material">
        <form onSubmit={handleCreate} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Item Code *</label>
              <input
                required
                value={form.itemCode}
                onChange={(e) => setForm({ ...form, itemCode: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                placeholder="e.g., YRN-40S"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Store / Rack Number</label>
              <input
                value={form.storeRackNo}
                onChange={(e) => setForm({ ...form, storeRackNo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                placeholder="e.g., Rack A-01"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Item Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit *</label>
              <select
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {ALLOWED_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Opening Stock *</label>
              <input
                type="number"
                step="0.0001"
                min="0"
                required
                value={form.openingStock}
                onChange={(e) => setForm({ ...form, openingStock: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Min Stock Level</label>
              <input
                type="number"
                step="0.0001"
                min="0"
                value={form.lowStockLimit}
                onChange={(e) => setForm({ ...form, lowStockLimit: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
            <input
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              {saving ? 'Saving...' : 'Create Material'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Metadata Modal */}
      <Modal open={Boolean(editItem)} onClose={() => setEditItem(null)} title={`Edit Material — ${editItem?.itemCode}`}>
        <form onSubmit={handleUpdate} className="space-y-4 text-sm">
          <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
            Stock balances cannot be edited manually. Use stock transactions or adjustments.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Item Code *</label>
              <input
                required
                value={form.itemCode}
                onChange={(e) => setForm({ ...form, itemCode: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Store / Rack Number</label>
              <input
                value={form.storeRackNo}
                onChange={(e) => setForm({ ...form, storeRackNo: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Item Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit *</label>
              <select
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {ALLOWED_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Min Stock Level</label>
              <input
                type="number"
                step="0.0001"
                min="0"
                value={form.lowStockLimit}
                onChange={(e) => setForm({ ...form, lowStockLimit: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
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

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditItem(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              {saving ? 'Updating...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Details & Item Transaction History Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={`Material Details — ${detailData?.item?.itemCode}`}
        maxWidth="max-w-3xl"
      >
        {detailData && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                <div className="text-emerald-700">Current Stock</div>
                <div className="text-base font-bold text-emerald-900">
                  {formatQty(detailData.item.currentStock)} {detailData.item.unit}
                </div>
              </div>
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
                <div className="text-amber-800">Pending Return</div>
                <div className="text-base font-bold text-amber-900">
                  {formatQty(detailData.item.pendingReturnStock || 0)} {detailData.item.unit}
                </div>
              </div>
              <div className="rounded-lg bg-red-50 border border-red-200 p-3">
                <div className="text-red-700">Rejected Stock</div>
                <div className="text-base font-bold text-red-900">
                  {formatQty(detailData.item.rejectedStock || 0)} {detailData.item.unit}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="text-slate-500">Store / Rack</div>
                <div className="text-base font-bold text-slate-900">{detailData.item.storeRackNo || '-'}</div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 mb-2">
                Item Transaction History
              </h4>
              <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-72">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Type</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Previous</th>
                      <th className="px-3 py-2 text-right">Updated</th>
                      <th className="px-3 py-2 text-left">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailData.transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2 whitespace-nowrap">{formatDate(t.date || t.transactionDate)}</td>
                        <td className="px-3 py-2"><StatusBadge status={t.type} label={TRANSACTION_LABELS[t.type] || t.type} /></td>
                        <td className="px-3 py-2 text-right font-semibold">{formatQty(t.quantity)}</td>
                        <td className="px-3 py-2 text-right text-slate-500">{formatQty(t.previousStock)}</td>
                        <td className="px-3 py-2 text-right font-bold text-blue-800">{formatQty(t.newStock)}</td>
                        <td className="px-3 py-2 text-slate-600">{t.remarks || t.partyName || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleDeactivate}
        title="Deactivate Material"
        confirmText="Deactivate"
        confirmVariant="danger"
        loading={saving}
        message={`Deactivate "${deactivateTarget?.itemCode} — ${deactivateTarget?.name}"? Historical transactions are preserved.`}
      />
    </div>
  );
}
