import { DEFAULT_PREFERENCES, Preferences, SyncState } from './types';

const PREFS_KEY = 'preferences';
const SYNC_KEY = 'syncState';

const DEFAULT_SYNC_STATE: SyncState = {
  lastSyncAt: null,
  lastSuccessfulSyncAt: null,
  initialImportComplete: false,
  lastError: null,
  lastEmailEpochSec: null,
};

export async function getPreferences(): Promise<Preferences> {
  const stored = await chrome.storage.local.get(PREFS_KEY);
  return { ...DEFAULT_PREFERENCES, ...(stored[PREFS_KEY] as Partial<Preferences> | undefined) };
}

export async function savePreferences(patch: Partial<Preferences>): Promise<Preferences> {
  const current = await getPreferences();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ [PREFS_KEY]: next });
  return next;
}

export async function getSyncState(): Promise<SyncState> {
  const stored = await chrome.storage.local.get(SYNC_KEY);
  return { ...DEFAULT_SYNC_STATE, ...(stored[SYNC_KEY] as Partial<SyncState> | undefined) };
}

export async function saveSyncState(patch: Partial<SyncState>): Promise<SyncState> {
  const current = await getSyncState();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ [SYNC_KEY]: next });
  return next;
}

export async function resetSyncState(): Promise<void> {
  await chrome.storage.local.set({ [SYNC_KEY]: DEFAULT_SYNC_STATE });
}
