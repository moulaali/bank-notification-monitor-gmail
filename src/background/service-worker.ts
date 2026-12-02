import { GmailAuthError, GmailClient } from '../lib/gmail/GmailClient';
import { IndexedDbStore } from '../lib/storage/IndexedDbStore';
import { TransactionRepository } from '../lib/storage/TransactionRepository';
import { NotificationService } from '../lib/notifications/NotificationService';
import { SyncEngine } from '../lib/sync/SyncEngine';
import {
  getPreferences,
  getSyncState,
  resetSyncState,
  savePreferences,
  saveSyncState,
} from '../lib/preferences';
import {
  BackgroundState,
  GmailConnection,
  Preferences,
  RuntimeMessage,
  Transaction,
} from '../lib/types';

const ALARM_NAME = 'chase-sync';
const CONNECTION_KEY = 'connection';

const gmail = new GmailClient();
const repo = new TransactionRepository(new IndexedDbStore());
const notifications = new NotificationService();
const syncEngine = new SyncEngine(gmail, repo, notifications);

let syncing = false;

async function getConnection(): Promise<GmailConnection> {
  const stored = await chrome.storage.local.get(CONNECTION_KEY);
  return (stored[CONNECTION_KEY] as GmailConnection | undefined) ?? { connected: false, email: null };
}

async function setConnection(connection: GmailConnection): Promise<void> {
  await chrome.storage.local.set({ [CONNECTION_KEY]: connection });
}

async function refreshBadge(): Promise<void> {
  await notifications.updateBadge(await repo.unseenCount());
}

async function scheduleAlarm(prefs?: Preferences): Promise<void> {
  const preferences = prefs ?? (await getPreferences());
  await chrome.alarms.clear(ALARM_NAME);
  chrome.alarms.create(ALARM_NAME, {
    periodInMinutes: preferences.pollIntervalMinutes,
    delayInMinutes: preferences.pollIntervalMinutes,
  });
}

/** Run a sync pass with a simple in-worker mutex and error recording. */
async function runSync(initialImport: boolean): Promise<void> {
  if (syncing) return;
  const connection = await getConnection();
  if (!connection.connected) return;

  syncing = true;
  const startedAt = Date.now();
  try {
    const [preferences, syncState] = await Promise.all([getPreferences(), getSyncState()]);
    const outcome = await syncEngine.run({ initialImport, preferences, syncState });
    await saveSyncState({
      lastSyncAt: startedAt,
      lastSuccessfulSyncAt: Date.now(),
      lastError: null,
      initialImportComplete: syncState.initialImportComplete || initialImport,
      lastEmailEpochSec: outcome.newestEmailEpochSec ?? syncState.lastEmailEpochSec,
    });
    await refreshBadge();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await saveSyncState({ lastSyncAt: startedAt, lastError: message });
    if (err instanceof GmailAuthError) {
      await setConnection({ connected: false, email: null });
      await notifications.updateBadge(0);
    }
  } finally {
    syncing = false;
  }
}

async function connectGmail(): Promise<BackgroundState> {
  const email = await gmail.getProfileEmail(true);
  await setConnection({ connected: true, email });
  await resetSyncState();
  await scheduleAlarm();
  // Initial historical import — never notifies.
  await runSync(true);
  return getState();
}

async function reconnectGmail(): Promise<BackgroundState> {
  // Drop the cached token (and revoke) so Chrome re-prompts interactively.
  // This lets you pick up OAuth consent/scope changes without wiping history.
  await gmail.disconnect();
  const email = await gmail.getProfileEmail(true);
  await setConnection({ connected: true, email });
  await saveSyncState({ lastError: null });
  await scheduleAlarm();
  await runSync(false);
  return getState();
}

async function disconnectGmail(): Promise<BackgroundState> {
  await gmail.disconnect();
  await setConnection({ connected: false, email: null });
  await chrome.alarms.clear(ALARM_NAME);
  await notifications.updateBadge(0);
  return getState();
}

async function getState(): Promise<BackgroundState> {
  const [connection, sync, preferences] = await Promise.all([
    getConnection(),
    getSyncState(),
    getPreferences(),
  ]);
  return { connection, sync, preferences, syncing };
}

async function getTransactions(): Promise<Transaction[]> {
  return repo.getAll();
}

async function handleMessage(message: RuntimeMessage): Promise<unknown> {
  switch (message.type) {
    case 'CONNECT_GMAIL':
      return connectGmail();
    case 'DISCONNECT_GMAIL':
      return disconnectGmail();
    case 'RECONNECT_GMAIL':
      return reconnectGmail();
    case 'SYNC_NOW':
      await runSync(false);
      return getState();
    case 'GET_STATE':
      return getState();
    case 'GET_TRANSACTIONS':
      return getTransactions();
    case 'MARK_ALL_SEEN':
      await repo.markAllSeen();
      await refreshBadge();
      return { ok: true };
    case 'CLEAR_DATA':
      await repo.clear();
      await resetSyncState();
      await notifications.updateBadge(0);
      return { ok: true };
    case 'SAVE_PREFERENCES': {
      const prefs = await savePreferences(message.preferences);
      if (message.preferences.pollIntervalMinutes !== undefined) {
        await scheduleAlarm(prefs);
      }
      return getState();
    }
    default:
      return { error: 'unknown message' };
  }
}

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage | { type: 'PLAY_SOUND' }, _sender, sendResponse) => {
    if (!message || typeof message.type !== 'string') return false;
    if (message.type === 'PLAY_SOUND') return false; // handled by offscreen document
    handleMessage(message)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ error: err instanceof Error ? err.message : String(err) }));
    return true; // keep the message channel open for the async response
  },
);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) void runSync(false);
});

chrome.notifications.onClicked.addListener((notificationId) => {
  if (notificationId.startsWith('txn:')) {
    void chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
    chrome.notifications.clear(notificationId);
  }
});

chrome.runtime.onInstalled.addListener(() => {
  void (async () => {
    const connection = await getConnection();
    if (connection.connected) await scheduleAlarm();
    await refreshBadge();
  })();
});

chrome.runtime.onStartup.addListener(() => {
  void (async () => {
    const connection = await getConnection();
    if (connection.connected) {
      await scheduleAlarm();
      await runSync(false); // recover missed emails after a restart
    }
    await refreshBadge();
  })();
});
