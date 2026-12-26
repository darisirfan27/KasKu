import { User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PendingConfirmation } from '../components/ConfirmSheetActionModal';
import { DEFAULT_CATEGORIES, DEFAULT_WALLET_GROUPS, DEFAULT_WALLETS } from '../data/defaults';
import { UnauthorizedError } from '../services/googleAuth';
import {
  appendTransactionToSheet,
  createDatabaseSpreadsheet,
  deleteTransactionFromSheet,
  DriveSpreadsheetItem,
  ensureDatabaseTabs,
  getSpreadsheetInfo,
  listAppSpreadsheets,
  overwriteBudgetsSheet,
  overwriteCategoriesSheet,
  overwriteFullDatabaseToSheet,
  overwriteTransactionsSheet,
  overwriteWalletGroupsSheet,
  overwriteWalletsSheet,
  parseSpreadsheetId,
  readDatabaseFromSpreadsheet,
  setSpreadsheetPublicAccess,
  SpreadsheetInfo,
  updateTransactionInSheet,
} from '../services/sheetsDb';
import {
  BudgetPlan,
  Category,
  DateRangeFilter,
  FinanceState,
  Transaction,
  WalletAccount,
  WalletGroup,
} from '../types/finance';
import { hashSubMenuPassword } from '../utils/crypto';
import {
  addDaysToIso,
  formatDateGroupId,
  formatShortDayMonthId,
  getMonthDateBounds,
  getMonthKey,
  getPeriodDaysCount,
  getPreviousDateRange,
  getRecentMonthKeys,
} from '../utils/format';

export interface WalletWithBalance extends WalletAccount {
  currentBalance: number;
  monthIncome: number;
  monthExpense: number;
  transactionCount: number;
}

export interface CategoryBreakdownItem {
  category: Category;
  total: number;
  count: number;
  percentage: number;
}

export interface BudgetStatusItem {
  budget: BudgetPlan;
  category: Category | null;
  spent: number;
  remaining: number;
  percentage: number;
  status: 'safe' | 'warning' | 'exceeded';
}

interface UseFinanceStoreOptions {
  activeMonthKey: string;
  dateRange: DateRangeFilter;
  user: User | null;
  accessToken: string | null;
  unlockedGroupIds?: Set<string>;
  onAuthExpired: () => void;
  onRequireConfirmation: (pending: PendingConfirmation) => void;
  onNotify: (msg: string) => void;
}

function getLastSheetStorageKey(uid: string): string {
  return `kasku_sheet_id_${uid}`;
}

function getSheetIdFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('sheet');
    return val ? parseSpreadsheetId(val) : null;
  } catch {
    return null;
  }
}

export function useFinanceStore({
  activeMonthKey,
  dateRange,
  user,
  accessToken,
  unlockedGroupIds,
  onAuthExpired,
  onRequireConfirmation,
  onNotify,
}: UseFinanceStoreOptions) {
  const [state, setState] = useState<FinanceState>({
    profile: {
      name: user?.displayName || 'Pengguna Google',
      email: user?.email || '',
      currency: 'IDR',
    },
    walletGroups: DEFAULT_WALLET_GROUPS,
    wallets: [],
    categories: [],
    transactions: [],
    budgets: [],
    lastUpdated: Date.now(),
  });

  const [spreadsheetInfo, setSpreadsheetInfo] = useState<SpreadsheetInfo | null>(null);
  const [availableSheets, setAvailableSheets] = useState<DriveSpreadsheetItem[]>([]);
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [needsSpreadsheetSetup, setNeedsSpreadsheetSetup] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;

  const spreadsheetIdRef = useRef<string | null>(null);
  spreadsheetIdRef.current = spreadsheetInfo?.id ?? null;

  const spreadsheetInfoRef = useRef<SpreadsheetInfo | null>(null);
  spreadsheetInfoRef.current = spreadsheetInfo;

  const isWritingRef = useRef(false);
  const isSyncingRef = useRef(false);

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof UnauthorizedError) {
        onAuthExpired();
        return;
      }
      const msg = err instanceof Error ? err.message : fallbackMessage;
      setSheetError(msg);
      onNotify(msg);
    },
    [onAuthExpired, onNotify]
  );

  const loadSpreadsheetById = useCallback(
    async (sheetId: string, token: string, uid: string) => {
      setIsLoadingSheet(true);
      setSheetError(null);
      try {
        const info = await ensureDatabaseTabs(
          token,
          sheetId,
          DEFAULT_WALLETS,
          DEFAULT_CATEGORIES,
          DEFAULT_WALLET_GROUPS
        );
        const dbData = await readDatabaseFromSpreadsheet(token, info.id);
        setSpreadsheetInfo(info);
        setNeedsSpreadsheetSetup(false);
        setState({
          profile: {
            name: user?.displayName || 'Pengguna Google',
            email: user?.email || '',
            currency: 'IDR',
          },
          walletGroups:
            dbData.walletGroups.length > 0
              ? dbData.walletGroups
              : DEFAULT_WALLET_GROUPS,
          wallets: dbData.wallets.length > 0 ? dbData.wallets : DEFAULT_WALLETS,
          categories:
            dbData.categories.length > 0 ? dbData.categories : DEFAULT_CATEGORIES,
          transactions: dbData.transactions,
          budgets: dbData.budgets,
          lastUpdated: Date.now(),
        });

        try {
          localStorage.setItem(getLastSheetStorageKey(uid), info.id);
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set('sheet', info.id);
          window.history.replaceState({}, '', nextUrl.toString());
        } catch {
          // ignore history/storage failures
        }
      } catch (err) {
        handleApiError(err, 'Gagal memuat data dari Google Sheets.');
      } finally {
        setIsLoadingSheet(false);
      }
    },
    [handleApiError, user?.displayName, user?.email]
  );

  const refreshDriveList = useCallback(async () => {
    if (!accessToken) return;
    try {
      const files = await listAppSpreadsheets(accessToken);
      setAvailableSheets(files);
    } catch (err) {
      if (err instanceof UnauthorizedError) onAuthExpired();
    }
  }, [accessToken, onAuthExpired]);

  // Initial load when authenticated
  useEffect(() => {
    if (!user || !accessToken) {
      setSpreadsheetInfo(null);
      setAvailableSheets([]);
      setNeedsSpreadsheetSetup(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setIsLoadingSheet(true);
      setSheetError(null);
      try {
        let files: DriveSpreadsheetItem[] = [];
        try {
          files = await listAppSpreadsheets(accessToken);
        } catch (err) {
          if (err instanceof UnauthorizedError) throw err;
          // Continue so shared ?sheet=<id> links still load even if Drive listing fails
        }
        if (cancelled) return;
        setAvailableSheets(files);

        const urlSheetId = getSheetIdFromUrl();
        const savedSheetId = localStorage.getItem(getLastSheetStorageKey(user.uid));
        const targetId = urlSheetId || savedSheetId || files[0]?.id || null;

        if (targetId) {
          await loadSpreadsheetById(targetId, accessToken, user.uid);
        } else {
          setNeedsSpreadsheetSetup(true);
          setState({
            profile: {
              name: user.displayName || 'Pengguna Google',
              email: user.email || '',
              currency: 'IDR',
            },
            walletGroups: DEFAULT_WALLET_GROUPS,
            wallets: DEFAULT_WALLETS,
            categories: DEFAULT_CATEGORIES,
            transactions: [],
            budgets: [],
            lastUpdated: Date.now(),
          });
        }
      } catch (err) {
        if (!cancelled) {
          handleApiError(err, 'Gagal memeriksa daftar spreadsheet Google Drive.');
        }
      } finally {
        if (!cancelled) setIsLoadingSheet(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, accessToken, loadSpreadsheetById, handleApiError]);

  const applyFreshSheetData = useCallback(
    (
      dbData: Awaited<ReturnType<typeof readDatabaseFromSpreadsheet>>
    ) => {
      setState((prev) => ({
        ...prev,
        walletGroups:
          dbData.walletGroups.length > 0
            ? dbData.walletGroups
            : prev.walletGroups.length > 0
              ? prev.walletGroups
              : DEFAULT_WALLET_GROUPS,
        wallets: dbData.wallets.length > 0 ? dbData.wallets : prev.wallets,
        categories: dbData.categories.length > 0 ? dbData.categories : prev.categories,
        transactions: dbData.transactions,
        budgets: dbData.budgets,
        lastUpdated: Date.now(),
      }));
    },
    []
  );

  const syncNow = useCallback(
    async (silent = false) => {
      const sheetId = spreadsheetIdRef.current;
      if (!accessToken || !sheetId) return;
      if (silent && (isWritingRef.current || isSyncingRef.current)) return;
      isSyncingRef.current = true;
      if (!silent) setIsSyncing(true);
      try {
        const dbData = await readDatabaseFromSpreadsheet(accessToken, sheetId);
        if (!isWritingRef.current || !silent) {
          applyFreshSheetData(dbData);
        }
        setSheetError(null);
        if (!silent) onNotify('Data disinkronkan dari Google Sheets.');
      } catch (err) {
        if (!silent || err instanceof UnauthorizedError) {
          handleApiError(err, 'Gagal menyinkronkan data dari Google Sheets.');
        }
      } finally {
        isSyncingRef.current = false;
        if (!silent) setIsSyncing(false);
      }
    },
    [accessToken, applyFreshSheetData, handleApiError, onNotify]
  );

  // Real-time background polling every 6s when connected & tab visible + immediate focus sync
  useEffect(() => {
    if (!accessToken || !spreadsheetInfo?.id) return;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncNow(true);
      }
    }, 6000);
    const handleFocus = () => syncNow(true);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncNow(true);
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [accessToken, spreadsheetInfo?.id, syncNow]);

  // Create new shared spreadsheet
  const createSpreadsheet = useCallback(
    async (title: string, shareMode: 'writer' | 'reader' | 'private') => {
      if (!accessToken || !user) return;
      setIsSyncing(true);
      setSheetError(null);
      try {
        const info = await createDatabaseSpreadsheet(
          accessToken,
          title,
          shareMode,
          DEFAULT_WALLETS,
          DEFAULT_CATEGORIES,
          DEFAULT_WALLET_GROUPS
        );
        setSpreadsheetInfo(info);
        setNeedsSpreadsheetSetup(false);
        setState((prev) => ({
          ...prev,
          walletGroups: DEFAULT_WALLET_GROUPS,
          wallets: DEFAULT_WALLETS,
          categories: DEFAULT_CATEGORIES,
          transactions: [],
          budgets: [],
          lastUpdated: Date.now(),
        }));
        localStorage.setItem(getLastSheetStorageKey(user.uid), info.id);
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('sheet', info.id);
        window.history.replaceState({}, '', nextUrl.toString());
        await refreshDriveList();
        onNotify(
          shareMode === 'private'
            ? `Spreadsheet "${info.name}" berhasil dibuat.`
            : `Spreadsheet "${info.name}" dibuat & terbuka untuk semua orang.`
        );
      } catch (err) {
        handleApiError(err, 'Gagal membuat spreadsheet baru di Google Sheets.');
      } finally {
        setIsSyncing(false);
      }
    },
    [accessToken, user, refreshDriveList, handleApiError, onNotify]
  );

  const connectSpreadsheet = useCallback(
    async (inputIdOrUrl: string) => {
      if (!accessToken || !user) return;
      const sheetId = parseSpreadsheetId(inputIdOrUrl);
      if (!sheetId) {
        onNotify('Masukkan URL atau ID Google Spreadsheet yang valid.');
        return;
      }
      await loadSpreadsheetById(sheetId, accessToken, user.uid);
      await refreshDriveList();
      onNotify('Berhasil terhubung ke Google Spreadsheet.');
    },
    [accessToken, user, loadSpreadsheetById, refreshDriveList, onNotify]
  );

  const changeSharingMode = useCallback(
    (mode: 'writer' | 'reader' | 'private') => {
      if (!accessToken || !spreadsheetInfo) return;
      const label =
        mode === 'writer'
          ? 'Publik: Semua orang dengan link dapat melihat & mengedit'
          : mode === 'reader'
            ? 'Publik: Semua orang dengan link hanya dapat melihat'
            : 'Privat: Hanya Anda yang dapat mengakses';

      onRequireConfirmation({
        title: 'Ubah Izin Akses Spreadsheet?',
        description: `Anda akan mengubah izin akses "${spreadsheetInfo.name}" di Google Drive menjadi: ${label}.`,
        confirmLabel: 'Ubah Izin Akses',
        onConfirm: async () => {
          setIsSyncing(true);
          try {
            await setSpreadsheetPublicAccess(accessToken, spreadsheetInfo.id, mode);
            const updated = await getSpreadsheetInfo(accessToken, spreadsheetInfo.id);
            setSpreadsheetInfo(updated);
            onNotify('Izin akses Google Spreadsheet diperbarui.');
          } catch (err) {
            handleApiError(err, 'Gagal mengubah izin akses spreadsheet.');
          } finally {
            setIsSyncing(false);
          }
        },
      });
    },
    [accessToken, spreadsheetInfo, onRequireConfirmation, handleApiError, onNotify]
  );

  // Transaction CRUD synced atomically to Google Sheets
  const addTransaction = useCallback(
    async (input: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => {
      if (!accessToken || !spreadsheetInfo) {
        onNotify('Hubungkan Google Spreadsheet terlebih dahulu.');
        return null;
      }
      const now = Date.now();
      const tx: Transaction = {
        ...input,
        id: `tx-${now}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: now,
        updatedAt: now,
        createdBy: user?.email ?? undefined,
      };
      isWritingRef.current = true;
      setIsSyncing(true);
      try {
        await appendTransactionToSheet(
          accessToken,
          spreadsheetInfo.id,
          tx,
          user?.email ?? undefined
        );
        const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        applyFreshSheetData(fresh);
        onNotify('Transaksi tersimpan ke Google Sheets.');
        return tx;
      } catch (err) {
        handleApiError(err, 'Gagal menyimpan transaksi ke Google Sheets.');
        return null;
      } finally {
        isWritingRef.current = false;
        setIsSyncing(false);
      }
    },
    [accessToken, spreadsheetInfo, user?.email, applyFreshSheetData, handleApiError, onNotify]
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => {
      if (!accessToken || !spreadsheetInfo) return;
      onRequireConfirmation({
        title: 'Perbarui Transaksi di Google Sheets?',
        description: `Perubahan pada transaksi ini akan langsung memperbarui baris data di spreadsheet "${spreadsheetInfo.name}" sehingga semua orang melihat data terbaru.`,
        confirmLabel: 'Perbarui di Sheets',
        onConfirm: async () => {
          isWritingRef.current = true;
          setIsSyncing(true);
          try {
            const found = await updateTransactionInSheet(
              accessToken,
              spreadsheetInfo.id,
              id,
              patch,
              user?.email ?? undefined
            );
            const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
            applyFreshSheetData(fresh);
            if (found) {
              onNotify('Transaksi berhasil diperbarui dan tersinkron ke semua pengguna.');
            } else {
              onNotify('Transaksi sudah dihapus atau berubah oleh pengguna lain. Data telah disegarkan.');
            }
          } catch (err) {
            handleApiError(err, 'Gagal memperbarui transaksi di Google Sheets.');
          } finally {
            isWritingRef.current = false;
            setIsSyncing(false);
          }
        },
      });
    },
    [
      accessToken,
      spreadsheetInfo,
      user?.email,
      applyFreshSheetData,
      onRequireConfirmation,
      handleApiError,
      onNotify,
    ]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      if (!accessToken || !spreadsheetInfo) return;
      const target = stateRef.current.transactions.find((t) => t.id === id);
      onRequireConfirmation({
        title: 'Hapus Transaksi dari Google Sheets?',
        description: `Transaksi${target?.note ? ` "${target.note}"` : ''} akan dihapus permanen dari spreadsheet "${spreadsheetInfo.name}".`,
        confirmLabel: 'Hapus Transaksi',
        destructive: true,
        onConfirm: async () => {
          isWritingRef.current = true;
          setIsSyncing(true);
          try {
            const deleted = await deleteTransactionFromSheet(
              accessToken,
              spreadsheetInfo.id,
              id,
              spreadsheetInfoRef.current?.sheetIds['Transaksi']
            );
            const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
            applyFreshSheetData(fresh);
            onNotify(
              deleted
                ? 'Transaksi dihapus dari Google Sheets.'
                : 'Transaksi sudah tidak ada di spreadsheet. Data disegarkan.'
            );
          } catch (err) {
            handleApiError(err, 'Gagal menghapus transaksi dari Google Sheets.');
          } finally {
            isWritingRef.current = false;
            setIsSyncing(false);
          }
        },
      });
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, onRequireConfirmation, handleApiError, onNotify]
  );

  // Wallet CRUD (read-modify-write so concurrent changes stay intact)
  const addWallet = useCallback(
    async (input: Omit<WalletAccount, 'id'>) => {
      if (!accessToken || !spreadsheetInfo) return null;
      const wallet: WalletAccount = {
        ...input,
        id: `wal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      isWritingRef.current = true;
      setIsSyncing(true);
      try {
        const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        const baseWallets = latest.wallets.length > 0 ? latest.wallets : stateRef.current.wallets;
        const nextWallets = [...baseWallets, wallet];
        await overwriteWalletsSheet(accessToken, spreadsheetInfo.id, nextWallets);
        const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        applyFreshSheetData(fresh);
        onNotify('Dompet baru tersimpan ke Google Sheets.');
        return wallet;
      } catch (err) {
        handleApiError(err, 'Gagal menambah dompet ke Google Sheets.');
        return null;
      } finally {
        isWritingRef.current = false;
        setIsSyncing(false);
      }
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, handleApiError, onNotify]
  );

  const updateWallet = useCallback(
    (id: string, patch: Partial<Omit<WalletAccount, 'id'>>) => {
      if (!accessToken || !spreadsheetInfo) return;
      onRequireConfirmation({
        title: 'Ubah Data Dompet di Google Sheets?',
        description: `Perubahan data atau pengaturan perhitungan saldo dompet akan disimpan ke tab Dompet pada "${spreadsheetInfo.name}".`,
        confirmLabel: 'Simpan Perubahan',
        onConfirm: async () => {
          isWritingRef.current = true;
          setIsSyncing(true);
          try {
            const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
            const baseWallets = latest.wallets.length > 0 ? latest.wallets : stateRef.current.wallets;
            const nextWallets = baseWallets.map((w) =>
              w.id === id ? { ...w, ...patch } : w
            );
            await overwriteWalletsSheet(accessToken, spreadsheetInfo.id, nextWallets);
            const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
            applyFreshSheetData(fresh);
            onNotify('Data dompet di Google Sheets diperbarui.');
          } catch (err) {
            handleApiError(err, 'Gagal mengubah dompet di Google Sheets.');
          } finally {
            isWritingRef.current = false;
            setIsSyncing(false);
          }
        },
      });
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, onRequireConfirmation, handleApiError, onNotify]
  );

  const deleteWallet = useCallback(
    (id: string) => {
      if (!accessToken || !spreadsheetInfo || stateRef.current.wallets.length <= 1) return;
      const target = stateRef.current.wallets.find((w) => w.id === id);
      onRequireConfirmation({
        title: 'Hapus Dompet dari Google Sheets?',
        description: `Dompet "${target?.name ?? ''}" akan dihapus dari spreadsheet "${spreadsheetInfo.name}".`,
        confirmLabel: 'Hapus Dompet',
        destructive: true,
        onConfirm: async () => {
          isWritingRef.current = true;
          setIsSyncing(true);
          try {
            const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
            const baseWallets = latest.wallets.length > 0 ? latest.wallets : stateRef.current.wallets;
            if (baseWallets.length <= 1) {
              onNotify('Minimal harus tersisa satu dompet aktif.');
              return;
            }
            const nextWallets = baseWallets.filter((w) => w.id !== id);
            await overwriteWalletsSheet(accessToken, spreadsheetInfo.id, nextWallets);
            const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
            applyFreshSheetData(fresh);
            onNotify('Dompet dihapus dari Google Sheets.');
          } catch (err) {
            handleApiError(err, 'Gagal menghapus dompet dari Google Sheets.');
          } finally {
            isWritingRef.current = false;
            setIsSyncing(false);
          }
        },
      });
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, onRequireConfirmation, handleApiError, onNotify]
  );

  const reorderWallets = useCallback(
    async (orderedIds: string[]) => {
      if (!accessToken || !spreadsheetInfo || orderedIds.length <= 1) return;
      const reorderList = (list: WalletAccount[]): WalletAccount[] => {
        const map = new Map(list.map((w) => [w.id, w]));
        const next: WalletAccount[] = [];
        for (const id of orderedIds) {
          const item = map.get(id);
          if (item) {
            next.push(item);
            map.delete(id);
          }
        }
        // Keep any newly added wallets from collaborators at the end
        map.forEach((item) => next.push(item));
        return next;
      };

      // Optimistic update so rows stay where user dropped them immediately
      setState((prev) => ({
        ...prev,
        wallets: reorderList(prev.wallets),
        lastUpdated: Date.now(),
      }));

      isWritingRef.current = true;
      setIsSyncing(true);
      try {
        const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        const baseWallets = latest.wallets.length > 0 ? latest.wallets : stateRef.current.wallets;
        const nextWallets = reorderList(baseWallets);
        await overwriteWalletsSheet(accessToken, spreadsheetInfo.id, nextWallets);
        const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        applyFreshSheetData(fresh);
        onNotify('Urutan dompet tersimpan ke Google Sheets.');
      } catch (err) {
        handleApiError(err, 'Gagal menyimpan urutan dompet ke Google Sheets.');
      } finally {
        isWritingRef.current = false;
        setIsSyncing(false);
      }
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, handleApiError, onNotify]
  );

  // Wallet Group (sub-menu: Dompet 1, Dompet 2, ...) CRUD with optional salted password hash
  const addWalletGroup = useCallback(
    async (name: string, password?: string): Promise<WalletGroup | null> => {
      if (!accessToken || !spreadsheetInfo) return null;
      const trimmed = name.trim();
      if (!trimmed) return null;
      const cleanPassword = password?.trim() ?? '';
      const passwordHash = cleanPassword
        ? await hashSubMenuPassword(cleanPassword)
        : undefined;
      const newGroup: WalletGroup = {
        id: `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        passwordHash,
        createdBy: user?.email ?? undefined,
      };
      // Optimistic update so new sub-menu tab appears immediately
      setState((prev) => ({
        ...prev,
        walletGroups: [...prev.walletGroups, newGroup],
        lastUpdated: Date.now(),
      }));
      isWritingRef.current = true;
      setIsSyncing(true);
      try {
        const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        const baseGroups =
          latest.walletGroups.length > 0
            ? latest.walletGroups
            : stateRef.current.walletGroups.length > 0
              ? stateRef.current.walletGroups
              : DEFAULT_WALLET_GROUPS;
        const nextGroups = baseGroups.some((g) => g.id === newGroup.id)
          ? baseGroups
          : [...baseGroups, newGroup];
        await overwriteWalletGroupsSheet(accessToken, spreadsheetInfo.id, nextGroups);
        const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        applyFreshSheetData(fresh);
        onNotify(
          passwordHash
            ? `Sub-menu "${trimmed}" (berkata sandi) tersimpan ke Google Sheets.`
            : `Sub-menu "${trimmed}" tersimpan ke Google Sheets.`
        );
        return newGroup;
      } catch (err) {
        handleApiError(err, 'Gagal menambah sub-menu dompet ke Google Sheets.');
        return null;
      } finally {
        isWritingRef.current = false;
        setIsSyncing(false);
      }
    },
    [accessToken, spreadsheetInfo, user?.email, applyFreshSheetData, handleApiError, onNotify]
  );

  const updateWalletGroup = useCallback(
    async (
      id: string,
      name: string,
      passwordChange?: { mode: 'keep' | 'set' | 'remove'; newPassword?: string }
    ) => {
      if (!accessToken || !spreadsheetInfo) return;
      const trimmed = name.trim();
      if (!trimmed) return;

      let nextPasswordHash: string | undefined;
      if (passwordChange?.mode === 'set' && passwordChange.newPassword?.trim()) {
        nextPasswordHash = await hashSubMenuPassword(passwordChange.newPassword.trim());
      }

      const applyPatch = (g: WalletGroup): WalletGroup => {
        if (g.id !== id) return g;
        if (passwordChange?.mode === 'remove') {
          return { ...g, name: trimmed, passwordHash: undefined };
        }
        if (passwordChange?.mode === 'set' && nextPasswordHash) {
          return {
            ...g,
            name: trimmed,
            passwordHash: nextPasswordHash,
            createdBy: g.createdBy ?? (user?.email ?? undefined),
          };
        }
        return { ...g, name: trimmed };
      };

      setState((prev) => ({
        ...prev,
        walletGroups: prev.walletGroups.map(applyPatch),
        lastUpdated: Date.now(),
      }));
      isWritingRef.current = true;
      setIsSyncing(true);
      try {
        const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        const baseGroups =
          latest.walletGroups.length > 0
            ? latest.walletGroups
            : stateRef.current.walletGroups.length > 0
              ? stateRef.current.walletGroups
              : DEFAULT_WALLET_GROUPS;
        const nextGroups = baseGroups.map(applyPatch);
        await overwriteWalletGroupsSheet(accessToken, spreadsheetInfo.id, nextGroups);
        const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        applyFreshSheetData(fresh);
        onNotify(
          passwordChange?.mode === 'remove'
            ? `Kata sandi "${trimmed}" berhasil dihapus.`
            : passwordChange?.mode === 'set' && nextPasswordHash
              ? `Sub-menu "${trimmed}" & kata sandi diperbarui.`
              : `Sub-menu diubah menjadi "${trimmed}".`
        );
      } catch (err) {
        handleApiError(err, 'Gagal mengubah sub-menu di Google Sheets.');
      } finally {
        isWritingRef.current = false;
        setIsSyncing(false);
      }
    },
    [accessToken, spreadsheetInfo, user?.email, applyFreshSheetData, handleApiError, onNotify]
  );

  const deleteWalletGroup = useCallback(
    (id: string) => {
      if (!accessToken || !spreadsheetInfo) return;
      const groups = stateRef.current.walletGroups;
      if (groups.length <= 1) {
        onNotify('Minimal harus tersisa satu dompet.');
        return;
      }
      const target = groups.find((g) => g.id === id);
      const fallbackGroup = groups.find((g) => g.id !== id);
      const affectedCount = stateRef.current.wallets.filter(
        (w) => w.groupId === id
      ).length;

      onRequireConfirmation({
        title: `Hapus Dompet "${target?.name ?? ''}"?`,
        description:
          affectedCount > 0
            ? `${affectedCount} rekening di dalam dompet ini akan dipindahkan secara otomatis ke "${fallbackGroup?.name ?? 'dompet utama'}" sehingga saldo dan riwayat transaksi tetap aman.`
            : `"${target?.name ?? ''}" akan dihapus dari spreadsheet "${spreadsheetInfo.name}".`,
        confirmLabel: 'Hapus Dompet',
        destructive: true,
        onConfirm: async () => {
          isWritingRef.current = true;
          setIsSyncing(true);
          try {
            const latest = await readDatabaseFromSpreadsheet(
              accessToken,
              spreadsheetInfo.id
            );
            const baseGroups =
              latest.walletGroups.length > 0
                ? latest.walletGroups
                : stateRef.current.walletGroups;
            if (baseGroups.length <= 1) {
              onNotify('Minimal harus tersisa satu dompet.');
              return;
            }
            const nextGroups = baseGroups.filter((g) => g.id !== id);
            const nextFallbackId = nextGroups[0].id;
            const baseWallets =
              latest.wallets.length > 0 ? latest.wallets : stateRef.current.wallets;
            const movedWallets = baseWallets.map((w) =>
              w.groupId === id ? { ...w, groupId: nextFallbackId } : w
            );
            await Promise.all([
              overwriteWalletGroupsSheet(
                accessToken,
                spreadsheetInfo.id,
                nextGroups
              ),
              overwriteWalletsSheet(accessToken, spreadsheetInfo.id, movedWallets),
            ]);
            const fresh = await readDatabaseFromSpreadsheet(
              accessToken,
              spreadsheetInfo.id
            );
            applyFreshSheetData(fresh);
            onNotify(`Dompet "${target?.name ?? ''}" berhasil dihapus.`);
          } catch (err) {
            handleApiError(err, 'Gagal menghapus dompet dari Google Sheets.');
          } finally {
            isWritingRef.current = false;
            setIsSyncing(false);
          }
        },
      });
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, onRequireConfirmation, handleApiError, onNotify]
  );

  // Category CRUD (read-modify-write)
  const addCategory = useCallback(
    async (input: Omit<Category, 'id'>) => {
      if (!accessToken || !spreadsheetInfo) return null;
      const cat: Category = {
        ...input,
        id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      isWritingRef.current = true;
      setIsSyncing(true);
      try {
        const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        const baseCategories =
          latest.categories.length > 0 ? latest.categories : stateRef.current.categories;
        const nextCategories = [...baseCategories, cat];
        await overwriteCategoriesSheet(accessToken, spreadsheetInfo.id, nextCategories);
        const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        applyFreshSheetData(fresh);
        onNotify('Kategori baru tersimpan ke Google Sheets.');
        return cat;
      } catch (err) {
        handleApiError(err, 'Gagal menyimpan kategori ke Google Sheets.');
        return null;
      } finally {
        isWritingRef.current = false;
        setIsSyncing(false);
      }
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, handleApiError, onNotify]
  );

  const updateCategory = useCallback(
    (id: string, patch: Partial<Omit<Category, 'id'>>) => {
      if (!accessToken || !spreadsheetInfo) return;
      const target = stateRef.current.categories.find((c) => c.id === id);
      onRequireConfirmation({
        title: 'Ubah Kategori di Google Sheets?',
        description: `Perubahan pada kategori "${target?.name ?? ''}" akan disimpan ke tab Kategori pada "${spreadsheetInfo.name}".`,
        confirmLabel: 'Simpan Perubahan',
        onConfirm: async () => {
          isWritingRef.current = true;
          setIsSyncing(true);
          try {
            const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
            const baseCategories =
              latest.categories.length > 0 ? latest.categories : stateRef.current.categories;
            const nextCategories = baseCategories.map((c) =>
              c.id === id ? { ...c, ...patch } : c
            );
            await overwriteCategoriesSheet(
              accessToken,
              spreadsheetInfo.id,
              nextCategories
            );
            const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
            applyFreshSheetData(fresh);
            onNotify('Kategori di Google Sheets berhasil diperbarui.');
          } catch (err) {
            handleApiError(err, 'Gagal mengubah kategori di Google Sheets.');
          } finally {
            isWritingRef.current = false;
            setIsSyncing(false);
          }
        },
      });
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, onRequireConfirmation, handleApiError, onNotify]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      if (!accessToken || !spreadsheetInfo) return;
      const target = stateRef.current.categories.find((c) => c.id === id);
      const sameTypeCount = target
        ? stateRef.current.categories.filter((c) => c.type === target.type).length
        : 2;
      if (sameTypeCount <= 1) {
        onNotify('Minimal harus tersisa satu kategori untuk tipe ini.');
        return;
      }
      onRequireConfirmation({
        title: 'Hapus Kategori dari Google Sheets?',
        description: `Kategori "${target?.name ?? ''}" akan dihapus dari spreadsheet "${spreadsheetInfo.name}". Transaksi lama dengan kategori ini tetap aman.`,
        confirmLabel: 'Hapus Kategori',
        destructive: true,
        onConfirm: async () => {
          isWritingRef.current = true;
          setIsSyncing(true);
          try {
            const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
            const baseCategories =
              latest.categories.length > 0 ? latest.categories : stateRef.current.categories;
            const liveTarget = baseCategories.find((c) => c.id === id);
            if (
              liveTarget &&
              baseCategories.filter((c) => c.type === liveTarget.type).length <= 1
            ) {
              onNotify('Minimal harus tersisa satu kategori untuk tipe ini.');
              return;
            }
            const nextCategories = baseCategories.filter((c) => c.id !== id);
            await overwriteCategoriesSheet(
              accessToken,
              spreadsheetInfo.id,
              nextCategories
            );
            const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
            applyFreshSheetData(fresh);
            onNotify('Kategori dihapus dari Google Sheets.');
          } catch (err) {
            handleApiError(err, 'Gagal menghapus kategori dari Google Sheets.');
          } finally {
            isWritingRef.current = false;
            setIsSyncing(false);
          }
        },
      });
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, onRequireConfirmation, handleApiError, onNotify]
  );

  const reorderCategories = useCallback(
    async (orderedIds: string[]) => {
      if (!accessToken || !spreadsheetInfo || orderedIds.length <= 1) return;
      const reorderList = (list: Category[]): Category[] => {
        const map = new Map(list.map((c) => [c.id, c]));
        const next: Category[] = [];
        for (const id of orderedIds) {
          const item = map.get(id);
          if (item) {
            next.push(item);
            map.delete(id);
          }
        }
        // Keep any newly added categories from collaborators at the end
        map.forEach((item) => next.push(item));
        return next;
      };

      setState((prev) => ({
        ...prev,
        categories: reorderList(prev.categories),
        lastUpdated: Date.now(),
      }));

      isWritingRef.current = true;
      setIsSyncing(true);
      try {
        const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        const baseCategories =
          latest.categories.length > 0 ? latest.categories : stateRef.current.categories;
        const nextCategories = reorderList(baseCategories);
        await overwriteCategoriesSheet(
          accessToken,
          spreadsheetInfo.id,
          nextCategories
        );
        const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
        applyFreshSheetData(fresh);
        onNotify('Urutan kategori tersimpan ke Google Sheets.');
      } catch (err) {
        handleApiError(err, 'Gagal menyimpan urutan kategori ke Google Sheets.');
      } finally {
        isWritingRef.current = false;
        setIsSyncing(false);
      }
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, handleApiError, onNotify]
  );

  // Budget CRUD (read-modify-write)
  const upsertBudget = useCallback(
    (
      monthKey: string,
      categoryId: string,
      limitAmount: number,
      startDate?: string,
      endDate?: string,
      budgetId?: string
    ) => {
      if (!accessToken || !spreadsheetInfo) return;
      const matchesTarget = (b: BudgetPlan) =>
        budgetId ? b.id === budgetId : b.monthKey === monthKey && b.categoryId === categoryId;
      const existingBudget = stateRef.current.budgets.find(matchesTarget);
      const isRemoving = limitAmount <= 0;
      const isUpdating = Boolean(existingBudget);
      const periodText =
        startDate && endDate
          ? `${startDate} s.d. ${endDate}`
          : existingBudget?.startDate && existingBudget?.endDate
            ? `${existingBudget.startDate} s.d. ${existingBudget.endDate}`
            : `bulan ${existingBudget?.monthKey ?? monthKey}`;

      const executeWrite = async () => {
        isWritingRef.current = true;
        setIsSyncing(true);
        try {
          const latest = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
          const baseBudgets = latest.budgets;
          const liveIdx = baseBudgets.findIndex(matchesTarget);
          let nextBudgets: BudgetPlan[];
          if (isRemoving) {
            nextBudgets = baseBudgets.filter((b) => !matchesTarget(b));
          } else if (liveIdx >= 0) {
            nextBudgets = [...baseBudgets];
            const prev = nextBudgets[liveIdx];
            nextBudgets[liveIdx] = {
              ...prev,
              limitAmount,
              startDate: startDate !== undefined ? startDate || undefined : prev.startDate,
              endDate: endDate !== undefined ? endDate || undefined : prev.endDate,
            };
          } else {
            const baseId = `bud-${monthKey}-${categoryId}`;
            const uniqueId = baseBudgets.some((b) => b.id === baseId)
              ? `${baseId}-${Date.now().toString(36)}`
              : baseId;
            nextBudgets = [
              ...baseBudgets,
              {
                id: uniqueId,
                monthKey,
                categoryId,
                limitAmount,
                ...(startDate ? { startDate } : {}),
                ...(endDate ? { endDate } : {}),
              },
            ];
          }
          await overwriteBudgetsSheet(accessToken, spreadsheetInfo.id, nextBudgets);
          const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
          applyFreshSheetData(fresh);
          onNotify(
            isRemoving
              ? 'Batas anggaran dihapus dari Google Sheets.'
              : 'Batas anggaran tersimpan ke Google Sheets.'
          );
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan anggaran ke Google Sheets.');
        } finally {
          isWritingRef.current = false;
          setIsSyncing(false);
        }
      };

      if (isRemoving || isUpdating) {
        onRequireConfirmation({
          title: isRemoving
            ? 'Hapus Batas Anggaran dari Google Sheets?'
            : 'Perbarui Batas Anggaran di Google Sheets?',
          description: isRemoving
            ? `Anggaran untuk kategori ini pada periode ${periodText} akan dihapus dari "${spreadsheetInfo.name}".`
            : `Batas anggaran untuk periode ${periodText} akan diperbarui pada "${spreadsheetInfo.name}".`,
          confirmLabel: isRemoving ? 'Hapus Batas' : 'Simpan Batas',
          destructive: isRemoving,
          onConfirm: executeWrite,
        });
      } else {
        executeWrite();
      }
    },
    [accessToken, spreadsheetInfo, applyFreshSheetData, onRequireConfirmation, handleApiError, onNotify]
  );

  const clearAllTransactions = useCallback(() => {
    if (!accessToken || !spreadsheetInfo) return;
    onRequireConfirmation({
      title: 'Kosongkan Seluruh Transaksi & Anggaran?',
      description: `Semua catatan pada tab Transaksi dan Anggaran di spreadsheet "${spreadsheetInfo.name}" akan dihapus permanen. Tindakan ini memengaruhi semua pengguna yang mengakses spreadsheet ini.`,
      confirmLabel: 'Ya, Kosongkan Spreadsheet',
      destructive: true,
      onConfirm: async () => {
        isWritingRef.current = true;
        setIsSyncing(true);
        try {
          await Promise.all([
            overwriteTransactionsSheet(
              accessToken,
              spreadsheetInfo.id,
              [],
              user?.email ?? undefined
            ),
            overwriteBudgetsSheet(accessToken, spreadsheetInfo.id, []),
          ]);
          const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
          applyFreshSheetData(fresh);
          onNotify('Transaksi dan anggaran di Google Sheets berhasil dikosongkan.');
        } catch (err) {
          handleApiError(err, 'Gagal mengosongkan spreadsheet.');
        } finally {
          isWritingRef.current = false;
          setIsSyncing(false);
        }
      },
    });
  }, [accessToken, spreadsheetInfo, user?.email, applyFreshSheetData, onRequireConfirmation, handleApiError, onNotify]);

  const importBackupJson = useCallback(
    (jsonText: string) => {
      if (!accessToken || !spreadsheetInfo) return;
      try {
        const parsed = JSON.parse(jsonText) as Partial<FinanceState>;
        if (!Array.isArray(parsed.transactions) || !Array.isArray(parsed.wallets)) {
          onNotify('Format file cadangan JSON tidak valid.');
          return;
        }
        const nextPayload = {
          wallets: parsed.wallets,
          walletGroups: Array.isArray(parsed.walletGroups) && parsed.walletGroups.length > 0
            ? parsed.walletGroups
            : DEFAULT_WALLET_GROUPS,
          categories: Array.isArray(parsed.categories)
            ? parsed.categories
            : DEFAULT_CATEGORIES,
          transactions: parsed.transactions,
          budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
        };

        onRequireConfirmation({
          title: 'Pulihkan Cadangan JSON ke Google Sheets?',
          description: `Seluruh isi spreadsheet "${spreadsheetInfo.name}" akan ditimpa dengan ${nextPayload.transactions.length} transaksi dari file JSON cadangan.`,
          confirmLabel: 'Timpa & Pulihkan',
          destructive: true,
          onConfirm: async () => {
            isWritingRef.current = true;
            setIsSyncing(true);
            try {
              await overwriteFullDatabaseToSheet(
                accessToken,
                spreadsheetInfo.id,
                nextPayload,
                user?.email ?? undefined
              );
              const fresh = await readDatabaseFromSpreadsheet(accessToken, spreadsheetInfo.id);
              applyFreshSheetData(fresh);
              onNotify('Cadangan JSON berhasil dipulihkan ke Google Sheets.');
            } catch (err) {
              handleApiError(err, 'Gagal memulihkan cadangan ke Google Sheets.');
            } finally {
              isWritingRef.current = false;
              setIsSyncing(false);
            }
          },
        });
      } catch {
        onNotify('File JSON tidak dapat dibaca.');
      }
    },
    [accessToken, spreadsheetInfo, user?.email, applyFreshSheetData, onRequireConfirmation, handleApiError, onNotify]
  );

  // Derived Calculations
  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    state.categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [state.categories]);

  const walletMap = useMemo(() => {
    const map = new Map<string, WalletAccount>();
    state.wallets.forEach((w) => map.set(w.id, w));
    return map;
  }, [state.wallets]);

  const walletsWithBalance: WalletWithBalance[] = useMemo(() => {
    return state.wallets.map((w) => {
      let balance = w.initialBalance;
      let monthIncome = 0;
      let monthExpense = 0;
      let transactionCount = 0;

      for (const tx of state.transactions) {
        const inActivePeriod =
          tx.date >= dateRange.startDate && tx.date <= dateRange.endDate;
        if (tx.type === 'income' && tx.walletId === w.id) {
          balance += tx.amount;
          transactionCount += 1;
          if (inActivePeriod) monthIncome += tx.amount;
        } else if (tx.type === 'expense' && tx.walletId === w.id) {
          balance -= tx.amount;
          transactionCount += 1;
          if (inActivePeriod) monthExpense += tx.amount;
        } else if (tx.type === 'transfer') {
          if (tx.walletId === w.id) {
            balance -= tx.amount;
            transactionCount += 1;
          }
          if (tx.toWalletId === w.id) {
            balance += tx.amount;
            transactionCount += 1;
          }
        }
      }

      return { ...w, currentBalance: balance, monthIncome, monthExpense, transactionCount };
    });
  }, [state.wallets, state.transactions, dateRange.startDate, dateRange.endDate]);

  const { totalNetWorth, netWorthBreakdown } = useMemo(() => {
    const groups =
      state.walletGroups.length > 0 ? state.walletGroups : DEFAULT_WALLET_GROUPS;
    const validGroupIds = new Set(groups.map((g) => g.id));
    const defaultGroupId = groups[0].id;
    const lockedGroupIds = new Set<string>();
    for (const g of groups) {
      if (g.passwordHash && !(unlockedGroupIds?.has(g.id) ?? false)) {
        lockedGroupIds.add(g.id);
      }
    }

    let sum = 0;
    let countedCount = 0;
    let lockedCount = 0;
    let excludedCount = 0;

    for (const w of walletsWithBalance) {
      const effectiveGroupId =
        w.groupId && validGroupIds.has(w.groupId) ? w.groupId : defaultGroupId;
      if (lockedGroupIds.has(effectiveGroupId)) {
        lockedCount += 1;
        continue;
      }
      if (w.excludeFromTotal) {
        excludedCount += 1;
        continue;
      }
      countedCount += 1;
      sum += w.currentBalance;
    }

    return {
      totalNetWorth: sum,
      netWorthBreakdown: { countedCount, lockedCount, excludedCount },
    };
  }, [state.walletGroups, unlockedGroupIds, walletsWithBalance]);

  const allTransactions = useMemo(() => {
    return [...state.transactions].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      if (a.time !== b.time) return b.time.localeCompare(a.time);
      return b.createdAt - a.createdAt;
    });
  }, [state.transactions]);

  const monthTransactions = useMemo(() => {
    return allTransactions.filter(
      (tx) => tx.date >= dateRange.startDate && tx.date <= dateRange.endDate
    );
  }, [allTransactions, dateRange.startDate, dateRange.endDate]);

  const monthSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let transfer = 0;
    for (const tx of monthTransactions) {
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
      else if (tx.type === 'transfer') transfer += tx.amount;
    }
    const net = income - expense;
    const savingsRate = income > 0 ? Math.round((net / income) * 100) : 0;
    return { income, expense, transfer, net, savingsRate };
  }, [monthTransactions]);

  const expenseByCategory: CategoryBreakdownItem[] = useMemo(() => {
    const totals = new Map<string, { total: number; count: number }>();
    let grandTotal = 0;
    for (const tx of monthTransactions) {
      if (tx.type !== 'expense') continue;
      grandTotal += tx.amount;
      const cur = totals.get(tx.categoryId) ?? { total: 0, count: 0 };
      totals.set(tx.categoryId, { total: cur.total + tx.amount, count: cur.count + 1 });
    }
    const items: CategoryBreakdownItem[] = [];
    totals.forEach((val, catId) => {
      const cat = categoryMap.get(catId) ?? {
        id: catId,
        name: 'Kategori Terhapus',
        type: 'expense' as const,
        icon: 'more-horizontal' as const,
        color: '#64748B',
      };
      items.push({
        category: cat,
        total: val.total,
        count: val.count,
        percentage: grandTotal > 0 ? (val.total / grandTotal) * 100 : 0,
      });
    });
    return items.sort((a, b) => b.total - a.total);
  }, [monthTransactions, categoryMap]);

  const incomeByCategory: CategoryBreakdownItem[] = useMemo(() => {
    const totals = new Map<string, { total: number; count: number }>();
    let grandTotal = 0;
    for (const tx of monthTransactions) {
      if (tx.type !== 'income') continue;
      grandTotal += tx.amount;
      const cur = totals.get(tx.categoryId) ?? { total: 0, count: 0 };
      totals.set(tx.categoryId, { total: cur.total + tx.amount, count: cur.count + 1 });
    }
    const items: CategoryBreakdownItem[] = [];
    totals.forEach((val, catId) => {
      const cat = categoryMap.get(catId) ?? {
        id: catId,
        name: 'Kategori Terhapus',
        type: 'income' as const,
        icon: 'coins' as const,
        color: '#16A34A',
      };
      items.push({
        category: cat,
        total: val.total,
        count: val.count,
        percentage: grandTotal > 0 ? (val.total / grandTotal) * 100 : 0,
      });
    });
    return items.sort((a, b) => b.total - a.total);
  }, [monthTransactions, categoryMap]);

  const budgetStatuses: BudgetStatusItem[] = useMemo(() => {
    const getBounds = (b: BudgetPlan) =>
      b.startDate && b.endDate
        ? { startDate: b.startDate, endDate: b.endDate }
        : getMonthDateBounds(b.monthKey);

    const getOverlapDays = (a: { startDate: string; endDate: string }, b: { startDate: string; endDate: string }) => {
      const start = a.startDate > b.startDate ? a.startDate : b.startDate;
      const end = a.endDate < b.endDate ? a.endDate : b.endDate;
      if (start > end) return 0;
      return getPeriodDaysCount({ startDate: start, endDate: end });
    };

    const activeBudgets = state.budgets
      .map((budget) => {
        const bounds = getBounds(budget);
        const overlapDays = getOverlapDays(bounds, dateRange);
        const isExactMatch =
          bounds.startDate === dateRange.startDate && bounds.endDate === dateRange.endDate;
        return { budget, bounds, overlapDays, isExactMatch };
      })
      .filter((entry) => entry.overlapDays > 0);

    return activeBudgets
      .map(({ budget, bounds, overlapDays, isExactMatch }) => {
        const isGlobal = budget.categoryId === 'global';
        let spent = 0;
        for (const tx of state.transactions) {
          if (tx.type !== 'expense') continue;
          if (tx.date < bounds.startDate || tx.date > bounds.endDate) continue;
          if (isGlobal || tx.categoryId === budget.categoryId) {
            spent += tx.amount;
          }
        }
        const remaining = budget.limitAmount - spent;
        const percentage = budget.limitAmount > 0 ? (spent / budget.limitAmount) * 100 : 0;
        const status: BudgetStatusItem['status'] =
          percentage >= 100 ? 'exceeded' : percentage >= 75 ? 'warning' : 'safe';
        return {
          item: {
            budget,
            category: isGlobal ? null : (categoryMap.get(budget.categoryId) ?? null),
            spent,
            remaining,
            percentage,
            status,
          } satisfies BudgetStatusItem,
          overlapDays,
          isExactMatch,
        };
      })
      .sort((a, b) => {
        const aGlobal = a.item.budget.categoryId === 'global';
        const bGlobal = b.item.budget.categoryId === 'global';
        if (aGlobal !== bGlobal) return aGlobal ? -1 : 1;
        if (a.isExactMatch !== b.isExactMatch) return a.isExactMatch ? -1 : 1;
        if (a.overlapDays !== b.overlapDays) return b.overlapDays - a.overlapDays;
        return b.item.percentage - a.item.percentage;
      })
      .map((entry) => entry.item);
  }, [state.budgets, state.transactions, dateRange, categoryMap]);

  const getMonthlySeries = useCallback(
    (monthsCount = 6) => {
      const keys = getRecentMonthKeys(activeMonthKey, monthsCount);
      return keys.map((mKey) => {
        let income = 0;
        let expense = 0;
        for (const tx of state.transactions) {
          if (!tx.date.startsWith(mKey)) continue;
          if (tx.type === 'income') income += tx.amount;
          else if (tx.type === 'expense') expense += tx.amount;
        }
        return {
          monthKey: mKey,
          income,
          expense,
          net: income - expense,
        };
      });
    },
    [state.transactions, activeMonthKey]
  );

  const dailySeries = useMemo(() => {
    const daysCount = Math.min(getPeriodDaysCount(dateRange), 180);
    const points: Array<{
      date: string;
      label: string;
      fullLabel: string;
      income: number;
      expense: number;
    }> = [];
    const map = new Map<string, { income: number; expense: number }>();

    if (getPeriodDaysCount(dateRange) <= 180) {
      for (let i = 0; i < daysCount; i++) {
        const dStr = addDaysToIso(dateRange.startDate, i);
        map.set(dStr, { income: 0, expense: 0 });
      }
      for (const tx of monthTransactions) {
        const cur = map.get(tx.date);
        if (!cur) continue;
        if (tx.type === 'income') cur.income += tx.amount;
        else if (tx.type === 'expense') cur.expense += tx.amount;
      }
      map.forEach((val, dateStr) => {
        points.push({
          date: dateStr,
          label: formatShortDayMonthId(dateStr),
          fullLabel: formatDateGroupId(dateStr).full,
          income: val.income,
          expense: val.expense,
        });
      });
    } else {
      // Aggregate by month for very long custom date spans (>180 days)
      for (const tx of monthTransactions) {
        const mKey = tx.date.slice(0, 7);
        const cur = map.get(mKey) ?? { income: 0, expense: 0 };
        if (tx.type === 'income') cur.income += tx.amount;
        else if (tx.type === 'expense') cur.expense += tx.amount;
        map.set(mKey, cur);
      }
      Array.from(map.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([mKey, val]) => {
          points.push({
            date: mKey,
            label: mKey,
            fullLabel: mKey,
            income: val.income,
            expense: val.expense,
          });
        });
    }
    return points;
  }, [dateRange, monthTransactions]);

  const previousMonthSummary = useMemo(() => {
    const prevRange = getPreviousDateRange(dateRange);
    let income = 0;
    let expense = 0;
    for (const tx of state.transactions) {
      if (tx.date < prevRange.startDate || tx.date > prevRange.endDate) continue;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    return {
      startDate: prevRange.startDate,
      endDate: prevRange.endDate,
      income,
      expense,
      net: income - expense,
    };
  }, [state.transactions, dateRange]);

  return {
    state,
    spreadsheetInfo,
    availableSheets,
    isLoadingSheet,
    isSyncing,
    sheetError,
    needsSpreadsheetSetup,
    categoryMap,
    walletMap,
    walletsWithBalance,
    totalNetWorth,
    netWorthBreakdown,
    allTransactions,
    monthTransactions,
    monthSummary,
    previousMonthSummary,
    expenseByCategory,
    incomeByCategory,
    budgetStatuses,
    dailySeries,
    currentMonthKey: getMonthKey(),
    getMonthlySeries,
    syncNow,
    refreshDriveList,
    createSpreadsheet,
    connectSpreadsheet,
    changeSharingMode,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addWallet,
    updateWallet,
    deleteWallet,
    reorderWallets,
    addWalletGroup,
    updateWalletGroup,
    deleteWalletGroup,
    addCategory,
    updateCategory,
    deleteCategory,
    reorderCategories,
    upsertBudget,
    clearAllTransactions,
    importBackupJson,
  };
}
