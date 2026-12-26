import { AlertCircle, BarChart3, FileSpreadsheet, ShieldCheck, Users } from 'lucide-react';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
  sharedSheetIdFromUrl: string | null;
}

export function SignedOutLanding({
  onSignIn,
  isSigningIn,
  notice,
  sharedSheetIdFromUrl,
}: SignedOutLandingProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between px-4 py-10 sm:px-6 lg:px-8">
      <div className="max-w-3xl w-full mx-auto my-auto">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center font-bold text-lg shrink-0">
              K
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                KasKu
              </span>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pengelola Keuangan Terhubung Google Sheets
              </p>
            </div>
          </div>

          <h1 className="mt-7 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
            Catat keuangan real-time dengan database Google Sheets yang dapat diakses bersama
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            Masuk menggunakan akun Google Anda untuk menyimpan seluruh transaksi, dompet, kategori, dan anggaran langsung ke Google Sheets. Spreadsheet dapat dibagikan agar tim, keluarga, atau siapa saja bisa mengakses dan memantau laporan keuangan secara langsung.
          </p>

          {sharedSheetIdFromUrl && (
            <div className="mt-5 p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 text-xs sm:text-sm text-teal-900 dark:text-teal-200">
              Anda membuka tautan spreadsheet bersama. Masuk dengan akun Google untuk memuat database spreadsheet tersebut.
            </div>
          )}

          {notice && (
            <div className="mt-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs sm:text-sm text-rose-700 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {/* Official Google Sign-In Button */}
          <div className="mt-7">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="inline-flex items-center gap-3 px-5 py-3 rounded-lg bg-white dark:bg-slate-800 border border-[#747775] dark:border-slate-600 text-[#1F1F1F] dark:text-slate-100 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed shadow-xs"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-5 h-5 shrink-0"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
              <span>{isSigningIn ? 'Menghubungkan ke Google...' : 'Sign in with Google'}</span>
            </button>
          </div>

          {/* Feature capabilities */}
          <div className="mt-8 pt-7 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <FileSpreadsheet className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>Database Google Sheets</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Buat spreadsheet baru atau hubungkan spreadsheet yang sudah ada sebagai database langsung.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>Bisa Diakses Semua Orang</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Atur izin berbagi publik Google Drive agar siapa saja dapat melihat atau ikut mencatat transaksi.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <BarChart3 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>Grafik, Budget & Ekspor</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Pantau laporan bulanan, batasi pengeluaran dengan budget planning, serta ekspor PDF dan Excel.
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Akses Google Sheets, Google Drive, dan Gmail hanya digunakan atas izin Anda untuk menyimpan data keuangan dan mengirim notifikasi reset kata sandi dompet.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
