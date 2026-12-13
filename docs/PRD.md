# MyAccount — Product Requirements Document (PRD)

| | |
|---|---|
| **Status** | v0.4 — Phase 1 complete (scope agreed) |
| **Last updated** | 2026-12-11 |
| **Market** | Malaysia |
| **Next phase** | Phase 6 — Build. Done: Phase 2 [ACCOUNTING_DESIGN.md](ACCOUNTING_DESIGN.md), Phase 3 [DATA_DESIGN.md](DATA_DESIGN.md), Phase 4 [UX_DESIGN.md](UX_DESIGN.md), Phase 5 [ARCHITECTURE.md](ARCHITECTURE.md) |

---

## 1. Product overview

**MyAccount** is a simple, mobile-first accounting app (PWA) for **new Malaysian business owners who are not trained in accounting**, starting with **F&B businesses** and **home-based solopreneurs**.

Users record what happened in their business in plain language ("I sold food, customer paid cash", "I bought ingredients"). MyAccount turns that into proper double-entry bookkeeping behind the scenes, issues sales documents (invoice, cash sale, delivery order, etc.) and produces the standard financial reports (Profit & Loss, Balance Sheet, Cash Flow).

Data is stored in the **owner's own Google Sheet**, created automatically in their Google Drive. The data stays owned by the user, and they can share it with an accountant. Setup must be possible **on a phone only, by someone who is not tech-savvy** (our test user: a 50-year-old uncle with no computer). MyAccount must also **cost nothing to run**: no server and no AI bill for us.

### 1.1 Goals
1. A non-accountant can set up the app **on a phone alone in about 3 minutes** (no computer, no copy-paste, no API keys) and record their first transaction within **10 minutes**.
2. Recording an expense from a receipt photo takes **under 30 seconds** (scan pre-fill + confirm).
3. The books are **always correct by construction**: every entry balances, and nothing can be silently deleted.
4. Reports are **understandable** to a beginner, yet **acceptable to an accountant** (standard structure, account codes, trial balance).
5. **Zero running cost** for MyAccount: static hosting only, no server, no AI bill.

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
| D-07 | AI provider | **Google Gemini (Flash-class model)** for Smart Scan, behind a provider adapter so it can be switched later. Cost model: see D-19 | 2026-12-11 |
| D-08 | First target segments | **F&B** and **home-based solopreneur** → two chart-of-accounts templates | 2026-12-11 |
| D-09 | Entry wording (A1) | Plain language allowed, but **must not create wrong accounting concepts** (see §6) | 2026-12-11 |
| D-10 | Document numbering | `PREFIX-YYMM-####`, e.g. `INV-2612-0001` (see §8) | 2026-12-11 |
| D-11 | Recommended features | All other recommendations approved with the proposed phasing (see §3) | 2026-12-11 |
| D-12 | App name | **MyAccount** | 2026-12-11 |
| D-13 | Open questions Q1–Q7 | Proposed defaults accepted (see §14) | 2026-12-11 |
| D-14 | Role permissions | Owner / Staff / Accountant-Viewer permissions approved as in §11 | 2026-12-11 |
| D-15 | Architecture | **Zero-cost, no server (§11).** The PWA is a static website; each phone talks to Google directly. *Supersedes the Apps Script idea (too hard to set up from a phone) and the MyAccount server idea (running cost)* | 2026-12-11 |
| D-16 | Login | Everyone signs in with **Google**. The Owner invites Staff / Accountant via a WhatsApp link. Staff never get access to the Main Books | 2026-12-11 |
| D-17 | Setup | Phone-only, ~3 minutes, no copy-paste (§11.5) | 2026-12-11 |
| D-18 | Data layout | **Main Books** (Owner only) + one **Staff Inbox** per staff member + a shared **Lists** file. Reports read all of them live; staff entries are **locked** into the Main Books when the Owner's app next opens. Data layer swappable so a server / hosted database can be added later | 2026-12-11 |
| D-19 | Scanning & AI cost | **Basic Scan** (on-device text reading, free, no key) by default. **Smart Scan** (Gemini) optional, using the Owner's own free key, stored in the Owner's private settings file in Drive. MyAccount pays nothing | 2026-12-11 |
| D-20 | Document numbering per person | Each person has a fixed slice of each month's numbers: Owner `0001–0999`, Staff 1 `1001–1999` … Staff 9 `9001–9999` (§8.1) | 2026-12-11 |
| D-21 | Secrets location | The Owner's secrets (own AI key) live in a **private settings file in the Owner's Drive**, never shared and never in the Main Books | 2026-12-11 |
| D-22 | Staying signed in | A **stateless sign-in helper on Cloudflare's free plan** holds the Google client secret so users stay signed in for months. It stores nothing and never sees business data. *Relaxes D-15: still RM0, still no database or paid server* | 2026-12-13 |
| D-23 | Hosting and setup | Website and app on **GitHub Pages**; GitHub Actions publish the site and the helper automatically. The product owner's one-time setup is [setup/SETUP_GUIDE.md](setup/SETUP_GUIDE.md). Architecture decisions TQ1–TQ5 accepted ([ARCHITECTURE.md](ARCHITECTURE.md) §15) | 2026-12-13 |

---

## 3. Release scope

Legend: **MVP** = first release · **v1.1** = next release after MVP · **Later** = backlog

### 3.1 Core requirements (from product owner)

| ID | Requirement | Release |
|---|---|---|
| R1 | PWA, installable, mobile-first | MVP |
| R2 | Google Sheets as database (Owner's Google Drive), created automatically by the app; Sheet link shown to the Owner in Settings | MVP |
| R3 | 5 fixed bottom tabs (WhatsApp-style) | MVP |
| R4 | Photo / file upload → scan pre-fills entry. Basic Scan by default; Smart Scan with the Owner's own key (D-19) | MVP |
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
| C0 | Basic Scan: on-device text reading (total, date, supplier), no key needed | MVP |
| C1 | Smart Scan: extract date, supplier, amounts, tax, line items from photo/PDF | MVP |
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
- **Account** (all roles): who is signed in, log out
- **Google** (Owner only): connected Google account, open my Sheet, attachments folder in Drive
- **Scanning** (Owner only): Basic Scan / Smart Scan; "Set up Smart Scan" guided screen for the Owner's own Gemini key — write-only, shown masked (`••••1234`), test connection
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
Final account codes and double-entry rules: see [ACCOUNTING_DESIGN.md](ACCOUNTING_DESIGN.md) §3–§4.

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

**Flow:** Snap/upload → scan (Basic or Smart) → app proposes entry type + account → user reviews (low-confidence fields highlighted) → save → original file stored in Drive and linked.

**Two levels (D-19):**
| | Basic Scan (default) | Smart Scan (optional) |
|---|---|---|
| How | Text recognition on the phone itself | Gemini, called directly from the Owner's phone with the Owner's own key |
| Cost | Free, no key, works offline | Free on Google's free tier (Owner's own quota) |
| Reads | Total, date, supplier name (best effort) | All fields below, including line items and tax |
| Accuracy | Good on clear printed receipts; weaker on crumpled or handwritten ones | High |
| Who | Everyone | Owner's phone only (the key never leaves the Owner's private settings file). When reviewing staff entries, the Owner can tap "Re-scan with Smart Scan" |

**Setting up Smart Scan:** guided screen → "Open Google AI Studio" → "Create API key" → "Copy" → back in MyAccount, tap "Paste" → test. One-time notice: on Google's free tier, Google may use submitted content to improve its products.

**Extracted fields:** document type (receipt / bill / invoice), supplier name, date, document number, line items, subtotal, SST / service tax, total, payment method (if visible).

**Rules:**
- AI **never saves automatically**; the user always confirms.
- Account suggestion priority: (1) previous choice for the same supplier (v1.1), (2) AI suggestion constrained to the company's existing chart of accounts, (3) a sensible default.
- Duplicate warning when supplier + date + total match an existing entry.
- Files: JPG, PNG, HEIC (converted), PDF. Images are compressed client-side before upload.

**Fallbacks:** AI errors or quota errors always fall back gracefully to Basic Scan or manual entry.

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
- The running number **restarts every month, per document type**.
- **Per-person series (D-20):** each person issues from their own slice, so no coordination is ever needed:

  | Who | Range | Example (Dec 2026) |
  |---|---|---|
  | Owner | 0001–0999 | INV-2612-0001 |
  | Staff 1 | 1001–1999 | INV-2612-1001 |
  | … | … | … |
  | Staff 9 | 9001–9999 | INV-2612-9001 |

  Limit: 9 staff, 999 documents per type per person per month. F&B owners using a POS are guided to record **daily sales totals** as one Cash Sale, rather than one per customer.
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
- This requires LHDN API credentials per taxpayer and document signing, and **cannot run safely from the browser alone**. It needs a server, so it is out of scope for the zero-cost design; revisit if a paid plan is ever added.

**Phase 2 finding:** most of our target users are below the current exemption threshold, so the toggle stays OFF by default. See ACCOUNTING_DESIGN.md §6.

---

## 11. Multiple users, roles, setup & security (R10, D-14 – D-21)

### 11.1 Roles (approved)

| Role | Can do |
|---|---|
| **Owner** (superuser) | Everything, including settings, Smart Scan key, users, void / reverse, period lock |
| **Staff** | Create entries and sales documents, scan receipts, edit the shared Lists; cannot see reports, dashboard figures or settings, cannot void |
| **Accountant / Viewer** | View all records and reports, export; cannot change anything |

### 11.2 Architecture: zero cost, no server (D-15)

```
 Owner's phone ──────────────► Main Books (Owner only)          ┐
      │  locks staff entries     + private settings file         │ all in the
      │                                                          │ Owner's
 Staff phones ──┬────────────► Staff Inbox (one per staff)      │ Google Drive
                └────────────► Lists (customers, suppliers,      │
                                products, accounts — no money)   │
 Accountant ─── view-only ───► Main Books + Inboxes             ┘
```

- **The app is a static website** on free hosting (e.g. GitHub Pages or Cloudflare Pages). It contains no secrets.
- **Every phone talks to Google directly**, signed in as its own user. Google enforces who can open which file.
- **The Owner's phone creates all files** in the Owner's Drive during setup and shares them as follows:

  | File | Owner | Staff | Accountant |
  |---|---|---|---|
  | Main Books | Edit | — (no access) | View |
  | Staff Inbox (one per staff) | Edit | Edit **their own only** | View |
  | Lists | Edit | Edit | View |
  | Private settings (Smart Scan key) | Edit | — | — |
  | Attachments folder | Edit | Add files to their own subfolder | View |

- **Live reports:** the dashboard and reports read the Main Books **plus all Staff Inboxes together**, so a staff entry shows up immediately for the Owner and the Accountant.
- **Locking:** when the Owner's app opens, it copies new staff entries into the Main Books and marks them locked in the Inbox. Before that, staff can still correct their own entries; every change is logged. Home shows e.g. "5 staff entries not yet locked".
- **Document numbers** never need coordination thanks to per-person series (D-20).
- **Google permission:** the narrowest permission — access only to files MyAccount created or the user opened with it. Phase 5 answer: staff and Accountant pick the shared files once in Google's file picker during the invite step (ARCHITECTURE §4.3; to be confirmed in spike S1).

### 11.3 Login
- Everyone signs in with **Google**, so account recovery is handled by Google.
- The app PIN (D3) is an extra lock on the phone.
- Every record stores **created by / created at / last changed by / changed at**.

### 11.4 Inviting staff
1. Owner taps **"Invite staff"** → enters name and Google email → chooses role.
2. The app creates that person's Staff Inbox, shares the right files, assigns a number series, and opens WhatsApp with a ready invite link.
3. Staff opens the link → "Continue with Google" → done.
4. Removing a user: Owner taps "Remove" → the app un-shares the files immediately.

### 11.5 Setup flow — phone only, ~3 minutes (D-17)
1. Open the MyAccount link (e.g. sent on WhatsApp). An animated guide shows how to "Add to Home Screen". (Android offers to install automatically; iPhone needs Share → Add to Home Screen.)
2. Choose language → tap **"Continue with Google"** → **Allow**.
3. Answer 5 questions: business name; F&B or home-based; sole proprietor or Sdn Bhd; start date; cash in hand and bank balance today.
4. Done — the Main Books, Lists, private settings file and attachments folder are created automatically. Optional prompts: add logo, set PIN, invite staff, set up Smart Scan.

No copy-paste, no Sheet ID, no API key, no computer.

### 11.6 Trade-offs (accepted)
| Trade-off | Mitigation |
|---|---|
| Staff need a Google account | Most Android users have one; invite link guides others through creating one |
| Staff can edit their own entries until the Owner's app locks them | Changes logged; "not yet locked" count on Home |
| Staff can see customer / supplier / product lists | Lists contain no money figures |
| Basic Scan is less accurate than AI | Smart Scan upgrade; account suggestions learn from past choices |
| 999 documents per person per type per month | Daily sales recorded as one Cash Sale |
| All customers share our Google project's free per-minute quota | Cache on phone, batch writes; free quota-increase requests as we grow |
| Google app review before public launch | Narrowest permission → free review; needs a homepage and privacy policy (hosted free) |
| No e-Invoice direct submission | MyInvois portal; most target users are exempt anyway |

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Devices | Android Chrome & iOS Safari (latest 2 versions); desktop Chrome/Edge usable |
| Performance | Dashboard loads in < 3 s for a company with 5,000 entries |
| Scale (MVP target) | Up to ~20,000 journal lines per company, up to 5 users |
| Data ownership | All business data stays in the Owner's Google Drive; MyAccount stores nothing anywhere else |
| Google permissions | Narrowest Google permission: only files MyAccount created or the user opened with it |
| Secrets | Owner's Smart Scan key kept in the Owner's private settings file (never shared, never in the Main Books); app PIN protects the phone |
| Setup | Completed on a phone alone in ~3 minutes; usability-tested with non-tech-savvy users aged 50+ |
| Privacy | PDPA-compliant privacy notice and terms (MyAccount holds no user data) |
| Running cost | RM0 for MyAccount (optional custom domain ~RM50/year) |
| Integrity | Every saved entry balances (Dr = Cr); no hard delete; Sheet data tabs protected from casual editing |
| Language | All UI text translatable (EN / BM / 中文); numbers & dates in Malaysian format; currency RM with 2 decimals |
| Accessibility | Large tap targets, readable font sizes, works one-handed |

---

## 13. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Google Sheets is slow / rate-limited for large data | Slow app | Cache on device, batch writes, design data layer to swap to a real database later |
| Someone edits the Sheets directly and breaks the books | Wrong reports | Staff have no access to the Main Books; protected ranges, validation on load, "repair" warning |
| Multi-user race conditions (numbering) | Duplicate document numbers | Per-person number series (D-20) |
| Shared Google quota as we grow | Slow or failed requests | §11.6 |
| Gemini free tier changes or ends | Smart Scan stops | Fallback to Basic Scan; provider adapter |
| e-Invoice rules change | Non-compliance | Toggle + verify rules each phase; direct submission deferred |
| Plain-language wording misleads users | Wrong books | §6 wording rules; accountant review of all 3 languages |

---

## 14. Answered questions

All proposed defaults accepted on 2026-12-11 (D-13).

| # | Question | Answer |
|---|---|---|
| Q1 | Business structures supported | Sole proprietor + Sdn Bhd |
| Q2 | Running number restarts every month? | Yes, per document type |
| Q3 | Who holds the AI API key? | The Owner only, in their private settings file in Drive (D-19, D-21) |
| Q4 | Document print language | Separate company setting |
| Q5 | 中文 | Simplified Chinese |
| Q6 | Can Staff see dashboard figures? | No; Staff see only their own recent entries |
| Q7 | Fixed-asset threshold | RM 1,000, editable |

## 15. Next steps

1. **Phase 2 — Accounting design:** draft → [ACCOUNTING_DESIGN.md](ACCOUNTING_DESIGN.md) (pending accountant review).
2. **Phase 3 — Data design:** draft → [DATA_DESIGN.md](DATA_DESIGN.md).
3. **Phase 4 — UX:** draft → [UX_DESIGN.md](UX_DESIGN.md) + clickable wireframes.
4. **Phase 5 — Architecture:** draft → [ARCHITECTURE.md](ARCHITECTURE.md).
5. **Phase 6 — Build:** spikes first, then milestones M1–M7 (ARCHITECTURE §11, §13).
