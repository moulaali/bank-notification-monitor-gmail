# Chase Transaction Monitor

A lightweight, privacy-first Chrome extension (Manifest V3) that monitors Gmail for
Chase credit-card transaction alerts, extracts structured transaction details, keeps a
local transaction history, and shows a desktop notification for every new purchase.

Everything runs client-side. There is **no backend, no external database, and no AI/LLM
dependency**. Gmail is accessed with **read-only** OAuth; your financial data never leaves
your machine.

---

## Product overview

### What it does
Chase Transaction Monitor turns the transaction-alert emails Chase already sends you into a
living, searchable spending tracker — without connecting to your bank, storing your Chase
credentials, or sending your data anywhere. The moment Chase emails you about a purchase, the
extension detects it (typically within ~60 seconds), parses the amount, merchant, card, and
date, records it locally, and pops a desktop notification.

### Who it's for
Anyone who wants near-real-time awareness of card activity (spending discipline, fraud
spotting, shared-card visibility) and prefers a tool that is fully local and privacy-preserving.

### Core features
- **Near-real-time detection** — polls Gmail every 1 / 2 / 5 minutes (configurable) via the Chrome Alarms API.
- **Robust parsing** — reads HTML and plain-text Chase alerts by **label**, tolerant of whitespace and template drift.
- **Transaction typing** — distinguishes **purchases**, **refunds**, and **bill payments**; only purchases count toward spend.
- **Desktop notifications** — one per new purchase (with optional sound); clicking opens the dashboard.
- **Reliable deduplication** — keyed by Gmail message id, with a secondary content fingerprint to flag (not silently drop) look-alikes.
- **Silent historical import** — on first connect, back-fills 30 / 90 / 365 days **without** firing notifications.
- **Per-card views** — the popup has tabs per card (last 4) with totals that recompute per card.
- **Dashboard analytics** — summary cards (today / week / month), daily and monthly charts, top-merchant breakdown, full-text search + filters, and CSV export.
- **Resilience** — recovers after browser restart, network loss, token expiry, and transient API errors (retry w/ exponential backoff, overlapping sync windows).
- **Privacy by construction** — read-only Gmail; data stays in IndexedDB / `chrome.storage`; email HTML is stripped, never rendered.

---

## 1. Google Cloud OAuth setup

The extension authenticates with the **Chrome Identity API** (`chrome.identity.getAuthToken`),
which requires an OAuth client of type **Chrome Extension** tied to your extension's ID.

1. Go to the [Google Cloud Console](https://console.cloud.google.com/) and create/select a project.
2. **APIs & Services → Library →** enable the **Gmail API**.
3. **APIs & Services → OAuth consent screen:**
   - User type: **External** (or Internal for Workspace).
   - Add the scope `https://www.googleapis.com/auth/gmail.readonly`.
   - Add your Google account under **Test users** (required while the app is unverified).
4. Get your extension ID first (so the OAuth client can be bound to it):
   - Build the extension (see below), load the `dist/` folder as an unpacked extension,
     and copy the **ID** shown on `chrome://extensions`.
   - For a stable ID across machines, add a `"key"` to `manifest.json` (optional).
5. **APIs & Services → Credentials → Create credentials → OAuth client ID:**
   - Application type: **Chrome Extension** (older consoles label this "Chrome App").
   - Enter the extension **ID** from step 4.
6. Copy the generated client ID and paste it into `manifest.json`:
   ```json
   "oauth2": {
     "client_id": "YOUR_OAUTH_CLIENT_ID.apps.googleusercontent.com",
     "scopes": ["https://www.googleapis.com/auth/gmail.readonly"]
   }
   ```
7. Rebuild and reload the extension.

> **Note:** `gmail.readonly` is a *restricted* scope. Personal use with test users works
> immediately; **public distribution** requires Google's OAuth verification.

---

## 2. Build & install (Chrome Developer Mode)

Prerequisites: Node.js 18+.

```bash
npm install
npm run build        # generates icons, type-checks, and builds to dist/
```

Then in Chrome:

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select the `dist/` folder.
4. Pin the extension, open the popup, and click **Connect Gmail**.

For iterative development:

```bash
npm run dev          # rebuilds dist/ on change (reload the extension in Chrome to pick up changes)
```

---

## 3. Tests

Unit tests cover email parsing, deduplication, and spending calculations.

```bash
npm test
```

Sample Chase email fixtures live in `tests/fixtures/emails.ts`.

---

# Technical summary

> A ~2-page tour of the architecture, the key runtime flows, the non-obvious logic, and the
> trade-offs behind the design.

## Tech stack
- **Manifest V3** Chrome extension (module service worker).
- **TypeScript** everywhere, **strict** mode.
- **React 18 + TailwindCSS** for the popup and dashboard UIs.
- **Vite** multi-entry build (`popup`, `dashboard`, `offscreen`, `service-worker`).
- **Vitest** for unit tests.
- **Zero runtime third-party services** — only Google's Gmail REST API and Chrome platform APIs.

## Module map

| Module | Responsibility |
| --- | --- |
| `src/lib/gmail/GmailClient.ts` | OAuth via Chrome Identity, Gmail REST retrieval, MIME body extraction, 401 refresh/retry |
| `src/lib/parser/ChaseEmailParser.ts` | Sender validation + structured, label-based transaction extraction |
| `src/lib/storage/TransactionStore.ts` | Storage interface + in-memory backend (used by tests) |
| `src/lib/storage/IndexedDbStore.ts` | IndexedDB implementation of the storage interface |
| `src/lib/storage/TransactionRepository.ts` | Persistence + deduplication + unseen/seen bookkeeping |
| `src/lib/sync/SyncEngine.ts` | Incremental, paginated, overlapping-window synchronization + retry |
| `src/lib/notifications/NotificationService.ts` | Desktop alerts + action badge + optional sound (via offscreen) |
| `src/lib/spending.ts` | Pure spending calculations (today / week / month, merchant, time series) |
| `src/lib/preferences.ts` | Read/write preferences + sync state in `chrome.storage` |
| `src/background/service-worker.ts` | Orchestration: alarms, message router, lifecycle, connection state |
| `src/offscreen/main.ts` | Offscreen document that plays the alert tone (SWs can't play audio) |
| `src/popup`, `src/dashboard` | React + Tailwind UI surfaces |

## Architecture at a glance

```
          Chrome Alarm (every N min)              User clicks popup / dashboard
                     │                                        │
                     ▼                                        ▼
            ┌───────────────────────── Service Worker (background) ─────────────────────────┐
            │  message router · connection state · alarm scheduling · sync mutex            │
            └───────┬───────────────┬───────────────────┬───────────────────┬──────────────┘
                    │               │                   │                   │
                    ▼               ▼                   ▼                   ▼
              SyncEngine ──▶ GmailClient ──▶ ChaseEmailParser ──▶ TransactionRepository ──▶ IndexedDB
                    │                                                        │
                    └────────────────▶ NotificationService ◀────────────────┘
                                             │
                                             ▼
                                   Offscreen doc (sound)   +   chrome.notifications   +   action badge
```

The **service worker is the only orchestrator**; UI surfaces are thin and talk to it exclusively
through a typed `chrome.runtime.sendMessage` API (`src/ui/messaging.ts` ⇄ `RuntimeMessage` union).

## Key flows & logic

### A. Sync pipeline (`SyncEngine.run`)
1. **Build a query.** Base matcher from preferences (`from:(chase.com)`) plus a time window.
   - *Initial import:* `newer_than:{30|90|365}d`.
   - *Incremental:* `after:{lastEmailEpochSec − 30 min}` — an **overlapping window** so emails that
     arrive slightly out of order, or during a missed tick, are still caught.
2. **List message ids** across pages (capped at `MAX_PAGES` for safety).
3. **Filter to unprocessed ids** using the repository's processed-id set.
4. **Process oldest-first** so notifications arrive in chronological order.
5. For each: fetch full message → parse → `repo.add(messageId, parsed, markSeen)`.
6. **Notify** only when: not initial import, notifications enabled, and `type === 'purchase'`.
7. Track the **newest email epoch** to advance the incremental window.

### B. Parsing (`ChaseEmailParser.parseChaseEmail`)
- **Sender gate first:** rejects anything whose `From` isn't in the trusted-sender list
  (supports whole-domain entries like `@chase.com`). This is the primary anti-phishing guard.
- **HTML → text:** strips tags, decodes entities, and normalizes whitespace; the HTML is never rendered.
- **Label-based extraction:** finds values by their labels (`Merchant`, `Amount`, `Account`, …)
  rather than relying on fixed positions, so minor template changes don't break it.
- **Money as integer cents** (`parseAmountToCents`) to avoid floating-point drift.
- **Type classification:** keyword heuristics → `refund` / `payment` / `purchase`.
- **Date:** parses several Chase formats (`Mon D, YYYY`, `MM/DD/YYYY`); falls back to the
  email's `internalDate` if none is found, so a transaction is never dateless.
- **Fingerprint:** deterministic hash of `type|card|cents|date|merchant` for dedup.
- Returns a discriminated result (`{ ok: true, transaction }` | `{ ok: false, reason }`); unrecognized
  mail is marked processed so it isn't retried forever.

### C. Deduplication (`TransactionRepository.add`)
- **Primary key = Gmail message id** → the same email can never create two records.
- **Secondary = content fingerprint** → a matching fingerprint on a *different* message id is
  **flagged but still stored**, because Chase legitimately sends identical-looking alerts
  (e.g., two $5.00 coffees). Dropping them would hide real spend.

### D. Auth lifecycle (`GmailClient`)
- Tokens come from `chrome.identity.getAuthToken`; Chrome caches and silently refreshes them.
- On HTTP **401**, the client drops the cached token and retries once with a fresh one.
- **Reconnect** (UI) revokes + clears the token to force an interactive re-grant — useful for
  picking up OAuth/scope changes — **without** wiping local history.
- Hard auth failures bubble up as `GmailAuthError`, flipping the UI to "disconnected".

### E. Notifications & sound
- Service workers can't play audio, so a short alert tone is generated with the Web Audio API in
  an **offscreen document** (no bundled binary asset). The action **badge** shows the unseen count;
  opening the popup/dashboard marks everything seen and clears it.

## Design trade-offs

- **Email alerts as the data source (not bank/Plaid APIs).** Simple, free, no credentials, fully
  local — at the cost of only capturing what Chase chooses to email. It's a *monitor*, not a
  reconciled ledger. Mitigation: enable all Chase alerts; the dashboard supports CSV export for
  statement cross-checks.
- **Polling via Alarms (not push).** Gmail push (Pub/Sub) would be instant but needs a server and
  more sensitive scopes — contradicting the no-backend, privacy-first goal. 60s polling is a
  deliberate latency/complexity trade.
- **Dedup keeps fingerprint duplicates.** Favors never hiding real spend over aggressively
  collapsing look-alikes; duplicates are surfaced as flags instead.
- **Label-based regex parsing (no LLM).** Deterministic, offline, testable, and dependency-free.
  Brittle to large template redesigns — bounded by a fixture suite and graceful rejection.
- **Storage split: IndexedDB for transactions, `chrome.storage` for prefs/state.** IndexedDB scales
  to large histories and supports the repository's lookups; `chrome.storage` is ideal for small,
  frequently-read config. A `TransactionStore` interface keeps this swappable and unit-testable.
- **`gmail.readonly` (restricted scope).** Can't modify mail (safer, and never touches read state),
  but personal use stays in OAuth "Testing" mode with a ~7-day re-auth unless the consent screen is
  published.
- **Everything through the service worker.** Single source of truth and one sync mutex, at the cost
  of all UI data flowing over message passing (kept trivial with the typed `api` wrapper).

---

## Security & privacy

- Requests **read-only** Gmail access; never Chase credentials.
- Never modifies, deletes, or marks Gmail messages as read.
- Stores data only in local IndexedDB / `chrome.storage`; nothing is transmitted to third parties.
- Never stores full card numbers (only the last 4 digits when present).
- Never logs OAuth tokens or email contents.
- Email HTML is treated as untrusted text and is **stripped**, never rendered or executed.
- The OAuth **client ID** in `manifest.json` is public by design (Chrome-extension clients have no secret); no secrets or tokens are committed.
- **Settings → Clear data** deletes all locally stored data.

## Known limitations

- This tracks transactions **for which Chase sends email alerts**, not the authoritative
  ledger. Enable Chase alerts for all purchases and reconcile with your statement CSV.
- Notifications are delayed while Chrome is closed or the computer is asleep.
- In OAuth "Testing" mode, the Gmail grant expires about every 7 days (use **Reconnect**, or
  publish the consent screen to remove the limit).

## Project scripts

| Command | Description |
| --- | --- |
| `npm run build` | Generate icons, type-check, and build to `dist/` |
| `npm run dev` | Rebuild `dist/` on change (reload the extension to pick up changes) |
| `npm test` | Run the Vitest unit suite |
| `npm run typecheck` | Type-check only (`tsc --noEmit`) |
