import type {
  AppCurrency,
  AppLanguage,
  PentyCategory,
  PentyState,
  PentyTransaction,
  PentyWallet,
} from '../types/penty';
import { formatMoney, getCategoryName } from '../i18n/translations';
import { formatFullDate, getTodayISO } from './format';

export function getWalletName(wallet: PentyWallet | undefined, language: AppLanguage): string {
  if (!wallet) return language === 'id' ? 'Tunai' : 'Cash';
  return language === 'id' ? wallet.nameId || wallet.name : wallet.name;
}

function escapeCSV(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsCSV(
  transactions: PentyTransaction[],
  categories: PentyCategory[],
  wallets: PentyWallet[],
  language: AppLanguage,
  currency: AppCurrency
): void {
  const catMap = Object.fromEntries(categories.map((c) => [c.id, c]));
  const walletMap = Object.fromEntries(wallets.map((w) => [w.id, w]));

  const headers =
    language === 'id'
      ? ['Tanggal', 'Waktu', 'Tipe', 'Kategori', 'Dompet', 'Catatan', `Nominal (${currency})`, 'Berulang']
      : ['Date', 'Time', 'Type', 'Category', 'Wallet', 'Note', `Amount (${currency})`, 'Recurring'];

  const rows = transactions.map((tx) => [
    tx.date,
    tx.time,
    tx.type === 'income' ? (language === 'id' ? 'Pemasukan' : 'Income') : language === 'id' ? 'Pengeluaran' : 'Expense',
    getCategoryName(catMap[tx.categoryId], language),
    getWalletName(walletMap[tx.walletId || 'cash'], language),
    tx.note || '',
    tx.type === 'income' ? tx.amount : -tx.amount,
    tx.repeatMonthly ? 'Yes' : 'No',
  ]);

  const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCSV).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tallyo-transactions-${getTodayISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportBackupJSON(state: PentyState): void {
  const payload = {
    app: 'Tallyo',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tallyo-backup-${getTodayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHTML(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportReportPDF(
  state: PentyState,
  totals: { balance: number; totalIncome: number; totalExpense: number },
  walletBalances: Record<string, number>
): void {
  const { language, currency, categories, wallets, transactions, user } = state;
  const catMap = Object.fromEntries(categories.map((c) => [c.id, c]));
  const walletMap = Object.fromEntries(wallets.map((w) => [w.id, w]));
  const isId = language === 'id';

  const walletRows = wallets
    .map(
      (w) => `
      <tr>
        <td>${escapeHTML(getWalletName(w, language))}</td>
        <td style="text-align:right;font-weight:700">${escapeHTML(
          formatMoney(walletBalances[w.id] ?? w.initialBalance, currency, false, language)
        )}</td>
      </tr>`
    )
    .join('');

  const txRows = transactions
    .slice(0, 200)
    .map(
      (tx) => `
      <tr>
        <td>${escapeHTML(formatFullDate(tx.date, language))}</td>
        <td>${escapeHTML(getCategoryName(catMap[tx.categoryId], language))}</td>
        <td>${escapeHTML(getWalletName(walletMap[tx.walletId || 'cash'], language))}</td>
        <td>${escapeHTML(tx.note || '—')}</td>
        <td style="text-align:right;font-weight:700;color:${tx.type === 'income' ? '#111111' : '#C4271B'}">
          ${tx.type === 'income' ? '+' : '-'}${escapeHTML(formatMoney(tx.amount, currency, false, language))}
        </td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="${language}">
<head>
  <meta charset="utf-8" />
  <title>Tallyo Report - ${getTodayISO()}</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; padding: 32px; color: #111111; background: #ffffff; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #111111; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { display: flex; align-items: center; gap: 10px; }
    .badge { background: #FACC15; color: #111111; font-weight: 800; padding: 6px 12px; border-radius: 999px; font-size: 12px; }
    .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
    .card { border: 1px solid #E5E5E0; border-radius: 14px; padding: 14px; background: #F7F7F5; }
    .card.dark { background: #111111; color: #ffffff; border-color: #111111; }
    .card-label { font-size: 11px; opacity: 0.75; margin: 0 0 6px; text-transform: uppercase; letter-spacing: 0.04em; }
    .card-value { font-size: 20px; font-weight: 800; margin: 0; }
    h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #666666; margin: 22px 0 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { padding: 8px 10px; border-bottom: 1px solid #E5E5E0; text-align: left; }
    th { background: #F7F7F5; font-weight: 700; color: #404040; }
    @media print { body { padding: 16px; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <div style="width:32px;height:32px;border-radius:8px;background:#111111;color:#FACC15;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;">T</div>
      <div>
        <div style="font-size:20px;font-weight:800;">Tallyo</div>
        <div style="font-size:12px;color:#666666;">${escapeHTML(user?.fullName || 'User')} · ${escapeHTML(formatFullDate(getTodayISO(), language))}</div>
      </div>
    </div>
    <span class="badge">${isId ? 'LAPORAN KEUANGAN' : 'FINANCIAL REPORT'}</span>
  </div>

  <div class="cards">
    <div class="card dark">
      <p class="card-label">${isId ? 'Total Saldo' : 'Total Balance'}</p>
      <p class="card-value">${escapeHTML(formatMoney(totals.balance, currency, false, language))}</p>
    </div>
    <div class="card">
      <p class="card-label">${isId ? 'Total Pemasukan' : 'Total Income'}</p>
      <p class="card-value">${escapeHTML(formatMoney(totals.totalIncome, currency, false, language))}</p>
    </div>
    <div class="card">
      <p class="card-label">${isId ? 'Total Pengeluaran' : 'Total Expenses'}</p>
      <p class="card-value">${escapeHTML(formatMoney(totals.totalExpense, currency, false, language))}</p>
    </div>
  </div>

  <h2>${isId ? 'Ringkasan Dompet' : 'Wallets Summary'}</h2>
  <table>
    <thead><tr><th>${isId ? 'Dompet' : 'Wallet'}</th><th style="text-align:right">${isId ? 'Saldo' : 'Balance'}</th></tr></thead>
    <tbody>${walletRows}</tbody>
  </table>

  <h2>${isId ? 'Daftar Transaksi' : 'Transactions'} (${transactions.length})</h2>
  <table>
    <thead>
      <tr>
        <th>${isId ? 'Tanggal' : 'Date'}</th>
        <th>${isId ? 'Kategori' : 'Category'}</th>
        <th>${isId ? 'Dompet' : 'Wallet'}</th>
        <th>${isId ? 'Catatan' : 'Note'}</th>
        <th style="text-align:right">${isId ? 'Nominal' : 'Amount'}</th>
      </tr>
    </thead>
    <tbody>${txRows || `<tr><td colspan="5" style="text-align:center;color:#666666">${isId ? 'Belum ada transaksi' : 'No transactions yet'}</td></tr>`}</tbody>
  </table>

  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=700');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}

export function compressAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const size = 256;
        const minSide = Math.min(img.width, img.height);
        const sx = Math.round((img.width - minSide) / 2);
        const sy = Math.round((img.height - minSide) / 2);
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function compressReceiptImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
