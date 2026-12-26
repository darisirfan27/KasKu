import { AlertTriangle, X } from 'lucide-react';

export interface PendingConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface ConfirmSheetActionModalProps {
  pending: PendingConfirmation | null;
  isBusy: boolean;
  onCancel: () => void;
  onProceed: () => void;
}

export function ConfirmSheetActionModal({
  pending,
  isBusy,
  onCancel,
  onProceed,
}: ConfirmSheetActionModalProps) {
  if (!pending) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[1px]">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-sheet-title"
        aria-describedby="confirm-sheet-desc"
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 ${
                pending.destructive ? 'text-rose-600' : 'text-amber-600'
              }`}
            />
            <h2
              id="confirm-sheet-title"
              className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {pending.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            aria-label="Tutup dialog konfirmasi"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p
            id="confirm-sheet-desc"
            className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
          >
            {pending.description}
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={isBusy}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={onProceed}
              disabled={isBusy}
              className={`px-4 py-2 rounded-xl text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
                pending.destructive
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-teal-700 hover:bg-teal-800'
              }`}
            >
              {isBusy ? 'Memproses...' : pending.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
