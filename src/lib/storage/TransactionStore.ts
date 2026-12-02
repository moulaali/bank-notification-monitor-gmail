import { Transaction } from '../types';

/** Storage backend abstraction so repository logic is testable without IndexedDB. */
export interface TransactionStore {
  put(tx: Transaction): Promise<void>;
  get(id: string): Promise<Transaction | undefined>;
  has(id: string): Promise<boolean>;
  getAll(): Promise<Transaction[]>;
  clear(): Promise<void>;
  /** Marks a Gmail message id as processed (even if it produced no transaction). */
  markProcessed(id: string): Promise<void>;
  isProcessed(id: string): Promise<boolean>;
}

/** In-memory store used by unit tests. */
export class MemoryTransactionStore implements TransactionStore {
  private txns = new Map<string, Transaction>();
  private processed = new Set<string>();

  async put(tx: Transaction): Promise<void> {
    this.txns.set(tx.id, tx);
    this.processed.add(tx.id);
  }
  async get(id: string): Promise<Transaction | undefined> {
    return this.txns.get(id);
  }
  async has(id: string): Promise<boolean> {
    return this.txns.has(id);
  }
  async getAll(): Promise<Transaction[]> {
    return [...this.txns.values()];
  }
  async clear(): Promise<void> {
    this.txns.clear();
    this.processed.clear();
  }
  async markProcessed(id: string): Promise<void> {
    this.processed.add(id);
  }
  async isProcessed(id: string): Promise<boolean> {
    return this.processed.has(id) || this.txns.has(id);
  }
}
