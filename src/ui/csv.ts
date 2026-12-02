import { Transaction } from '../lib/types';

function escape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function transactionsToCsv(transactions: Transaction[]): string {
  const header = ['Date', 'Type', 'Merchant', 'Amount', 'Card', 'Account', 'Gmail Message Id'];
  const rows = transactions.map((t) =>
    [
      t.date,
      t.type,
      t.merchant,
      (t.amountCents / 100).toFixed(2),
      t.cardLast4 ?? '',
      t.account,
      t.id,
    ]
      .map((c) => escape(String(c)))
      .join(','),
  );
  return [header.join(','), ...rows].join('\n');
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
