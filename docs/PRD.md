# MyAccount — Product Requirements Document (PRD)

| | |
|---|---|
| **Status** | Draft v0.2 — Phase 1 (Scope & PRD) |
| **Last updated** | 2026-12-11 |
| **Market** | Malaysia |
| **Next phase** | Phase 2 — Accounting design (chart of accounts, entry rules, tax rules, report logic) |

---

## 1. Product overview

**MyAccount** is a simple, mobile-first accounting app (PWA) for **new Malaysian business owners who are not trained in accounting**, starting with **F&B businesses** and **home-based solopreneurs**.

Users record what happened in their business in plain language ("I sold food, customer paid cash", "I bought ingredients"). MyAccount turns that into proper double-entry bookkeeping behind the scenes, issues sales documents (invoice, cash sale, delivery order, etc.) and produces the standard financial reports (Profit & Loss, Balance Sheet, Cash Flow).

Data is stored in the **user's own Google Sheet**, which makes setup simple, keeps the data owned by the user, and lets them share it with an accountant.

### 1.1 Goals
1. A non-accountant can set up the books and record their first transaction in **under 10 minutes**.
2. Recording an expense from a receipt photo takes **under 30 seconds** (AI pre-fill + confirm).
3. The books are **always correct by construction**: every entry balances, and nothing can be silently deleted.
4. Reports are **understandable** to a beginner, yet **acceptable to an accountant** (standard structure, account codes, trial balance).

### 1.2 Non-goals (for MVP)
- Payroll, EPF/SOCSO/EIS calculation
- Stock quantity / inventory costing
- Bank feed integration
- Multi-currency
- Full tax filing (Form B / Form C)

---

## 2. Decisions log

| # | Topic | Decision | Date |
|---|---|---|---|
| D-01 | Platform | PWA, mobile-first, installable | 2026-12-11 |
| D-02 | Database | Google Sheets (user-owned). Sheet ID visible/editable in Settings | 2026-12-11 |
| D-03 | Country | Malaysia. **e-Invoice (LHDN MyInvois) on/off toggle in Settings** | 2026-12-11 |
| D-04 | Currency | Single currency: **RM (MYR)** | 2026-12-11 |
| D-05 | Language | **3 languages, switchable in Settings**: English, Bahasa Melayu, 中文 | 2026-12-11 |
| D-06 | Users | **Multiple users per company**, with roles | 2026-12-11 |
| D-07 | AI provider | The free option with the most generous quota → **Google Gemini API (free tier, Flash-class model)**, behind a provider adapter so it can be switched later | 2026-12-11 |
| D-08 | First target segments | **F&B** and **home-based solopreneur** → two chart-of-accounts templates | 2026-12-11 |
| D-09 | Entry wording (A1) | Plain language allowed, but **must not create wrong accounting concepts** (see §6) | 2026-12-11 |
| D-10 | Document numbering | `PREFIX-YYMM-####`, e.g. `INV-2612-0001` (see §8) | 2026-12-11 |
| D-11 | Recommended features | All other recommendations approved with the proposed phasing (see §3) | 2026-12-11 |
| D-12 | App name | **MyAccount** | 2026-12-11 |
| D-13 | Open questions Q1–Q7 | Proposed defaults accepted (see §14) | 2026-12-11 |
| D-14 | Role permissions | Owner / Staff / Accountant-Viewer permissions approved as in §11 | 2026-12-11 |
| D-15 | Secrets & data access | **Only the Owner holds the Google Sheet and the API keys.** Other roles reach the data only through the app, never through Google. Achieved with a **Google Apps Script companion** that runs as the Owner (see §11) | 2026-12-11 |
| D-16 | Login for Staff / Accountant | **App-managed accounts** (username + password, created by the Owner). No Google account needed | 2026-12-11 |

---

## 3. Release scope

Legend: **MVP** = first release · **v1.1** = next release after MVP · **Later** = backlog

### 3.1 Core requirements (from product owner)

| ID | Requirement | Release |
|---|---|---|
| R1 | PWA, installable, mobile-first | MVP |
| R2 | Google Sheets as database (Owner's Google account), reached through an Apps Script companion; Sheet ID shown to the Owner in Settings | MVP |
| R3 | 5 fixed bottom tabs (WhatsApp-style) | MVP |
| R4 | Photo / file upload → AI pre-fills entry; user's own AI API key in Settings | MVP |
| R5 | Automatic double entry, suggested accounts, chart-of-accounts template with codes | MVP |
| R6 | P&L, Balance Sheet, Cash Flow — view and export | MVP |
| R7 | Issue sales documents (Invoice, DO, Cash Sale, etc.) | MVP |
| R8 | Malaysia e-Invoice toggle | MVP (e-Invoice-ready data) / Later (direct submission) — see §10 |
| R9 | 3 languages | MVP |
| R10 | Multiple users per company | MVP (basic roles) — see §11 |

### 3.2 Approved recommendations

**A. Making accounting invisible**

| ID | Feature | Release |
|---|---|---|
| A1 | Plain-language entry types → automatic double entry (wording rules in §6) | MVP |
| A2 | Setup wizard (business info, structure, financial year, industry template, opening balances) | MVP |
| A3 | Industry chart-of-accounts templates: F&B, Home-based solopreneur | MVP (2 templates); more Later |
| A4 | Advanced mode: manual journal entry (hidden behind toggle) | MVP |
| A5 | "Explain my numbers" — AI explains reports in plain words | v1.1 |
| A6 | Health checks: trial balance check, alerts (negative bank, overdue invoices) | MVP (basic) |

**B. Sales, customers & documents**

| ID | Feature | Release |
|---|---|---|
| B1 | Customer & supplier list | MVP |
| B2 | Documents: Invoice, Cash Sale, Delivery Order, Receipt; one-tap conversion between them | MVP |
| B2b | Quotation, Credit Note | v1.1 |
| B3 | Auto numbering `PREFIX-YYMM-####`; company logo/letterhead on PDF | MVP |
| B4 | Share PDF via WhatsApp / email (phone share sheet) | MVP |
| B5 | Who owes me / who I owe; partial payments; basic aging | MVP |
| B6 | Payment reminder (WhatsApp message template) | v1.1 |
| B7 | Products / services list (name, default price, account, tax) — **no stock quantity** | MVP |
| B8 | Inventory / stock tracking | Later |

**C. AI capture**

| ID | Feature | Release |
|---|---|---|
| C1 | Extract date, supplier, amounts, tax, line items from photo/PDF | MVP |
| C2 | Suggest entry type and account | MVP |
| C2b | Learn from user's past choices for the same supplier | v1.1 |
| C3 | Duplicate receipt warning | MVP |
| C4 | Save original file to user's Google Drive, linked to the entry | MVP |
| C5 | Additional AI providers (Claude, OpenAI, …) selectable in Settings | Later |
| C6 | Bulk upload with review queue | v1.1 |

**D. Trust, safety & data**

| ID | Feature | Release |
|---|---|---|
| D1 | No hard delete — void / reverse with audit trail | MVP |
| D2 | Period lock | v1.1 |
| D3 | App PIN lock (biometric where supported: v1.1) | MVP |
| D4 | Offline capture & later sync | v1.1 |
| D5 | Export reports to PDF / Excel; share view-only access with accountant | MVP |
| D6 | Recurring entries (rent, subscriptions) | v1.1 |
| D7 | Multiple cash / bank / e-wallet accounts, transfers between them | MVP |
| D8 | Bank statement import & reconciliation | Later |
| D9 | Multi-currency | Later |
| D10 | Multiple companies per user | Later |

---

## 4. Users & personas

| Persona | Description | Key needs |
|---|---|---|
| **Aisyah — home baker** (solopreneur) | Sells cakes via WhatsApp/Instagram, mixes personal & business money, uses DuitNow/TnG eWallet | Separate business vs personal, know real profit, send professional invoices |
| **Mr. Tan — small café owner** (F&B) | 1 outlet, 3 staff, cash + QR payments daily, buys ingredients daily from many suppliers | Fast receipt capture, daily sales recording, food cost visibility, staff can record purchases |
| **Accountant / tax agent** (secondary) | Does year-end and tax filing for the owner | View-only access, trial balance, general ledger, export to Excel |

---

## 5. Navigation & screens

### 5.1 Bottom tabs (always visible)

| Tab | Contents |
|---|---|
| 🏠 **Home** | Dashboard: total cash & bank balance, this month's sales / expenses / profit, who owes me, who I owe, alerts, recent activity |
| 💰 **Money** | All transactions (search, filter by date / type / account / contact), entry detail, void / reverse |
| 📄 **Sales** | Documents (Invoice, Cash Sale, DO, Receipt), customers, products & services |
| 📊 **Reports** | P&L, Balance Sheet, Cash Flow, Who owes me (AR aging), Who I owe (AP aging), SST summary (if enabled); Advanced: Trial Balance, General Ledger, Journal |
| ⚙️ **More** | Settings, chart of accounts, suppliers, users & roles, help & glossary |

### 5.2 Floating "+" button (on every tab)
- 📷 Scan receipt / bill
- 📎 Upload file (image / PDF)
- 🧾 New sale
- 💸 New expense
- ➕ Other entry (full list of entry types, §6)

### 5.3 Settings (in More tab)
- **Connection** (all roles): company connection link (the Apps Script web-app URL), signed-in user, log out
- **Google** (Owner only): Sheet ID and link, Drive folder for attachments, companion script version
- **AI** (Owner only): provider (Gemini for MVP), API key — write-only, shown masked (`••••1234`), test connection
- **Company:** name, business structure, SSM registration no., address, phone, email, logo, financial year start
- **Tax:** SST registered on/off, SST registration no., rate(s)
- **e-Invoice:** on/off, TIN, MSIC code, business activity description (see §10)
- **Documents:** prefixes, payment terms, bank details for invoice footer, notes / terms & conditions
- **Language:** English / Bahasa Melayu / 中文
- **Security:** app PIN
- **Users & roles** (Owner only)
- **Advanced mode** on/off

---

## 6. Plain-language entry types (A1)

### 6.1 Wording rules (D-09)
1. **Never use a generic "Money In / Money Out" as the category itself.** Money received is not always income (e.g. a loan or the owner's own money), and money paid is not always an expense (e.g. buying equipment, repaying a loan, the owner taking money). Grouping headers may say "Money received" / "Money paid", but every option underneath names **what actually happened**.
2. Every entry type shows the **proper accounting term in small text** next to the plain wording, so users gradually learn the real terms. Example: *"Owner took money out for personal use · Drawings"*.
3. Every entry type shows an **"Is this income / expense?" badge** — e.g. *"Not income — doesn't increase profit"* for a loan received.
4. Before saving, show a **plain-language effect preview**, e.g. *"Sales +RM100 (profit goes up) · Cash +RM100"*. In Advanced mode, also show the debit / credit lines.
5. Business vs personal is explicit: payments for personal use are **never** recorded as expenses.
6. All wording is reviewed in all 3 languages by someone with accounting knowledge before release.

### 6.2 MVP entry types
Account names below are indicative; final codes are defined in Phase 2.

| Group | Plain wording (EN) | Accounting term | Affects profit? | Double entry (Dr / Cr) |
|---|---|---|---|---|
| Sales | Sale — customer paid now | Cash sale | Yes, income | Dr Cash/Bank · Cr Sales (+ Cr SST Payable) |
| Sales | Sale — customer pays later | Credit sale (Invoice) | Yes, income | Dr Trade Receivables · Cr Sales (+ Cr SST Payable) |
| Sales | Customer paid an invoice | Receipt from debtor | No | Dr Cash/Bank · Cr Trade Receivables |
| Sales | Other income (e.g. bank interest, rebate) | Other income | Yes, income | Dr Cash/Bank · Cr Other Income |
| Purchases | Bought ingredients / goods to sell | Purchases (cost of sales) | Yes, cost | Dr Purchases · Cr Cash/Bank *or* Trade Payables |
| Purchases | Paid a business expense | Expense | Yes, expense | Dr Expense account · Cr Cash/Bank |
| Purchases | Received a bill — pay later | Credit purchase / accrued bill | Yes, cost or expense | Dr Expense/Purchases · Cr Trade Payables |
| Purchases | Paid a supplier's bill | Payment to creditor | No | Dr Trade Payables · Cr Cash/Bank |
| Purchases | Bought equipment / long-term item (> threshold) | Fixed asset | Not immediately (depreciated over years) | Dr Fixed Asset · Cr Cash/Bank |
| Owner | Owner put money into the business | Capital contribution | No | Dr Cash/Bank · Cr Capital |
| Owner | Owner paid a business cost with personal money | Capital contribution (in kind) | Yes, expense | Dr Expense · Cr Capital |
| Owner | Owner took money out for personal use | Drawings | No | Dr Drawings · Cr Cash/Bank |
| Financing | Received a loan | Loan | No | Dr Cash/Bank · Cr Loan |
| Financing | Repaid a loan | Loan repayment (+ interest) | Interest part only | Dr Loan + Dr Interest Expense · Cr Cash/Bank |
| Transfer | Moved money between my accounts | Transfer | No | Dr Account B · Cr Account A |
| Advanced | Manual journal entry | Journal | Depends | User-defined, must balance |

Note: equity wording depends on business structure. For a **Sdn Bhd**, "Owner" entries become **director** entries (Amount due to/from director, share capital) — handled in Phase 2.

v1.1 candidates: Customer deposit / advance received, refund to customer (Credit Note), depreciation (automatic), prepayments.

---

## 7. AI capture (R4, C1–C4)

**Flow:** Snap/upload → the app sends the file to the companion script, which calls the AI with the Owner's key (the key never reaches users' phones) → AI extracts fields → app proposes entry type + account → user reviews (low-confidence fields highlighted) → save → original file stored in Drive and linked.

**Extracted fields:** document type (receipt / bill / invoice), supplier name, date, document number, line items, subtotal, SST / service tax, total, payment method (if visible).

**Rules:**
- AI **never saves automatically**; the user always confirms.
- Account suggestion priority: (1) previous choice for the same supplier (v1.1), (2) AI suggestion constrained to the company's existing chart of accounts, (3) a sensible default.
- Duplicate warning when supplier + date + total match an existing entry.
- Files: JPG, PNG, HEIC (converted), PDF. Images are compressed client-side before upload.

**Gemini free tier caveats (to accept knowingly):**
- Free-tier quotas and terms are set by Google and can change. The app must handle quota errors gracefully ("AI limit reached, please enter manually or try later").
- On Google's free tier, submitted content may be used by Google to improve its products. Receipts can contain customer/supplier personal data. **Show a one-time notice in Settings**, and allow switching to a paid key later with no code change (provider adapter).

---

## 8. Sales documents (R7, B2–B4)

### 8.1 Document types & numbering

Format: **`PREFIX-YYMM-####`** — e.g. `INV-2612-0001` = first invoice of December 2026.

| Document | Prefix | Release | Accounting effect |
|---|---|---|---|
| Quotation | `QT` | v1.1 | None |
| Delivery Order | `DO` | MVP | None (no stock tracking in MVP) |
| Invoice | `INV` | MVP | Credit sale |
| Cash Sale | `CS` | MVP | Cash sale |
| Official Receipt | `OR` | MVP | Customer paid an invoice |
| Credit Note | `CN` | v1.1 | Reverses a sale |

Rules:
- Prefixes editable in Settings; the `YYMM-####` part is fixed.
- The running number **restarts at 0001 every month, per document type**.
- `YYMM` uses the **document date**, not the creation date.
- Numbers are never reused. A voided document keeps its number and shows **VOID**.
- Conversion: DO → Invoice, Invoice → Receipt (MVP); Quotation → DO / Invoice (v1.1).

### 8.2 Document content
Company logo, name, SSM no., address, SST no. (if registered), TIN (if e-Invoice on); customer details; line items (description, qty, unit price, discount, tax, amount); subtotal, SST, total; payment terms and due date; bank details; notes / T&C; e-Invoice QR code (when direct submission is available — Later).

### 8.3 Output
PDF generated on device → share via phone share sheet (WhatsApp, email, etc.) and saved to Drive.

---

## 9. Reports (R6)

| Report | Release | Notes |
|---|---|---|
| Profit & Loss | MVP | Sales − Cost of sales = Gross profit; − Expenses = Net profit. Date range filter |
| Balance Sheet | MVP | As at a date; assets = liabilities + equity check shown |
| Cash Flow | MVP | Direct method (cash received / paid by category), grouped into operating / investing / financing using entry types |
| Who owes me (AR aging) | MVP | Current, 1–30, 31–60, 61–90, 90+ days |
| Who I owe (AP aging) | MVP | Same buckets |
| SST summary | MVP (if SST enabled) | Output tax per period for SST-02 preparation |
| Trial Balance, General Ledger, Journal | MVP (Advanced) | For accountants |
| Period comparison (this vs last month/year) | v1.1 | |
| "Explain my numbers" (AI) | v1.1 | |

Each beginner-facing report has a **"What does this mean?"** help line per section. Export: PDF and Excel (MVP).

---

## 10. Malaysia e-Invoice (R8)

**Toggle in Settings (default OFF).** When ON:

**MVP — "e-Invoice ready":**
- Collect required fields: company TIN, SSM/BRN, SST no., MSIC code, business activity description; customer TIN, ID/BRN, address, contact.
- Validate those fields before a document can be issued.
- Line-item classification codes.
- Support for **consolidated e-Invoice** of B2C sales (summary for the period), which the user submits through the **MyInvois portal** themselves.

**Later — direct submission:**
- Submit, cancel, and retrieve validation status and QR code through the MyInvois API.
- This requires LHDN API credentials per taxpayer and document signing, and **cannot run safely from the browser alone**. It needs a server-side component — possibly the same Apps Script companion (§11), to be confirmed in Phase 5.

**To verify in Phase 2:** the current LHDN implementation timeline, the exemption threshold for small businesses, and the consolidation rules. These have changed several times, so we'll check the official LHDN guidelines rather than assume.

---

## 11. Multiple users, roles & security (R10, D-14 – D-16)

### 11.1 Roles (approved)

| Role | Can do |
|---|---|
| **Owner** (superuser) | Everything, including settings, Google connection, API keys, users, void / reverse, period lock |
| **Staff** | Create entries and sales documents, scan receipts; cannot see reports, dashboard figures or settings, cannot void |
| **Accountant / Viewer** | View all records and reports, export; cannot change anything |

### 11.2 Architecture: Apps Script companion

```
 Phones (PWA, any role)                Owner's Google account
 ┌──────────────┐   HTTPS + session    ┌──────────────────────────────┐
 │  MyAccount   │ ───────────────────► │ Apps Script web app          │
 │  (no keys,   │ ◄─────────────────── │  - login, roles, permissions │
 │  no Google   │                      │  - number lock               │
 │  access)     │                      │  - Gemini call (key here)    │
 └──────────────┘                      │        │            │        │
                                       │   Google Sheet   Drive folder│
                                       └──────────────────────────────┘
```

- The Owner's Google Sheet contains a **bound Apps Script**, deployed as a web app that **runs as the Owner**.
- The PWA talks **only** to that web app. Staff and Accountants are **never shared on the Sheet or Drive**, so they cannot open or edit the data outside the app.
- **Every permission check happens in the script, not on the phone**, so a modified app cannot bypass roles.
- **Secrets** (AI API key, session-signing secret) are stored in the script's private Script Properties. They are set only through Owner-only screens, are write-only (never sent back to any phone), and are never written in the Sheet.
- **The PWA needs no Google sign-in and no Google API key at all.** This also removes the Google app-verification problem.
- **Document numbering** uses the script's lock, so two users issuing at the same moment always get different numbers.

### 11.3 Login
- **Owner:** creates the Owner account during setup. Being the Google account owner, they can also reset any password from a "MyAccount" menu inside the Sheet (recovery path).
- **Staff / Accountant:** username + password created by the Owner in the app; no Google account needed. Owner can reset passwords and disable users instantly.
- Passwords are stored salted and hashed, never in plain text. Failed logins are rate-limited. Sessions expire (e.g. 30 days on a trusted phone) and are revoked when a user is disabled.
- The app PIN (D3) is an extra lock on the phone itself.
- Optional: the Owner may still give an accountant read-only access to the Sheet directly for year-end work.
- Every record stores **created by / created at / last changed by / changed at**.

### 11.4 Setup flow (Owner, once)
1. Open the MyAccount template link → **Make a copy** (Sheet + script land in the Owner's Google Drive).
2. Click **Deploy** in the Sheet's MyAccount menu (one Google permission prompt, approved by the Owner).
3. Copy the connection link into the PWA → create the Owner login → setup wizard (A2).
4. Invite staff: the Owner creates their logins and shares the connection link (or a QR code).

### 11.5 Trade-offs (accepted)
| Trade-off | Mitigation |
|---|---|
| Each request takes ~1–3 s (Apps Script response time) | Cache data on the phone, batch writes, optimistic UI |
| Apps Script has daily quotas and run-time limits per Google account | Ample for a small business; quota errors handled gracefully |
| The web app URL is reachable by anyone who has it | Every call except login requires a valid session token; rate limiting |
| Script updates: each Owner has their own copy | App checks the script version and guides the Owner through updating (Phase 5 to decide: library vs. re-copy) |

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Devices | Android Chrome & iOS Safari (latest 2 versions); desktop Chrome/Edge usable |
| Performance | Dashboard loads in < 3 s for a company with 5,000 entries |
| Scale (MVP target) | Up to ~20,000 journal lines per company, up to 5 users |
| Data ownership | All business data stays in the Owner's Google Sheet / Drive; no MyAccount-hosted server in MVP |
| Google permissions | Only the Owner grants Google permissions (to their own copy of the script); the PWA requests none |
| Secrets | AI API key and signing secret held only in the script's Script Properties; never on phones, never in the Sheet; Owner-only and write-only |
| Integrity | Every saved entry balances (Dr = Cr); no hard delete; Sheet data tabs protected from casual editing |
| Language | All UI text translatable (EN / BM / 中文); numbers & dates in Malaysian format; currency RM with 2 decimals |
| Accessibility | Large tap targets, readable font sizes, works one-handed |

---

## 13. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Google Sheets is slow / rate-limited for large data | Slow app | Cache on device, batch writes, design data layer to swap to a real database later |
| Owner edits the Sheet directly and breaks the books | Wrong reports | Only the Owner has Sheet access; protected ranges, validation, "repair" warning |
| Multi-user race conditions (numbering) | Duplicate document numbers | Script lock (§11.2) |
| Apps Script quotas / latency | Slow or failed requests | §11.5 |
| Gemini free-tier quota or terms change | AI capture stops | Graceful fallback to manual entry; provider adapter |
| e-Invoice rules change | Non-compliance | Toggle + verify rules each phase; direct submission deferred |
| Plain-language wording misleads users | Wrong books | §6 wording rules; accountant review of all 3 languages |

---

## 14. Answered questions

All proposed defaults accepted on 2026-12-11 (D-13).

| # | Question | Answer |
|---|---|---|
| Q1 | Business structures supported | Sole proprietor + Sdn Bhd |
| Q2 | Running number restarts every month? | Yes, per document type |
| Q3 | Who holds the AI API key? | One company key, set by the Owner only, held by the Apps Script companion (superseded by D-15) |
| Q4 | Document print language | Separate company setting |
| Q5 | 中文 | Simplified Chinese |
| Q6 | Can Staff see dashboard figures? | No; Staff see only their own recent entries |
| Q7 | Fixed-asset threshold | RM 1,000, editable |

## 15. Next steps

1. **Phase 2 — Accounting design:** full chart of accounts for both templates (codes and names in 3 languages), final entry-type rules, SST handling, report formulas, and verification of the current e-Invoice rules.
2. **Phase 3 — Data design:** Google Sheet tabs and columns.
3. **Phase 4 — UX:** wireframes for the key flows.
4. **Phase 5 — Architecture:** tech stack, Apps Script API design, session security, AI adapter, script update mechanism, e-Invoice submission plan.
