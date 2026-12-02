import { BackgroundState, Preferences, RuntimeMessage, Transaction } from '../lib/types';

function send<T>(message: RuntimeMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (response && typeof response === 'object' && 'error' in response && response.error) {
        reject(new Error(String(response.error)));
        return;
      }
      resolve(response as T);
    });
  });
}

export const api = {
  getState: () => send<BackgroundState>({ type: 'GET_STATE' }),
  getTransactions: () => send<Transaction[]>({ type: 'GET_TRANSACTIONS' }),
  connect: () => send<BackgroundState>({ type: 'CONNECT_GMAIL' }),
  disconnect: () => send<BackgroundState>({ type: 'DISCONNECT_GMAIL' }),
  reconnect: () => send<BackgroundState>({ type: 'RECONNECT_GMAIL' }),
  syncNow: () => send<BackgroundState>({ type: 'SYNC_NOW' }),
  markAllSeen: () => send<{ ok: boolean }>({ type: 'MARK_ALL_SEEN' }),
  clearData: () => send<{ ok: boolean }>({ type: 'CLEAR_DATA' }),
  savePreferences: (preferences: Partial<Preferences>) =>
    send<BackgroundState>({ type: 'SAVE_PREFERENCES', preferences }),
};
