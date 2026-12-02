import { describe, expect, it } from 'vitest';
import { Transaction, TransactionType } from '../src/lib/types';
import {
  merchantBreakdown,
  spentInMonth,
  spentOnDay,
  summarize,
  sumPurchaseCents,
  toMonthKey,
} from '../src/lib/spending';

function tx(
  id: string,
  date: string,
  amountCents: number,
  type: TransactionType = 'purchase',
  merchant = 'Amazon.com',
): Transaction {
  return {
    id,
    fingerprint: `${type}|2652|${amountCents}|${date}|${merchant.toLowerCase()}`,
    type,
    account: 'Chase Credit Card',
    cardLast4: '2652',
    merchant,
    amountCents,
    date,
    emailDate: new Date(date).getTime(),
    seen: true,
    createdAt: Date.now(),
  };
}

describe('spending calculations', () => {
  const ref = new Date(2026, 11, 1); // Dec 1, 2026
  const today = '2026-12-01';

  const txns: Transaction[] = [
    tx('1', today, 7165, 'purchase', 'Amazon.com'),
    tx('2', today, 645, 'purchase', 'Starbucks'),
    tx('3', today, 3499, 'purchase', 'Costco'),
    tx('4', today, 2000, 'refund', 'Amazon.com'),
    tx('5', today, 50000, 'payment', 'Chase'),
    tx('6', '2026-11-15', 1000, 'purchase', 'Amazon.com'),
  ];

  it('sums only purchases (ignores refunds and payments)', () => {
    expect(sumPurchaseCents(txns.filter((t) => t.date === today))).toBe(7165 + 645 + 3499);
  });

  it('computes spent today', () => {
    expect(spentOnDay(txns, today)).toBe(11309);
  });

  it('computes monthly expenditure accurately', () => {
    expect(spentInMonth(txns, toMonthKey(today))).toBe(11309);
    expect(spentInMonth(txns, '2026-11')).toBe(1000);
  });

  it('summarizes today/month and counts transactions today', () => {
    const s = summarize(txns, ref);
    expect(s.today).toBe(11309);
    expect(s.month).toBe(11309);
    expect(s.countToday).toBe(5); // includes refund + payment in the raw count
  });

  it('breaks down spending by merchant (purchases only)', () => {
    const breakdown = merchantBreakdown(txns.filter((t) => t.date === today));
    expect(breakdown[0]).toMatchObject({ merchant: 'Amazon.com', cents: 7165, count: 1 });
    expect(breakdown.find((m) => m.merchant === 'Chase')).toBeUndefined();
  });
});
