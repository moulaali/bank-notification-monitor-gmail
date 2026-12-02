export type TransactionType = 'purchase' | 'refund' | 'payment';

export interface Transaction {
  /** Gmail message id — primary deduplication key. */
  id: string;
  /** Secondary fingerprint (card+amount+merchant+date) to flag likely duplicate alerts. */
  fingerprint: string;
  type: TransactionType;
  /** Human readable account label, e.g. "Chase Credit Card". */
  account: string;
  /** Last 4 digits of the card, if present (never the full number). */
  cardLast4?: string;
  merchant: string;
  /** Monetary amount stored as a positive integer number of cents. */
  amountCents: number;
  /** Transaction date (ISO yyyy-mm-dd) parsed from the email body. */
  date: string;
  /** Epoch millis for when the alert email was received (Gmail internalDate). */
  emailDate: number;
  /** Whether the user has seen this transaction (drives the unseen badge). */
  seen: boolean;
  /** When this record was stored locally. */
  createdAt: number;
}

export type ParsedTransaction = Omit<Transaction, 'id' | 'seen' | 'createdAt' | 'fingerprint'> & {
  fingerprint: string;
};

export interface SyncState {
  lastSyncAt: number | null;
  lastSuccessfulSyncAt: number | null;
  initialImportComplete: boolean;
  lastError: string | null;
  /** Epoch seconds boundary of the newest processed email, for overlapping windows. */
  lastEmailEpochSec: number | null;
}

export type PollIntervalMinutes = 1 | 2 | 5;
export type HistoryImportDays = 30 | 90 | 365;

export interface Preferences {
  trustedSenders: string[];
  gmailQuery: string;
  pollIntervalMinutes: PollIntervalMinutes;
  notificationsEnabled: boolean;
  notificationSoundEnabled: boolean;
  historyImportDays: HistoryImportDays;
}

export const DEFAULT_PREFERENCES: Preferences = {
  trustedSenders: ['no.reply.alerts@chase.com', 'no-reply@alertsp.chase.com', '@chase.com'],
  // Base matcher only — the sync engine appends the time window.
  gmailQuery: 'from:(chase.com)',
  pollIntervalMinutes: 1,
  notificationsEnabled: true,
  notificationSoundEnabled: false,
  historyImportDays: 30,
};

export interface GmailConnection {
  connected: boolean;
  email: string | null;
}

/** Messages exchanged between UI surfaces and the background service worker. */
export type RuntimeMessage =
  | { type: 'CONNECT_GMAIL' }
  | { type: 'DISCONNECT_GMAIL' }
  | { type: 'RECONNECT_GMAIL' }
  | { type: 'SYNC_NOW' }
  | { type: 'GET_STATE' }
  | { type: 'MARK_ALL_SEEN' }
  | { type: 'CLEAR_DATA' }
  | { type: 'GET_TRANSACTIONS' }
  | { type: 'SAVE_PREFERENCES'; preferences: Partial<Preferences> };

export interface BackgroundState {
  connection: GmailConnection;
  sync: SyncState;
  preferences: Preferences;
  syncing: boolean;
}
