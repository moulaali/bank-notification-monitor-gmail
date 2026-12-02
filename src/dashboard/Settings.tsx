import { ReactNode, useState } from 'react';
import { api } from '../ui/messaging';
import { BackgroundState, HistoryImportDays, PollIntervalMinutes } from '../lib/types';

interface Props {
  state: BackgroundState;
  reload: () => Promise<void>;
}

function Row({ title, desc, children }: { title: string; desc: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-ink-400">{desc}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition ${checked ? 'bg-brand-600' : 'bg-ink-200'}`}
      aria-pressed={checked}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
          checked ? 'left-[22px]' : 'left-0.5'
        }`}
      />
    </button>
  );
}

export function Settings({ state, reload }: Props) {
  const { preferences: prefs, connection } = state;
  const [senders, setSenders] = useState(prefs.trustedSenders.join(', '));
  const [query, setQuery] = useState(prefs.gmailQuery);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function save(patch: Parameters<typeof api.savePreferences>[0], message = 'Saved') {
    setBusy(true);
    try {
      await api.savePreferences(patch);
      await reload();
      setNote(message);
      setTimeout(() => setNote(null), 1500);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="card p-5">
        <h2 className="text-sm font-semibold">Gmail connection</h2>
        <Row
          title={connection.connected ? connection.email ?? 'Connected' : 'Not connected'}
          desc={connection.connected ? 'Read-only access to your Gmail.' : 'Connect to begin monitoring.'}
        >
          {connection.connected ? (
            <div className="flex gap-2">
              <button
                className="btn-ghost"
                disabled={busy}
                title="Force a fresh Gmail sign-in to apply OAuth changes"
                onClick={async () => {
                  setBusy(true);
                  await api.reconnect();
                  await reload();
                  setBusy(false);
                }}
              >
                Reconnect
              </button>
              <button
                className="btn-ghost"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await api.disconnect();
                  await reload();
                  setBusy(false);
                }}
              >
                Disconnect
              </button>
            </div>
          ) : (
            <button
              className="btn-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await api.connect();
                await reload();
                setBusy(false);
              }}
            >
              Connect Gmail
            </button>
          )}
        </Row>
      </section>

      <section className="card p-5 divide-y divide-ink-100">
        <h2 className="pb-2 text-sm font-semibold">Monitoring</h2>
        <Row title="Polling interval" desc="How often to check Gmail for new alerts.">
          <select
            className="input w-28"
            value={prefs.pollIntervalMinutes}
            onChange={(e) => save({ pollIntervalMinutes: Number(e.target.value) as PollIntervalMinutes })}
          >
            <option value={1}>1 minute</option>
            <option value={2}>2 minutes</option>
            <option value={5}>5 minutes</option>
          </select>
        </Row>
        <Row title="Historical import" desc="How far back to import on first connect (no notifications).">
          <select
            className="input w-28"
            value={prefs.historyImportDays}
            onChange={(e) => save({ historyImportDays: Number(e.target.value) as HistoryImportDays })}
          >
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
            <option value={365}>365 days</option>
          </select>
        </Row>
        <Row title="Notifications" desc="Desktop notification for every new purchase.">
          <Toggle
            checked={prefs.notificationsEnabled}
            onChange={(v) => save({ notificationsEnabled: v })}
          />
        </Row>
        <Row title="Notification sound" desc="Play a short tone with each notification.">
          <Toggle
            checked={prefs.notificationSoundEnabled}
            onChange={(v) => save({ notificationSoundEnabled: v })}
          />
        </Row>
      </section>

      <section className="card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Filters</h2>
        <div>
          <label className="text-xs font-medium text-ink-500">Trusted Chase senders</label>
          <input className="input mt-1" value={senders} onChange={(e) => setSenders(e.target.value)} />
          <p className="mt-1 text-xs text-ink-400">
            Comma-separated. Use <code>@chase.com</code> to trust a whole domain.
          </p>
        </div>
        <div>
          <label className="text-xs font-medium text-ink-500">Gmail search filter</label>
          <input className="input mt-1" value={query} onChange={(e) => setQuery(e.target.value)} />
          <p className="mt-1 text-xs text-ink-400">
            Base matcher; the time window is appended automatically.
          </p>
        </div>
        <button
          className="btn-primary"
          disabled={busy}
          onClick={() =>
            save(
              {
                trustedSenders: senders
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
                gmailQuery: query.trim(),
              },
              'Filters saved',
            )
          }
        >
          Save filters
        </button>
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-semibold text-red-600">Danger zone</h2>
        <Row title="Clear local data" desc="Delete all stored transactions and sync state.">
          <button
            className="btn bg-red-50 text-red-700 hover:bg-red-100"
            disabled={busy}
            onClick={async () => {
              if (!confirm('Delete all locally stored transactions?')) return;
              setBusy(true);
              await api.clearData();
              await reload();
              setBusy(false);
            }}
          >
            Clear data
          </button>
        </Row>
      </section>

      {note && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-ink-900 px-4 py-2 text-xs text-white shadow-pop">
          {note}
        </div>
      )}
    </div>
  );
}
