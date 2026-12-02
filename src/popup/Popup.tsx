import { useEffect, useMemo, useState } from 'react';
import { api } from '../ui/messaging';
import { BackgroundState, Transaction } from '../lib/types';
import { formatCents } from '../lib/money';
import { summarize, toMonthKey } from '../lib/spending';
import { formatDateKeyShort, formatTime, monthLabel, relativeTime, todayKey } from '../ui/format';

export function Popup() {
  const [state, setState] = useState<BackgroundState | null>(null);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCard, setActiveCard] = useState<string>('all');

  async function refresh() {
    const [s, t] = await Promise.all([api.getState(), api.getTransactions()]);
    setState(s);
    setTxns(t);
  }

  useEffect(() => {
    refresh().catch((e) => setError(e.message));
    api.markAllSeen().catch(() => {});
  }, []);

  const cards = useMemo(
    () => [...new Set(txns.map((t) => t.cardLast4).filter(Boolean) as string[])].sort(),
    [txns],
  );
  const filtered = useMemo(
    () => (activeCard === 'all' ? txns : txns.filter((t) => t.cardLast4 === activeCard)),
    [txns, activeCard],
  );
  const summary = useMemo(() => summarize(filtered), [filtered]);
  const recent = useMemo(() => filtered.slice(0, 10), [filtered]);
  const connected = state?.connection.connected ?? false;

  async function withBusy(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const openDashboard = () => chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });

  return (
    <div className="p-4 space-y-3">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-gradient-to-b from-brand-500 to-brand-700" />
          <h1 className="text-[15px] font-semibold tracking-tight">Chase Monitor</h1>
        </div>
        <span
          className={`pill ${connected ? 'bg-emerald-50 text-emerald-700' : 'bg-ink-100 text-ink-500'}`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-ink-400'}`}
          />
          {connected ? 'Gmail connected' : 'Not connected'}
        </span>
      </header>

      {error && (
        <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
      )}

      {!connected ? (
        <div className="card p-5 text-center space-y-3">
          <p className="text-sm text-ink-600">
            Connect Gmail to start monitoring Chase transaction alerts.
          </p>
          <button className="btn-primary w-full" disabled={busy} onClick={() => withBusy(api.connect)}>
            {busy ? 'Connecting…' : 'Connect Gmail'}
          </button>
        </div>
      ) : (
        <>
          {cards.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-ink-100 p-1">
              <button
                onClick={() => setActiveCard('all')}
                className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeCard === 'all' ? 'bg-white text-ink-900 shadow-card' : 'text-ink-500 hover:text-ink-700'
                }`}
              >
                All cards
              </button>
              {cards.map((c) => (
                <button
                  key={c}
                  onClick={() => setActiveCard(c)}
                  className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    activeCard === c ? 'bg-white text-ink-900 shadow-card' : 'text-ink-500 hover:text-ink-700'
                  }`}
                >
                  ••{c}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="card p-3.5">
              <p className="text-xs text-ink-500">Spent today</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight">
                {formatCents(summary.today)}
              </p>
              <p className="text-xs text-ink-400">
                {summary.countToday} transaction{summary.countToday === 1 ? '' : 's'}
              </p>
            </div>
            <div className="card p-3.5">
              <p className="text-xs text-ink-500">This month</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight">
                {formatCents(summary.month)}
              </p>
              <p className="text-xs text-ink-400">{monthLabel(toMonthKey(todayKey()))}</p>
            </div>
          </div>

          <section className="card p-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-medium text-ink-500">Recent transactions</h2>
            </div>
            <ul className="mt-2 divide-y divide-ink-100">
              {recent.length === 0 && (
                <li className="py-6 text-center text-xs text-ink-400">No transactions yet.</li>
              )}
              {recent.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{t.merchant}</p>
                    <p className="truncate text-xs text-ink-400">
                      {formatDateKeyShort(t.date)} · {formatTime(t.emailDate)} · Chase ••
                      {t.cardLast4 ?? '—'}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-semibold ${
                      t.type === 'purchase' ? 'text-ink-900' : 'text-emerald-600'
                    }`}
                  >
                    {t.type === 'purchase' ? '' : '+'}
                    {formatCents(t.amountCents)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <div className="flex items-center justify-between text-xs text-ink-400">
            <span>Last synced {relativeTime(state?.sync.lastSuccessfulSyncAt ?? null)}</span>
            <span className={state?.sync.lastError ? 'text-red-500' : 'text-emerald-600'}>
              {state?.sync.lastError ? 'Sync error' : 'Up to date'}
            </span>
          </div>

          <button
            className="btn-primary w-full"
            onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html#insights') })}
          >
            Expanded view
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost" disabled={busy} onClick={() => withBusy(api.syncNow)}>
              {busy ? 'Syncing…' : 'Sync Now'}
            </button>
            <button className="btn-ghost" onClick={openDashboard}>
              View all
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              className="btn-subtle text-xs"
              onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html#settings') })}
            >
              Settings
            </button>
            <button
              className="btn-subtle text-xs"
              disabled={busy}
              onClick={() => withBusy(api.reconnect)}
              title="Force a fresh Gmail sign-in to apply OAuth changes"
            >
              {busy ? 'Reconnecting…' : 'Reconnect Gmail'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
