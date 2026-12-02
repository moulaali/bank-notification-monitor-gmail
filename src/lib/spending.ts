import { Transaction } from './types';
import { Category } from './ai/categories';
import { categorizeMerchant } from './ai/keywordCategorizer';

export function isPurchase(t: Transaction): boolean {
  return t.type === 'purchase';
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toMonthKey(dateKey: string): string {
  return dateKey.slice(0, 7); // yyyy-mm
}

/** ISO week-ish: returns the Monday-based start date key for grouping a week. */
function startOfWeekKey(d: Date): string {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (copy.getDay() + 6) % 7; // Monday = 0
  copy.setDate(copy.getDate() - day);
  return toLocalDateKey(copy);
}

export function sumPurchaseCents(transactions: Transaction[]): number {
  return transactions.filter(isPurchase).reduce((sum, t) => sum + t.amountCents, 0);
}

export function spentOnDay(transactions: Transaction[], dayKey: string): number {
  return sumPurchaseCents(transactions.filter((t) => t.date === dayKey));
}

export function spentInMonth(transactions: Transaction[], monthKey: string): number {
  return sumPurchaseCents(transactions.filter((t) => toMonthKey(t.date) === monthKey));
}

export function spentInWeekOf(transactions: Transaction[], ref: Date): number {
  const weekStart = startOfWeekKey(ref);
  return sumPurchaseCents(
    transactions.filter((t) => startOfWeekKey(parseDateKey(t.date)) === weekStart),
  );
}

export function countOnDay(transactions: Transaction[], dayKey: string): number {
  return transactions.filter((t) => t.date === dayKey).length;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export interface Summary {
  today: number;
  week: number;
  month: number;
  countToday: number;
}

export function summarize(transactions: Transaction[], ref = new Date()): Summary {
  const todayKey = toLocalDateKey(ref);
  const monthKey = toMonthKey(todayKey);
  return {
    today: spentOnDay(transactions, todayKey),
    week: spentInWeekOf(transactions, ref),
    month: spentInMonth(transactions, monthKey),
    countToday: countOnDay(transactions, todayKey),
  };
}

/** Keep only transactions within the last `days` calendar days ending `ref` (inclusive). */
export function filterLastDays(
  transactions: Transaction[],
  days: number,
  ref = new Date(),
): Transaction[] {
  const cutoff = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - (days - 1));
  const cutoffKey = toLocalDateKey(cutoff);
  return transactions.filter((t) => t.date >= cutoffKey);
}

export interface MerchantSpend {
  merchant: string;
  cents: number;
  count: number;
}

export interface CategorySpend {
  category: Category;
  cents: number;
  count: number;
}

/**
 * Group purchase spend by category using the deterministic keyword categorizer.
 * Pure + computed on read (no persistence); sorted high → low.
 */
export function byCategory(transactions: Transaction[]): CategorySpend[] {
  const map = new Map<Category, CategorySpend>();
  for (const t of transactions.filter(isPurchase)) {
    const category = categorizeMerchant(t.merchant);
    const entry = map.get(category) ?? { category, cents: 0, count: 0 };
    entry.cents += t.amountCents;
    entry.count += 1;
    map.set(category, entry);
  }
  return [...map.values()].sort((a, b) => b.cents - a.cents);
}

export function merchantBreakdown(transactions: Transaction[]): MerchantSpend[] {
  const map = new Map<string, MerchantSpend>();
  for (const t of transactions.filter(isPurchase)) {
    const key = t.merchant;
    const entry = map.get(key) ?? { merchant: key, cents: 0, count: 0 };
    entry.cents += t.amountCents;
    entry.count += 1;
    map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => b.cents - a.cents);
}

export interface SeriesPoint {
  key: string;
  cents: number;
}

/** Daily purchase totals for the last `days` calendar days ending today. */
export function dailySeries(transactions: Transaction[], days: number, ref = new Date()): SeriesPoint[] {
  const points: SeriesPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - i);
    const key = toLocalDateKey(d);
    points.push({ key, cents: spentOnDay(transactions, key) });
  }
  return points;
}

/** Monthly purchase totals for the last `months` months ending this month. */
export function monthlySeries(transactions: Transaction[], months: number, ref = new Date()): SeriesPoint[] {
  const points: SeriesPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(ref.getFullYear(), ref.getMonth() - i, 1);
    const key = toMonthKey(toLocalDateKey(d));
    points.push({ key, cents: spentInMonth(transactions, key) });
  }
  return points;
}
