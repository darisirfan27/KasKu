import { User } from 'firebase/auth';
import { FileSpreadsheet, Globe, Loader2, Plus } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { BackupView } from './components/BackupView';
import { BudgetView } from './components/BudgetView';
import {
  ConfirmSheetActionModal,
  PendingConfirmation,
} from './components/ConfirmSheetActionModal';
import { DashboardView } from './components/DashboardView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ReportsView } from './components/ReportsView';
import { Sidebar } from './components/Sidebar';
import { SignedOutLanding } from './components/SignedOutLanding';
import { SpreadsheetManagerModal } from './components/SpreadsheetManagerModal';
import { TopBar } from './components/TopBar';
import { TransactionModal } from './components/TransactionModal';
import { TransactionsView } from './components/TransactionsView';
import { WalletsAndCategoriesView } from './components/WalletsAndCategoriesView';
import { useFinanceStore } from './hooks/useFinanceStore';
import {
  sendPasswordChangedNotificationEmail,
  sendPasswordResetCodeEmail,
  sendResetRequestNoticeEmail,
} from './services/gmailService';
import {
  clearCachedAccessToken,
  googleSignIn,
  initAuth,
  logout,
  reauthenticateCreatorAccount,
  refreshGooglePermissions,
  UnauthorizedError,
} from './services/googleAuth';
import { parseSpreadsheetId } from './services/sheetsDb';
import { AppTab, DateRangeFilter, Transaction, WalletGroup } from './types/finance';
import { exportToExcel, exportToPDF } from './utils/exportReports';
import {
  buildPresetDateRange,
  formatDateRangeLabel,
  formatShortDateRangeId,
} from './utils/format';

export default function App() {
  // Auth State Gate
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [activeGroupId, setActiveGroupId] = useState<string>('grp-default');
  const [unlockedGroupIds, setUnlockedGroupIds] = useState<Set<string>>(() => new Set());
  const [dateRange, setDateRange] = useState<DateRangeFilter>(() =>
    buildPresetDateRange('30d')
  );
  const activeMonthKey = dateRange.endDate.slice(0, 7);
  const periodLabel =
    dateRange.preset === 'custom'
      ? formatShortDateRangeId(dateRange.startDate, dateRange.endDate)
      : `${formatDateRangeLabel(dateRange)} (${formatShortDateRangeId(
          dateRange.startDate,
          dateRange.endDate
        )})`;
  const periodShortLabel = formatDateRangeLabel(dateRange);
  const periodFileKey = `${dateRange.startDate}_sd_${dateRange.endDate}`;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kasku_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('kasku_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsAuth(false);
    } catch (err) {
      console.error('Login gagal:', err);
      setAuthNotice(
        'Masuk dengan Google dibatalkan atau pop-up diblokir. Izinkan pop-up dan coba lagi.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleAuthExpired = useCallback(() => {
    clearCachedAccessToken();
    setAccessToken(null);
    setNeedsAuth(true);
    setAuthNotice('Sesi Google Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.');
  }, []);

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setAccessToken(null);
    setUnlockedGroupIds(new Set());
    setNeedsAuth(true);
  };

  const handleUnlockGroup = useCallback((groupId: string) => {
    setUnlockedGroupIds((prev) => {
      const next = new Set(prev);
      next.add(groupId);
      return next;
    });
  }, []);

  const handleLockGroup = useCallback((groupId: string) => {
    setUnlockedGroupIds((prev) => {
      const next = new Set(prev);
      next.delete(groupId);
      return next;
    });
  }, []);

  const handleReauthenticateCreator = useCallback(async (expectedEmail: string) => {
    const res = await reauthenticateCreatorAccount(expectedEmail);
    setUser(res.user);
    if (res.accessToken) {
      setAccessToken(res.accessToken);
    }
  }, []);

  const handleRefreshGooglePermissions = useCallback(async () => {
    const res = await refreshGooglePermissions();
    setUser(res.user);
    setAccessToken(res.accessToken);
  }, []);

  const handleSendResetCodeEmail = useCallback(
    async (group: WalletGroup, code: string) => {
      if (!accessToken) {
        handleAuthExpired();
        throw new Error('Sesi Google telah berakhir. Silakan masuk kembali.');
      }
      if (!group.createdBy) {
        throw new Error('Email pembuat dompet tidak tercatat.');
      }
      try {
        await sendPasswordResetCodeEmail({
          accessToken,
          toEmail: group.createdBy,
          walletName: group.name,
          verificationCode: code,
          expiresMinutes: 10,
          appUrl: window.location.href,
        });
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          handleAuthExpired();
        }
        throw err;
      }
    },
    [accessToken, handleAuthExpired]
  );

  const handleSendPasswordChangedEmail = useCallback(
    async (group: WalletGroup, action: 'changed' | 'removed') => {
      if (!accessToken || !group.createdBy) return;
      try {
        await sendPasswordChangedNotificationEmail({
          accessToken,
          toEmail: group.createdBy,
          walletName: group.name,
          action,
          appUrl: window.location.href,
        });
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          handleAuthExpired();
        }
        throw err;
      }
    },
    [accessToken, handleAuthExpired]
  );

  const handleSendResetRequestEmail = useCallback(
    async (group: WalletGroup) => {
      if (!accessToken) {
        handleAuthExpired();
        throw new Error('Sesi Google telah berakhir. Silakan masuk kembali.');
      }
      if (!group.createdBy) {
        throw new Error('Email pembuat dompet tidak tercatat.');
      }
      try {
        await sendResetRequestNoticeEmail({
          accessToken,
          toEmail: group.createdBy,
          walletName: group.name,
          requesterEmail: user?.email || 'Pengguna KasKu',
          appUrl: window.location.href,
        });
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          handleAuthExpired();
        }
        throw err;
      }
    },
    [accessToken, user?.email, handleAuthExpired]
  );

  // Modal & Confirmation states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [modalDefaultDate, setModalDefaultDate] = useState<string | undefined>(undefined);
  const [modalDefaultWalletId, setModalDefaultWalletId] = useState<string | undefined>(undefined);
  const [sheetMgrOpen, setSheetMgrOpen] = useState(false);

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);

  // Quick setup inputs when user has no spreadsheet yet
  const [setupSheetTitle, setSetupSheetTitle] = useState('KasKu Database Keuangan');
  const [setupShareMode, setSetupShareMode] = useState<'writer' | 'reader' | 'private'>('writer');
  const [setupExistingUrl, setSetupExistingUrl] = useState('');

  // Transient notification
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 3500);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  const store = useFinanceStore({
    activeMonthKey,
    dateRange,
    user,
    accessToken,
    unlockedGroupIds,
    onAuthExpired: handleAuthExpired,
    onRequireConfirmation: setPendingConfirm,
    onNotify: notify,
  });

  const sharedSheetIdFromUrl = (() => {
    try {
      const val = new URLSearchParams(window.location.search).get('sheet');
      return val ? parseSpreadsheetId(val) : null;
    } catch {
      return null;
    }
  })();

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-teal-700" />
          <span>Memeriksa sesi akun Google...</span>
        </div>
      </div>
    );
  }

  if (needsAuth || !user || !accessToken) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
        sharedSheetIdFromUrl={sharedSheetIdFromUrl}
      />
    );
  }

  const handleOpenNewTransaction = (defaultDate?: string, defaultWalletId?: string) => {
    setEditingTx(null);
    setModalDefaultDate(defaultDate);
    setModalDefaultWalletId(defaultWalletId);
    setModalOpen(true);
  };

  const handleEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setModalDefaultDate(undefined);
    setModalDefaultWalletId(undefined);
    setModalOpen(true);
  };

  const handleSaveTransaction = async (
    data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => {
    if (editingId) {
      store.updateTransaction(editingId, data);
    } else {
      await store.addTransaction(data);
    }
  };

  const handleExportPDF = () => {
    exportToPDF({
      periodLabel,
      periodFileKey,
      profileName: store.state.profile.name,
      totalNetWorth: store.totalNetWorth,
      summary: store.monthSummary,
      transactions: store.monthTransactions,
      expenseByCategory: store.expenseByCategory,
      budgetStatuses: store.budgetStatuses,
      categoryMap: store.categoryMap,
      walletMap: store.walletMap,
    });
    notify('Laporan PDF berhasil diunduh.');
  };

  const handleExportExcel = () => {
    exportToExcel({
      periodLabel,
      periodFileKey,
      profileName: store.state.profile.name,
      totalNetWorth: store.totalNetWorth,
      summary: store.monthSummary,
      transactions: store.monthTransactions,
      expenseByCategory: store.expenseByCategory,
      budgetStatuses: store.budgetStatuses,
      categoryMap: store.categoryMap,
      walletMap: store.walletMap,
    });
    notify('Laporan Excel (.xlsx) berhasil diunduh.');
  };

  const handleProceedConfirmation = async () => {
    if (!pendingConfirm) return;
    setIsConfirmBusy(true);
    try {
      await pendingConfirm.onConfirm();
    } finally {
      setIsConfirmBusy(false);
      setPendingConfirm(null);
    }
  };

  const handleInitialCreateSheet = async (e: FormEvent) => {
    e.preventDefault();
    await store.createSpreadsheet(setupSheetTitle, setupShareMode);
  };

  const handleInitialConnectSheet = async (e: FormEvent) => {
    e.preventDefault();
    if (!setupExistingUrl.trim()) return;
    await store.connectSpreadsheet(setupExistingUrl.trim());
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        dateRange={dateRange}
        onChangeDateRange={setDateRange}
        walletGroups={store.state.walletGroups}
        activeGroupId={activeGroupId}
        unlockedGroupIds={unlockedGroupIds}
        onSelectWalletGroup={setActiveGroupId}
        totalNetWorth={store.totalNetWorth}
        userName={user.displayName || 'Pengguna Google'}
        userEmail={user.email || ''}
        spreadsheetInfo={store.spreadsheetInfo}
        onOpenSpreadsheetManager={() => {
          store.refreshDriveList();
          setSheetMgrOpen(true);
        }}
        onSignOut={handleSignOut}
        isDark={isDark}
        onToggleDark={() => setIsDark((d) => !d)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeTab={activeTab}
          periodLabel={periodShortLabel}
          isSyncing={store.isSyncing || store.isLoadingSheet}
          hasConnectedSheet={Boolean(store.spreadsheetInfo)}
          onSyncNow={() => store.syncNow(false)}
          onOpenSpreadsheetManager={() => {
            store.refreshDriveList();
            setSheetMgrOpen(true);
          }}
          onOpenNewTransaction={() => handleOpenNewTransaction()}
          onExportPDF={handleExportPDF}
          onExportExcel={handleExportExcel}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 pb-16 lg:pb-8">
          {store.isLoadingSheet ? (
            <div className="space-y-4 sm:space-y-6">
              <div className="h-20 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                {[1, 2, 3, 4].map((k) => (
                  <div
                    key={k}
                    className="h-24 sm:h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
            </div>
          ) : store.needsSpreadsheetSetup || !store.spreadsheetInfo ? (
            <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    Siapkan Database Google Sheets Anda
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Pilih untuk membuat Google Spreadsheet baru yang dapat dibagikan ke semua orang, atau hubungkan spreadsheet yang sudah ada.
                  </p>
                </div>
              </div>

              {store.sheetError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-200">
                  {store.sheetError}
                </div>
              )}

              <form onSubmit={handleInitialCreateSheet} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Nama Google Spreadsheet Baru
                  </label>
                  <input
                    type="text"
                    value={setupSheetTitle}
                    onChange={(e) => setSetupSheetTitle(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Pengaturan Akses Semua Orang
                  </label>
                  <select
                    value={setupShareMode}
                    onChange={(e) =>
                      setSetupShareMode(e.target.value as 'writer' | 'reader' | 'private')
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="writer">
                      Publik (Semua orang dengan link dapat melihat & mengedit)
                    </option>
                    <option value="reader">
                      Publik (Semua orang dengan link hanya dapat melihat)
                    </option>
                    <option value="private">Privat (Hanya akun saya)</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={store.isSyncing}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {store.isSyncing
                      ? 'Membuat Database Spreadsheet...'
                      : 'Buat Database Google Sheets'}
                  </span>
                </button>
              </form>

              <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-teal-600" />
                  <span>Atau hubungkan Spreadsheet yang sudah dibagikan:</span>
                </p>
                <form onSubmit={handleInitialConnectSheet} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={setupExistingUrl}
                    onChange={(e) => setSetupExistingUrl(e.target.value)}
                    placeholder="Tempel link Google Sheets atau Spreadsheet ID..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={store.isSyncing}
                    className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    Hubungkan
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  monthKey={activeMonthKey}
                  periodLabel={periodShortLabel}
                  totalNetWorth={store.totalNetWorth}
                  netWorthBreakdown={store.netWorthBreakdown}
                  summary={store.monthSummary}
                  previousSummary={store.previousMonthSummary}
                  monthlySeries={store.getMonthlySeries(6)}
                  expenseByCategory={store.expenseByCategory}
                  budgetStatuses={store.budgetStatuses}
                  recentTransactions={store.monthTransactions}
                  walletsWithBalance={store.walletsWithBalance}
                  categoryMap={store.categoryMap}
                  walletMap={store.walletMap}
                  spreadsheetInfo={store.spreadsheetInfo}
                  onNavigate={setActiveTab}
                  onOpenNewTransaction={() => handleOpenNewTransaction()}
                  onEditTransaction={handleEditTransaction}
                  onOpenSpreadsheetManager={() => {
                    store.refreshDriveList();
                    setSheetMgrOpen(true);
                  }}
                />
              )}

              {activeTab === 'transactions' && (
                <TransactionsView
                  monthKey={activeMonthKey}
                  periodLabel={periodLabel}
                  transactions={store.monthTransactions}
                  categories={store.state.categories}
                  wallets={store.state.wallets}
                  categoryMap={store.categoryMap}
                  walletMap={store.walletMap}
                  summary={store.monthSummary}
                  onEdit={handleEditTransaction}
                  onDelete={store.deleteTransaction}
                  onNewTransaction={handleOpenNewTransaction}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsView
                  periodLabel={periodLabel}
                  summary={store.monthSummary}
                  getMonthlySeries={store.getMonthlySeries}
                  dailySeries={store.dailySeries}
                  expenseByCategory={store.expenseByCategory}
                  incomeByCategory={store.incomeByCategory}
                  onExportPDF={handleExportPDF}
                  onExportExcel={handleExportExcel}
                />
              )}

              {activeTab === 'budgets' && (
                <BudgetView
                  dateRange={dateRange}
                  periodLabel={periodLabel}
                  categories={store.state.categories}
                  budgetStatuses={store.budgetStatuses}
                  totalExpense={store.monthSummary.expense}
                  onUpsertBudget={store.upsertBudget}
                />
              )}

              {activeTab === 'wallets' && (
                <WalletsAndCategoriesView
                  state={store.state}
                  walletsWithBalance={store.walletsWithBalance}
                  walletGroups={store.state.walletGroups}
                  activeGroupId={activeGroupId}
                  onChangeActiveGroupId={setActiveGroupId}
                  unlockedGroupIds={unlockedGroupIds}
                  onUnlockGroup={handleUnlockGroup}
                  onLockGroup={handleLockGroup}
                  userEmail={user.email || ''}
                  onReauthenticateCreator={handleReauthenticateCreator}
                  onRefreshGooglePermissions={handleRefreshGooglePermissions}
                  onSendResetCodeEmail={handleSendResetCodeEmail}
                  onSendPasswordChangedEmail={handleSendPasswordChangedEmail}
                  onSendResetRequestEmail={handleSendResetRequestEmail}
                  onRequireConfirmation={setPendingConfirm}
                  allTransactions={store.allTransactions}
                  activeMonthKey={activeMonthKey}
                  categoryMap={store.categoryMap}
                  walletMap={store.walletMap}
                  onAddWalletGroup={store.addWalletGroup}
                  onUpdateWalletGroup={store.updateWalletGroup}
                  onDeleteWalletGroup={store.deleteWalletGroup}
                  onAddWallet={store.addWallet}
                  onUpdateWallet={store.updateWallet}
                  onDeleteWallet={store.deleteWallet}
                  onReorderWallets={store.reorderWallets}
                  onAddCategory={store.addCategory}
                  onUpdateCategory={store.updateCategory}
                  onDeleteCategory={store.deleteCategory}
                  onReorderCategories={store.reorderCategories}
                  onNewTransactionForWallet={(walId) =>
                    handleOpenNewTransaction(undefined, walId)
                  }
                  onEditTransaction={handleEditTransaction}
                  onDeleteTransaction={store.deleteTransaction}
                  onNotify={notify}
                />
              )}

              {activeTab === 'backup' && (
                <BackupView
                  state={store.state}
                  spreadsheetInfo={store.spreadsheetInfo}
                  onOpenSpreadsheetManager={() => {
                    store.refreshDriveList();
                    setSheetMgrOpen(true);
                  }}
                  onClearAllTransactions={store.clearAllTransactions}
                  onImportJson={store.importBackupJson}
                  onNotify={notify}
                />
              )}
            </>
          )}
        </main>
      </div>

      <TransactionModal
        open={modalOpen}
        editingTransaction={editingTx}
        categories={store.state.categories}
        wallets={store.walletsWithBalance}
        budgetStatuses={store.budgetStatuses}
        defaultDate={modalDefaultDate}
        defaultWalletId={modalDefaultWalletId}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveTransaction}
      />

      <SpreadsheetManagerModal
        open={sheetMgrOpen}
        spreadsheetInfo={store.spreadsheetInfo}
        availableSheets={store.availableSheets}
        isBusy={store.isSyncing || store.isLoadingSheet}
        onClose={() => setSheetMgrOpen(false)}
        onCreateSpreadsheet={store.createSpreadsheet}
        onConnectSpreadsheet={store.connectSpreadsheet}
        onChangeSharing={store.changeSharingMode}
        onRefreshList={store.refreshDriveList}
        onNotify={notify}
      />

      <ConfirmSheetActionModal
        pending={pendingConfirm}
        isBusy={isConfirmBusy}
        onCancel={() => setPendingConfirm(null)}
        onProceed={handleProceedConfirmation}
      />

      <MobileBottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 lg:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-medium shadow-lg text-center sm:text-left"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
