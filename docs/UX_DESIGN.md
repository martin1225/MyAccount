# MyAccount — UX Design (Phase 4)

| | |
|---|---|
| **Status** | Draft v0.2 — UQ1–UQ5 accepted 2026-12-13 |
| **Last updated** | 2026-12-11 |
| **Depends on** | [PRD.md](PRD.md) v0.4 · [ACCOUNTING_DESIGN.md](ACCOUNTING_DESIGN.md) · [DATA_DESIGN.md](DATA_DESIGN.md) |
| **Wireframes** | Clickable canvas (private to the product owner): https://claude.ai/artifact/19ju6ABTkMz9Q9RN1jhhQw |
| **Next phase** | Phase 5 — Architecture → [ARCHITECTURE.md](ARCHITECTURE.md) |

---

## 1. UX principles

| # | Principle | How it shows up |
|---|---|---|
| U1 | **Designed for a 50-year-old on a phone** | Body text ≥ 15px, key numbers ≥ 20px, every tap target ≥ 44px, one-handed reach (main actions at the bottom). |
| U2 | **One question at a time** | Setup asks five questions on five screens, with a progress bar and a back button. |
| U3 | **Say what happened, not debit / credit** | Entry types use plain wording; the accounting term is shown small underneath (ACCOUNTING_DESIGN §4.4). |
| U4 | **Show the effect before saving** | Every entry and document ends with a green "When you save, this will…" box in plain words. |
| U5 | **Profit labels on every entry type** | Badge: *Income*, *Cost*, or *Profit unchanged*, so a loan never looks like income and drawings never look like an expense. |
| U6 | **The common action is one tap away** | The green **+** button floats above the tab bar on every tab; "Scan a receipt" is the biggest option. |
| U7 | **The app checks for you** | Fields the scanner is unsure about are yellow; problems surface on Home under "Needs your attention". |
| U8 | **Three languages everywhere** | English, Bahasa Melayu, 中文; chosen on the first screen, changeable in More. Layouts allow ~40% longer text (Bahasa Melayu is usually the longest). |
| U9 | **Numbers people recognise** | RM with 2 decimals; costs in brackets on reports, never minus signs inside sentences; dates as "31 Dec 2026". |
| U10 | **Accessible** | Text contrast ≥ 4.5:1; colour is never the only signal (badges also have words); real buttons and links for screen readers. |

---

## 2. Visual language (wireframe level)

| Token | Value | Use |
|---|---|---|
| Ground | `#F5F6F3` | Screen background |
| Surface | `#FFFFFF` | Cards, lists |
| Ink | `#16201B` | Main text |
| Muted | `#5B6660` | Secondary text |
| Primary | `#0E6B4E` (deep green) | Main buttons, active tab, positive amounts |
| Primary soft | `#E3F1EA` | Explanations, "what this means" boxes |
| Attention | `#7A3E00` on `#FDF1E3` | Things to check, costs badge |
| Info | `#1D4ED8` on `#E6EEFD` | "Not yet locked" staff entries |
| Font | Inter (Latin) + system CJK font for 中文 | |
| Radius | 14–20px cards, pill buttons | |
| Tab bar | Floating frosted-glass capsule (iOS-style "liquid glass"): translucent white, blur, soft shadow; separate round green **+** button beside it | |
| Selected tab | Tinted green pill behind the tab + filled / bolder icon + bold dark-green label (`aria-current="page"`) — never colour alone | |

The final visual design (logo, brand colour) can be refined in Phase 6; the wireframes fix layout and wording.

---

## 3. Navigation

```
Setup 1 (language, Continue with Google) → Setup 2 (5 questions) → Home

Bottom tabs (Owner):  Home · Money · Sales · Reports · More      + floating [+]
Bottom tabs (Staff):  Home · My sales · More                     (no Money, no Reports)
Accountant:           Home · Money · Sales · Reports · More      (read-only, no [+])

[+] → What happened?
       ├── Scan a receipt or bill → Check the details → Save → Money
       ├── New sale → Cash sale / Invoice / Delivery order → Issue & share on WhatsApp
       ├── New expense → What happened? (entry types)
       ├── Upload a file → Check the details
       └── Something else → What happened? (all entry types, grouped)
```

---

## 4. Screen inventory

Canvas link anchors: append `#artboard-<name>` to the canvas URL (e.g. `#artboard-Main`).

| # | Screen | Artboard | Who | Purpose | Key elements |
|---|---|---|---|---|---|
| S1 | Welcome | `Setup1` | Owner, staff | Language + sign in | 3 language buttons, **Continue with Google**, "your books stay in your Google Drive", Add-to-Home-Screen tip |
| S2 | Setup questions | `Setup2` | Owner | Create the books | 1 name · 2 kind (F&B / home-based) · 3 structure (sole prop / Sdn Bhd) · 4 start date + new / already running · 5 cash and bank today → **Create my books** |
| S3 | Home (Owner) | `Main` | Owner | Health at a glance | Money you have now (by account), profit this month with a **"you keep 71 sen of every RM1" meter**, customers owe you, you owe suppliers, **line chart of cash + bank through the month** (tap a dot for the day), **Needs your attention**, **ranked bars "Where your money went"** (costs by category, amount + %), recent entries |
| S4 | Money | `Money` | Owner, accountant | Every entry | Account balances, search, filters (All · Sales · Costs & expenses · Owner · To check), entries grouped by day with badges |
| S5 | Sales | `Sales` | Owner, accountant | Documents, customers, products | Documents / Customers / Products tabs, "customers owe you" summary, document status badges (Paid, Part paid, Delivered · invoiced) |
| S6 | Reports — Simple | `Reports` | Owner, accountant | Understand the numbers | **Simple / Professional switch**, period chips, P&L / Balance Sheet / Cash Flow switch, **What does this mean?** box, Who owes me, Who I owe, Export PDF / Excel |
| S6b | Reports — Professional | `ReportsPro` | Owner, accountant | See every account | Same switch; jump chips (P&L · Balance Sheet · Cash Flow · Trial Balance); every account with its code and amount, section totals, margins; balanced trial balance; links to general ledger and journal. Every account row opens S6c |
| S6c | General ledger | `Ledger` | Owner, accountant | Drill down to entries | Account chips, opening / closing balance, entries with running balance (Dr / Cr), tap an entry to see its full journal lines, open the document, or void with a reason |
| S7 | More | `More` | All (filtered by role) | Settings and help | Business details, staff & access, suppliers, categories, language, documents, SST, e-Invoice, scanning, PIN, open Google Sheet, Advanced mode, glossary, sign out |
| S8 | + menu | `Add` | Owner, staff | Start any entry | Scan (largest), New sale, New expense, Upload, Something else |
| S9 | Check the details | `ScanReview` | Owner, staff | Confirm a scan | Photo, scan method badge, entry type with profit label, supplier, date (yellow = check), total, paid from (Cash / bank / Not paid yet), suggested category with reason, effect preview, **Save** |
| S10 | What happened? | `EntryTypes` | Owner, staff | Choose any entry type | Groups: Sales · Buying and paying · Owner's money · Loans and transfers; plain wording, accounting term, profit badge |
| S11 | New sale | `NewInvoice` | Owner, staff | Issue a document | Cash sale / Invoice / Delivery order switch, number preview (`INV-2612-0002`), customer, items, totals, due date, effect preview, **Issue and share on WhatsApp** |
| S12 | Home (Staff) | `StaffHome` | Staff | Do the daily jobs | Scan, New sale, Customer paid, **My entries today** with status (Saved · you can still fix it / Checked by owner · locked), no money totals |
| C1 | Tab bar + [+] | `TabBar` | — | Shared component | 5 tabs, active state, floating add button |

### Screens still to wireframe (no new patterns — they reuse the above)
| Screen | Based on |
|---|---|
| Invite staff (name, Google email, role → WhatsApp) | S2 form style |
| Customer / supplier detail with statement | S5 list + S6 card |
| Document detail (PDF preview, convert DO → Invoice, record payment, void) | S11 |
| Entry detail (photo, effect, void with reason) | S9 |
| Who owes me / Who I owe (aging) | S6 |
| Smart Scan setup (guided key) | S2 one-step-at-a-time |
| Staff entry review ("1 staff entry needs your attention") | S4 list |
| PIN lock screen | — |
| Empty states (first day, no entries) | S3 with "Add your first sale" prompt |

---

## 5. Key flows

### F1 — First-time setup (target: ~3 minutes)
1. Open link from WhatsApp → **Add to Home Screen** tip.
2. Pick language → **Continue with Google** → Allow.
3. Five questions, one per screen. Defaults pre-selected where safe (sole proprietor, starting new today).
4. **Create my books** → Home, with an optional checklist card: add logo · set PIN · invite staff · set up Smart Scan.

### F2 — Scan a receipt (target: under 30 seconds)
1. **+** → **Scan a receipt or bill** → camera.
2. Check the details: the app fills type, supplier, date, total and category; unsure fields are yellow.
3. Choose **Paid from** (Cash / bank / Not paid yet — the last turns it into a supplier bill).
4. Read the effect preview → **Save** → back to Money with the new entry on top.

### F3 — Issue an invoice and get paid
1. **+** → **New sale** (or Sales → **New**) → choose **Invoice**.
2. Pick customer, add items (from Products or free text) → check totals and due date.
3. **Issue and share on WhatsApp** → PDF generated and saved to Drive, WhatsApp opens with it.
4. When paid: open the invoice → **Record payment** (full or part) → receipt `OR-…` can be shared too.

### F4 — Staff records a sale and the owner sees it
1. Siti: **New sale** → Cash sale → numbered `CS-2612-1001` (her series) → share.
2. Owner's Home immediately includes it in totals; Money shows **Not yet locked**.
3. When the owner opens the app, the entry is checked and locked; Siti's list shows **Checked by Aisyah · locked**.

### F5 — Understand the month
1. Reports → **Dec 2026** → Profit & Loss with "What does this mean?".
2. Switch to Cash Flow → "Why is this less than profit?" explains unpaid invoices and bills.
3. **Export PDF / Excel** → share with the accountant.

---

## 6. Wording rules for the UI

- Follow ACCOUNTING_DESIGN §4.4 for entry-type wording in all three languages.
- Buttons are verbs: *Save*, *Issue and share*, *Create my books* — never *Submit* or *OK*.
- Never show "Debit" / "Credit" outside Advanced mode.
- Error messages say what to do: "Total is missing — type the amount on the receipt", not "Invalid input".
- Every badge has words; colour only supports them.

---

## 7. Decisions needed

| # | Question | Proposal |
|---|---|---|
| UQ1 | Owner bottom tabs: Home · Money · Sales · Reports · More, with a floating **+** | Yes (as wireframed) |
| UQ2 | Staff bottom tabs: Home · My sales · More (no Money, no Reports) | Yes |
| UQ3 | Biggest action in the **+** menu is **Scan a receipt or bill** | Yes |
| UQ4 | Every entry shows a "When you save, this will…" preview, even for experienced users (can be collapsed in Advanced mode) | Yes |
| UQ5 | Green as the brand colour for the wireframes and MVP | Yes, refine later |

## 8. Changes after review (2026-12-13)

| # | Feedback | Change |
|---|---|---|
| R1 | Selected tab not obvious | Floating glass tab bar; selected tab gets a tinted pill, filled icon and bold label |
| R2 | Add graphics to the dashboard | Profit meter ("you keep 71 sen of every RM1"), line chart of cash + bank through the month, ranked bars of costs by category. Ranked bars were chosen over a pie chart because amounts are easier to compare on one baseline. Each chart has a plain-language caption and a "See as list" / "Details" link |
| R3 | No professional view of all expenses and details | Simple / Professional switch on Reports. Professional shows every account with codes, the trial balance, and drills down to the general ledger and each entry's journal lines. Available to the Owner and Accountant, without turning on Advanced mode |
