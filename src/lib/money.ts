/** Parse a human money string like "$71.65", "1,234.00" or "71" into integer cents. */
export function parseAmountToCents(input: string): number | null {
  if (!input) return null;
  const cleaned = input.replace(/[^0-9.,-]/g, '').trim();
  if (!cleaned) return null;
  // Normalise thousands separators. Assume '.' is the decimal separator.
  const normalised = cleaned.replace(/,/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalised)) return null;
  const value = Number.parseFloat(normalised);
  if (Number.isNaN(value)) return null;
  return Math.round(value * 100);
}

/** Format integer cents as a localized currency string, e.g. 7165 -> "$71.65". */
export function formatCents(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}
