/**
 * Spending category taxonomy (v0).
 *
 * Inspired by consumer-finance taxonomies (Plaid PFC / MCC groupings) but kept
 * small and human-friendly for a personal spending tracker. This file is pure
 * data + types: no ML, no network. It is the canonical list the deterministic
 * keyword categorizer (and, later, embedding centroids) map into.
 */

export type Category =
  | 'Dining'
  | 'Groceries'
  | 'Shopping'
  | 'Transport'
  | 'Travel'
  | 'Entertainment'
  | 'Utilities'
  | 'Subscriptions'
  | 'Health'
  | 'Services'
  | 'Cash & Transfers'
  | 'Uncategorized';

export const CATEGORIES: Category[] = [
  'Dining',
  'Groceries',
  'Shopping',
  'Transport',
  'Travel',
  'Entertainment',
  'Utilities',
  'Subscriptions',
  'Health',
  'Services',
  'Cash & Transfers',
  'Uncategorized',
];

/**
 * Transaction-worded descriptions for each category. These double as the seed
 * text for embedding centroids in a later milestone, and as human tooltips now.
 */
export const CATEGORY_DESCRIPTIONS: Record<Category, string> = {
  Dining: 'restaurants, cafes, coffee shops, bars, fast food, food delivery',
  Groceries: 'supermarkets, grocery stores, warehouse clubs, food markets',
  Shopping: 'online marketplaces, retail stores, clothing, electronics, general merchandise',
  Transport: 'rideshare, taxi, fuel, gas stations, parking, tolls, public transit',
  Travel: 'airlines, hotels, lodging, car rental, booking sites',
  Entertainment: 'movies, streaming video, music, games, events, tickets',
  Utilities: 'electric, gas, water, internet, mobile phone, cable bills',
  Subscriptions: 'recurring memberships and software subscriptions',
  Health: 'pharmacy, doctors, dental, fitness, gym, medical',
  Services: 'home services, repairs, professional services, insurance',
  'Cash & Transfers': 'ATM withdrawals, peer-to-peer transfers, money movement',
  Uncategorized: 'unknown or unmatched merchant',
};
