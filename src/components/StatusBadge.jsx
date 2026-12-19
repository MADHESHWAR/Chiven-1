const BADGE_STYLES = {
  OPENING: 'bg-slate-100 text-slate-700 border-slate-200',
  PURCHASE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SALE: 'bg-blue-50 text-blue-700 border-blue-200',
  ISSUE: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  CUSTOMER_RETURN: 'bg-teal-50 text-teal-700 border-teal-200',
  RETURN_ACCEPTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RETURN_REJECTED: 'bg-red-50 text-red-700 border-red-200',
  QUALITY_REJECTION: 'bg-red-50 text-red-700 border-red-200',
  PURCHASE_RETURN: 'bg-amber-50 text-amber-800 border-amber-200',
  ADJUSTMENT_IN: 'bg-sky-50 text-sky-700 border-sky-200',
  ADJUSTMENT_OUT: 'bg-rose-50 text-rose-700 border-rose-200',
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  ACCEPTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  LOW: 'bg-red-50 text-red-700 border-red-200',
  OK: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export default function StatusBadge({ status, label }) {
  const cls = BADGE_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {label || status}
    </span>
  );
}
