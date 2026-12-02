import { useEffect, useMemo, useState } from 'react';
import { api } from '../ui/messaging';
import { BackgroundState, Transaction } from '../lib/types';
import { formatCents } from '../lib/money';
import {
  byCategory,
  dailySeries,
  filterLastDays,
  merchantBreakdown,
  monthlySeries,
  summarize,
} from '../lib/spending';
import { BarChart } from './BarChart';
import { Settings } from './Settings';
import { transactionsToCsv, downloadCsv } from '../ui/csv';
import { formatDateKeyLong, formatTime, monthLabel, relativeTime } from '../ui/format';

type Tab = 'overview' | 'insights' | 'transactions' | 'settings';

function initialTab(): Tab {
  if (location.hash === '#settings') return 'settings';
  if (location.hash === '#insights') return 'insights';
  return 'overview';
}

export function Dashboard() {
  const [state, setState] = useState<BackgroundState | null>(null);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [tab, setTab] = useState<Tab>(initialTab());

  async function reload() {
    const [s, t] = await Promise.all([api.getState(), api.getTransactions()]);
    setState(s);
    setTxns(t);
  }

  useEffect(() => {
    reload();
    api.markAllSeen().catch(() => {});
  }, []);

  if (!state) {
    return <div className="p-10 text-sm text-ink-400">Loading…</div>;
  }

  return (
    <div className="min-h-screen bg-ink-50">
      <header className="sticky top-0 z-10 border-b border-ink-100 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-b from-brand-500 to-brand-700" />
            <div>
              <h1 className="text-sm font-semibold tracking-tight">Chase Transaction Monitor</h1>
              <p className="text-xs text-ink-400">
                {state.connection.connected
                  ? `${state.connection.email} · synced ${relativeTime(state.sync.lastSuccessfulSyncAt)}`
                  : 'Not connected'}
              </p>
            </div>
          </div>
          <nav className="flex items-center gap-1">
            {(['overview', 'insights', 'transactions', 'settings'] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition ${
                  tab === t ? 'bg-brand-50 text-brand-700' : 'text-ink-500 hover:bg-ink-100'
                }`}
              >
                {t}
              </button>
            ))}
            <button className="btn-ghost ml-2" onClick={() => api.syncNow().then(reload)}>
              Sync Now
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-6">
        {tab === 'overview' && <Overview txns={txns} />}
        {tab === 'insights' && <Insights txns={txns} />}
        {tab === 'transactions' && <Transactions txns={txns} />}
        {tab === 'settings' && <Settings state={state} reload={reload} />}
      </main>
    </div>
  );
}

function SummaryCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card p-5">
      <p className="text-xs text-ink-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
      <p className="text-xs text-ink-400">{sub}</p>
    </div>
  );
}

function Overview({ txns }: { txns: Transaction[] }) {
  const summary = useMemo(() => summarize(txns), [txns]);
  const daily = useMemo(() => dailySeries(txns, 30), [txns]);
  const monthly = useMemo(() => monthlySeries(txns, 6), [txns]);
  const merchants = useMemo(() => merchantBreakdown(txns).slice(0, 8), [txns]);
  const merchantMax = Math.max(1, ...merchants.map((m) => m.cents));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard label="Spent today" value={formatCents(summary.today)} sub={`${summary.countToday} transactions`} />
        <SummaryCard label="This week" value={formatCents(summary.week)} sub="Mon–Sun" />
        <SummaryCard label="This month" value={formatCents(summary.month)} sub={monthLabel(new Date().toISOString().slice(0, 7))} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold">Daily spending · last 30 days</h2>
          <BarChart data={daily} labelFor={(k) => k.slice(8)} />
        </div>
        <div className="card p-5">
          <h2 className="mb-3 text-sm font-semibold">Monthly · last 6 months</h2>
          <BarChart data={monthly} labelFor={(k) => monthLabel(k).slice(0, 3)} />
        </div>
      </div>

      <div className="card p-5">
        <h2 className="mb-3 text-sm font-semibold">Top merchants</h2>
        {merchants.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-400">No purchases yet.</p>
        ) : (
          <ul className="space-y-2.5">
            {merchants.map((m) => (
              <li key={m.merchant} className="flex items-center gap-3">
                <span className="w-40 shrink-0 truncate text-sm">{m.merchant}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600"
                    style={{ width: `${(m.cents / merchantMax) * 100}%` }}
                  />
                </div>
                <span className="w-24 shrink-0 text-right text-sm font-medium">{formatCents(m.cents)}</span>
                <span className="w-10 shrink-0 text-right text-xs text-ink-400">{m.count}×</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function SpendBars({
  rows,
}: {
  rows: Array<{ label: string; cents: number; count: number }>;
}) {
  const max = Math.max(1, ...rows.map((r) => r.cents));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="flex items-center gap-3">
          <span className="w-44 shrink-0 truncate text-sm font-medium" title={r.label}>
            {r.label}
          </span>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-ink-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600"
              style={{ width: `${(r.cents / max) * 100}%` }}
            />
          </div>
          <span className="w-24 shrink-0 text-right text-sm font-semibold">
            {formatCents(r.cents)}
          </span>
          <span className="w-10 shrink-0 text-right text-xs text-ink-400">{r.count}×</span>
        </li>
      ))}
    </ul>
  );
}

function Insights({ txns }: { txns: Transaction[] }) {
  const recent = useMemo(() => filterLastDays(txns, 30), [txns]);
  const categories = useMemo(() => byCategory(recent), [recent]);
  const merchants = useMemo(() => merchantBreakdown(recent), [recent]);
  const total = useMemo(() => merchants.reduce((s, m) => s + m.cents, 0), [merchants]);

  return (
    <div className="space-y-6">
      <div className="card p-5">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold">Spending by category · last 30 days</h2>
          <span className="text-xs text-ink-400">{formatCents(total)} total</span>
        </div>
        {categories.length === 0 ? (
          <p className="py-10 text-center text-sm text-ink-400">No purchases in the last 30 days.</p>
        ) : (
          <SpendBars rows={categories.map((c) => ({ label: c.category, cents: c.cents, count: c.count }))} />
        )}
      </div>

      <div className="card p-5">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold">Spending by merchant · last 30 days</h2>
          <span className="text-xs text-ink-400">{formatCents(total)} total</span>
        </div>
        {merchants.length === 0 ? (
          <p className="py-10 text-center text-sm text-ink-400">No purchases in the last 30 days.</p>
        ) : (
          <SpendBars rows={merchants.map((m) => ({ label: m.merchant, cents: m.cents, count: m.count }))} />
        )}
      </div>
    </div>
  );
}

function Transactions({ txns }: { txns: Transaction[] }) {
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [card, setCard] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');

  const cards = useMemo(
    () => [...new Set(txns.map((t) => t.cardLast4).filter(Boolean) as string[])].sort(),
    [txns],
  );

  const filtered = useMemo(() => {
    const minC = min ? Math.round(parseFloat(min) * 100) : null;
    const maxC = max ? Math.round(parseFloat(max) * 100) : null;
    return txns.filter((t) => {
      if (search && !t.merchant.toLowerCase().includes(search.toLowerCase())) return false;
      if (from && t.date < from) return false;
      if (to && t.date > to) return false;
      if (card && t.cardLast4 !== card) return false;
      if (minC !== null && t.amountCents < minC) return false;
      if (maxC !== null && t.amountCents > maxC) return false;
      return true;
    });
  }, [txns, search, from, to, card, min, max]);

  const typeStyle: Record<string, string> = {
    purchase: 'bg-ink-100 text-ink-600',
    refund: 'bg-emerald-50 text-emerald-700',
    payment: 'bg-brand-50 text-brand-700',
  };

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[180px] flex-1">
          <label className="text-xs text-ink-500">Search merchant</label>
          <input className="input mt-1" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. Amazon" />
        </div>
        <div>
          <label className="text-xs text-ink-500">From</label>
          <input type="date" className="input mt-1" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-ink-500">To</label>
          <input type="date" className="input mt-1" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-ink-500">Card</label>
          <select className="input mt-1 w-28" value={card} onChange={(e) => setCard(e.target.value)}>
            <option value="">All</option>
            {cards.map((c) => (
              <option key={c} value={c}>
                ••{c}
              </option>
            ))}
          </select>
        </div>
        <div className="w-24">
          <label className="text-xs text-ink-500">Min $</label>
          <input className="input mt-1" value={min} onChange={(e) => setMin(e.target.value)} inputMode="decimal" />
        </div>
        <div className="w-24">
          <label className="text-xs text-ink-500">Max $</label>
          <input className="input mt-1" value={max} onChange={(e) => setMax(e.target.value)} inputMode="decimal" />
        </div>
        <button
          className="btn-primary"
          onClick={() => downloadCsv(`chase-transactions-${Date.now()}.csv`, transactionsToCsv(filtered))}
        >
          Export CSV
        </button>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink-50 text-xs uppercase tracking-wide text-ink-400">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Date</th>
              <th className="px-4 py-3 text-left font-medium">Merchant</th>
              <th className="px-4 py-3 text-left font-medium">Type</th>
              <th className="px-4 py-3 text-left font-medium">Card</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-ink-400">
                  No transactions match your filters.
                </td>
              </tr>
            )}
            {filtered.map((t) => (
              <tr key={t.id} className="hover:bg-ink-50/60">
                <td className="whitespace-nowrap px-4 py-3">
                  <div className="font-medium">{formatDateKeyLong(t.date)}</div>
                  <div className="text-xs text-ink-400">{formatTime(t.emailDate)}</div>
                </td>
                <td className="px-4 py-3 font-medium">{t.merchant}</td>
                <td className="px-4 py-3">
                  <span className={`pill ${typeStyle[t.type]}`}>{t.type}</span>
                </td>
                <td className="px-4 py-3 text-ink-500">{t.cardLast4 ? `••${t.cardLast4}` : '—'}</td>
                <td
                  className={`px-4 py-3 text-right font-semibold ${
                    t.type === 'purchase' ? 'text-ink-900' : 'text-emerald-600'
                  }`}
                >
                  {t.type === 'purchase' ? '' : '+'}
                  {formatCents(t.amountCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-400">{filtered.length} of {txns.length} transactions</p>
    </div>
  );
}
