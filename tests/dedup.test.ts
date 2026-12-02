import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryTransactionStore } from '../src/lib/storage/TransactionStore';
import { TransactionRepository } from '../src/lib/storage/TransactionRepository';
import { parseChaseEmail } from '../src/lib/parser/ChaseEmailParser';
import { TRUSTED_SENDERS, purchaseHtml } from './fixtures/emails';

function parsed() {
  const res = parseChaseEmail(purchaseHtml, TRUSTED_SENDERS);
  if (!res.ok) throw new Error('fixture should parse');
  return res.transaction;
}

describe('TransactionRepository deduplication', () => {
  let repo: TransactionRepository;
  beforeEach(() => {
    repo = new TransactionRepository(new MemoryTransactionStore());
  });

  it('deduplicates by Gmail message id', async () => {
    const first = await repo.add('msg-1', parsed(), false);
    const second = await repo.add('msg-1', parsed(), false);
    expect(first.added).toBe(true);
    expect(second.added).toBe(false);
    expect((await repo.getAll()).length).toBe(1);
  });

  it('keeps identical purchases from different messages but flags the fingerprint', async () => {
    await repo.add('msg-1', parsed(), false);
    const dup = await repo.add('msg-2', parsed(), false);
    expect(dup.added).toBe(true);
    expect(dup.duplicateFingerprint).toBe(true);
    expect((await repo.getAll()).length).toBe(2);
  });

  it('marks unrecognized messages processed so they are not retried', async () => {
    await repo.markProcessed('msg-x');
    expect(await repo.isProcessed('msg-x')).toBe(true);
  });

  it('tracks unseen count and clears it on markAllSeen', async () => {
    await repo.add('msg-1', parsed(), false);
    await repo.add('msg-2', parsed(), false);
    expect(await repo.unseenCount()).toBe(2);
    await repo.markAllSeen();
    expect(await repo.unseenCount()).toBe(0);
  });

  it('does not count historical (seen) imports as unseen', async () => {
    await repo.add('msg-1', parsed(), true);
    expect(await repo.unseenCount()).toBe(0);
  });
});
