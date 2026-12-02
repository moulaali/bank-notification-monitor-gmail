import { EmailInput } from '../parser/ChaseEmailParser';
import { GmailAuthError, GmailClient } from '../gmail/GmailClient';
import { parseChaseEmail } from '../parser/ChaseEmailParser';
import { TransactionRepository } from '../storage/TransactionRepository';
import { NotificationService } from '../notifications/NotificationService';
import { Preferences, SyncState } from '../types';

const OVERLAP_SECONDS = 30 * 60; // overlapping window to catch delayed emails
const MAX_PAGES = 20; // safety cap on pagination

export interface SyncOptions {
  initialImport: boolean;
  preferences: Preferences;
  syncState: SyncState;
}

export interface SyncOutcome {
  added: number;
  notified: number;
  processed: number;
  newestEmailEpochSec: number | null;
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof GmailAuthError) throw err; // not transient
      lastErr = err;
      await new Promise((r) => setTimeout(r, 500 * 2 ** i));
    }
  }
  throw lastErr;
}

export class SyncEngine {
  constructor(
    private readonly gmail: GmailClient,
    private readonly repo: TransactionRepository,
    private readonly notifications: NotificationService,
  ) {}

  private buildQuery(options: SyncOptions): string {
    const base = options.preferences.gmailQuery.trim();
    if (options.initialImport) {
      return `${base} newer_than:${options.preferences.historyImportDays}d`;
    }
    const last = options.syncState.lastEmailEpochSec;
    if (last) {
      return `${base} after:${Math.max(0, last - OVERLAP_SECONDS)}`;
    }
    return `${base} newer_than:2d`;
  }

  async run(options: SyncOptions): Promise<SyncOutcome> {
    const query = this.buildQuery(options);
    const outcome: SyncOutcome = {
      added: 0,
      notified: 0,
      processed: 0,
      newestEmailEpochSec: options.syncState.lastEmailEpochSec,
    };

    // Collect candidate message ids across pages (oldest processed first).
    const ids: string[] = [];
    let pageToken: string | undefined;
    let pages = 0;
    do {
      const list = await withRetry(() => this.gmail.listMessages(query, pageToken));
      for (const m of list.messages) ids.push(m.id);
      pageToken = list.nextPageToken;
      pages += 1;
    } while (pageToken && pages < MAX_PAGES);

    // Process oldest-first so notifications arrive in chronological order.
    const unprocessed: string[] = [];
    for (const id of ids) {
      if (!(await this.repo.isProcessed(id))) unprocessed.push(id);
    }

    for (const id of unprocessed.reverse()) {
      outcome.processed += 1;
      let email: EmailInput;
      try {
        email = await withRetry(() => this.gmail.getMessage(id));
      } catch (err) {
        if (err instanceof GmailAuthError) throw err;
        continue; // skip transient failures; will retry next sync (not yet marked processed)
      }

      const emailEpochSec = Math.floor(email.internalDateMs / 1000);
      if (!outcome.newestEmailEpochSec || emailEpochSec > outcome.newestEmailEpochSec) {
        outcome.newestEmailEpochSec = emailEpochSec;
      }

      const result = parseChaseEmail(email, options.preferences.trustedSenders);
      if (!result.ok) {
        await this.repo.markProcessed(id); // don't reprocess unrecognized mail
        continue;
      }

      const addResult = await this.repo.add(id, result.transaction, options.initialImport);
      if (!addResult.added) continue;
      outcome.added += 1;

      const shouldNotify =
        !options.initialImport &&
        options.preferences.notificationsEnabled &&
        addResult.transaction.type === 'purchase';
      if (shouldNotify) {
        await this.notifications.notifyTransaction(
          addResult.transaction,
          options.preferences.notificationSoundEnabled,
        );
        outcome.notified += 1;
      }
    }

    return outcome;
  }
}
