# MyAccount — Technical Architecture (Phase 5)

| | |
|---|---|
| **Status** | Draft v0.2 — TQ1–TQ5 accepted; sign-in helper and GitHub Pages added 2026-12-13 |
| **Last updated** | 2026-12-13 |
| **Depends on** | [PRD.md](PRD.md) v0.4 · [ACCOUNTING_DESIGN.md](ACCOUNTING_DESIGN.md) · [DATA_DESIGN.md](DATA_DESIGN.md) · [UX_DESIGN.md](UX_DESIGN.md) |
| **Next phase** | Phase 6 — Build (starts with the technical spikes in §11) |

---

## 1. Constraints that drive the design

| # | Constraint | Source |
|---|---|---|
| C1 | **RM0 running cost**: no paid server, no AI bill. One stateless sign-in helper on Cloudflare's free plan is allowed (PRD D-22) | PRD D-15, D-19, D-22 |
| C2 | **Phone-only setup in ~3 minutes** for a non-technical 50-year-old | PRD D-17 |
| C3 | Data lives only in the **Owner's Google Drive** | PRD D-18 |
| C4 | Multiple users with roles, enforced by **Google file sharing** | PRD §11 |
| C5 | Android Chrome and iPhone Safari, installed as a home-screen app (PWA) | PRD §12 |
| C6 | Data layer **swappable** for a server / hosted database later | PRD D-18 |

---

## 2. System overview

```
┌──────────────────────── Phone (PWA, static files) ────────────────────────┐
│  UI (React screens, 3 languages)                                           │
│      │                                                                     │
│  Domain: accounting engine (pure TypeScript, no I/O)                       │
│      entry types → journals · validation · numbering · reports             │
│      │                                                                     │
│  Repository interface  ──►  GoogleSheetsRepository   (MVP)                 │
│      │                      ServerRepository         (later, if ever)      │
│  Sync engine: local cache (IndexedDB) · outbox · staff-entry locking       │
│      │                                                                     │
│  Platform adapters: Google sign-in · Sheets · Drive · Picker ·             │
│                     Basic Scan (on-device) · Smart Scan (Gemini) ·         │
│                     PDF · Share (WhatsApp) · Camera                        │
└───────┬──────────────────────┬───────────────────────────┬────────────────┘
        │ sign-in only         │ user's own Google token    │ Owner's own key
  Sign-in helper         Google Sheets / Drive APIs    Gemini API
  (Cloudflare Worker,    (Owner's Drive files)         (Smart Scan only)
   free, stores nothing)
```

Static files are served from GitHub Pages. The only MyAccount-run code outside the phone is the sign-in helper (§4.2): it holds the Google client secret, exchanges and renews sign-ins, stores nothing and never sees business data.

---

## 3. Technology choices

| Area | Choice | Why |
|---|---|---|
| Language | **TypeScript** | Type safety for money and accounting rules |
| UI | **React** + **Vite** | Largest ecosystem; easy to hire for; fast builds |
| PWA | **vite-plugin-pwa** (Workbox) | Service worker, offline app shell, install prompt |
| Local storage | **IndexedDB** via Dexie | Cache of Sheet rows, outbox, drafts |
| Validation | **zod** schemas for every tab | Data from Sheets is untrusted (staff and the Owner can edit it by hand) |
| IDs | ULID | Time-sortable, created on the phone (DATA_DESIGN D3) |
| Money | Integer sen + a small `Money` helper | No floating-point errors |
| i18n | **i18next** (EN / BM / 中文 JSON files) | Plurals, interpolation, lazy loading |
| Charts | Hand-written SVG components | Few charts; no heavy library; matches the wireframes |
| Basic Scan | **Tesseract.js** (WebAssembly OCR, runs on the phone) + MyAccount's receipt parser | Free, offline, no key |
| Smart Scan | Gemini REST API behind a `ScanProvider` adapter | Owner's own free key; switchable provider |
| PDF | **pdf-lib**, with a subset Noto Sans / Noto Sans SC font loaded only when needed | Documents in all 3 languages, generated on the phone |
| Share | Web Share API (files) → WhatsApp / email | Native share sheet on Android and iOS |
| Hosting | **GitHub Pages** (public repo, free), auto-published by GitHub Actions on every push | Free, HTTPS, no account beyond GitHub; custom domain optional |
| Sign-in helper | **Cloudflare Worker** (free plan: 100,000 requests/day), plain JavaScript, auto-published by GitHub Actions | Keeps users signed in for months (§4.2) |
| CI | GitHub Actions | Lint, unit tests, end-to-end tests, deploy |
| Tests | Vitest, fast-check (property tests), Playwright, MSW (fake Google APIs) | §10 |

---

## 4. Google integration

### 4.1 One-time setup by the product owner (us, not end users)
Click-by-click guide: [setup/SETUP_GUIDE.md](setup/SETUP_GUIDE.md).

1. Create a Google Cloud project **with no billing account attached**, so going over a quota can only fail with an error, never cost money. (Google's page says it plans to start charging for quota overages later in 2026; confirm how that applies to projects with no billing account.)
2. Enable the Google Sheets API, Google Drive API and Google Picker API.
3. OAuth consent screen: External, production. Scopes: `openid`, `email`, `profile`, **`drive.file`** only.
   - `drive.file` is **non-sensitive** → the lighter verification process. The Sheets scope `spreadsheets` is **sensitive** and is not used.
   - Needs a homepage, privacy policy and terms on our (free) site.
4. Web OAuth client ID (authorised origin = the app's address). Its client secret goes only to the sign-in helper (Cloudflare secret, set from a GitHub secret).
6. Publish the app to **In production**: in Testing mode Google's refresh tokens expire after 7 days.
5. Browser API key for the Picker, restricted to the Picker API and the app's address.

### 4.2 Sign-in and staying signed in (D-22)
Other apps keep users signed in for months because their server holds a Google **refresh token**, which needs the app's client secret. A secret can't live in a public web app, so MyAccount uses a tiny **sign-in helper** (`worker/`).

| Step | What happens |
|---|---|
| First sign-in | Google Identity Services **code model** (popup). The phone receives a one-time code and sends it to the helper's `/exchange`. |
| Helper | Swaps the code (plus the client secret) at Google for an access token (~1 hour) and a refresh token. Returns the access token and the refresh token **sealed** (AES-GCM, key derived from the client secret) as an opaque `session`. |
| Phone | Keeps the access token **in memory only** and the sealed session in IndexedDB. |
| Renewal | Before the access token expires (or on a 401), the phone calls `/refresh` with the session and gets a new access token. **No pop-up, no tap.** |
| Sign out | `/revoke` cancels the refresh token at Google; the phone deletes the session and cache. |
| Signed out by Google | If the user removes access in their Google Account, or doesn't use the app for ~6 months, the helper answers `session_invalid` → the app shows "Sign in with Google" again. |

Properties of the helper:
- **Stateless**: no database, no logs of tokens; nothing to back up.
- **Locked to the app's address** (CORS allow-list); request size capped; Google's error details are never passed back.
- The phone never holds a raw refresh token; a copied session works only through the helper, and **changing the client secret signs everyone out** (emergency switch).
- Cost: each user uses about 10–30 helper calls a day, so the free 100,000/day covers thousands of active users.
- If the helper is down: the app falls back to the 1-hour sign-in (token model); users just sign in again more often.

### 4.3 Who can open which file (`drive.file`)
- Files the **Owner's app creates** are automatically accessible to the Owner's app.
- **Staff and Accountant** phones can open a shared file only after they **pick it once in the Google Picker**. Invite flow:
  1. Owner's app creates the staff member's Inbox and subfolder and shares them (Drive `permissions.create`, no Google email notification).
  2. The WhatsApp invite link carries the company ID and the IDs of the files to open (not secret: access still needs Google sharing).
  3. Staff signs in → the Picker opens **filtered to exactly those files** → they tap them and **Select**. One time only.
- **Spike S1** confirms the filtered Picker and uploads into the shared subfolder.

### 4.4 API usage and quotas
Sheets API limits: **300 read + 300 write requests per minute per project, 60 per minute per user**. A batch request counts as one request.

| Action | Requests (approx.) |
|---|---|
| Open app | Drive "what changed?" check for each file (one batch) + 1 Sheets batch read per changed file → typically 2–5 |
| Save an entry / document | **1 atomic write** (`spreadsheets.batchUpdate` with `appendCells` on all tabs at once: journal + lines + document + allocations) + 1 verifying read |
| Owner locks staff entries | 1 read per Inbox + 1 write to the Main Books + 1 write per Inbox |
| Reports | 0 (calculated from the local cache) |

- Per user: well under 60 a minute in normal use; the app throttles itself and backs off on HTTP 429.
- Per project: ~300 a minute supports many hundreds of active companies. As usage grows, request a free quota increase. At very large scale, revisit the architecture (a server, PRD D-18).

### 4.5 Writing safely
- **Atomic saves:** one `batchUpdate` per user action, so a journal can never be half-written.
- **Raw values only** (no formulas evaluated), so text like `=IMPORTXML(...)` typed into a field is stored as text.
- **Protected ranges** set at setup: warning-only on app tabs; Owner-only on `Company`, `Settings`, `Accounts`, Inbox `Meta` (DATA_DESIGN D8).
- **Schema check on read:** every row is validated with zod; a broken row is skipped and reported on Home ("1 row in your Sheet looks damaged — tap to repair").

---

## 5. Sync engine

| Part | Behaviour |
|---|---|
| **Local cache** | All rows this user can read, in IndexedDB. Screens and reports read only the cache, so they are instant. |
| **Change detection** | Drive file `modifiedTime` checked on app open, on pull-to-refresh, and every 60 s while the app is in the foreground. |
| **Incremental reads** | Append-only tabs: read only rows after the last cached row. Master tabs (Lists): re-read whole tabs if the file changed (small). |
| **Outbox** | Every save goes to an IndexedDB outbox first, then to Google. On failure it retries with back-off. Offline capture (D4, v1.1) is this same outbox. |
| **Numbering** | Next number computed from the cache of the user's *own* file, confirmed by the verifying read after the write (DATA_DESIGN §7). |
| **Locking staff entries** | Runs on the Owner's phone at app open (DATA_DESIGN §6). The Web Locks API stops two open tabs on one phone from running it at once; the idempotent ID check covers two phones. |
| **Live view** | Main Books + pending Inbox rows merged in memory (DATA_DESIGN §6.1). |
| **Multiple devices** | The same user on two phones simply sees each other's rows on the next change check. |

---

## 6. Accounting engine (domain layer)

- **Pure TypeScript, no network or storage**, so it can be fully unit-tested and reused by a server later.
- Modules:
  - `chartOfAccounts`: templates F&B / Home, 3 languages
  - `entryTypes`: E00–E17 rules → journal lines
  - `tax`: SST
  - `documents`: totals, rounding, conversions
  - `numbering`
  - `allocation`: payments to invoices and bills, oldest first
  - `reports`: P&L, BS, CF direct, aging, TB, GL
  - `health`: the A6 checks
- **Invariants enforced in code:** every journal balances; amounts are positive integers in sen; one of debit / credit per line; system accounts exist; void = exact reversal.
- The worked example in ACCOUNTING_DESIGN §8 is the **golden test**.

---

## 7. Scanning

### 7.1 Basic Scan (default, on the phone)
1. Camera / file → resize to ~1600 px, greyscale, contrast boost (canvas).
2. Tesseract.js with English + Malay data (Chinese data loaded only if the app language is 中文). Language files are cached by the service worker after first use.
3. Receipt parser: finds **TOTAL / JUMLAH / 合计** lines, dates in common Malaysian formats, and the supplier from the top lines. It then matches the supplier against `SupplierMemory` and `Contacts`.
4. Fields it is unsure about are marked yellow (UX U7). Target: **under 5 s on a mid-range Android phone** (spike S4).

### 7.2 Smart Scan (optional, Owner's own Gemini key)
- `ScanProvider` interface: `scan(image) → { fields, confidence }`. The Gemini implementation calls the REST API directly from the Owner's phone with a prompt that returns structured JSON (date, supplier, lines, tax, total, e-Invoice UIN).
- The key is read from `myaccount-private.json` in the Owner's Drive and cached on the phone, encrypted with the app PIN when a PIN is set.
- Setup tells the Owner to restrict the key to the Gemini API in Google AI Studio.
- **Spike S3:** confirm the Gemini endpoint accepts cross-origin requests from the app's address. If it does not, Smart Scan is deferred; Basic Scan still works.
- On error, rate limit (HTTP 429) or no network → fall back to Basic Scan.

---

## 8. Documents and sharing
- PDF built on the phone with pdf-lib: logo, company details, items, totals, notes, bank details; language per company setting.
- Chinese text needs a CJK font. A subset font is loaded **only** for 中文 documents (spike S5 checks its size).
- Saved to the Owner's attachments folder (or the staff member's own subfolder), then shared via the native share sheet (WhatsApp, email).
- Excel export: `.xlsx` built on the phone. Cells beginning with `=`, `+`, `-` or `@` are prefixed so spreadsheets don't run them as formulas.

---

## 9. Security and privacy

| Threat | Mitigation |
|---|---|
| Staff reading the Owner's books | Not shared on the Main Books; Google enforces it |
| Staff tampering with locked entries | Main Books copy wins; changes after locking are flagged (DATA_DESIGN §6) |
| Malicious text in shared Lists (XSS) | React escapes all text; no raw HTML rendering; strict Content Security Policy (only our own scripts plus Google's sign-in and Picker) |
| Formula injection in Sheets / Excel | Raw values on write; prefixed cells on export |
| Lost or shared phone | App PIN; Google access token in memory only; sign-in session sealed and usable only through the helper; Smart Scan key encrypted with the PIN; Owner can remove a user (un-share) instantly; user can remove MyAccount in their Google Account |
| Sign-in helper misused or secret leaked | Allow-list of the app's address; stateless; rotate the client secret in Google Cloud → all sessions stop working; Cloudflare token limited to Workers |
| Leaked Gemini key | Owner's own key, restricted to the Gemini API; removable in AI Studio |
| Third-party tracking | No analytics or crash-reporting services in MVP. "Send diagnostics" lets a user share an error log by WhatsApp or email when they choose to |
| PDPA | Privacy notice; MyAccount stores nothing; all data stays in the Owner's Drive |

---

## 10. Testing strategy

| Level | What | Tool |
|---|---|---|
| Accounting engine | Every entry type's journal; SST; rounding; allocation; numbering; all reports | Vitest |
| Golden test | ACCOUNTING_DESIGN §8 worked example reproduces TB 5,400 = 5,400, profit 1,880, cash 2,330, cash flow 1,630 / −1,500 / 2,200 | Vitest |
| Property tests | For thousands of random entry sequences: every journal balances; Balance Sheet always balances; Cash Flow closing = money accounts | fast-check |
| Data layer | Read / write / validate every tab against a fake Google API; corrupted rows; 429 and 401 handling; atomic saves | Vitest + MSW |
| Sync and locking | Interrupted locking (crash between steps), duplicate numbers on two devices, staff edits after locking | Vitest + MSW |
| End-to-end | The 5 key flows (UX F1–F5) in 3 languages on phone-sized screens | Playwright + MSW |
| Real Google | Before each release: setup, invite, staff sale, lock, reports with real test Google accounts | Manual checklist |
| Devices | Mid-range Android (Chrome), iPhone (Safari, home-screen mode) | Manual |
| Usability | 5 target users (incl. 50+, non-technical) do F1–F3 unaided | Moderated sessions |
| Accounting review | A Malaysian accountant checks reports from the golden test and a real month of data | Review |

---

## 11. Technical spikes (first week of Phase 6)

These prove the riskiest assumptions before building on them. Each has a fallback.

| # | Spike | Pass when | Fallback |
|---|---|---|---|
| S1 | Staff access via **filtered Google Picker**; staff upload into a shared subfolder | Staff opens Lists + own Inbox with one Picker selection; photo upload works | Staff photos stored in their own Drive and shared to the Owner |
| S2 | **First sign-in pop-up + helper renewal** in iPhone home-screen mode and Android | Sign-in works in both; renewal needs no tap | Redirect-mode sign-in with the helper receiving the code |
| S3 | **Gemini from the browser** (cross-origin call with the Owner's key) | Structured JSON returned for 10 sample receipts | Defer Smart Scan; Basic Scan only |
| S4 | **Basic Scan speed and accuracy** on a mid-range Android phone | ≤ 5 s; total found on ≥ 8 of 10 clear printed receipts | Ask the user to type the total; still attach the photo |
| S5 | **Chinese PDF** font size and rendering | 中文 invoice under ~1 MB extra download, renders on both platforms | Bilingual PDF with an English item description |
| S6 | **Atomic multi-tab save** via `batchUpdate` + `appendCells`, and the verifying read | All-or-nothing on forced failures | Write journal last, with a "complete" flag |

---

## 12. Code structure

```
app/
  src/
    domain/        accounting engine (pure TS) + tests
    data/          tab schemas (zod), GoogleSheetsRepository, cache, outbox
    sync/          change detection, incremental reads, locking
    platform/      google-auth, sheets, drive, picker, scan-basic, scan-gemini, pdf, share
    ui/            screens (tabs, setup, entry, documents, reports), components (TabBar, charts)
    i18n/          en.json, ms.json, zh.json
  e2e/             Playwright tests + fake Google API
  (app/ is created in M1)
worker/            sign-in helper (Cloudflare Worker) + tests
site/              website: home, privacy policy, terms (later: the built app)
.github/workflows/ auto-publish website and helper
docs/              PRD, design documents, setup/SETUP_GUIDE.md
```

---

## 13. Build plan (Phase 6 milestones)

| # | Milestone | Content | Done when |
|---|---|---|---|
| M0 | Spikes | §11 | All pass or fallback chosen |
| M1 | Foundation | PWA shell, glass tab bar, i18n, Google sign-in, setup wizard creates the files | Uncle-test: setup on a phone in ≤ 3 min |
| M2 | Entries | Accounting engine, entry types, Money tab, Check-the-details screen, Basic Scan, attachments | Golden test passes; scan-to-save < 30 s |
| M3 | Sales documents | Products, customers, CS / INV / DO / OR, numbering, PDF, WhatsApp share, payments | Invoice → payment → "who owes me" correct |
| M4 | Reports | Home charts, Simple + Professional reports, ledger drill-down, PDF / Excel export | Accountant review of the golden month |
| M5 | Multi-user | Invite, Picker, Inboxes, Lists, locking, live view, staff home | Two-phone test: staff sale visible to Owner immediately |
| M6 | Extras | Smart Scan, SST, e-Invoice-ready fields, health checks, PIN | — |
| M7 | Launch readiness | Usability sessions, fixes, Google verification, privacy policy, accountant sign-off | Public release |

---

## 14. What the product owner needs to provide

| Item | When | Cost |
|---|---|---|
| Follow [setup/SETUP_GUIDE.md](setup/SETUP_GUIDE.md) (~30 min): GitHub Pages switch, Google Cloud project, free Cloudflare account, codes into GitHub | Before M0 | Free |
| Optional custom domain (e.g. myaccount.my) | Before Google verification | ~RM50 / year |
| A Malaysian accountant for the reviews (ACCOUNTING_DESIGN §10, M4) | M2–M4 | — |
| 5 target users for usability sessions | M1 and M7 | — |
| Native speakers to review Bahasa Melayu and 中文 wording | M2–M7 | — |

---

## 15. Decisions (accepted 2026-12-13)

| # | Question | Proposal |
|---|---|---|
| TQ1 | Stack: TypeScript + React + Vite PWA | **Accepted** |
| TQ2 | Hosting: ~~Cloudflare Pages~~ **GitHub Pages**, plus the Cloudflare sign-in helper | **Accepted (changed)** |
| TQ3 | Google Cloud project with **no billing account** (quota overruns fail instead of costing money) | **Accepted** ||
| TQ4 | Start Phase 6 with the six spikes before building features | **Accepted** ||
| TQ5 | No analytics / crash reporting in MVP (privacy and zero cost); user-initiated "Send diagnostics" only | **Accepted** ||

---

## Sources (checked 2026-12-13)

- [Using OAuth 2.0 to access Google APIs — refresh token expiration](https://developers.google.com/identity/protocols/oauth2#expiration): refresh tokens; 7-day expiry in Testing mode; ~6 months unused.
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/): free plan 100,000 requests/day.

- [Choose Google Drive API scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth): `drive.file` is non-sensitive; per-file access via the Picker.
- [Choose Google Sheets API scopes](https://developers.google.com/workspace/sheets/api/scopes): `spreadsheets` is sensitive.
- [Google Picker overview](https://developers.google.com/workspace/drive/picker/guides/overview-desktop)
- [Authorizing for Web — Google Identity](https://developers.google.com/identity/oauth2/web/guides/overview): no automatic token refresh in the browser.
- [Token types — Google Cloud](https://cloud.google.com/docs/authentication/token-types): access tokens last 1 hour.
- [Sheets API usage limits](https://developers.google.com/sheets/api/limits): 300 / min per project, 60 / min per user; planned overage charges.
- [Using Gemini API keys](https://ai.google.dev/gemini-api/docs/api-key): browser JavaScript passes the key explicitly.
- [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits.md.txt): limits per project, shown in AI Studio.
