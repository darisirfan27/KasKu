import {
  ChevronRight,
  Eye,
  EyeOff,
  FolderPlus,
  GripVertical,
  KeyRound,
  Lock,
  LockOpen,
  Mail,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  FormEvent,
  PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { WalletWithBalance } from '../hooks/useFinanceStore';
import {
  generateVerificationCode,
  GmailPermissionError,
} from '../services/gmailService';
import {
  Category,
  CategoryIconKey,
  FinanceState,
  Transaction,
  WalletAccount,
  WalletGroup,
  WalletType,
} from '../types/finance';
import { hashSubMenuPassword, verifySubMenuPassword } from '../utils/crypto';
import { formatRupiah, formatRupiahInput, parseRupiahInput } from '../utils/format';
import { AVAILABLE_CATEGORY_ICONS, CategoryIcon } from './CategoryIcon';
import { PendingConfirmation } from './ConfirmSheetActionModal';
import { WalletHistoryModal } from './WalletHistoryModal';

interface WalletsAndCategoriesViewProps {
  state: FinanceState;
  walletsWithBalance: WalletWithBalance[];
  walletGroups: WalletGroup[];
  activeGroupId: string;
  onChangeActiveGroupId: (groupId: string) => void;
  unlockedGroupIds: Set<string>;
  onUnlockGroup: (groupId: string) => void;
  onLockGroup: (groupId: string) => void;
  userEmail: string;
  onReauthenticateCreator: (expectedEmail: string) => Promise<void>;
  onRefreshGooglePermissions: () => Promise<void>;
  onSendResetCodeEmail: (group: WalletGroup, code: string) => Promise<void>;
  onSendPasswordChangedEmail: (
    group: WalletGroup,
    action: 'changed' | 'removed'
  ) => Promise<void>;
  onSendResetRequestEmail: (group: WalletGroup) => Promise<void>;
  onRequireConfirmation: (pending: PendingConfirmation) => void;
  allTransactions: Transaction[];
  activeMonthKey: string;
  categoryMap: Map<string, Category>;
  walletMap: Map<string, WalletAccount>;
  onAddWalletGroup: (name: string, password?: string) => Promise<WalletGroup | null>;
  onUpdateWalletGroup: (
    id: string,
    name: string,
    passwordChange?: { mode: 'keep' | 'set' | 'remove'; newPassword?: string }
  ) => Promise<void> | void;
  onDeleteWalletGroup: (id: string) => void;
  onAddWallet: (w: Omit<WalletAccount, 'id'>) => void;
  onUpdateWallet: (id: string, patch: Partial<Omit<WalletAccount, 'id'>>) => void;
  onDeleteWallet: (id: string) => void;
  onReorderWallets: (orderedIds: string[]) => void;
  onAddCategory: (c: Omit<Category, 'id'>) => void;
  onUpdateCategory: (id: string, patch: Partial<Omit<Category, 'id'>>) => void;
  onDeleteCategory: (id: string) => void;
  onReorderCategories: (orderedIds: string[]) => void;
  onNewTransactionForWallet: (walletId: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onNotify: (msg: string) => void;
}

const COLOR_SWATCHES = [
  '#0F766E',
  '#1D4ED8',
  '#0284C7',
  '#16A34A',
  '#EA580C',
  '#DB2777',
  '#7C3AED',
  '#D97706',
  '#DC2626',
  '#475569',
];

const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  cash: 'Tunai',
  bank: 'Rekening Bank',
  ewallet: 'E-Wallet',
  savings: 'Tabungan',
  credit: 'Kartu Kredit',
};

const WALLET_ICON_BY_TYPE: Record<WalletType, CategoryIconKey> = {
  cash: 'wallet',
  bank: 'landmark',
  ewallet: 'smartphone',
  savings: 'piggy-bank',
  credit: 'credit-card',
};

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function WalletsAndCategoriesView({
  state,
  walletsWithBalance,
  walletGroups,
  activeGroupId,
  onChangeActiveGroupId,
  unlockedGroupIds,
  onUnlockGroup,
  onLockGroup,
  userEmail,
  onReauthenticateCreator,
  onRefreshGooglePermissions,
  onSendResetCodeEmail,
  onSendPasswordChangedEmail,
  onSendResetRequestEmail,
  onRequireConfirmation,
  allTransactions,
  activeMonthKey,
  categoryMap,
  walletMap,
  onAddWalletGroup,
  onUpdateWalletGroup,
  onDeleteWalletGroup,
  onAddWallet,
  onUpdateWallet,
  onDeleteWallet,
  onReorderWallets,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onReorderCategories,
  onNewTransactionForWallet,
  onEditTransaction,
  onDeleteTransaction,
  onNotify,
}: WalletsAndCategoriesViewProps) {
  // Wallet Group (sub-menu) Add / Rename / Password states
  const [showAddGroupForm, setShowAddGroupForm] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupPassword, setNewGroupPassword] = useState('');
  const [showNewGroupPassword, setShowNewGroupPassword] = useState(false);

  const [isRenamingGroup, setIsRenamingGroup] = useState(false);
  const [renameGroupValue, setRenameGroupValue] = useState('');
  const [editGroupPassword, setEditGroupPassword] = useState('');
  const [showEditGroupPassword, setShowEditGroupPassword] = useState(false);
  const [removeGroupPassword, setRemoveGroupPassword] = useState(false);

  // Unlock Gate & Forgot Password states
  const [unlockInput, setUnlockInput] = useState('');
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);

  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotStep, setForgotStep] = useState<'send' | 'verify' | 'newPassword'>('send');
  const [resetChallenge, setResetChallenge] = useState<{
    codeHash: string;
    expiresAt: number;
    attemptsLeft: number;
  } | null>(null);
  const [resetCodeInput, setResetCodeInput] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isGrantingGmail, setIsGrantingGmail] = useState(false);
  const [needsGmailPermission, setNeedsGmailPermission] = useState(false);
  const [requestNoticeSent, setRequestNoticeSent] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [showResetNewPassword, setShowResetNewPassword] = useState(false);
  const [resetRemovePassword, setResetRemovePassword] = useState(false);
  const [isSavingReset, setIsSavingReset] = useState(false);

  // Wallet Add / Edit states
  const [showAddWalletForm, setShowAddWalletForm] = useState(false);
  const [walName, setWalName] = useState('');
  const [walType, setWalType] = useState<WalletType>('bank');
  const [walInitial, setWalInitial] = useState('0');
  const [walColor, setWalColor] = useState('#0F766E');
  const [walGroupId, setWalGroupId] = useState(activeGroupId);

  const [editingWalId, setEditingWalId] = useState<string | null>(null);
  const [editingWalName, setEditingWalName] = useState('');
  const [editingWalType, setEditingWalType] = useState<WalletType>('bank');
  const [editingWalInitial, setEditingWalInitial] = useState('');
  const [editingWalColor, setEditingWalColor] = useState('#0F766E');
  const [editingWalGroupId, setEditingWalGroupId] = useState(activeGroupId);
  const [editingWalExcludeFromTotal, setEditingWalExcludeFromTotal] = useState(false);
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);

  // Press-and-hold drag-and-drop reorder states (scoped to active group)
  const [draggingWalletId, setDraggingWalletId] = useState<string | null>(null);
  const [dragOrderIds, setDragOrderIds] = useState<string[] | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const holdTimerRef = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; id: string } | null>(null);
  const activeDragIdRef = useRef<string | null>(null);
  const dragOrderIdsRef = useRef<string[] | null>(null);
  const suppressClickRef = useRef(false);
  const lastTouchActionPreventRef = useRef<((e: TouchEvent) => void) | null>(null);

  // Category Add / Edit states
  const [showAddCategoryForm, setShowAddCategoryForm] = useState(false);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income'>('expense');
  const [catIcon, setCatIcon] = useState<CategoryIconKey>('utensils');
  const [catColor, setCatColor] = useState('#EA580C');

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [editingCatIcon, setEditingCatIcon] = useState<CategoryIconKey>('utensils');
  const [editingCatColor, setEditingCatColor] = useState('#EA580C');

  // Press-and-hold drag-and-drop reorder states for categories (per type)
  const [draggingCatId, setDraggingCatId] = useState<string | null>(null);
  const [draggingCatType, setDraggingCatType] = useState<'expense' | 'income' | null>(null);
  const [catDragOrderIds, setCatDragOrderIds] = useState<string[] | null>(null);
  const catRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const catHoldTimerRef = useRef<number | null>(null);
  const catDragStartRef = useRef<{
    x: number;
    y: number;
    id: string;
    type: 'expense' | 'income';
  } | null>(null);
  const activeCatDragRef = useRef<{
    id: string;
    type: 'expense' | 'income';
  } | null>(null);
  const catDragOrderIdsRef = useRef<string[] | null>(null);
  const catTouchPreventRef = useRef<((e: TouchEvent) => void) | null>(null);

  const safeGroups = useMemo(
    () => (walletGroups.length > 0 ? walletGroups : [{ id: 'grp-default', name: 'Dompet 1' }]),
    [walletGroups]
  );

  const validGroupIds = useMemo(
    () => new Set(safeGroups.map((g) => g.id)),
    [safeGroups]
  );

  const firstGroupId = safeGroups[0].id;
  const activeGroup = safeGroups.find((g) => g.id === activeGroupId) ?? safeGroups[0];

  // Keep activeGroupId valid if active group was deleted by user or collaborator
  useEffect(() => {
    if (!validGroupIds.has(activeGroupId)) {
      onChangeActiveGroupId(firstGroupId);
    }
  }, [validGroupIds, activeGroupId, firstGroupId, onChangeActiveGroupId]);

  const isGroupLocked = (g: WalletGroup) =>
    Boolean(g.passwordHash) && !unlockedGroupIds.has(g.id);

  const isActiveGroupLocked = isGroupLocked(activeGroup);

  useEffect(() => {
    setWalGroupId(activeGroup.id);
    setIsRenamingGroup(false);
    setUnlockInput('');
    setUnlockError('');
    setShowUnlockPassword(false);
    setShowForgotPassword(false);
    setForgotStep('send');
    setResetChallenge(null);
    setResetCodeInput('');
    setNeedsGmailPermission(false);
    setRequestNoticeSent(false);
    setForgotError('');
    setResetNewPassword('');
    setShowResetNewPassword(false);
    setResetRemovePassword(false);
  }, [activeGroup.id]);

  // Resolve each wallet's effective group (existing wallets without groupId belong to Dompet 1)
  const resolveGroupId = (w: WalletAccount) =>
    w.groupId && validGroupIds.has(w.groupId) ? w.groupId : firstGroupId;

  const groupWalletCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of safeGroups) map.set(g.id, 0);
    for (const w of walletsWithBalance) {
      const gId =
        w.groupId && validGroupIds.has(w.groupId) ? w.groupId : firstGroupId;
      map.set(gId, (map.get(gId) ?? 0) + 1);
    }
    return map;
  }, [safeGroups, walletsWithBalance, validGroupIds, firstGroupId]);

  const groupWallets = useMemo(
    () =>
      walletsWithBalance.filter((w) => {
        const gId =
          w.groupId && validGroupIds.has(w.groupId) ? w.groupId : firstGroupId;
        return gId === activeGroup.id;
      }),
    [walletsWithBalance, validGroupIds, firstGroupId, activeGroup.id]
  );

  const groupTotalBalance = useMemo(
    () =>
      groupWallets.reduce(
        (sum, w) => (w.excludeFromTotal ? sum : sum + w.currentBalance),
        0
      ),
    [groupWallets]
  );

  const groupExcludedCount = useMemo(
    () => groupWallets.filter((w) => w.excludeFromTotal).length,
    [groupWallets]
  );

  const selectedWallet =
    walletsWithBalance.find((w) => w.id === selectedWalletId) ?? null;

  const displayedWallets = useMemo(() => {
    if (!dragOrderIds) return groupWallets;
    const map = new Map(groupWallets.map((w) => [w.id, w]));
    const ordered: WalletWithBalance[] = [];
    for (const id of dragOrderIds) {
      const item = map.get(id);
      if (item) {
        ordered.push(item);
        map.delete(id);
      }
    }
    map.forEach((item) => ordered.push(item));
    return ordered;
  }, [groupWallets, dragOrderIds]);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const cleanupDragListeners = () => {
    if (lastTouchActionPreventRef.current) {
      window.removeEventListener('touchmove', lastTouchActionPreventRef.current);
      lastTouchActionPreventRef.current = null;
    }
  };

  const finishDrag = () => {
    clearHoldTimer();
    cleanupDragListeners();
    const wasDraggingId = activeDragIdRef.current;
    const finalGroupOrder = dragOrderIdsRef.current;
    activeDragIdRef.current = null;
    dragStartRef.current = null;
    dragOrderIdsRef.current = null;
    setDraggingWalletId(null);
    setDragOrderIds(null);

    if (wasDraggingId && finalGroupOrder) {
      const originalGroupOrder = groupWallets.map((w) => w.id);
      const changed =
        finalGroupOrder.length === originalGroupOrder.length &&
        finalGroupOrder.some((id, idx) => id !== originalGroupOrder[idx]);
      if (changed) {
        // Splice reordered active-group IDs back into the full wallet order
        let cursor = 0;
        const groupSet = new Set(originalGroupOrder);
        const fullOrder = walletsWithBalance.map((w) =>
          groupSet.has(w.id) ? finalGroupOrder[cursor++] : w.id
        );
        onReorderWallets(fullOrder);
      }
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 150);
    }
  };

  const startDragging = (walletId: string) => {
    if (groupWallets.length <= 1) return;
    suppressClickRef.current = true;
    const initialIds = groupWallets.map((w) => w.id);
    activeDragIdRef.current = walletId;
    dragOrderIdsRef.current = initialIds;
    setDraggingWalletId(walletId);
    setDragOrderIds(initialIds);

    const preventScroll = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
    };
    lastTouchActionPreventRef.current = preventScroll;
    window.addEventListener('touchmove', preventScroll, { passive: false });

    try {
      navigator.vibrate?.(18);
    } catch {
      // ignore if unsupported
    }
  };

  const finishDragRef = useRef(finishDrag);
  finishDragRef.current = finishDrag;

  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      const activeId = activeDragIdRef.current;
      if (!activeId) {
        if (dragStartRef.current && holdTimerRef.current !== null) {
          const dx = Math.abs(e.clientX - dragStartRef.current.x);
          const dy = Math.abs(e.clientY - dragStartRef.current.y);
          if (dx > 8 || dy > 8) {
            clearHoldTimer();
            dragStartRef.current = null;
          }
        }
        return;
      }

      const edgeThreshold = 72;
      if (e.clientY < edgeThreshold) {
        window.scrollBy({ top: -10, behavior: 'auto' });
      } else if (e.clientY > window.innerHeight - edgeThreshold) {
        window.scrollBy({ top: 10, behavior: 'auto' });
      }

      const currentOrder = dragOrderIdsRef.current;
      if (!currentOrder) return;

      let targetIdx = currentOrder.indexOf(activeId);
      for (let i = 0; i < currentOrder.length; i++) {
        const id = currentOrder[i];
        if (id === activeId) continue;
        const el = rowRefs.current.get(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (i < targetIdx && e.clientY < midY) {
          targetIdx = i;
          break;
        }
        if (i > targetIdx && e.clientY > midY) {
          targetIdx = i;
        }
      }

      const fromIdx = currentOrder.indexOf(activeId);
      if (targetIdx !== fromIdx && targetIdx >= 0) {
        const next = [...currentOrder];
        next.splice(fromIdx, 1);
        next.splice(targetIdx, 0, activeId);
        dragOrderIdsRef.current = next;
        setDragOrderIds(next);
      }
    };

    const handleWindowPointerUp = () => {
      if (activeDragIdRef.current) {
        finishDragRef.current();
      } else {
        clearHoldTimer();
        dragStartRef.current = null;
      }
    };

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerUp);
    return () => {
      clearHoldTimer();
      cleanupDragListeners();
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
    };
  }, []);

  // Category drag-and-drop helpers (exact same press-and-hold UX as wallets)
  const clearCatHoldTimer = () => {
    if (catHoldTimerRef.current !== null) {
      window.clearTimeout(catHoldTimerRef.current);
      catHoldTimerRef.current = null;
    }
  };

  const cleanupCatDragListeners = () => {
    if (catTouchPreventRef.current) {
      window.removeEventListener('touchmove', catTouchPreventRef.current);
      catTouchPreventRef.current = null;
    }
  };

  const finishCatDrag = () => {
    clearCatHoldTimer();
    cleanupCatDragListeners();
    const active = activeCatDragRef.current;
    const finalTypeOrder = catDragOrderIdsRef.current;
    activeCatDragRef.current = null;
    catDragStartRef.current = null;
    catDragOrderIdsRef.current = null;
    setDraggingCatId(null);
    setDraggingCatType(null);
    setCatDragOrderIds(null);

    if (active && finalTypeOrder) {
      const originalTypeOrder = state.categories
        .filter((c) => c.type === active.type)
        .map((c) => c.id);
      const changed =
        finalTypeOrder.length === originalTypeOrder.length &&
        finalTypeOrder.some((id, idx) => id !== originalTypeOrder[idx]);
      if (changed) {
        let cursor = 0;
        const typeSet = new Set(originalTypeOrder);
        const fullOrder = state.categories.map((c) =>
          typeSet.has(c.id) ? finalTypeOrder[cursor++] : c.id
        );
        onReorderCategories(fullOrder);
      }
    }
  };

  const startCatDragging = (catId: string, type: 'expense' | 'income') => {
    const typeItems = state.categories.filter((c) => c.type === type);
    if (typeItems.length <= 1) return;
    const initialIds = typeItems.map((c) => c.id);
    activeCatDragRef.current = { id: catId, type };
    catDragOrderIdsRef.current = initialIds;
    setDraggingCatId(catId);
    setDraggingCatType(type);
    setCatDragOrderIds(initialIds);

    const preventScroll = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
    };
    catTouchPreventRef.current = preventScroll;
    window.addEventListener('touchmove', preventScroll, { passive: false });

    try {
      navigator.vibrate?.(18);
    } catch {
      // ignore if unsupported
    }
  };

  const finishCatDragRef = useRef(finishCatDrag);
  finishCatDragRef.current = finishCatDrag;

  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      const active = activeCatDragRef.current;
      if (!active) {
        if (catDragStartRef.current && catHoldTimerRef.current !== null) {
          const dx = Math.abs(e.clientX - catDragStartRef.current.x);
          const dy = Math.abs(e.clientY - catDragStartRef.current.y);
          if (dx > 8 || dy > 8) {
            clearCatHoldTimer();
            catDragStartRef.current = null;
          }
        }
        return;
      }

      const edgeThreshold = 72;
      if (e.clientY < edgeThreshold) {
        window.scrollBy({ top: -10, behavior: 'auto' });
      } else if (e.clientY > window.innerHeight - edgeThreshold) {
        window.scrollBy({ top: 10, behavior: 'auto' });
      }

      const currentOrder = catDragOrderIdsRef.current;
      if (!currentOrder) return;

      let targetIdx = currentOrder.indexOf(active.id);
      for (let i = 0; i < currentOrder.length; i++) {
        const id = currentOrder[i];
        if (id === active.id) continue;
        const el = catRowRefs.current.get(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (i < targetIdx && e.clientY < midY) {
          targetIdx = i;
          break;
        }
        if (i > targetIdx && e.clientY > midY) {
          targetIdx = i;
        }
      }

      const fromIdx = currentOrder.indexOf(active.id);
      if (targetIdx !== fromIdx && targetIdx >= 0) {
        const next = [...currentOrder];
        next.splice(fromIdx, 1);
        next.splice(targetIdx, 0, active.id);
        catDragOrderIdsRef.current = next;
        setCatDragOrderIds(next);
      }
    };

    const handleWindowPointerUp = () => {
      if (activeCatDragRef.current) {
        finishCatDragRef.current();
      } else {
        clearCatHoldTimer();
        catDragStartRef.current = null;
      }
    };

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerUp);
    return () => {
      clearCatHoldTimer();
      cleanupCatDragListeners();
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
    };
  }, []);

  const handleCatRowPointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    catId: string,
    type: 'expense' | 'income',
    immediate = false
  ) => {
    const typeCount = state.categories.filter((c) => c.type === type).length;
    if (editingCatId !== null || typeCount <= 1) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('select')) return;

    clearCatHoldTimer();
    catDragStartRef.current = { x: e.clientX, y: e.clientY, id: catId, type };

    if (immediate) {
      e.preventDefault();
      startCatDragging(catId, type);
    } else {
      catHoldTimerRef.current = window.setTimeout(() => {
        catHoldTimerRef.current = null;
        startCatDragging(catId, type);
      }, 280);
    }
  };

  const handleRowPointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    walletId: string,
    immediate = false
  ) => {
    if (editingWalId !== null || groupWallets.length <= 1) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('select')) return;

    clearHoldTimer();
    dragStartRef.current = { x: e.clientX, y: e.clientY, id: walletId };

    if (immediate) {
      e.preventDefault();
      startDragging(walletId);
    } else {
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        startDragging(walletId);
      }, 280);
    }
  };

  // Group (sub-menu) handlers
  const handleAddGroupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    const pwd = newGroupPassword.trim();
    setNewGroupName('');
    setNewGroupPassword('');
    setShowNewGroupPassword(false);
    setShowAddGroupForm(false);
    const created = await onAddWalletGroup(trimmed, pwd || undefined);
    if (created) {
      if (created.passwordHash) {
        onUnlockGroup(created.id);
      }
      onChangeActiveGroupId(created.id);
    }
  };

  const handleRenameGroupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = renameGroupValue.trim();
    if (!trimmed) return;
    const passwordChange: { mode: 'keep' | 'set' | 'remove'; newPassword?: string } =
      removeGroupPassword
        ? { mode: 'remove' }
        : editGroupPassword.trim()
          ? { mode: 'set', newPassword: editGroupPassword.trim() }
          : { mode: 'keep' };
    await onUpdateWalletGroup(activeGroup.id, trimmed, passwordChange);
    setIsRenamingGroup(false);
    setEditGroupPassword('');
    setRemoveGroupPassword(false);
    setShowEditGroupPassword(false);
  };

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeGroup.passwordHash) return;
    setUnlockError('');
    setIsVerifyingPassword(true);
    try {
      const ok = await verifySubMenuPassword(unlockInput, activeGroup.passwordHash);
      if (ok) {
        onUnlockGroup(activeGroup.id);
        setUnlockInput('');
        setUnlockError('');
      } else {
        setUnlockError('Kata sandi salah. Silakan coba lagi atau gunakan fitur lupa kata sandi.');
      }
    } finally {
      setIsVerifyingPassword(false);
    }
  };

  const creatorEmail = (activeGroup.createdBy ?? '').trim();
  const hasCreatorEmail = Boolean(creatorEmail);
  const isCurrentUserCreator =
    hasCreatorEmail &&
    userEmail.trim().toLowerCase() === creatorEmail.toLowerCase();

  const resetForgotFlow = () => {
    setShowForgotPassword(false);
    setForgotStep('send');
    setResetChallenge(null);
    setResetCodeInput('');
    setNeedsGmailPermission(false);
    setRequestNoticeSent(false);
    setForgotError('');
    setResetNewPassword('');
    setShowResetNewPassword(false);
    setResetRemovePassword(false);
  };

  const handleGrantGmailPermission = async () => {
    setForgotError('');
    setIsGrantingGmail(true);
    try {
      await onRefreshGooglePermissions();
      setNeedsGmailPermission(false);
      onNotify('Izin Gmail aktif. Silakan kirim ulang notifikasi email.');
    } catch (err) {
      setForgotError(
        err instanceof Error ? err.message : 'Gagal memperbarui izin akses Gmail.'
      );
    } finally {
      setIsGrantingGmail(false);
    }
  };

  const handleSendResetCode = () => {
    if (!hasCreatorEmail || !isCurrentUserCreator) return;
    setForgotError('');
    onRequireConfirmation({
      title: 'Kirim Kode Reset ke Gmail?',
      description: `KasKu akan mengirim email berisi kode verifikasi 6 digit ke akun Gmail pembuat (${creatorEmail}) untuk mengatur ulang kata sandi dompet "${activeGroup.name}".`,
      confirmLabel: 'Kirim ke Gmail',
      onConfirm: async () => {
        setIsSendingEmail(true);
        setNeedsGmailPermission(false);
        setForgotError('');
        try {
          const code = generateVerificationCode();
          await onSendResetCodeEmail(activeGroup, code);
          const codeHash = await hashSubMenuPassword(code);
          setResetChallenge({
            codeHash,
            expiresAt: Date.now() + 10 * 60 * 1000,
            attemptsLeft: 5,
          });
          setResetCodeInput('');
          setForgotStep('verify');
          onNotify(`Kode verifikasi terkirim ke Gmail ${creatorEmail}.`);
        } catch (err) {
          if (err instanceof GmailPermissionError) {
            setNeedsGmailPermission(true);
          }
          setForgotError(
            err instanceof Error
              ? err.message
              : 'Gagal mengirim kode verifikasi ke Gmail.'
          );
        } finally {
          setIsSendingEmail(false);
        }
      },
    });
  };

  const handleVerifyResetCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetChallenge) {
      setForgotError('Kode belum dikirim. Silakan kirim kode terlebih dahulu.');
      setForgotStep('send');
      return;
    }
    if (Date.now() > resetChallenge.expiresAt) {
      setResetChallenge(null);
      setForgotError('Kode verifikasi sudah kedaluwarsa. Silakan kirim kode baru ke Gmail.');
      setForgotStep('send');
      return;
    }
    const cleanCode = resetCodeInput.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      setForgotError('Masukkan 6 digit kode verifikasi dari Gmail Anda.');
      return;
    }
    setForgotError('');
    setIsVerifyingPassword(true);
    try {
      const ok = await verifySubMenuPassword(cleanCode, resetChallenge.codeHash);
      if (ok) {
        setForgotStep('newPassword');
        setResetCodeInput('');
        setResetChallenge(null);
        setResetNewPassword('');
        setResetRemovePassword(false);
        onNotify('Kode terverifikasi. Silakan buat kata sandi baru.');
      } else {
        const remaining = resetChallenge.attemptsLeft - 1;
        if (remaining <= 0) {
          setResetChallenge(null);
          setForgotStep('send');
          setForgotError('Terlalu banyak percobaan salah. Silakan kirim kode baru ke Gmail.');
        } else {
          setResetChallenge({ ...resetChallenge, attemptsLeft: remaining });
          setForgotError(
            `Kode verifikasi tidak cocok. Sisa percobaan: ${remaining}.`
          );
        }
      }
    } finally {
      setIsVerifyingPassword(false);
    }
  };

  const handleSendResetNoticeForCollaborator = () => {
    if (!hasCreatorEmail) return;
    setForgotError('');
    onRequireConfirmation({
      title: 'Kirim Notifikasi ke Gmail Pembuat?',
      description: `KasKu akan mengirim email pemberitahuan ke pembuat dompet (${maskEmail(creatorEmail)}) bahwa Anda (${userEmail}) meminta reset kata sandi untuk dompet "${activeGroup.name}".`,
      confirmLabel: 'Kirim Notifikasi',
      onConfirm: async () => {
        setIsSendingEmail(true);
        setNeedsGmailPermission(false);
        setForgotError('');
        try {
          await onSendResetRequestEmail(activeGroup);
          setRequestNoticeSent(true);
          onNotify('Notifikasi permintaan reset terkirim ke Gmail pembuat dompet.');
        } catch (err) {
          if (err instanceof GmailPermissionError) {
            setNeedsGmailPermission(true);
          }
          setForgotError(
            err instanceof Error
              ? err.message
              : 'Gagal mengirim notifikasi ke Gmail pembuat dompet.'
          );
        } finally {
          setIsSendingEmail(false);
        }
      },
    });
  };

  const handleResetPasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (forgotStep !== 'newPassword') return;
    const nextPwd = resetNewPassword.trim();
    if (!resetRemovePassword && !nextPwd) {
      setForgotError('Masukkan kata sandi baru atau centang hapus kata sandi.');
      return;
    }
    setForgotError('');
    const action: 'changed' | 'removed' = resetRemovePassword ? 'removed' : 'changed';

    onRequireConfirmation({
      title:
        action === 'removed'
          ? 'Hapus Kata Sandi & Kirim Notifikasi Gmail?'
          : 'Simpan Kata Sandi Baru & Kirim Notifikasi Gmail?',
      description:
        action === 'removed'
          ? `Kata sandi dompet "${activeGroup.name}" akan dihapus sehingga terbuka untuk semua pengguna, dan email notifikasi dikirim ke ${creatorEmail}.`
          : `Kata sandi baru dompet "${activeGroup.name}" akan dienkripsi & disimpan ke Google Sheets, lalu email konfirmasi (tanpa menampilkan kata sandi) dikirim ke ${creatorEmail}.`,
      confirmLabel: action === 'removed' ? 'Hapus & Kirim Email' : 'Simpan & Kirim Email',
      onConfirm: async () => {
        setIsSavingReset(true);
        try {
          await onUpdateWalletGroup(
            activeGroup.id,
            activeGroup.name,
            resetRemovePassword
              ? { mode: 'remove' }
              : { mode: 'set', newPassword: nextPwd }
          );
          try {
            await onSendPasswordChangedEmail(activeGroup, action);
            onNotify(
              action === 'removed'
                ? 'Kata sandi dihapus & notifikasi terkirim ke Gmail.'
                : 'Kata sandi baru disimpan & notifikasi terkirim ke Gmail.'
            );
          } catch (mailErr) {
            if (mailErr instanceof GmailPermissionError) {
              setNeedsGmailPermission(true);
            }
            onNotify(
              action === 'removed'
                ? 'Kata sandi dihapus, tetapi email notifikasi gagal dikirim.'
                : 'Kata sandi baru disimpan, tetapi email notifikasi gagal dikirim.'
            );
          }
          onUnlockGroup(activeGroup.id);
          resetForgotFlow();
          setUnlockInput('');
          setUnlockError('');
        } finally {
          setIsSavingReset(false);
        }
      },
    });
  };

  // Prevent unused prop lint warning when reauth helper is kept available
  void onReauthenticateCreator;

  // Wallet handlers
  const handleAddWalletSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!walName.trim()) return;
    const initBal = parseRupiahInput(walInitial, true);
    onAddWallet({
      name: walName.trim(),
      type: walType,
      initialBalance: initBal,
      color: walColor,
      icon: WALLET_ICON_BY_TYPE[walType],
      groupId: walGroupId || activeGroup.id,
    });
    setWalName('');
    setWalInitial('0');
    setShowAddWalletForm(false);
  };

  const startEditWallet = (w: WalletWithBalance) => {
    setEditingWalId(w.id);
    setEditingWalName(w.name);
    setEditingWalType(w.type);
    setEditingWalInitial(formatRupiahInput(String(w.initialBalance), true));
    setEditingWalColor(w.color);
    setEditingWalGroupId(resolveGroupId(w));
    setEditingWalExcludeFromTotal(Boolean(w.excludeFromTotal));
  };

  const handleSaveWalletEdit = (id: string) => {
    const parsedBal = parseRupiahInput(editingWalInitial, true);
    onUpdateWallet(id, {
      name: editingWalName.trim() || 'Dompet',
      type: editingWalType,
      icon: WALLET_ICON_BY_TYPE[editingWalType],
      initialBalance: parsedBal,
      color: editingWalColor,
      groupId: editingWalGroupId,
      excludeFromTotal: editingWalExcludeFromTotal,
    });
    setEditingWalId(null);
  };

  // Category handlers
  const handleAddCategorySubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    onAddCategory({
      name: catName.trim(),
      type: catType,
      icon: catIcon,
      color: catColor,
      isDefault: false,
    });
    setCatName('');
    setShowAddCategoryForm(false);
  };

  const startEditCategory = (c: Category) => {
    setEditingCatId(c.id);
    setEditingCatName(c.name);
    setEditingCatIcon(c.icon);
    setEditingCatColor(c.color);
  };

  const handleSaveCategoryEdit = (id: string) => {
    const trimmed = editingCatName.trim();
    if (!trimmed) return;
    onUpdateCategory(id, {
      name: trimmed,
      icon: editingCatIcon,
      color: editingCatColor,
    });
    setEditingCatId(null);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Section 1: Dompet & Rekening with User-Defined Sub-Menus (Dompet 1, Dompet 2, Dompet 3, ...) */}
      <section className="space-y-3 sm:space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              Dompet & Rekening ({walletsWithBalance.length})
            </h2>
          </div>
          <button
            type="button"
            disabled={isActiveGroupLocked}
            onClick={() => setShowAddWalletForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 min-h-[38px]"
          >
            {showAddWalletForm ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Tutup</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Rekening</span>
              </>
            )}
          </button>
        </div>

        {/* Dynamic Sub-Menu Bar: Dompet 1, Dompet 2, Dompet 3, ... + Tambah Sub-menu */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 sm:p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {safeGroups.map((g) => {
              const active = g.id === activeGroup.id;
              const locked = isGroupLocked(g);
              const hasPassword = Boolean(g.passwordHash);
              const count = groupWalletCounts.get(g.id) ?? 0;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onChangeActiveGroupId(g.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all shrink-0 ${
                    active
                      ? 'bg-teal-700 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {hasPassword &&
                    (locked ? (
                      <Lock className="w-3.5 h-3.5 shrink-0 opacity-90" />
                    ) : (
                      <LockOpen className="w-3.5 h-3.5 shrink-0 opacity-90" />
                    ))}
                  <span>{g.name}</span>
                  {!locked && (
                    <span
                      className={`text-[11px] font-mono-num ${
                        active ? 'text-teal-100' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      ({count})
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setShowAddGroupForm((v) => !v);
                setNewGroupName(`Dompet ${safeGroups.length + 1}`);
                setNewGroupPassword('');
                setShowNewGroupPassword(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 border border-dashed border-teal-300 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/50 whitespace-nowrap shrink-0 transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Add Dompet</span>
            </button>
          </div>

          {/* Inline Add Sub-menu Form with Optional Password */}
          {showAddGroupForm && (
            <form
              onSubmit={handleAddGroupSubmit}
              className="space-y-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Nama Dompet Baru
                  </label>
                  <input
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder={`Mis. Dompet ${safeGroups.length + 1}, Dompet Usaha, Keluarga...`}
                    maxLength={40}
                    autoFocus
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Kata Sandi <span className="font-normal text-slate-400">(opsional)</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showNewGroupPassword ? 'text' : 'password'}
                      value={newGroupPassword}
                      onChange={(e) => setNewGroupPassword(e.target.value)}
                      placeholder="Kosongkan jika tanpa kata sandi"
                      autoComplete="new-password"
                      className="w-full pl-3 pr-10 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewGroupPassword((v) => !v)}
                      aria-label={showNewGroupPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showNewGroupPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tidak wajib diisi. Jika diisi, kata sandi dienkripsi (hash) sehingga hanya Anda yang mengetahuinya.
                </p>
                <div className="flex items-center gap-2 ml-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAddGroupForm(false)}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800"
                  >
                    Buat Dompet Baru
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Active Sub-menu Summary & Edit/Lock/Delete Controls */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 px-1">
            {isActiveGroupLocked ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  <strong className="text-slate-800 dark:text-slate-200">{activeGroup.name}</strong>{' '}
                  dilindungi kata sandi · Saldo disembunyikan
                </span>
              </div>
            ) : isRenamingGroup ? (
              <form
                onSubmit={handleRenameGroupSubmit}
                className="w-full space-y-2.5 py-1"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Nama Sub-menu
                    </label>
                    <input
                      type="text"
                      value={renameGroupValue}
                      onChange={(e) => setRenameGroupValue(e.target.value)}
                      maxLength={40}
                      autoFocus
                      required
                      className="w-full px-3 py-1.5 rounded-lg border border-teal-400 dark:border-teal-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      {activeGroup.passwordHash
                        ? 'Kata Sandi Baru (kosongkan jika tidak diubah)'
                        : 'Tambah Kata Sandi (opsional)'}
                    </label>
                    <div className="relative">
                      <input
                        type={showEditGroupPassword ? 'text' : 'password'}
                        disabled={removeGroupPassword}
                        value={editGroupPassword}
                        onChange={(e) => setEditGroupPassword(e.target.value)}
                        placeholder={
                          removeGroupPassword
                            ? 'Kata sandi akan dihapus'
                            : activeGroup.passwordHash
                              ? 'Biarkan kosong untuk mempertahankan'
                              : 'Opsional'
                        }
                        autoComplete="new-password"
                        className="w-full pl-3 pr-9 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditGroupPassword((v) => !v)}
                        aria-label="Lihat atau sembunyikan sandi"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {showEditGroupPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {activeGroup.passwordHash ? (
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={removeGroupPassword}
                        onChange={(e) => {
                          setRemoveGroupPassword(e.target.checked);
                          if (e.target.checked) setEditGroupPassword('');
                        }}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      <span>Hapus kata sandi (buka untuk semua)</span>
                    </label>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Kosongkan kata sandi jika tidak ingin dikunci.
                    </span>
                  )}

                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setIsRenamingGroup(false);
                        setEditGroupPassword('');
                        setRemoveGroupPassword(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800"
                    >
                      Simpan
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                  <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 truncate">
                    {activeGroup.name}
                  </span>
                  <span className="text-[11px] sm:text-xs text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[11px] sm:text-xs font-mono-num font-semibold text-teal-700 dark:text-teal-400">
                    Total {formatRupiah(groupTotalBalance)}
                  </span>
                  {groupExcludedCount > 0 && (
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      ({groupExcludedCount} di luar total)
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1 shrink-0">
                  {activeGroup.passwordHash && (
                    <button
                      type="button"
                      onClick={() => onLockGroup(activeGroup.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors"
                    >
                      <Lock className="w-3 h-3" />
                      <span>Kunci Kembali</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRenameGroupValue(activeGroup.name);
                      setEditGroupPassword('');
                      setRemoveGroupPassword(false);
                      setShowEditGroupPassword(false);
                      setIsRenamingGroup(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Ubah / Sandi</span>
                  </button>
                  {safeGroups.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteWalletGroup(activeGroup.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Password Gate Card when Active Sub-menu is Locked */}
        {isActiveGroupLocked ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
            {showForgotPassword ? (
              <div className="max-w-sm mx-auto text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 flex items-center justify-center mx-auto">
                  {forgotStep === 'newPassword' ? (
                    <ShieldCheck className="w-6 h-6" />
                  ) : forgotStep === 'verify' ? (
                    <Mail className="w-6 h-6" />
                  ) : (
                    <KeyRound className="w-6 h-6" />
                  )}
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    {forgotStep === 'verify'
                      ? 'Masukkan Kode dari Gmail'
                      : forgotStep === 'newPassword'
                        ? 'Buat Kata Sandi Baru'
                        : `Reset Kata Sandi "${activeGroup.name}"`}
                  </h3>

                  {!hasCreatorEmail ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Email pembuat dompet ini belum tercatat sehingga notifikasi Gmail otomatis tidak tersedia.
                    </p>
                  ) : !isCurrentUserCreator ? (
                    requestNoticeSent ? (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                        Notifikasi permintaan reset sudah dikirim ke Gmail pembuat dompet ({maskEmail(creatorEmail)}). Silakan tunggu pembuat dompet mengatur ulang atau menghubungi Anda.
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Hanya akun Gmail pembuat dompet (
                        <strong className="text-slate-700 dark:text-slate-200">
                          {maskEmail(creatorEmail)}
                        </strong>
                        ) yang dapat membuat kata sandi baru. Anda dapat mengirim notifikasi permintaan ke email pembuat.
                      </p>
                    )
                  ) : forgotStep === 'send' ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Kami akan mengirim kode verifikasi 6 digit ke Gmail pembuat (
                      <strong className="text-slate-700 dark:text-slate-200">
                        {creatorEmail}
                      </strong>
                      ) untuk membuat kata sandi baru.
                    </p>
                  ) : forgotStep === 'verify' ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Cek kotak masuk atau folder spam Gmail{' '}
                      <strong className="text-slate-700 dark:text-slate-200">
                        {creatorEmail}
                      </strong>
                      . Kode berlaku selama 10 menit.
                    </p>
                  ) : (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                      Kode Gmail terverifikasi. Buat kata sandi baru; notifikasi konfirmasi juga akan dikirim ke {creatorEmail}.
                    </p>
                  )}
                </div>

                {forgotError && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {forgotError}
                  </p>
                )}

                {needsGmailPermission && (
                  <button
                    type="button"
                    onClick={handleGrantGmailPermission}
                    disabled={isGrantingGmail}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-300 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 disabled:opacity-60 transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                    <span>
                      {isGrantingGmail ? 'Membuka Izin Google...' : 'Izinkan Akses Gmail'}
                    </span>
                  </button>
                )}

                {hasCreatorEmail && !isCurrentUserCreator && !requestNoticeSent && (
                  <button
                    type="button"
                    onClick={handleSendResetNoticeForCollaborator}
                    disabled={isSendingEmail}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                    <span>
                      {isSendingEmail
                        ? 'Mengirim Email...'
                        : 'Kirim Notifikasi ke Gmail Pembuat'}
                    </span>
                  </button>
                )}

                {isCurrentUserCreator && forgotStep === 'send' && (
                  <button
                    type="button"
                    onClick={handleSendResetCode}
                    disabled={isSendingEmail}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                    <span>
                      {isSendingEmail
                        ? 'Mengirim Kode ke Gmail...'
                        : 'Kirim Kode ke Gmail'}
                    </span>
                  </button>
                )}

                {isCurrentUserCreator && forgotStep === 'verify' && (
                  <form onSubmit={handleVerifyResetCode} className="space-y-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      value={resetCodeInput}
                      onChange={(e) => {
                        setResetCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                        if (forgotError) setForgotError('');
                      }}
                      placeholder="000000"
                      autoFocus
                      required
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center text-lg font-bold font-mono-num tracking-[0.4em] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <button
                      type="submit"
                      disabled={isVerifyingPassword || resetCodeInput.length !== 6}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {isVerifyingPassword ? 'Memverifikasi...' : 'Verifikasi Kode'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSendResetCode}
                      disabled={isSendingEmail}
                      className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-50"
                    >
                      {isSendingEmail ? 'Mengirim ulang...' : 'Kirim ulang kode ke Gmail'}
                    </button>
                  </form>
                )}

                {isCurrentUserCreator && forgotStep === 'newPassword' && (
                  <form onSubmit={handleResetPasswordSubmit} className="space-y-3 text-left">
                    <div className="relative">
                      <input
                        type={showResetNewPassword ? 'text' : 'password'}
                        disabled={resetRemovePassword}
                        value={resetNewPassword}
                        onChange={(e) => {
                          setResetNewPassword(e.target.value);
                          if (forgotError) setForgotError('');
                        }}
                        placeholder={
                          resetRemovePassword
                            ? 'Kata sandi akan dihapus'
                            : 'Kata sandi baru...'
                        }
                        autoComplete="new-password"
                        autoFocus={!resetRemovePassword}
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetNewPassword((v) => !v)}
                        aria-label={
                          showResetNewPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {showResetNewPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resetRemovePassword}
                        onChange={(e) => {
                          setResetRemovePassword(e.target.checked);
                          if (e.target.checked) setResetNewPassword('');
                          if (forgotError) setForgotError('');
                        }}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      <span>Hapus kata sandi (buka untuk semua)</span>
                    </label>

                    <button
                      type="submit"
                      disabled={isSavingReset || (!resetRemovePassword && !resetNewPassword.trim())}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 transition-colors"
                    >
                      <LockOpen className="w-4 h-4" />
                      <span>
                        {isSavingReset ? 'Menyimpan...' : 'Simpan & Buka Dompet'}
                      </span>
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={resetForgotFlow}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
                >
                  Kembali ke masukan kata sandi
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleUnlockSubmit}
                className="max-w-sm mx-auto text-center space-y-4"
              >
                <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    Dompet "{activeGroup.name}" Terkunci
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Masukkan kata sandi untuk melihat isi dan mengelola dompet ini.
                    {activeGroup.createdBy ? ` (Dibuat oleh ${activeGroup.createdBy.split('@')[0]})` : ''}
                  </p>
                </div>

                <div className="relative text-left">
                  <input
                    type={showUnlockPassword ? 'text' : 'password'}
                    value={unlockInput}
                    onChange={(e) => {
                      setUnlockInput(e.target.value);
                      if (unlockError) setUnlockError('');
                    }}
                    placeholder="Masukkan kata sandi..."
                    autoComplete="current-password"
                    autoFocus
                    required
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowUnlockPassword((v) => !v)}
                    aria-label={showUnlockPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showUnlockPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {unlockError && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {unlockError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isVerifyingPassword || !unlockInput}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 transition-colors"
                >
                  <LockOpen className="w-4 h-4" />
                  <span>{isVerifyingPassword ? 'Memeriksa...' : 'Buka Dompet'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowForgotPassword(true);
                    setForgotStep('send');
                    setResetChallenge(null);
                    setResetCodeInput('');
                    setNeedsGmailPermission(false);
                    setRequestNoticeSent(false);
                    setForgotError('');
                  }}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                    unlockError
                      ? 'text-teal-700 dark:text-teal-400 underline underline-offset-2'
                      : 'text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Lupa kata sandi?</span>
                </button>
              </form>
            )}
          </div>
        ) : (
          <>
        {/* Add Wallet Form */}
        {showAddWalletForm && (
          <form
            onSubmit={handleAddWalletSubmit}
            className="bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-900/70 rounded-2xl p-4 sm:p-5 space-y-3.5"
          >
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
              Tambah Dompet / Rekening Baru
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-12 gap-2.5 sm:gap-3 items-end">
              <div className="col-span-2 md:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nama Rekening
                </label>
                <input
                  type="text"
                  value={walName}
                  onChange={(e) => setWalName(e.target.value)}
                  placeholder="Mis. Bank Mandiri, OVO, Kas Kecil"
                  required
                  autoFocus
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="col-span-1 md:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Dompet
                </label>
                <select
                  value={walGroupId}
                  onChange={(e) => setWalGroupId(e.target.value)}
                  className="w-full px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                >
                  {safeGroups.map((g) => {
                    const locked = isGroupLocked(g);
                    return (
                      <option key={g.id} value={g.id} disabled={locked}>
                        {locked ? `🔒 ${g.name} (terkunci)` : g.name}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="col-span-1 md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Jenis
                </label>
                <select
                  value={walType}
                  onChange={(e) => setWalType(e.target.value as WalletType)}
                  className="w-full px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="cash">Tunai</option>
                  <option value="bank">Rekening Bank</option>
                  <option value="ewallet">E-Wallet</option>
                  <option value="savings">Tabungan</option>
                  <option value="credit">Kartu Kredit</option>
                </select>
              </div>
              <div className="col-span-2 md:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Saldo Awal (Rp)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={walInitial}
                    onChange={(e) =>
                      setWalInitial(formatRupiahInput(e.target.value, true))
                    }
                    placeholder="0"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">Warna:</span>
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setWalColor(hex)}
                    aria-label={`Pilih warna ${hex}`}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      walColor === hex
                        ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110'
                        : ''
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowAddWalletForm(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Rekening</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* 1-Column Draggable, Clickable Wallet List for Active Sub-Menu */}
        {displayedWallets.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center space-y-2.5">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Belum ada dompet di sub-menu "{activeGroup.name}"
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tambahkan dompet baru ke sub-menu ini atau pindahkan dompet yang ada lewat tombol Ubah.
            </p>
            <button
              type="button"
              onClick={() => {
                setWalGroupId(activeGroup.id);
                setShowAddWalletForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Dompet ke {activeGroup.name}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 sm:gap-3">
            {displayedWallets.map((w) => {
              const isEditing = editingWalId === w.id;
              const isDragging = draggingWalletId === w.id;
              return (
                <div
                  key={w.id}
                  ref={(el) => {
                    if (el) rowRefs.current.set(w.id, el);
                    else rowRefs.current.delete(w.id);
                  }}
                  role={isEditing ? undefined : 'button'}
                  tabIndex={isEditing ? undefined : 0}
                  onPointerDown={(e) => handleRowPointerDown(e, w.id, false)}
                  onContextMenu={(e) => {
                    if (!isEditing) e.preventDefault();
                  }}
                  onClick={() => {
                    if (suppressClickRef.current || draggingWalletId) return;
                    if (!isEditing) setSelectedWalletId(w.id);
                  }}
                  onKeyDown={(e) => {
                    if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setSelectedWalletId(w.id);
                    }
                  }}
                  className={`w-full rounded-2xl border px-4 sm:px-5 py-3.5 sm:py-4 min-w-0 transition-all select-none ${
                    isDragging
                      ? 'bg-teal-50/90 dark:bg-teal-950/60 border-teal-500 shadow-lg ring-2 ring-teal-500/40 scale-[1.015] z-20 relative cursor-grabbing touch-none flex flex-col gap-3'
                      : isEditing
                        ? 'bg-white dark:bg-slate-900 border-teal-300 dark:border-teal-800'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex flex-col gap-3 cursor-pointer hover:border-teal-500/70 dark:hover:border-teal-600/70 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-600 group'
                  }`}
                >
                  {isEditing ? (
                    <div
                      className="space-y-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="grid grid-cols-2 md:grid-cols-12 gap-2.5 sm:gap-3 items-end">
                        <div className="col-span-2 md:col-span-4">
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Nama Dompet
                          </label>
                          <input
                            type="text"
                            value={editingWalName}
                            onChange={(e) => setEditingWalName(e.target.value)}
                            placeholder="Nama dompet"
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 select-text"
                          />
                        </div>
                        <div className="col-span-1 md:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Sub-menu
                          </label>
                          <select
                            value={editingWalGroupId}
                            onChange={(e) => setEditingWalGroupId(e.target.value)}
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                          >
                            {safeGroups.map((g) => {
                              const locked = isGroupLocked(g) && g.id !== editingWalGroupId;
                              return (
                                <option key={g.id} value={g.id} disabled={locked}>
                                  {locked ? `🔒 ${g.name} (terkunci)` : g.name}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                        <div className="col-span-1 md:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Jenis
                          </label>
                          <select
                            value={editingWalType}
                            onChange={(e) => setEditingWalType(e.target.value as WalletType)}
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                          >
                            <option value="cash">Tunai</option>
                            <option value="bank">Rekening Bank</option>
                            <option value="ewallet">E-Wallet</option>
                            <option value="savings">Tabungan</option>
                            <option value="credit">Kartu Kredit</option>
                          </select>
                        </div>
                        <div className="col-span-2 md:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Saldo Awal (Rp)
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                              Rp
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={editingWalInitial}
                              onChange={(e) =>
                                setEditingWalInitial(formatRupiahInput(e.target.value, true))
                              }
                              placeholder="0"
                              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num text-slate-900 dark:text-slate-100 select-text"
                            />
                          </div>
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={editingWalExcludeFromTotal}
                          onChange={(e) => setEditingWalExcludeFromTotal(e.target.checked)}
                          className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                        />
                        <span>Jangan masukkan ke perhitungan Total Saldo Bersih</span>
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
                            Warna:
                          </span>
                          {COLOR_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setEditingWalColor(hex)}
                              aria-label={`Pilih warna ${hex}`}
                              className={`w-5 h-5 rounded-full transition-transform ${
                                editingWalColor === hex
                                  ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110'
                                  : ''
                              }`}
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-2 ml-auto">
                          <button
                            type="button"
                            onClick={() => setEditingWalId(null)}
                            className="px-3 py-1.5 rounded-xl text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveWalletEdit(w.id)}
                            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800"
                          >
                            Simpan Perubahan
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Top Row: Grip + Icon + Name & Type + Chevron */}
                      <div className="flex items-center justify-between gap-2.5 min-w-0">
                        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                          {groupWallets.length > 1 && (
                            <div
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                handleRowPointerDown(e, w.id, true);
                              }}
                              title="Tahan & geser untuk mengurutkan"
                              className={`p-1 -ml-1.5 rounded-lg text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-300 shrink-0 touch-none ${
                                isDragging
                                  ? 'text-teal-600 dark:text-teal-400 cursor-grabbing'
                                  : 'cursor-grab'
                              }`}
                            >
                              <GripVertical className="w-4 h-4" />
                            </div>
                          )}
                          <span
                            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                            style={{ backgroundColor: w.color }}
                          >
                            <CategoryIcon icon={w.icon} className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                              {w.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {WALLET_TYPE_LABELS[w.type]} · {w.transactionCount} transaksi
                              {w.excludeFromTotal && (
                                <span className="text-amber-700 dark:text-amber-400 font-medium">
                                  {' '}· Di luar total
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 shrink-0 transition-transform group-hover:translate-x-0.5" />
                      </div>

                      {/* Bottom Row: Nominal Balance + Action Icons */}
                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/90 min-w-0">
                        <div className="min-w-0">
                          <p
                            className={`text-base sm:text-lg font-bold font-mono-num whitespace-nowrap ${
                              w.excludeFromTotal
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {formatRupiah(w.currentBalance)}
                          </p>
                          <p className="text-[11px] sm:text-xs font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap mt-0.5">
                            <span className="text-emerald-600 dark:text-emerald-400">
                              +{formatRupiah(w.monthIncome)}
                            </span>
                            {' / '}
                            <span className="text-rose-600 dark:text-rose-400">
                              -{formatRupiah(w.monthExpense)}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateWallet(w.id, {
                                excludeFromTotal: !w.excludeFromTotal,
                              });
                            }}
                            title={
                              w.excludeFromTotal
                                ? 'Dikecualikan dari Total Saldo Bersih (klik untuk sertakan)'
                                : 'Dihitung di Total Saldo Bersih (klik untuk kecualikan)'
                            }
                            aria-label={
                              w.excludeFromTotal
                                ? `Sertakan ${w.name} ke total saldo bersih`
                                : `Kecualikan ${w.name} dari total saldo bersih`
                            }
                            className={`min-h-[36px] min-w-[36px] flex items-center justify-center p-2 rounded-xl transition-colors ${
                              w.excludeFromTotal
                                ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                : 'text-slate-400 hover:text-teal-700 hover:bg-teal-50 dark:hover:text-teal-300 dark:hover:bg-teal-950/40'
                            }`}
                          >
                            {w.excludeFromTotal ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditWallet(w);
                            }}
                            aria-label={`Ubah dompet ${w.name}`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {walletsWithBalance.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteWallet(w.id);
                              }}
                              aria-label={`Hapus dompet ${w.name}`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
      </section>

      {/* Section 2: Categories (with full add, edit, delete) */}
      <section className="space-y-3 sm:space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              Kategori Pemasukan & Pengeluaran ({state.categories.length})
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Tambah, ubah nama/ikon/warna, atau hapus kategori sesuai kebutuhan pencatatan Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddCategoryForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 transition-colors shrink-0 min-h-[38px]"
          >
            {showAddCategoryForm ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Tutup</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tambah Kategori</span>
                <span className="sm:hidden">Kategori</span>
              </>
            )}
          </button>
        </div>

        {showAddCategoryForm && (
          <form
            onSubmit={handleAddCategorySubmit}
            className="bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-900/70 rounded-2xl p-4 sm:p-5 space-y-3.5"
          >
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
              Tambah Kategori Baru
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-12 gap-2.5 sm:gap-3">
              <div className="col-span-2 md:col-span-5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Nama Kategori
                </label>
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Mis. Cicilan Motor, Freelance..."
                  required
                  autoFocus
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="col-span-1 md:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Tipe
                </label>
                <select
                  value={catType}
                  onChange={(e) => setCatType(e.target.value as 'expense' | 'income')}
                  className="w-full px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="expense">Pengeluaran</option>
                  <option value="income">Pemasukan</option>
                </select>
              </div>
              <div className="col-span-1 md:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Ikon
                </label>
                <select
                  value={catIcon}
                  onChange={(e) => setCatIcon(e.target.value as CategoryIconKey)}
                  className="w-full px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                >
                  {AVAILABLE_CATEGORY_ICONS.map((ic) => (
                    <option key={ic.key} value={ic.key}>
                      {ic.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">Warna:</span>
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setCatColor(hex)}
                    aria-label={`Pilih warna ${hex}`}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      catColor === hex
                        ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110'
                        : ''
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowAddCategoryForm(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Simpan Kategori</span>
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
          {(['expense', 'income'] as const).map((groupType) => {
            const rawList = state.categories.filter((c) => c.type === groupType);
            const list = (() => {
              if (draggingCatType !== groupType || !catDragOrderIds) return rawList;
              const map = new Map(rawList.map((c) => [c.id, c]));
              const ordered: Category[] = [];
              for (const id of catDragOrderIds) {
                const item = map.get(id);
                if (item) {
                  ordered.push(item);
                  map.delete(id);
                }
              }
              map.forEach((item) => ordered.push(item));
              return ordered;
            })();
            return (
              <div
                key={groupType}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5"
              >
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
                  {groupType === 'expense' ? 'Kategori Pengeluaran' : 'Kategori Pemasukan'} (
                  {rawList.length})
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {list.map((c) => {
                    const isEditing = editingCatId === c.id;
                    const isDragging = draggingCatId === c.id;
                    return (
                      <div
                        key={c.id}
                        ref={(el) => {
                          if (el) catRowRefs.current.set(c.id, el);
                          else catRowRefs.current.delete(c.id);
                        }}
                        onPointerDown={(e) =>
                          handleCatRowPointerDown(e, c.id, groupType, false)
                        }
                        onContextMenu={(e) => {
                          if (!isEditing) e.preventDefault();
                        }}
                        className={`py-2.5 sm:py-3 transition-all select-none ${
                          isDragging
                            ? 'bg-teal-50/90 dark:bg-teal-950/60 border border-teal-500 rounded-xl px-2.5 shadow-lg ring-2 ring-teal-500/40 scale-[1.015] z-20 relative cursor-grabbing touch-none'
                            : ''
                        }`}
                      >
                        {isEditing ? (
                          <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-teal-200 dark:border-teal-900/70">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                              <input
                                type="text"
                                value={editingCatName}
                                onChange={(e) => setEditingCatName(e.target.value)}
                                placeholder="Nama kategori"
                                className="sm:col-span-7 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-slate-100 select-text"
                              />
                              <select
                                value={editingCatIcon}
                                onChange={(e) =>
                                  setEditingCatIcon(e.target.value as CategoryIconKey)
                                }
                                className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                              >
                                {AVAILABLE_CATEGORY_ICONS.map((ic) => (
                                  <option key={ic.key} value={ic.key}>
                                    {ic.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {COLOR_SWATCHES.map((hex) => (
                                  <button
                                    key={hex}
                                    type="button"
                                    onClick={() => setEditingCatColor(hex)}
                                    aria-label={`Pilih warna ${hex}`}
                                    className={`w-5 h-5 rounded-full transition-transform ${
                                      editingCatColor === hex
                                        ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110'
                                        : ''
                                    }`}
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </div>
                              <div className="flex items-center gap-1.5 ml-auto">
                                <button
                                  type="button"
                                  onClick={() => setEditingCatId(null)}
                                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveCategoryEdit(c.id)}
                                  className="px-3 py-1 rounded-lg text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800"
                                >
                                  Simpan
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                              {rawList.length > 1 && (
                                <div
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    handleCatRowPointerDown(e, c.id, groupType, true);
                                  }}
                                  title="Tahan & geser untuk mengurutkan"
                                  className={`p-1 -ml-1 rounded-lg text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-300 shrink-0 touch-none ${
                                    isDragging
                                      ? 'text-teal-600 dark:text-teal-400 cursor-grabbing'
                                      : 'cursor-grab'
                                  }`}
                                >
                                  <GripVertical className="w-4 h-4" />
                                </div>
                              )}
                              <span
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                                style={{ backgroundColor: c.color }}
                              >
                                <CategoryIcon icon={c.icon} className="w-4 h-4" />
                              </span>
                              <span className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                                {c.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditCategory(c)}
                                aria-label={`Ubah kategori ${c.name}`}
                                className="min-h-[34px] min-w-[34px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {rawList.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteCategory(c.id)}
                                  aria-label={`Hapus kategori ${c.name}`}
                                  className="min-h-[34px] min-w-[34px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <WalletHistoryModal
        open={Boolean(selectedWallet)}
        wallet={selectedWallet}
        allTransactions={allTransactions}
        activeMonthKey={activeMonthKey}
        categoryMap={categoryMap}
        walletMap={walletMap}
        onClose={() => setSelectedWalletId(null)}
        onNewTransaction={onNewTransactionForWallet}
        onEditTransaction={onEditTransaction}
        onDeleteTransaction={onDeleteTransaction}
        onToggleExcludeFromTotal={(walletId, exclude) =>
          onUpdateWallet(walletId, { excludeFromTotal: exclude })
        }
      />
    </div>
  );
}
