import { Transaction } from '../types';
import { TransactionStore } from './TransactionStore';

const DB_NAME = 'chase-monitor';
const DB_VERSION = 1;
const TX_STORE = 'transactions';
const PROCESSED_STORE = 'processed';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TX_STORE)) {
        const store = db.createObjectStore(TX_STORE, { keyPath: 'id' });
        store.createIndex('byEmailDate', 'emailDate');
        store.createIndex('byDate', 'date');
      }
      if (!db.objectStoreNames.contains(PROCESSED_STORE)) {
        db.createObjectStore(PROCESSED_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(
  db: IDBDatabase,
  stores: string[],
  mode: IDBTransactionMode,
  run: (t: IDBTransaction) => IDBRequest<T> | void,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let request: IDBRequest<T> | void;
    t.oncomplete = () => resolve(request ? (request as IDBRequest<T>).result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
    request = run(t);
  });
}

export class IndexedDbStore implements TransactionStore {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private db(): Promise<IDBDatabase> {
    if (!this.dbPromise) this.dbPromise = openDb();
    return this.dbPromise;
  }

  async put(transaction: Transaction): Promise<void> {
    const db = await this.db();
    await tx(db, [TX_STORE, PROCESSED_STORE], 'readwrite', (t) => {
      t.objectStore(TX_STORE).put(transaction);
      t.objectStore(PROCESSED_STORE).put({ id: transaction.id });
    });
  }

  async get(id: string): Promise<Transaction | undefined> {
    const db = await this.db();
    return (await tx<Transaction>(db, [TX_STORE], 'readonly', (t) =>
      t.objectStore(TX_STORE).get(id),
    )) as Transaction | undefined;
  }

  async has(id: string): Promise<boolean> {
    return (await this.get(id)) !== undefined;
  }

  async getAll(): Promise<Transaction[]> {
    const db = await this.db();
    const result = await tx<Transaction[]>(db, [TX_STORE], 'readonly', (t) =>
      t.objectStore(TX_STORE).getAll(),
    );
    return (result as Transaction[]) ?? [];
  }

  async clear(): Promise<void> {
    const db = await this.db();
    await tx(db, [TX_STORE, PROCESSED_STORE], 'readwrite', (t) => {
      t.objectStore(TX_STORE).clear();
      t.objectStore(PROCESSED_STORE).clear();
    });
  }

  async markProcessed(id: string): Promise<void> {
    const db = await this.db();
    await tx(db, [PROCESSED_STORE], 'readwrite', (t) => t.objectStore(PROCESSED_STORE).put({ id }));
  }

  async isProcessed(id: string): Promise<boolean> {
    const db = await this.db();
    const record = await tx<{ id: string }>(db, [PROCESSED_STORE], 'readonly', (t) =>
      t.objectStore(PROCESSED_STORE).get(id),
    );
    return record !== undefined;
  }
}
