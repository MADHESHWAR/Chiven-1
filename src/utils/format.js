export const ALLOWED_UNITS = [
  'Kg',
  'Gram',
  'Nos',
  'Piece',
  'Box',
  'Bag',
  'Roll',
  'Metre',
  'Litre',
  'Set',
  'Cone',
  'Pack',
];

export const CATEGORIES = [
  'Raw Material',
  'Yarn',
  'Cones',
  'Spare Parts',
  'Consumables',
  'Packing Material',
  'General',
];

export const TRANSACTION_LABELS = {
  OPENING: 'Opening Stock',
  PURCHASE: 'Received (Purchase)',
  SALE: 'Sale',
  ISSUE: 'Issued',
  CUSTOMER_RETURN: 'Returned to Store',
  RETURN_ACCEPTED: 'Return Accepted',
  RETURN_REJECTED: 'Return Rejected',
  QUALITY_REJECTION: 'Quality Rejection',
  PURCHASE_RETURN: 'Supplier Return',
  ADJUSTMENT_IN: 'Adjustment In (+)',
  ADJUSTMENT_OUT: 'Adjustment Out (-)',
};

export const MONTH_NAMES = [
  { value: '', label: 'All Months (Full Year)' },
  { value: '1', label: 'January' },
  { value: '2', label: 'February' },
  { value: '3', label: 'March' },
  { value: '4', label: 'April' },
  { value: '5', label: 'May' },
  { value: '6', label: 'June' },
  { value: '7', label: 'July' },
  { value: '8', label: 'August' },
  { value: '9', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

export function formatQty(value) {
  if (value === null || value === undefined || value === '') return '0';
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);
  return num.toLocaleString('en-IN', { maximumFractionDigits: 4 });
}

export function formatCurrency(value) {
  if (value === null || value === undefined || value === '') return '-';
  const num = Number(value);
  if (Number.isNaN(num)) return '-';
  return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatDate(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function todayInputDate() {
  return new Date().toISOString().slice(0, 10);
}

export function createIdempotencyKey(prefix = 'TXN') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
