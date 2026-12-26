import {
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  DriveSpreadsheetItem,
  ShareAccessMode,
  SpreadsheetInfo,
} from '../services/sheetsDb';

interface SpreadsheetManagerModalProps {
  open: boolean;
  spreadsheetInfo: SpreadsheetInfo | null;
  availableSheets: DriveSpreadsheetItem[];
  isBusy: boolean;
  onClose: () => void;
  onCreateSpreadsheet: (title: string, shareMode: 'writer' | 'reader' | 'private') => Promise<void>;
  onConnectSpreadsheet: (inputIdOrUrl: string) => Promise<void>;
  onChangeSharing: (mode: 'writer' | 'reader' | 'private') => void;
  onRefreshList: () => void;
  onNotify: (msg: string) => void;
}

export function SpreadsheetManagerModal({
  open,
  spreadsheetInfo,
  availableSheets,
  isBusy,
  onClose,
  onCreateSpreadsheet,
  onConnectSpreadsheet,
  onChangeSharing,
  onRefreshList,
  onNotify,
}: SpreadsheetManagerModalProps) {
  const [newTitle, setNewTitle] = useState('KasKu Database Keuangan');
  const [newShareMode, setNewShareMode] = useState<'writer' | 'reader' | 'private'>('writer');
  const [connectInput, setConnectInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<'sheet' | 'app' | null>(null);

  if (!open) return null;

  const shareAppUrl = spreadsheetInfo
    ? `${window.location.origin}${window.location.pathname}?sheet=${spreadsheetInfo.id}`
    : '';

  const copyText = async (text: string, key: 'sheet' | 'app') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(
        key === 'sheet'
          ? 'Link Google Sheets berhasil disalin.'
          : 'Link aplikasi bersama berhasil disalin.'
      );
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify('Gagal menyalin tautan.');
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await onCreateSpreadsheet(newTitle.trim(), newShareMode);
  };

  const handleConnect = async (e: FormEvent) => {
    e.preventDefault();
    if (!connectInput.trim()) return;
    await onConnectSpreadsheet(connectInput.trim());
    setConnectInput('');
  };

  const shareLabel = (mode: ShareAccessMode) => {
    if (mode === 'writer') return 'Publik: Semua orang dapat melihat & mengedit';
    if (mode === 'reader') return 'Publik: Semua orang dapat melihat (hanya baca)';
    if (mode === 'private') return 'Privat: Hanya Anda yang dapat mengakses';
    return 'Terhubung (dikelola pemilik spreadsheet)';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/50 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-mgr-title"
        className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl shadow-2xl"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" />
            <h2
              id="sheet-mgr-title"
              className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate"
            >
              Database Google Sheets & Berbagi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan spreadsheet"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
          {/* Active Spreadsheet Status */}
          {spreadsheetInfo && (
            <section className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Spreadsheet Database Aktif
                  </p>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {spreadsheetInfo.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 flex items-center gap-1.5">
                    {spreadsheetInfo.shareMode === 'private' ? (
                      <Lock className="w-3.5 h-3.5 text-slate-500" />
                    ) : (
                      <Globe className="w-3.5 h-3.5 text-emerald-600" />
                    )}
                    <span>{shareLabel(spreadsheetInfo.shareMode)}</span>
                  </p>
                </div>

                <a
                  href={spreadsheetInfo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-900 hover:bg-teal-100 transition-colors"
                >
                  <span>Buka di Google Sheets</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Copy Links */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => copyText(spreadsheetInfo.url, 'sheet')}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">Salin Link Google Sheets</span>
                  </span>
                  {copiedKey === 'sheet' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => copyText(shareAppUrl, 'app')}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Link2 className="w-4 h-4 text-teal-600 shrink-0" />
                    <span className="truncate">Salin Link Aplikasi Bersama</span>
                  </span>
                  {copiedKey === 'app' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </button>
              </div>

              {/* Public Access Toggle */}
              {spreadsheetInfo.shareMode !== 'unknown' && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Atur Hak Akses Semua Orang
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'writer', label: 'Semua Bisa Edit', icon: Users },
                        { id: 'reader', label: 'Semua Bisa Lihat', icon: Globe },
                        { id: 'private', label: 'Privat (Sendiri)', icon: Lock },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = spreadsheetInfo.shareMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isBusy || active}
                          onClick={() => onChangeSharing(opt.id)}
                          className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Create New Spreadsheet */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Buat Spreadsheet Database Baru
            </h3>
            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Nama Spreadsheet"
                required
                className="sm:col-span-5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              />
              <select
                value={newShareMode}
                onChange={(e) =>
                  setNewShareMode(e.target.value as 'writer' | 'reader' | 'private')
                }
                className="sm:col-span-4 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="writer">Publik: Semua Bisa Edit</option>
                <option value="reader">Publik: Semua Bisa Lihat</option>
                <option value="private">Privat: Hanya Saya</option>
              </select>
              <button
                type="submit"
                disabled={isBusy}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Baru</span>
              </button>
            </form>
          </section>

          {/* Connect Existing Spreadsheet by URL / ID */}
          <section className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Hubungkan Spreadsheet yang Sudah Ada (URL / ID)
            </h3>
            <form onSubmit={handleConnect} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={connectInput}
                onChange={(e) => setConnectInput(e.target.value)}
                placeholder="Tempel link Google Sheets atau Spreadsheet ID..."
                required
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={isBusy}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 whitespace-nowrap"
              >
                Hubungkan
              </button>
            </form>
          </section>

          {/* List of Drive Spreadsheets created by KasKu */}
          <section className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Daftar Spreadsheet Database Anda ({availableSheets.length})
              </h3>
              <button
                type="button"
                onClick={onRefreshList}
                disabled={isBusy}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                <span>Muat Ulang</span>
              </button>
            </div>

            {availableSheets.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada spreadsheet yang dibuat melalui KasKu di Google Drive Anda.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {availableSheets.map((item) => {
                  const isCurrent = spreadsheetInfo?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-slate-900"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] font-mono-num text-slate-400 truncate">
                          ID: {item.id}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isCurrent || isBusy}
                        onClick={() => onConnectSpreadsheet(item.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${
                          isCurrent
                            ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {isCurrent ? 'Aktif' : 'Pilih'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
