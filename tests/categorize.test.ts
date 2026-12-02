import { describe, expect, it } from 'vitest';
import { Transaction, TransactionType } from '../src/lib/types';
import { byCategory } from '../src/lib/spending';
import {
  canonicalMerchant,
  categorizeMerchant,
  normalizeMerchant,
} from '../src/lib/ai/keywordCategorizer';

function tx(id: string, amountCents: number, merchant: string, type: TransactionType = 'purchase'): Transaction {
  return {
    id,
    fingerprint: `${type}|2652|${amountCents}|2026-12-01|${merchant.toLowerCase()}`,
    type,
    account: 'Chase Credit Card',
    cardLast4: '2652',
    merchant,
    amountCents,
    date: '2026-12-01',
    emailDate: Date.now(),
    seen: true,
    createdAt: Date.now(),
  };
}

describe('normalizeMerchant', () => {
  it('strips processor prefixes', () => {
    expect(normalizeMerchant('TST* Blue Bottle')).toBe('BLUE BOTTLE');
    expect(normalizeMerchant('SQ *COFFEE BAR')).toBe('COFFEE BAR');
  });

  it('strips store numbers, long digit runs, and trailing state', () => {
    expect(normalizeMerchant('AMAZON SEATTLE WA')).toBe('AMAZON SEATTLE');
    expect(normalizeMerchant('TARGET #1234')).toBe('TARGET');
    expect(normalizeMerchant('SHELL OIL 574421')).toBe('SHELL OIL');
  });

  it('returns empty string for blank input', () => {
    expect(normalizeMerchant('')).toBe('');
  });
});

describe('canonicalMerchant', () => {
  it('collapses known variants to a clean name', () => {
    expect(canonicalMerchant('AMZN Mktp US*2X4')).toBe('Amazon');
    expect(canonicalMerchant('AMAZON.COM')).toBe('Amazon');
    expect(canonicalMerchant('DD *DOORDASH SF')).toBe('DoorDash');
  });

  it('title-cases unknown merchants', () => {
    expect(canonicalMerchant('LOCAL BODEGA')).toBe('Local Bodega');
  });
});

describe('categorizeMerchant', () => {
  it('maps merchants to categories via keywords', () => {
    expect(categorizeMerchant('Starbucks')).toBe('Dining');
    expect(categorizeMerchant('DD *DOORDASH')).toBe('Dining');
    expect(categorizeMerchant('SAFEWAY #123')).toBe('Groceries');
    expect(categorizeMerchant('AMZN Mktp US')).toBe('Shopping');
    expect(categorizeMerchant('SHELL OIL')).toBe('Transport');
    expect(categorizeMerchant('NETFLIX.COM')).toBe('Subscriptions');
  });

  it('falls back to Uncategorized for unknown merchants', () => {
    expect(categorizeMerchant('XYZ RANDOM LLC')).toBe('Uncategorized');
    expect(categorizeMerchant('')).toBe('Uncategorized');
  });
});

describe('byCategory', () => {
  it('aggregates purchase spend by category (ignores refunds/payments)', () => {
    const txns = [
      tx('1', 1000, 'Starbucks'),
      tx('2', 2000, 'DD *DOORDASH'),
      tx('3', 5000, 'SAFEWAY'),
      tx('4', 9999, 'Chase', 'payment'),
      tx('5', 500, 'Starbucks', 'refund'),
    ];
    const result = byCategory(txns);
    const dining = result.find((r) => r.category === 'Dining');
    const groceries = result.find((r) => r.category === 'Groceries');
    expect(dining).toMatchObject({ cents: 3000, count: 2 });
    expect(groceries).toMatchObject({ cents: 5000, count: 1 });
    expect(result.find((r) => r.category === 'Cash & Transfers')).toBeUndefined();
    // sorted high → low
    expect(result[0].category).toBe('Groceries');
  });
});
