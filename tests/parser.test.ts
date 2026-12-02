import { describe, expect, it } from 'vitest';
import { parseChaseEmail } from '../src/lib/parser/ChaseEmailParser';
import { parseAmountToCents, formatCents } from '../src/lib/money';
import {
  TRUSTED_SENDERS,
  malformed,
  paymentHtml,
  purchaseHtml,
  purchasePlain,
  refundHtml,
  untrustedSender,
} from './fixtures/emails';

describe('parseAmountToCents', () => {
  it('parses common money formats into integer cents', () => {
    expect(parseAmountToCents('$71.65')).toBe(7165);
    expect(parseAmountToCents('1,234.00')).toBe(123400);
    expect(parseAmountToCents('6.4')).toBe(640);
    expect(parseAmountToCents('71')).toBe(7100);
  });
  it('rejects garbage', () => {
    expect(parseAmountToCents('abc')).toBeNull();
    expect(parseAmountToCents('')).toBeNull();
  });
});

describe('formatCents', () => {
  it('formats cents as currency', () => {
    expect(formatCents(7165)).toBe('$71.65');
    expect(formatCents(123400)).toBe('$1,234.00');
  });
});

describe('ChaseEmailParser', () => {
  it('parses an HTML purchase alert using labels', () => {
    const res = parseChaseEmail(purchaseHtml, TRUSTED_SENDERS);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transaction.type).toBe('purchase');
    expect(res.transaction.merchant).toBe('Amazon.com');
    expect(res.transaction.amountCents).toBe(7165);
    expect(res.transaction.cardLast4).toBe('2652');
    expect(res.transaction.date).toBe('2026-12-01');
  });

  it('parses a plain-text purchase alert', () => {
    const res = parseChaseEmail(purchasePlain, TRUSTED_SENDERS);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transaction.merchant).toBe('Starbucks');
    expect(res.transaction.amountCents).toBe(645);
    expect(res.transaction.cardLast4).toBe('2652');
    expect(res.transaction.date).toBe('2026-12-01');
  });

  it('classifies refunds', () => {
    const res = parseChaseEmail(refundHtml, TRUSTED_SENDERS);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transaction.type).toBe('refund');
    expect(res.transaction.amountCents).toBe(2000);
  });

  it('classifies bill payments', () => {
    const res = parseChaseEmail(paymentHtml, TRUSTED_SENDERS);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transaction.type).toBe('payment');
    expect(res.transaction.amountCents).toBe(50000);
  });

  it('rejects untrusted senders', () => {
    const res = parseChaseEmail(untrustedSender, TRUSTED_SENDERS);
    expect(res.ok).toBe(false);
  });

  it('gracefully rejects emails without an amount', () => {
    const res = parseChaseEmail(malformed, TRUSTED_SENDERS);
    expect(res.ok).toBe(false);
  });

  it('produces a stable fingerprint for identical content', () => {
    const a = parseChaseEmail(purchaseHtml, TRUSTED_SENDERS);
    const b = parseChaseEmail(purchaseHtml, TRUSTED_SENDERS);
    expect(a.ok && b.ok && a.transaction.fingerprint === b.transaction.fingerprint).toBe(true);
  });
});
