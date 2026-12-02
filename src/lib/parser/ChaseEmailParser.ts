import { ParsedTransaction, TransactionType } from '../types';
import { parseAmountToCents } from '../money';

export interface EmailInput {
  /** Raw "From" header value, e.g. "Chase <no.reply.alerts@chase.com>". */
  from: string;
  subject: string;
  /** Email body (HTML or plain text). */
  body: string;
  isHtml: boolean;
  /** Gmail internalDate in epoch millis, used as a date fallback. */
  internalDateMs: number;
}

export type ParseResult =
  | { ok: true; transaction: ParsedTransaction }
  | { ok: false; reason: string };

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const HTML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&nbsp;': ' ',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&mdash;': '—',
  '&ndash;': '–',
};

export function decodeEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&[a-z]+;/gi, (m) => HTML_ENTITIES[m.toLowerCase()] ?? m);
}

/** Convert an HTML body to normalized plain text, preserving row/line structure. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(p|div|tr|td|th|li|h[1-6]|table)\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  );
}

function normalize(input: EmailInput): string {
  const text = input.isHtml ? htmlToText(input.body) : decodeEntities(input.body);
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function extractEmailAddress(from: string): string {
  const match = from.match(/<([^>]+)>/);
  return (match ? match[1] : from).trim().toLowerCase();
}

export function isTrustedSender(from: string, trustedSenders: string[]): boolean {
  const address = extractEmailAddress(from);
  return trustedSenders.some((s) => {
    const sender = s.trim().toLowerCase();
    if (!sender) return false;
    // Allow full-address match or domain match (prefix with @).
    if (sender.startsWith('@')) return address.endsWith(sender);
    return address === sender || address.endsWith('@' + sender) || address.endsWith('.' + sender);
  });
}

/**
 * Find the value associated with a label. Supports "Label: value",
 * "Label value" and a label on its own line followed by the value line.
 */
function labelValue(text: string, aliases: string[]): string | null {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const alias of aliases) {
      const re = new RegExp(`^\\s*${alias}\\s*[:\\-]?\\s*(.*)$`, 'i');
      const m = line.match(re);
      if (m) {
        const inline = m[1].trim();
        if (inline) return inline;
        // Value likely on the next non-empty line.
        for (let j = i + 1; j < lines.length; j++) {
          if (lines[j].trim()) return lines[j].trim();
        }
      }
    }
  }
  return null;
}

function classifyType(text: string, subject: string): TransactionType {
  const hay = `${subject}\n${text}`.toLowerCase();
  if (/\b(refund|returned|return|credit to your account|reversal|merchant credit)\b/.test(hay)) {
    return 'refund';
  }
  if (/\b(payment|autopay|auto pay|thank you for your payment|payment (?:posted|received|scheduled))\b/.test(hay)) {
    return 'payment';
  }
  return 'purchase';
}

function extractLast4(text: string, subject: string): string | undefined {
  const hay = `${subject}\n${text}`;
  const patterns = [
    /ending in\s*\(?\.*\s*(\d{4})/i,
    /ending\s*\(?\.*\s*(\d{4})/i,
    /\(\s*\.{2,}\s*(\d{4})\s*\)/,
    /(?:•|\.){2,}\s*(\d{4})/,
    /card\s*(?:ending|#)?\s*\.*\s*(\d{4})\b/i,
  ];
  for (const re of patterns) {
    const m = hay.match(re);
    if (m) return m[1];
  }
  return undefined;
}

function extractAmount(text: string, subject: string): number | null {
  const labelled = labelValue(text, ['Amount', 'Transaction amount', 'Amount charged']);
  if (labelled) {
    const cents = parseAmountToCents(labelled);
    if (cents !== null) return Math.abs(cents);
  }
  const hay = `${subject}\n${text}`;
  const m = hay.match(/\$\s?([0-9][0-9,]*\.\d{2})/);
  if (m) {
    const cents = parseAmountToCents(m[1]);
    if (cents !== null) return Math.abs(cents);
  }
  return null;
}

function extractMerchant(text: string, subject: string): string | null {
  const labelled = labelValue(text, ['Merchant', 'Description', 'Where', 'Payee', 'Merchant name']);
  if (labelled) return cleanMerchant(labelled);
  const subjMatch = subject.match(/\b(?:with|at)\s+(.+?)(?:\s+(?:was|for|on|has)\b|[.!]|$)/i);
  if (subjMatch) return cleanMerchant(subjMatch[1]);
  const bodyMatch = text.match(/\b(?:with|at)\s+([A-Z0-9][^\n]{1,60}?)(?:\s+(?:was|for|on)\b|[.!\n]|$)/);
  if (bodyMatch) return cleanMerchant(bodyMatch[1]);
  return null;
}

function cleanMerchant(value: string): string {
  return value.replace(/\s+/g, ' ').replace(/[.,;]+$/, '').trim().slice(0, 80);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function parseDate(text: string, subject: string, fallbackMs: number): string {
  const hay = `${subject}\n${text}`;
  // Month D, YYYY
  const m = hay.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (m) {
    const month = MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (month) {
      const day = Number(m[2]);
      const year = Number(m[3]);
      if (day >= 1 && day <= 31) return `${year}-${pad(month)}-${pad(day)}`;
    }
  }
  // MM/DD/YYYY or MM/DD/YY
  const slash = hay.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  if (slash) {
    const month = Number(slash[1]);
    const day = Number(slash[2]);
    let year = Number(slash[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad(month)}-${pad(day)}`;
    }
  }
  const d = new Date(fallbackMs);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function buildFingerprint(t: Omit<ParsedTransaction, 'fingerprint'>): string {
  return [t.type, t.cardLast4 ?? '', t.amountCents, t.date, t.merchant.toLowerCase()].join('|');
}

export function parseChaseEmail(input: EmailInput, trustedSenders: string[]): ParseResult {
  if (!isTrustedSender(input.from, trustedSenders)) {
    return { ok: false, reason: `untrusted sender: ${input.from}` };
  }
  const text = normalize(input);
  const amountCents = extractAmount(text, input.subject);
  if (amountCents === null) {
    return { ok: false, reason: 'amount not found' };
  }
  const merchant = extractMerchant(text, input.subject) ?? 'Unknown merchant';
  const type = classifyType(text, input.subject);
  const cardLast4 = extractLast4(text, input.subject);
  const date = parseDate(text, input.subject, input.internalDateMs);
  const account = labelValue(text, ['Account']) ?? 'Chase Credit Card';

  const base = {
    type,
    account: cleanMerchant(account),
    cardLast4,
    merchant,
    amountCents,
    date,
    emailDate: input.internalDateMs,
  };
  return { ok: true, transaction: { ...base, fingerprint: buildFingerprint(base) } };
}
