import { Transaction } from '../types';
import { formatCents } from '../money';

const ICON_URL = 'icons/icon-128.png';

function formatDisplayDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, (m ?? 1) - 1, d ?? 1);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export class NotificationService {
  /** Show a desktop notification for a newly detected purchase. */
  async notifyTransaction(tx: Transaction, soundEnabled: boolean): Promise<void> {
    const card = tx.cardLast4 ? `Card ending ${tx.cardLast4}` : tx.account;
    chrome.notifications.create(`txn:${tx.id}`, {
      type: 'basic',
      iconUrl: ICON_URL,
      title: 'Chase · New Transaction',
      message: `${tx.merchant} — ${formatCents(tx.amountCents)}`,
      contextMessage: `${card} · ${formatDisplayDate(tx.date)}`,
      priority: 1,
    });
    if (soundEnabled) {
      await playSound().catch(() => {});
    }
  }

  async updateBadge(unseen: number): Promise<void> {
    await chrome.action.setBadgeText({ text: unseen > 0 ? String(unseen) : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#1a66ec' });
  }
}

const OFFSCREEN_URL = 'offscreen.html';

async function ensureOffscreen(): Promise<void> {
  const runtime = chrome.runtime as unknown as {
    getContexts?: (f: { contextTypes: string[] }) => Promise<unknown[]>;
  };
  const contexts = await runtime.getContexts?.({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (contexts && contexts.length > 0) return;
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
    justification: 'Play a short alert tone for new transactions.',
  });
}

async function playSound(): Promise<void> {
  if (!chrome.offscreen) return;
  await ensureOffscreen();
  chrome.runtime.sendMessage({ type: 'PLAY_SOUND' }).catch(() => {});
}
