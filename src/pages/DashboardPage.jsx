import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  ArrowDownToLine,
  ArrowUpFromLine,
  Clock,
  ShieldAlert,
  AlertTriangle,
  BookOpen,
  FileBarChart2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { apiRequest } from '../services/apiClient';
import { useToast } from '../context/ToastContext';
import { ALLOWED_UNITS, formatDate, formatQty, TRANSACTION_LABELS } from '../utils/format';
import StatusBadge from '../components/StatusBadge';

function UnitSummaryPills({ list = [], emptyText = '0' }) {
  if (!list.length) return <span className="text-xs text-slate-400">{emptyText}</span>;
  return (
    <div className="flex flex-wrap gap-1.5 mt-1.5">
      {list.slice(0, 5).map((u) => (
        <span
          key={u.unit}
          className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-800"
        >
          {formatQty(u.total)} {u.unit}
        </span>
      ))}
      {list.length > 5 && <span className="text-[11px] text-slate-500 self-center">+{list.length - 5} more</span>}
    </div>
  );
}

export default function DashboardPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [unitFilter, setUnitFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest('/reports/summary', {
      params: { reportType: 'dashboard', ...(unitFilter ? { unit: unitFilter } : {}) },
      cacheTtlMs: 20000,
    })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) addToast(err.message, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [unitFilter, addToast]);

  if (loading && !data) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading live dashboard...</div>;
  }

  const kpis = data?.kpis || {};
  const charts = data?.charts || [];
  const lowStockItems = data?.lowStockItems || [];
  const recentTransactions = data?.recentTransactions || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Store Dashboard</h2>
          <p className="text-xs text-slate-500">
            Live Firestore stock overview. Quantities across different physical units are never combined.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => navigate('/purchases')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 shadow-sm"
          >
            <ArrowDownToLine className="w-4 h-4" /> Receive Stock
          </button>
          <button
            onClick={() => navigate('/sales-issues')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowUpFromLine className="w-4 h-4 text-indigo-700" /> Issue / Sale
          </button>
          <button
            onClick={() => navigate('/register')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <BookOpen className="w-4 h-4 text-blue-700" /> Stock Register
          </button>
          <button
            onClick={() => navigate('/reports')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileBarChart2 className="w-4 h-4" /> Reports
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Active Items</span>
            <Package className="w-4 h-4 text-blue-700" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{kpis.totalItems ?? 0}</div>
          <p className="text-xs text-slate-500 mt-1">Active materials in store master</p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Stock by Unit</span>
            <Package className="w-4 h-4 text-emerald-600" />
          </div>
          <UnitSummaryPills list={kpis.availableByUnit} emptyText="No stock recorded" />
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Today&apos;s Received Qty</span>
            <ArrowDownToLine className="w-4 h-4 text-emerald-700" />
          </div>
          <UnitSummaryPills list={kpis.todayReceivedByUnit} emptyText="None received today" />
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Today&apos;s Issued Qty</span>
            <ArrowUpFromLine className="w-4 h-4 text-indigo-700" />
          </div>
          <UnitSummaryPills list={kpis.todayIssuedByUnit} emptyText="None issued today" />
        </div>

        <div className="rounded-xl bg-white border border-amber-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              Pending Return Inspections
            </span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-900">{kpis.pendingInspectionsCount ?? 0}</span>
            <button onClick={() => navigate('/returns')} className="text-xs font-semibold text-blue-700 hover:underline">
              Inspect →
            </button>
          </div>
          <UnitSummaryPills list={kpis.pendingReturnByUnit} emptyText="No pending returns" />
        </div>

        <div className="rounded-xl bg-white border border-red-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-red-700">Quality Rejection Summary</span>
            <ShieldAlert className="w-4 h-4 text-red-600" />
          </div>
          <div className="mt-1 text-lg font-bold text-red-900">
            {kpis.rejectionTxnCount ?? 0} <span className="text-xs font-normal text-red-700">rejection records</span>
          </div>
          <UnitSummaryPills list={kpis.rejectedByUnit} emptyText="0 rejected stock" />
        </div>
      </div>

      {/* Charts */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-900">6-Month Stock Movement</h3>
        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
        >
          <option value="">All Units</option>
          {ALLOWED_UNITS.map((u) => (
            <option key={u} value={u}>{u}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm">
          <h4 className="text-sm font-bold text-slate-900 mb-3">Monthly Received vs. Issued / Sales</h4>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="purchases" name="Received" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="issues" name="Issued" fill="#6366f1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="sales" name="Sales" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm">
          <h4 className="text-sm font-bold text-slate-900 mb-3">Net Stock Inflow vs. Outflow</h4>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="inflow" name="Inflow (+)" stroke="#059669" strokeWidth={2.5} />
                <Line type="monotone" dataKey="outflow" name="Outflow (-)" stroke="#dc2626" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Low Stock Alerts + Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-bold text-slate-900">Low-Stock Items</h3>
            </div>
            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-800">
              {kpis.lowStockCount ?? 0}
            </span>
          </div>
          {lowStockItems.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">All items are above minimum stock limits.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {lowStockItems.map((i) => (
                <div key={i.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{i.name}</div>
                    <div className="text-slate-500">{i.itemCode}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-rose-700">{formatQty(i.currentStock)} {i.unit}</div>
                    <div className="text-[11px] text-slate-400">Min: {formatQty(i.lowStockLimit)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">Recent Transactions</h3>
            <button onClick={() => navigate('/history')} className="text-xs font-semibold text-blue-700 hover:underline">
              View All →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Date</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Item</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Type</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Qty</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Updated Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTransactions.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(t.date || t.transactionDate)}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{t.itemCode}</div>
                      <div className="text-slate-500 truncate max-w-[180px]">{t.itemName}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={t.type} label={TRANSACTION_LABELS[t.type] || t.type} />
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold">{formatQty(t.quantity)} {t.unit}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-blue-800">{formatQty(t.newStock)}</td>
                  </tr>
                ))}
                {recentTransactions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No transactions recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
