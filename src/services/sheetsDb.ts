import {
  BudgetPlan,
  Category,
  CategoryIconKey,
  Transaction,
  TransactionType,
  WalletAccount,
  WalletGroup,
  WalletType,
} from '../types/finance';
import { UnauthorizedError } from './googleAuth';

export type ShareAccessMode = 'writer' | 'reader' | 'private' | 'unknown';

export interface SpreadsheetInfo {
  id: string;
  name: string;
  url: string;
  shareMode: ShareAccessMode;
  sheetTitles: string[];
  sheetIds: Record<string, number>;
}

export interface DriveSpreadsheetItem {
  id: string;
  name: string;
  webViewLink: string;
  modifiedTime?: string;
}

const SHEET_TABS = {
  transactions: 'Transaksi',
  wallets: 'Dompet',
  categories: 'Kategori',
  budgets: 'Anggaran',
  walletGroups: 'Grup Dompet',
} as const;

const HEADERS = {
  transactions: [
    'ID',
    'Tipe',
    'Nominal',
    'ID Kategori',
    'ID Dompet',
    'ID Dompet Tujuan',
    'Tanggal',
    'Waktu',
    'Catatan',
    'Dibuat Pada',
    'Diperbarui Pada',
    'Dicatat Oleh',
  ],
  wallets: [
    'ID',
    'Nama Dompet',
    'Jenis',
    'Saldo Awal',
    'Warna',
    'Ikon',
    'Catatan',
    'ID Grup',
    'Kecualikan dari Total',
  ],
  categories: ['ID', 'Nama Kategori', 'Tipe', 'Ikon', 'Warna', 'Bawaan'],
  budgets: [
    'ID',
    'Bulan (YYYY-MM)',
    'ID Kategori',
    'Batas Nominal',
    'Dari Tanggal',
    'Sampai Tanggal',
  ],
  walletGroups: ['ID', 'Nama Grup', 'Hash Sandi', 'Dibuat Oleh'],
};

// Google Sheets / Excel epoch: 1899-12-30 UTC
const SHEETS_EPOCH_MS = Date.UTC(1899, 11, 30);

function serialToIsoDate(serial: number): string {
  const days = Math.floor(serial);
  const dt = new Date(SHEETS_EPOCH_MS + days * 86400000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeSheetDate(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1000) {
    return serialToIsoDate(raw);
  }
  const str = String(raw ?? '').trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  // Numeric string from legacy USER_ENTERED serial date
  if (/^\d+(\.\d+)?$/.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num) && num > 1000) return serialToIsoDate(num);
  }
  // dd/mm/yyyy or d/m/yyyy fallback
  const dmy = str.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  // yyyy/m/d fallback
  const ymd = str.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  return str;
}

function normalizeSheetTime(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const frac = ((raw % 1) + 1) % 1;
    const totalMinutes = Math.round(frac * 24 * 60) % 1440;
    const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  const str = String(raw ?? '').trim();
  if (!str) return '00:00';
  const hm = str.match(/^(\d{1,2}):(\d{2})/);
  if (hm) {
    return `${hm[1].padStart(2, '0')}:${hm[2]}`;
  }
  if (/^0?\.\d+$/.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num)) {
      const totalMinutes = Math.round((num % 1) * 24 * 60) % 1440;
      const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
      const mm = String(totalMinutes % 60).padStart(2, '0');
      return `${hh}:${mm}`;
    }
  }
  return str;
}

function normalizeSheetMonthKey(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1000) {
    return serialToIsoDate(raw).slice(0, 7);
  }
  const str = String(raw ?? '').trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}/.test(str)) return str.slice(0, 7);
  if (/^\d+(\.\d+)?$/.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num) && num > 1000) return serialToIsoDate(num).slice(0, 7);
  }
  const my = str.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (my) return `${my[2]}-${my[1].padStart(2, '0')}`;
  const ym = str.match(/^(\d{4})[/.-](\d{1,2})$/);
  if (ym) return `${ym[1]}-${ym[2].padStart(2, '0')}`;
  return str;
}

function normalizeSheetNumber(raw: unknown, allowNegative = false): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const str = String(raw ?? '').trim();
  if (!str) return 0;
  const direct = Number(str);
  if (Number.isFinite(direct)) return direct;
  const pattern = allowNegative ? /[^0-9-]/g : /[^0-9]/g;
  const cleaned = str.replace(pattern, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function apiFetch(url: string, accessToken: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    throw new UnauthorizedError();
  }
  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      errMsg = errBody?.error?.message || errMsg;
    } catch {
      // ignore json parse failure
    }
    throw new Error(errMsg);
  }
  if (res.status === 204) return null;
  return res.json();
}

export function parseSpreadsheetId(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

export async function listAppSpreadsheets(
  accessToken: string
): Promise<DriveSpreadsheetItem[]> {
  const q = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const fields = encodeURIComponent('files(id,name,webViewLink,modifiedTime)');
  const data = await apiFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=modifiedTime desc&pageSize=20`,
    accessToken
  );
  return Array.isArray(data?.files) ? data.files : [];
}

export async function getSpreadsheetInfo(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetInfo> {
  const meta = await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );

  const sheetTitles: string[] = [];
  const sheetIds: Record<string, number> = {};
  if (Array.isArray(meta?.sheets)) {
    for (const s of meta.sheets as Array<{ properties?: { sheetId?: number; title?: string } }>) {
      const title = s.properties?.title || '';
      if (!title) continue;
      sheetTitles.push(title);
      if (typeof s.properties?.sheetId === 'number') {
        sheetIds[title] = s.properties.sheetId;
      }
    }
  }

  let shareMode: ShareAccessMode = 'unknown';
  try {
    const driveMeta = await apiFetch(
      `https://www.googleapis.com/drive/v3/files/${spreadsheetId}?fields=permissions(id,type,role)`,
      accessToken
    );
    const perms: Array<{ id: string; type: string; role: string }> =
      driveMeta?.permissions ?? [];
    const anyonePerm = perms.find((p) => p.type === 'anyone');
    if (!anyonePerm) {
      shareMode = 'private';
    } else if (anyonePerm.role === 'writer' || anyonePerm.role === 'organizer') {
      shareMode = 'writer';
    } else {
      shareMode = 'reader';
    }
  } catch {
    shareMode = 'unknown';
  }

  return {
    id: meta.spreadsheetId || spreadsheetId,
    name: meta.properties?.title || 'Spreadsheet Keuangan',
    url:
      meta.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    shareMode,
    sheetTitles,
    sheetIds,
  };
}

export async function setSpreadsheetPublicAccess(
  accessToken: string,
  spreadsheetId: string,
  mode: 'writer' | 'reader' | 'private'
): Promise<void> {
  const driveMeta = await apiFetch(
    `https://www.googleapis.com/drive/v3/files/${spreadsheetId}?fields=permissions(id,type,role)`,
    accessToken
  );
  const perms: Array<{ id: string; type: string; role: string }> =
    driveMeta?.permissions ?? [];
  const existingAnyone = perms.find((p) => p.type === 'anyone');

  if (mode === 'private') {
    if (existingAnyone) {
      await apiFetch(
        `https://www.googleapis.com/drive/v3/files/${spreadsheetId}/permissions/${existingAnyone.id}`,
        accessToken,
        { method: 'DELETE' }
      );
    }
    return;
  }

  if (existingAnyone) {
    if (existingAnyone.role !== mode) {
      await apiFetch(
        `https://www.googleapis.com/drive/v3/files/${spreadsheetId}/permissions/${existingAnyone.id}`,
        accessToken,
        {
          method: 'PATCH',
          body: JSON.stringify({ role: mode }),
        }
      );
    }
  } else {
    await apiFetch(
      `https://www.googleapis.com/drive/v3/files/${spreadsheetId}/permissions`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          type: 'anyone',
          role: mode,
        }),
      }
    );
  }
}

function walletToRow(w: WalletAccount): (string | number)[] {
  return [
    w.id,
    w.name,
    w.type,
    w.initialBalance,
    w.color,
    w.icon,
    w.note ?? '',
    w.groupId ?? '',
    w.excludeFromTotal ? 'true' : 'false',
  ];
}

function walletGroupToRow(g: WalletGroup): string[] {
  return [g.id, g.name, g.passwordHash ?? '', g.createdBy ?? ''];
}

function categoryToRow(c: Category): (string | number | boolean)[] {
  return [c.id, c.name, c.type, c.icon, c.color, Boolean(c.isDefault)];
}

function budgetToRow(b: BudgetPlan): (string | number)[] {
  return [
    b.id,
    b.monthKey,
    b.categoryId,
    b.limitAmount,
    b.startDate ?? '',
    b.endDate ?? '',
  ];
}

function transactionToRow(
  tx: Transaction,
  actorEmail?: string
): (string | number)[] {
  return [
    tx.id,
    tx.type,
    tx.amount,
    tx.categoryId,
    tx.walletId,
    tx.toWalletId ?? '',
    tx.date,
    tx.time,
    tx.note ?? '',
    tx.createdAt,
    tx.updatedAt,
    actorEmail ?? tx.createdBy ?? '',
  ];
}

function rowToTransaction(r: unknown[]): Transaction {
  const rawType = String(r[1] ?? 'expense').trim();
  const type: TransactionType =
    rawType === 'income' || rawType === 'transfer' ? rawType : 'expense';
  return {
    id: String(r[0]),
    type,
    amount: normalizeSheetNumber(r[2], false),
    categoryId: String(r[3] ?? '').trim(),
    walletId: String(r[4] ?? '').trim(),
    toWalletId: r[5] ? String(r[5]).trim() : undefined,
    date: normalizeSheetDate(r[6]),
    time: normalizeSheetTime(r[7]),
    note: String(r[8] ?? ''),
    createdAt: normalizeSheetNumber(r[9]) || Date.now(),
    updatedAt: normalizeSheetNumber(r[10]) || Date.now(),
    createdBy: r[11] ? String(r[11]).trim() : undefined,
  };
}

export async function createDatabaseSpreadsheet(
  accessToken: string,
  title: string,
  shareMode: 'writer' | 'reader' | 'private',
  initialWallets: WalletAccount[],
  initialCategories: Category[],
  initialWalletGroups: WalletGroup[] = [{ id: 'grp-default', name: 'Dompet 1' }]
): Promise<SpreadsheetInfo> {
  const created = await apiFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: {
          title: title.trim() || 'KasKu Database Keuangan',
          locale: 'id_ID',
        },
        sheets: [
          {
            properties: {
              title: SHEET_TABS.transactions,
              gridProperties: { frozenRowCount: 1 },
            },
          },
          {
            properties: {
              title: SHEET_TABS.wallets,
              gridProperties: { frozenRowCount: 1 },
            },
          },
          {
            properties: {
              title: SHEET_TABS.categories,
              gridProperties: { frozenRowCount: 1 },
            },
          },
          {
            properties: {
              title: SHEET_TABS.budgets,
              gridProperties: { frozenRowCount: 1 },
            },
          },
          {
            properties: {
              title: SHEET_TABS.walletGroups,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        ],
      }),
    }
  );

  const spreadsheetId: string = created.spreadsheetId;

  // Use RAW so dates (YYYY-MM-DD), times (HH:mm), monthKeys (YYYY-MM) and IDs stay verbatim strings
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: [
          {
            range: `${SHEET_TABS.transactions}!A1:L1`,
            values: [HEADERS.transactions],
          },
          {
            range: `${SHEET_TABS.wallets}!A1:I${1 + initialWallets.length}`,
            values: [HEADERS.wallets, ...initialWallets.map(walletToRow)],
          },
          {
            range: `${SHEET_TABS.categories}!A1:F${1 + initialCategories.length}`,
            values: [HEADERS.categories, ...initialCategories.map(categoryToRow)],
          },
          {
            range: `${SHEET_TABS.budgets}!A1:F1`,
            values: [HEADERS.budgets],
          },
          {
            range: `${SHEET_TABS.walletGroups}!A1:D${1 + initialWalletGroups.length}`,
            values: [HEADERS.walletGroups, ...initialWalletGroups.map(walletGroupToRow)],
          },
        ],
      }),
    }
  );

  // Format header rows cleanly
  const sheetIds: number[] = (created.sheets ?? []).map(
    (s: { properties?: { sheetId?: number } }) => s.properties?.sheetId ?? 0
  );
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: sheetIds.map((sheetId) => ({
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.059, green: 0.463, blue: 0.431 },
                textFormat: {
                  foregroundColor: { red: 1, green: 1, blue: 1 },
                  bold: true,
                },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        })),
      }),
    }
  );

  if (shareMode !== 'private') {
    await setSpreadsheetPublicAccess(accessToken, spreadsheetId, shareMode);
  }

  return getSpreadsheetInfo(accessToken, spreadsheetId);
}

export async function ensureDatabaseTabs(
  accessToken: string,
  spreadsheetId: string,
  defaultWallets: WalletAccount[],
  defaultCategories: Category[],
  defaultWalletGroups: WalletGroup[] = [{ id: 'grp-default', name: 'Dompet 1' }]
): Promise<SpreadsheetInfo> {
  const info = await getSpreadsheetInfo(accessToken, spreadsheetId);
  const existingSet = new Set(info.sheetTitles);
  const missingTabs = Object.values(SHEET_TABS).filter((t) => !existingSet.has(t));

  if (missingTabs.length > 0) {
    await apiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: {
              properties: {
                title,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        }),
      }
    );

    const updates: Array<{ range: string; values: unknown[][] }> = [];
    if (missingTabs.includes(SHEET_TABS.transactions)) {
      updates.push({
        range: `${SHEET_TABS.transactions}!A1:L1`,
        values: [HEADERS.transactions],
      });
    }
    if (missingTabs.includes(SHEET_TABS.wallets)) {
      updates.push({
        range: `${SHEET_TABS.wallets}!A1:I${1 + defaultWallets.length}`,
        values: [HEADERS.wallets, ...defaultWallets.map(walletToRow)],
      });
    }
    if (missingTabs.includes(SHEET_TABS.categories)) {
      updates.push({
        range: `${SHEET_TABS.categories}!A1:F${1 + defaultCategories.length}`,
        values: [HEADERS.categories, ...defaultCategories.map(categoryToRow)],
      });
    }
    if (missingTabs.includes(SHEET_TABS.budgets)) {
      updates.push({
        range: `${SHEET_TABS.budgets}!A1:F1`,
        values: [HEADERS.budgets],
      });
    }
    if (missingTabs.includes(SHEET_TABS.walletGroups)) {
      updates.push({
        range: `${SHEET_TABS.walletGroups}!A1:D${1 + defaultWalletGroups.length}`,
        values: [HEADERS.walletGroups, ...defaultWalletGroups.map(walletGroupToRow)],
      });
    }

    if (updates.length > 0) {
      await apiFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: updates,
          }),
        }
      );
    }
    return getSpreadsheetInfo(accessToken, spreadsheetId);
  }

  return info;
}

export async function readDatabaseFromSpreadsheet(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  transactions: Transaction[];
  wallets: WalletAccount[];
  categories: Category[];
  budgets: BudgetPlan[];
  walletGroups: WalletGroup[];
}> {
  const ranges = [
    `${SHEET_TABS.transactions}!A2:L`,
    `${SHEET_TABS.wallets}!A2:I`,
    `${SHEET_TABS.categories}!A2:F`,
    `${SHEET_TABS.budgets}!A2:F`,
    `${SHEET_TABS.walletGroups}!A2:D`,
  ]
    .map((r) => `ranges=${encodeURIComponent(r)}`)
    .join('&');

  const res = await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE`,
    accessToken
  );

  const valueRanges: Array<{ values?: unknown[][] }> = res?.valueRanges ?? [];
  const txRows = valueRanges[0]?.values ?? [];
  const walRows = valueRanges[1]?.values ?? [];
  const catRows = valueRanges[2]?.values ?? [];
  const budRows = valueRanges[3]?.values ?? [];
  const grpRows = valueRanges[4]?.values ?? [];

  const transactions: Transaction[] = txRows
    .filter((r) => r && r[0])
    .map(rowToTransaction);

  const walletGroups: WalletGroup[] = grpRows
    .filter((r) => r && r[0])
    .map((r) => ({
      id: String(r[0]).trim(),
      name: String(r[1] ?? 'Dompet'),
      passwordHash: r[2] ? String(r[2]).trim() : undefined,
      createdBy: r[3] ? String(r[3]).trim() : undefined,
    }));

  const wallets: WalletAccount[] = walRows
    .filter((r) => r && r[0])
    .map((r) => ({
      id: String(r[0]).trim(),
      name: String(r[1] ?? 'Dompet'),
      type: (String(r[2] ?? 'cash').trim() as WalletType) || 'cash',
      initialBalance: normalizeSheetNumber(r[3], true),
      color: String(r[4] ?? '#0F766E'),
      icon: (String(r[5] ?? 'wallet').trim() as CategoryIconKey) || 'wallet',
      note: r[6] ? String(r[6]) : undefined,
      groupId: r[7] ? String(r[7]).trim() : undefined,
      excludeFromTotal:
        String(r[8] ?? '').trim().toLowerCase() === 'true' || r[8] === true,
    }));

  const categories: Category[] = catRows
    .filter((r) => r && r[0])
    .map((r) => ({
      id: String(r[0]).trim(),
      name: String(r[1] ?? 'Kategori'),
      type: String(r[2]).trim() === 'income' ? 'income' : 'expense',
      icon: (String(r[3] ?? 'more-horizontal').trim() as CategoryIconKey) || 'more-horizontal',
      color: String(r[4] ?? '#64748B'),
      isDefault: String(r[5]).toLowerCase() === 'true' || r[5] === true,
    }));

  const budgets: BudgetPlan[] = budRows
    .filter((r) => r && r[0])
    .map((r) => {
      const startDate = normalizeSheetDate(r[4]);
      const endDate = normalizeSheetDate(r[5]);
      return {
        id: String(r[0]).trim(),
        monthKey: normalizeSheetMonthKey(r[1]),
        categoryId: String(r[2] ?? 'global').trim(),
        limitAmount: normalizeSheetNumber(r[3], false),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      };
    });

  return { transactions, wallets, categories, budgets, walletGroups };
}

export async function appendTransactionToSheet(
  accessToken: string,
  spreadsheetId: string,
  tx: Transaction,
  actorEmail?: string
): Promise<void> {
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.transactions}!A1:L1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        values: [transactionToRow(tx, actorEmail)],
      }),
    }
  );
}

/**
 * Updates a single transaction row in-place so concurrent edits by other users
 * are never wiped out and the sheet is never temporarily emptied.
 */
export async function updateTransactionInSheet(
  accessToken: string,
  spreadsheetId: string,
  id: string,
  patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>,
  actorEmail?: string
): Promise<boolean> {
  const res = await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.transactions}!A2:L`)}?valueRenderOption=UNFORMATTED_VALUE`,
    accessToken
  );
  const rows: unknown[][] = Array.isArray(res?.values) ? res.values : [];
  const rowIndex = rows.findIndex((r) => r && String(r[0]).trim() === id);
  if (rowIndex === -1) {
    return false;
  }

  const existing = rowToTransaction(rows[rowIndex]);
  const updated: Transaction = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: Date.now(),
    createdBy: actorEmail ?? existing.createdBy,
  };
  const rowNumber = rowIndex + 2;

  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.transactions}!A${rowNumber}:L${rowNumber}`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [transactionToRow(updated, actorEmail ?? existing.createdBy)],
      }),
    }
  );
  return true;
}

/**
 * Atomically deletes a single transaction row using deleteDimension
 * so concurrent rows added by other users remain untouched.
 */
export async function deleteTransactionFromSheet(
  accessToken: string,
  spreadsheetId: string,
  id: string,
  knownSheetId?: number
): Promise<boolean> {
  const res = await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.transactions}!A2:A`)}?valueRenderOption=UNFORMATTED_VALUE`,
    accessToken
  );
  const rows: unknown[][] = Array.isArray(res?.values) ? res.values : [];
  const rowIndex = rows.findIndex((r) => r && String(r[0]).trim() === id);
  if (rowIndex === -1) {
    return false;
  }

  let sheetId = knownSheetId;
  if (typeof sheetId !== 'number') {
    const info = await getSpreadsheetInfo(accessToken, spreadsheetId);
    sheetId = info.sheetIds[SHEET_TABS.transactions];
  }
  if (typeof sheetId !== 'number') {
    throw new Error('Tab Transaksi tidak ditemukan di spreadsheet.');
  }

  const zeroBasedSheetRow = rowIndex + 1; // +1 for header row at index 0
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: zeroBasedSheetRow,
                endIndex: zeroBasedSheetRow + 1,
              },
            },
          },
        ],
      }),
    }
  );
  return true;
}

export async function overwriteTransactionsSheet(
  accessToken: string,
  spreadsheetId: string,
  transactions: Transaction[],
  actorEmail?: string
): Promise<void> {
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.transactions}!A2:L`)}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) }
  );
  if (transactions.length === 0) return;
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.transactions}!A2`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: transactions.map((t) => transactionToRow(t, t.createdBy ?? actorEmail)),
      }),
    }
  );
}

export async function overwriteWalletsSheet(
  accessToken: string,
  spreadsheetId: string,
  wallets: WalletAccount[]
): Promise<void> {
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.wallets}!A2:I`)}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) }
  );
  if (wallets.length === 0) return;
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.wallets}!A2`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: wallets.map(walletToRow),
      }),
    }
  );
}

export async function overwriteWalletGroupsSheet(
  accessToken: string,
  spreadsheetId: string,
  walletGroups: WalletGroup[]
): Promise<void> {
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.walletGroups}!A2:D`)}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) }
  );
  if (walletGroups.length === 0) return;
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.walletGroups}!A2`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: walletGroups.map(walletGroupToRow),
      }),
    }
  );
}

export async function overwriteCategoriesSheet(
  accessToken: string,
  spreadsheetId: string,
  categories: Category[]
): Promise<void> {
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.categories}!A2:F`)}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) }
  );
  if (categories.length === 0) return;
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.categories}!A2`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: categories.map(categoryToRow),
      }),
    }
  );
}

export async function overwriteBudgetsSheet(
  accessToken: string,
  spreadsheetId: string,
  budgets: BudgetPlan[]
): Promise<void> {
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.budgets}!A2:F`)}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) }
  );
  if (budgets.length === 0) return;
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${SHEET_TABS.budgets}!A2`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: budgets.map(budgetToRow),
      }),
    }
  );
}

export async function overwriteFullDatabaseToSheet(
  accessToken: string,
  spreadsheetId: string,
  payload: {
    transactions: Transaction[];
    wallets: WalletAccount[];
    categories: Category[];
    budgets: BudgetPlan[];
    walletGroups?: WalletGroup[];
  },
  actorEmail?: string
): Promise<void> {
  const tasks: Promise<void>[] = [
    overwriteTransactionsSheet(accessToken, spreadsheetId, payload.transactions, actorEmail),
    overwriteWalletsSheet(accessToken, spreadsheetId, payload.wallets),
    overwriteCategoriesSheet(accessToken, spreadsheetId, payload.categories),
    overwriteBudgetsSheet(accessToken, spreadsheetId, payload.budgets),
  ];
  if (payload.walletGroups) {
    tasks.push(
      overwriteWalletGroupsSheet(accessToken, spreadsheetId, payload.walletGroups)
    );
  }
  await Promise.all(tasks);
}
