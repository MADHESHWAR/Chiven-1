import Modal from './Modal';
import { AlertTriangle } from 'lucide-react';

export default function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title = 'Confirm Transaction',
  message,
  details = [],
  confirmText = 'Confirm & Save',
  confirmVariant = 'primary',
  loading = false,
}) {
  const btnClasses =
    confirmVariant === 'danger'
      ? 'bg-red-600 hover:bg-red-700 text-white'
      : 'bg-blue-700 hover:bg-blue-800 text-white';

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="rounded-full bg-amber-100 p-2 text-amber-700 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{message}</p>
        </div>

        {details.length > 0 && (
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
            {details.map((d, idx) => (
              <div key={idx} className="flex justify-between gap-4">
                <span className="text-slate-500 font-medium">{d.label}:</span>
                <span className="text-slate-900 font-semibold text-right">{d.value}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`rounded-lg px-4 py-2 text-sm font-medium shadow-sm disabled:opacity-50 ${btnClasses}`}
          >
            {loading ? 'Processing...' : confirmText}
          </button>
        </div>
      </div>
    </Modal>
  );
}
