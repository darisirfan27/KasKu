import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { Category, Transaction, WalletAccount } from '../types/finance';
import { BudgetStatusItem, CategoryBreakdownItem } from '../hooks/useFinanceStore';
import {
  formatDateGroupId,
  formatRupiah,
} from './format';

interface ExportPayload {
  periodLabel: string;
  periodFileKey: string;
  profileName: string;
  totalNetWorth: number;
  summary: {
    income: number;
    expense: number;
    transfer: number;
    net: number;
    savingsRate: number;
  };
  transactions: Transaction[];
  expenseByCategory: CategoryBreakdownItem[];
  budgetStatuses: BudgetStatusItem[];
  categoryMap: Map<string, Category>;
  walletMap: Map<string, WalletAccount>;
}

function getTypeLabel(type: Transaction['type']): string {
  if (type === 'income') return 'Pemasukan';
  if (type === 'expense') return 'Pengeluaran';
  return 'Transfer';
}

export function exportToExcel(data: ExportPayload): void {
  const periodLabel = data.periodLabel;
  const workbook = XLSX.utils.book_new();

  // Sheet 1: Ringkasan Keuangan
  const summaryRows = [
    ['LAPORAN KEUANGAN - KASKU'],
    ['Periode', periodLabel],
    ['Profil', data.profileName],
    ['Tanggal Ekspor', new Date().toLocaleString('id-ID')],
    [],
    ['RINGKASAN ARUS KAS', 'NILAI (IDR)'],
    ['Total Saldo Seluruh Dompet', data.totalNetWorth],
    ['Total Pemasukan Periode Ini', data.summary.income],
    ['Total Pengeluaran Periode Ini', data.summary.expense],
    ['Arus Kas Bersih (Selisih)', data.summary.net],
    ['Rasio Tabungan (%)', `${data.summary.savingsRate}%`],
    ['Total Transaksi Tercatat', data.transactions.length],
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 34 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Ringkasan');

  // Sheet 2: Daftar Transaksi
  const txHeader = [
    'Tanggal',
    'Waktu',
    'Tipe',
    'Kategori',
    'Dompet / Sumber',
    'Dompet Tujuan',
    'Catatan',
    'Nominal (IDR)',
  ];
  const txRows = data.transactions.map((tx) => {
    const catName =
      tx.type === 'transfer'
        ? 'Transfer Antar Dompet'
        : (data.categoryMap.get(tx.categoryId)?.name ?? 'Lainnya');
    const walletName = data.walletMap.get(tx.walletId)?.name ?? '-';
    const toWalletName =
      tx.type === 'transfer' && tx.toWalletId
        ? (data.walletMap.get(tx.toWalletId)?.name ?? '-')
        : '-';
    return [
      tx.date,
      tx.time,
      getTypeLabel(tx.type),
      catName,
      walletName,
      toWalletName,
      tx.note || '-',
      tx.type === 'expense' ? -tx.amount : tx.amount,
    ];
  });
  const txSheet = XLSX.utils.aoa_to_sheet([txHeader, ...txRows]);
  txSheet['!cols'] = [
    { wch: 13 },
    { wch: 8 },
    { wch: 14 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
    { wch: 34 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(workbook, txSheet, 'Transaksi');

  // Sheet 3: Rincian Kategori Pengeluaran
  const catHeader = ['Kategori Pengeluaran', 'Jumlah Transaksi', 'Total (IDR)', 'Persentase (%)'];
  const catRows = data.expenseByCategory.map((item) => [
    item.category.name,
    item.count,
    item.total,
    Number(item.percentage.toFixed(1)),
  ]);
  const catSheet = XLSX.utils.aoa_to_sheet([catHeader, ...catRows]);
  catSheet['!cols'] = [{ wch: 26 }, { wch: 18 }, { wch: 18 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(workbook, catSheet, 'Kategori Pengeluaran');

  // Sheet 4: Anggaran Bulanan
  const budHeader = ['Kategori Anggaran', 'Batas Bulanan (IDR)', 'Terpakai (IDR)', 'Sisa (IDR)', 'Pemakaian (%)', 'Status'];
  const budRows = data.budgetStatuses.map((b) => [
    b.category ? b.category.name : 'Anggaran Total Bulanan',
    b.budget.limitAmount,
    b.spent,
    b.remaining,
    Number(b.percentage.toFixed(1)),
    b.status === 'exceeded' ? 'Melebihi Batas' : b.status === 'warning' ? 'Mendekati Batas' : 'Aman',
  ]);
  const budSheet = XLSX.utils.aoa_to_sheet([budHeader, ...budRows]);
  budSheet['!cols'] = [{ wch: 26 }, { wch: 20 }, { wch: 18 }, { wch: 18 }, { wch: 15 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(workbook, budSheet, 'Anggaran');

  XLSX.writeFile(workbook, `Laporan-Keuangan-${data.periodFileKey}.xlsx`);
}

export function exportToPDF(data: ExportPayload): void {
  const periodLabel = data.periodLabel;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Header
  doc.setFillColor(15, 118, 110); // Deep emerald teal
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Laporan Keuangan', 14, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Periode: ${periodLabel}  |  ${data.profileName}`, 14, 20);
  doc.text(`Dicetak: ${new Date().toLocaleDateString('id-ID')}`, 196, 20, { align: 'right' });

  // Ringkasan KPI Table
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Ringkasan Keuangan', 14, 38);

  autoTable(doc, {
    startY: 41,
    head: [['Indikator', 'Nominal']],
    body: [
      ['Total Saldo Bersih (Dompet Aktif)', formatRupiah(data.totalNetWorth)],
      ['Total Pemasukan Periode Ini', formatRupiah(data.summary.income)],
      ['Total Pengeluaran Periode Ini', formatRupiah(data.summary.expense)],
      ['Arus Kas Bersih (Selisih)', `${formatRupiah(data.summary.net)} (${data.summary.savingsRate}% rasio tabungan)`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  let nextY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // Budget Table (if exists)
  if (data.budgetStatuses.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Realisasi Anggaran Bulanan', 14, nextY);
    autoTable(doc, {
      startY: nextY + 3,
      head: [['Kategori', 'Batas', 'Terpakai', 'Sisa', 'Status']],
      body: data.budgetStatuses.map((b) => [
        b.category ? b.category.name : 'Batas Total Bulanan',
        formatRupiah(b.budget.limitAmount),
        formatRupiah(b.spent),
        formatRupiah(b.remaining),
        `${b.percentage.toFixed(0)}% (${b.status === 'exceeded' ? 'Melebihi' : b.status === 'warning' ? 'Mendekati' : 'Aman'})`,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255] },
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
      },
    });
    nextY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // Category Breakdown
  if (data.expenseByCategory.length > 0) {
    if (nextY > 235) {
      doc.addPage();
      nextY = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Rincian Pengeluaran per Kategori', 14, nextY);
    autoTable(doc, {
      startY: nextY + 3,
      head: [['Kategori', 'Transaksi', 'Total Pengeluaran', 'Porsi']],
      body: data.expenseByCategory.map((c) => [
        c.category.name,
        `${c.count}x`,
        formatRupiah(c.total),
        `${c.percentage.toFixed(1)}%`,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255] },
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      columnStyles: {
        1: { halign: 'center' },
        2: { halign: 'right' },
        3: { halign: 'right' },
      },
    });
    nextY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // Transaction Ledger
  if (nextY > 235) {
    doc.addPage();
    nextY = 16;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Daftar Transaksi (${data.transactions.length} catatan)`, 14, nextY);

  autoTable(doc, {
    startY: nextY + 3,
    head: [['Tanggal', 'Tipe', 'Kategori', 'Dompet', 'Catatan', 'Nominal']],
    body:
      data.transactions.length > 0
        ? data.transactions.map((tx) => {
            const cat =
              tx.type === 'transfer'
                ? 'Transfer'
                : (data.categoryMap.get(tx.categoryId)?.name ?? '-');
            const wal = data.walletMap.get(tx.walletId)?.name ?? '-';
            const toWal =
              tx.type === 'transfer' && tx.toWalletId
                ? ` -> ${data.walletMap.get(tx.toWalletId)?.name ?? ''}`
                : '';
            const prefix = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '';
            return [
              formatDateGroupId(tx.date).full,
              getTypeLabel(tx.type),
              cat,
              `${wal}${toWal}`,
              tx.note || '-',
              `${prefix}${formatRupiah(tx.amount)}`,
            ];
          })
        : [['-', '-', '-', '-', 'Belum ada transaksi pada periode ini', '-']],
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
    styles: { fontSize: 8, cellPadding: 2.3 },
    columnStyles: {
      5: { halign: 'right', fontStyle: 'bold' },
    },
  });

  doc.save(`Laporan-Keuangan-${data.periodFileKey}.pdf`);
}
