import { ParsedTransaction, Transaction } from '../types';
import { TransactionStore } from './TransactionStore';

export interface AddResult {
  added: boolean;
  transaction: Transaction;
  duplicateFingerprint: boolean;
}

export class TransactionRepository {
  constructor(private readonly store: TransactionStore) {}

  async isProcessed(messageId: string): Promise<boolean> {
    return this.store.isProcessed(messageId);
  }

  async markProcessed(messageId: string): Promise<void> {
    await this.store.markProcessed(messageId);
  }

  /**
   * Add a parsed transaction keyed by Gmail message id (primary dedup key).
   * Returns added=false if the message id already exists. A matching
   * fingerprint on a *different* message id is flagged but still stored,
   * since Chase can legitimately send identical purchase alerts.
   */
  async add(messageId: string, parsed: ParsedTransaction, markSeen: boolean): Promise<AddResult> {
    const existing = await this.store.get(messageId);
    if (existing) {
      return { added: false, transaction: existing, duplicateFingerprint: false };
    }
    const all = await this.store.getAll();
    const duplicateFingerprint = all.some((t) => t.fingerprint === parsed.fingerprint);
    const transaction: Transaction = {
      ...parsed,
      id: messageId,
      seen: markSeen,
      createdAt: Date.now(),
    };
    await this.store.put(transaction);
    return { added: true, transaction, duplicateFingerprint };
  }

  async getAll(): Promise<Transaction[]> {
    const all = await this.store.getAll();
    return all.sort((a, b) => b.emailDate - a.emailDate);
  }

  async getRecent(limit: number): Promise<Transaction[]> {
    return (await this.getAll()).slice(0, limit);
  }

  async markAllSeen(): Promise<void> {
    const all = await this.store.getAll();
    await Promise.all(
      all.filter((t) => !t.seen).map((t) => this.store.put({ ...t, seen: true })),
    );
  }

  async unseenCount(): Promise<number> {
    const all = await this.store.getAll();
    return all.filter((t) => !t.seen).length;
  }

  async clear(): Promise<void> {
    await this.store.clear();
  }
}
