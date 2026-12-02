/**
 * Deterministic merchant normalization + keyword categorization (v0).
 *
 * This is the always-on baseline: no ML, no network, instant, testable.
 * - `normalizeMerchant` strips payment-processor noise for matching/grouping.
 * - `canonicalMerchant` maps known variants to a clean display name.
 * - `categorizeMerchant` assigns a spending Category via keyword rules.
 *
 * A later milestone layers embeddings on top for the semantic long tail, but
 * these functions remain the fallback and the fast path.
 */

import { Category } from './categories';

/** Payment-processor / POS prefixes that carry no merchant meaning. */
const PROCESSOR_PREFIXES = [
  'SQ *',
  'SQ*',
  'TST*',
  'TST* ',
  'PP*',
  'PAYPAL *',
  'PAYPAL*',
  'SP ',
  'SP*',
  'POS ',
  'DD *',
  'DD*',
  'GOOGLE *',
  'GOOGLE*',
  'APLPAY ',
  'PY *',
  'CKO*',
  'WPY*',
];

/**
 * Normalize a raw merchant string into a stable, uppercase matching key.
 * Strips processor prefixes, store numbers, trailing city/state, long digit
 * runs, URLs, and collapses punctuation/whitespace.
 */
export function normalizeMerchant(raw: string): string {
  let s = (raw ?? '').trim();
  if (!s) return '';
  let upper = s.toUpperCase();

  for (const prefix of PROCESSOR_PREFIXES) {
    if (upper.startsWith(prefix.toUpperCase())) {
      upper = upper.slice(prefix.length);
      break;
    }
  }

  upper = upper
    .replace(/HTTPS?:\/\/\S+/g, ' ') // urls
    .replace(/WWW\.\S+/g, ' ')
    .replace(/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, ' ') // phone numbers
    .replace(/#\s*\d+/g, ' ') // store numbers like #1234
    .replace(/\*+/g, ' ')
    .replace(/[^A-Z0-9&.\s-]/g, ' ') // keep a small alphabet
    .replace(/\b\d{3,}\b/g, ' ') // long digit runs (store/order ids)
    .replace(/\s+/g, ' ')
    .trim();

  // Drop a trailing 2-letter US state code (e.g. "AMAZON SEATTLE WA").
  upper = upper.replace(/\s+[A-Z]{2}$/, '').trim();

  return upper;
}

/**
 * Alias table: normalized key (or key prefix) → clean canonical display name.
 * Keys are matched by `startsWith` against the normalized merchant so that
 * "AMAZON MKTP US" and "AMAZON.COM" both resolve to "Amazon".
 */
const CANONICAL_ALIASES: Array<[string, string]> = [
  ['AMAZON', 'Amazon'],
  ['AMZN', 'Amazon'],
  ['DOORDASH', 'DoorDash'],
  ['DD DOORDASH', 'DoorDash'],
  ['UBER EATS', 'Uber Eats'],
  ['UBEREATS', 'Uber Eats'],
  ['UBER', 'Uber'],
  ['LYFT', 'Lyft'],
  ['STARBUCKS', 'Starbucks'],
  ['SAFEWAY', 'Safeway'],
  ['WHOLEFDS', 'Whole Foods'],
  ['WHOLE FOODS', 'Whole Foods'],
  ['TRADER JOE', "Trader Joe's"],
  ['COSTCO', 'Costco'],
  ['TARGET', 'Target'],
  ['WALMART', 'Walmart'],
  ['NETFLIX', 'Netflix'],
  ['SPOTIFY', 'Spotify'],
  ['APPLE', 'Apple'],
  ['GOOGLE', 'Google'],
  ['CHIPOTLE', 'Chipotle'],
  ['INSTACART', 'Instacart'],
  ['SHELL', 'Shell'],
  ['CHEVRON', 'Chevron'],
];

/** Resolve a raw merchant to a clean display name (alias, else title-cased). */
export function canonicalMerchant(raw: string): string {
  const key = normalizeMerchant(raw);
  if (!key) return 'Unknown merchant';
  for (const [prefix, name] of CANONICAL_ALIASES) {
    if (key.startsWith(prefix)) return name;
  }
  return titleCase(key);
}

function titleCase(key: string): string {
  return key
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

/**
 * Ordered keyword rules → category. First match wins, so more specific rules
 * should appear before generic ones.
 */
const KEYWORD_RULES: Array<[RegExp, Category]> = [
  [/\b(NETFLIX|SPOTIFY|HULU|DISNEY|HBO|MAX|YOUTUBE PREMIUM|PRIME VIDEO|APPLE MUSIC|ICLOUD|DROPBOX|NYTIMES|PATREON|AUDIBLE)\b/, 'Subscriptions'],
  [/\b(STARBUCKS|CHIPOTLE|MCDONALD|TACO|PIZZA|DOORDASH|UBER EATS|UBEREATS|GRUBHUB|POSTMATES|RESTAURANT|CAFE|COFFEE|BURGER|SUBWAY|DUNKIN|PANERA|KFC|WENDY|BAR GRILL)\b/, 'Dining'],
  [/\b(SAFEWAY|WHOLEFDS|WHOLE FOODS|TRADER JOE|KROGER|ALBERTSONS|COSTCO|WALMART|TARGET|INSTACART|GROCERY|SUPERMARKET|ALDI|PUBLIX|SPROUTS|RALPHS|VONS)\b/, 'Groceries'],
  [/\b(UBER|LYFT|SHELL|CHEVRON|EXXON|BP|ARCO|76|GAS|FUEL|PARKING|TOLL|BART|METRO|TRANSIT|CALTRAIN)\b/, 'Transport'],
  [/\b(UNITED|DELTA|AMERICAN AIR|SOUTHWEST|ALASKA AIR|AIRLINE|HOTEL|MARRIOTT|HILTON|HYATT|AIRBNB|EXPEDIA|BOOKING|HERTZ|AVIS|ENTERPRISE RENT)\b/, 'Travel'],
  [/\b(AMAZON|AMZN|BEST BUY|EBAY|ETSY|NIKE|MACY|NORDSTROM|IKEA|HOME DEPOT|LOWES|SHOP|STORE|WAYFAIR|COSTCO WHSE)\b/, 'Shopping'],
  [/\b(COMCAST|XFINITY|VERIZON|AT&T|ATT|T-MOBILE|TMOBILE|PGE|PG&E|WATER|ELECTRIC|UTILITY|SEWER|SPECTRUM|COX)\b/, 'Utilities'],
  [/\b(CVS|WALGREENS|RITE AID|PHARMACY|KAISER|DENTAL|MEDICAL|CLINIC|HOSPITAL|GYM|FITNESS|EQUINOX|PELOTON)\b/, 'Health'],
  [/\b(MOVIE|CINEMA|AMC|REGAL|TICKETMASTER|STEAM|PLAYSTATION|XBOX|NINTENDO|CONCERT|EVENTBRITE)\b/, 'Entertainment'],
  [/\b(ATM|WITHDRAWAL|VENMO|ZELLE|CASH APP|PAYPAL|TRANSFER|WIRE)\b/, 'Cash & Transfers'],
  [/\b(INSURANCE|GEICO|STATE FARM|PROGRESSIVE|PLUMBING|ELECTRICIAN|REPAIR|CLEANING|LAWYER|ACCOUNTANT|SERVICE)\b/, 'Services'],
];

/** Deterministically categorize a raw merchant string. */
export function categorizeMerchant(raw: string): Category {
  const key = normalizeMerchant(raw);
  if (!key) return 'Uncategorized';
  for (const [re, category] of KEYWORD_RULES) {
    if (re.test(key)) return category;
  }
  return 'Uncategorized';
}
