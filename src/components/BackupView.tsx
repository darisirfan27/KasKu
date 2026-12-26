import { Download, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import { ChangeEvent, useRef } from 'react';
import { SpreadsheetInfo } from '../services/sheetsDb';
import { FinanceState } from '../types/finance';

interface BackupViewProps {
  state: FinanceState;
  spreadsheetInfo: SpreadsheetInfo | null;
  onOpenSpreadsheetManager: () => void;
  onClearAllTransactions: () => void;
  onImportJson: (jsonText: string) => void;
  onNotify: (msg: string) => void;
}

export function BackupView({
  state,
  spreadsheetInfo,
  onOpenSpreadsheetManager,
  onClearAllTransactions,
  onImportJson,
  onNotify,
}: BackupViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadJsonBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kasku-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('File cadangan JSON berhasil diunduh.');
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onImportJson(String(reader.result ?? ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Database Spreadsheet & Cadangan JSON
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {spreadsheetInfo
                ? `Terhubung ke "${spreadsheetInfo.name}". Anda dapat mencadangkan atau memulihkan data via JSON.`
                : 'Kelola koneksi Google Sheets dan hak akses publik.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSpreadsheetManager}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-900 hover:bg-teal-100 dark:hover:bg-teal-950/80 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Kelola & Bagikan Sheets</span>
          </button>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadJsonBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Backup JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Pulihkan dari JSON ke Sheets</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={onClearAllTransactions}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Kosongkan Transaksi di Sheets</span>
          </button>
        </div>
      </section>
    </div>
  );
}
